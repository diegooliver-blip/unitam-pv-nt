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

  /* LA BIENVENIDA ES LA UNICA PANTALLA CLARA, y no es un capricho de estilo.
   *
   * Es la unica donde todavia no hay un pedido que armar: no hay documento que
   * iluminar sobre un fondo oscuro, hay una marca, dos caminos y una decision.
   * En blanco se lee como lo que es -una entrada-, y el salto a la escena navy
   * al elegir camino marca el momento en que empieza el trabajo.
   *
   * Cambia la piel, no el esqueleto: `.escena-clara` redefine los mismos
   * tokens que ya usan los componentes (ver src/styles-escena.css), asi que no
   * hay una segunda version de la bienvenida que mantener. */
  const enLaBienvenida = momento === null && !folio;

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
    /* LA ESCENA ENVUELVE TODO EL FLUJO.
     *
     * No es un fondo bonito: es la superficie sobre la que RENO pregunta. Vive
     * aquí y no en cada pantalla porque atravesar el pedido no debe sentirse
     * como cambiar de sitio -el fondo no parpadea entre momentos, solo cambia
     * lo que flota encima-. Ver src/styles-escena.css. */
    <div className={`escena flex min-h-screen flex-col ${enLaBienvenida ? "escena-clara" : ""}`}>
      <Header
        sobreEscena={!enLaBienvenida}
        puedeVolver={momento !== null}
        onAtras={() => irA(momento === "cerrar" ? "armar" : null)}
        onInicio={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
      />

      <main
        key={folio ? "folio" : (momento ?? "bienvenida")}
        className={`flex-1 px-4 py-8 sm:px-6 sm:py-12 ${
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
          <Armar
            modo={modo ?? "nuevo"}
            onCerrar={() => irA("cerrar")}
            /* Buscar y no encontrar es un desenlace legitimo, no un error: se
             * cambia de camino sin volver a la bienvenida y sin perder lo que
             * ya se hubiera tecleado. */
            onClienteNuevo={() => setModo("nuevo")}
          />
        ) : (
          <Cerrar onAtras={() => irA("armar")} />
        )}
      </main>

      {confirmando && (
        <div className="backdrop-in fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_oklab,var(--escena-tinta)_70%,transparent)] p-4 backdrop-blur-sm">
          <div className="sheet-up hoja w-full max-w-sm rounded-2xl p-5">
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

      <footer className="border-t border-[var(--escena-linea)] px-4 py-3 text-[11px] text-[var(--escena-tenue)] sm:px-6">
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
