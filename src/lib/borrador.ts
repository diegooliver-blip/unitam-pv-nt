import type { AvisoConfirmado } from "@/lib/avisos-prenda/registro";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { Pago } from "@/lib/pago";

/* El borrador del pedido, guardado en la tablet.
 *
 * El problema que resuelve: en mostrador, una recarga del navegador, un
 * cierre accidental de la pestaña o una tablet que se queda sin batería
 * borraban un pedido de veinte renglones ya capturado. No hay nada más caro
 * que volver a preguntarle todo al cliente que ya te lo dijo.
 *
 * Qué se guarda: lo que se puede volver a capturar sin consecuencias —el
 * cliente, las partidas con sus tallas y bordados, las opciones, la entrega y
 * las observaciones— Y LOS PAGOS YA RECIBIDOS. Estos no son «recapturables»:
 * son dinero que ya está en caja. Sin ellos (auditoría §2.7) un pedido con
 * $1,500 cobrados se retomaba en cero, el checklist decía «Recibido» y el
 * siguiente paso natural era cobrar otra vez.
 *
 * Qué NO se guarda, y es deliberado:
 *  · La FIRMA. Una firma aprueba un diseño concreto que el cliente vio en
 *    pantalla; restaurarla desde el disco sería heredar una aprobación para
 *    algo que nadie volvió a mirar. Al recuperar un borrador hay que firmar
 *    otra vez, y eso es correcto, no una molestia.
 *  · El FOLIO. Un pedido ya levantado no es un borrador.
 *  · EL PROCESO DEL ARTE (`Eleccion.arte.proceso`): la foto recibida, el
 *    recorte y la vista con puntada, tres data URL por bordado. Juntas pasan
 *    fácil de la cuota de localStorage, y un borrador que no se puede escribir
 *    es un borrador perdido entero. Se quitan antes de guardar; el pedido
 *    retomado llega sin ellas y el PDF lo dice con una línea
 *    (`LogotipoDelPdf.proceso`), sin imagen de relleno.
 *
 * El arte que SÍ se guarda (el PNG del logotipo, una data URL) se repite en
 * cada posición, talla y prenda: con «Aplicar logotipo a todas las familias»
 * la misma cadena aparecía cientos de veces y reventaba la cuota. Por eso
 * cada data URL se guarda UNA vez en la tabla `artes` (id → data URL) y las
 * partidas llevan sólo `{ "@arte": id }`; al leer se devuelve la cadena
 * exacta. La tabla es opcional: un borrador v2 sin ella se lee igual, por eso
 * no subió `VERSION_BORRADOR`.
 *
 * Si aun así no cabe, se BORRA el borrador del disco: el `catch` vacío de
 * antes dejaba el borrador ANTERIOR y al recargar se retomaba una captura más
 * vieja sin avisar. Mejor ninguno que uno viejo. El pedido en memoria y sus
 * logotipos no se tocan.
 *
 * Cuándo se borra: al confirmar el pedido, al empezar uno nuevo, y solo por
 * caducidad. La tablet es compartida: un borrador de ayer no debe aparecerle
 * al cliente de hoy, así que caduca en ocho horas —un turno de mostrador— y
 * al vencer se borra sin preguntar.
 */

const LLAVE = "unitam:borrador";
/** Sube cuando cambie la forma del pedido. Un borrador de una versión que se
 * sabe migrar se migra (v1 → v2: no traía pagos, entra con `[]`); cualquier
 * otra se descarta en vez de restaurarse a medias. */
export const VERSION_BORRADOR = 2;
const VERSION = VERSION_BORRADOR;
const HORAS_DE_VIDA = 8;

export type Borrador = {
  v: number;
  en: number;
  encabezado: Encabezado;
  opciones: Opciones;
  partidas: Partida[];
  entrega: Entrega;
  observaciones: string;
  /** Lo ya cobrado. Desde la v2. */
  pagos: Pago[];
  /** La digitalización como producto (2026-11-04). Opcional: los borradores
   *  de antes siguen valiendo sin cambiar de versión. */
  digitalizaciones?: DigitalizacionSuelta[] | undefined;
  /** v44 P7 · avisos por prenda confirmados al cliente. Opcional: los
   *  borradores de antes siguen valiendo sin cambiar de versión. */
  avisosConfirmados?: AvisoConfirmado[] | undefined;
};

/** Lo que va al disco: el borrador con cada data URL cambiada por su
 *  referencia, más la tabla opcional que las guarda una sola vez. */
type BorradorEnDisco = Borrador & { artes?: Record<string, string> };

const REF = "@arte";
/** Desde qué largo una data URL se manda a la tabla. Una corta no ahorra nada. */
const LARGO_MINIMO = 64;

/** Cambia cada data URL por `{ "@arte": id }`, la misma cadena siempre con el
 *  mismo id. No toca el valor de entrada: devuelve una copia. */
function conReferencias(
  valor: unknown,
  artes: Record<string, string>,
  ids: Map<string, string>,
): unknown {
  if (typeof valor === "string") {
    if (valor.length < LARGO_MINIMO || !valor.startsWith("data:")) return valor;
    let id = ids.get(valor);
    if (id === undefined) {
      id = `a${ids.size}`;
      ids.set(valor, id);
      artes[id] = valor;
    }
    return { [REF]: id };
  }
  if (Array.isArray(valor)) return valor.map((v) => conReferencias(v, artes, ids));
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, conReferencias(v, artes, ids)]),
    );
  }
  return valor;
}

/** El regreso: cada `{ "@arte": id }` vuelve a ser la cadena exacta. */
function sinReferencias(valor: unknown, artes: Record<string, string>): unknown {
  if (Array.isArray(valor)) return valor.map((v) => sinReferencias(v, artes));
  if (valor && typeof valor === "object") {
    const o = valor as Record<string, unknown>;
    const llaves = Object.keys(o);
    if (llaves.length === 1 && llaves[0] === REF && typeof o[REF] === "string") {
      const arte = artes[o[REF] as string];
      if (typeof arte === "string") return arte;
    }
    return Object.fromEntries(llaves.map((k) => [k, sinReferencias(o[k], artes)]));
  }
  return valor;
}

/** Las partidas como van al disco (sin `arte.proceso`, cada data URL una sola
 *  vez en `artes`) y su regreso. Las comparte el pedido levantado que falta
 *  mandar (`pedido-levantado.ts`), que guarda las mismas partidas. */
export function partidasADisco(
  partidas: readonly Partida[],
  sueltas: readonly DigitalizacionSuelta[] = [],
  /** El pedido LEVANTADO conserva la vista con puntada de los logotipos que
   *  eligieron «Así se va a bordar»: es la imagen que se firmó y la que debe
   *  viajar al NT si se reenvía tras una recarga. El borrador no la guarda
   *  (retomarlo pide firmar otra vez). */
  conservarPuntada = false,
): {
  partidas: Partida[];
  digitalizaciones?: DigitalizacionSuelta[];
  artes?: Record<string, string>;
} {
  const artes: Record<string, string> = {};
  const ids = new Map<string, string>();
  const fuera = conReferencias(sinProceso(partidas, conservarPuntada), artes, ids) as Partida[];
  /* El arte de una suelta en modo logo comparte la tabla con el de las
   * prendas: el mismo logotipo se guarda una sola vez. */
  const ds =
    sueltas.length > 0 ? (conReferencias(sueltas, artes, ids) as DigitalizacionSuelta[]) : null;
  return {
    partidas: fuera,
    ...(ds ? { digitalizaciones: ds } : {}),
    ...(Object.keys(artes).length > 0 ? { artes } : {}),
  };
}

/** Las digitalizaciones sueltas de regreso del disco (mismo `artes`). */
export function sueltasDeDisco(ds: unknown, artes: unknown): DigitalizacionSuelta[] {
  if (!Array.isArray(ds)) return [];
  return (
    artes && typeof artes === "object" ? sinReferencias(ds, artes as Record<string, string>) : ds
  ) as DigitalizacionSuelta[];
}

export function partidasDeDisco(partidas: unknown, artes: unknown): Partida[] {
  return (
    artes && typeof artes === "object"
      ? sinReferencias(partidas, artes as Record<string, string>)
      : partidas
  ) as Partida[];
}

export function guardarBorrador(b: Omit<Borrador, "v" | "en">): void {
  try {
    // Un pedido sin cliente ni partidas no es un borrador: es una pantalla
    // recién abierta, y guardarla solo dejaría basura en la tablet.
    if (
      b.encabezado.cliente.trim() === "" &&
      b.partidas.length === 0 &&
      (b.digitalizaciones?.length ?? 0) === 0
    ) {
      localStorage.removeItem(LLAVE);
      return;
    }
    const { partidas, digitalizaciones, artes } = partidasADisco(
      b.partidas,
      b.digitalizaciones ?? [],
    );
    const { digitalizaciones: _d, ...sinSueltas } = b;
    void _d;
    const disco: BorradorEnDisco = {
      ...sinSueltas,
      partidas,
      ...(digitalizaciones ? { digitalizaciones } : {}),
      v: VERSION,
      en: Date.now(),
    };
    if (artes) disco.artes = artes;
    try {
      localStorage.setItem(LLAVE, JSON.stringify(disco));
    } catch (e) {
      /* «Editar logotipo» (2026-11-13): la foto original del cliente es lo
       * más pesado del borrador. Si no cabe, se guarda sin ella antes que
       * perder el borrador entero. */
      const sinFoto = partidasADisco(sinRecibidaDelCliente(b.partidas), b.digitalizaciones ?? []);
      void e;
      const ligero: BorradorEnDisco = { ...disco, partidas: sinFoto.partidas };
      if (sinFoto.artes) ligero.artes = sinFoto.artes;
      else delete ligero.artes;
      if (sinFoto.digitalizaciones) ligero.digitalizaciones = sinFoto.digitalizaciones;
      localStorage.setItem(LLAVE, JSON.stringify(ligero));
    }
  } catch {
    /* Sin almacenamiento (modo privado, cuota llena) el pedido sigue vivo en
     * memoria: se pierde la red de seguridad, no la captura. Pero el borrador
     * que ya estaba en disco es de una captura ANTERIOR: si se queda, al
     * recargar se retoma algo más viejo sin avisar. Se borra. */
    olvidarBorrador();
  }
}

/** Las partidas sin la foto original del cliente (`arte.recibidaDelCliente`)
 *  ni el respaldo del recorte (`arte.sinRecortar`):
 *  el segundo intento de `guardarBorrador` cuando la cuota no alcanza. */
export function sinRecibidaDelCliente(partidas: readonly Partida[]): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([pos, e]) => {
          if (!e.arte?.recibidaDelCliente && !e.arte?.sinRecortar) return [pos, e];
          /* El respaldo del recorte también se suelta: sin él, «Volver a
           * recortar» parte del recorte vigente (el rectángulo sí se queda). */
          const { recibidaDelCliente: _fuera, sinRecortar: _respaldo, ...arte } = e.arte;
          return [pos, { ...e, arte }];
        }),
      ),
    })),
  }));
}

/** Las partidas sin `arte.proceso` en ninguna elección: ver arriba por qué no
 *  se guarda. No toca el pedido vivo; devuelve una copia. */
function sinProceso(partidas: readonly Partida[], conservarPuntada = false): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([pos, e]) => {
          if (!e.arte?.proceso) return [pos, e];
          /* El proceso va entero (sus campos son obligatorios y el PDF y la
           * ficha lo leen completo); la tabla `artes` guarda cada PNG una vez. */
          if (conservarPuntada && e.arte.imagenAlNt === "bordar" && e.arte.proceso.conPuntada)
            return [pos, e];
          const { proceso: _fuera, ...arte } = e.arte;
          return [pos, { ...e, arte }];
        }),
      ),
    })),
  }));
}

/** ¿Sigue vigente? La caducidad de ocho horas se revisa también con el
 *  borrador ya en memoria: una tablet que se queda toda la noche en la
 *  bienvenida no debe ofrecer (ni retomar) el pedido de ayer. */
export function borradorVigente(b: Pick<Borrador, "en">, ahora = Date.now()): boolean {
  return ahora - b.en <= HORAS_DE_VIDA * 3_600_000;
}

export function leerBorrador(): Borrador | null {
  try {
    const raw = localStorage.getItem(LLAVE);
    if (!raw) return null;
    const crudo = JSON.parse(raw) as Omit<BorradorEnDisco, "pagos"> & { pagos?: unknown };
    const { artes, ...resto } = crudo;
    const leido =
      artes && typeof artes === "object"
        ? {
            ...resto,
            partidas: sinReferencias(resto.partidas, artes) as Partida[],
            ...(resto.digitalizaciones
              ? { digitalizaciones: sueltasDeDisco(resto.digitalizaciones, artes) }
              : {}),
          }
        : resto;
    const b: Borrador | null =
      leido.v === VERSION && Array.isArray(leido.pagos)
        ? (leido as Borrador)
        : leido.v === 1
          ? { ...leido, v: VERSION, pagos: [] }
          : null;
    if (!b) {
      localStorage.removeItem(LLAVE);
      return null;
    }
    if (!borradorVigente(b)) {
      localStorage.removeItem(LLAVE);
      return null;
    }
    if (!Array.isArray(b.partidas) || typeof b.encabezado?.cliente !== "string") {
      localStorage.removeItem(LLAVE);
      return null;
    }
    return b;
  } catch {
    return null;
  }
}

export function olvidarBorrador(): void {
  try {
    localStorage.removeItem(LLAVE);
  } catch {
    /* nada que borrar si no hay almacenamiento */
  }
}

/** Cuánto tiempo lleva guardado, en palabras de mostrador. */
export function haceCuanto(en: number): string {
  const min = Math.round((Date.now() - en) / 60000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} ${min === 1 ? "minuto" : "minutos"}`;
  const h = Math.round(min / 60);
  return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
}
