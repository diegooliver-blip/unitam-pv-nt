import { Lock, Store, Truck, CalendarClock } from "lucide-react";
import { PAQUETERIAS } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import {
  estadoEntrega,
  fechaEntregaInvalida,
  formatoFecha,
  HAY_CATALOGO_DE_PLAZOS,
  hoyISO,
  motivoEntrega,
} from "@/lib/entrega-plazo";
import { faltaDomicilio, motivoDomicilio } from "@/lib/domicilio";

export function SeccionEntrega() {
  const { entrega, setEntrega } = usePedido();
  /* R9 · La fecha se acuerda en voz alta y hoy no queda registrada en ningun
   * lado. Aqui queda, y con la conformidad del cliente al lado: una fecha
   * prometida que nadie acepto es el reclamo que despues no se puede resolver. */
  const acuerdo = estadoEntrega(entrega);
  /* Si no es entrega local, el domicilio va completo o el pedido no sale. Una
   * caja sin direccion completa se va, regresa, y el flete se paga dos veces. */
  const faltaDir = faltaDomicilio(entrega);
  const fechaMala = fechaEntregaInvalida(entrega.fechaEntrega);
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-sm font-bold text-foreground">Entrega</h3>

      {/* R9 · Fecha de entrega con la conformidad del cliente. */}
      <div
        className={`mb-3 rounded-xl border p-3.5 ${
          acuerdo === "acordada"
            ? "border-success/40 bg-success/5"
            : acuerdo === "sin-conformidad"
              ? "border-warning bg-warning/10"
              : "border-border bg-card"
        }`}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <CalendarClock className="size-3.5 text-muted-foreground" />
              Fecha de entrega
            </span>
            <input
              type="date"
              min={hoyISO()}
              value={entrega.fechaEntrega}
              onChange={(ev) =>
                // Cambiar la fecha tira la conformidad: el cliente acepto UNA
                // fecha, no cualquiera.
                setEntrega({ fechaEntrega: ev.target.value, fechaAceptada: false })
              }
              className="min-h-12 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>

          {entrega.fechaEntrega && (
            <label className="press flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-3.5">
              <input
                type="checkbox"
                checked={entrega.fechaAceptada}
                onChange={() => setEntrega({ fechaAceptada: !entrega.fechaAceptada })}
                className="size-4 accent-[var(--primary)]"
              />
              <span className="text-xs font-bold text-foreground">
                El cliente aceptó esta fecha
              </span>
            </label>
          )}
        </div>

        {fechaMala && (
          <p role="alert" className="mt-2 text-[11px] font-bold text-destructive">
            {fechaMala}
          </p>
        )}
        {entrega.fechaEntrega ? (
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            {acuerdo === "acordada" ? (
              <>
                Acordado:{" "}
                <span className="font-semibold text-foreground">
                  {formatoFecha(entrega.fechaEntrega)}
                </span>
                . Queda registrado en el pedido.
              </>
            ) : (
              <span className="font-semibold text-warning-foreground">
                {motivoEntrega(entrega)}
              </span>
            )}
          </p>
        ) : (
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            Consulta la carga de bordado y dile la fecha en voz alta.{" "}
            {!HAY_CATALOGO_DE_PLAZOS && (
              <span className="text-warning-foreground">
                Los plazos por sucursal del ERP todavía no están cargados, así que la fecha se
                captura a mano.
              </span>
            )}
          </p>
        )}
      </div>

      <div className="flex gap-2">
        {(
          [
            ["TIENDA", "Recoge en tienda", Store],
            ["DOMICILIO", "Envío a domicilio", Truck],
          ] as const
        ).map(([tipo, etiqueta, Icono]) => (
          <button
            key={tipo}
            type="button"
            onClick={() => setEntrega({ tipo })}
            className={`press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-3.5 text-sm font-bold ${
              entrega.tipo === tipo
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            <Icono className="size-4" />
            {etiqueta}
          </button>
        ))}
      </div>

      {/* CERRADO NO ASOMA NADA (auditoría B26). El hijo directo de
       * `.disclose` es el que se colapsa a 0fr; con el borde, el relleno y
       * el margen puestos en él, su altura mínima dejaba ver la casilla
       * «CALLE». Van un nivel adentro, como en Paso1Cliente, y cerrado es
       * `inert` para que el dedo o el tabulador no caigan en un campo oculto. */}
      <div className="disclose" data-abierto={entrega.tipo === "DOMICILIO"}>
        <div inert={entrega.tipo !== "DOMICILIO"}>
          <div className="mt-3 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
            {(
              [
                ["calle", "Calle", true],
                ["numExt", "Núm. Ext.", false],
                ["numInt", "Núm. Int.", false],
                ["colonia", "Colonia", false],
                ["codigoPostal", "C.P. (5 dígitos)", false],
                ["municipio", "Municipio", false],
                ["estado", "Estado", false],
                ["atencionA", "Atención a", false],
                ["telefono", "Teléfono", false],
              ] as const
            ).map(([k, etiqueta, ancho]) => (
              <label key={k} className={ancho ? "sm:col-span-2" : undefined}>
                <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  {etiqueta}
                </span>
                <input
                  value={entrega[k]}
                  onChange={(ev) => setEntrega({ [k]: ev.target.value })}
                  className={`w-full rounded-lg border bg-background px-2.5 py-2 text-sm outline-none focus:border-primary ${
                    faltaDir.some((f) => f.campo === k) ? "border-warning" : "border-input"
                  }`}
                />
              </label>
            ))}
            {faltaDir.length > 0 && (
              <p
                role="alert"
                className="sm:col-span-2 rounded-lg border border-warning bg-warning/10 px-2.5 py-2 text-[11px] font-semibold leading-snug text-warning-foreground"
              >
                {motivoDomicilio(faltaDir)}
              </p>
            )}
            <label className="sm:col-span-2">
              <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Paquetería
              </span>
              <select
                value={entrega.paqueteria}
                onChange={(ev) => setEntrega({ paqueteria: ev.target.value })}
                className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
              >
                {PAQUETERIAS.map((p) => (
                  <option key={p.valor} value={p.valor}>
                    {p.valor}
                  </option>
                ))}
              </select>
            </label>
            <div className="rounded-lg border border-dashed border-border bg-secondary/60 px-3 py-2 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                <Lock className="size-3" />
                Fletes a cobrar
              </p>
              <p className="font-display text-base font-semibold text-foreground">—</p>
              <p className="text-[11px] leading-snug text-warning-foreground">
                Pendiente: faltan el peso por prenda y la tarifa de flete por zona.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
