import { encuadreDe } from "@/lib/bordado";
import type { Eleccion, Manga, Partida, RenglonTalla } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { bordadosEnZonaDeCorte, type RevisionDelCorte } from "@/lib/erp/corte-de-manga";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { ofreceRecorteDeManga } from "@/lib/manga-de-la-prenda";

/* CORTAR LA MANGA · la misma decisión en el paso 2 y en el cierre · puro.
 *
 * En el paso 2 la manga se elige por talla («Recortar a corta»); en el resumen
 * final la vendedora la puede cambiar sin volver atrás. Las dos pantallas
 * escriben EL MISMO par de campos del renglón —`manga` y `recorte`— y con la
 * MISMA pregunta de a qué prenda se le ofrece: `ofreceRecorteDeManga`
 * (`manga-de-la-prenda.ts`: manga larga por campo o descripción, y el ERP la
 * deja cortar). El recorte es gratis: `costoRecorteDe` (`calculo.ts`) da $0
 * siempre (Diego 2026-10-08).
 *
 * La prenda se busca en el catálogo oficial POR MODELO, no con lo que traiga la
 * partida: así el servidor, que no cree el `recorte` de la solicitud, contesta
 * con exactamente la misma regla (`recorteDelServidor`). */

/** ¿A esta prenda (por modelo) se le puede recortar la manga? */
export function seRecortaLaManga(modelo: string): boolean {
  const prenda = PRENDAS.find((x) => x.sku === modelo);
  return prenda ? ofreceRecorteDeManga(prenda) : false;
}

/** Un renglón con la manga pedida, y su recorte deducido, nunca tecleado. */
export function renglonConManga(r: RenglonTalla, modelo: string, manga: Manga): RenglonTalla {
  return { ...r, manga, recorte: seRecortaLaManga(modelo) && manga === "Corta" };
}

/** Corta (o deja original) la manga de las tallas `skus` de la partida; `null`
 *  = todas. Sobre una prenda que no es de manga larga no hace nada. */
export function conCorteDeManga(
  p: Partida,
  skus: readonly string[] | null,
  cortar: boolean,
): Partida {
  if (!seRecortaLaManga(p.modelo)) return p;
  const manga: Manga = cortar ? "Corta" : "Original";
  return {
    ...p,
    renglones: p.renglones.map((r) =>
      skus === null || skus.includes(r.sku) ? renglonConManga(r, p.modelo, manga) : r,
    ),
  };
}

const COMPUESTA = /^(\d{2})(\d{2})([A-Z0-9]{2})$/;

/** ¿Esta clave de posición cae en la manga? Por la descripción del catálogo
 *  real de posiciones, con el mismo encuadre que la previsualización. */
export function esPosicionDeManga(clave: string): boolean {
  const c = clave.trim().toUpperCase();
  const m = COMPUESTA.exec(c);
  const p = m
    ? POSICIONES_BORDADO.find((x) => x.sublinea === m[2] && x.clave === m[3])
    : POSICIONES_BORDADO.find((x) => x.clave === c);
  return p ? encuadreDe(p.descripcion).nombre === "Manga" : false;
}

/** ¿Algún renglón de la partida lleva un bordado en la manga? */
export function bordaLaManga(p: Partida): boolean {
  return renglonesPorGrupo(p.renglones).some((r) =>
    Object.entries(r.elecciones).some(
      ([clave, e]) => (e.logo || e.texto.texto.trim()) && esPosicionDeManga(clave),
    ),
  );
}

/** El recorte que cobra el servidor: de la manga pedida y el catálogo del modelo. */
export function recorteDelServidor(modelo: string, manga: Manga): boolean {
  return seRecortaLaManga(modelo) && manga === "Corta";
}

/* ── EL PASO 3 AVISA SI UN BORDADO CAE EN LA MANGA QUE SE CORTA ────────────
 *
 * La revisión es `bordadosEnZonaDeCorte` (`erp/corte-de-manga.ts`), que ya
 * existía y nadie llamaba desde el paso 3. Aquí solo se le da de comer desde un
 * renglón del pedido: su `recorte` y sus `elecciones` con contenido.
 *
 * AVISA, NO BLOQUEA. El ERP no bloquea ni avisa: deja bordar la manga que va a
 * cortar y lo único que hace es añadir «MANGA CORTA» al nombre del bordado
 * (`EditorPedido.cs:2112-2130`), y sigue ofreciendo las posiciones de manga
 * aunque el corte esté marcado (`spu_RegionesPrendaPosic_Sel.sql:49-52`). No hay
 * regla del NT que respalde un bloqueo, así que el kiosko no lo inventa: avisa.
 *
 * NO SE MUEVE EL LOGOTIPO SOLO. `datos-reales/` no trae posiciones de manga
 * corta (dónde queda el bordado en la manga ya recortada, a cuántos cm), así
 * que no hay a dónde reubicarlo sin inventar una medida. Se le dice a la
 * vendedora y ella decide: otra posición, o no recortar. */

export const AVISO_CORTE_EN_POSICION =
  "Esta manga se recorta: el bordado quedaría en la parte que se corta. Elige otra posición o no recortes la manga.";

/** La descripción del catálogo real para una clave de posición (compuesta
 *  `LLSSCC` o simple), la misma lectura que `esPosicionDeManga`. */
function descripcionDePosicion(clave: string): string {
  const c = clave.trim().toUpperCase();
  const m = COMPUESTA.exec(c);
  const p = m
    ? POSICIONES_BORDADO.find((x) => x.sublinea === m[2] && x.clave === m[3])
    : POSICIONES_BORDADO.find((x) => x.clave === c);
  return p?.descripcion ?? "";
}

/** ¿Esta posición cae en la zona que se lleva el corte de manga? */
export const posicionEnZonaDeCorte = (clave: string): boolean =>
  bordadosEnZonaDeCorte(
    [{ clavePosicion: clave, descripcionPosicion: descripcionDePosicion(clave) }],
    true,
  ).hayConflicto;

const conContenido = (e: Eleccion | undefined): boolean =>
  Boolean(e && (e.logo || e.texto.texto.trim()));

export type AvisoDeCorteDeManga = {
  hayConflicto: boolean;
  /** Las claves de posición del renglón que quedan en la zona del corte. */
  claves: readonly string[];
  /** El texto para pantalla. Vacío si no hay conflicto. */
  aviso: string;
  /** Siempre `false`: el ERP no bloquea (`EditorPedido.cs:2112-2130`). */
  bloquea: false;
  revision: RevisionDelCorte;
};

/** La decisión del paso 3 para un renglón: ¿algún bordado suyo cae en la parte
 *  de la manga que se corta? Solo cuentan las elecciones con logotipo o texto. */
export function avisoDeCorteDeManga(
  renglon: Pick<RenglonTalla, "recorte" | "elecciones">,
  elecciones: Record<string, Eleccion> = renglon.elecciones,
): AvisoDeCorteDeManga {
  const claves = Object.keys(elecciones).filter((k) => conContenido(elecciones[k]));
  const revision = bordadosEnZonaDeCorte(
    claves.map((k) => ({ clavePosicion: k, descripcionPosicion: descripcionDePosicion(k) })),
    renglon.recorte,
  );
  const enConflicto = revision.conflictos.map((c) => claves[c.indice]!);
  return {
    hayConflicto: revision.hayConflicto,
    claves: enConflicto,
    aviso: revision.hayConflicto ? AVISO_CORTE_EN_POSICION : "",
    bloquea: false,
    revision,
  };
}

/** Las tallas del pedido con un bordado en la manga que se corta, para el
 *  aviso junto a «Generar» y en el cierre. */
export function tallasConCorteEnConflicto(
  partidas: readonly Partida[],
): { partidaId: string; modelo: string; talla: string; claves: readonly string[] }[] {
  const out: { partidaId: string; modelo: string; talla: string; claves: readonly string[] }[] = [];
  for (const p of partidas) {
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      const a = avisoDeCorteDeManga(r);
      if (a.hayConflicto)
        out.push({ partidaId: p.id, modelo: p.modelo, talla: r.talla, claves: a.claves });
    }
  }
  return out;
}
