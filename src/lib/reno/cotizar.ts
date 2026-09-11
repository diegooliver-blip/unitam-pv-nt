import { createServerFn } from "@tanstack/react-start";
import {
  calcularTotales,
  cargosDe,
  costoBordadoDe,
  importeDe,
  piezasDe,
  type Opciones,
  type Partida,
  type Totales,
} from "@/lib/calculo";
import { conPreciosOficiales, validarPedido, type Falla } from "@/lib/reno/validacion";

/* cotizar · la única fuente de cualquier monto que RENO pronuncia.
 *
 * Corre en el SERVIDOR. No es un detalle de arquitectura: es la regla de que
 * los montos nunca vienen del cliente. RENO puede editar el contenido del
 * pedido —cantidades, tallas, logos, posiciones— y por eso mismo no puede
 * decir un número que él mismo haya calculado. Cada vez que dice "van $4 210
 * con IVA", ese número vino de aquí, del mismo motor (@/lib/calculo) y de la
 * misma Lista de Precios OFICIAL que usa el paso de cierre.
 *
 * No persiste nada, no consume folio, no toca al cliente ni al pedido en
 * curso: recibe configuraciones hipotéticas y devuelve números. Es lo que
 * permite "cotízame estas otras siete" sin ensuciar el pedido.
 *
 * Antes de cotizar revalida con las mismas reglas del alta (@/lib/reno/
 * validacion): topes de piezas, tallas y bordados, y el precio de cada
 * renglón contra la lista oficial. Un precio editado en el navegador se
 * corrige aquí y se reporta como falla; no se cotiza a la buena.
 */

export type Escenario = {
  /** Etiqueta para poder comparar varias en una tabla: "el pedido", "opción B". */
  etiqueta: string;
  partidas: Partida[];
  opciones: Opciones;
  sucursal: string;
};

export type PartidaCotizada = {
  modelo: string;
  descripcion: string;
  piezas: number;
  prendas: number;
  bordados: number;
  cargos: { concepto: string; monto: number }[];
  importe: number;
};

export type Cotizacion = {
  etiqueta: string;
  totales: Totales;
  partidas: PartidaCotizada[];
  /** Fallas encontradas. La cotización se devuelve igual, con los precios ya
   * corregidos, para que RENO pueda decir qué estaba mal sin quedarse mudo. */
  fallas: Falla[];
  /** true cuando algún precio del cliente no coincidía con la lista oficial. */
  preciosCorregidos: boolean;
};

function cotizarUno(e: Escenario): Cotizacion {
  const fallas = validarPedido(e.partidas, e.opciones);
  const partidas = conPreciosOficiales(e.partidas);
  const preciosCorregidos = fallas.some((f) => f.regla === "precioAlterado");

  return {
    etiqueta: e.etiqueta,
    totales: calcularTotales(partidas, e.opciones, e.sucursal),
    partidas: partidas.map((p) => ({
      modelo: p.modelo,
      descripcion: p.descripcion,
      piezas: piezasDe(p),
      prendas: p.renglones.reduce((a, r) => a + r.cantidad * r.precio, 0),
      bordados: e.opciones.incluirLogo ? costoBordadoDe(p) : 0,
      cargos: cargosDe(p),
      importe: importeDe(p, e.opciones),
    })),
    fallas,
    preciosCorregidos,
  };
}

/** Tope de escenarios por llamada. "Cotízame otras siete" cabe de sobra; un
 * bucle accidental del chat, no. */
const MAX_ESCENARIOS = 12;

export const cotizar = createServerFn({ method: "POST" })
  .inputValidator((d: { escenarios: Escenario[] }) => d)
  .handler(({ data }) => {
    const escenarios = (data.escenarios ?? []).slice(0, MAX_ESCENARIOS);
    if (escenarios.length === 0) {
      return { ok: false as const, error: "No llegó ningún escenario que cotizar." };
    }
    return { ok: true as const, cotizaciones: escenarios.map(cotizarUno) };
  });

/** Misma cuenta, sin ir al servidor. Se usa solo para pintar la pantalla
 * mientras la vendedora captura; cualquier monto que RENO diga o que se
 * imprima sale de `cotizar`. */
export const cotizarLocal = cotizarUno;
