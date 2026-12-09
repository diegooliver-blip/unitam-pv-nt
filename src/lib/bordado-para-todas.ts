import { PRENDAS } from "@/lib/catalogo-oficial";
import { traducirBordadoAPrenda } from "@/lib/erp/replicar-por-equivalencia";
import {
  bordadosDeRenglon,
  ELECCION_INICIAL,
  empezoBordado,
  type Eleccion,
  type Partida,
} from "@/lib/calculo";
import { nombreDeFamilia, normalizarClase } from "@/lib/erp/familia";
import { juegosDe, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { cambioLoQueSeVio } from "@/lib/evidencia-preview";
import { tipoDeMangaDelModelo } from "@/lib/calibracion-por-modelo";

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
 *  ya tiene algún bordado EMPEZADO (logotipo o texto, aunque le falte la
 *  posición). Desde el 2026-11-23 el carrito no marca «Lleva bordado»: lo
 *  empezado sin posición cuenta como «Falta definir el bordado» y frena
 *  «Pagar ahora» igual que lo frenaba la marca; una prenda lisa se paga. */
export function llevaBordado(p: Partida): boolean {
  if (p.llevaBordado !== undefined) return p.llevaBordado;
  /* En cualquier grupo de piezas de la talla, no sólo en el que se edita. */
  return p.renglones.some(
    (r) =>
      r.cantidad > 0 && juegosDe(r).some((j) => Object.values(j.elecciones).some(empezoBordado)),
  );
}

/* ── «A TODAS» Y LOS GRUPOS DE PIEZAS (orden de Diego, 2026-12-09) ─────────
 *
 * Una talla partida en grupos tiene un juego ACTIVO (`r.elecciones`, el que el
 * estudio edita) y juegos APARTADOS (`r.grupos`). La regla, fijada por
 * `reglas-bordado-para-todas.ts`, `reglas-poner-en-todas.ts` y
 * `reglas-aplicar-a-todas-las-familias.ts`:
 *
 *   1. «Aplicar a todas» / «poner en todas» COPIA el juego del grupo activo del
 *      origen y lo ESCRIBE en el grupo activo de cada talla de la prenda destino.
 *   2. NUNCA pisa ni borra un grupo apartado, ni cambia sus piezas: ni al
 *      aplicar, ni al dejar una prenda «para revisar», ni al desmarcarla.
 *   3. Una prenda destino con grupos LO DICE en su ficha y en la campana
 *      (`AVISO_DE_GRUPOS`): nadie debe creer que se aplicó a todas sus piezas.
 *   4. Una prenda con bordado en un grupo apartado LLEVA bordado y lo tiene
 *      definido, aunque el grupo activo esté vacío. */
export const AVISO_DE_GRUPOS: NoAplicado = {
  posicion: "tiene grupos de piezas:",
  motivo: "se aplicó sólo al grupo en edición",
  ajuste: true,
};
export const tieneGruposDePiezas = (p: Pick<Partida, "renglones">): boolean =>
  p.renglones.some((r) => r.cantidad > 0 && tieneGrupos(r));
/** Los bordados que CUENTAN de la talla, en todos sus grupos de piezas. */
const bordadosDeTodosLosGrupos = (r: Partida["renglones"][number]): Eleccion[] =>
  tieneGrupos(r)
    ? juegosDe(r).flatMap((j) => bordadosDeRenglon({ ...r, elecciones: j.elecciones }))
    : bordadosDeRenglon(r);

/** ¿Ya tiene un bordado definido (logotipo o texto) en alguna talla con piezas? */
export function tieneBordadoDefinido(p: Partida): boolean {
  return p.renglones.some((r) => r.cantidad > 0 && bordadosDeTodosLosGrupos(r).length > 0);
}

/** 2026-10-23 · ¿Es gorra? (clase `PT_GORRA` del ERP; sin clase, la
 *  descripción). Una gorra NO recibe nada de «aplicar a todas» (Diego): su
 *  ficha dice «no se aplicó la personalización: es gorra». */
export function esGorra(p: Partida): boolean {
  if (familiaDeBordado(p).clase === "PT_GORRA") return true;
  const prenda = PRENDAS.find((x) => x.sku.trim().toUpperCase() === p.modelo.trim().toUpperCase());
  return /\bGORRA\b/i.test(prenda?.descripcion ?? p.descripcion ?? "");
}

/** 2026-11-04 · LA GORRA NACE EN TÉCNICA «GORRA» (Diego). El NT de escritorio
 *  da de alta los logotipos de gorra con técnica «Gorra»: el kit cobra LG014A
 *  «1 LOGOTIPO BORDADO GORRA CHICA» ($38.79 menudeo, `precios.ts`) y el alta
 *  lleva como tamaño la posición de gorra (Frente, Costado…), con cve_tamano
 *  LG014A de pvcatborimp_codigo. Antes nacía en «Bordado dry action» / LG001A
 *  (mismo precio, otra técnica y otra clave). */
export const TECNICA_DE_GORRA = "Gorra";

/** La técnica con que NACE un bordado en esta partida. Sólo el nacimiento:
 *  quien atiende la cambia en un toque, y un logotipo recodificado conserva la
 *  técnica de su original (`recodificacion.ts`), que llega explícita. */
export function tecnicaPorOmision(p: Partida): string {
  return GORRA_NACE_EN_TECNICA_GORRA && esGorra(p) ? TECNICA_DE_GORRA : ELECCION_INICIAL.tipo;
}

/** APAGADO (2026-11-04): con técnica «Gorra», el alta exige el tamaño de gorra
 *  (= posición: Frente / Costado sin Ojillo / Costado con Ojillo), y la tabla
 *  posición del ERP → tamaño de pvcatborimp_codigo no existe todavía (la da
 *  Diego). Sin ella el alta queda con un pendiente de captura y el pedido NO
 *  se manda al punto de venta. Se enciende cuando llegue la tabla. */
export const GORRA_NACE_EN_TECNICA_GORRA = false;

/** `ELECCION_INICIAL` con la técnica por omisión de la partida. */
export function eleccionInicialDe(p: Partida): Eleccion {
  return { ...ELECCION_INICIAL, tipo: tecnicaPorOmision(p) };
}

/** Aviso (no corrige) cuando un logotipo de gorra NO va en técnica «Gorra»:
 *  un recodificado que trae la técnica de su original, o uno que quien atiende
 *  cambió a mano. La recodificación conserva la técnica del original y aquí no
 *  se toca; se dice para que se decida a la vista. `null` si no hay choque. */
export function avisoDeTecnicaEnGorra(p: Partida, e: Eleccion): string | null {
  if (!esGorra(p) || e.modo !== "imagen" || !e.logo) return null;
  if (e.tipo.trim().toLowerCase() === TECNICA_DE_GORRA.toLowerCase()) return null;
  const origen = e.recodificar ? " (recodificado: conserva la técnica de su original)" : "";
  return `Logotipo en gorra con técnica «${e.tipo}»${origen}: el NT da de alta la gorra en técnica «Gorra» (LG014A).`;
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
export function juegoDe(p: Partida): Record<string, Eleccion> | null {
  const r = p.renglones.find((x) => x.cantidad > 0 && bordadosDeRenglon(x).length > 0);
  if (!r) return null;
  return Object.fromEntries(
    Object.entries(r.elecciones).filter(([, e]) => e.logo || e.texto.texto.trim()),
  );
}

/** 2026-10-23 · La huella del juego de una prenda: posiciones, logotipo o
 *  texto, tamaño, técnica, medida e hilos. Dos prendas con la misma huella
 *  llevan la misma PERSONALIZACIÓN (`personalizaciones-del-pedido.ts`). Sin
 *  bordado = "". */
export function huellaDelJuego(p: Partida): string {
  const juego = juegoDe(p);
  if (!juego) return "";
  return JSON.stringify(
    Object.keys(juego)
      .sort()
      .map((k) => {
        const e = juego[k]!;
        return [
          k,
          e.logo,
          e.texto.texto.trim(),
          e.tamano,
          e.tipo,
          e.arte?.anchoCm ?? null,
          e.arte?.altoCm ?? null,
          e.mapaHilos ?? null,
        ];
      }),
  );
}

/** ¿La personalizaron a mano? Tiene bordado y no es el que le puso «aplicar»
 *  (o se lo cambiaron después en el estudio: su huella ya no coincide). */
export function personalizadaAMano(p: Partida): boolean {
  const h = huellaDelJuego(p);
  return h !== "" && !(p.aplicada && p.aplicada.huella === h);
}

/** La prenda de la que se copia: la primera marcada que ya tiene bordado. */
export function origenDelBordado(partidas: readonly Partida[]): Partida | null {
  return partidas.find((p) => llevaBordado(p) && tieneBordadoDefinido(p)) ?? null;
}

const nombrePos = (clave: string): string => nombreDePosicion(clave);

/** El nombre de la parte para la leyenda: el puño vive dentro de la fila
 *  «Manga» del mapa, así que se lee de la descripción del ERP («LOGOTIPO
 *  PUÑO DERECHO CENTRADO» → «Puño derecho»). */
export function nombreDeParte(clave: string, modelo: string): string {
  const d =
    posicionesDeLaPrenda(modelo, { soloBordado: true }).posiciones.find(
      (p) => `${p.linea}${p.sublinea}${p.clave}` === clave,
    )?.descripcion ?? "";
  if (/PUÑO/i.test(d))
    return /IZQ/i.test(d) ? "Puño izquierdo" : /DER/i.test(d) ? "Puño derecho" : "Puño";
  return nombreDePosicion(clave, modelo);
}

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

/** 2026-10-23 · Lo que «aplicar a todas» NO puso en una prenda y por qué; la
 *  ficha de esa prenda lo dice en una línea (`LoQueNoSeAplico`). */
export type NoAplicado = {
  posicion: string;
  motivo: string;
  /** Sí se aplicó, pero reducido para caber en las tallas de la prenda. */
  ajuste?: true;
};

/** La leyenda de UNA restricción, como sale en la ficha de la prenda. */
export function leyendaDeRestriccion(x: NoAplicado): string {
  if (x.ajuste) return `En esta prenda ${x.posicion} ${x.motivo}`;
  return x.posicion
    ? `En esta prenda no se aplicó ${x.posicion}: ${x.motivo}`
    : `En esta prenda no se aplicó la personalización: ${x.motivo}`;
}

/** Las restricciones de cada prenda tras «aplicar a todas» (para la ficha y
 *  para el aviso de la campanita). Las prendas sin restricción no salen. Puro. */
export function restriccionesPorPrenda(
  partidas: readonly Partida[],
): { partidaId: string; descripcion: string; leyendas: string[] }[] {
  return partidas
    .filter((p) => (p.noAplicado?.length ?? 0) > 0)
    .map((p) => ({
      partidaId: p.id,
      descripcion: p.descripcion,
      leyendas: p.noAplicado!.map(leyendaDeRestriccion),
    }));
}

/** Por qué una posición del origen no va en esta prenda según su manga
 *  (`calibracion-por-modelo.ts`: en manga corta o sin manga NO HAY PUÑO). */
export function motivoPorManga(nombre: string, modelo: string): string | null {
  const manga = tipoDeMangaDelModelo(modelo);
  if (/^Puño/i.test(nombre) && (manga === "corta" || manga === "sin"))
    return manga === "corta" ? "es de manga corta" : "es sin manga";
  if (/^Manga/i.test(nombre) && manga === "sin") return "es sin manga";
  return null;
}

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
  return p.renglones.some(
    (r) => r.cantidad > 0 && bordadosDeTodosLosGrupos(r).some((e) => !e.generado),
  );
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
  opciones: { soloVacias?: boolean; respetarPropias?: boolean } = {},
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
    { elecciones: Record<string, Eleccion>; generado: boolean; ajustes: NoAplicado[] }
  >();
  const revisarPorFamilia = new Map<
    string,
    { revisar: { partidaId: string; motivo: string }[]; ajustes: number }
  >();

  /** Traduce el juego del origen a UNA partida (`traducirBordadoAPrenda`) y deja
   *  el resultado en `juegoPorPartida`. Devuelve el motivo si la prenda entera
   *  queda para revisar, o cuántos ajustes de tamaño llevó si se aplicó. */
  const traducirPartida = (m: Partida): string | number => {
    const r = traducirBordadoAPrenda(juego, origen.modelo, {
      id: m.id,
      modelo: m.modelo,
      tallas: m.renglones.filter((x) => x.cantidad > 0).map((x) => x.talla),
    });
    if (r.estado === "aplica") {
      /* Si alguna posición cambió de clave, el cliente no la ha visto:
       * la copia no hereda «generado». */
      const mismas =
        r.traducciones.every((t) => t.de === t.a) &&
        r.ajustes.length === 0 &&
        r.fueraDeLaFoto.length === 0 &&
        r.paraRevisar.length === 0;
      /* Un puño del origen no se traduce a otra parte de una prenda de
       * manga corta o sin manga: no tiene esa parte, y se dice. */
      const sinParte = r.traducciones
        .map((t) => ({
          t,
          nombre: nombreDeParte(t.de, origen.modelo),
        }))
        .map((x) => ({ ...x, motivo: motivoPorManga(x.nombre, m.modelo) }))
        .filter((x) => x.motivo);
      const elecciones = Object.fromEntries(
        Object.entries(r.elecciones).filter(([k]) => !sinParte.some((x) => x.t.a === k)),
      );
      juegoPorPartida.set(m.id, {
        elecciones,
        generado: mismas,
        ajustes: [
          ...sinParte.map((x) => ({ posicion: x.nombre, motivo: x.motivo! })),
          ...r.ajustes.map((a) => ({
            posicion: nombreDeParte(a.clave, m.modelo),
            motivo: `se redujo a ${a.propuesto.anchoCm} × ${a.propuesto.altoCm} cm para caber en todas sus tallas`,
            ajuste: true as const,
          })),
          /* 2026-11-02 · Ninguna subposición del destino quedaba en su
           * foto sin tapar nada: va la más usada y se dice. */
          /* D3 (2026-11-18): la espalda centrada sin equivalente se dice en la
           * ficha por posición (DEFINIDO 23-oct); lo demás sí se puso. */
          ...r.paraRevisar.map((x) => ({
            posicion: nombreDeParte(x.de, origen.modelo),
            motivo: x.motivo,
          })),
          ...r.fueraDeLaFoto.map((f) => ({
            posicion: nombreDeParte(f.clave, m.modelo),
            motivo: f.motivo,
            ajuste: true as const,
          })),
        ],
      });
      return r.ajustes.length;
    }
    return r.motivo;
  };

  for (const g of agruparPorFamilia(partidas)) {
    /* 2026-10-23 · Una gorra no recibe nada de «aplicar a todas». */
    const marcadas = g.partidas.filter(
      (p) => llevaBordado(p) && (p.id === origenId || !esGorra(p)),
    );
    if (marcadas.length === 0) continue;
    let como: RepartoPorFamilia["como"];
    /* Ya no hay copia a ciegas (2026-10-14): nada queda «sin confirmar». */
    const sinValidar = false;
    let destino: Record<string, Eleccion>;

    if (g.familia.clave === famOrigen) {
      como = "del-origen";
      destino = juego;
      /* 2026-11-18 · Misma familia no es mismo catálogo: la bata BACSCC0D0304D
       * (PT_RESTAUR, como la filipina) no tiene la 0803QQ de la filipina y la
       * recibía tal cual, sin dibujo ni alta en el NT. La prenda a la que le
       * falta en su catálogo del ERP alguna clave del catálogo del origen se
       * traduce como otra familia; las demás reciben el juego tal cual. */
      const catalogoDe = (modelo: string) =>
        new Set(
          posicionesDeLaPrenda(modelo, { soloBordado: true })
            .posiciones.filter((x) => !x.filtroNt)
            .map((x) => `${x.linea}${x.sublinea}${x.clave}`),
        );
      /* Sólo cuentan las claves que el ERP sí da de alta en la prenda origen. */
      const delOrigen = catalogoDe(origen.modelo);
      const claves = Object.keys(juego).filter((k) => delOrigen.has(k));
      const ajenas = marcadas.filter((m) => {
        if (m.id === origenId || claves.length === 0) return false;
        const suyas = catalogoDe(m.modelo);
        return claves.some((k) => !suyas.has(k));
      });
      if (ajenas.length) {
        let ajustes = 0;
        for (const m of marcadas) {
          if (!ajenas.includes(m)) {
            juegoPorPartida.set(m.id, { elecciones: juego, generado: true, ajustes: [] });
            continue;
          }
          /* Lo que la hermana sí tiene se queda igual; cada clave que le falta se
           * traduce SOLA (una casaca sin manga no pierde por eso el pecho), y la
           * que no tiene equivalente se dice en su ficha, como antes. */
          const suyas = catalogoDe(m.modelo);
          const elecciones: Record<string, Eleccion> = {};
          const avisos: NoAplicado[] = [];
          let mismas = true;
          for (const [k, e] of Object.entries(juego))
            if (!delOrigen.has(k) || suyas.has(k)) elecciones[k] ??= e;
          for (const [k, e] of Object.entries(juego)) {
            if (!delOrigen.has(k) || suyas.has(k)) continue;
            const nombre = nombreDeParte(k, origen.modelo);
            const r = traducirBordadoAPrenda({ [k]: e }, origen.modelo, {
              id: m.id,
              modelo: m.modelo,
              tallas: m.renglones.filter((x) => x.cantidad > 0).map((x) => x.talla),
            });
            if (r.estado !== "aplica") {
              avisos.push({ posicion: nombre, motivo: r.motivo });
              continue;
            }
            mismas = false;
            for (const t of r.traducciones) {
              const porManga = motivoPorManga(nombre, m.modelo);
              if (porManga) avisos.push({ posicion: nombre, motivo: porManga });
              else if (elecciones[t.a])
                avisos.push({
                  posicion: nombre,
                  motivo: `cae en el mismo lugar que otra posición (${t.a})`,
                });
              else elecciones[t.a] = r.elecciones[t.a]!;
            }
            ajustes += r.ajustes.length;
            avisos.push(
              ...r.ajustes.map((a) => ({
                posicion: nombreDeParte(a.clave, m.modelo),
                motivo: `se redujo a ${a.propuesto.anchoCm} × ${a.propuesto.altoCm} cm para caber en todas sus tallas`,
                ajuste: true as const,
              })),
              ...r.paraRevisar.map((x) => ({ posicion: nombre, motivo: x.motivo })),
              ...r.fueraDeLaFoto.map((f) => ({
                posicion: nombreDeParte(f.clave, m.modelo),
                motivo: f.motivo,
                ajuste: true as const,
              })),
            );
          }
          juegoPorPartida.set(m.id, { elecciones, generado: mismas, ajustes: avisos });
        }
        revisarPorFamilia.set(g.familia.clave, { revisar: [], ajustes });
      }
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
          const x = traducirPartida(m);
          if (typeof x === "string") revisar.push({ partidaId: m.id, motivo: x });
          else ajustes += x;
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
    /* 2026-10-23 · GORRA FUERA DE «APLICAR A TODAS» (Diego): no se le pone
     * nada; conserva lo suyo, si ya tenía, y su ficha lo dice en rojo. */
    if (p.id !== origenId && esGorra(p)) {
      const { noAplicado: _previo, ...resto } = p;
      return {
        ...resto,
        llevaBordado: tieneBordadoDefinido(p),
        noAplicado: [{ posicion: "", motivo: "es gorra" }],
      };
    }
    /* `soloVacias`: llenar las marcadas que no tienen bordado, sin pisar una
     * que ya lleva el suyo (otro logotipo del mismo pedido). */
    if (opciones.soloVacias && p.id !== origenId && tieneBordadoDefinido(p)) return p;
    /* 2026-10-23 · `respetarPropias`: una prenda personalizada A MANO (otra
     * PERSONALIZACIÓN del pedido) no se pisa; las heredadas sí se reemplazan. */
    if (opciones.respetarPropias && p.id !== origenId && personalizadaAMano(p)) return p;
    const fam = familiaDeBordado(p).clave;
    const traducida = juegoPorPartida.get(p.id);
    /* Por equivalencia sin traducción = «para revisar»: no se le pone nada,
     * y la ficha dice por qué. */
    if (!traducida && juegoPorFamilia.has(fam) && revisarPorFamilia.has(fam)) {
      const motivo = revisarPorFamilia.get(fam)!.revisar.find((x) => x.partidaId === p.id)?.motivo;
      return motivo
        ? {
            ...p,
            /* Lo heredado de antes se quita; lo propio se queda, como siempre. */
            ...(p.aplicada && !personalizadaAMano(p)
              ? { renglones: p.renglones.map((r) => ({ ...r, elecciones: {} })) }
              : {}),
            noAplicado: [{ posicion: "", motivo }],
            aplicada: { origenId, huella: "", deHuella: huellaDelJuego(origen) },
          }
        : p;
    }
    const destino = traducida?.elecciones ?? juegoPorFamilia.get(fam);
    if (!destino) return p;
    /* Origen generado: es el mismo logotipo ya visto y aprobado; la copia
     * queda lista en todas las familias, sin «verifica este bordado». Cada
     * prenda lo enseña en el cierre sobre su tela (`MuestraEnTela`) antes de
     * la firma. */
    const generado = heredable && (traducida ? traducida.generado : true);
    /* 2026-10-23 · Lo que no se pone se dice en la ficha de la prenda. Un
     * puño en manga corta no se copia: la prenda no tiene esa parte. */
    const noAplicado: NoAplicado[] = [...(traducida?.ajustes ?? [])];
    /* Con grupos de piezas se escribe sólo en el grupo activo de cada talla
     * (el `...r` de abajo conserva `r.grupos` intactos), y se dice. */
    if (p.id !== origenId && tieneGruposDePiezas(p)) noAplicado.push(AVISO_DE_GRUPOS);
    const puestas = Object.entries(destino).filter(([k]) => {
      const nombre = nombreDeParte(k, p.modelo);
      const motivo = p.id === origenId ? null : motivoPorManga(nombre, p.modelo);
      if (motivo) noAplicado.push({ posicion: nombre, motivo });
      return !motivo;
    });
    if (!traducida && p.id !== origenId)
      for (const k of Object.keys(juego))
        if (!(k in destino))
          noAplicado.push({
            posicion: nombreDeParte(k, origen.modelo),
            motivo: "no está disponible en este modelo",
          });
    const { noAplicado: _anterior, aplicada: _antes, ...sinAviso } = p;
    const puesta: Partida = {
      ...sinAviso,
      llevaBordado: true,
      ...(noAplicado.length > 0 ? { noAplicado } : {}),
      /* Los renglones en 0 no se tocan: al revivir con «+» toman el bordado
       * de una hermana viva (`actualizarRenglon` en pedido-erp.tsx). */
      renglones: p.renglones.map((r) =>
        r.cantidad > 0
          ? {
              ...r,
              elecciones: Object.fromEntries(puestas.map(([k, v]) => [k, { ...v, generado }])),
            }
          : r,
      ),
    };
    /* 2026-10-23 · La copia queda marcada como HEREDADA de su origen, con la
     * huella de lo que se le puso: así la hoja sabe que no es una
     * personalización propia (`personalizaciones-del-pedido.ts`). */
    if (p.id === origenId) return { ...puesta, ...(p.aplicada ? { aplicada: p.aplicada } : {}) };
    return {
      ...puesta,
      aplicada: { origenId, huella: huellaDelJuego(puesta), deHuella: huellaDelJuego(origen) },
    };
  });
  return { partidas: nuevas, reparto };
}

/** Marcar o desmarcar una partida. Desmarcarla quita sus bordados: una prenda
 *  que no lleva bordado no puede cobrar uno. */
export function marcarBordadoEn(p: Partida, lleva: boolean): Partida {
  if (lleva) return { ...p, llevaBordado: true };
  /* Grupos de piezas (2026-12-09): se vacía el grupo ACTIVO de cada talla; los
   * apartados no se borran. Y si alguno lleva bordado, la prenda SIGUE llevando
   * bordado: no puede decir «sin bordado» y cobrar el de un grupo apartado. */
  const renglones = p.renglones.map((r) => ({ ...r, elecciones: {} }));
  return { ...p, llevaBordado: tieneBordadoDefinido({ ...p, renglones }), renglones };
}

/** 2026-10-23 · Quitar UN bordado de esta prenda (la posición, en todas sus
 *  tallas). Si era el único, la prenda queda sin bordado. Los montos salen
 *  solos de las elecciones que quedan (`calcularTotales`, servidor). */
export function sinBordadoEn(p: Partida, posicion: string): Partida {
  const renglones = p.renglones.map((r) => {
    if (!(posicion in r.elecciones)) return r;
    const { [posicion]: _quitada, ...resto } = r.elecciones;
    return { ...r, elecciones: resto };
  });
  /* Se quita del grupo en edición; lo de los grupos apartados sigue contando. */
  const queda = tieneBordadoDefinido({ ...p, renglones });
  return { ...p, renglones, ...(queda ? {} : { llevaBordado: false }) };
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
