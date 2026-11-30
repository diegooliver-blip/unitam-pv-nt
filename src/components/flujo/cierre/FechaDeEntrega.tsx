import type { EntregaDelPedido } from "@/lib/erp/pedido-pv/armar";
import { fechaEnPalabras } from "@/lib/entrega/temporada";

/* LA FECHA PARA EL CLIENTE, CON SU DESGLOSE (v44 · 8A, P8-R4).
 *
 * La colaboradora ve por qué es esa fecha: la del plazo del ERP y, debajo,
 * cada ajuste con su regla. Es la MISMA fecha que viaja al punto de venta
 * (`fechaent`), no un cálculo aparte (C35). */
export function FechaDeEntrega({ entrega }: { entrega: EntregaDelPedido }) {
  const conAjuste = entrega.ajustes.length > 0;
  return (
    <div
      data-testid="fecha-de-entrega"
      data-con-temporada={conAjuste ? "si" : "no"}
      className="mt-3 rounded-lg border border-border bg-card px-3 py-2 text-xs"
    >
      <p className="font-semibold text-muted-foreground">Fecha para el cliente</p>
      <p data-testid="fecha-de-entrega-final" className="text-base font-bold text-foreground">
        {fechaEnPalabras(entrega.fechaFinal)}
      </p>
      <ul className="mt-1 space-y-0.5 text-muted-foreground">
        <li data-testid="fecha-de-entrega-base">
          {entrega.procedimiento && entrega.origen !== "rayito-a-mano"
            ? `${entrega.procedimiento} ${entrega.origen === "erp-en-vivo" ? `Revisado en el ERP${entrega.revisadoA ? ` a las ${entrega.revisadoA}` : ""}. ` : ""}Fecha base: ${fechaEnPalabras(entrega.fechaBase)}`
            : entrega.origen === "erp-en-vivo" && entrega.modalidad === "super-fast"
              ? `Fecha del ERP en vivo (rayito Super Fast${entrega.revisadoA ? `, revisado a las ${entrega.revisadoA}` : ""}): ${fechaEnPalabras(entrega.fechaBase)}`
              : entrega.origen === "rayito-a-mano"
                ? `Fecha del rayito del NT, capturada a mano: ${fechaEnPalabras(entrega.fechaBase)}`
                : (entrega.origen === "plazo" || entrega.origen === "erp-en-vivo") && entrega.plazo
                  ? `Fecha del ERP${entrega.origen === "erp-en-vivo" ? " en vivo" : ""} (plazo ${entrega.plazo.clave} · ${entrega.plazo.descripcion}, ${entrega.plazo.dias} días hábiles): ${fechaEnPalabras(entrega.fechaBase)}`
                  : `Fecha capturada: ${fechaEnPalabras(entrega.fechaBase)}`}
        </li>
        {entrega.ajustes.map((a) => (
          <li
            key={a.id}
            data-testid="fecha-de-entrega-ajuste"
            className="font-semibold text-foreground"
          >
            {a.texto} ({a.porque})
          </li>
        ))}
      </ul>
      {entrega.fechaMinima && (
        <p data-testid="fecha-de-entrega-minima" className="mt-1 font-semibold text-foreground">
          Es la fecha más próxima: falta sumar el traspaso que confirme la tienda.
        </p>
      )}
      {conAjuste && (
        <p className="mt-1 font-semibold text-foreground">
          Dile al cliente esta fecha, no la que marca el NT sin temporada.
        </p>
      )}
    </div>
  );
}
