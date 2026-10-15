import { PRENDAS } from "@/lib/catalogo-oficial";
import { traducirBordadoAPrenda } from "@/lib/erp/replicar-por-equivalencia";
import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { nombreDeFamilia, normalizarClase } from "@/lib/erp/familia";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { cambioLoQueSeVio } from "@/lib/evidencia-preview";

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
 * ── QUÉ QUEDA LISTO Y QUÉ HAY QUE VERIFICAR ────────────────────────────────
 *
 *   · MISMA FAMILIA que el origen (misma `Clasificacion` y misma manga): la
 *     copia HEREDA el `generado` del origen. Queda lista sin volver a pasar
 *     por el estudio.
 *   · OTRA FAMILIA: nace con `generado: false` y la pantalla la marca
 *     «Verifica este bordado», con el camino al estudio en esa prenda.
 *   · SIN POSICIÓN DEL CATÁLOGO: sin bordado, declarada, como siempre.
 *
 * POR QUÉ HEREDAR EL «GENERADO» NO ROMPE LA CADENA DE LOS SEIS TOQUES. El tap
 * «Generar» existe para que el cliente VEA lo que va a firmar. Dentro de la
 * misma familia la copia es el MISMO juego de elecciones (mismo logotipo o
 * texto, mismas posiciones, misma medida, mismo fondo, mismos hilos): las dos
 * entradas de la huella —`sha256Posicion` y `sha256Params`, ver
 * `evidencia-preview.ts`— salen idénticas a las del origen, así que la vista
 * previa que el cliente ya vio es, byte por byte, la de la copia. Pedirle que
 * la vuelva a generar sería enseñarle otra vez la misma imagen. En otra
 * familia la posición se adapta (otra prenda, otro sitio): eso SÍ es algo que
 * el cliente no ha visto, y por eso ahí no se hereda.
 *
 * Tres candados:
 *   1. Solo se hereda si el origen se generó DE VERDAD: todos sus bordados con
 *      `generado: true` y todas sus tallas con el mismo juego que se copia
 *      (si una talla tenía otro diseño, lo que vio el cliente no es la copia).
 *      Origen sin generar ⇒ copias sin generar.
 *   2. La firma NO se hereda: aplicar tira la firma (`pedido-erp.tsx`), y las
 *      huellas que se amarran al firmar (`huellasDelPedido`) recorren TODAS las
 *      partidas, heredadas incluidas. Cambiar después una copia cambia su
 *      huella y tira la firma y su «generado», como cualquier otro bordado.
 *   3. El consentimiento, la firma y la confirmación siguen en el cierre, en
 *      su orden. Ningún toque se fusiona ni se da por dado.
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

const nombrePos = (clave: string): string => nombreDePosicion(clave);

export type RepartoPorFamilia = {
  familia: FamiliaDeBordado;
  partidas: string[];
  posiciones: string[];
  /** De dónde salieron las posiciones de esta familia. */
  como: "del-origen" | "de-la-familia" | "adaptadas" | "misma-posicion" | "por-equivalencia";
  /** Alguna posición no está confirmada en el catálogo de posiciones de
   *  esta prenda (o la prenda no tiene catálogo cargado). NO bloquea: el
   *  logotipo se aplica igual; se avisa para que Bordados lo confirme. */
  posicionSinValidar: boolean;
  /** La medida no está verificada contra el catálogo de esta prenda. */
  medidaSinVerificar: boolean;
  /** Quedan generadas sin volver al estudio: el origen ya se generó y es el
   *  mismo logotipo. Si es `false`, falta generar el origen. */
  heredaGenerado: boolean;
  /** 2026-10-14 · Prendas de esta familia que se quedan SIN el bordado porque
   *  no hay equivalencia de posición o el logotipo no cabe, con su motivo
   *  (`reglas/posiciones-por-familia.md`, `replicar-por-equivalencia.ts`). */
  revisar?: { partidaId: string; motivo: string }[];
  /** Cuántas posiciones se ajustaron de tamaño para caber. */
  ajustes?: number;
};

export type BordadoReplicado = {
  partidas: Partida[];
  reparto: RepartoPorFamilia[];
};

/** ¿El origen se generó de verdad, y lo que se va a copiar es exactamente lo
 *  que el cliente vio? Todos sus bordados generados y, en cada talla con
 *  piezas, el mismo juego que `juegoDe` (misma huella). */
export function origenGenerado(p: Partida): boolean {
  const juego = juegoDe(p);
  if (!juego) return false;
  return p.renglones
    .filter((r) => r.cantidad > 0)
    .every((r) => {
      const propias = Object.fromEntries(
        Object.entries(r.elecciones).filter(([, e]) => e.logo || e.texto.texto.trim()),
      );
      if (Object.values(propias).some((e) => !e.generado)) return false;
      const claves = new Set([...Object.keys(propias), ...Object.keys(juego)]);
      return [...claves].every((k) => !cambioLoQueSeVio(propias[k], juego[k], k));
    });
}

/** ¿Esta partida tiene algún bordado (en tallas con piezas) sin generar? */
export function tieneBordadoSinGenerar(p: Partida): boolean {
  return p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).some((e) => !e.generado));
}

/** Las marcadas con bordado definido que todavía hay que ver en el estudio. */
export function porVerificar(partidas: readonly Partida[]): Partida[] {
  return partidas.filter((p) => llevaBordado(p) && tieneBordadoSinGenerar(p));
}

/** Aplica el bordado de `origenId` a todas las partidas marcadas con bordado,
 *  adaptando las posiciones por familia. Las no marcadas no se tocan. */
export function replicarBordado(
  partidas: readonly Partida[],
  origenId: string,
  opciones: { soloVacias?: boolean } = {},
): BordadoReplicado {
  const origen = partidas.find((p) => p.id === origenId);
  const juego = origen ? juegoDe(origen) : null;
  if (!origen || !juego) return { partidas: [...partidas], reparto: [] };

  const famOrigen = familiaDeBordado(origen).clave;
  /* Candado 1: sin origen generado de verdad, nadie hereda. */
  const heredable = origenGenerado(origen);
  const principal = Object.values(juego)[0]!;
  const reparto: RepartoPorFamilia[] = [];
  const juegoPorFamilia = new Map<string, Record<string, Eleccion>>();
  const juegoPorPartida = new Map<
    string,
    { elecciones: Record<string, Eleccion>; generado: boolean }
  >();
  const revisarPorFamilia = new Map<
    string,
    { revisar: { partidaId: string; motivo: string }[]; ajustes: number }
  >();

  for (const g of agruparPorFamilia(partidas)) {
    const marcadas = g.partidas.filter(llevaBordado);
    if (marcadas.length === 0) continue;
    let como: RepartoPorFamilia["como"];
    /* Ya no hay copia a ciegas (2026-10-14): nada queda «sin confirmar». */
    const sinValidar = false;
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
        /* POR EQUIVALENCIA (Diego, 2026-10-14). Antes se copiaban LAS MISMAS
         * claves de posición a cualquier familia y una gorra podía recibir
         * posiciones de camisa. Ahora cada prenda traduce cada posición del
         * origen a la equivalente DEL ERP de esa prenda
         * (`reglas/posiciones-por-familia.md`), revisa que el logotipo quepa en
         * todas sus tallas (o propone el tamaño que cabe) y, si no hay
         * equivalencia o no cabe, se queda «para revisar» con su motivo: nunca
         * se coloca a ciegas. Es por prenda, no por familia: dos gorras de la
         * misma familia pueden tener claves distintas. */
        como = "por-equivalencia";
        destino = {};
        const revisar: { partidaId: string; motivo: string }[] = [];
        let ajustes = 0;
        for (const m of marcadas) {
          const r = traducirBordadoAPrenda(juego, origen.modelo, {
            id: m.id,
            modelo: m.modelo,
            tallas: m.renglones.filter((x) => x.cantidad > 0).map((x) => x.talla),
          });
          if (r.estado === "aplica") {
            /* Si alguna posición cambió de clave, el cliente no la ha visto:
             * la copia no hereda «generado». */
            const mismas = r.traducciones.every((t) => t.de === t.a) && r.ajustes.length === 0;
            juegoPorPartida.set(m.id, { elecciones: r.elecciones, generado: mismas });
            ajustes += r.ajustes.length;
          } else revisar.push({ partidaId: m.id, motivo: r.motivo });
        }
        revisarPorFamilia.set(g.familia.clave, { revisar, ajustes });
      }
    }
    juegoPorFamilia.set(g.familia.clave, destino);
    reparto.push({
      familia: g.familia,
      partidas: marcadas.map((p) => p.id),
      posiciones: Object.keys(destino).map(nombrePos),
      como,
      posicionSinValidar: sinValidar,
      medidaSinVerificar: marcadas.some(
        (p) => posicionesDeLaPrenda(p.modelo, { soloBordado: true }).medidaSinVerificar,
      ),
      heredaGenerado: heredable,
      ...(revisarPorFamilia.get(g.familia.clave) ?? {}),
    });
  }

  const nuevas = partidas.map((p) => {
    if (!llevaBordado(p)) return p;
    /* `soloVacias`: llenar las marcadas que no tienen bordado, sin pisar una
     * que ya lleva el suyo (otro logotipo del mismo pedido). */
    if (opciones.soloVacias && p.id !== origenId && tieneBordadoDefinido(p)) return p;
    const fam = familiaDeBordado(p).clave;
    const traducida = juegoPorPartida.get(p.id);
    /* Por equivalencia sin traducción = «para revisar»: no se le pone nada. */
    if (!traducida && juegoPorFamilia.has(fam) && revisarPorFamilia.has(fam)) return p;
    const destino = traducida?.elecciones ?? juegoPorFamilia.get(fam);
    if (!destino) return p;
    /* Origen generado: es el mismo logotipo ya visto y aprobado; la copia
     * queda lista en todas las familias, sin «verifica este bordado». Cada
     * prenda lo enseña en el cierre sobre su tela (`MuestraEnTela`) antes de
     * la firma. */
    const generado = heredable && (traducida ? traducida.generado : true);
    return {
      ...p,
      llevaBordado: true,
      renglones: p.renglones.map((r) =>
        r.cantidad > 0
          ? {
              ...r,
              elecciones: Object.fromEntries(
                Object.entries(destino).map(([k, v]) => [k, { ...v, generado }]),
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

export type LineaPorFamilia = {
  familia: string;
  /** «Frente lado izquierdo», o «elige posición» si no hay equivalente. */
  donde: string;
  eligePosicion: boolean;
  motivo?: string;
};

/** Lo que el interruptor enseña mientras reparte (Diego, 2026-10-15): una
 *  línea por familia con la posición de SU catálogo del ERP que le tocó y, si
 *  no tiene equivalente, «elige posición» con el motivo. Puro. */
export function lineasPorFamilia(
  replica: BordadoReplicado,
  zonaDe: (clave: string, sku: string) => string | null,
): LineaPorFamilia[] {
  return replica.reparto.map((x) => {
    const fuera = new Set((x.revisar ?? []).map((r) => r.partidaId));
    const puesta = replica.partidas.find((p) => x.partidas.includes(p.id) && !fuera.has(p.id));
    const claves = puesta
      ? Object.keys(puesta.renglones.find((r) => r.cantidad > 0)?.elecciones ?? {})
      : [];
    if (!puesta || claves.length === 0)
      return {
        familia: x.familia.nombre,
        donde: "elige posición",
        eligePosicion: true,
        motivo: x.revisar?.[0]?.motivo ?? "Sin posición equivalente en su catálogo del ERP.",
      };
    const donde = claves
      .map((k) => zonaDe(k, puesta.modelo) ?? nombreDePosicion(k, puesta.modelo))
      .join(", ");
    return {
      familia: x.familia.nombre,
      donde: donde.charAt(0).toUpperCase() + donde.slice(1).toLowerCase(),
      eligePosicion: false,
    };
  });
}
