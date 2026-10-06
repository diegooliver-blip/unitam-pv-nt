import type { SolicitudLevantarPedido, EstadoDelAlmacen, MontosCalculados } from "./contrato";

/* DÓNDE QUEDA UN PEDIDO LEVANTADO · puertos y adaptadores.
 *
 * Tres puertos, una sola responsabilidad cada uno:
 *
 *   RepositorioPedidos.porLlave(llave)       ¿esta llave de idempotencia ya
 *                                             levantó un pedido? → el registro
 *   RepositorioPedidos.siguienteFolio(serie)  el folio siguiente de ESA serie,
 *                                             atómico: dos llamadas nunca
 *                                             reciben el mismo número. PUEDE
 *                                             DEJAR HUECOS (ver abajo)
 *   RepositorioPedidos.guardar(registro, ev)  el pedido completo Y su renglón
 *                                             de bitácora, en UNA transacción
 *   BitacoraRepo.anotar(evento)               append-only: qué pasó, cuándo y
 *                                             con qué referencia
 *
 * HUECOS EN EL FOLIO, Y EN QUÉ SE APARTA DEL ERP. El folio se toma en su
 * propia llamada (`pv_siguiente_folio`, que confirma al volver) ANTES de
 * `guardar`. Un folio tomado que no llega a guardarse —la carrera de
 * idempotencia de `servicio.ts` (paso 6) o un `guardar` que falla— queda sin
 * usar y no se recicla: la serie puede tener huecos. En el ERP no: el
 * consecutivo se lee y se escribe DENTRO de `spu_Pedidos_Ins_Upd`
 * (`BD/Stored Procedures/spu_Pedidos_Ins_Upd.sql:881-886` — max(consecutivo)+1
 * de pvCatSucFolio— y `:925` —set consecutivo = @numPedido—), en la
 * transacción de `UscPedidosEdit.Guardar()` que hace Rollback si algo falla,
 * así que un guardado fallido no gasta número. Aquí se prefirió no reusar
 * números a arriesgar dos pedidos con el mismo folio; un hueco es un folio
 * que nunca se entregó a nadie (no tiene fila en `pv_pedidos` ni evento
 * `pedido-levantado` en la bitácora).
 *
 * Dos adaptadores:
 *
 *  · SUPABASE (Postgres) cuando el servidor tiene `SUPABASE_URL` +
 *    `SUPABASE_SERVICE_ROLE_KEY` (`entorno-servidor.ts`). Las tablas y las dos
 *    funciones atómicas están en
 *    `supabase/migrations/20260927120000_pedidos_folios_bitacora.sql`.
 *    Un fallo de la base NO cae a memoria: se lanza y el pedido no se levanta.
 *    Caer en silencio a un almacén que no dura sería dar un folio que mañana
 *    no existe, a un cliente que ya se fue con su comprobante.
 *
 *  · MEMORIA, cuando el servidor no tiene base configurada (una máquina de
 *    desarrollo, las pruebas de interfaz). NO ES DURABLE y lo dice en cada
 *    respuesta (`almacen.durable = false`), y la pantalla lo pinta. Sus folios
 *    llevan un prefijo aleatorio por instancia para que dos instancias no
 *    repitan folio, pero se pierden al reciclarse el proceso.
 *
 * PARA LA REVISIÓN DE ARQUITECTURA. El puerto es la frontera: un adaptador de
 * DynamoDB (folio con `UpdateItem ADD` condicionado, pedido con
 * `TransactWriteItems` y condición `attribute_not_exists(llave)`) o de Aurora
 * implementa las mismas cuatro operaciones sin tocar `levantar.ts`.
 */

/** Todo lo que se guarda de un pedido levantado. */
export type RegistroDePedido = {
  folio: string;
  serie: string;
  llaveIdempotencia: string;
  /** sha-256 de la solicitud canónica: distingue un reintento (misma llave,
   *  mismo pedido) de una llave reusada con otro pedido. */
  huellaSolicitud: string;
  levantadoEn: string;
  requestId: string | null;
  /** Usuario verificado por la plataforma, si lo hubo. */
  usuarioId: string | null;
  solicitud: SolicitudLevantarPedido;
  /** Lo que calculó el servidor, renglón por renglón. */
  calculado: {
    montos: MontosCalculados;
    renglones: {
      partidaId: string;
      /** Posición (desde 1) de la partida en `solicitud.partidas` y del renglón
       *  dentro de ella. Es lo que `pv_guardar_pedido` usa para encontrar los
       *  bordados de ESTE renglón: por partida + SKU, dos renglones con el
       *  mismo SKU en una partida se llevaban los bordados del primero. */
      partidaOrdinal: number;
      renglonOrdinal: number;
      modelo: string;
      lista: string;
      sku: string;
      talla: string;
      cantidad: number;
      precioUnitario: number;
      /** Precio unitario de cada bordado del renglón, calculado aquí
       *  (`bordadosDelRenglon`, calcular.ts). Opcional: los registros guardados
       *  antes del 2026-10-06 no lo traen, y entonces CostoLogo sale pendiente. */
      bordados?: {
        posicion: string;
        modo: "imagen" | "texto";
        /** Artículo LG del bordado (IV00108.ITEMNMBR); null si el catálogo no lo resuelve. */
        sku: string | null;
        precioUnitario: number;
      }[];
    }[];
    pagos: { clave: string; importe: number; referencia: string; autorizacion: string }[];
  };
  avisos: string[];
};

export type ResultadoDeGuardar =
  | { guardado: true }
  /** La llave ya estaba (otra petición ganó la carrera): este es el que quedó. */
  | { guardado: false; existente: RegistroDePedido };

export interface RepositorioPedidos {
  readonly almacen: EstadoDelAlmacen;
  porLlave(llave: string): Promise<RegistroDePedido | null>;
  siguienteFolio(serie: string): Promise<string>;
  /** El pedido y su renglón de bitácora, juntos o nada. */
  guardar(r: RegistroDePedido, evento: EventoDeBitacora): Promise<ResultadoDeGuardar>;
}

export type TipoDeEvento =
  | "pedido-levantado"
  | "reintento-idempotente"
  | "llave-reusada"
  | "rechazado-monto"
  | "rechazado-bloqueos";

/** Un renglón de la bitácora. SIN DATOS PERSONALES: ni nombre, ni RFC, ni
 *  teléfono. Con el folio y la referencia se encuentra todo lo demás. */
export type EventoDeBitacora = {
  tipo: TipoDeEvento;
  en: string;
  requestId: string | null;
  llaveIdempotencia: string;
  sucursal: string;
  folio: string | null;
  detalle: Record<string, unknown>;
};

export interface BitacoraRepo {
  readonly almacen: EstadoDelAlmacen;
  anotar(e: EventoDeBitacora): Promise<void>;
}

/** Largo del número del folio: 15 dígitos después de la serie (formato del
 *  ERP, `folio.ts`). */
export const DIGITOS_DEL_FOLIO = 15;

export const folioCon = (serie: string, numero: number | bigint): string =>
  serie + String(numero).padStart(DIGITOS_DEL_FOLIO, "0");

/* ═══════════════════════════════════════════════════════════════════════════
 * MEMORIA — no durable, declarado
 * ═══════════════════════════════════════════════════════════════════════════ */

export const ALMACEN_EN_MEMORIA: EstadoDelAlmacen = {
  durable: false,
  motivo:
    "El servidor no tiene base de datos configurada (faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY): " +
    "este pedido vive en la memoria de una instancia y se pierde cuando se recicla. El folio es de prueba.",
};

export class PedidosEnMemoria implements RepositorioPedidos {
  readonly almacen = ALMACEN_EN_MEMORIA;
  private readonly porLlaves = new Map<string, RegistroDePedido>();
  private readonly contadores = new Map<string, number>();
  /** Seis dígitos aleatorios por instancia + nueve de contador: dos
   *  instancias no reparten el mismo folio. */
  constructor(
    private readonly bitacora: BitacoraEnMemoria,
    private readonly instancia = Math.floor(Math.random() * 900_000) + 100_000,
  ) {}

  async porLlave(llave: string) {
    return this.porLlaves.get(llave) ?? null;
  }

  async siguienteFolio(serie: string) {
    const n = (this.contadores.get(serie) ?? 0) + 1;
    this.contadores.set(serie, n);
    return folioCon(serie, BigInt(this.instancia) * 1_000_000_000n + BigInt(n));
  }

  async guardar(r: RegistroDePedido, evento: EventoDeBitacora): Promise<ResultadoDeGuardar> {
    const ya = this.porLlaves.get(r.llaveIdempotencia);
    if (ya) return { guardado: false, existente: ya };
    this.porLlaves.set(r.llaveIdempotencia, structuredClone(r));
    await this.bitacora.anotar(evento);
    return { guardado: true };
  }

  /** Solo pruebas. */
  cuantos(): number {
    return this.porLlaves.size;
  }
}

export class BitacoraEnMemoria implements BitacoraRepo {
  readonly almacen = ALMACEN_EN_MEMORIA;
  private readonly eventos: EventoDeBitacora[] = [];
  async anotar(e: EventoDeBitacora) {
    this.eventos.push(Object.freeze({ ...e }));
  }
  /** Solo pruebas: copia, no la lista viva (append-only también aquí). */
  leer(): readonly EventoDeBitacora[] {
    return [...this.eventos];
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * SUPABASE — durable
 * ═══════════════════════════════════════════════════════════════════════════ */

const ALMACEN_SUPABASE: EstadoDelAlmacen = { durable: true, motivo: null };

type RespuestaPg<T> = { data: T | null; error: { message: string; code?: string } | null };

/** La forma MÍNIMA del cliente que usa este archivo. `integrations/supabase/
 *  types.ts` no declara estas tablas todavía (se regenera al aplicar la
 *  migración); describir aquí las llamadas es más honesto que un `any`. */
export type ClienteDePedidos = {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RespuestaPg<unknown>>;
  from(tabla: string): {
    select(columnas: string): {
      eq(columna: string, valor: string): { maybeSingle(): PromiseLike<RespuestaPg<FilaPedido>> };
    };
    insert(fila: Record<string, unknown>): PromiseLike<RespuestaPg<unknown>>;
  };
};

type FilaPedido = { registro: RegistroDePedido };

class FallaDeLaBase extends Error {
  override name = "FallaDeLaBase";
}

const filaDeBitacora = (e: EventoDeBitacora) => ({
  tipo: e.tipo,
  en: e.en,
  request_id: e.requestId,
  llave_idempotencia: e.llaveIdempotencia,
  sucursal: e.sucursal,
  folio: e.folio,
  detalle: e.detalle,
});

export class PedidosEnSupabase implements RepositorioPedidos {
  readonly almacen = ALMACEN_SUPABASE;
  constructor(private readonly db: ClienteDePedidos) {}

  async porLlave(llave: string) {
    const { data, error } = await this.db
      .from("pv_pedidos")
      .select("registro")
      .eq("llave_idempotencia", llave)
      .maybeSingle();
    if (error) throw new FallaDeLaBase(`porLlave: ${error.message}`);
    return data?.registro ?? null;
  }

  async siguienteFolio(serie: string) {
    const { data, error } = await this.db.rpc("pv_siguiente_folio", { p_serie: serie });
    if (error || data == null)
      throw new FallaDeLaBase(`siguienteFolio: ${error?.message ?? "sin dato"}`);
    return folioCon(serie, BigInt(String(data)));
  }

  async guardar(r: RegistroDePedido, evento: EventoDeBitacora): Promise<ResultadoDeGuardar> {
    /* UNA llamada, UNA transacción: encabezado, renglones, pagos, evidencia y
     * el renglón de bitácora entran juntos o no entra nada. La función
     * devuelve el registro que ya existía si la llave ganó otra petición. */
    const { data, error } = await this.db.rpc("pv_guardar_pedido", {
      p_registro: r,
      p_evento: filaDeBitacora(evento),
    });
    if (error) throw new FallaDeLaBase(`guardar: ${error.message}`);
    const res = data as { guardado: boolean; existente: RegistroDePedido | null } | null;
    if (!res) throw new FallaDeLaBase("guardar: la función no contestó");
    if (res.guardado) return { guardado: true };
    if (!res.existente) throw new FallaDeLaBase("guardar: llave duplicada sin registro");
    return { guardado: false, existente: res.existente };
  }
}

export class BitacoraEnSupabase implements BitacoraRepo {
  readonly almacen = ALMACEN_SUPABASE;
  constructor(private readonly db: ClienteDePedidos) {}
  async anotar(e: EventoDeBitacora) {
    const { error } = await this.db.from("pv_bitacora").insert(filaDeBitacora(e));
    if (error) throw new FallaDeLaBase(`bitacora: ${error.message}`);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * CUÁL SE USA
 * ═══════════════════════════════════════════════════════════════════════════ */

export type Repositorios = { pedidos: RepositorioPedidos; bitacora: BitacoraRepo };

/* La memoria es UNA por instancia, no una por petición: dos reintentos del
 * mismo pedido que caen en la misma instancia tienen que encontrarse. */
let enMemoria: Repositorios | null = null;
export function repositoriosEnMemoria(): Repositorios {
  const bitacora = new BitacoraEnMemoria();
  return { pedidos: new PedidosEnMemoria(bitacora), bitacora };
}
const memoria = (): Repositorios => (enMemoria ??= repositoriosEnMemoria());

/** Los repositorios de esta instancia. SOLO SERVIDOR: el cliente de servicio
 *  se importa dentro, nunca arriba (lleva la llave de servicio). */
export async function abrirRepositorios(): Promise<Repositorios> {
  const { entornoServidor } = await import("@/lib/entorno-servidor");
  if (!entornoServidor().supabase) return memoria();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as ClienteDePedidos;
  return { pedidos: new PedidosEnSupabase(db), bitacora: new BitacoraEnSupabase(db) };
}
