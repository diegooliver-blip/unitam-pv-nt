/* PROPUESTA DE MEDIDA (Diego, 2026-11-24, vuelta 3) · lógica pura.
 *
 * «Cuando la plataforma identifique un error de medidas o dimensiones en logos
 * o textos, que ella misma lo ajuste como debería de ser tomando como base las
 * reglas del ERP… adaptar a la medida que más se adapte a lo que el cliente
 * quiere, permitiéndole editar y explicándole por qué».
 *
 * Sustituye «la medida escrita se queda en rojo y no avanza» (2026-11-24,
 * orden 11): lo que NO cabe se baja a lo más cercano que SÍ cabe; lo que cabe
 * no se toca; sin máximo del ERP no se inventa tope (no se toca).
 *
 * NO HAY REGLA NUEVA. Se reusan las del ERP ya leídas:
 *  - LOGOTIPO: `ajustarAlAro` (`medida-libre.ts`) = el máximo con la MISMA
 *    proporción del arte que pasa `ValidaMedida` (ManualMedidasEditor.cs:
 *    599-683) en TODAS las tallas del pedido (`:2797-2869`).
 *  - TEXTO: el ancho del renglón es la suma de pvletrasTamanio de su letra
 *    (`anchoDelErpCm`); el máximo, el ancho de la posición en la talla (W3,
 *    Usp_ObtieneCaracteresTextosPrendas:37; sin ancho, 13 cm). Se propone
 *    (1) la letra MÁS GRANDE de la misma familia que quepa (el alto de letra
 *    ES la letra: «Normal Grande 8.5mm» → «Normal Chica 7mm»); si no basta y la
 *    posición admite 2 textos (`textosDeLaPosicion`), (2) partirlo en dos
 *    renglones por el espacio más cercano al centro. Partir cambia la clave
 *    que se cobra (LG006A → LG007A), por eso se SUGIERE y no se aplica solo.
 * DEPURAR: `evals/datos/reglas-propuesta-de-medida.ts`. */
import { ajustarAlAro, maximoEnTexto, type Forma } from "@/lib/medida-libre";
import type { MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { FUENTES_PARA_PRENDA, fuenteDeTexto, type FuenteDeTexto } from "@/lib/texto-bordado";
import { anchoDelErpCm } from "@/lib/erp/textos-bordados";
import { renglonEfectivo, type TextoBordado } from "@/lib/bordado";
import { medirBloquePorRenglon } from "@/lib/texto-junto-al-logo";

const r1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => String(r1(n));
/** Tolerancia de redondeo, la misma de `limite-de-medida.ts`. */
const HOLGURA_CM = 0.05;

/* ── LOGOTIPO ─────────────────────────────────────────────────────────── */

export type PropuestaDeLogo = {
  pedido: { anchoCm: number; altoCm: number };
  propuesta: { anchoCm: number; altoCm: number };
  /** La talla que manda (la de menor máximo) y su máximo en palabras. */
  talla: string;
  maximo: string;
  /** Una línea para mostrador: por qué y qué quedó. */
  razon: string;
};

/** null = lo pedido cabe, o no hay máximo del ERP (no se toca nada). */
export function proponerMedidaDeLogo(a: {
  pedido: { anchoCm: number; altoCm: number };
  /** ancho/alto del arte; sin ella, la de lo pedido. */
  proporcion: number | null | undefined;
  tallas: readonly string[];
  medidaEnTalla: (talla: string) => MedidaDeTalla | null;
  /** «pecho izquierdo». */
  donde: string;
  /** El contorno real del arte: la MISMA cuenta que la rueda y el cierre. Sin
   *  ella se suponía el cuadro lleno y el campo quedaba 0.1 cm abajo de lo que
   *  la rueda sí dejaba (12.6 contra 12.7; 2026-12-15). */
  forma?: Forma | undefined;
}): PropuestaDeLogo | null {
  const { pedido } = a;
  if (!(pedido.anchoCm > 0) || !(pedido.altoCm > 0)) return null;
  const aj = ajustarAlAro(pedido, a.proporcion, a.tallas, a.medidaEnTalla, a.forma);
  if (!aj.ajustado || !aj.tope) return null;
  const propuesta = { anchoCm: aj.anchoCm, altoCm: aj.altoCm };
  const maximo = maximoEnTexto(aj.tope.medida);
  return {
    pedido,
    propuesta,
    talla: aj.tope.talla,
    maximo,
    razon:
      `En ${a.donde.toLowerCase()}, talla ${aj.tope.talla}, el ERP permite hasta ${maximo}; ` +
      /* C46 (2026-12-21): es una PROPUESTA; la medida escrita no se toca hasta
       * que la persona escoja. C45: ancho × largo. */
      `se puede ajustar a ${medidaCm({ ancho: propuesta.anchoCm, largo: propuesta.altoCm })} (ancho × largo) ` +
      `para conservar la proporción del logotipo.`,
  };
}

/* ── TEXTO ────────────────────────────────────────────────────────────── */

/** «Normal Grande 8.5mm» → «normal»; «Sm cooper extra grande 22mm» → «sm cooper». */
export function familiaDeLetra(nombre: string): string {
  return nombre
    .replace(/\s*(extra\s+)?(chica|grande)\s+[\d.]+\s*mm\s*$/i, "")
    .trim()
    .toLowerCase();
}

/** Letras de la misma familia, más chicas que `cve`, de la más grande a la más chica. */
export function letrasMasChicas(cve: string): FuenteDeTexto[] {
  const f = fuenteDeTexto(cve);
  if (!f) return [];
  const fam = familiaDeLetra(f.nombre);
  return FUENTES_PARA_PRENDA.filter(
    (x) => x.cve !== f.cve && x.altoMm < f.altoMm && familiaDeLetra(x.nombre) === fam,
  ).sort((x, y) => y.altoMm - x.altoMm);
}

export type PropuestaDeTexto =
  | {
      tipo: "letra";
      /** El texto con la letra más chica que cabe: se APLICA solo. */
      texto: TextoBordado;
      pedidoCm: number;
      quedaCm: number;
      maximoCm: number;
      /** «Normal Grande 8.5mm» → «Normal Chica 7mm». */
      de: string;
      a: string;
      razon: string;
    }
  | {
      tipo: "renglones";
      /** El texto partido en 2 renglones: se SUGIERE (cambia lo que se cobra). */
      texto: TextoBordado;
      pedidoCm: number;
      quedaCm: number;
      maximoCm: number;
      razon: string;
    }
  | {
      tipo: "sin-ajuste";
      pedidoCm: number;
      maximoCm: number;
      razon: string;
    };

const lineasDe = (texto: string) =>
  texto
    .split("\n")
    .map((r) => r.trim())
    .filter((r) => r !== "");

/** Ancho del bloque (renglón más ancho), en cm. */
export const anchoDelTexto = (t: TextoBordado): number =>
  medirBloquePorRenglon(t, lineasDe(t.texto)).anchoCm;

/** Pone la letra `cve` en el renglón `i` sin tocar las demás. */
function conLetraEnRenglon(t: TextoBordado, i: number, cve: string, n: number): TextoBordado {
  if (n <= 1 && !t.porRenglon?.length) {
    const f = fuenteDeTexto(cve);
    return { ...t, tipoLetra: cve, ...(f ? { altoLetraCm: f.altoMm / 10 } : {}) };
  }
  const por = Array.from({ length: Math.max(n, t.porRenglon?.length ?? 0) }, (_, k) => {
    const r = t.porRenglon?.[k];
    return { hiloClave: r?.hiloClave ?? null, tipoLetra: r?.tipoLetra ?? null };
  });
  por[i] = { ...por[i]!, tipoLetra: cve };
  return { ...t, porRenglon: por };
}

/** Parte un renglón en dos por el espacio más cercano al centro; null sin espacio. */
export function partirEnDos(linea: string): [string, string] | null {
  const s = linea.trim();
  const centro = s.length / 2;
  let mejor = -1;
  for (let k = 0; k < s.length; k++)
    if (s[k] === " " && (mejor < 0 || Math.abs(k - centro) < Math.abs(mejor - centro))) mejor = k;
  if (mejor < 0) return null;
  const a = s.slice(0, mejor).trim();
  const b = s.slice(mejor + 1).trim();
  return a && b ? [a, b] : null;
}

/** null = cabe, sin máximo o sin texto. */
export function proponerMedidaDeTexto(a: {
  texto: TextoBordado;
  /** Máximo por talla del pedido (W3); null/≤0 = la talla no lo trae. */
  maximosCm: readonly (number | null | undefined)[];
  /** Cuántos textos admite la clave (`textosDeLaPosicion`): 2 permite partir. */
  textosPermitidos: number;
  donde: string;
}): PropuestaDeTexto | null {
  const lineas = lineasDe(a.texto.texto);
  const maximos = a.maximosCm.filter((m): m is number => m != null && m > 0);
  if (lineas.length === 0 || maximos.length === 0) return null;
  const max = Math.min(...maximos);
  const ancho = anchoDelTexto(a.texto);
  if (ancho <= max + HOLGURA_CM) return null;
  const donde = a.donde.toLowerCase();
  const base = `En ${donde} caben hasta ${fmt(max)} cm de ancho y el texto mide ${fmt(ancho)} cm`;

  /* (1) La letra más grande de la misma familia que quepa, renglón por renglón. */
  let t = a.texto;
  let de = "";
  let aLetra = "";
  let ok = true;
  lineas.forEach((linea, i) => {
    if (!ok) return;
    const cve = renglonEfectivo(t, i).tipoLetra ?? "";
    const actual = fuenteDeTexto(cve);
    const mide = actual ? anchoDelErpCm(linea, actual.cve) : null;
    if (mide != null && mide <= max + HOLGURA_CM) return;
    const cabe = letrasMasChicas(cve).find((f) => {
      const w = anchoDelErpCm(linea, f.cve);
      return w != null && w > 0 && w <= max + HOLGURA_CM;
    });
    if (!cabe || !actual) {
      ok = false;
      return;
    }
    t = conLetraEnRenglon(t, i, cabe.cve, lineas.length);
    de ||= actual.nombre;
    aLetra ||= cabe.nombre;
  });
  if (ok && t !== a.texto) {
    const queda = anchoDelTexto(t);
    return {
      tipo: "letra",
      texto: t,
      pedidoCm: r1(ancho),
      quedaCm: r1(queda),
      maximoCm: max,
      de,
      a: aLetra,
      razon: `${base}; lo dejamos en letra ${aLetra} (antes ${de}), que mide ${fmt(queda)} cm.`,
    };
  }

  /* (2) Partir en dos renglones, si la clave admite 2 textos. */
  if (lineas.length === 1 && a.textosPermitidos >= 2) {
    const partes = partirEnDos(lineas[0]!);
    if (partes) {
      let p: TextoBordado = { ...a.texto, texto: partes.join("\n") };
      if (anchoDelTexto(p) > max + HOLGURA_CM) {
        const cve = a.texto.tipoLetra ?? "";
        const f = letrasMasChicas(cve).find((x) =>
          partes.every((l) => {
            const w = anchoDelErpCm(l, x.cve);
            return w != null && w <= max + HOLGURA_CM;
          }),
        );
        if (f) p = { ...p, tipoLetra: f.cve, altoLetraCm: f.altoMm / 10 };
      }
      const queda = anchoDelTexto(p);
      if (queda <= max + HOLGURA_CM)
        return {
          tipo: "renglones",
          texto: p,
          pedidoCm: r1(ancho),
          quedaCm: r1(queda),
          maximoCm: max,
          razon: `${base}. Ni con letra más chica cabe en un renglón; en 2 renglones («${partes[0]}» / «${partes[1]}») mide ${fmt(queda)} cm. Cambia a «texto 1 y texto 2».`,
        };
    }
  }

  return {
    tipo: "sin-ajuste",
    pedidoCm: r1(ancho),
    maximoCm: max,
    razon: `${base}. Ni con la letra más chica de esa familia cabe: acórtalo o elige otra posición.`,
  };
}
