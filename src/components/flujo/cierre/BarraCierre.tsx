import { ArrowLeft, Check } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { faltaExistencia, motivoExistencia } from "@/lib/existencia";
import { textoDelError } from "@/lib/pedido-solicitud";
import type { BloqueoConPaso, PasoQueResuelve } from "@/lib/cierre";
import { pedirResolver, type SubPasoDelCierre } from "@/lib/resolver-alarma";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";

/** Atrás, levantar el pedido y todo lo que dice por qué todavía no se puede. */
export function BarraCierre({
  onAtras,
  impedimentos,
  faltaStock,
  sinPrecioLogo,
  regaladas,
  bordadoImposible,
  sin3D,
  faltaDigi,
}: {
  onAtras: () => void;
  impedimentos: BloqueoConPaso[];
  faltaStock: ReturnType<typeof faltaExistencia>;
  sinPrecioLogo: ReturnType<typeof logotiposSinPrecio>;
  regaladas: string[];
  bordadoImposible: ReturnType<typeof bordadosImposibles>;
  sin3D: ReturnType<typeof falta3D>;
  faltaDigi: ReturnType<typeof faltanDigitalizaciones>;
}) {
  const { encabezado: e, confirmar, levantando, errorAlLevantar } = usePedido();
  return (
    <>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={onAtras} data-variante="suave" className="tela-boton-hilo">
          <ArrowLeft className="size-4" />
          Atrás
        </button>
        <button
          type="button"
          onClick={() => void confirmar()}
          disabled={impedimentos.length > 0 || levantando}
          aria-busy={levantando}
          aria-describedby={impedimentos.length > 0 ? "falta-para-levantar" : undefined}
          className="tela-boton-hilo flex-1"
        >
          {!levantando && <Check className="size-5" strokeWidth={3} />}
          {levantando ? "Levantando el pedido…" : "Levantar el pedido"}
        </button>
      </div>
      {/* LO QUE CONTESTÓ EL SERVIDOR CUANDO NO LEVANTÓ. Cada código con su
       * frase (`QUE_HACER` en server/pedidos/contrato.ts): qué pasó y qué
       * hacer. Sin conexión no hay folio provisional: el ERP tampoco lo da. */}
      {errorAlLevantar && !levantando && (
        <div
          role="alert"
          data-testid="error-al-levantar"
          data-codigo={errorAlLevantar.codigo}
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <p className="font-bold">{textoDelError(errorAlLevantar).titulo}</p>
          {textoDelError(errorAlLevantar).detalle.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold">
              {textoDelError(errorAlLevantar).detalle.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {faltaStock.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {motivoExistencia(faltaStock)}
        </p>
      )}
      {(sinPrecioLogo.length > 0 || regaladas.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {regaladas.length > 0
            ? `Sin precio en la lista ${e.lista}: ${regaladas.slice(0, 3).join(", ")}. Así saldría regalado.`
            : sinPrecioLogo[0]!.que}
        </p>
      )}
      {(bordadoImposible.length > 0 || sin3D.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {bordadoImposible.length > 0 ? bordadoImposible[0]!.que : motivo3D(sin3D)}
        </p>
      )}
      {faltaDigi.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-center text-xs font-semibold text-warning-foreground"
        >
          {motivoDigitalizacion(faltaDigi)}
        </p>
      )}
      {/* LO QUE DE VERDAD FALTA, como respaldo de UNA línea (auditoría UX,
       * punto 6). Cada motivo ya se ve como punto ámbar en la etiqueta que lo
       * resuelve (`PuntoQueFalta`: Cliente en el hilo; Pedido, Cobro y Firma
       * en el cierre). La lista sale de `bloqueosConPaso` (cierre.ts), la
       * misma que apaga el botón. */}
      {impedimentos.length > 0 && (
        <p
          id="falta-para-levantar"
          role="status"
          data-testid="falta-para-levantar"
          className="mt-2 text-center text-xs text-[var(--tela-texto-2)]"
        >
          <span className="punto-que-falta mr-1.5 ml-0" aria-hidden />
          <span className="font-semibold text-[var(--tela-tinta)]">
            Falta en {etiquetasConFalta(impedimentos).join(", ")}:
          </span>{" "}
          {/* Cada motivo es tocable (2026-10-15 noche): lleva al paso que lo
           * resuelve y regresa aquí (`resolver-alarma.ts`, la ruta escucha). */}
          <AlarmasTocables impedimentos={impedimentos} desde="levantar" />
        </p>
      )}
    </>
  );
}

/** Cada motivo, tocable: lleva al paso que lo resuelve y regresa al sub-paso
 *  del cierre desde donde se tocó (`resolver-alarma.ts`, la ruta escucha). */
function AlarmasTocables({
  impedimentos,
  desde,
}: {
  impedimentos: readonly BloqueoConPaso[];
  desde: SubPasoDelCierre;
}) {
  return (
    <>
      {impedimentos.map((m) => (
        <button
          key={m.paso + m.que}
          type="button"
          data-testid="alarma-del-cierre"
          data-paso={m.paso}
          onClick={() => pedirResolver({ ...m, desde })}
          className="press mx-0.5 inline rounded underline decoration-dotted underline-offset-2"
        >
          {m.que}
        </button>
      ))}
    </>
  );
}

/** LA ALARMA DE LA FIRMA, TOCABLE (Diego, 2026-10-15 noche). En el sub-paso de
 *  firma lo que falta era sólo el punto de la etiqueta; ahora es la misma línea
 *  «Falta en Firma: …» del levantar, con cada motivo tocable. */
export function FaltaEnFirma({ impedimentos }: { impedimentos: readonly BloqueoConPaso[] }) {
  const deFirma = impedimentos.filter((m) => m.paso === "firma");
  if (deFirma.length === 0) return null;
  return (
    <p
      role="status"
      data-testid="alarmas-de-la-firma"
      className="mb-3 text-center text-xs text-[var(--tela-texto-2)]"
    >
      <span className="punto-que-falta mr-1.5 ml-0" aria-hidden />
      <span className="font-semibold text-[var(--tela-tinta)]">Falta en Firma:</span>{" "}
      <AlarmasTocables impedimentos={deFirma} desde="firma" />
    </p>
  );
}

const NOMBRE_DEL_PASO: Record<PasoQueResuelve, string> = {
  cliente: "Cliente",
  pedido: "Pedido",
  cobro: "Cobro",
  firma: "Firma",
};

/** Las etiquetas que tienen algo pendiente, en el orden del flujo. */
function etiquetasConFalta(impedimentos: readonly BloqueoConPaso[]): string[] {
  const pasos = new Set(impedimentos.map((m) => m.paso));
  return (Object.keys(NOMBRE_DEL_PASO) as PasoQueResuelve[])
    .filter((p) => pasos.has(p))
    .map((p) => NOMBRE_DEL_PASO[p]);
}

/** El punto ámbar de una etiqueta del cierre: lo que falta y se resuelve ahí.
 *  Sin motivos no pinta nada. */
export function PuntoQueFalta({
  paso,
  impedimentos,
}: {
  paso: string;
  impedimentos: readonly BloqueoConPaso[];
}) {
  /* Cobro y Levantar son una sola pantalla («levantar»): lo que falta del
   * cobro se marca en esa etiqueta. */
  const motivos = impedimentos
    .filter((m) => m.paso === paso || (paso === "levantar" && m.paso === "cobro"))
    .map((m) => m.que);
  if (motivos.length === 0) return null;
  return (
    <span
      className="punto-que-falta"
      data-testid={`falta-en-${paso}`}
      role="img"
      aria-label={`Falta: ${motivos.join(" ")}`}
      title={motivos.join(" ")}
    />
  );
}
