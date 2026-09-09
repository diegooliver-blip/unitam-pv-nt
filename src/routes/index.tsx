import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PedidoProvider, usePedido } from "@/lib/pedido-store";
import { Pasos } from "@/components/Pasos";
import { Paso1Cliente } from "@/components/Paso1Cliente";
import { Paso2Productos } from "@/components/Paso2Productos";
import { Paso3Bordado } from "@/components/Paso3Bordado";
import { Paso4Confirmar } from "@/components/Paso4Confirmar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kiosko UNITAM · Levanta tu pedido en 4 pasos" },
      {
        name: "description",
        content:
          "Kiosko de sucursal UNITAM: elige uniformes, tallas y bordado, firma y confirma tu pedido en menos de 3 minutos.",
      },
      { property: "og:title", content: "Kiosko UNITAM · Pedido en 4 pasos" },
      {
        property: "og:description",
        content:
          "Pedido de uniformes con bordado en 4 pasos, diseñado para tablet y fácil para todos.",
      },
    ],
  }),
  component: Kiosko,
});

function Kiosko() {
  return (
    <PedidoProvider>
      <Flujo />
    </PedidoProvider>
  );
}

function Flujo() {
  const [paso, setPaso] = useState(0);
  const { pedido } = usePedido();

  return (
    <main className="min-h-screen bg-background p-3 sm:p-6 lg:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-1.5rem)] w-full max-w-7xl overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] sm:min-h-[calc(100vh-3rem)] lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="border-b border-border px-6 py-6 lg:border-r lg:border-b-0 lg:px-8 lg:py-10">
          <div>
            <p className="font-display text-2xl font-semibold text-foreground">UNITAM</p>
            <p className="mt-1 text-[10px] font-bold tracking-[0.2em] text-muted-foreground uppercase">
              Confección de excelencia
            </p>
          </div>
          <div className="mt-5 lg:mt-14">
            <Pasos actual={paso} onIr={setPaso} />
          </div>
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
        {paso === 2 && (
          <Paso3Bordado onContinuar={() => setPaso(3)} onAtras={() => setPaso(1)} />
        )}
        {paso === 3 && (
          <Paso4Confirmar
            onAtras={() => setPaso(2)}
            onEditarPrendas={() => setPaso(1)}
            onNuevoPedido={() => setPaso(0)}
          />
        )}
        </div>
      </div>
    </main>
  );
}
