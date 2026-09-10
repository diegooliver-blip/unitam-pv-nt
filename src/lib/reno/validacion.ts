import { bordadosDeRenglon, piezasDe, type Opciones, type Partida } from "@/lib/calculo";
import { precioPrenda } from "@/lib/catalogo-oficial";
import { listaValida } from "@/lib/precios";

/* Reglas duras del pedido. Un solo lugar, las dos orillas.
 *
 * Por qué existe: RENO escribe en el estado del pedido desde el chat, y una
 * escritura por voz puede pedir cualquier cosa ("ponme 500 de cada talla").
 * Los topes no se declaran en el prompt del asistente —ahí serían una
 * sugerencia— se declaran aquí, y aquí los revalida el servidor al cotizar.
 * Si una escritura del cliente pasara por encima del tope, la cotización del
 * servidor la rechaza y el número que ve el cliente nunca sale de aquí.
 */

export const TOPES = {
  /** Piezas de una misma talla en un renglón. */
  piezasPorTalla: 99,
  /** Renglones de talla distintos dentro de una partida. */
  tallasPorPartida: 12,
  /** Bordados (posiciones con logo o texto) en un mismo renglón. */
  bordadosPorRenglon: 6,
  /** Partidas de un pedido de mostrador. */
  partidasPorPedido: 40,
} as const;

export type Falla = { donde: string; regla: string; detalle: string };

/** Revisa un pedido completo. Devuelve todas las fallas, no la primera: quien
 * corrige quiere ver todo lo que está mal de una vez. */
export function validarPedido(partidas: Partida[], _opciones: Opciones): Falla[] {
  const fallas: Falla[] = [];

  if (partidas.length > TOPES.partidasPorPedido) {
    fallas.push({
      donde: "pedido",
      regla: "partidasPorPedido",
      detalle: `${partidas.length} partidas; el tope es ${TOPES.partidasPorPedido}.`,
    });
  }

  for (const p of partidas) {
    const vivos = p.renglones.filter((r) => r.cantidad > 0);

    if (vivos.length > TOPES.tallasPorPartida) {
      fallas.push({
        donde: p.modelo,
        regla: "tallasPorPartida",
        detalle: `${vivos.length} tallas capturadas; el tope es ${TOPES.tallasPorPartida}.`,
      });
    }

    if (piezasDe(p) === 0) {
      fallas.push({
        donde: p.modelo,
        regla: "partidaVacia",
        detalle: "La partida no tiene ninguna pieza capturada.",
      });
    }

    for (const r of vivos) {
      if (r.cantidad > TOPES.piezasPorTalla) {
        fallas.push({
          donde: `${p.modelo} talla ${r.talla}`,
          regla: "piezasPorTalla",
          detalle: `${r.cantidad} piezas; el tope es ${TOPES.piezasPorTalla}.`,
        });
      }
      if (bordadosDeRenglon(r).length > TOPES.bordadosPorRenglon) {
        fallas.push({
          donde: `${p.modelo} talla ${r.talla}`,
          regla: "bordadosPorRenglon",
          detalle: `${bordadosDeRenglon(r).length} bordados; el tope es ${TOPES.bordadosPorRenglon}.`,
        });
      }

      /* El precio del renglón no se cree: se vuelve a buscar en la Lista de
       * Precios OFICIAL. Es la regla que impide que un precio editado en el
       * navegador llegue a la cotización. */
      const oficial = precioPrenda(p.modelo, r.talla, listaValida(p.lista));
      if (oficial == null) {
        fallas.push({
          donde: `${p.modelo} talla ${r.talla}`,
          regla: "sinPrecioEnLista",
          detalle: `No se vende en la lista ${p.lista}.`,
        });
      } else if (Math.abs(oficial - r.precio) > 0.005) {
        fallas.push({
          donde: `${p.modelo} talla ${r.talla}`,
          regla: "precioAlterado",
          detalle: `El renglón dice ${r.precio} y la lista oficial dice ${oficial}.`,
        });
      }
    }
  }

  return fallas;
}

/** Precios corregidos contra la lista oficial. Lo que el servidor cotiza
 * siempre es esto, no lo que traía el renglón. */
export function conPreciosOficiales(partidas: Partida[]): Partida[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      precio: precioPrenda(p.modelo, r.talla, listaValida(p.lista)) ?? 0,
    })),
  }));
}
