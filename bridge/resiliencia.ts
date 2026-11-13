import type { Fila } from "./adaptadores";
import {
  ErrorDeRed,
  ErrorDeTiempoDeSp,
  type Ejecutor,
  type SpPermitido,
  type Valores,
} from "./sql";

/* RESILIENCIA Y OBSERVABILIDAD DEL BRIDGE (v44) · tres piezas pequeñas.
 *
 *  - `Metricas`: por SP, llamadas, errores, último éxito, último error (solo la
 *    hora y la CLASE del error, nunca su texto: puede citar valores) y latencia
 *    p50/p95 sobre las últimas 200 llamadas. Sale en /erp/health.
 *  - `Circuito`: tras N fallos de RED seguidos (VPN caída, SQL apagado) se abre
 *    y durante `enfriarMs` nadie le pega al SQL: cada consulta falla al
 *    instante con ErrorDeRed y el servicio sirve el snapshot sin esperar los
 *    15 s del connectionTimeout por cada tap. Pasado el enfriamiento deja pasar
 *    UNA prueba (medio abierto); si contesta, se cierra.
 *  - `LimiteDePeticiones`: ventana fija por IP. La tablet hace ~20 GET al
 *    abrir una prenda; el tope (240/min por omisión) solo frena un bucle.
 *
 * DEPURAR: GET /erp/health → `datos.circuito` y `datos.porSp`.
 */

const MUESTRAS = 200;

export interface MetricaDeSp {
  sp: string;
  llamadas: number;
  errores: number;
  ultimoExito: string | null;
  ultimoError: string | null;
  /** «red», «timeout», «guarda», «parametro» u «otro»: nunca el mensaje. */
  ultimaClaseDeError: string | null;
  p50Ms: number | null;
  p95Ms: number | null;
}

export function percentil(valores: readonly number[], p: number): number | null {
  if (!valores.length) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const i = Math.min(orden.length - 1, Math.max(0, Math.ceil((p / 100) * orden.length) - 1));
  return orden[i] ?? null;
}

export function claseDeError(e: unknown): string {
  const nombre = (e as { constructor?: { name?: string } } | null)?.constructor?.name ?? "";
  if (e instanceof ErrorDeTiempoDeSp) return "timeout";
  if (e instanceof ErrorDeRed) return "red";
  if (nombre === "ErrorDeGuarda") return "guarda";
  if (nombre === "ErrorDeParametro") return "parametro";
  return "otro";
}

export class Metricas {
  private readonly porSp = new Map<
    string,
    {
      llamadas: number;
      errores: number;
      exito: string | null;
      error: string | null;
      clase: string | null;
      lat: number[];
    }
  >();
  constructor(private readonly ahora: () => Date = () => new Date()) {}

  private de(sp: string) {
    let m = this.porSp.get(sp);
    if (!m) {
      m = { llamadas: 0, errores: 0, exito: null, error: null, clase: null, lat: [] };
      this.porSp.set(sp, m);
    }
    return m;
  }
  exito(sp: string, ms: number) {
    const m = this.de(sp);
    m.llamadas += 1;
    m.exito = this.ahora().toISOString();
    m.lat.push(ms);
    if (m.lat.length > MUESTRAS) m.lat.shift();
  }
  fallo(sp: string, e: unknown) {
    const m = this.de(sp);
    m.llamadas += 1;
    m.errores += 1;
    m.error = this.ahora().toISOString();
    m.clase = claseDeError(e);
  }
  resumen(): MetricaDeSp[] {
    return [...this.porSp.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([sp, m]) => ({
        sp,
        llamadas: m.llamadas,
        errores: m.errores,
        ultimoExito: m.exito,
        ultimoError: m.error,
        ultimaClaseDeError: m.clase,
        p50Ms: percentil(m.lat, 50),
        p95Ms: percentil(m.lat, 95),
      }));
  }
}

export type EstadoDelCircuito = "cerrado" | "abierto" | "medio";

export class Circuito {
  private fallosSeguidos = 0;
  private abiertoHasta = 0;
  private probando = false;
  constructor(
    private readonly umbral = 3,
    private readonly enfriarMs = 30_000,
    private readonly reloj: () => number = Date.now,
  ) {}

  estado(): EstadoDelCircuito {
    if (this.fallosSeguidos < this.umbral) return "cerrado";
    return this.reloj() < this.abiertoHasta ? "abierto" : "medio";
  }
  /** ¿Puede pasar esta consulta al SQL? En «medio» solo pasa una a la vez. */
  permitir(): boolean {
    const e = this.estado();
    if (e === "cerrado") return true;
    if (e === "abierto" || this.probando) return false;
    this.probando = true;
    return true;
  }
  exito() {
    this.fallosSeguidos = 0;
    this.probando = false;
  }
  falloDeRed() {
    this.probando = false;
    this.fallosSeguidos += 1;
    if (this.fallosSeguidos >= this.umbral) this.abiertoHasta = this.reloj() + this.enfriarMs;
  }
  /** Un error que NO es de red (guarda, parámetro, SQL) no dice nada de la
   *  conexión: suelta la prueba sin contar. */
  liberar() {
    this.probando = false;
  }
}

/** Envuelve un ejecutor con circuito y métricas. Vale igual para el SQL real
 *  y para el simulado (así se prueba sin VPN). */
export function ejecutorResiliente(
  base: Ejecutor,
  metricas: Metricas,
  circuito: Circuito,
): Ejecutor {
  return {
    async version() {
      if (!circuito.permitir()) throw new ErrorDeRed("circuito abierto: ERP no disponible");
      const inicio = Date.now();
      try {
        const v = await base.version();
        circuito.exito();
        metricas.exito("@@VERSION", Date.now() - inicio);
        return v;
      } catch (e) {
        if (e instanceof ErrorDeRed) circuito.falloDeRed();
        else circuito.liberar();
        metricas.fallo("@@VERSION", e);
        throw e;
      }
    },
    async ejecutar(sp: SpPermitido, valores: Valores): Promise<Fila[][]> {
      if (!circuito.permitir()) {
        const e = new ErrorDeRed("circuito abierto: ERP no disponible");
        metricas.fallo(sp, e);
        throw e;
      }
      const inicio = Date.now();
      try {
        const r = await base.ejecutar(sp, valores);
        circuito.exito();
        metricas.exito(sp, Date.now() - inicio);
        return r;
      } catch (e) {
        if (e instanceof ErrorDeRed) circuito.falloDeRed();
        else circuito.liberar();
        metricas.fallo(sp, e);
        throw e;
      }
    },
  };
}

/** Ventana fija por IP: `maximo` peticiones cada `ventanaMs`. */
export class LimiteDePeticiones {
  private readonly cuentas = new Map<string, { desde: number; n: number }>();
  constructor(
    private readonly maximo = 240,
    private readonly ventanaMs = 60_000,
    private readonly reloj: () => number = Date.now,
  ) {}
  /** true = pasa; false = 429. */
  permitir(ip: string): boolean {
    const t = this.reloj();
    const c = this.cuentas.get(ip);
    if (!c || t - c.desde >= this.ventanaMs) {
      this.cuentas.set(ip, { desde: t, n: 1 });
      if (this.cuentas.size > 1000) this.purgar(t);
      return true;
    }
    c.n += 1;
    return c.n <= this.maximo;
  }
  private purgar(t: number) {
    for (const [ip, c] of this.cuentas) if (t - c.desde >= this.ventanaMs) this.cuentas.delete(ip);
  }
}

/** LOS INTENTOS DE LA CONTRASEÑA DEL FLETE (auditoría 2026-11-12). Por el
 *  puente, `POST /erp/autorizar-flete` llega sin llave y contesta sí/no: sin
 *  esto se podían probar 240 contraseñas por minuto. Se cuentan los FALLOS en
 *  una ventana fija, por quien llama (IP) y por sucursal; pasado el tope, no se
 *  consulta el ERP hasta que la ventana venza. Un acierto limpia a esa IP. */
export class FallosDeFlete {
  private readonly cuentas = new Map<string, { desde: number; n: number }>();
  constructor(
    private readonly maximoPorIp = 5,
    private readonly maximoPorSucursal = 20,
    private readonly ventanaMs = 15 * 60_000,
    private readonly reloj: () => number = Date.now,
  ) {}
  private vigente(k: string, t: number): number {
    const c = this.cuentas.get(k);
    if (!c) return 0;
    if (t - c.desde >= this.ventanaMs) {
      this.cuentas.delete(k);
      return 0;
    }
    return c.n;
  }
  private sumar(k: string, t: number) {
    const c = this.vigente(k, t) > 0 ? this.cuentas.get(k) : undefined;
    if (c) c.n += 1;
    else this.cuentas.set(k, { desde: t, n: 1 });
  }
  /** false = bloqueado: no se consulta el ERP. */
  permitir(ip: string, sucursal: string): boolean {
    const t = this.reloj();
    return (
      this.vigente(`ip:${ip}`, t) < this.maximoPorIp &&
      this.vigente(`suc:${sucursal.trim().toUpperCase()}`, t) < this.maximoPorSucursal
    );
  }
  anotar(ip: string, sucursal: string, autorizado: boolean): void {
    const t = this.reloj();
    if (autorizado) {
      this.cuentas.delete(`ip:${ip}`);
      return;
    }
    this.sumar(`ip:${ip}`, t);
    this.sumar(`suc:${sucursal.trim().toUpperCase()}`, t);
    if (this.cuentas.size > 2000)
      for (const [k, c] of this.cuentas) if (t - c.desde >= this.ventanaMs) this.cuentas.delete(k);
  }
}
