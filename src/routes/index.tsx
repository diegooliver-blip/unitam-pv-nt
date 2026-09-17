import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { reducido } from "@/lib/motion";
import { Header } from "@/components/Header";
import { Armar } from "@/components/momentos/Armar";
import { Cerrar } from "@/components/momentos/Cerrar";
import type { Momento } from "@/lib/momentos";
import { Paso0Bienvenida } from "@/components/flujo/Paso0Bienvenida";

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
        content: "Dos momentos, datos reales del ERP, pensado para tablet de mostrador.",
      },
    ],
  }),
  component: () => (
    <PedidoProvider>
      <Flujo />
    </PedidoProvider>
  ),
});

function Flujo() {
  /* Dos momentos, no cuatro pasos. "armar" es quien es el cliente, que lleva y
   * como va bordado, todo en un solo lienzo; "cerrar" es el resumen, la
   * entrega, los cargos, la firma y la confirmacion.
   *
   * null es la bienvenida: elegir con quien se atiende no es un momento del
   * pedido, es lo que se pregunta antes de empezar. */
  const [momento, setMomento] = useState<Momento | null>(null);
  const [modo, setModo] = useState<"registrado" | "nuevo" | null>(null);
  /** Direccion del ultimo cambio. Viste la transicion; no decide nada. */
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmando, setConfirmando] = useState(false);
  const { encabezado, totales, partidas, folio, reiniciar } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;

  /** Todo cambio de momento pasa por aqui: direccion y scroll dichos una vez. */
  function irA(m: Momento | null) {
    setDir(m === "cerrar" || (m === "armar" && momento === null) ? 1 : -1);
    setMomento(m);
    window.scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" });
  }

  function volverAlInicio() {
    reiniciar();
    setDir(-1);
    setMomento(null);
    setModo(null);
    setConfirmando(false);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header
        puedeVolver={momento !== null}
        onAtras={() => irA(momento === "cerrar" ? "armar" : null)}
        onInicio={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
      />

      <main
        key={folio ? "folio" : (momento ?? "bienvenida")}
        className={`flex-1 px-4 py-7 sm:px-6 sm:py-10 ${
          dir === 1 ? "slide-in-right" : "slide-in-left"
        }`}
      >
        {folio ? (
          <Cerrar onAtras={() => irA("armar")} />
        ) : momento === null ? (
          <Paso0Bienvenida
            onElegir={(m) => {
              setModo(m);
              irA("armar");
            }}
            /* Al retomar un borrador se entra por armar, que es donde se
             * confirma con quien se esta atendiendo. */
            onRetomar={() => irA("armar")}
          />
        ) : momento === "armar" ? (
          <Armar modo={modo ?? "nuevo"} onCerrar={() => irA("cerrar")} />
        ) : (
          <Cerrar onAtras={() => irA("armar")} />
        )}
      </main>

      {confirmando && (
        <div className="backdrop-in fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4 backdrop-blur-sm">
          <div className="sheet-up w-full max-w-sm rounded-2xl bg-card p-5 shadow-2xl">
            <h2 className="font-display text-base font-semibold text-foreground">
              ¿Empezar un pedido nuevo?
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Se pierde lo capturado
              {partidas.length > 0 &&
                `: ${totales.prendas} piezas en ${partidas.length} partida${partidas.length > 1 ? "s" : ""}`}
              .
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmando(false)}
                className="touch press flex-1 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                Seguir aquí
              </button>
              <button
                type="button"
                onClick={volverAlInicio}
                className="touch press flex-1 rounded-xl bg-destructive px-4 text-sm font-bold text-destructive-foreground"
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
