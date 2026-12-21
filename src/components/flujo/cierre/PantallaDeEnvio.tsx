import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Home, Pencil, RotateCw } from "lucide-react";
import { MarcaEnPiezas } from "@/components/sesion/MarcaEnPiezas";
import type { PantallaQueSePinta } from "@/lib/pantalla-de-envio";
import "./pantalla-de-envio.css";

/* LA PANTALLA DE ENVÍO · del toque de «Levantar el pedido» al folio (sucursal,
 * 21-dic-2026). Una sola pantalla: el telón del acceso con los colores al revés
 * (fondo navy, el reno en claro) mientras el pedido viaja; al llegar el folio
 * REAL del punto de venta, la misma pantalla felicita y lo enseña en grande.
 *
 * No manda nada ni decide nada: pinta lo que dice `queSePinta`
 * (`lib/pantalla-de-envio.ts`). Mientras hay un envío en vuelo no ofrece ningún
 * botón que dispare otro. */

/** Cuándo se quitó la última pantalla: si otra entra enseguida (de «Levantar»
 *  al comprobante), sigue donde iba en vez de volver a entrar. */
let ultimaSalida = 0;
const CONTINUA_MS = 800;

export function PantallaDeEnvio({
  pantalla,
  onReintentar,
  onCorregir,
  onSiguienteCliente,
  onVerElPedido,
}: {
  pantalla: PantallaQueSePinta;
  onReintentar?: (() => void) | undefined;
  onCorregir?: (() => void) | undefined;
  onSiguienteCliente?: (() => void) | undefined;
  /** Cierra la pantalla y deja el comprobante de siempre. */
  onVerElPedido?: (() => void) | undefined;
}) {
  const [continua] = useState(() => Date.now() - ultimaSalida < CONTINUA_MS);
  useEffect(
    () => () => {
      ultimaSalida = Date.now();
    },
    [],
  );
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="telon telon--envio"
      data-testid="pantalla-de-envio"
      data-estado={pantalla.estado}
      data-largo={pantalla.estado === "enviando" && pantalla.largo ? "si" : undefined}
      data-continua={continua ? "si" : undefined}
    >
      <span className="telon__luz" aria-hidden="true" />
      <div className="telon__centro">
        <div aria-hidden="true" className="envio__marca">
          <MarcaEnPiezas />
        </div>
        <span className="telon__hilo" aria-hidden="true" />
        {pantalla.estado === "enviando" && (
          <p
            key={pantalla.mensaje}
            role="status"
            data-testid="pantalla-envio-mensaje"
            className="envio__mensaje"
          >
            {pantalla.mensaje}
          </p>
        )}
        {pantalla.estado === "listo" && (
          <div role="status" data-testid="pantalla-envio-listo" className="envio__bloque">
            <p className="envio__titulo">{pantalla.titulo}</p>
            <p className="envio__mensaje">{pantalla.mensaje}</p>
            <p data-testid="pantalla-envio-folio" className="envio__folio font-mono">
              {pantalla.folio}
            </p>
          </div>
        )}
        {pantalla.estado === "fallo" && (
          <div role="alert" data-testid="pantalla-envio-fallo" className="envio__bloque">
            <p className="envio__titulo envio__titulo--chico">{pantalla.titulo}</p>
            <p className="envio__mensaje">{pantalla.mensaje}</p>
          </div>
        )}
        <div className="envio__acciones">
          {pantalla.estado === "fallo" && pantalla.reintentar && (
            <button
              type="button"
              data-testid="reintentar-envio"
              onClick={onReintentar}
              className="envio__boton touch"
            >
              <RotateCw className="size-5" aria-hidden="true" />
              Reintentar
            </button>
          )}
          {pantalla.estado === "fallo" && pantalla.corregir && (
            <button
              type="button"
              data-testid="corregir-pedido"
              onClick={onCorregir}
              className="envio__boton touch"
            >
              <Pencil className="size-5" aria-hidden="true" />
              Corregir pedido
            </button>
          )}
          {pantalla.estado === "listo" && (
            <button
              type="button"
              data-testid="siguiente-cliente"
              onClick={onSiguienteCliente}
              className="envio__boton touch"
            >
              <Home className="size-5" aria-hidden="true" />
              Siguiente cliente
            </button>
          )}
          {onVerElPedido && (pantalla.estado !== "enviando" || pantalla.puedeVerElPedido) && (
            <button
              type="button"
              data-testid="pantalla-envio-ver-el-pedido"
              onClick={onVerElPedido}
              className="envio__boton envio__boton--suave touch"
            >
              Ver el pedido
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
