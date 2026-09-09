import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Home, ShoppingCart } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { Paso1Cliente } from "@/components/flujo/Paso1Cliente";
import { Paso2Prendas } from "@/components/flujo/Paso2Prendas";
import { Paso3Bordado } from "@/components/flujo/Paso3Bordado";
import { Paso4Cerrar } from "@/components/flujo/Paso4Cerrar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UNITAM · Levantamiento de Pedidos" },
      {
        name: "description",
        content:
          "Plataforma de mostrador de Uniformes de Tampico: levanta un pedido completo, con bordado y firma, en menos de tres minutos.",
      },
      { property: "og:title", content: "UNITAM · Levantamiento de Pedidos" },
      {
        property: "og:description",
        content: "Cuatro pasos, datos reales del ERP, pensado para tablet de mostrador.",
      },
    ],
  }),
  component: () => (
    <PedidoProvider>
      <Flujo />
    </PedidoProvider>
  ),
});

const PASOS = ["Cliente", "Prendas", "Bordado", "Cerrar"] as const;

function Flujo() {
  const [paso, setPaso] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const { encabezado, totales, partidas, folio, reiniciar } = usePedido();

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;

  /** Vuelve al inicio con un pedido nuevo. Si ya hay algo capturado se
   * pregunta antes: en mostrador, perder un pedido a medias por un toque de
   * mas cuesta volver a levantarlo entero. */
  function volverAlInicio() {
    reiniciar();
    setPaso(0);
    setConfirmando(false);
    window.scrollTo({ top: 0 });
  }
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const puedeIr = (i: number) => {
    if (folio) return false;
    if (i === 0) return true;
    if (i === 1) return encabezado.cliente.trim().length > 1;
    return partidas.length > 0;
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* ── Barra superior: marca, pasos y total siempre visible ─────────── */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
              title="Empezar un pedido nuevo"
              className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Home className="size-4" />
              <span className="sr-only">Volver al inicio</span>
            </button>
            <div>
              <p className="font-display text-lg leading-none font-semibold text-foreground">
                UNITAM
              </p>
              <p className="mt-0.5 text-[9px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
                {suc?.clave ?? "Sucursal"}
              </p>
            </div>
          </div>

          <nav aria-label="Pasos del pedido" className="order-3 w-full sm:order-none sm:w-auto">
            <ol className="flex items-center gap-1">
              {PASOS.map((etiqueta, i) => {
                const hecho = i < paso || Boolean(folio);
                const actual = i === paso && !folio;
                const habilitado = puedeIr(i);
                return (
                  <li key={etiqueta} className="flex items-center">
                    <button
                      type="button"
                      onClick={() => habilitado && setPaso(i)}
                      disabled={!habilitado}
                      aria-current={actual ? "step" : undefined}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold transition-colors ${
                        actual
                          ? "bg-primary text-primary-foreground"
                          : hecho
                            ? "text-success"
                            : habilitado
                              ? "text-muted-foreground"
                              : "text-muted-foreground/45"
                      }`}
                    >
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] ${
                          actual
                            ? "bg-white/20"
                            : hecho
                              ? "bg-success/20"
                              : "border border-current"
                        }`}
                      >
                        {hecho ? <Check className="size-3" strokeWidth={3.5} /> : i + 1}
                      </span>
                      <span className="hidden sm:inline">{etiqueta}</span>
                    </button>
                    {i < PASOS.length - 1 && (
                      <span
                        aria-hidden
                        className={`mx-0.5 h-px w-3 sm:w-5 ${hecho ? "bg-success/45" : "bg-border"}`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span className="relative grid size-9 place-items-center rounded-xl border border-border bg-card text-primary">
              <ShoppingCart className="size-4" />
              {totales.prendas > 0 && (
                <span className="absolute -top-1.5 -right-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground tabular-nums">
                  {totales.prendas}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold tracking-[0.16em] text-foreground uppercase">
              Carrito
            </span>
          </div>
        </div>
      </header>

      <main key={folio ? "folio" : paso} className="animate-fade flex-1 px-4 py-7 sm:px-6 sm:py-10">
        {folio || paso === 3 ? (
          <Paso4Cerrar onAtras={() => setPaso(2)} />
        ) : paso === 0 ? (
          <Paso1Cliente onContinuar={() => setPaso(1)} />
        ) : paso === 1 ? (
          <Paso2Prendas onContinuar={() => setPaso(2)} onAtras={() => setPaso(0)} />
        ) : (
          <Paso3Bordado onContinuar={() => setPaso(3)} onAtras={() => setPaso(1)} />
        )}
      </main>

      {confirmando && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4 backdrop-blur-sm">
          <div className="animate-fade w-full max-w-sm rounded-2xl bg-card p-5 shadow-2xl">
            <h2 className="font-display text-base font-semibold text-foreground">
              ¿Empezar un pedido nuevo?
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Se pierde lo capturado
              {partidas.length > 0 && `: ${totales.prendas} piezas en ${partidas.length} partida${partidas.length > 1 ? "s" : ""}`}
              .
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                className="touch flex-1 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                Seguir aquí
              </button>
              <button
                type="button"
                onClick={volverAlInicio}
                className="touch flex-1 rounded-xl bg-destructive px-4 text-sm font-bold text-destructive-foreground"
              >
                Empezar de nuevo
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            IVA {(totales.tasaIva * 100).toFixed(0)} % · lista {encabezado.lista}
          </span>
          <span>Serie {suc?.serie}</span>
          <span className="ml-auto">Captura: USUARIO DE PRUEBAS</span>
        </div>
      </footer>
    </div>
  );
}
