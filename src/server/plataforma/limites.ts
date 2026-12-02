/* LÍMITES DE FRECUENCIA · quién puede pedir cuánto, y dónde se lleva la cuenta.
 *
 * ── LA CLAVE ───────────────────────────────────────────────────────────────
 *
 * Se cuenta por USUARIO AUTENTICADO cuando lo hay (`u:<id de Supabase>`), y si
 * no, por IP (`ip:<dirección>`). Nunca por algo que mande el navegador en el
 * cuerpo: una clave que el cliente elige es una clave que el cliente rota, y
 * eso era justo el hueco del presupuesto de RENO (H2).
 *
 * La IP sale del PRIMER salto de `x-forwarded-for`. En Vercel eso es correcto
 * porque Vercel REESCRIBE esa cabecera con la IP que vio (no la hereda del
 * cliente). Detrás de otro proxy —un ALB de AWS, por ejemplo— el primer salto
 * lo escribe el cliente y se puede falsificar: allá hay que tomar el salto que
 * agregó el proxy de confianza (el último), o `CloudFront-Viewer-Address`.
 * Anotado para la revisión de arquitectura.
 *
 * Ojo con la IP compartida: todas las tablets de una sucursal salen a internet
 * por la misma IP. Por eso los topes de abajo están pensados por SUCURSAL
 * mientras no haya login, no por aparato.
 *
 * ── EL ALMACÉN ─────────────────────────────────────────────────────────────
 *
 * `AlmacenDeLimites` es la interfaz; `VentanaDeslizanteEnMemoria` es el
 * adaptador que existe hoy. VIVE EN LA MEMORIA DE CADA INSTANCIA: en Vercel
 * hay varias y se reciclan, así que el tope efectivo es «N por instancia», no
 * «N en total». Sirve para cortar un bucle o un script tonto; NO es una
 * defensa contra un ataque distribuido. El adaptador compartido (Redis /
 * DynamoDB con TTL / Upstash) implementa la misma interfaz y se enchufa con
 * `usarAlmacenDeLimites(...)` sin tocar a quien consume.
 */

export type ReglaDeLimite = {
  /** Peticiones permitidas dentro de la ventana. */
  maximo: number;
  /** Tamaño de la ventana, en milisegundos. */
  ventanaMs: number;
};

export type DecisionDeLimite = {
  permitido: boolean;
  /** Cuántas quedan en la ventana actual (0 si se negó). */
  restantes: number;
  /** Cuánto esperar para que vuelva a haber cupo (0 si se permitió). */
  reintentarEnMs: number;
};

/** Lo que tiene que saber hacer cualquier almacén de límites. Es asíncrona a
 *  propósito: el adaptador compartido va a ir por la red. */
export interface AlmacenDeLimites {
  readonly nombre: string;
  /** `true` si dos instancias ven la misma cuenta. */
  readonly compartido: boolean;
  consumir(clave: string, regla: ReglaDeLimite, ahora?: number): Promise<DecisionDeLimite>;
}

/** Ventana deslizante exacta (registro de marcas de tiempo), en memoria. */
export class VentanaDeslizanteEnMemoria implements AlmacenDeLimites {
  readonly nombre = "memoria-de-la-instancia";
  readonly compartido = false;
  private readonly marcas = new Map<string, number[]>();
  private ultimoBarrido = 0;

  constructor(private readonly maxClaves = 20_000) {}

  async consumir(clave: string, regla: ReglaDeLimite, ahora = Date.now()) {
    this.barrer(ahora, regla.ventanaMs);
    const desde = ahora - regla.ventanaMs;
    const previas = (this.marcas.get(clave) ?? []).filter((t) => t > desde);
    if (previas.length >= regla.maximo) {
      this.marcas.set(clave, previas);
      return {
        permitido: false,
        restantes: 0,
        reintentarEnMs: Math.max(1, previas[0]! + regla.ventanaMs - ahora),
      };
    }
    previas.push(ahora);
    this.marcas.set(clave, previas);
    return { permitido: true, restantes: regla.maximo - previas.length, reintentarEnMs: 0 };
  }

  /** Olvida lo vencido de vez en cuando y pone techo a la memoria: una lluvia
   *  de IPs distintas no puede crecer el mapa sin fin. */
  private barrer(ahora: number, ventanaMs: number) {
    if (ahora - this.ultimoBarrido < 30_000 && this.marcas.size < this.maxClaves) return;
    this.ultimoBarrido = ahora;
    const desde = ahora - Math.max(ventanaMs, 60 * 60_000);
    for (const [k, v] of this.marcas)
      if (!v.length || v[v.length - 1]! <= desde) this.marcas.delete(k);
    /* Si aún así no cabe, se suelta lo más viejo (el orden del Map es el de
     * inserción). Soltar una cuenta es PERMITIR de más, nunca negar de más. */
    for (const k of this.marcas.keys()) {
      if (this.marcas.size <= this.maxClaves) break;
      this.marcas.delete(k);
    }
  }

  /** Solo para pruebas. */
  reiniciar() {
    this.marcas.clear();
  }
}

let almacen: AlmacenDeLimites = new VentanaDeslizanteEnMemoria();

/** El punto de enchufe del almacén compartido. */
export function usarAlmacenDeLimites(nuevo: AlmacenDeLimites): void {
  almacen = nuevo;
}

export const almacenDeLimites = (): AlmacenDeLimites => almacen;

/* ═══════════════════════════════════════════════════════════════════════════
 * LOS TOPES, POR FUNCIÓN
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * La clave es el nombre de la función de servidor (`serverFnMeta.name`). Lo
 * que no aparece aquí usa `POR_OMISION`. Los números salen del uso real:
 *
 *  · consultarLogo  la tablet pregunta cada 800 ms mientras espera
 *                   (`SONDEO_MS`, `LlegaDelCelular.tsx`: la meta es ≤5 s del
 *                   celular a la pantalla) → ~75/min por tablet; se dejan 600
 *                   para ocho tablets tras la IP de una sucursal. Una pregunta
 *                   vacía es una lectura por llave primaria.
 *  · publicarLogo   un cliente sube una, dos, tres veces; 20/min por IP es de
 *                   sobra y cierra el grifo de escrituras de 4 MB (M7).
 *  · pensar         RENO: cada turno puede ser una llamada pagada.
 *  · buscarClientes se dispara con cada pausa al teclear (200 ms de espera).
 *  · buscarLogotipos igual, con 170 ms de espera: una palabra de 8 letras son
 *                   ~4 llamadas; 90/min alcanza para varias tablets buscando a
 *                   la vez y hace que recorrer el índice cueste horas, no una
 *                   descarga.
 *  · logotiposDelCliente una llamada por cliente elegido (y al corregir el
 *                   nombre); 60/min. Es por nombre EXACTO, así que adivinar
 *                   nombres a ciegas se topa rápido con el tope.
 *  · levantarPedido una tablet levanta un pedido cada varios minutos; con
 *                   reintentos por red caída (misma llave de idempotencia) y
 *                   5–6 tablets tras la IP de una sucursal, 30/min es de sobra.
 *                   Cada llamada consume folio y escribe en la base: el tope
 *                   bajo corta un bucle antes de que queme folios.
 *  · cotizar        RENO cotiza al hablar («¿y si fueran 20?») y cada llamada
 *                   trae hasta 12 escenarios, así que el costo va en el tamaño
 *                   y no en el número; 60/min por sucursal cubre el chat de
 *                   varias tablets y frena un bucle del modelo.
 *  · reconstruirLogotipo  cada llamada es UNA IMAGEN PAGADA ($0.03–0.13 con
 *                   Gemini, `COSTO_ESTIMADO_USD`). Sólo se dispara cuando el
 *                   pipeline dijo «volver a tomar», una vez por foto; 6/min
 *                   por sucursal cubre dos o tres tablets con fotos malas a
 *                   la vez y pone techo de ~$0.80/min por instancia a un bucle.
 *  · procesarLogotipoHD  dos predicciones pagadas de Replicate (fondo + Real-
 *                   ESRGAN) por recorte; mismo techo que reconstruirLogotipo.
 *                   Además: caché, tope diario/mensual y semáforo en
 *                   `logotipos/hd-control.ts`.
 */
const MINUTO = 60_000;

export const POR_OMISION: ReglaDeLimite = { maximo: 120, ventanaMs: MINUTO };

export const LIMITES: Readonly<Record<string, ReglaDeLimite>> = {
  consultarLogo: { maximo: 600, ventanaMs: MINUTO },
  publicarLogo: { maximo: 20, ventanaMs: MINUTO },
  estadoDelRelevo: { maximo: 30, ventanaMs: MINUTO },
  pensar: { maximo: 30, ventanaMs: MINUTO },
  /* RENO sin modelo (v45): sin costo por turno, pero cada pregunta puede leer
   * el ERP (existencias, entrega, pedido); 60/min como cotizar. */
  preguntarAReno: { maximo: 60, ventanaMs: MINUTO },
  /* v49 · leer un pedido de una foto o documento: una llamada al modelo de
   * visión por archivo (hasta 8 MB); 12/min por sucursal sobra para el
   * mostrador y le pone techo a un bucle. */
  leerPedidoDeArchivo: { maximo: 12, ventanaMs: MINUTO },
  enviarAltaAlNT: { maximo: 10, ventanaMs: MINUTO },
  enviarPedidoAlNT: { maximo: 40, ventanaMs: MINUTO },
  buscarClientesDelERP: { maximo: 90, ventanaMs: MINUTO },
  revisarClaveEnDirectorio: { maximo: 90, ventanaMs: MINUTO },
  buscarLogotipos: { maximo: 90, ventanaMs: MINUTO },
  /* v45 · el buscador del catálogo, 150 ms de espera al teclear: ~6 por
   * palabra; 240/min alcanza para varias tablets de una sucursal. Cada
   * llamada son ~6 ms de CPU y no toca base de datos. */
  buscarPrendasPorSignificado: { maximo: 240, ventanaMs: MINUTO },
  logotiposDelCliente: { maximo: 60, ventanaMs: MINUTO },
  usoDeLogotiposDelCliente: { maximo: 60, ventanaMs: MINUTO },
  levantarPedido: { maximo: 30, ventanaMs: MINUTO },
  /* Buzón del pedido al PV (2026-10-24): un envío por pedido levantado, y la
   * tablet pregunta su estado cada 2.5 s durante ~60 s. */
  encolarPedidoPv: { maximo: 20, ventanaMs: MINUTO },
  estadoPedidoPv: { maximo: 120, ventanaMs: MINUTO },
  cotizar: { maximo: 60, ventanaMs: MINUTO },
  reconstruirLogotipo: { maximo: 6, ventanaMs: MINUTO },
  procesarLogotipoHD: { maximo: 6, ventanaMs: MINUTO },
  usoDeLaIaHD: { maximo: 30, ventanaMs: MINUTO },
  /* Panel de características de prenda (v44 P7). Cada llamada compara la
   * clave del panel: el tope bajo de «entrar» frena adivinarla; publicar es
   * una persona dibujando (un polígono por minuto es mucho); la lectura
   * pública la piden las tablets una vez cada 5 min (caché del cliente). */
  entrarAlPanelDeCaracteristicas: { maximo: 10, ventanaMs: MINUTO },
  publicarCaracteristica: { maximo: 30, ventanaMs: MINUTO },
  importarCaracteristicas: { maximo: 6, ventanaMs: MINUTO },
  historialDeCaracteristicas: { maximo: 60, ventanaMs: MINUTO },
  leerCaracteristicasDePrenda: { maximo: 240, ventanaMs: MINUTO },
};

export const reglaPara = (funcion: string): ReglaDeLimite => LIMITES[funcion] ?? POR_OMISION;

/* ═══════════════════════════════════════════════════════════════════════════
 * QUIÉN PIDE
 * ═══════════════════════════════════════════════════════════════════════════ */

/** La IP del cliente según el primer salto de `x-forwarded-for` (ver arriba
 *  por qué eso vale en Vercel y no necesariamente en otro lado). */
export function ipDelCliente(cabeceras: Headers): string {
  const xff = cabeceras.get("x-forwarded-for");
  const primera = xff?.split(",")[0]?.trim();
  if (primera) return primera.slice(0, 64);
  const real = cabeceras.get("x-real-ip")?.trim();
  return real ? real.slice(0, 64) : "desconocida";
}

/** La clave con la que se cuenta: el usuario si lo hay, la IP si no. */
export const claveDeActor = (usuarioId: string | null, ip: string): string =>
  usuarioId ? `u:${usuarioId}` : `ip:${ip}`;
