import { useMemo, useState } from "react";
import { LOGOS, POSICIONES, PRODUCTOS, TAMANOS, formatoMXN } from "@/lib/catalogo";
import { usePedido } from "@/lib/pedido-store";
import { FirmaCliente } from "./FirmaCliente";

export function Paso3Bordado({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { pedido, setBordado, logosRecientes, registrarLogo, desglose } = usePedido();
  const [busqueda, setBusqueda] = useState("");
  const b = pedido.bordado;

  const prenda = useMemo(
    () => PRODUCTOS.find((p) => p.sku === pedido.renglones[0]?.sku) ?? PRODUCTOS[0]!,
    [pedido.renglones],
  );

  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) {
      const recientes = logosRecientes
        .map((c) => LOGOS.find((l) => l.clave === c))
        .filter(Boolean);
      return (recientes.length ? recientes : LOGOS.slice(0, 6)) as typeof LOGOS;
    }
    return LOGOS.filter((l) => `${l.nombre} ${l.clave}`.toLowerCase().includes(q));
  }, [busqueda, logosRecientes]);

  const togglePosicion = (id: string) => {
    const activo = b.posiciones.includes(id);
    setBordado({
      posiciones: activo ? b.posiciones.filter((p) => p !== id) : [...b.posiciones, id],
      generado: false,
      firma: null,
      confirmado: false,
    });
  };

  return (
    <div className="space-y-6">
      <header className="animate-rise border-b border-border pb-7">
        <p className="text-sm font-semibold tracking-[0.18em] text-primary uppercase">
          Paso 3 de 4
        </p>
        <h1 className="mt-3 text-3xl font-medium sm:text-4xl">Personalice su bordado</h1>
        <p className="mt-2 text-muted-foreground">
          Opcional. Si no lleva bordado, continúe directo al último paso.
        </p>
        <button
          type="button"
          onClick={() =>
            setBordado({
              activo: !b.activo,
              generado: false,
              firma: null,
              confirmado: false,
            })
          }
          aria-pressed={b.activo}
          className={[
            "touch mt-5 flex w-full items-center justify-between gap-4 rounded-lg border px-6 text-left",
            b.activo ? "border-primary bg-primary/5" : "border-border bg-card",
          ].join(" ")}
        >
          <span className="min-w-0 text-lg font-bold">Quiero bordado en mis prendas</span>
          <span
            className={[
              "relative h-9 w-16 shrink-0 rounded-full transition-colors",
              b.activo ? "bg-primary" : "bg-muted",
            ].join(" ")}
          >
            <span
              className="absolute top-1 h-7 w-7 rounded-full bg-background transition-all duration-200"
              style={{ left: b.activo ? "2.05rem" : "0.25rem" }}
            />
          </span>
        </button>
      </header>

      {b.activo && (
        <>
           <section className="animate-rise border-b border-border py-6">
            <h2 className="font-display text-xl">1 · Elija su logo</h2>
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Nombre de la empresa o clave (LG-1042)"
              className="touch mt-3 w-full rounded-2xl border border-input bg-secondary/50 px-6 text-lg font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-primary/25"
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {resultados.map((l, i) => (
                <button
                  key={l.clave}
                  type="button"
                  style={{ ["--i" as string]: i }}
                  onClick={() => {
                    setBordado({
                      logo: l,
                      generado: false,
                      firma: null,
                      confirmado: false,
                    });
                    registrarLogo(l.clave);
                  }}
                  className={[
                    "stagger touch rounded-2xl border px-5 py-4 text-left",
                    b.logo?.clave === l.clave
                      ? "border-primary bg-primary/15"
                      : "border-border bg-secondary/40",
                  ].join(" ")}
                >
                  <p className="truncate text-base font-bold">{l.nombre}</p>
                  <p className="text-xs text-muted-foreground">{l.clave}</p>
                  {l.medidaPendiente && (
                    <p className="mt-1 text-[11px] font-semibold text-warning">
                      Medida de bordado pendiente por confirmar
                    </p>
                  )}
                </button>
              ))}
            </div>
          </section>

          {b.logo && (
             <section className="animate-rise grid gap-8 border-b border-border py-6 lg:grid-cols-[1fr_1fr]">
              <div>
                <h2 className="font-display text-xl">2 · Véalo puesto</h2>
                 <div className="relative mt-4 aspect-square overflow-hidden rounded-xl bg-brand-50">
                  <img
                    src={prenda.foto}
                    alt={`Vista previa del bordado en ${prenda.nombre}`}
                    loading="lazy"
                    width={800}
                    height={800}
                    className="h-full w-full object-cover"
                  />
                  {POSICIONES.filter((p) => b.posiciones.includes(p.id)).map((p) => (
                    <span
                      key={p.id}
                      className="animate-pop absolute -translate-x-1/2 -translate-y-1/2 rounded-lg bg-navy px-3 py-1.5 text-[10px] font-bold text-brand-50 shadow-lg ring-2 ring-azure/70"
                      style={{
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        fontSize:
                          b.tamano === "grande" ? 13 : b.tamano === "mediano" ? 11 : 9,
                      }}
                    >
                      {b.logo!.nombre.split(" ")[0]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-sm font-bold">Ubicación (puede elegir varias)</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {POSICIONES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePosicion(p.id)}
                        className={[
                          "touch rounded-2xl border px-4 text-sm font-semibold",
                          b.posiciones.includes(p.id)
                            ? "border-primary bg-primary/15"
                            : "border-border",
                        ].join(" ")}
                      >
                        {p.nombre}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-bold">Tamaño</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {TAMANOS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setBordado({
                            tamano: t.id,
                            generado: false,
                            firma: null,
                            confirmado: false,
                          })
                        }
                        className={[
                          "touch rounded-2xl border px-3 text-sm font-semibold",
                          b.tamano === t.id ? "border-primary bg-primary/15" : "border-border",
                        ].join(" ")}
                      >
                        {t.nombre}
                        <span className="block text-[11px] text-muted-foreground">{t.cm}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm">
                  <p className="flex justify-between">
                    <span>Bordado</span>
                    <span className="font-bold">{formatoMXN(desglose.bordadoTotal)}</span>
                  </p>
                  <p className="mt-1 flex justify-between">
                    <span>Digitalización del logo</span>
                    <span className="font-bold">{formatoMXN(desglose.digitalizacion)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setBordado({ express: !b.express })}
                    className={[
                      "touch mt-3 w-full rounded-xl border px-4 text-sm font-semibold",
                      b.express ? "border-accent bg-accent/20" : "border-border",
                    ].join(" ")}
                  >
                    Entrega express (+{formatoMXN(250)})
                  </button>
                </div>

                <button
                  type="button"
                  disabled={b.posiciones.length === 0}
                  onClick={() => setBordado({ generado: true })}
                  className="touch btn-hero w-full rounded-2xl text-lg disabled:opacity-40 disabled:shadow-none"
                >
                  Generar mi bordado
                </button>
              </div>
            </section>
          )}

          {b.generado && (
             <section className="animate-rise border-b border-border py-6">
              <h2 className="font-display text-xl">3 · Revise y firme</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Bordado <strong>{b.logo?.nombre}</strong>, tamaño{" "}
                <strong>{TAMANOS.find((t) => t.id === b.tamano)?.nombre}</strong>, en{" "}
                <strong>
                  {POSICIONES.filter((p) => b.posiciones.includes(p.id))
                    .map((p) => p.nombre)
                    .join(" y ")}
                </strong>
                .
              </p>
              {b.logo?.medidaPendiente && (
                <p className="mt-2 rounded-xl bg-warning/20 px-4 py-2 text-sm font-semibold text-warning">
                  Aviso: la medida final de este bordado se confirma en taller.
                </p>
              )}
              <div className="mt-4">
                <FirmaCliente
                  onFirma={(firma) => setBordado({ firma, confirmado: false })}
                />
              </div>
              <button
                type="button"
                disabled={!b.firma}
                onClick={() => {
                  setBordado({ confirmado: true });
                  onContinuar();
                }}
                 className="touch btn-hero mt-5 w-full rounded-full text-lg disabled:opacity-40 disabled:shadow-none"
              >
                Confirmar mi bordado
              </button>
            </section>
          )}
        </>
      )}

      <div className="sticky bottom-4 z-20 flex gap-3">
        <button
          type="button"
          onClick={onAtras}
           className="touch rounded-full border border-border bg-card px-6 font-semibold"
        >
          ← Atrás
        </button>
        {!b.activo && (
          <button
            type="button"
            onClick={onContinuar}
             className="touch btn-hero flex-1 rounded-full px-8 text-lg"
          >
            Sin bordado, continuar →
          </button>
        )}
      </div>
    </div>
  );
}
