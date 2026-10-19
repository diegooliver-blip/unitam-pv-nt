import { useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDe, type Eleccion, type Partida } from "@/lib/calculo";
import { puntoCalibrado } from "@/lib/calibracion-de-dibujo";
import {
  lineasPorFamilia,
  llevaBordado,
  origenDelBordado,
  replicarBordado,
  type RepartoPorFamilia,
} from "@/lib/bordado-para-todas";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * No trae lógica propia de copia: ENCENDER enseña primero el plan
 * («Se aplicará en N prendas · M ajustes de tamaño · K para revisar») y, al
 * confirmar, llama a `aplicarBordadoATodas` del store, que usa
 * `replicarBordado` (`bordado-para-todas.ts`). Desde el 2026-10-14 cada prenda
 * de otra familia recibe las posiciones EQUIVALENTES de su propio catálogo del
 * ERP (`reglas/posiciones-por-familia.md`); lo que no tiene equivalencia o no
 * cabe queda «para revisar» con su motivo, nunca a ciegas.
 *
 * APAGAR quita solo lo que puso el interruptor: al encender se guarda cómo
 * estaba cada prenda (salvo el origen) y al apagar se le devuelve ese juego. Quitar bordados tira la firma (`marcarBordado(id, false)`), igual que
 * cualquier otro cambio de bordado.
 *
 * El estado del interruptor NO es un booleano guardado: se lee del pedido.
 * Está encendido si todas las prendas llevan bordado con el mismo diseño que
 * el origen. Así refleja lo que de verdad va a bordarse.
 *
 * Ninguno de los 6 toques se toca: no consiente, no genera, no firma.
 *
 * SIN VISTAS PREVIAS (Diego, 2026-10-19): al aplicar, las copias quedan en la
 * ficha de cada prenda y las de un arte ya generado se marcan generadas solas
 * (`useCopiasYaVistas`, en `FaltaPorGenerar` del mismo resumen), sin pintar
 * «Así queda el mismo logotipo en las demás prendas». El plan de antes de
 * aplicar (2026-10-14) se conserva: está definido por Diego. */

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

/** «Se aplicará en 5 prendas · 1 ajuste de tamaño · 1 para revisar» (2026-10-14). */
function resumenDelPlan(
  reparto: readonly RepartoPorFamilia[],
  origenId: string,
  lineas: ReturnType<typeof lineasPorFamilia> = [],
) {
  const revisar = reparto.flatMap((x) => x.revisar ?? []);
  const fuera = new Set(revisar.map((x) => x.partidaId));
  const prendas = reparto
    .flatMap((x) => x.partidas)
    .filter((id) => id !== origenId && !fuera.has(id)).length;
  const ajustes = reparto.reduce((a, x) => a + (x.ajustes ?? 0), 0);
  const p = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  return {
    revisar,
    lineas,
    texto: `Se aplicará en ${p(prendas, "prenda", "prendas")} · ${p(ajustes, "ajuste de tamaño", "ajustes de tamaño")} · ${revisar.length} para revisar`,
  };
}

/** Lo que se avisa por familia después de encender. No bloquea nada. */
const avisoDe = (x: RepartoPorFamilia): string | null =>
  x.revisar?.length
    ? `elige posición (${x.revisar.length}): ${x.revisar.map((r) => r.motivo).join(" · ")}`
    : x.posicionSinValidar
      ? "mismo logotipo y posiciones · posición sin confirmar en su catálogo, la confirma Bordados"
      : x.como === "adaptadas"
        ? `solo ${x.posiciones.join(", ")}`
        : null;

export function InterruptorTodasLasFamilias() {
  const { partidas, folio, aplicarBordadoATodas, marcarBordado, actualizarPartida } = usePedido();
  const [memoria, setMemoriaLocal] = useState<Memoria | null>(memoriaDelInterruptor);
  const [reparto, setReparto] = useState<RepartoPorFamilia[] | null>(null);
  /* El plan ANTES de aplicar: se enseña y se confirma (nunca a ciegas). */
  const [plan, setPlan] = useState<ReturnType<typeof resumenDelPlan> | null>(null);
  const setMemoria = (m: Memoria | null) => {
    memoriaDelInterruptor = m;
    setMemoriaLocal(m);
  };

  const origen = origenDelBordado(partidas);
  /* A TODAS LAS PRENDAS DEL CARRITO, no solo a las marcadas: basta con que
   * haya un bordado ya hecho y otra prenda en el pedido. */
  if (folio || !origen || partidas.length < 2) return null;

  const disenoOrigen = [...disenosDe(origen)].join("|");
  const sinPosicion = new Set(memoria?.sinPosicion ?? []);
  const encendido = partidas
    .filter((p) => !sinPosicion.has(p.id))
    .every((p) => llevaBordado(p) && [...disenosDe(p)].join("|") === disenoOrigen);

  const proponer = () => {
    const todas = partidas.map((p) => ({ ...p, llevaBordado: true }));
    const replica = replicarBordado(todas, origen.id);
    /* Por familia, la posición de SU catálogo y dónde se ve en SU foto. */
    const lineas = lineasPorFamilia(replica, (k, sku) => puntoCalibrado(k, sku)?.zona ?? null);
    setPlan(resumenDelPlan(replica.reparto, origen.id, lineas));
  };

  const encender = () => {
    const fotos: Record<string, Foto> = {};
    for (const p of partidas) {
      if (p.id === origen.id) continue;
      fotos[p.id] = {
        llevaBordado: p.llevaBordado,
        elecciones: Object.fromEntries(p.renglones.map((r) => [r.sku, r.elecciones])),
      };
    }
    const r = aplicarBordadoATodas(origen.id, { todasLasPrendas: true });
    setReparto(r);
    /* Las «para revisar» no cuentan para decir si el interruptor está encendido. */
    setMemoria({
      fotos,
      sinPosicion: (r ?? []).flatMap((x) => (x.revisar ?? []).map((v) => v.partidaId)),
    });
    setPlan(null);
  };

  const apagar = () => {
    /* Sin memoria (lo aplicó «Ver desglose y firmar», o se llegó así): apagar
     * deja el bordado solo en la prenda original y lo quita de las demás. */
    if (!memoria) {
      for (const p of partidas)
        if (p.id !== origen.id && llevaBordado(p)) marcarBordado(p.id, false);
      setReparto(null);
      return;
    }
    for (const [id, foto] of Object.entries(memoria.fotos)) {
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

  const avisos = (reparto ?? []).filter((x) => avisoDe(x));

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={encendido}
        onClick={encendido ? apagar : proponer}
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
      {plan && !encendido && (
        <div
          role="dialog"
          aria-label="Aplicar logotipo a todas las familias"
          data-testid="plan-todas-las-familias"
          className="max-w-80 rounded-xl border border-border bg-card p-3 text-right shadow-sm"
        >
          <p className="text-[12px] font-bold text-foreground" data-testid="resumen-del-plan">
            {plan.texto}
          </p>
          {/* La carga refleja el trabajo real: una línea por familia, en
           * cascada (CSS, < 0.6 s), sin bloquear «Aplicar». */}
          <ul
            className="mt-1.5 space-y-0.5 text-[11px] leading-snug"
            data-testid="plan-por-familia"
          >
            {plan.lineas.map((l, i) => (
              <li
                key={l.familia}
                data-testid="linea-de-familia"
                data-elige-posicion={l.eligePosicion || undefined}
                className={`reveal-y flex items-center justify-end gap-1.5 ${
                  l.eligePosicion ? "text-warning-foreground" : "text-muted-foreground"
                }`}
                style={{ animationDelay: `${Math.min(i, 4) * 110}ms` }}
              >
                <span
                  aria-hidden
                  className="inline-block size-2 animate-pulse rounded-full bg-primary"
                  style={{ animationIterationCount: 2 }}
                />
                <span>
                  <b className="font-semibold text-foreground">{l.familia}:</b> {l.donde}
                </span>
              </li>
            ))}
          </ul>
          {plan.revisar.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-warning-foreground">
              {plan.revisar.map((x) => (
                <li key={x.partidaId}>{x.motivo}</li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlan(null)}
              className="press min-h-11 rounded-xl border border-border px-3 text-xs font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={encender}
              data-testid="confirmar-todas-las-familias"
              className="press min-h-11 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground"
            >
              Aplicar
            </button>
          </div>
        </div>
      )}
      {encendido &&
        avisos.map((x) => (
          <p
            key={x.familia.clave}
            data-testid="familia-sin-posicion"
            className="max-w-60 text-right text-[11px] leading-snug text-warning-foreground"
          >
            {x.familia.nombre}: {avisoDe(x)}
          </p>
        ))}
    </div>
  );
}
