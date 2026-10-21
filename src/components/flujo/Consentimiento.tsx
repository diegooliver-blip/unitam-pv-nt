import { useId, useState } from "react";
import { ChevronDown, ScrollText } from "lucide-react";
import { consentimientoAceptado, PENDIENTE_DE_ABOGADO, textoLegal } from "@/lib/evidencia-preview";
import type { Consentimiento as ConsentimientoFirmado } from "@/lib/evidencia-firma";

/* EL TAP QUE FALTABA.
 *
 * Los 6 taps intocables del flujo con bordado son consentimiento → activar
 * bordado → elegir logo/texto → generar → firmar → confirmar. En este repo solo
 * existían cinco: el consentimiento nunca se construyó. Sin él, la firma
 * demuestra que alguien firmó, pero no que se le haya dicho QUÉ estaba
 * aceptando ni bajo qué texto.
 *
 * ES UN TAP PROPIO Y SE QUEDA PROPIO. No se fusiona con la firma —firmar y
 * aceptar son dos actos distintos y en un pleito se preguntan por separado—, no
 * se preselecciona, no se marca solo al hacer scroll, y no se marca solo porque
 * el cliente haya firmado. Si esta casilla se prendiera sola, la evidencia
 * diría que el cliente aceptó algo que nadie le enseñó.
 *
 * EL TEXTO NO VIVE AQUÍ. Vive en `datos-reales/negocio/textos-legales.json` con
 * su procedencia, su versión y su estado de revisión. Este componente lo pide y
 * lo pinta; si mañana el abogado lo reemplaza, aquí no se toca nada. Y mientras
 * no lo revise un abogado, la pantalla LO DICE: discretamente, sin alarmar al
 * cliente, pero lo dice, y lo mismo hace el documento impreso.
 *
 * QUÉ DEVUELVE. Cuando el cliente toca la casilla, `onAceptar` recibe el
 * `Consentimiento` ya armado —el texto ÍNTEGRO que se mostró, la clave y la
 * versión, y la hora—. No una referencia al texto: el texto. Si la redacción
 * cambia el año que entra, lo firmado sigue siendo lo que se leyó hoy.
 */

export type PropsConsentimiento = {
  /** Si la casilla está marcada. El estado vive fuera: es del pedido, no de
   *  esta pantalla, porque tiene que viajar con la evidencia. */
  aceptado: boolean;
  /** Se llama con el consentimiento armado al marcar, y con `null` al
   *  desmarcar. Desmarcar tiene sentido: el cliente se puede arrepentir antes
   *  de firmar. */
  onAceptar: (c: ConsentimientoFirmado | null) => void;
  /** Lo que se está confirmando, dicho en concreto. Un consentimiento que dice
   *  "acepto las condiciones" y nada más no informa a nadie. */
  resumen: {
    posiciones: number;
    /** Medida del bordado, ya formateada por quien la sabe medir. */
    medida: string | null;
    /** Hilos del mapa de colores. `null` = el mapa no se registró. */
    hilos: number | null;
    piezas: number;
    total: string;
  };
  /** Los 8 hex de la huella de la previsualización que el cliente tiene
   *  enfrente. Se enseña para que lo que firma tenga un número que cotejar
   *  contra el papel. `null` cuando todavía no hay captura. */
  huellaPreview: string | null;
  /** Bloquea el tap mientras no haya nada que confirmar. */
  deshabilitado?: boolean;
  /** Sin la tarjeta propia: 5.2 la pone en una sola columna limpia (21-oct). */
  sinCaja?: boolean;
};

export function Consentimiento({
  aceptado,
  onAceptar,
  resumen,
  huellaPreview,
  deshabilitado = false,
  sinCaja = false,
}: PropsConsentimiento) {
  const idCasilla = useId();
  const consentimiento = textoLegal("consentimiento");

  return (
    <section className={sinCaja ? "" : "surface mt-5 rounded-2xl px-4 py-4"}>
      {/* 5.2 compacta (Diego, 21-oct: «más minimalista y acomodado»): sin caja,
       * el título y el resumen van en un solo renglón. */}
      <div className={sinCaja ? "flex flex-wrap items-baseline gap-x-4 gap-y-1" : ""}>
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-primary">
          <ScrollText className="size-3.5" />
          {consentimiento.titulo}
        </h3>

        {/* Qué es exactamente lo que se está aceptando, en números. */}
        <ul
          className={
            sinCaja
              ? "flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground [&>li+li]:before:mr-3 [&>li+li]:before:content-['·']"
              : "mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2"
          }
        >
          <li>
            <span className="font-semibold text-foreground">{resumen.posiciones}</span>{" "}
            {resumen.posiciones === 1 ? "bordado" : "bordados"} en la prenda
          </li>
          <li>
            Medida:{" "}
            <span className="font-semibold text-foreground">
              {resumen.medida ?? "pendiente de medir"}
            </span>
          </li>
          <li>
            {resumen.hilos == null ? (
              <>
                Mapa de colores:{" "}
                <span className="font-semibold text-foreground">sin registrar</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-foreground">{resumen.hilos}</span>{" "}
                {resumen.hilos === 1 ? "hilo" : "hilos"} en el mapa de colores
              </>
            )}
          </li>
          <li>
            <span className="font-semibold text-foreground">{resumen.piezas}</span>{" "}
            {resumen.piezas === 1 ? "pieza" : "piezas"} · total{" "}
            <span className="font-semibold text-foreground tabular-nums">{resumen.total}</span>
          </li>
        </ul>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-foreground">{consentimiento.texto}</p>

      {/* LA CASILLA. Un solo tap, suyo, que no hace nada más que aceptar. */}
      <label
        htmlFor={idCasilla}
        className={`touch mt-3 flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 ${
          aceptado ? "border-success bg-success/10" : "border-border bg-card"
        } ${deshabilitado ? "pointer-events-none opacity-50" : ""}`}
      >
        <input
          id={idCasilla}
          type="checkbox"
          data-testid="consentimiento-casilla"
          checked={aceptado}
          disabled={deshabilitado}
          onChange={(ev) =>
            onAceptar(ev.target.checked ? consentimientoAceptado(consentimiento) : null)
          }
          className="size-6 shrink-0 accent-[var(--azure)]"
        />
        <span className="text-sm leading-snug font-semibold text-foreground">
          El cliente leyó lo de arriba y acepta firmar este pedido de forma electrónica
        </span>
      </label>

      {/* Lo que el cliente firma, con su número para cotejar. */}
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        Se firma la vista del bordado que está en pantalla
        {huellaPreview ? (
          <>
            {" "}
            (huella <span className="font-mono tabular-nums">{huellaPreview}</span>)
          </>
        ) : null}
        , su posición, su medida, los hilos y las cantidades.{" "}
        {/* HUECO DECLARADO, dicho para mostrador (auditoría B11). La huella del
         * simulador vale `SIN_SIMULADOR` en la evidencia y en el papel; aquí se
         * dice en palabras qué significa. */}
        <span className="text-warning-foreground">
          La simulación sobre la tela todavía no existe: queda pendiente.
        </span>
      </p>

      {/* SOBRE EL TRAZO y la nota del abogado. Sin caja (5.2 compacta, 21-oct)
       * los pinta `SeccionFirma` al pie, junto a la línea de estado de la firma:
       * discretos, pero siempre ahí. */}
      {!sinCaja && <AvisoDelTrazo />}
    </section>
  );
}

/** «Sobre tu firma» (plegado) y la nota de texto provisional. Va plegado porque
 *  no es lo que se decide aquí, pero está a un toque y se imprime completo con
 *  el pedido. `enRenglon`: los dos en una fila discreta (pie de 5.2). */
export function AvisoDelTrazo({ enRenglon = false }: { enRenglon?: boolean }) {
  const [verAviso, setVerAviso] = useState(false);
  const consentimiento = textoLegal("consentimiento");
  const avisoTrazo = textoLegal("aviso-trazo-biometrico");
  return (
    <>
      <div className={enRenglon ? "flex flex-wrap items-center justify-between gap-x-4" : ""}>
        <button
          type="button"
          onClick={() => setVerAviso((v) => !v)}
          aria-expanded={verAviso}
          className={`flex min-h-11 items-center gap-1 text-xs font-bold text-primary ${enRenglon ? "" : "mt-2"}`}
        >
          {avisoTrazo.titulo}
          <ChevronDown className={`size-3.5 ${verAviso ? "rotate-180" : ""}`} />
        </button>

        {/* DISCRETO, PERO DICHO. Mientras un abogado no haya revisado el texto, no
         * se presenta como aprobado. Ni en rojo de alarma delante del cliente, ni
         * escondido: una línea, siempre visible. */}
        {(!consentimiento.revisado || !avisoTrazo.revisado) && (
          <p
            className={`text-[10px] leading-snug text-warning-foreground ${
              enRenglon ? "" : "mt-2 border-t border-border pt-2"
            }`}
          >
            {PENDIENTE_DE_ABOGADO} Versión {consentimiento.version}.
          </p>
        )}
      </div>
      {verAviso && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">{avisoTrazo.texto}</p>
      )}
    </>
  );
}
