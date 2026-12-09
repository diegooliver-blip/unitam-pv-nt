/* DÓNDE VA EL TEXTO, PREGUNTADO (Diego, 2026-12-09: «después de preguntarme la
 * clave (1 o 2 renglones), me pregunte exactamente dónde quiero agregarlo, que
 * identifique si ya hay un logotipo ahí y, si sí hay, me pregunte si irá arriba
 * o abajo; luego ya, realmente lo escribe»).
 *
 * QUÉ HACE. Con las posiciones de texto que la plataforma YA ofrece para esa
 * clave (`posicionesDeTextoPermitidas`, R5: sólo pecho izquierdo/derecho y sólo
 * las que el ERP trae para la prenda) arma los LUGARES que se preguntan:
 *   · una fila (pecho) con logotipo puesto → UN lugar «junto al logotipo», con
 *     la clave del ERP de «arriba» y la de «abajo» (`claveDelLado`: la que
 *     nombra ese lado; si no la hay, la general del pecho y el lado viaja en la
 *     observación; si no hay ninguna, `null` y la pantalla lo dice);
 *   · una fila sin logotipo → un lugar por cada posición de texto del ERP.
 * No inventa posiciones ni separaciones: la separación es la que dice la
 * descripción del ERP («0.5 CM») o la mínima de siempre (`texto-separacion`).
 * Nada sale preseleccionado: esto sólo lista.
 *
 * Puro. Eval: `evals/datos/reglas-posicion-del-texto.ts`. */
import { claveDelLado, type ClaveDelLado, type LadoDelLogo } from "@/lib/texto-lado-del-logo";
import { relacionConElLogo } from "@/lib/texto-junto-al-logo";
import { SEPARACION_MIN_CM, separacionValida } from "@/lib/texto-separacion";

/** Una posición de texto permitida, como la arma la pantalla. */
export type ZonaParaUbicar = {
  clave: string;
  descripcion: string;
  /** La fila del mapa: «Pecho izquierdo», «Pecho derecho»… */
  fila: string;
  lado: "izquierdo" | "derecho";
  /** `relacionConLogo` de texto-reparto: arriba | abajo | separacion05 | ninguna. */
  relacion?: string;
  /** Ya la lleva otro bordado (nunca la del texto que se está ubicando). */
  ocupada: boolean;
};

export type LugarJuntoAlLogotipo<Z extends ZonaParaUbicar = ZonaParaUbicar> = {
  tipo: "junto-al-logotipo";
  id: string;
  fila: string;
  lado: Z["lado"];
  nombre: string;
  /** La clave del logotipo que ya está en esa fila. */
  logotipo: string;
  arriba: ClaveDelLado<Z> | null;
  abajo: ClaveDelLado<Z> | null;
  /** `true` si ni arriba ni abajo tienen clave libre. */
  ocupada: boolean;
};
export type LugarLibre<Z extends ZonaParaUbicar = ZonaParaUbicar> = {
  tipo: "libre";
  id: string;
  fila: string;
  lado: Z["lado"];
  nombre: string;
  zona: Z;
  ocupada: boolean;
};
export type LugarDelTexto<Z extends ZonaParaUbicar = ZonaParaUbicar> =
  LugarJuntoAlLogotipo<Z> | LugarLibre<Z>;

const normal = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** «Pecho derecho · arriba»: la fila y la altura que dice el ERP sin logotipo. */
export function nombreDelLugarLibre(z: { fila: string; descripcion: string }): string {
  const d = normal(z.descripcion);
  if (/\bARRIBA\b/.test(d)) return `${z.fila} · arriba`;
  if (/\b(ABAJO|DEBAJO)\b/.test(d)) return `${z.fila} · abajo`;
  if (/CENTR|MEDIO/.test(d)) return `${z.fila} · al centro`;
  return z.fila;
}

/** «Pecho izquierdo · arriba del logotipo». */
export const nombreJuntoAlLogotipo = (fila: string, lado: LadoDelLogo): string =>
  `${fila} · ${lado} del logotipo`;

/** Los lugares que se preguntan, en el orden de las zonas (izquierdo/derecho
 *  como vengan). `actual` es la clave donde vive hoy el texto: nunca cuenta
 *  como ocupada. `logotipoDeLaFila` contesta la clave del logotipo ya puesto en
 *  esa fila, o `null`. */
export function lugaresDelTexto<Z extends ZonaParaUbicar>(
  zonas: readonly Z[],
  logotipoDeLaFila: (fila: string) => string | null,
  actual: string | null = null,
): LugarDelTexto<Z>[] {
  const filas: string[] = [];
  for (const z of zonas) if (!filas.includes(z.fila)) filas.push(z.fila);
  const out: LugarDelTexto<Z>[] = [];
  for (const fila of filas) {
    const deLaFila = zonas.filter((z) => z.fila === fila);
    const logotipo = logotipoDeLaFila(fila);
    if (logotipo) {
      const arriba = claveDelLado(deLaFila, "arriba", actual);
      const abajo = claveDelLado(deLaFila, "abajo", actual);
      out.push({
        tipo: "junto-al-logotipo",
        id: `logo|${fila}`,
        fila,
        lado: deLaFila[0]!.lado,
        nombre: fila,
        logotipo,
        arriba,
        abajo,
        ocupada: !arriba && !abajo,
      });
      continue;
    }
    for (const zona of deLaFila)
      out.push({
        tipo: "libre",
        id: `libre|${zona.clave}`,
        fila,
        lado: zona.lado,
        nombre: nombreDelLugarLibre(zona),
        zona,
        ocupada: zona.ocupada && zona.clave !== actual,
      });
  }
  return out;
}

/* PRIMERO LAS PRINCIPALES, EL RESTO TRAS «MÁS LUGARES» (Diego, 2026-12-09:
 * «optimizar cómo se escoge la posición de TEXTOS»; 9 lugares para LG006A en
 * una camisa no caben claros en 1536×730). A la vista quedan:
 *   1. UN lugar por pecho: el que ya lleva logotipo (arriba/abajo se pregunta
 *      después) o, sin logotipo, la posición libre MÁS USADA de ese pecho;
 *   2. hasta completar `tope`, las demás con usos reales, de más a menos.
 * `usos` es el conteo REAL por clave de posición de esa prenda
 * (`usosDePosicionEnLaPrenda`, uso-por-prenda-6m.json): cuenta bordados en la
 * posición, logotipo o texto — el ERP no los separa en ese export. Sin usos,
 * manda el orden del ERP. No quita ninguna: el resto sigue tras el botón. */
export const TOPE_DE_LUGARES_A_LA_VISTA = 4;

export function repartoDeLugares<L extends LugarDelTexto>(
  lugares: readonly L[],
  usos: (clave: string) => number | null,
  tope: number = TOPE_DE_LUGARES_A_LA_VISTA,
): { principales: L[]; resto: L[] } {
  if (lugares.length <= tope) return { principales: [...lugares], resto: [] };
  const uso = (l: L) => (l.tipo === "libre" ? (usos(l.zona.clave) ?? 0) : 0);
  const elegidos = new Set<string>();
  const filas: string[] = [];
  for (const l of lugares) if (!filas.includes(l.fila)) filas.push(l.fila);
  for (const fila of filas) {
    const deLaFila = lugares.filter((l) => l.fila === fila);
    const junto = deLaFila.find((l) => l.tipo === "junto-al-logotipo");
    /* La más usada libre; ocupadas sólo si no hay otra. Empate: orden del ERP. */
    const mejor =
      junto ??
      [...deLaFila].sort((a, b) => Number(a.ocupada) - Number(b.ocupada) || uso(b) - uso(a))[0];
    if (mejor && elegidos.size < tope) elegidos.add(mejor.id);
  }
  const conUsos = lugares
    .filter((l) => !elegidos.has(l.id) && !l.ocupada && uso(l) > 0)
    .sort((a, b) => uso(b) - uso(a));
  for (const l of conUsos) if (elegidos.size < tope) elegidos.add(l.id);
  return {
    principales: lugares.filter((l) => elegidos.has(l.id)),
    resto: lugares.filter((l) => !elegidos.has(l.id)),
  };
}

/** Lo que se guarda al contestar: la clave del ERP y, junto a un logotipo, el
 *  lado y la separación. */
export type DestinoDelTexto = {
  clave: string;
  lado: LadoDelLogo | null;
  separacionCm: number | null;
  /** `false` = el ERP no nombra ese lado: va en la general y se dice. */
  exacta: boolean;
  nombre: string;
};

/** El destino de un lugar. Junto a un logotipo hay que decir el lado: sin él
 *  (o si ese lado no tiene clave) no hay destino — se pregunta, no se supone. */
export function destinoDelTexto(
  lugar: LugarDelTexto,
  lado: LadoDelLogo | null,
  separacionActualCm: number | null = null,
  /** El lado que el texto lleva HOY. La separación actual sólo se conserva si
   *  el lado no cambia: de arriba a abajo es otra clave del ERP, con SU
   *  separación (auditoría 2026-12-09). Sin decirlo, como antes. */
  ladoActual?: LadoDelLogo | null,
): DestinoDelTexto | null {
  const separacionQueSeConserva =
    ladoActual === undefined || ladoActual === lado ? separacionActualCm : null;
  if (lugar.tipo === "libre") {
    if (lugar.ocupada) return null;
    return {
      clave: lugar.zona.clave,
      lado: null,
      separacionCm: null,
      exacta: true,
      nombre: lugar.nombre,
    };
  }
  if (!lado) return null;
  const sel = lugar[lado];
  if (!sel) return null;
  return {
    clave: sel.zona.clave,
    lado,
    separacionCm: separacionValida(
      separacionQueSeConserva ??
        relacionConElLogo(sel.zona.descripcion).separacionCm ??
        SEPARACION_MIN_CM,
    ),
    exacta: sel.exacta,
    nombre: nombreJuntoAlLogotipo(lugar.fila, lado),
  };
}

/** El lugar donde está hoy una clave (para «Va en …» y «Cambiar»). */
export function lugarDeLaClave<Z extends ZonaParaUbicar>(
  lugares: readonly LugarDelTexto<Z>[],
  zonas: readonly Z[],
  clave: string,
): LugarDelTexto<Z> | null {
  const fila = zonas.find((z) => z.clave === clave)?.fila;
  if (!fila) return null;
  return (
    lugares.find((l) => l.tipo === "libre" && l.zona.clave === clave) ??
    lugares.find((l) => l.tipo === "junto-al-logotipo" && l.fila === fila) ??
    null
  );
}

/** El texto de muestra del fantasma mientras aún no se escribe nada: tantos
 *  renglones como cobra la clave (el alto del bloque es el real). */
export const textoDeMuestra = (renglones: 1 | 2): string =>
  renglones === 2 ? "Texto 1\nTexto 2" : "Tu texto";
