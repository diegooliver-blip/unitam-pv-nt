import { useEffect, useRef, useState } from "react";
import { reducido } from "@/lib/motion";
import { Check } from "lucide-react";
import { BotonAtras } from "../BotonAtras";
import { usePedido } from "@/lib/pedido-erp";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { faltaExistencia, motivoExistencia } from "@/lib/existencia";
import { textoDelError } from "@/lib/pedido-solicitud";
import { MOTIVO_SIN_GENERAR, type BloqueoConPaso, type PasoQueResuelve } from "@/lib/cierre";
import type { Partida } from "@/lib/calculo";
import { pedirResolver } from "@/lib/resolver-alarma";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { partidasConPendienteReal } from "@/lib/copias-ya-vistas";
import { useCopiasYaVistas } from "./CopiasYaVistas";
import { alarmaDeBloqueo } from "@/lib/alarmas/adaptadores";
import { irAAlarma } from "@/lib/alarmas/ir";
import { TarjetaDeAlarma } from "@/components/alertas/TarjetaDeAlarma";
import { PantallaDeEnvio } from "@/components/flujo/cierre/PantallaDeEnvio";
import { MENSAJE_ENVIANDO, navegadorAutomatizado } from "@/lib/pantalla-de-envio";
import {
  AvisoDelCupoSuperFast,
  useRevisionSuperFast,
} from "@/components/flujo/BotonSuperFastDeHoy";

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
  /* SIN CUPO SUPER FAST NO SE LEVANTA (Diego, 2026-12-28): si el pedido lleva
   * Super Fast y el ERP dice que hoy ya no queda (o no cabe), el botón se
   * apaga y se dice por qué. Si la consulta falla, se avisa y NO se bloquea
   * (el ERP lo vuelve a revisar al facturar: `lib/erp/cupo-super-fast.ts`). */
  const superFast = useRevisionSuperFast();
  /* El rechazo del servidor salía abajo del pliegue (1536×730) y parecía que
   * «Levantar» no hacía nada (entrenamiento de pedidos, 2026-10-27). */
  const avisoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errorAlLevantar && !levantando)
      avisoRef.current?.scrollIntoView({
        block: "nearest",
        behavior: reducido() ? "auto" : "smooth",
      });
  }, [errorAlLevantar, levantando]);
  return (
    <>
      {/* DEL TOQUE AL FOLIO, UNA SOLA PANTALLA (sucursal, 21-dic-2026): la de
       * envío entra desde aquí y el comprobante la continúa. En un navegador
       * automatizado no sale (ahí tampoco sale solo el envío). */}
      {levantando && !navegadorAutomatizado() && (
        <PantallaDeEnvio
          pantalla={{
            estado: "enviando",
            mensaje: MENSAJE_ENVIANDO,
            largo: false,
            puedeVerElPedido: false,
          }}
        />
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <BotonAtras onClick={onAtras} />
        <button
          type="button"
          onClick={() => void confirmar()}
          disabled={impedimentos.length > 0 || superFast.bloquea || levantando}
          aria-busy={levantando}
          aria-describedby={impedimentos.length > 0 ? "falta-para-levantar" : undefined}
          data-avanza="si"
          data-levantar
          data-testid="levantar-el-pedido"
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
          ref={avisoRef}
          role="alert"
          data-testid="error-al-levantar"
          data-codigo={errorAlLevantar.codigo}
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p className="text-base font-bold">{textoDelError(errorAlLevantar).titulo}</p>
          {textoDelError(errorAlLevantar).detalle.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold">
              {textoDelError(errorAlLevantar).detalle.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <AvisoDelCupoSuperFast revision={superFast} />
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
        <div
          id="falta-para-levantar"
          role="status"
          data-testid="falta-para-levantar"
          className="mt-2 text-center text-xs text-[var(--tela-texto-2)]"
        >
          <span className="punto-que-falta mr-1.5 ml-0" aria-hidden />
          <span className="font-semibold text-[var(--tela-tinta)]">
            Falta en {etiquetasConFalta(impedimentos).join(", ")}:
          </span>{" "}
          {/* Cada motivo es una alarma (v45): qué pasa, el tip y «Ir a
           * arreglarlo», que lleva al control exacto (`lib/alarmas/`). */}
          <AlarmasTocables impedimentos={impedimentos} />
        </div>
      )}
    </>
  );
}

/** «Falta la firma…» → «La firma…»: dentro de «Falta en X:» no se repite. */
function sinFaltaInicial(que: string): string {
  const resto = que.replace(/^Falta\s+/, "");
  return resto === que ? que : resto.charAt(0).toUpperCase() + resto.slice(1);
}

/** Cada motivo, tocable: lleva al paso que lo resuelve y regresa al sub-paso
 *  del cierre desde donde se tocó (`resolver-alarma.ts`, la ruta escucha). */
function AlarmasTocables({ impedimentos }: { impedimentos: readonly BloqueoConPaso[] }) {
  const { partidas } = usePedido();
  return (
    <span className="mt-1.5 block space-y-1.5">
      {impedimentos.map((m) => {
        const alarma = alarmaDeBloqueo(m, partidas);
        return (
          <TarjetaDeAlarma
            key={m.paso + m.que}
            testid="alarma-del-cierre"
            /* «Falta en Firma:» ya dice «Falta»: el motivo no lo repite (v44 · H05). */
            alarma={{ ...alarma, queEstaPasando: sinFaltaInicial(m.que) }}
            onIr={() => irAAlarma(alarma)}
          />
        );
      })}
    </span>
  );
}

/** EL RESUMEN TAMBIÉN AVISA (2026-10-15). Tras «Aplicar logotipo a todas las
 *  familias», la copia en otra familia queda sin generar: el cliente no la ha
 *  visto y la firma no se puede dar (tap 4 → 5). En «¿Así va tu pedido?» no
 *  había alarma que llevara a resolverla. Es el mismo bloqueo de
 *  `bloqueosConPaso` (MOTIVO_SIN_GENERAR, paso «firma»), tocable: lleva al
 *  estudio de ESA prenda (`resolver-alarma.ts`) y regresa al resumen. */
export function FaltaPorGenerar({
  impedimentos,
  partidas,
}: {
  impedimentos: readonly BloqueoConPaso[];
  partidas: readonly Partida[];
}) {
  const m = impedimentos.find((x) => x.que === MOTIVO_SIN_GENERAR);
  /* Las copias de un arte que el cliente ya vio las genera el resumen solo
   * (`useCopiasYaVistas`, 2026-10-16; sin vistas previas desde el 2026-10-19):
   * no cuentan como pendiente. Sólo queda la alarma si hay un bordado cuyo
   * arte nadie ha generado. */
  useCopiasYaVistas(partidas);
  const n = partidasConPendienteReal(partidas).length;
  if (!m || n === 0) return null;
  return (
    <>
      <p
        role="status"
        data-testid="alarmas-del-resumen"
        className="cierre-tela__aviso text-center text-xs"
        data-tono="fuerte"
      >
        <span className="punto-que-falta mr-1.5 ml-0" aria-hidden />
        <span className="font-semibold text-[var(--tela-tinta)]">Falta en Firma:</span>{" "}
        <button
          type="button"
          data-testid="alarma-del-cierre"
          data-paso={m.paso}
          onClick={() => pedirResolver({ ...m, desde: "pedido" })}
          className="press mx-0.5 inline-flex min-h-11 items-center rounded underline decoration-dotted underline-offset-2"
        >
          hay {n} {n === 1 ? "bordado" : "bordados"} sin generar / por verificar: el cliente todavía
          no {n === 1 ? "lo" : "los"} ha visto. Tócalo para generarlo.
        </button>
      </p>
    </>
  );
}

/** LA ALARMA DE LA FIRMA, TOCABLE (Diego, 2026-10-15 noche). En el sub-paso de
 *  firma lo que falta era sólo el punto de la etiqueta; ahora es la misma línea
 *  «Falta en Firma: …» del levantar, con cada motivo tocable. */
export function FaltaEnFirma({ impedimentos }: { impedimentos: readonly BloqueoConPaso[] }) {
  const deFirma = impedimentos.filter((m) => m.paso === "firma");
  /* FIRMAR NO MUEVE NADA (C44, 2026-12-23): la alarma va DEBAJO de la firma
   * (Paso4Cerrar); al quedar firmado se va y lo único que sube es «Levantar el
   * pedido», que así queda a la vista (v44). La firma no se mueve (v133). */
  if (deFirma.length === 0) return null;
  return (
    <div
      role="status"
      data-testid="alarmas-de-la-firma"
      className="mt-3 text-center text-xs text-[var(--tela-texto-2)]"
    >
      <span className="punto-que-falta mr-1.5 ml-0" aria-hidden />
      <span className="font-semibold text-[var(--tela-tinta)]">Falta en Firma:</span>{" "}
      <AlarmasTocables impedimentos={deFirma} />
    </div>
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
