/* EL PUENTE · del pedido vivo a la Ficha de Logotipo.
 *
 * QUÉ PROBLEMA CIERRA. `armarFicha` existe y está probada, pero nadie la
 * llamaba desde un pedido real: el cierre mandaba `ficha: null` al PDF y todo
 * lo decidido sobre el logotipo —posiciones, medidas, aro, hilos, fondo— se
 * quedaba dentro de la pantalla del bordado. La ficha sólo se imprimía en la
 * ruta suelta del ajuste, con los datos de esa pantalla.
 *
 * AQUÍ NO SE DECIDE NADA. Se lee el estado del pedido y se traduce a
 * `EntradaDeFicha`. La única cuenta que se hace es el ajuste contra las reglas
 * del ERP (`ajustarLogotipo`), que es el MISMO motor que usa el estudio: si
 * este puente midiera por su cuenta, el papel y la pantalla dirían dos cosas
 * distintas del mismo logotipo.
 *
 * LO QUE EL PEDIDO NO TIENE VA `null`, y `armarFicha` lo levanta como
 * pendiente. Hoy pasa con la tela de muestra —en mostrador no se pregunta— y
 * con el fondo cuando el arte no pasó por la parada que lo decide.
 *
 * LA FICHA ES DEL LOGOTIPO, NO DE LA PRENDA. Un pedido con el mismo emblema en
 * cinco modelos tiene UNA ficha con cinco posiciones; uno con dos emblemas
 * distintos tiene dos fichas. Por eso se agrupa por arte × tamaño × técnica,
 * que es lo que hace de un logotipo un trabajo distinto para Diseño.
 */

import { medidaEnTexto as medidaCmTxt } from "@/lib/medida-del-logotipo-cm";
import { useSyncExternalStore } from "react";
import {
  ajustarLogotipo,
  clavePosicion,
  describirMaximo,
  esFallo,
  posicionesDelModelo,
} from "@/lib/ajuste-logo";
import { arteALaMedida, type ArteVectorial, type DecisionDeFondo } from "@/lib/arte-vectorial";
import type { EleccionDelArte } from "@/lib/eleccion-del-arte";
import type { SalidaDelPortal } from "@/components/erp/bordado/portal/PortalDelLogotipo";
import { claveLogotipo, medidaServicio } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import type { ArteAjustado, Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { digitalizacionesDe } from "@/lib/digitalizacion";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import {
  armarFicha,
  type EntradaDeFicha,
  type FichaLogotipo,
  type PosicionDeLaFicha,
} from "@/lib/ficha-logotipo";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import type { ProcesoDelArte } from "@/lib/pdf/entrada";
import { CLAVE_ARTE_DEL_CLIENTE, esArteIncrustado } from "@/lib/logos-norte-url";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { medidaDeTamano } from "@/lib/limites-bordado";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { listaValida } from "@/lib/precios";
import { CATALOGO_REAL_CARGADO } from "@/lib/telas-muestra";

/* ── LO QUE SE DECIDIÓ SOBRE UN ARTE ────────────────────────────────────────
 *
 * El fondo y el mapa de hilos se deciden en el momento de armar y se imprimen
 * en el de cerrar, y entre los dos momentos el paso del bordado se desmonta:
 * `fondos` y `mapas` viven en el estado de `Paso3Bordado` y morían ahí.
 *
 * SU SITIO ES EL PEDIDO —un campo en `Eleccion`, junto al contorno que ya
 * viaja en `arte`— y está pedido al orquestador; mientras tanto se guardan
 * aquí, keyados por DÓNDE VA EL BORDADO: partida + posición.
 *
 * Y NO POR EL ARTE, aunque la decisión sea del arte. El motivo es concreto:
 * decir «conservar el fondo» CAMBIA el arte en el mismo gesto —se vuelve a la
 * versión con fondo—, así que una llave sacada de la imagen apuntaría al
 * archivo que acaba de dejar de existir. La partida y la posición no se mueven
 * mientras se decide.
 *
 * NO ES UNA SEGUNDA VERDAD DEL PEDIDO: aquí no vive ningún dato que el pedido
 * también tenga. Es lo que hoy no tiene dónde vivir. */
type DecisionesDelArte = {
  fondo: DecisionDeFondo | null;
  mapa: MapaDeHilos | null;
  /** EL ARTE VECTORIAL DEL PORTAL, que es lo que va dentro de la carpeta de
   *  Diseño. Se guarda aquí por lo mismo que el fondo y los hilos: se produce
   *  en el momento de armar y se entrega en el de cerrar, y entre los dos el
   *  estudio se desmonta.
   *
   *  LOS TRES ESTADOS SON DISTINTOS Y NO SE COLAPSAN:
   *   · `undefined` — este arte nunca pasó por el portal (se recibió por el
   *     camino corto, o es un logotipo del catálogo del ERP).
   *   · `null` — pasó y se siguió por la ruta de escape: `sin-vectorizar`.
   *   · un `ArteVectorial` — hay vector y hay carpeta que armar.
   *
   *  Colapsar los dos primeros en «no hay vector» haría que la pantalla del
   *  cierre diera la misma explicación a dos cosas que se arreglan distinto:
   *  una se arregla abriendo AJUSTAR LOGOTIPO, la otra no se arregla. */
  arte?: ArteVectorial | null;
  /** QUÉ ARTE SE VA A BORDAR, decidido en la parada 3 del portal: el vector
   *  aprobado o la alterna que viaja en su lugar, con su declaración. */
  eleccion?: EleccionDelArte | null;
  /** Lo que el portal entregó, entero. Sirve para que el ajuste, al volver a
   *  abrirse, no pida otra vez las tres decisiones que ya se tomaron. Vive en
   *  memoria: una recarga de la página vuelve a pedir el portal. */
  salida?: SalidaDelPortal;
};

/* ── LO QUE DECIDIÓ EL AJUSTE, DENTRO DE LA ELECCIÓN ───────────────────────
 *
 * La medida, el aro, la clave, la posición del ERP contra la que se resolvió y
 * si la medida la fijó una persona se escriben en `Eleccion.arte` —el pedido,
 * tipo `ArteAjustado` de `calculo.ts`—, no en el estado de la pantalla: de ahí
 * los leen la prenda, el carrito, la ficha, la firma y el PDF. */
export const arteConAjuste = (e: Pick<Eleccion, "arte"> | null | undefined): ArteAjustado | null =>
  e?.arte ?? null;

/** Cuánto mide lo que se va a bordar, si el ajuste ya lo resolvió. */
export function medidaDelAjuste(
  e: Pick<Eleccion, "arte"> | null | undefined,
): { anchoCm: number; altoCm: number; posicion: string } | null {
  const a = arteConAjuste(e);
  if (!a?.posicionAjuste || a.anchoCm == null || a.altoCm == null) return null;
  return { anchoCm: a.anchoCm, altoCm: a.altoCm, posicion: a.posicionAjuste };
}

/** Lo que se dice cuando la prenda no tiene posiciones en el catálogo del ERP.
 *  El ERP no hereda la posición de otra prenda ni convierte tallas: sin
 *  medida no deja guardar y manda a Bordados (UscPedidosEdit.cs:2415,
 *  :2469-2489). */
export const SIN_POSICIONES_DEL_MODELO =
  "Este modelo no tiene posiciones de bordado en el catálogo. Consulta a Bordados.";

const decisiones = new Map<string, DecisionesDelArte>();
const oyentes = new Set<() => void>();
/** Cambia con cada decisión. `useSyncExternalStore` compara esto, no el Map. */
let version = 0;
/* EL TOPE NO PUEDE TIRAR EL VECTOR DEL PEDIDO QUE SE ESTÁ ATENDIENDO. Eran 24,
 * y un pedido con «el mismo logotipo en todas» y «aplicar a todas las
 * familias» pasa de 24 bordados sin esfuerzo: los primeros —los que tenían el
 * vector— se caían, y el cierre decía que el logotipo nunca pasó por el camino
 * automático. Ahora el tope es holgado y lo que de verdad libera la memoria es
 * `podarDecisiones`, que el cierre llama con las partidas vivas: se va lo de
 * atenciones anteriores, nunca lo de ésta. */
const MAX_BORDADOS = 400;

const avisar = () => {
  version += 1;
  for (const o of oyentes) o();
  programarGuardadoDeDecisiones();
};

/* ── LO DECIDIDO SOBREVIVE A LA RECARGA (C16, 2026-12-21) ──────────────────
 *
 * La salida del portal, la elección del arte y el vector vivían sólo en este
 * `Map`: una recarga a la mitad dejaba al resumen, al PDF y al NT sin lo
 * escogido. Ahora el mapa entero se escribe en IndexedDB (trae SVG y PNG: no
 * cabe ni debe ir en el almacén del borrador, y por eso NO toca el borrador ni su
 * versión) y se vuelve a leer al cargar la página.
 *
 *  · Lo que ya se decidió en ESTA carga manda sobre lo leído del disco.
 *  · Lo de otra atención no contesta por ésta: los ids de partida no se
 *    reciclan y `podarDecisiones` (el cierre) lo saca también del disco. */
const DB_DECISIONES = "unitam-decisiones";
const ALMACEN_DECISIONES = "bordados";
const LLAVE_DECISIONES = "todas";
type Guardadas = [string, DecisionesDelArte][];

/** Lo que se escribe: las decisiones por bordado, en su orden. */
export const decisionesAGuardar = (): Guardadas => [...decisiones.entries()];

/** Mete lo leído del disco SIN pisar lo decidido en esta carga. Devuelve
 *  cuántos bordados recuperó. Lo que no tenga forma de decisión se ignora. */
export function restaurarDecisiones(guardadas: unknown): number {
  if (!Array.isArray(guardadas)) return 0;
  let n = 0;
  for (const par of guardadas) {
    if (!Array.isArray(par) || typeof par[0] !== "string" || !par[1] || typeof par[1] !== "object")
      continue;
    if (decisiones.has(par[0])) continue;
    decisiones.set(par[0], par[1] as DecisionesDelArte);
    n += 1;
  }
  if (n > 0) {
    version += 1;
    for (const o of oyentes) o();
  }
  return n;
}

function abrirDecisiones(): Promise<IDBDatabase | null> {
  return new Promise((resolver) => {
    try {
      if (typeof indexedDB === "undefined") return resolver(null);
      const pet = indexedDB.open(DB_DECISIONES, 1);
      pet.onupgradeneeded = () => {
        if (!pet.result.objectStoreNames.contains(ALMACEN_DECISIONES))
          pet.result.createObjectStore(ALMACEN_DECISIONES);
      };
      pet.onsuccess = () => resolver(pet.result);
      pet.onerror = () => resolver(null);
      pet.onblocked = () => resolver(null);
    } catch {
      resolver(null);
    }
  });
}

let relojDeDecisiones: ReturnType<typeof setTimeout> | null = null;
function programarGuardadoDeDecisiones(): void {
  if (typeof indexedDB === "undefined") return;
  if (relojDeDecisiones) clearTimeout(relojDeDecisiones);
  relojDeDecisiones = setTimeout(() => {
    relojDeDecisiones = null;
    void guardarDecisionesAhora();
  }, 300);
}

/** Escribe YA lo decidido. Nunca truena: sin disco, la recarga se comporta
 *  como antes (lo decidido se vuelve a recorrer). */
export async function guardarDecisionesAhora(): Promise<boolean> {
  const db = await abrirDecisiones();
  if (!db) return false;
  return new Promise((resolver) => {
    try {
      const tx = db.transaction(ALMACEN_DECISIONES, "readwrite");
      tx.objectStore(ALMACEN_DECISIONES).put(decisionesAGuardar(), LLAVE_DECISIONES);
      tx.oncomplete = () => resolver(true);
      tx.onerror = () => resolver(false);
      tx.onabort = () => resolver(false);
    } catch {
      /* Algo no se pudo clonar: no se guarda a medias. */
      resolver(false);
    } finally {
      db.close();
    }
  });
}

/** Lee del disco lo decidido antes de la recarga. Se llama una vez al cargar. */
export async function leerDecisionesGuardadas(): Promise<number> {
  const db = await abrirDecisiones();
  if (!db) return 0;
  return new Promise((resolver) => {
    try {
      const pet = db
        .transaction(ALMACEN_DECISIONES, "readonly")
        .objectStore(ALMACEN_DECISIONES)
        .get(LLAVE_DECISIONES);
      pet.onsuccess = () => resolver(restaurarDecisiones(pet.result));
      pet.onerror = () => resolver(0);
    } catch {
      resolver(0);
    } finally {
      db.close();
    }
  });
}
if (typeof indexedDB !== "undefined" && typeof window?.addEventListener === "function") {
  void leerDecisionesGuardadas();
  /* Al ocultar o salir se escribe lo pendiente sin esperar la pausa. */
  window.addEventListener("pagehide", () => void guardarDecisionesAhora());
}

/** Sólo para pruebas: como si la página se cargara sin nada decidido. */
export function olvidarDecisionesEnMemoria(): void {
  decisiones.clear();
}

/** Dónde va el bordado del que se está decidiendo algo. Los ids de partida no
 *  se reciclan entre pedidos, así que una entrada de otra atención no puede
 *  contestar por ésta. */
export const claveDelBordado = (partidaId: string, posicion: string): string =>
  `${partidaId}::${posicion}`;

/** Lo que una persona decidió del fondo del arte de ESTE bordado. */
export function recordarFondo(
  partidaId: string,
  posicion: string,
  fondo: DecisionDeFondo | null,
): void {
  guardar(claveDelBordado(partidaId, posicion), (d) => ({ ...d, fondo }));
}

/** Los hilos que se leyeron para el arte de ESTE bordado. */
export function recordarMapa(partidaId: string, posicion: string, mapa: MapaDeHilos | null): void {
  guardar(claveDelBordado(partidaId, posicion), (d) => ({ ...d, mapa }));
}

/** El vector que el portal del estudio trazó para el arte de ESTE bordado.
 *
 *  `null` es la ruta de escape (`sin-vectorizar`), y se anota igual: que
 *  alguien decidiera seguir sin vector es un dato, no un silencio.
 *
 *  `undefined` es OTRA COSA y por eso borra el campo en vez de escribirlo:
 *  significa «este bordado volvió a estar antes del portal», que es lo que
 *  pasa cuando entra un arte nuevo. Escribir `null` ahí haría que el cierre
 *  dijera que alguien siguió sin vectorizar un logotipo que nadie miró. */
export function recordarArteVectorial(
  partidaId: string,
  posicion: string,
  arte: ArteVectorial | null | undefined,
): void {
  guardar(claveDelBordado(partidaId, posicion), (d) => {
    if (arte === undefined) {
      const { arte: _fuera, ...resto } = d;
      return resto;
    }
    return { ...d, arte };
  });
}

/** La decisión de la parada 3 del portal para ESTE bordado. */
export function recordarEleccionDelArte(
  partidaId: string,
  posicion: string,
  eleccion: EleccionDelArte | null,
): void {
  guardar(claveDelBordado(partidaId, posicion), (d) => ({ ...d, eleccion }));
}

/** Lo que entregó el portal para ESTE bordado, con su elección del arte.
 *  `undefined` lo olvida: entró un arte nuevo y el portal se vuelve a
 *  recorrer. */
export function recordarSalidaDelPortal(
  partidaId: string,
  posicion: string,
  salida: SalidaDelPortal | undefined,
): void {
  guardar(claveDelBordado(partidaId, posicion), (d) => {
    if (salida === undefined) {
      const { salida: _s, eleccion: _e, ...resto } = d;
      return resto;
    }
    return { ...d, salida, eleccion: salida.eleccion ?? null };
  });
}

const CAMPOS: readonly (keyof DecisionesDelArte)[] = [
  "fondo",
  "mapa",
  "arte",
  "eleccion",
  "salida",
];

function guardar(clave: string, f: (d: DecisionesDelArte) => DecisionesDelArte): void {
  const antes = decisiones.get(clave) ?? { fondo: null, mapa: null };
  const ahora = f(antes);
  /* Y el `undefined` no se confunde con el `null`: si el campo se estrenó,
   * hay cambio aunque los dos valores «no sean nada». */
  if (CAMPOS.every((k) => antes[k] === ahora[k] && k in antes === k in ahora)) return;
  decisiones.delete(clave);
  decisiones.set(clave, ahora);
  while (decisiones.size > MAX_BORDADOS) {
    const primera = decisiones.keys().next();
    if (primera.done) break;
    decisiones.delete(primera.value);
  }
  avisar();
}

/** Olvida lo decidido sobre bordados de partidas que ya no están en el pedido
 *  —de una atención anterior, o una partida que se quitó—. Lo de las partidas
 *  vivas no se toca, sea cuanto sea. */
export function podarDecisiones(partidasVivas: Iterable<string>): void {
  const vivas = new Set(partidasVivas);
  let cambio = false;
  for (const clave of [...decisiones.keys()]) {
    const partida = clave.slice(0, clave.lastIndexOf("::"));
    if (vivas.has(partida)) continue;
    decisiones.delete(clave);
    cambio = true;
  }
  if (cambio) avisar();
}

export const decisionesDe = (partidaId: string, posicion: string): DecisionesDelArte =>
  decisiones.get(claveDelBordado(partidaId, posicion)) ?? { fondo: null, mapa: null };

/** El bordado cambió de lugar en la prenda: lo decidido sobre su arte se va
 *  con él. Sin esto, mover el logotipo del pecho izquierdo al derecho dejaba
 *  el fondo, los hilos y el vector anotados contra un lugar ya vacío. */
export function moverDecisiones(partidaId: string, desde: string, hacia: string): void {
  const d = decisiones.get(claveDelBordado(partidaId, desde));
  if (!d || desde === hacia) return;
  decisiones.delete(claveDelBordado(partidaId, desde));
  guardar(claveDelBordado(partidaId, hacia), () => d);
}

/** Repinta la pantalla del cierre cuando se decide algo del arte. */
export function useDecisionesDelArte(): number {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => version,
    () => version,
  );
}

/* ── El puente ─────────────────────────────────────────────────────────────*/

/** Dónde se usa un logotipo dentro del pedido: una posición de una talla de
 *  una partida. Cada uso acaba siendo una posición de la ficha. */
export type UsoDelLogotipo = {
  partida: Partida;
  renglon: RenglonTalla;
  /** Clave de posición del catálogo del ERP. */
  posicion: string;
  eleccion: Eleccion;
};

export type LogotipoDelPedido = {
  llave: string;
  /** El código del catálogo del ERP, o `null` si el arte lo trajo el cliente y
   *  todavía no tiene folio. No se inventa uno. */
  codigo: string | null;
  /** El arte incrustado, cuando lo trajo el cliente. */
  arte: string | null;
  eleccion: Eleccion;
  usos: UsoDelLogotipo[];
};

/** La identidad del arte, corta. Una data URL de 400 KB no se usa de llave: se
 *  toma su tamaño y sus puntas, que basta para distinguir dos artes y no
 *  arrastra el archivo entero a un índice. Se mira `logoNombre` primero porque
 *  ahí es donde viaja el arte del cliente: `logo` queda en `ARTE-CLIENTE`, que
 *  es el mismo centinela para todos y agruparía por él dos emblemas
 *  distintos del mismo pedido. */
export function claveDeArte(e: Eleccion): string {
  const v = esArteIncrustado(e.logoNombre)
    ? e.logoNombre
    : (e.logo || "").trim() || (e.logoNombre || "").trim();
  if (!v) return "(arte sin clave)";
  if (!esArteIncrustado(v)) return v;
  return `data:${v.length}:${v.slice(22, 54)}:${v.slice(-24)}`;
}

/** El código del ERP, si lo hay. `ARTE-CLIENTE` y las data URL no son códigos:
 *  son la marca de un arte que todavía no tiene folio. */
export function codigoDelLogotipo(e: Eleccion): string | null {
  const clave = (e.logo || "").trim();
  if (clave === "" || clave === CLAVE_ARTE_DEL_CLIENTE || esArteIncrustado(clave)) return null;
  return clave;
}

/** El arte incrustado del cliente, venga en `logo` o en `logoNombre`. */
export function arteDelLogotipo(e: Eleccion): string | null {
  if (esArteIncrustado(e.logo)) return e.logo;
  if (esArteIncrustado(e.logoNombre)) return e.logoNombre;
  return null;
}

/** La imagen que viaja al NT: vive en `@/lib/imagen-al-nt` (la usa también
 *  el plan, que no puede importar de un componente). */
export { arteAlNtDe };

/** Los logotipos del pedido, agrupados. Sólo los de imagen: un texto bordado
 *  no tiene arte, ni hilos leídos, ni fondo que decidir. */
export function logotiposDelPedido(partidas: readonly Partida[]): LogotipoDelPedido[] {
  const porLlave = new Map<string, LogotipoDelPedido>();
  for (const partida of partidas) {
    /* Grupos de piezas (2026-12-09): un logotipo que sólo va en un grupo
     * apartado también es del pedido y lleva su ficha. Sin grupos, los mismos
     * renglones. */
    for (const renglon of renglonesPorGrupo(partida.renglones)) {
      if (renglon.cantidad <= 0) continue;
      for (const [posicion, eleccion] of Object.entries(renglon.elecciones)) {
        if (eleccion.modo !== "imagen" || !eleccion.logo) continue;
        /* Comentario 8 (2026-12-21): cada combinación de hilos de un logotipo
         * NUEVO es su propia alta (su imagen y sus hilos), como en
         * `llaveDelLogoNuevo`. La base no tiene id: la llave de siempre. */
        const combinacion =
          eleccion.arteDelCliente && eleccion.combinacionId ? `::${eleccion.combinacionId}` : "";
        const llave = `${claveDeArte(eleccion)}::${eleccion.tamano}::${eleccion.tipo}${combinacion}`;
        const ya = porLlave.get(llave);
        if (ya) {
          ya.usos.push({ partida, renglon, posicion, eleccion });
          continue;
        }
        porLlave.set(llave, {
          llave,
          codigo: codigoDelLogotipo(eleccion),
          arte: arteDelLogotipo(eleccion),
          eleccion,
          usos: [{ partida, renglon, posicion, eleccion }],
        });
      }
    }
  }
  return [...porLlave.values()];
}

/** La medida con la que se entra al ajuste. Primero la que dejó el compilador
 *  en el pedido —esa la midió una persona sobre el arte—; si no hay, la del
 *  artículo real del tamaño elegido (Lista de Precios OFICIAL). Si tampoco,
 *  `null`: no se inventa un centímetro. */
function medidaDeEntrada(e: Eleccion): { ancho: number; alto: number } | null {
  if (e.arte?.anchoCm != null && e.arte.altoCm != null) {
    return { ancho: e.arte.anchoCm, alto: e.arte.altoCm };
  }
  return medidaDelTamano(e);
}

/** Cuánto mide el TAMAÑO elegido, que no es lo mismo que cuánto mide el arte.
 *
 *  Sale del artículo real de la Lista de Precios OFICIAL; cuando ese artículo
 *  no trae centímetros —pasa con varias técnicas—, de la tabla de tamaños de
 *  `limites-bordado`, que es la misma de donde los lee la ficha del estudio.
 *  Las dos son fuentes reales; ninguna es una estimación. */
function medidaDelTamano(e: Eleccion): { ancho: number; alto: number } | null {
  const s = medidaServicio(e.tipo, e.tamano);
  if (s) return { ancho: s.ancho, alto: s.alto };
  return medidaDeTamano(e.tamano);
}

const descripcionDePosicion = (clave: string): string | null =>
  posicionDeClave(clave)?.descripcion ?? null;

/** Una posición de la ficha por cada uso, ajustada contra las reglas del ERP.
 *  Lo que el ajuste no puede prometer sale como pendiente, no como medida. */
function posicionesYPendientes(logo: LogotipoDelPedido): {
  posiciones: PosicionDeLaFicha[];
  pendientes: string[];
} {
  const posiciones: PosicionDeLaFicha[] = [];
  const pendientes: string[] = [];
  for (const uso of logo.usos) {
    const prenda = uso.partida.descripcion || uso.partida.modelo;
    const generico = genericoDeSku(uso.renglon.sku);
    const base = {
      prenda,
      grupo: uso.partida.modelo || null,
      talla: uso.renglon.talla,
    };
    /* LA MEDIDA Y LA POSICIÓN SON LAS DE ESTE USO, y si el ajuste del bordado
     * ya las resolvió, son las suyas: la posición del ERP de ESTA prenda, no
     * la representativa del flujo rápido. Así el papel y la pantalla hablan
     * del mismo bordado. */
    const medida = medidaDeEntrada(uso.eleccion);
    /* Sólo si esa posición es DE ESTA PRENDA: «el mismo bordado para todas»
     * copia la elección entera a otras familias, y la posición resuelta en
     * un polo no es la de una bata. */
    const delAjuste = medidaDelAjuste(uso.eleccion)?.posicion;
    const posicionDelUso =
      delAjuste && posicionesDelModelo(generico).some((p) => clavePosicion(p) === delAjuste)
        ? delAjuste
        : uso.posicion;

    /* SIN POSICIONES DEL MODELO NO SE AJUSTA CONTRA LAS DE OTRA PRENDA. */
    if (generico && posicionesDelModelo(generico).length === 0) {
      const descripcion = descripcionDePosicion(uso.posicion);
      posiciones.push({
        ...base,
        posicion: descripcion ? `${uso.posicion} · ${descripcion}` : uso.posicion,
        tipo: generico || null,
        medidaFinal: null,
        maximoAplicado: null,
        aro: null,
        validada: false,
      });
      pendientes.push(`${prenda} · talla ${uso.renglon.talla}: ${SIN_POSICIONES_DEL_MODELO}`);
      continue;
    }

    const resultado = medida
      ? ajustarLogotipo({
          anchoCm: medida.ancho,
          altoCm: medida.alto,
          posicion: posicionDelUso,
          talla: uso.renglon.talla,
          modelo: generico,
          /* 1 = bordado en la numeración del ERP (`Id_TipoLogo`), igual que en
           * el estudio. La técnica comercial viaja aparte, en `tecnica`. */
          tipo: 1,
          lista: listaValida(uso.partida.lista),
        })
      : null;

    if (resultado && !esFallo(resultado)) {
      const guardada =
        uso.eleccion.arte?.anchoCm != null && uso.eleccion.arte.altoCm != null
          ? { ancho: uso.eleccion.arte.anchoCm, alto: uso.eleccion.arte.altoCm }
          : null;
      if (
        guardada &&
        (Math.abs(guardada.ancho - resultado.final.anchoCm) > 0.05 ||
          Math.abs(guardada.alto - resultado.final.altoCm) > 0.05)
      )
        pendientes.push(
          `${posicionDelUso} · talla ${uso.renglon.talla}: la medida guardada (${medidaCmTxt({ ancho: guardada.ancho, largo: guardada.alto })}) rebasa la máxima; el ajuste la dejaría en ${medidaCmTxt({ ancho: resultado.final.anchoCm, largo: resultado.final.altoCm })}. No se cambió.`,
        );
      posiciones.push({
        ...base,
        posicion: `${resultado.posicion.clave} · ${resultado.posicion.descripcion}`,
        tipo: resultado.posicion.tipoPrenda || generico || null,
        /* C46 (2026-12-21): la ficha imprime la medida GUARDADA en el pedido, no
         * la que el ajuste recalcula; si el ajuste la bajaría, se dice como
         * pendiente y la medida no cambia. Sin medida guardada, la del ajuste. */
        medidaFinal: guardada ?? { ancho: resultado.final.anchoCm, alto: resultado.final.altoCm },
        maximoAplicado: describirMaximo(resultado.maximo),
        aro: resultado.aroCm,
        validada: resultado.maximo.modoConfirmado,
      });
      for (const p of resultado.pendientes) pendientes.push(p);
      continue;
    }

    /* Sin ajuste no hay medida que prometer. La posición SIGUE saliendo en la
     * ficha —Diseño tiene que saber que ahí va un bordado— pero sin medida y
     * marcada como no validada, con el motivo entre los pendientes. */
    const descripcion = descripcionDePosicion(uso.posicion);
    posiciones.push({
      ...base,
      posicion: descripcion ? `${uso.posicion} · ${descripcion}` : uso.posicion,
      tipo: generico || null,
      medidaFinal: null,
      maximoAplicado: null,
      aro: null,
      validada: false,
    });
    pendientes.push(
      resultado && esFallo(resultado)
        ? `${prenda} · talla ${uso.renglon.talla}: ${resultado.motivo}`
        : `${prenda} · talla ${uso.renglon.talla}: el logotipo no trae medida capturada, así que no se ajustó contra el máximo de la posición.`,
    );
  }

  return { posiciones, pendientes: [...new Set(pendientes)] };
}

const claveDeDigitalizacion = (logo: string, nombre: string): string =>
  (logo || "").trim() || (nombre || "").trim() || "(arte sin clave)";

/** La entrada de la ficha de UN logotipo del pedido. */
export function entradaDeFicha(
  logo: LogotipoDelPedido,
  partidas: readonly Partida[],
): EntradaDeFicha {
  const e = logo.eleccion;
  const { posiciones, pendientes } = posicionesYPendientes(logo);
  const servicio = medidaDelTamano(e);
  /* La digitalización NO se cuenta aquí: se lee de `digitalizacionesDe`, que
   * es quien ya la dedujo y la deduplicó por tamaño para TODO el pedido (R25),
   * y de `serviciosDe`, que es quien la enlaza al cobro. Contarla por nuestra
   * cuenta es como se acaban cobrando dos digitalizaciones del mismo arte. */
  const digitalizacion = digitalizacionesDe(partidas as Partida[]).find(
    (d) =>
      d.tamano === e.tamano &&
      claveDeDigitalizacion(d.logo, d.logoNombre) === claveDeDigitalizacion(e.logo, e.logoNombre),
  );
  /* El fondo y los hilos se decidieron en UNO de los usos de este arte —la
   * recepción se abre una vez— y valen para la ficha entera: es el mismo
   * archivo. Se toma el primero que los tenga en vez de exigirlos en todos,
   * que sería pedir la misma decisión cinco veces. */
  /* Primero lo que el pedido ya guarda en la elección —sobrevive a una
   * recarga—; después, lo que se anotó en memoria. */
  const fondo =
    logo.usos
      .map((u) => u.eleccion.fondo ?? decisionesDe(u.partida.id, u.posicion).fondo)
      .find(Boolean) ?? null;
  const mapa =
    logo.usos
      .map((u) => u.eleccion.mapaHilos ?? decisionesDe(u.partida.id, u.posicion).mapa)
      .find(Boolean) ?? null;
  const eleccionDelArte = eleccionDelArteDe(logo);
  /* Si el arte lo reconstruyó un modelo de imagen, se dice en la ficha: es el
   * mismo archivo en todos sus usos. */
  const reconstruccion =
    logo.usos.map((u) => u.eleccion.arte?.reconstruccion).find(Boolean) ?? null;

  return {
    codigo: logo.codigo,
    reconstruccion,
    tecnica: e.tipo,
    /* Lo que viaja en lugar del vector, cuando una persona lo rechazó. */
    imagen: {
      original: logo.arte,
      recortada: eleccionDelArte?.png ?? null,
      /* EL RECORTE Y LA FOTO DEL CLIENTE viajan con el proceso del arte (no
       * caben en el borrador: tras una recarga llegan `null` y la hoja lo dice). */
      recorte: logo.usos.map((u) => u.eleccion.arte?.proceso?.recorte).find(Boolean) ?? null,
      recibida: logo.usos.map((u) => u.eleccion.arte?.proceso?.recibida).find(Boolean) ?? null,
      tolerancia: null,
    },
    /* El escalón COBRADO (regla del NT sobre la medida; Diego, 2026-11-04). */
    tamano: {
      nombre: escalonCobrado(e),
      ancho: servicio?.ancho ?? null,
      alto: servicio?.alto ?? null,
      clave: claveLogotipo(e.tipo, escalonCobrado(e)) || null,
    },
    posiciones,
    /* En mostrador no se pregunta sobre qué tela se borda la muestra, y el
     * catálogo real de telas tampoco está cargado. Las dos cosas se declaran
     * en vez de rellenarse. */
    telaMuestra: null,
    catalogoTelasIncompleto: !CATALOGO_REAL_CARGADO,
    fondo,
    mapa,
    eleccionDelArte,
    digitalizacion: {
      requerida: digitalizacion != null,
      tamanoAmarrado: digitalizacion?.tamano ?? null,
      enlazadaAlCobro: digitalizacion != null,
    },
    pendientesDelAjuste: pendientes,
  };
}

/** TODAS las fichas del pedido, una por logotipo. Vacío cuando el pedido no
 *  lleva logotipo de imagen: no hay arte que entregar, y eso no es un error. */
export function fichasDelPedido(partidas: readonly Partida[]): FichaLogotipo[] {
  return fichasConArte(partidas).map((f) => f.ficha);
}

/* ── LA FICHA Y SU ARTE, JUNTOS ────────────────────────────────────────────
 *
 * La ficha es lo que se SABE del logotipo; el arte es el logotipo. El paquete
 * para Diseño necesita los dos y necesita que sean del mismo emblema: por eso
 * viajan emparejados y no como dos listas que hay que casar por índice.
 *
 * POR QUÉ VARIOS ESTADOS Y NO UN `ArteVectorial | null`. Porque «este arte se
 * siguió sin vectorizar», «se está volviendo a trazar», «es del catálogo del
 * ERP» y «no hay de dónde trazarlo» se contestan distinto, y la pantalla del
 * cierre tiene que poder decir cuál es. Un solo `null` obligaría a contestar
 * todas con la misma frase, y casi todas serían mentira. */
export type ArteParaDiseno =
  | { estado: "vector"; arte: ArteVectorial }
  /** `eleccion` dice POR QUÉ no hay vector: el trazo no salió, o salió y una
   *  persona lo rechazó. Son dos cosas distintas y se imprimen distinto. */
  | { estado: "sin-vectorizar"; eleccion: EleccionDelArte | null }
  /** El cierre está volviendo a trazar el vector con el camino automático,
   *  porque se perdió de la memoria y la foto sigue en el pedido. */
  | { estado: "preparando" }
  /** Un logotipo del catálogo del ERP: ya está digitalizado en el NT y no
   *  trae arte nuestro. No es una falta y no se arregla abriendo nada. */
  | { estado: "catalogo"; codigo: string }
  /** No hay vector y no hay nada anotado. `reconstruible` dice si la foto
   *  sigue en el pedido —entonces el cierre la vuelve a trazar—; `motivo`,
   *  en palabras de mostrador, por qué no hay vector. */
  | { estado: "sin-portal"; reconstruible: boolean; motivo: string };

/** La decisión de la parada 3 del primer uso que la tenga. */
function eleccionDelArteDe(logo: LogotipoDelPedido): EleccionDelArte | null {
  return (
    logo.usos.map((u) => decisionesDe(u.partida.id, u.posicion).eleccion).find(Boolean) ?? null
  );
}

/** Lo anotado sobre el vector en los usos de UN logotipo: el vector, si
 *  alguno lo tiene, y si alguno pasó por el trazo aunque no saliera. */
function vectorDe(logo: LogotipoDelPedido): { arte: ArteVectorial | null; paso: boolean } {
  const vistos = logo.usos.map((u) => decisionesDe(u.partida.id, u.posicion));
  return {
    arte: vistos.find((d) => d.arte != null)?.arte ?? null,
    paso: vistos.some((d) => "arte" in d),
  };
}

/** El vector de otro logotipo, a la medida de ÉSTE. El trazo es el mismo —es
 *  el mismo archivo—; lo que cambia es cuánto mide bordado aquí. Sin medida
 *  capturada no se inventa una: se queda la que trae. */
function aLaMedidaDe(logo: LogotipoDelPedido, arte: ArteVectorial): ArteVectorial {
  const a = arteConAjuste(logo.eleccion);
  if (a?.anchoCm == null || a.altoCm == null) return arte;
  return arteALaMedida(arte, a.anchoCm, a.altoCm);
}

/** El arte del logotipo, BUSCADO POR EL ARTE Y NO POR EL LUGAR.
 *
 *  Primero en sus propios usos: el portal se abre UNA vez por emblema y lo
 *  que decidió vale para todos, porque es el mismo archivo. Se prefiere el que
 *  trae vector: si un uso se vectorizó y otro se dejó a medias, la carpeta se
 *  puede armar y eso es lo que le sirve a Diseño.
 *
 *  Después, en los OTROS logotipos del pedido con el mismo arte. «El mismo
 *  logotipo en todas» copia el arte a una posición que conserva su tamaño, y
 *  como la ficha agrupa por arte × tamaño × técnica, la copia sale como otro
 *  logotipo cuyos lugares nunca pasaron por el trazo: la foto ya estaba
 *  trabajada y no se vuelve a correr. El vector es el mismo; se reescala a la
 *  medida de éste. */
function arteDelPedido(
  logo: LogotipoDelPedido,
  todos: readonly LogotipoDelPedido[],
): ArteParaDiseno {
  const clave = claveDeArte(logo.eleccion);
  const hermanos = todos.filter((o) => o !== logo && claveDeArte(o.eleccion) === clave);
  const propio = vectorDe(logo);
  if (propio.arte) return { estado: "vector", arte: propio.arte };
  for (const h of hermanos) {
    const suyo = vectorDe(h).arte;
    if (suyo) return { estado: "vector", arte: aLaMedidaDe(logo, suyo) };
  }
  if (propio.paso) return { estado: "sin-vectorizar", eleccion: eleccionDelArteDe(logo) };
  const hermanoQuePaso = hermanos.find((h) => vectorDe(h).paso);
  if (hermanoQuePaso) {
    return { estado: "sin-vectorizar", eleccion: eleccionDelArteDe(hermanoQuePaso) };
  }
  if (reconstruyendo.has(clave)) return { estado: "preparando" };
  const foto = arteDelLogotipo(logo.eleccion);
  if (logo.codigo != null && foto == null) return { estado: "catalogo", codigo: logo.codigo };
  return foto
    ? {
        estado: "sin-portal",
        reconstruible: true,
        motivo:
          "el vector se trazó al armar el pedido y se perdió de la memoria de la tablet (una recarga o un borrador retomado). La foto sigue en el pedido y se vuelve a trazar sola en el cierre.",
      }
    : {
        estado: "sin-portal",
        reconstruible: false,
        motivo:
          "el pedido no guarda el archivo del cliente de este logotipo, así que no hay de dónde volver a trazar el vector.",
      };
}

/* ── LO QUE EL CIERRE ESTÁ VOLVIENDO A TRAZAR ──────────────────────────────
 *
 * Por clave de arte: un arte se traza una vez aunque vaya a tres tamaños. Vive
 * junto a las decisiones porque es lo que decide si la pantalla dice
 * «preparando» o «no hay vector». */
const reconstruyendo = new Set<string>();

/** Marca (o desmarca) que el vector de este arte se está volviendo a trazar. */
export function marcarReconstruccion(claveArte: string, activa: boolean): void {
  if (reconstruyendo.has(claveArte) === activa) return;
  if (activa) reconstruyendo.add(claveArte);
  else reconstruyendo.delete(claveArte);
  avisar();
}

/** El proceso del arte con la imagen que viaja al NT ya resuelta por
 *  `arteAlNtDe`: el PDF y el `pedido.json` la marcan sin decidir nada. */
function procesoConLaElegida(l: LogotipoDelPedido): ProcesoDelArte | null {
  const uso = l.usos.find((u) => u.eleccion.arte?.proceso);
  if (!uso?.eleccion.arte?.proceso) return null;
  const alNt = arteAlNtDe(uso.eleccion);
  return {
    ...uso.eleccion.arte.proceso,
    imagenAlNt: alNt.imagen,
    pngAlNt: alNt.png,
    ...(alNt.motivo ? { motivoImagenAlNt: alNt.motivo } : {}),
  };
}

/** Cada logotipo del pedido con su ficha y su arte. Es lo que consume el
 *  cierre: la ficha se imprime, el arte se empaqueta. `logotipo` viaja para
 *  que el cierre sepa dónde anotar el vector cuando lo vuelve a trazar. */
export function fichasConArte(partidas: readonly Partida[]): {
  ficha: FichaLogotipo;
  arte: ArteParaDiseno;
  proceso: ProcesoDelArte | null;
  logotipo: LogotipoDelPedido;
}[] {
  const logos = logotiposDelPedido(partidas);
  return logos.map((l) => ({
    ficha: armarFicha(entradaDeFicha(l, partidas)),
    arte: arteDelPedido(l, logos),
    /* Cómo se trabajó la foto, de cualquiera de sus usos: es el mismo archivo.
     * `null` en un logotipo del catálogo o en un pedido retomado del borrador,
     * que no lo guarda; el PDF lo dice con una línea. */
    proceso: procesoConLaElegida(l),
    logotipo: l,
  }));
}

/* ── Los milímetros, que es como los pide Diseño ───────────────────────────
 *
 * La ficha guarda centímetros —es la unidad del ERP, del catálogo de
 * posiciones y del precio— y esto es LA MISMA MEDIDA en otra unidad, no una
 * segunda medida: por eso se deriva al pintar y no se guarda en ningún lado.
 * Guardarla sería abrir la puerta a que un día los dos números dejen de
 * coincidir. */
export const enMm = (cm: number | null | undefined): number | null =>
  cm == null ? null : Math.round(cm * 100) / 10;

export const medidaEnMm = (
  m: { ancho: number | null; alto: number | null } | null,
): string | null =>
  m == null || m.ancho == null || m.alto == null ? null : `${enMm(m.ancho)} × ${enMm(m.alto)} mm`;
