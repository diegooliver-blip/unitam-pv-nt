/* EL CANDADO DE LOS TEXTOS BORDADOS (orden de Diego, 2026-12-14: «no dejes
 * avanzar si no se han seleccionado los textos completos o si no se
 * seleccionan los hilos del texto… que no puedan continuar con el proceso si
 * no terminan de personalizar el texto por completo»).
 *
 * Lógica pura. Un texto bordado está INCOMPLETO cuando:
 *  - no tiene nada escrito (se puso el texto en la prenda y se dejó vacío);
 *  - su clave cobra 2 renglones y sólo se escribió uno;
 *  - va «texto distinto por prenda» y hay piezas sin su texto (o la lista
 *    trae menos renglones que piezas de esa talla);
 *  - un renglón escrito no tiene elegido su hilo.
 * Cada motivo dice la posición, la prenda y la pieza, y trae su lugar
 * (partida + clave) para que la alarma lleve al estudio de ESE texto
 * (`resolver-alarma.ts`, `alarmas/adaptadores.ts`).
 *
 * NO toca a los logotipos ni a «generar» (opcional desde el 2026-11-14): un
 * texto estacionado sin lugar sigue siendo asunto de `logo-sin-posicion.ts`.
 * DEPURAR: evals/datos/reglas-texto-incompleto.ts. */
import { renglonEfectivo } from "@/lib/bordado";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { gruposDe, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { renglonesDeClave } from "@/lib/texto-reparto";

export type QueLeFaltaAlTexto = "vacio" | "renglon" | "piezas" | "hilo";

export type TextoIncompleto = {
  partida: string;
  descripcion: string;
  clave: string;
  /** Nombre de mostrador de la posición («Pecho izquierdo»). */
  posicion: string;
  falta: QueLeFaltaAlTexto;
  /** El motivo completo: qué falta, dónde y en qué prenda/pieza. */
  que: string;
};

/** Cuántas piezas se nombran antes de decir «y N más». */
const PIEZAS_QUE_SE_NOMBRAN = 4;

type Unidad = {
  talla: string;
  cantidad: number;
  elecciones: Record<string, Eleccion>;
  sku: string;
};

/** Cada renglón de talla —o cada grupo de piezas de esa talla— con su juego. */
function unidadesDe(r: RenglonTalla): Unidad[] {
  if (r.cantidad <= 0) return [];
  if (!tieneGrupos(r))
    return [{ talla: r.talla, cantidad: r.cantidad, elecciones: r.elecciones, sku: r.sku }];
  return gruposDe(r)
    .filter((g) => g.cantidad > 0)
    .map((g) => ({
      talla: r.talla,
      cantidad: g.cantidad,
      elecciones: g.activo ? r.elecciones : g.elecciones,
      sku: r.sku,
    }));
}

const lista = (cosas: string[]) =>
  cosas.length <= 1
    ? (cosas[0] ?? "")
    : `${cosas.slice(0, -1).join(", ")} y ${cosas[cosas.length - 1]}`;

/** Todos los textos bordados sin terminar del pedido. Vacío = nada que frenar. */
export function textosIncompletos(partidas: readonly Partida[]): TextoIncompleto[] {
  const out: TextoIncompleto[] = [];
  for (const p of partidas) {
    const dichos = new Set<string>();
    /* Las piezas sin texto se juntan por posición: un solo motivo con todas. */
    const porPieza = new Map<
      string,
      {
        posicion: string;
        piezas: string[];
        faltan: number;
        total: number;
        descuadre: string[];
        sobran: number;
        deMas: string[];
      }
    >();
    const di = (clave: string, posicion: string, falta: QueLeFaltaAlTexto, que: string) => {
      if (dichos.has(que)) return;
      dichos.add(que);
      out.push({ partida: p.id, descripcion: p.descripcion, clave, posicion, falta, que });
    };
    for (const r of p.renglones)
      for (const u of unidadesDe(r))
        for (const [clave, e] of Object.entries(u.elecciones)) {
          if (!e || e.modo !== "texto" || e.sinPosicion) continue;
          const t = e.texto;
          const posicion = posicionDeClave(clave, u.sku)?.nombre ?? clave;
          const donde = `${posicion} (${p.descripcion})`;
          const lineas = t.texto.split(/\r?\n/).map((l) => l.trim());
          const nombres = t.nombresPorPieza ?? [];
          const conLista = nombres.length > 0;
          if (!conLista && lineas.every((l) => l === "")) {
            /* Un cajón con logotipo y modo de texto no es un texto vacío. */
            if (e.logo) continue;
            di(
              clave,
              posicion,
              "vacio",
              `Falta escribir el texto de ${donde}: escríbelo o quita ese texto.`,
            );
            continue;
          }
          /* La clave elegida cobra N renglones: los N van escritos. Con lista
           * por pieza el renglón 1 es el de cada pieza (se revisa abajo). */
          const deLaClave = t.clave ? renglonesDeClave(t.clave) : 0;
          for (let i = conLista ? 1 : 0; i < deLaClave; i++)
            if ((lineas[i] ?? "") === "")
              di(
                clave,
                posicion,
                "renglon",
                `Falta el renglón ${i + 1} del texto de ${donde}: escríbelo o elige la clave de 1 renglón.`,
              );
          if (conLista) {
            const llave = clave;
            const a = porPieza.get(llave) ?? {
              posicion,
              piezas: [],
              faltan: 0,
              total: 0,
              descuadre: [],
              sobran: 0,
              deMas: [],
            };
            porPieza.set(llave, a);
            a.total += u.cantidad;
            let filas = 0;
            nombres.forEach((n, k) => {
              if (n.talla !== u.talla) return;
              filas += n.cantidad;
              if ((n.textos[0] ?? "").trim() !== "") return;
              a.faltan += n.cantidad;
              a.piezas.push(`pieza ${k + 1} (talla ${n.talla})`);
            });
            if (filas < u.cantidad) {
              a.faltan += u.cantidad - filas;
              a.descuadre.push(u.talla);
            } else if (filas > u.cantidad) {
              /* MÁS NOMBRES QUE PIEZAS (2026-12-15): al bajar la cantidad en el
               * carrito la lista se quedaba larga y al ERP viajaban todos los
               * nombres, más piezas con nombre que piezas en la partida. */
              a.sobran += filas - u.cantidad;
              a.deMas.push(u.talla);
            }
          }
          /* El hilo de cada renglón escrito (el mismo índice que la pantalla). */
          const renglones = Math.max(lineas.length, conLista ? 1 : 0);
          for (let i = 0; i < renglones; i++) {
            const esLista = conLista && i === 0;
            const linea = lineas[i] ?? "";
            if (!esLista && linea === "") continue;
            if (renglonEfectivo(t, i).hiloClave) continue;
            di(
              clave,
              posicion,
              "hilo",
              esLista
                ? `Falta elegir el hilo de los textos por pieza de ${donde}.`
                : `Falta elegir el hilo del texto «${linea}» de ${donde}.`,
            );
          }
        }
    for (const [clave, a] of porPieza) {
      if (a.sobran > 0)
        di(
          clave,
          a.posicion,
          "piezas",
          `Sobran ${a.sobran} textos por pieza en ${a.posicion} (${p.descripcion}): la lista trae más renglones que piezas en talla ${lista([...new Set(a.deMas)])}. Toca «Ajustar» en ese texto o quita los que sobran.`,
        );
      if (a.faltan === 0) continue;
      const nombradas = a.piezas.slice(0, PIEZAS_QUE_SE_NOMBRAN);
      const resto = a.piezas.length - nombradas.length;
      const cuales = [...nombradas, ...(resto > 0 ? [`${resto} más`] : [])];
      const descuadre =
        a.descuadre.length > 0
          ? ` La lista trae menos renglones que piezas en talla ${lista([...new Set(a.descuadre)])}: toca «Ajustar».`
          : "";
      di(
        clave,
        a.posicion,
        "piezas",
        `Faltan ${a.faltan} de ${a.total} textos por pieza en ${a.posicion} (${p.descripcion})${
          cuales.length > 0 ? `: ${lista(cuales)}` : ""
        }.${descuadre}`,
      );
    }
  }
  return out;
}

/** Los motivos, como los dice el cierre («Falta en …»). */
export const motivosDeTextoIncompleto = (partidas: readonly Partida[]): string[] =>
  textosIncompletos(partidas).map((t) => t.que);

/** El lugar exacto de un motivo: la prenda y la posición de ESE texto. */
export function lugarDeTextoIncompleto(
  que: string,
  partidas: readonly Partida[],
): TextoIncompleto | null {
  return textosIncompletos(partidas).find((t) => t.que === que) ?? null;
}
