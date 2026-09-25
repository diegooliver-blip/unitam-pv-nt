import { PRENDAS } from "@/lib/catalogo-oficial";
import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { nombreDeFamilia, normalizarClase, posicionesQueNoCaben } from "@/lib/erp/familia";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

/* ¿QUÉ PRENDAS LLEVAN BORDADO, Y EL MISMO BORDADO PARA TODAS? · puro.
 *
 * Lo usan el carrito y «Revisa y cierra». Vive aquí, sin React, para que las
 * dos pantallas digan exactamente lo mismo y para poder probarlo sin montar
 * nada.
 *
 * ── LA FAMILIA DE BORDADO ──────────────────────────────────────────────────
 *
 * El ERP solo copia un estilo de bordado entre prendas de la MISMA
 * `Clasificacion` (`erp/familia.ts`, `PedidoItemPersonalizacion.cs:32-37`).
 * Sobre eso, mostrador separa por manga: una playera de manga corta y una de
 * manga larga no llevan el logotipo en el mismo sitio de la manga. La manga
 * sale del catálogo (`Prenda.manga`) y, cuando viene vacía —la mayoría—, de la
 * descripción del ERP, que la escribe como ML/MC igual que la lee el buscador
 * del catálogo (`Paso2Prendas.tsx`). Si no se sabe, no se inventa: la familia
 * queda «sin manga declarada».
 *
 * ── CÓMO SE ADAPTA LA POSICIÓN ─────────────────────────────────────────────
 *
 * Un solo diseño (el logotipo o el texto que ya se definió en una prenda) va a
 * todas las marcadas. Las POSICIONES no se inventan:
 *
 *   1. En la familia de la prenda de origen se copian tal cual —es el estilo
 *      que el NT sí deja copiar—.
 *   2. En otra familia, si alguna de sus prendas ya tiene posiciones puestas,
 *      esas mandan para toda la familia: todas iguales entre sí.
 *   3. Si ninguna las tiene, se toman las del origen quitando las que el
 *      catálogo del ERP dice que esa prenda NO tiene (`posicionesQueNoCaben`).
 *      Sin catálogo cargado no queda ninguna. Si no queda ninguna, la prenda queda
 *      «sin posición del catálogo · consulta a Bordados»: sin bordado puesto y
 *      sin heredar una posición de otra familia ni una por omisión. El NT busca
 *      la posición por coincidencia exacta de tipo de prenda y talla, sin
 *      conversión ni herencia (NT-ventas `UscPedidosEdit.cs:2415`,
 *      `:2469-2489`, `:2367-2388`); inventarle una aquí sería prometer lo que
 *      el ERP no va a aceptar.
 *
 * Todo lo copiado nace con `generado: false`: la vista previa y la firma se
 * vuelven a pedir. Ninguno de los seis toques se salta.
 */

/** ¿Esta partida lleva bordado? La marca explícita manda; sin marca, lleva si
 *  ya tiene algún bordado puesto. */
export function llevaBordado(p: Partida): boolean {
  if (p.llevaBordado !== undefined) return p.llevaBordado;
  return p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0);
}

/** ¿Ya tiene un bordado definido (logotipo o texto) en alguna talla con piezas? */
export function tieneBordadoDefinido(p: Partida): boolean {
  return p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0);
}

/** Marcadas con bordado que todavía no tienen ninguno definido. */
export function marcadasSinBordado(partidas: readonly Partida[]): Partida[] {
  return partidas.filter((p) => llevaBordado(p) && !tieneBordadoDefinido(p));
}

export type FamiliaDeBordado = {
  clave: string;
  nombre: string;
  clase: string;
  manga: "Larga" | "Corta" | "";
};

function mangaDe(manga: string, descripcion: string): "Larga" | "Corta" | "" {
  if (/larga/i.test(manga)) return "Larga";
  if (/corta/i.test(manga)) return "Corta";
  if (/\bML\b|M\/LARGA|MANGA LARGA/i.test(descripcion)) return "Larga";
  if (/\bMC\b|M\/CORTA|MANGA CORTA/i.test(descripcion)) return "Corta";
  return "";
}

export function familiaDeBordado(p: Partida): FamiliaDeBordado {
  const prenda = PRENDAS.find((x) => x.sku.trim().toUpperCase() === p.modelo.trim().toUpperCase());
  const clase = normalizarClase(prenda?.clase ?? "");
  const manga = mangaDe(prenda?.manga || p.mangaBase, prenda?.descripcion ?? p.descripcion);
  const base = nombreDeFamilia(clase);
  return {
    clave: `${clase}|${manga}`,
    clase,
    manga,
    nombre: manga ? `${base} · manga ${manga.toLowerCase()}` : base,
  };
}

export type GrupoDeFamilia = { familia: FamiliaDeBordado; partidas: Partida[] };

/** Las partidas agrupadas por familia de bordado, en el orden del pedido. */
export function agruparPorFamilia(partidas: readonly Partida[]): GrupoDeFamilia[] {
  const grupos = new Map<string, GrupoDeFamilia>();
  for (const p of partidas) {
    const f = familiaDeBordado(p);
    const g = grupos.get(f.clave) ?? { familia: f, partidas: [] };
    g.partidas.push(p);
    grupos.set(f.clave, g);
  }
  return [...grupos.values()];
}

/** El juego de bordados de la primera talla con piezas que tiene alguno. */
function juegoDe(p: Partida): Record<string, Eleccion> | null {
  const r = p.renglones.find((x) => x.cantidad > 0 && bordadosDeRenglon(x).length > 0);
  if (!r) return null;
  return Object.fromEntries(
    Object.entries(r.elecciones).filter(([, e]) => e.logo || e.texto.texto.trim()),
  );
}

/** La prenda de la que se copia: la primera marcada que ya tiene bordado. */
export function origenDelBordado(partidas: readonly Partida[]): Partida | null {
  return partidas.find((p) => llevaBordado(p) && tieneBordadoDefinido(p)) ?? null;
}

const nombrePos = (clave: string): string =>
  POSICIONES_PREVIA.find((p) => p.clave === clave)?.nombre ?? clave;

export type RepartoPorFamilia = {
  familia: FamiliaDeBordado;
  partidas: string[];
  posiciones: string[];
  /** De dónde salieron las posiciones de esta familia. */
  como: "del-origen" | "de-la-familia" | "adaptadas" | "sin-posicion";
  /** La medida no está verificada contra el catálogo de esta prenda. */
  medidaSinVerificar: boolean;
};

export type BordadoReplicado = {
  partidas: Partida[];
  reparto: RepartoPorFamilia[];
};

/** Aplica el bordado de `origenId` a todas las partidas marcadas con bordado,
 *  adaptando las posiciones por familia. Las no marcadas no se tocan. */
export function replicarBordado(partidas: readonly Partida[], origenId: string): BordadoReplicado {
  const origen = partidas.find((p) => p.id === origenId);
  const juego = origen ? juegoDe(origen) : null;
  if (!origen || !juego) return { partidas: [...partidas], reparto: [] };

  const famOrigen = familiaDeBordado(origen).clave;
  const principal = Object.values(juego)[0]!;
  const reparto: RepartoPorFamilia[] = [];
  const juegoPorFamilia = new Map<string, Record<string, Eleccion>>();

  for (const g of agruparPorFamilia(partidas)) {
    const marcadas = g.partidas.filter(llevaBordado);
    if (marcadas.length === 0) continue;
    let como: RepartoPorFamilia["como"];
    let destino: Record<string, Eleccion>;

    if (g.familia.clave === famOrigen) {
      como = "del-origen";
      destino = juego;
    } else {
      const propio = marcadas.map(juegoDe).find((j) => j !== null) ?? null;
      if (propio) {
        como = "de-la-familia";
        /* La posición es de la familia; el diseño, el del origen. */
        destino = Object.fromEntries(
          Object.keys(propio).map((clave) => [clave, { ...(juego[clave] ?? principal) }]),
        );
      } else {
        const muestra = marcadas[0]!;
        const conCatalogo = posicionesDeLaPrenda(muestra.modelo, { soloBordado: true }).origen;
        const quedan =
          conCatalogo === "catalogo-de-la-prenda"
            ? Object.keys(juego).filter(
                (clave) =>
                  posicionesQueNoCaben({ sku: muestra.modelo, clase: g.familia.clase }, [
                    { clavePosicion: clave },
                  ]).length === 0,
              )
            : /* Sin catálogo de posiciones cargado no hay de dónde validar: el NT
               * bloquea el guardado, así que aquí tampoco se hereda nada. */
              [];
        if (quedan.length > 0) {
          como = quedan.length === Object.keys(juego).length ? "del-origen" : "adaptadas";
          destino = Object.fromEntries(quedan.map((c) => [c, { ...juego[c]! }]));
        } else {
          /* Ninguna posición del origen existe en esta prenda: se declara, no
           * se rellena. Queda marcada y sin bordado, y el pendiente lo dice. */
          como = "sin-posicion";
          destino = {};
        }
      }
    }
    juegoPorFamilia.set(g.familia.clave, destino);
    reparto.push({
      familia: g.familia,
      partidas: marcadas.map((p) => p.id),
      posiciones: Object.keys(destino).map(nombrePos),
      como,
      medidaSinVerificar: marcadas.some(
        (p) => posicionesDeLaPrenda(p.modelo, { soloBordado: true }).medidaSinVerificar,
      ),
    });
  }

  const nuevas = partidas.map((p) => {
    if (!llevaBordado(p)) return p;
    const destino = juegoPorFamilia.get(familiaDeBordado(p).clave);
    if (!destino) return p;
    return {
      ...p,
      llevaBordado: true,
      renglones: p.renglones.map((r) =>
        r.cantidad > 0
          ? {
              ...r,
              elecciones: Object.fromEntries(
                Object.entries(destino).map(([k, v]) => [k, { ...v, generado: false }]),
              ),
            }
          : r,
      ),
    };
  });
  return { partidas: nuevas, reparto };
}

/** Marcar o desmarcar una partida. Desmarcarla quita sus bordados: una prenda
 *  que no lleva bordado no puede cobrar uno. */
export function marcarBordadoEn(p: Partida, lleva: boolean): Partida {
  if (lleva) return { ...p, llevaBordado: true };
  return {
    ...p,
    llevaBordado: false,
    renglones: p.renglones.map((r) => ({ ...r, elecciones: {} })),
  };
}
