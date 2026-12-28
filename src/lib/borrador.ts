import type { AvisoConfirmado } from "@/lib/avisos-prenda/registro";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { Pago } from "@/lib/pago";
import { conTodosLosJuegos } from "@/lib/personalizacion/grupos-de-piezas";
import {
  arteEnMemoria,
  guardarArtes,
  idDeContenido,
  leerArtes,
  olvidarArtes,
} from "@/lib/borrador-imagenes";
import { borradorSigueVigente } from "@/lib/retomar-borrador";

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
 * v50 (Diego, 2026-12-02: «me regresa a la primera pantalla»): aun así, con
 * un logotipo real la tabla `artes` pasaba de la cuota de localStorage, el
 * guardado se rendía y el borrador se BORRABA; tras la siguiente recarga no
 * había pedido. Ahora la tabla va a IndexedDB (`borrador-imagenes.ts`, cada
 * imagen con su id de contenido) y localStorage guarda sólo el JSON chico con
 * la lista de ids (`fuera`). Si IndexedDB falla, se intenta la tabla en
 * localStorage; si tampoco, el JSON se queda SIN imágenes y al retomar se
 * avisa «se perdió la imagen, vuelve a subirla» (`imagenesPerdidas`): nunca se
 * pierde el pedido entero por una imagen.
 *
 * Si ni el JSON chico cabe, se BORRA el borrador del disco: el `catch` vacío de
 * antes dejaba el borrador ANTERIOR y al recargar se retomaba una captura más
 * vieja sin avisar. Mejor ninguno que uno viejo.
 *
 * Cuándo se borra (2026-12-28, comentario 9, `retomar-borrador.ts`): al
 * levantar el pedido con su copia escrita, al descartarlo a sabiendas, y por
 * caducidad a las 72 h. Cerrar sesión, la sesión vencida, perder internet o
 * apagar la computadora YA NO lo borran: antes «Cerrar sesión» y la sesión
 * vencida (12 h) se lo llevaban, y caducaba a las 8 h.
 */

const LLAVE = "unitam:borrador";
/** Sube cuando cambie la forma del pedido. Un borrador de una versión que se
 * sabe migrar se migra (v1 → v2: no traía pagos, entra con `[]`); cualquier
 * otra se descarta en vez de restaurarse a medias. */
export const VERSION_BORRADOR = 2;
const VERSION = VERSION_BORRADOR;
/* 2026-12-28 (comentario 9): de 8 h a 72 h (`retomar-borrador.ts`). A las 8 h
 * el pedido de la tarde ya no estaba tras apagar la computadora en la noche. */

/** Las copias del ERP (`bridge-cliente.ts`) se vuelven a bajar solas; el pedido
 *  no. Si localStorage está lleno, se sueltan (de la más pesada a la más
 *  ligera) antes de rendirse: el mismo remedio que `sesion.ts` aplica a la
 *  sesión desde el 2026-12-07. */
const PREFIJO_COPIAS_DEL_ERP = "unitam:erp:";
function escribirLiberando(valor: string): void {
  try {
    localStorage.setItem(LLAVE, valor);
    return;
  } catch (e) {
    let copias: { k: string; peso: number }[] = [];
    try {
      copias = Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIJO_COPIAS_DEL_ERP))
        .map((k) => ({ k, peso: localStorage.getItem(k)?.length ?? 0 }))
        .sort((x, y) => y.peso - x.peso);
    } catch {
      throw e;
    }
    for (const c of copias) {
      localStorage.removeItem(c.k);
      try {
        localStorage.setItem(LLAVE, valor);
        console.warn("[borrador] se liberaron copias del ERP para guardar el pedido.");
        return;
      } catch {
        /* sigue soltando */
      }
    }
    throw e;
  }
}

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
  /** v50 · Imágenes de logotipo que no se pudieron recuperar del disco: su
   *  data URL vuelve vacía y la pantalla pide volver a subirlas. */
  imagenesPerdidas?: number | undefined;
  /** 2026-12-21 (C38) · Lo que un estudio tiene A MEDIAS (un recorte sin
   *  aplicar, una medida escrita sin guardar), por clave del estudio. Sólo
   *  valores chicos y serializables. Opcional: no sube la versión. */
  estudios?: Record<string, unknown> | undefined;
  /** 2026-12-21 · Combinaciones de hilo por logotipo
   *  (`personalizacion/combinaciones-de-hilo.ts`). Opcional: no sube la versión. */
  combinaciones?:
    import("@/lib/personalizacion/combinaciones-de-hilo").CombinacionesDelPedido | undefined;
};

/** Lo que va al disco: el borrador con cada data URL cambiada por su
 *  referencia, más la tabla opcional que las guarda una sola vez. */
type BorradorEnDisco = Borrador & {
  artes?: Record<string, string>;
  /** v50 · Ids de las imágenes que viven en IndexedDB, no aquí. */
  fuera?: string[];
};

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

/** El regreso: cada `{ "@arte": id }` vuelve a ser la cadena exacta. Con
 *  `perdidas`, una referencia sin imagen vuelve como cadena VACÍA (nunca una
 *  de relleno) y se cuenta. */
function sinReferencias(
  valor: unknown,
  artes: Record<string, string>,
  perdidas?: { n: number },
): unknown {
  if (Array.isArray(valor)) return valor.map((v) => sinReferencias(v, artes, perdidas));
  if (valor && typeof valor === "object") {
    const o = valor as Record<string, unknown>;
    const llaves = Object.keys(o);
    if (llaves.length === 1 && llaves[0] === REF && typeof o[REF] === "string") {
      const arte = artes[o[REF] as string];
      if (typeof arte === "string") return arte;
      if (perdidas) {
        perdidas.n++;
        return "";
      }
    }
    return Object.fromEntries(llaves.map((k) => [k, sinReferencias(o[k], artes, perdidas)]));
  }
  return valor;
}

/** Cambia cada `{ "@arte": id }` por `{ "@arte": nuevo[id] }`. */
function renombrarReferencias(valor: unknown, nuevo: Record<string, string>): unknown {
  if (Array.isArray(valor)) return valor.map((v) => renombrarReferencias(v, nuevo));
  if (valor && typeof valor === "object") {
    const o = valor as Record<string, unknown>;
    const llaves = Object.keys(o);
    if (llaves.length === 1 && llaves[0] === REF && typeof o[REF] === "string")
      return { [REF]: nuevo[o[REF] as string] ?? o[REF] };
    return Object.fromEntries(llaves.map((k) => [k, renombrarReferencias(o[k], nuevo)]));
  }
  return valor;
}

/** Cache del id de contenido: el mismo PNG no se vuelve a recorrer en cada
 *  guardado. */
const idsDeContenido = new Map<string, string>();
function idCacheado(s: string): string {
  let id = idsDeContenido.get(s);
  if (id === undefined) {
    if (idsDeContenido.size > 64) idsDeContenido.clear();
    id = idDeContenido(s);
    idsDeContenido.set(s, id);
  }
  return id;
}

/** Las partidas como van al disco (sin `arte.proceso`, cada data URL una sola
 *  vez en `artes`) y su regreso. Las comparte el pedido levantado que falta
 *  mandar (`pedido-levantado.ts`), que guarda las mismas partidas. */
export function partidasADisco(
  partidas: readonly Partida[],
  sueltas: readonly DigitalizacionSuelta[] = [],
  /** El pedido LEVANTADO conserva la vista con puntada de los logotipos que
   *  eligieron «Así se va a bordar»: es la imagen que se firmó y la que debe
   *  viajar al NT si se reenvía tras una recarga. Desde el 2026-12-21 el
   *  borrador también la guarda (la firma no: retomarlo pide firmar otra vez). */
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

/** Cómo quedó un guardado (C38 «lo capturado no se pierde», 2026-12-21):
 *   · "guardado"      todo en el disco.
 *   · "sin-foto"      no cupo: se guardó sin la foto original del cliente ni el
 *                     respaldo del recorte (`sinRecibidaDelCliente`), que es el
 *                     reintento que `calculo.ts` promete.
 *   · "sin-imagenes"  el pedido sí, las imágenes no (al retomar se piden).
 *   · "fallo"         nada se pudo escribir; el borrador viejo se borró. */
export type ResultadoDeGuardado = "guardado" | "sin-foto" | "sin-imagenes" | "fallo";

/** El borrador como va a localStorage y la tabla de imágenes por id de
 *  contenido (`null` si no lleva ninguna). */
function armarDisco(
  b: Omit<Borrador, "v" | "en">,
  fuente: readonly Partida[],
): { disco: BorradorEnDisco; porId: Record<string, string> | null } {
  /* La vista con puntada de «Así se va a bordar» SÍ va (2026-12-21): es lo
   * que el NT recibe cuando `imagenAlNt === "bordar"`, y sin ella una recarga
   * mandaba otra imagen. La firma sigue sin guardarse. */
  const { partidas, digitalizaciones, artes } = partidasADisco(
    fuente,
    b.digitalizaciones ?? [],
    true,
  );
  const { digitalizaciones: _d, imagenesPerdidas: _p, ...sinSueltas } = b as Borrador;
  void _d;
  void _p;
  let disco: BorradorEnDisco = {
    ...sinSueltas,
    partidas,
    ...(digitalizaciones ? { digitalizaciones } : {}),
    v: VERSION,
    en: Date.now(),
  };
  if (!artes) return { disco, porId: null };
  /* Ids de contenido: el mismo PNG es la misma llave en IndexedDB entre
   * guardados, y la poda sabe qué sobra. */
  const nuevo: Record<string, string> = {};
  const porId: Record<string, string> = {};
  for (const [a, v] of Object.entries(artes)) {
    const h = idCacheado(v);
    nuevo[a] = h;
    porId[h] = v;
  }
  disco = renombrarReferencias(disco, nuevo) as BorradorEnDisco;
  disco.fuera = Object.keys(porId);
  return { disco, porId };
}

/** Guarda el borrador y DICE cómo quedó. El JSON chico se escribe en
 *  localStorage AL INSTANTE (síncrono: sobrevive a un `pagehide`); las imágenes
 *  van a IndexedDB y la promesa resuelve cuando quedaron escritas. */
export function guardarBorradorConResultado(
  b: Omit<Borrador, "v" | "en">,
): Promise<ResultadoDeGuardado> {
  try {
    // Un pedido sin cliente ni partidas no es un borrador: es una pantalla
    // recién abierta, y guardarla solo dejaría basura en la tablet.
    if (
      b.encabezado.cliente.trim() === "" &&
      b.partidas.length === 0 &&
      (b.digitalizaciones?.length ?? 0) === 0
    ) {
      olvidarBorrador();
      return Promise.resolve("guardado");
    }
    const { disco, porId } = armarDisco(b, b.partidas);
    escribirLiberando(JSON.stringify(disco));
    if (!porId) return Promise.resolve("guardado");
    /* Sin IndexedDB: la tabla en localStorage, si cabe. Si no cabe, el JSON se
     * queda sin imágenes y al retomar se avisa que hay que volver a subirlas.
     * El pedido no se pierde. */
    const enLocalStorage = (): ResultadoDeGuardado => {
      try {
        escribirLiberando(JSON.stringify({ ...disco, artes: porId }));
        return "guardado";
      } catch {
        console.warn("[borrador] las imágenes no caben en el disco; el pedido sí se guardó.");
        return "sin-imagenes";
      }
    };
    return guardarArtes(porId).then(
      () => "guardado" as const,
      () => {
        /* EL REINTENTO SIN LA FOTO: la original del cliente y el respaldo del
         * recorte son lo más pesado y lo único prescindible. */
        const ligero = armarDisco(b, sinRecibidaDelCliente(b.partidas));
        const n = Object.keys(ligero.porId ?? {}).length;
        if (n >= Object.keys(porId).length) return enLocalStorage();
        return guardarArtes(ligero.porId ?? {}).then(() => {
          try {
            escribirLiberando(JSON.stringify(ligero.disco));
            console.warn("[borrador] se guardó sin la foto original del cliente.");
            return "sin-foto" as const;
          } catch {
            return enLocalStorage();
          }
        }, enLocalStorage);
      },
    );
  } catch {
    /* Sin almacenamiento (modo privado, cuota llena aun sin imágenes) el
     * pedido sigue vivo en memoria: se pierde la red de seguridad, no la
     * captura. Pero el borrador que ya estaba en disco es de una captura
     * ANTERIOR: si se queda, al recargar se retoma algo más viejo sin avisar.
     * Se borra, y se dice en la consola. */
    console.error("[borrador] no se pudo guardar el borrador en el disco.");
    olvidarBorrador();
    return Promise.resolve("fallo");
  }
}

/** Lo de siempre: guarda y resuelve al terminar (`recarga-por-chunk` la espera). */
export function guardarBorrador(b: Omit<Borrador, "v" | "en">): Promise<void> {
  return guardarBorradorConResultado(b).then(() => undefined);
}

/** Las partidas sin la foto original del cliente (`arte.recibidaDelCliente`)
 *  ni el respaldo del recorte (`arte.sinRecortar`):
 *  el segundo intento de `guardarBorrador` cuando la cuota no alcanza. */
export function sinRecibidaDelCliente(partidas: readonly Partida[]): Partida[] {
  return partidas.map((p) => ({
    ...p,
    /* Todos los grupos de piezas de la talla (2026-12-09): los apartados traen
     * sus propios artes y pesan igual en la cuota. */
    renglones: p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego) =>
        Object.fromEntries(
          Object.entries(juego).map(([pos, e]) => {
            if (!e.arte?.recibidaDelCliente && !e.arte?.sinRecortar) return [pos, e];
            /* El respaldo del recorte también se suelta: sin él, «Volver a
             * recortar» parte del recorte vigente (el rectángulo sí se queda). */
            const { recibidaDelCliente: _fuera, sinRecortar: _respaldo, ...arte } = e.arte;
            return [pos, { ...e, arte }];
          }),
        ),
      ),
    ),
  }));
}

/** Las partidas sin `arte.proceso` en ninguna elección: ver arriba por qué no
 *  se guarda. No toca el pedido vivo; devuelve una copia. */
function sinProceso(partidas: readonly Partida[], conservarPuntada = false): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego) =>
        Object.fromEntries(
          Object.entries(juego).map(([pos, e]) => {
            if (!e.arte?.proceso) return [pos, e];
            /* El proceso va entero (sus campos son obligatorios y el PDF y la
             * ficha lo leen completo); la tabla `artes` guarda cada PNG una vez. */
            if (conservarPuntada && e.arte.imagenAlNt === "bordar" && e.arte.proceso.conPuntada)
              return [pos, e];
            const { proceso: _fuera, ...arte } = e.arte;
            return [pos, { ...e, arte }];
          }),
        ),
      ),
    ),
  }));
}

/** ¿Sigue vigente? La caducidad (72 h desde el 2026-12-28; antes 8 h) se revisa
 *  también con el borrador ya en memoria. */
export function borradorVigente(b: Pick<Borrador, "en">, ahora = Date.now()): boolean {
  return borradorSigueVigente(b.en, ahora);
}

type Crudo = Omit<BorradorEnDisco, "pagos"> & { pagos?: unknown };

/** undefined = no hay; null = hay pero no se entiende. */
function crudoDelDisco(): Crudo | null | undefined {
  try {
    const raw = localStorage.getItem(LLAVE);
    return raw ? (JSON.parse(raw) as Crudo) : undefined;
  } catch {
    return null;
  }
}

function interpretar(crudo: Crudo, externas: Record<string, string>): Borrador | null {
  const { artes: tabla, fuera, ...resto } = crudo;
  const artes = { ...externas, ...(tabla && typeof tabla === "object" ? tabla : {}) };
  const perdidas = { n: 0 };
  const leido =
    tabla || fuera
      ? {
          ...resto,
          partidas: sinReferencias(resto.partidas, artes, perdidas) as Partida[],
          ...(resto.digitalizaciones
            ? {
                digitalizaciones: sinReferencias(
                  resto.digitalizaciones,
                  artes,
                  perdidas,
                ) as DigitalizacionSuelta[],
              }
            : {}),
        }
      : resto;
  const b: Borrador | null =
    leido.v === VERSION && Array.isArray(leido.pagos)
      ? (leido as Borrador)
      : leido.v === 1
        ? { ...leido, v: VERSION, pagos: [] }
        : null;
  if (!b || !borradorVigente(b)) return null;
  if (!Array.isArray(b.partidas) || typeof b.encabezado?.cliente !== "string") return null;
  /* Se cuentan IMÁGENES distintas, no los lugares donde se repiten. */
  const sinImagen = (fuera ?? []).filter((id) => !(id in artes)).length;
  return perdidas.n > 0 ? { ...b, imagenesPerdidas: Math.max(1, sinImagen) } : b;
}

/** Lectura síncrona: resuelve las imágenes que ya estén en memoria. Sirve
 *  para saber SI hay borrador; para retomarlo completo, `leerBorradorCompleto`. */
export function leerBorrador(): Borrador | null {
  const crudo = crudoDelDisco();
  if (crudo === undefined) return null;
  const externas: Record<string, string> = {};
  for (const id of crudo?.fuera ?? []) {
    const v = arteEnMemoria(id);
    if (v !== undefined) externas[id] = v;
  }
  const b = crudo ? interpretar(crudo, externas) : null;
  if (!b) olvidarBorrador();
  return b;
}

/** El borrador con sus imágenes de IndexedDB. Una imagen que no aparezca no
 *  tumba el borrador: vuelve vacía y `imagenesPerdidas` lo cuenta. */
export async function leerBorradorCompleto(): Promise<Borrador | null> {
  const crudo = crudoDelDisco();
  if (crudo === undefined) return null;
  const externas = crudo?.fuera?.length ? await leerArtes(crudo.fuera) : {};
  const b = crudo ? interpretar(crudo, externas) : null;
  if (!b) olvidarBorrador();
  return b;
}

export function olvidarBorrador(): void {
  try {
    localStorage.removeItem(LLAVE);
  } catch {
    /* nada que borrar si no hay almacenamiento */
  }
  void olvidarArtes();
}

/** Cuánto tiempo lleva guardado, en palabras de mostrador. */
export function haceCuanto(en: number): string {
  const min = Math.round((Date.now() - en) / 60000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} ${min === 1 ? "minuto" : "minutos"}`;
  const h = Math.round(min / 60);
  return `hace ${h} ${h === 1 ? "hora" : "horas"}`;
}
