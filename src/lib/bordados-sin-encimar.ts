/* C47 · UNA POSICIÓN, UN BORDADO (comentario 18, tanda 2 de sucursal, 2026-12-21).
 *
 * «No se enciman logos.» Dos reglas, una verdad:
 *  1. UNA CLAVE, UN BORDADO. `RenglonTalla.elecciones` es un `Record`: escribir
 *     sobre una clave ocupada PISA al que estaba, en silencio. Toda entrada que
 *     agrega bordados (estudio, RENO, copiar, personalizar pieza, Comprar otra
 *     vez) pasa por `ponerSinPisar`: lo que caería sobre una clave ocupada NO se
 *     escribe; se devuelve como conflicto para que la pantalla lo diga y ofrezca
 *     reemplazar. Reemplazar es explícito (`reemplazarConDeshacer`) y guarda la
 *     elección anterior para la franja «Deshacer».
 *  2. DOS BORDADOS NO SE ENCIMAN A TAMAÑO REAL. Default I-2 (pendiente de
 *     confirmar por Diego): dos posiciones DISTINTAS cuyas cajas se cruzan a
 *     tamaño real se tratan igual que dos logos en la misma posición. El cálculo
 *     es el de la previa (`escena-de-prenda.ts`, `ItemDeEscena.choques`), no uno
 *     propio. Un TEXTO ocupa su posición igual que un logo.
 *
 * EXCEPCIÓN CON CITA: el ERP declara posiciones de texto que conviven con su
 * logotipo («TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO», «… ABAJO DEL LOGOTIPO»;
 * `relacionConElLogo`, `texto-junto-al-logo.ts:63-67`). La escena ancla ese
 * texto al logo (`AnclajeEscena.a`); ese par no cuenta como encimado. */
import { cuentaComoBordado, type Eleccion, type Partida } from "@/lib/calculo";
import type { Escena } from "@/lib/escena-de-prenda";
import { escenasDelRenglon } from "@/lib/pdf/escena-del-pdf";

/* ── 1 · Una clave, un bordado ─────────────────────────────────────────── */

export type ClaveOcupada = {
  clave: string;
  /** Lo que ya está en la clave y se conserva. */
  esta: string;
  /** Lo que se quiso poner encima. */
  venia: string;
};

/** Nombre de mostrador de un bordado: el logotipo o el texto. */
export function nombreDelBordado(e: Eleccion | undefined): string {
  if (!e) return "el bordado";
  if (e.modo === "texto") {
    const t = e.texto?.texto?.trim();
    return t ? `el texto «${t.split("\n")[0]}»` : "un texto";
  }
  return e.logoNombre?.trim() || e.logo?.trim() || "un logotipo";
}

/** `true` si la clave ya tiene un bordado (logo o texto con contenido). */
export function claveOcupada(
  elecciones: Readonly<Record<string, Eleccion>>,
  clave: string,
): boolean {
  const e = elecciones[clave];
  if (!cuentaComoBordado(e)) return false;
  if (e.modo === "texto") return !!e.texto?.texto?.trim();
  return true;
}

/** Aplica `parche` sin pisar: una clave ocupada por OTRO bordado se queda como
 *  estaba y va a `conflictos`. Volver a poner lo mismo no es conflicto. */
export function ponerSinPisar(
  actual: Readonly<Record<string, Eleccion>>,
  parche: Readonly<Record<string, Eleccion>>,
): { elecciones: Record<string, Eleccion>; conflictos: ClaveOcupada[] } {
  const elecciones: Record<string, Eleccion> = { ...actual };
  const conflictos: ClaveOcupada[] = [];
  for (const [clave, nueva] of Object.entries(parche)) {
    if (claveOcupada(actual, clave) && !mismoBordado(actual[clave]!, nueva)) {
      conflictos.push({
        clave,
        esta: nombreDelBordado(actual[clave]),
        venia: nombreDelBordado(nueva),
      });
      continue;
    }
    elecciones[clave] = nueva;
  }
  return { elecciones, conflictos };
}

function mismoBordado(a: Eleccion, b: Eleccion): boolean {
  if (a.modo !== b.modo) return false;
  if (a.modo === "texto") return (a.texto?.texto ?? "") === (b.texto?.texto ?? "");
  return (a.logo ?? "") === (b.logo ?? "");
}

/** Lo que dice la pantalla cuando una entrada quiso escribir sobre una clave ocupada. */
export function motivoClaveOcupada(c: ClaveOcupada): string {
  return `La posición ${c.clave} ya tiene ${c.esta}: no se puso ${c.venia} encima. Para cambiarlo, «Reemplazar logotipo».`;
}

export type Deshacer = { clave: string; anterior: Eleccion | undefined };

/** «Reemplazar logotipo» explícito: pone `nueva` en `clave` y guarda la anterior
 *  para la franja «Deshacer». */
export function reemplazarConDeshacer(
  elecciones: Readonly<Record<string, Eleccion>>,
  clave: string,
  nueva: Eleccion,
): { elecciones: Record<string, Eleccion>; deshacer: Deshacer } {
  return {
    elecciones: { ...elecciones, [clave]: nueva },
    deshacer: { clave, anterior: elecciones[clave] },
  };
}

/** Deshace el reemplazo: la elección anterior vuelve tal cual (o la clave se vacía). */
export function deshacerReemplazo(
  elecciones: Readonly<Record<string, Eleccion>>,
  d: Deshacer,
): Record<string, Eleccion> {
  const out = { ...elecciones };
  if (d.anterior === undefined) delete out[d.clave];
  else out[d.clave] = d.anterior;
  return out;
}

/* ── 2 · Dos bordados no se enciman a tamaño real ──────────────────────── */

export type Encimado = {
  vista: string;
  a: string;
  b: string;
  tipoA: "logo" | "texto";
  tipoB: "logo" | "texto";
};

/** Pares encimados de las escenas a tamaño real, sin repetir (a<b) y sin los
 *  pares texto↔logo que el ERP declara juntos (anclaje del texto a ese logo). */
export function encimadosDeLaEscena(escenas: Iterable<Escena>): Encimado[] {
  const out: Encimado[] = [];
  const dichos = new Set<string>();
  for (const esc of escenas) {
    const porClave = new Map(esc.items.map((i) => [i.clave, i]));
    for (const i of esc.items)
      for (const c of i.choques) {
        const o = porClave.get(c);
        if (!o) continue;
        const [x, y] = i.clave < o.clave ? [i, o] : [o, i];
        const llave = `${x.clave}|${y.clave}`;
        if (dichos.has(llave)) continue;
        if (convivenPorElErp(x, y)) continue;
        dichos.add(llave);
        out.push({ vista: esc.vista, a: x.clave, b: y.clave, tipoA: x.tipo, tipoB: y.tipo });
      }
  }
  return out;
}

function convivenPorElErp(
  x: { clave: string; tipo: string; anclaje: { a: string } | null },
  y: { clave: string; tipo: string; anclaje: { a: string } | null },
): boolean {
  return (
    (x.tipo === "texto" && x.anclaje?.a === y.clave) ||
    (y.tipo === "texto" && y.anclaje?.a === x.clave)
  );
}

/** Los encimados de UN renglón (o grupo): mismas escenas que la previa y el PDF. */
export function encimadosDelRenglon(r: {
  sku: string;
  talla: string;
  modelo?: string | null;
  elecciones: Readonly<Record<string, Eleccion>>;
}): Encimado[] {
  return encimadosDeLaEscena(Object.values(escenasDelRenglon(r)));
}

export type EncimadoEnPartida = Encimado & {
  partida: string;
  descripcion: string;
  talla: string;
};

/** Los encimados de todo el pedido (cada talla y cada grupo apartado). */
export function encimadosEnPartidas(partidas: readonly Partida[]): EncimadoEnPartida[] {
  const out: EncimadoEnPartida[] = [];
  const dichos = new Set<string>();
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      const juegos = [r.elecciones, ...(r.grupos ?? []).map((g) => g.elecciones)];
      for (const elecciones of juegos)
        for (const e of encimadosDelRenglon({ sku: r.sku, talla: r.talla, elecciones })) {
          const llave = `${p.id}|${e.a}|${e.b}`;
          if (dichos.has(llave)) continue;
          dichos.add(llave);
          out.push({ ...e, partida: p.id, descripcion: p.descripcion, talla: r.talla });
        }
    }
  return out;
}

/** Los encimados que hay en `despues` y no había en `antes`: lo que una entrada
 *  (copiar, aplicar a todas, personalizar pieza, Comprar otra vez) acaba de crear. */
export function encimadosQueNacen(
  antes: readonly Partida[],
  despues: readonly Partida[],
): EncimadoEnPartida[] {
  const llave = (e: EncimadoEnPartida) => `${e.partida}|${e.a}|${e.b}`;
  const habia = new Set(encimadosEnPartidas(antes).map(llave));
  return encimadosEnPartidas(despues).filter((e) => !habia.has(llave(e)));
}

const QUE = { logo: "el logotipo", texto: "el texto" } as const;

/** Lo que dice el estudio y el cierre: cuál con cuál, y las salidas. */
export function motivoEncimado(e: Encimado & { descripcion?: string }): string {
  const donde = e.descripcion ? ` (${e.descripcion})` : "";
  return `En ${e.vista.toLowerCase()}${donde}, ${QUE[e.tipoA]} de ${e.a} se encima con ${QUE[e.tipoB]} de ${e.b}. Redúcelo, muévelo o elige otra posición.`;
}
