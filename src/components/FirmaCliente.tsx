import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useLlaveDeCambio } from "@/lib/motion";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { esTrazoDeFirma } from "@/lib/evidencia-preview";

type Props = {
  onFirma: (dataUrl: string | null) => void;
};

export function FirmaCliente({ onFirma }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  /* Cuánto se ha trazado desde el último borrado: un toque sin moverse no
   * es firma (`esTrazoDeFirma`). */
  const trazo = useRef({ puntos: 0, recorridoPx: 0, ultimo: { x: 0, y: 0 } });
  const [tieneTrazo, setTieneTrazo] = useState(false);
  /* Firmada != tieneTrazo: tieneTrazo se prende con el primer trazo, firmada
   * solo al soltar el dedo, que es cuando el pedido de verdad queda firmado. */
  const [firmada, setFirmada] = useState(false);
  // El acuse debe re-brincar cada vez que se vuelve a firmar tras borrar, no
  // quedarse pegado en su primera animación: por eso lleva llave de cambio.
  const llaveAcuse = useLlaveDeCambio(firmada);
  /* BORRAR UNA FIRMA HECHA PREGUNTA (Diego, 2026-10-16): el cliente tendría
   * que volver a firmar. Con el recuadro vacío no hay nada que preguntar. */
  const [borrando, setBorrando] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1a2b";
  }, []);

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    trazo.current.ultimo = { x, y };
    dibujando.current = true;
    // La línea guía ya cumplió su trabajo en cuanto el dedo toca: se retira
    // de inmediato, no hasta que se suelte el trazo.
    if (!tieneTrazo) setTieneTrazo(true);
  };

  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    const t = trazo.current;
    t.recorridoPx += Math.hypot(x - t.ultimo.x, y - t.ultimo.y);
    t.puntos += 1;
    t.ultimo = { x, y };
  };

  const terminar = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    /* Un roce sin trazo no firma: si todavía no hay firma, el recuadro vuelve
     * a pedirla; si ya la había, se queda como estaba. */
    if (!esTrazoDeFirma(trazo.current.puntos, trazo.current.recorridoPx)) {
      if (!firmada) setTieneTrazo(false);
      return;
    }
    setFirmada(true);
    onFirma(canvas.toDataURL("image/png"));
  };

  const limpiar = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    trazo.current = { puntos: 0, recorridoPx: 0, ultimo: { x: 0, y: 0 } };
    setTieneTrazo(false);
    setFirmada(false);
    onFirma(null);
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-brand-50 shadow-[var(--tela-sombra-1)]">
        <canvas
          ref={canvasRef}
          data-testid="lienzo-firma"
          className="h-56 w-full touch-none"
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={terminar}
          onPointerLeave={terminar}
          onPointerCancel={terminar}
        />
        {!tieneTrazo && (
          <>
            <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-semibold text-muted-foreground">
              Firme aquí con el dedo
            </span>
            {/* Un recuadro vacío no invita a nadie: esta línea se dibuja
             * sola al aparecer y marca dónde y cómo se firma. */}
            <svg
              aria-hidden
              viewBox="0 0 300 60"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-x-6 top-[68%] h-10 -translate-y-1/2 opacity-30"
            >
              <path
                d="M6 44c26-30 44 6 66-8s30-26 52-14 30 30 54 16 34-30 56-22"
                fill="none"
                stroke="var(--muted-foreground)"
                strokeWidth={3}
                strokeLinecap="round"
                className="draw-stroke-slow"
                style={{ ["--largo" as string]: "300" }}
              />
            </svg>
          </>
        )}
        {/* Acuse claro al terminar de firmar, dentro del propio recuadro:
         * nada de modal de "gracias por firmar" que interrumpa el cierre. */}
        {firmada && (
          <span
            key={llaveAcuse}
            className="pop-in pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-bold text-success"
          >
            <Check className="size-3.5" strokeWidth={3} />
            Firma registrada
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => (tieneTrazo ? setBorrando(true) : limpiar())}
        className="touch rounded-full border border-border px-5 text-sm font-semibold text-muted-foreground"
      >
        Borrar firma
      </button>
      {borrando && (
        <ConfirmarAccion
          titulo="¿Borrar la firma? El cliente tendrá que volver a firmar."
          seguro="Conservar la firma"
          destruir="Borrar firma"
          onCancelar={() => setBorrando(false)}
          onConfirmar={() => {
            setBorrando(false);
            limpiar();
          }}
        />
      )}
    </div>
  );
}
