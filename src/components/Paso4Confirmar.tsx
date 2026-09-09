import { useState } from "react";
import { POSICIONES, TAMANOS, formatoMXN } from "@/lib/catalogo";
import { usePedido } from "@/lib/pedido-store";
import { supabase } from "@/integrations/supabase/client";

function nuevoFolio() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `UNI-${ymd}-${rnd}`;
}

export function Paso4Confirmar({
  onAtras,
  onEditarPrendas,
  onNuevoPedido,
}: {
  onAtras: () => void;
  onEditarPrendas: () => void;
  onNuevoPedido: () => void;
}) {
  const { pedido, setEntrega, desglose, totalPiezas, reiniciar } = usePedido();
  const [folio, setFolio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const e = pedido.entrega;

  const domicilioListo =
    e.tipo === "sucursal" ||
    (e.calle.trim() && e.colonia.trim() && e.ciudad.trim() && /^\d{5}$/.test(e.cp));

  const confirmar = async () => {
    setEnviando(true);
    setError(null);
    const nuevo = nuevoFolio();
    const { error: err } = await supabase.from("pedidos").insert({
      folio: nuevo,
      cliente_nombre: pedido.nombre,
      whatsapp: pedido.whatsapp,
      consentimiento: pedido.consentimiento,
      sucursal: pedido.sucursal,
      items: pedido.renglones,
      bordado: {
        activo: pedido.bordado.activo,
        logo: pedido.bordado.logo,
        posiciones: pedido.bordado.posiciones,
        tamano: pedido.bordado.tamano,
        confirmado: pedido.bordado.confirmado,
      },
      entrega: pedido.entrega,
      firma_base64: pedido.bordado.firma,
      total: desglose.total,
    });
    setEnviando(false);
    if (err) {
      setError("No pudimos guardar el pedido. Intente de nuevo.");
      return;
    }
    setFolio(nuevo);
    reiniciar();
  };

  if (folio) {
    return (
      <section className="animate-rise mx-auto max-w-2xl border-y border-border py-12 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-success/25 text-4xl">
          ✓
        </div>
        <h1 className="mt-6 text-4xl">¡Pedido levantado!</h1>
        <p className="mt-3 text-muted-foreground">
          Le avisamos por WhatsApp cuando esté listo en {pedido.sucursal}.
        </p>
        <p className="mt-8 text-sm font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          Su folio
        </p>
        <p className="font-display text-5xl text-primary">{folio}</p>
        <button
          type="button"
          onClick={onNuevoPedido}
          className="touch btn-hero mt-10 w-full rounded-full text-lg"
        >
          Atender a otro cliente
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <header className="animate-rise border-b border-border pb-7">
        <p className="text-sm font-semibold tracking-[0.18em] text-primary uppercase">
          Paso 4 de 4
        </p>
        <h1 className="mt-3 text-3xl font-medium sm:text-4xl">Revise y confirme</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
            <h2 className="min-w-0 truncate font-display text-xl">
              {totalPiezas} piezas · {pedido.nombre}
            </h2>
            <button
              type="button"
              onClick={onEditarPrendas}
              className="touch shrink-0 rounded-xl border border-border px-4 text-sm font-semibold"
            >
              Editar
            </button>
          </div>

          <ul className="mt-4 space-y-2 text-sm">
            {desglose.linea.map((l) => (
              <li key={l.etiqueta} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">
                  {l.piezas} × {l.etiqueta}
                </span>
                <span className="shrink-0 font-bold">{formatoMXN(l.importe)}</span>
              </li>
            ))}
          </ul>

          {pedido.bordado.activo && pedido.bordado.logo && (
            <p className="mt-4 rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
              Bordado <strong>{pedido.bordado.logo.nombre}</strong> ·{" "}
              {TAMANOS.find((t) => t.id === pedido.bordado.tamano)?.nombre} ·{" "}
              {POSICIONES.filter((p) => pedido.bordado.posiciones.includes(p.id))
                .map((p) => p.nombre)
                .join(", ")}
              {pedido.bordado.firma && " · firmado por el cliente"}
              {pedido.bordado.logo.medidaPendiente && (
                <span className="mt-1 block font-semibold text-warning">
                  Medida de bordado pendiente por confirmar en taller.
                </span>
              )}
            </p>
          )}

          <div className="mt-6">
            <p className="text-sm font-bold">Entrega</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["sucursal", "domicilio"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEntrega({ tipo: t })}
                  className={[
                    "touch rounded-2xl border px-4 text-base font-semibold",
                    e.tipo === t ? "border-primary bg-primary/15" : "border-border",
                  ].join(" ")}
                >
                  {t === "sucursal" ? "Recoger en sucursal" : "Envío a domicilio"}
                </button>
              ))}
            </div>
            {e.tipo === "domicilio" && (
              <div className="animate-rise mt-3 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["calle", "Calle y número"],
                    ["colonia", "Colonia"],
                    ["ciudad", "Ciudad"],
                    ["cp", "Código postal"],
                  ] as const
                ).map(([campo, etiqueta]) => (
                  <input
                    key={campo}
                    value={e[campo]}
                    onChange={(ev) => setEntrega({ [campo]: ev.target.value })}
                    placeholder={etiqueta}
                    inputMode={campo === "cp" ? "numeric" : "text"}
                    className="touch w-full rounded-2xl border border-input bg-secondary/50 px-5 text-base font-semibold outline-none focus:border-primary"
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <aside className="h-fit rounded-xl border border-border bg-secondary p-6">
          <h2 className="font-display text-xl">Total</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <Fila k="Prendas" v={desglose.prendas} />
            {desglose.bordadoTotal > 0 && <Fila k="Bordado" v={desglose.bordadoTotal} />}
            {desglose.digitalizacion > 0 && (
              <Fila k="Digitalización" v={desglose.digitalizacion} />
            )}
            {desglose.express > 0 && <Fila k="Express" v={desglose.express} />}
            {desglose.envio > 0 && <Fila k="Envío a domicilio" v={desglose.envio} />}
          </dl>
          <p className="mt-5 flex items-baseline justify-between border-t border-border pt-4">
            <span className="text-sm font-bold">A pagar</span>
            <span className="font-display text-4xl text-primary">
              {formatoMXN(desglose.total)}
            </span>
          </p>
          {error && <p className="mt-3 text-sm font-semibold text-destructive">{error}</p>}
          <button
            type="button"
            disabled={!domicilioListo || enviando || totalPiezas === 0}
            onClick={confirmar}
            className="touch btn-hero mt-5 w-full rounded-full text-lg disabled:opacity-40 disabled:shadow-none"
          >
            {enviando ? "Guardando…" : "Confirmar pedido"}
          </button>
          <button
            type="button"
            onClick={onAtras}
            className="touch mt-3 w-full rounded-full border border-border bg-card font-semibold"
          >
            ← Atrás
          </button>
        </aside>
      </div>
    </div>
  );
}

function Fila({ k, v }: { k: string; v: number }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-bold">{formatoMXN(v)}</dd>
    </div>
  );
}
