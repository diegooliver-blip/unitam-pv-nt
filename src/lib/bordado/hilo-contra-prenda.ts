import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { CATALOGO_PARA_BUSCAR, nombreDelHilo } from "@/lib/catalogo-hilos";
import { deltaE2000 } from "@/lib/hilos-mapa";
import { leerRgb, type Rgb } from "@/lib/logo-compilador";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";

/* HILO CONTRA PRENDA (orden de Diego, 9-dic-2026).
 *
 * «En dado caso de que el usuario escoja un logotipo con hilo negro y es sobre
 * una prenda negra también, que sólo se le avise que le tiene que notificar al
 * cliente que está pasando esto para que se gestione con el departamento de
 * bordado.»
 *
 * ES SÓLO UN AVISO: no bloquea, no pide confirmación, no cambia ningún monto
 * ni lo que viaja al NT.
 *
 * DE DÓNDE SALE CADA DATO (ninguno se inventa):
 *  - Hilos de un LOGOTIPO: el `mapaHilos` de la elección (las áreas con hilo
 *    asignado; el mismo campo que lee el alta del NT y la hoja 5.1).
 *  - Hilos de un TEXTO: `texto.hiloClave` y `texto.porRenglon[].hiloClave`.
 *  - Nombre y RGB del hilo: el catálogo real (`catalogo-hilos.ts`: carta IRIS
 *    cruzada con `pvcatcolor`), por clave; si la clave no está ahí, lo que
 *    guardó el mapa.
 *  - Color de la prenda: el NOMBRE es `Partida.color` (catálogo oficial). El
 *    catálogo NO trae RGB de la tela; el TONO se lee de la foto real del modelo
 *    (mediana del pecho, la misma lectura de `MuestraEnTela`) y lo entrega
 *    quien llama. Sin foto, `tono` es null.
 *
 * CÓMO DECIDE:
 *  1. Con RGB del hilo Y tono de la prenda: ΔE2000 (CIEDE2000 en Lab, el de
 *     `hilos-mapa.ts`) menor que `DELTA_E_SE_PIERDE`. Sólo decide el color.
 *  2. Si falta cualquiera de los dos: por NOMBRE. Avisa si el hilo y la prenda
 *     se llaman igual («NEGRO 1152» sobre «NEGRO», «AZUL MARINO 1047» sobre
 *     «MARINO GDE»). No se supone ningún color.
 *  3. Sin hilos conocidos (logotipo de clave del ERP sin mapa, área huérfana,
 *     texto sin hilo elegido): NO avisa. No se adivina por el color del arte.
 *
 * Nota: la regla R8 de `erp/reglas-hilos.ts` (la alerta del ERP, que compara
 * claves contra `Spu_CatalogoProdHilos`, lista no exportada) sigue siendo un
 * hueco declarado y sigue oculta. Esto NO la replica: es la alarma propia que
 * Diego pidió, por color medido y por nombre. */

/** UMBRAL · PROPUESTO, a calibrar con el departamento de bordado.
 *  ΔE2000 entre el RGB del hilo y el tono leído de la foto de la prenda.
 *  Medido el 9-dic-2026 con hilos reales de `pvcatcolor` contra tonos típicos
 *  de foto: NEGRO 1152 / prenda negra 8–12 · AZUL MARINO 1047 / prenda marino
 *  12 · BLANCO 1160 / prenda perla 11 · NEGRO / prenda marino 17 · NEGRO /
 *  gris grafito 16 (todos avisan) — BLANCO / gris heather 20 · AZUL MARINO
 *  1046 / prenda negra 23 · ROJO / prenda negra 40 · NEGRO / blanca 93 (no).
 *  La foto de una prenda negra no da rgb(0,0,0): por eso el umbral es más
 *  ancho que el «otro color» del emparejamiento de hilos (10). */
export const DELTA_E_SE_PIERDE = 18;

export type HiloPuesto = {
  clave: string;
  /** El nombre que ve la sucursal («NEGRO 1152»). */
  nombre: string;
  /** RGB del catálogo. `null` = el ERP no lo trae: sólo se compara por nombre. */
  rgb: Rgb | null;
};

export type PrendaParaHilo = {
  /** `Partida.color`. Vacío = color sin declarar. */
  color: string;
  /** Tono leído de la foto real del modelo. `null` = sin foto. */
  tono: Rgb | null;
};

export type Choque = {
  clave: string;
  nombre: string;
  /** Por qué avisa: color medido (ΔE) o mismo nombre de color. */
  motivo: "tono" | "nombre";
  deltaE: number | null;
};

/** Tallas y acabados que el ERP mete en el nombre del color de la prenda. */
const NO_ES_COLOR = new Set(["GDE", "MED", "CH", "XG", "XXG", "2X", "3X", "JASPE", "HEATHER"]);

/** «AZUL MARINO 1047», «MARINO GDE» → «MARINO»; «NEGRO 1152» → «NEGRO».
 *  «AZUL» se quita sólo cuando lo acompaña otro nombre (marino, rey…). */
export function familiaDeColor(nombre: string): string {
  const palabras = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((p) => p !== "" && !/\d/.test(p) && !NO_ES_COLOR.has(p));
  const sinAzul = palabras.filter((p) => p !== "AZUL");
  return (sinAzul.length > 0 ? sinAzul : palabras).join(" ");
}

/** LOS HILOS QUE SE PIERDEN SOBRE LA TELA. Puro; una vez por clave. */
export function hilosQueSePierden(hilos: readonly HiloPuesto[], prenda: PrendaParaHilo): Choque[] {
  const familia = familiaDeColor(prenda.color);
  const out: Choque[] = [];
  const vistos = new Set<string>();
  for (const h of hilos) {
    if (vistos.has(h.clave)) continue;
    vistos.add(h.clave);
    if (h.rgb && prenda.tono) {
      const d = deltaE2000(h.rgb, prenda.tono);
      if (d < DELTA_E_SE_PIERDE)
        out.push({ clave: h.clave, nombre: h.nombre, motivo: "tono", deltaE: d });
      continue;
    }
    if (familia !== "" && familiaDeColor(h.nombre) === familia)
      out.push({ clave: h.clave, nombre: h.nombre, motivo: "nombre", deltaE: null });
  }
  return out;
}

const POR_CLAVE = new Map(CATALOGO_PARA_BUSCAR.map((h) => [h.clave, h]));

/** El hilo como lo conoce el catálogo real; si no está, lo que traía el mapa. */
function hiloDe(clave: string, nombre?: string | null, rgb?: string | null): HiloPuesto {
  const c = POR_CLAVE.get(clave);
  return {
    clave,
    nombre: (c ? nombreDelHilo(c) : nombre?.trim()) || clave,
    rgb: leerRgb(c?.rgb || rgb || ""),
  };
}

/** Los hilos CONOCIDOS de un bordado. Lista vacía = no se conocen: no se avisa. */
export function hilosDeLaEleccion(e: Eleccion): HiloPuesto[] {
  if (e.modo === "texto") {
    const claves = [e.texto.hiloClave, ...(e.texto.porRenglon ?? []).map((r) => r.hiloClave)];
    return [...new Set(claves.filter((k): k is string => !!k))].map((k) => hiloDe(k));
  }
  return (e.mapaHilos?.areas ?? [])
    .filter((a) => a.hiloClave && a.poblacion > 0)
    .map((a) => hiloDe(a.hiloClave!, a.hiloNombre, a.hiloRgb));
}

const lista = (v: readonly string[]): string =>
  v.length <= 1 ? (v[0] ?? "") : `${v.slice(0, -1).join(", ")} y ${v[v.length - 1]}`;

/** El texto del aviso. Nombra sólo los hilos que chocan. */
export function mensajeDeChoque(
  choques: readonly Choque[],
  que: "logotipo" | "texto",
  colorPrenda: string,
): string {
  const varios = choques.length > 1;
  const prenda = colorPrenda.trim() ? `la prenda ${colorPrenda.trim()}` : "esta prenda";
  return (
    `${varios ? "Los hilos" : "El hilo"} ${lista(choques.map((c) => c.nombre))} de este ${que} ` +
    `casi no se ${varios ? "van" : "va"} a ver sobre ${prenda}. ` +
    "Avísale al cliente para que se gestione con el departamento de bordado."
  );
}

export type AvisoDeHilo = {
  posicion: string;
  que: "logotipo" | "texto";
  choques: Choque[];
  mensaje: string;
};

/** Los avisos de UNA prenda: uno por posición con bordado que choca. Sólo lo
 *  que cuenta como bordado (`bordadosDeRenglon`: con piezas y con posición). */
export function avisosDeHiloDeLaPartida(p: Partida, tono: Rgb | null): AvisoDeHilo[] {
  const prenda: PrendaParaHilo = { color: p.color, tono };
  const out = new Map<string, AvisoDeHilo>();
  /* Con grupos de piezas se revisa el bordado de CADA grupo, no sólo el activo. */
  for (const r of renglonesPorGrupo(p.renglones)) {
    if (r.cantidad <= 0) continue;
    const cuentan = new Set(bordadosDeRenglon(r));
    for (const [posicion, e] of Object.entries(r.elecciones)) {
      if (!cuentan.has(e)) continue;
      const que = e.modo === "texto" ? "texto" : "logotipo";
      const llave = `${posicion}|${que}`;
      const nuevos = hilosQueSePierden(hilosDeLaEleccion(e), prenda);
      const ya = out.get(llave)?.choques ?? [];
      const choques = [...ya, ...nuevos.filter((n) => !ya.some((y) => y.clave === n.clave))];
      if (choques.length === 0) continue;
      out.set(llave, { posicion, que, choques, mensaje: mensajeDeChoque(choques, que, p.color) });
    }
  }
  return [...out.values()];
}

/** Lee el tono que entrega `tonoDeLaFoto` («rgb(12 34 56)», con espacios o
 *  comas). Otra cosa = null: no se supone un tono. */
export function leerTono(css: string | null | undefined): Rgb | null {
  const m = /^\s*rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)\s*$/i.exec(css ?? "");
  if (!m) return null;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return r > 255 || g > 255 || b > 255 ? null : { r, g, b };
}
