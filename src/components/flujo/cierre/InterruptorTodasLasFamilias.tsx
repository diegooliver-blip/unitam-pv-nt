import { useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDe, type Eleccion, type Partida } from "@/lib/calculo";
import { llevaBordado, origenDelBordado, type RepartoPorFamilia } from "@/lib/bordado-para-todas";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * No trae lógica propia de copia: ENCENDER llama a `aplicarBordadoATodas` del
 * store, que usa `replicarBordado` (`bordado-para-todas.ts`, commit a6d6219):
 * mismo diseño, posiciones adaptadas por familia, la familia del origen
 * hereda su «generado» y las otras quedan por verificar. Solo toca las
 * prendas YA marcadas con bordado; no marca ninguna.
 *
 * APAGAR quita solo lo que puso el interruptor: al encender se guarda cómo
 * estaba cada prenda marcada (salvo el origen) y al apagar se le devuelve ese
 * juego. Quitar bordados tira la firma (`marcarBordado(id, false)`), igual que
 * cualquier otro cambio de bordado.
 *
 * El estado del interruptor NO es un booleano guardado: se lee del pedido.
 * Está encendido si todas las marcadas que admiten una posición llevan el
 * mismo diseño que el origen. Así refleja lo que de verdad va a bordarse.
 *
 * Ninguno de los 6 toques se toca: no consiente, no genera, no firma. */

type Foto = {
  llevaBordado: Partida["llevaBordado"];
  elecciones: Record<string, Record<string, Eleccion>>;
};
type Memoria = { fotos: Record<string, Foto>; sinPosicion: string[] };

/* Sobrevive a ir al estudio y volver (el cierre se desmonta). */
let memoriaDelInterruptor: Memoria | null = null;

const disenoDe = (e: Eleccion) => (e.logo ? `logo:${e.logo}` : `texto:${e.texto.texto.trim()}`);

/** Los diseños distintos que lleva la partida, en tallas con piezas. */
function disenosDe(p: Partida): Set<string> {
  const conPiezas = { ...p, renglones: p.renglones.filter((r) => r.cantidad > 0) };
  return new Set(bordadosDe(conPiezas).map(disenoDe));
}

const NOTA: Partial<Record<RepartoPorFamilia["como"], string>> = {
  adaptadas: "solo",
  "sin-posicion": "sin posición del catálogo · consulta a Bordados",
};

export function InterruptorTodasLasFamilias() {
  const { partidas, folio, aplicarBordadoATodas, marcarBordado, actualizarPartida } = usePedido();
  const [memoria, setMemoriaLocal] = useState<Memoria | null>(memoriaDelInterruptor);
  const [reparto, setReparto] = useState<RepartoPorFamilia[] | null>(null);
  const setMemoria = (m: Memoria | null) => {
    memoriaDelInterruptor = m;
    setMemoriaLocal(m);
  };

  const origen = origenDelBordado(partidas);
  const marcadas = partidas.filter(llevaBordado);
  if (folio || !origen || marcadas.length < 2) return null;

  const disenoOrigen = [...disenosDe(origen)].join("|");
  const sinPosicion = new Set(memoria?.sinPosicion ?? []);
  const encendido = marcadas
    .filter((p) => !sinPosicion.has(p.id))
    .every((p) => [...disenosDe(p)].join("|") === disenoOrigen);

  const encender = () => {
    const fotos: Record<string, Foto> = {};
    for (const p of marcadas) {
      if (p.id === origen.id) continue;
      fotos[p.id] = {
        llevaBordado: p.llevaBordado,
        elecciones: Object.fromEntries(p.renglones.map((r) => [r.sku, r.elecciones])),
      };
    }
    const r = aplicarBordadoATodas(origen.id);
    setReparto(r);
    setMemoria({
      fotos,
      sinPosicion: r.filter((x) => x.como === "sin-posicion").flatMap((x) => x.partidas),
    });
  };

  const apagar = () => {
    for (const [id, foto] of Object.entries(memoria?.fotos ?? {})) {
      const p = partidas.find((x) => x.id === id);
      if (!p) continue;
      /* Tira la firma y limpia; luego se devuelve el juego que tenía. */
      marcarBordado(id, false);
      actualizarPartida(id, {
        llevaBordado: foto.llevaBordado ?? true,
        renglones: p.renglones.map((r) => ({ ...r, elecciones: foto.elecciones[r.sku] ?? {} })),
      });
    }
    setMemoria(null);
    setReparto(null);
  };

  const sinQueQuitar = encendido && !memoria;
  const avisos = (reparto ?? []).filter((x) => NOTA[x.como]);

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={encendido}
        disabled={sinQueQuitar}
        onClick={encendido ? apagar : encender}
        data-testid="interruptor-todas-las-familias"
        className="touch press inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span
          aria-hidden
          className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${
            encendido ? "bg-primary" : "bg-muted"
          }`}
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-transform ${
              encendido ? "translate-x-[18px]" : "translate-x-0.5"
            }`}
          />
        </span>
        Aplicar logotipo a todas las familias
      </button>
      {sinQueQuitar && (
        <p className="max-w-60 text-right text-[11px] leading-snug text-muted-foreground">
          Ya llevan el mismo logotipo. Para quitarlo, edítalo en cada prenda.
        </p>
      )}
      {encendido &&
        avisos.map((x) => (
          <p
            key={x.familia.clave}
            data-testid="familia-sin-posicion"
            className="max-w-60 text-right text-[11px] leading-snug text-warning-foreground"
          >
            {x.familia.nombre}:{" "}
            {x.como === "adaptadas" ? `solo ${x.posiciones.join(", ")}` : NOTA[x.como]}
          </p>
        ))}
    </div>
  );
}
