import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Tablet, Store } from "lucide-react";
import { PedidoProvider, usePedido } from "@/lib/pedido-store";
import { PedidoErpProvider } from "@/lib/pedido-erp";
import { NuevoPedido, MENU_VENTAS } from "@/components/erp/NuevoPedido";
import { Pasos } from "@/components/Pasos";
import { Paso1Cliente } from "@/components/Paso1Cliente";
import { Paso2Productos } from "@/components/Paso2Productos";
import { Paso3Bordado } from "@/components/Paso3Bordado";
import { Paso4Confirmar } from "@/components/Paso4Confirmar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UNITAM PV-NT · Levantamiento de Pedidos" },
      {
        name: "description",
        content:
          "Plataforma de levantamiento de pedidos en sucursal de Uniformes de Tampico: nuevo pedido, productos por talla, bordados y cotizaciones.",
      },
      { property: "og:title", content: "UNITAM PV-NT · Levantamiento de Pedidos" },
      {
        property: "og:description",
        content: "Sustituye al ERP de escritorio con la misma información, en tablet de mostrador.",
      },
    ],
  }),
  component: App,
});

type Vista = "pedido" | "kiosko";

function App() {
  const [vista, setVista] = useState<Vista>("pedido");
  const [activo, setActivo] = useState("Pedidos");

  return (
    <div className="min-h-screen bg-background lg:flex">
      {/* ── Sidebar: el menú real de Ventas del ERP ───────────────────────── */}
      <aside className="shrink-0 border-b border-border bg-card lg:h-screen lg:w-64 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="border-b border-border px-5 py-4">
          <p className="font-display text-xl font-semibold text-foreground">UNITAM</p>
          <p className="mt-0.5 text-[10px] font-bold tracking-[0.18em] text-muted-foreground uppercase">
            Uniformando a México
          </p>
        </div>

        <div className="flex gap-1 border-b border-border px-3 py-3">
          {(
            [
              ["pedido", "Mostrador", Store],
              ["kiosko", "Kiosko", Tablet],
            ] as const
          ).map(([v, etiqueta, Icono]) => (
            <button
              key={v}
              type="button"
              onClick={() => setVista(v)}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold ${
                vista === v
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <Icono className="size-3.5" />
              {etiqueta}
            </button>
          ))}
        </div>

        {vista === "pedido" && (
          <nav className="px-2 py-3">
            <p className="px-3 pb-2 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Ventas
            </p>
            {MENU_VENTAS.map((bloque, i) => (
              <ul
                key={i}
                className={i > 0 ? "mt-2 border-t border-border pt-2" : undefined}
              >
                {bloque.map((item) => (
                  <li key={item}>
                    <button
                      type="button"
                      onClick={() => setActivo(item)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium ${
                        activo === item
                          ? "bg-brand-50 font-bold text-primary"
                          : "text-foreground hover:bg-secondary"
                      }`}
                    >
                      <span className="truncate">{item}</span>
                      {activo === item && <ChevronRight className="size-3.5 shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
            <div className="mt-2 border-t border-border pt-2">
              {["CRM", "Distribución", "Compras"].map((s) => (
                <p
                  key={s}
                  className="flex items-center justify-between px-3 py-2 text-[13px] font-medium text-muted-foreground"
                >
                  {s}
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-bold">
                    pendiente
                  </span>
                </p>
              ))}
            </div>
          </nav>
        )}
      </aside>

      <main className="min-w-0 flex-1 lg:h-screen lg:overflow-y-auto">
        {vista === "pedido" ? (
          <PedidoErpProvider>
            <div className="border-b border-border bg-card px-4 py-3 sm:px-6">
              <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Ventas · {activo}
              </p>
              <h1 className="font-display text-xl font-semibold text-foreground">Nuevo Pedido</h1>
            </div>
            <NuevoPedido />
          </PedidoErpProvider>
        ) : (
          <PedidoProvider>
            <Kiosko />
          </PedidoProvider>
        )}
      </main>
    </div>
  );
}

function Kiosko() {
  const [paso, setPaso] = useState(0);
  const { pedido } = usePedido();

  return (
    <div className="grid min-h-screen lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="border-b border-border px-6 py-6 lg:border-r lg:border-b-0">
        <Pasos actual={paso} onIr={setPaso} />
        <div className="mt-6 hidden border-t border-border pt-6 lg:block">
          <p className="text-xs font-bold text-muted-foreground uppercase">Sucursal</p>
          <p className="mt-2 text-sm font-semibold text-foreground">{pedido.sucursal}</p>
        </div>
      </aside>
      <div key={paso} className="animate-fade min-w-0 px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
        {paso === 0 && <Paso1Cliente onContinuar={() => setPaso(1)} />}
        {paso === 1 && (
          <Paso2Productos onContinuar={() => setPaso(2)} onAtras={() => setPaso(0)} />
        )}
        {paso === 2 && <Paso3Bordado onContinuar={() => setPaso(3)} onAtras={() => setPaso(1)} />}
        {paso === 3 && (
          <Paso4Confirmar
            onAtras={() => setPaso(2)}
            onEditarPrendas={() => setPaso(1)}
            onNuevoPedido={() => setPaso(0)}
          />
        )}
      </div>
    </div>
  );
}
