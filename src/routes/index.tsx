import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { reducido } from "@/lib/motion";
import { Header } from "@/components/Header";
import { Paso0Bienvenida } from "@/components/flujo/Paso0Bienvenida";
import { Paso1Cliente } from "@/components/flujo/Paso1Cliente";
import { AltaClienteNuevo } from "@/components/flujo/AltaClienteNuevo";
import { Paso2Prendas } from "@/components/flujo/Paso2Prendas";
import { Paso3Bordado } from "@/components/flujo/Paso3Bordado";
import { Paso4Cerrar } from "@/components/flujo/Paso4Cerrar";
import { Reno } from "@/components/reno/Reno";
import { DetalleDeBordados } from "@/components/flujo/DetalleDeBordados";
import { ChecklistCierre } from "@/components/ChecklistCierre";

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

function Flujo() {
  /* -1 es la bienvenida. Vive fuera del stepper a proposito: el stepper
   * cuenta los cuatro pasos del pedido, y elegir con quien se atiende no es
   * uno de ellos, es lo que se pregunta antes de empezar. */
  const [paso, setPaso] = useState(-1);
  const [modo, setModo] = useState<"registrado" | "nuevo" | null>(null);
  /** Dirección del último cambio. Viste la transición; no decide nada. */
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmando, setConfirmando] = useState(false);
  const { encabezado, totales, partidas, folio, reiniciar } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;

  const puedeIr = (i: number) => {
    if (folio) return false;
    if (i === 0) return true;
    if (i === 1) return encabezado.cliente.trim().length > 1;
    return partidas.length > 0;
  };

  /** Todo cambio de paso pasa por aquí: dirección y scroll dichos una vez. */
  function ir(i: number) {
    setDir(i >= paso ? 1 : -1);
    setPaso(i);
    window.scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" });
  }

  function volverAlInicio() {
    reiniciar();
    setDir(-1);
    setPaso(-1);
    setModo(null);
    setConfirmando(false);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header
        paso={paso}
        puedeIr={puedeIr}
        onIr={ir}
        onInicio={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
      />

      <main
        key={folio ? "folio" : paso}
        className={`flex-1 px-4 py-7 sm:px-6 sm:py-10 ${
          dir === 1 ? "slide-in-right" : "slide-in-left"
        }`}
      >
        {/* El pedido dice en todo momento que le falta para cerrarse, desde el
         * paso 1. Sin esto, todas las reglas que se tradujeron del ERP
         * --existencia, fecha, digitalizacion, cobro, firma-- solo aparecen al
         * final, que es justo el defecto del ERP: enterarte cuando ya
         * capturaste todo. */}
        {paso >= 0 && !folio && (
          <div className="mx-auto mb-5 w-full max-w-[1400px]">
            <ChecklistCierre onIrAPaso={(n) => ir(n)} />
          </div>
        )}

        {/* Del paso 3 en adelante RENO baja a la columna derecha y sigue
         * acompañando: el cliente puede pedir el bordado dictándolo en vez de
         * ir tocando bloque por bloque. */}
        {paso >= 2 && !folio ? (
          <div className="mx-auto grid w-full max-w-[1400px] gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              {paso === 3 ? (
                <Paso4Cerrar onAtras={() => ir(2)} />
              ) : (
                <Paso3Bordado onContinuar={() => ir(3)} onAtras={() => ir(1)} />
              )}
            </div>
            <aside className="min-w-0">
              <Reno
                variante="columna"
                paso={paso}
                onIrPrendas={() => ir(1)}
                onIrBordado={() => ir(2)}
                onIrCerrar={() => ir(3)}
              />
              {/* El detalle de los bordados vive aquí, no dentro del paso 3:
               * es una lectura del pedido completo, y en la columna de trabajo
               * solo se veía la partida que se estaba editando. */}
              {paso === 2 && <DetalleDeBordados />}
            </aside>
          </div>
        ) : folio ? (
          <Paso4Cerrar onAtras={() => ir(2)} />
        ) : paso < 0 ? (
          <Paso0Bienvenida
            onElegir={(m) => {
              setModo(m);
              ir(0);
            }}
            // Al retomar un borrador se entra por el paso de cliente, que es
            // donde se confirma con quién se está atendiendo.
            onRetomar={() => ir(0)}
          />
        ) : paso === 0 ? (
          /* RENO acompana desde el paso del cliente: ahi es donde surgen las
           * dudas de proceso ("que necesito para facturar", "que es la lista
           * de precios") y donde puede adelantar trabajo preguntando la
           * prenda mientras se captura el nombre. En la bienvenida no: esa
           * pantalla tiene dos decisiones y ninguna necesita asistente. */
          <div className="mx-auto grid w-full max-w-[1400px] gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              {/* El cliente nuevo tiene su propia alta: se pregunta de uno en
               * uno y lo fiscal solo aparece si va a facturar. El registrado
               * usa la busqueda contra la base real, que es otra pantalla. */}
              {modo === "nuevo" ? (
                <AltaClienteNuevo onContinuar={() => ir(1)} />
              ) : (
                <Paso1Cliente onContinuar={() => ir(1)} />
              )}
            </div>
            <aside className="min-w-0">
              <Reno
                variante="columna"
                paso={0}
                onIrPrendas={() => ir(1)}
                onIrBordado={() => ir(2)}
                onIrCerrar={() => ir(3)}
              />
            </aside>
          </div>
        ) : (
          <Paso2Prendas onContinuar={() => ir(2)} onAtras={() => ir(0)} />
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
