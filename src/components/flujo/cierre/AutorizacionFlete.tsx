import { useState } from "react";
import { Truck } from "lucide-react";
import { bridge } from "@/lib/erp/bridge-cliente";
import type { EstadoAutorizacion } from "./motivo-paqueteria";

/* LA PARTIDA DE FLETE O LA AUTORIZACIÓN DE SUCURSAL · ValidarPaqueteria.cs.
 *
 * La regla es `validarPaqueteria()` (sucursales-del-erp.ts), no esta pantalla.
 * Aquí sólo se arma su entrada con lo que el pedido de la tablet sabe:
 *  - paquetería: el nombre de `entrega.paqueteria` contra el catálogo del ERP
 *    (`TIENDA` es «Entrega Local», id 3, la de omisión de EditorPedido.cs:681);
 *  - partida de paquetería: una partida cuya descripción diga flete/paquetería;
 *  - flete gratis y flete sin cobro: la tablet NO los modela todavía. Van en
 *    false A SABIENDAS, y por eso el aviso es un aviso junto al botón, no un
 *    bloqueo: bloquear con un dato que no tenemos sería inventar la regla.
 *
 * LA CONTRASEÑA: se teclea, viaja una vez al bridge (`bridge.autorizarFlete`)
 * y el campo se vacía en el mismo toque. No se guarda en el pedido, ni en el
 * borrador, ni en el estado de React después del envío; de vuelta sólo hay
 * sí/no. Sin bridge, se dice que la autorización no está disponible. */

export function AutorizacionFlete({
  motivo,
  sucursal,
  estado,
  onEstado,
}: {
  motivo: string | null;
  sucursal: string;
  estado: EstadoAutorizacion;
  onEstado: (e: EstadoAutorizacion) => void;
}) {
  const [tecleada, setTecleada] = useState("");
  const [preguntando, setPreguntando] = useState(false);

  if (estado === "autorizado") {
    return (
      <p
        role="status"
        data-testid="flete-autorizado"
        className="mt-3 text-center text-xs font-semibold text-success"
      >
        Flete autorizado por la sucursal.
      </p>
    );
  }
  if (!motivo) return null;
  const pideAutorizacion = /autorizaci/i.test(motivo);

  const autorizar = async () => {
    const valor = tecleada;
    setTecleada(""); // la contraseña no se queda en pantalla ni en memoria de React
    if (!valor) return;
    setPreguntando(true);
    try {
      const r = await bridge.autorizarFlete(sucursal, valor);
      onEstado(r === null ? "no-disponible" : r ? "autorizado" : "rechazado");
    } finally {
      setPreguntando(false);
    }
  };

  return (
    <div
      data-testid="aviso-flete"
      className="mt-3 rounded-xl border border-dashed border-[var(--tela-aviso)] px-3 py-2 text-xs"
    >
      <p role="status" className="flex items-center gap-1.5 font-semibold text-foreground">
        <Truck className="size-3.5 shrink-0" aria-hidden="true" />
        {motivo}.
      </p>
      {pideAutorizacion &&
        (!bridge.activo ? (
          <p className="mt-1 text-muted-foreground" data-testid="flete-sin-bridge">
            La autorización de sucursal no está disponible: no hay conexión con el ERP.
          </p>
        ) : (
          <form
            className="mt-2 flex flex-wrap items-center gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              void autorizar();
            }}
          >
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 font-semibold text-muted-foreground">
                Autorización de sucursal
              </span>
              <input
                type="password"
                autoComplete="off"
                data-testid="flete-contrasena"
                value={tecleada}
                maxLength={64}
                onChange={(ev) => setTecleada(ev.target.value)}
                className="touch min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              />
            </label>
            <button
              type="submit"
              disabled={!tecleada || preguntando}
              className="tela-boton-hilo"
              data-variante="suave"
            >
              {preguntando ? "Preguntando…" : "Autorizar"}
            </button>
            {estado === "rechazado" && (
              <p role="alert" className="w-full font-semibold text-destructive">
                La sucursal no autorizó: contraseña incorrecta.
              </p>
            )}
            {estado === "no-disponible" && (
              <p role="status" className="w-full text-muted-foreground">
                No se pudo preguntar al ERP: la autorización no está disponible ahora.
              </p>
            )}
          </form>
        ))}
    </div>
  );
}
