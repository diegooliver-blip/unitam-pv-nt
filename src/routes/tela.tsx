import { createFileRoute, notFound } from "@tanstack/react-router";
import { MarcaUnitam } from "@/components/MarcaUnitam";
import { useState } from "react";
import { ArrowLeft, PartyPopper, Search, Timer, UserPlus, UserRound } from "lucide-react";
import {
  BurbujaOpcion,
  Celebracion,
  Escena,
  Espera,
  HiloDelPedidoVista,
  Pregunta,
  TelaViva,
  type EtiquetaHilo,
} from "@/components/tela";

/* /tela · la muestra viva de la fundación «El pedido se cose».
 *
 * SÓLO EN DESARROLLO, igual que /datos y /logotipo/banco: en producción la
 * ruta contesta «esta pantalla no existe». Aquí se ven juntos los componentes
 * de src/components/tela/ para que los agentes de pantallas vean cómo se
 * comportan antes de usarlos. Las etiquetas son de EJEMPLO y lo dicen. */
export const Route = createFileRoute("/tela")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "UNITAM · Muestra de la tela" }] }),
  component: Muestra,
});

const EJEMPLO: EtiquetaHilo[] = [
  { paso: "cliente", titulo: "Cliente", valor: "Cliente de ejemplo", ejemplo: true },
  { paso: "prendas", titulo: "Prendas", valor: "2 modelos · 12 pzas", ejemplo: true },
  { paso: "bordado", titulo: "Bordado", valor: "2 de 2 con logo", ejemplo: true },
  { paso: "entrega", titulo: "En tienda", valor: "Fecha de ejemplo", ejemplo: true },
];

function Muestra() {
  const [paso, setPaso] = useState<"bienvenida" | "quien">("bienvenida");
  const [dir, setDir] = useState<"adelante" | "atras">("adelante");
  const [cosidas, setCosidas] = useState(1);
  const [disparo, setDisparo] = useState<number | null>(null);
  const [esperando, setEsperando] = useState(false);

  function ir(a: "bienvenida" | "quien", d: "adelante" | "atras") {
    setDir(d);
    setPaso(a);
  }

  return (
    <div className="tela-mundo">
      <TelaViva />
      <header style={{ display: "flex", justifyContent: "center", paddingTop: 16 }}>
        <MarcaUnitam tamano="cabeza" />
      </header>
      <HiloDelPedidoVista
        etiquetas={EJEMPLO.slice(0, cosidas)}
        onIrA={(p) => (p === "cliente" ? ir("bienvenida", "atras") : undefined)}
      />

      <main
        style={{
          display: "grid",
          placeItems: "center",
          minHeight: "calc(100dvh - 300px)",
          padding: "8px 16px 24px",
        }}
      >
        <Escena clave={paso} direccion={dir}>
          {paso === "bienvenida" ? (
            <section
              aria-labelledby="p-bienvenida"
              style={{ display: "grid", gap: 40, justifyItems: "center" }}
            >
              <Pregunta
                id="p-bienvenida"
                texto="¿Ya es cliente o es la primera vez?"
                ayuda="Toca una burbuja para empezar el pedido."
              />
              <div className="tela-burbujas" role="group" aria-labelledby="p-bienvenida">
                <BurbujaOpcion
                  tamano="grande"
                  icono={UserRound}
                  etiqueta="Ya es cliente"
                  subtitulo="Lo buscamos por nombre"
                  desfase={0}
                  onElegir={() => ir("quien", "adelante")}
                />
                <BurbujaOpcion
                  tamano="grande"
                  icono={UserPlus}
                  etiqueta="Cliente nuevo"
                  subtitulo="Lo damos de alta"
                  desfase={1}
                  onElegir={() => ir("quien", "adelante")}
                />
              </div>
            </section>
          ) : (
            <section
              aria-labelledby="p-quien"
              style={{
                display: "grid",
                gap: 28,
                justifyItems: "center",
                width: "min(640px, 100%)",
              }}
            >
              <Pregunta
                id="p-quien"
                texto="¿A nombre de quién?"
                ayuda="Nombre, empresa o teléfono."
              />
              <input
                className="tela-campo"
                placeholder="Escribe para buscar"
                aria-labelledby="p-quien"
              />
              <div className="tela-burbujas">
                <BurbujaOpcion
                  icono={Search}
                  etiqueta="Buscar"
                  desfase={0}
                  onElegir={() => setCosidas((n) => Math.min(EJEMPLO.length, n + 1))}
                />
                <BurbujaOpcion
                  icono={ArrowLeft}
                  etiqueta="Volver"
                  desfase={1}
                  onElegir={() => ir("bienvenida", "atras")}
                />
              </div>
            </section>
          )}
        </Escena>
      </main>

      <footer
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          justifyContent: "center",
          padding: "0 16px 24px",
        }}
      >
        <button
          type="button"
          className="tela-boton-hilo"
          onClick={() => setDisparo((n) => (n ?? 0) + 1)}
        >
          <PartyPopper size={20} aria-hidden="true" /> Celebrar
        </button>
        <button
          type="button"
          className="tela-boton-hilo"
          data-variante="suave"
          onClick={() => setEsperando((v) => !v)}
          aria-pressed={esperando}
        >
          <Timer size={20} aria-hidden="true" /> {esperando ? "Terminar espera" : "Esperar"}
        </button>
        <button
          type="button"
          className="tela-boton-hilo"
          data-variante="suave"
          onClick={() => setCosidas((n) => (n >= EJEMPLO.length ? 0 : n + 1))}
        >
          Coser otra etiqueta
        </button>
      </footer>
      {esperando && (
        <div style={{ display: "grid", placeItems: "center", paddingBottom: 32 }}>
          <Espera etapa="Levantando el pedido" detalle="Etapa de ejemplo" />
        </div>
      )}
      <Celebracion disparo={disparo} motivo="pedido" mensaje="Pedido levantado (ejemplo)" />
    </div>
  );
}
