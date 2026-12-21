import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Undo2 } from "lucide-react";
import { useLlaveDeCambio } from "@/lib/motion";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import {
  aLienzo,
  borrarCuaderno,
  cancelarTrazo,
  cuadernoEsFirma,
  cuadernoVacio,
  deshacerEnCuaderno,
  empezarTrazo,
  seguirTrazo,
  soltarTrazo,
  type Caja,
  type Cuaderno,
  type TrazoDeFirma,
} from "@/lib/firma-trazos";

type Props = {
  /** Sale lo mismo de siempre: el PNG del trazo (data URL) o `null`.
   *  - con PNG: UNA vez, al tocar «Listo» con una firma de verdad. Si devuelve
   *    `false` (o una promesa de `false`) la firma no se dio por buena y el
   *    recuadro sigue abierto para reintentar;
   *  - con `null`: al borrar una firma que ya se había dado por buena. */
  onFirma: (dataUrl: string | null) => void | boolean | Promise<void | boolean>;
  /** La firma que el pedido tiene ahora. Si el recuadro se monta con una ya
   *  hecha, la enseña; si el pedido la tira, el recuadro se vacía. */
  firma?: string | null;
};

/* LA FIRMA ES DE VARIOS TRAZOS (sucursal, 2026-12-21 · comentario 10).
 *
 * Levantar el dedo NUNCA termina la firma: el cliente escribe su nombre, sube
 * el dedo, pone la rúbrica, el punto. La firma existe cuando se toca «Listo».
 * Los trazos viven en un ref (`firma-trazos.ts`), normalizados, y el lienzo se
 * redibuja desde ahí: deshacer el último, girar la tablet o cambiar el zoom no
 * borran ni deforman. Un solo dedo traza: la palma y el segundo dedo se
 * ignoran, y un toque cancelado por el sistema no cuenta. */

const GROSOR = 3;
const TINTA = "#0b1a2b";

export function FirmaCliente({ onFirma, firma = null }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cuaderno = useRef<Cuaderno>(cuadernoVacio());
  /* El tamaño del lienzo en px de CSS, medido por el observador: no se vuelve
   * a medir en cada punto. */
  const caja = useRef<Caja>({ ancho: 0, alto: 0 });
  /* La firma con la que se montó el recuadro (volver al paso ya firmado). */
  const imagen = useRef<HTMLImageElement | null>(null);

  /* Sólo lo que cambia botones y letreros; nunca un setState por punto. */
  const [hayTinta, setHayTinta] = useState(firma !== null);
  const [trazos, setTrazos] = useState(0);
  const [confirmada, setConfirmada] = useState(firma !== null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // El acuse re-brinca cada vez que se vuelve a firmar tras borrar.
  const llaveAcuse = useLlaveDeCambio(confirmada);
  /* BORRAR UNA FIRMA HECHA PREGUNTA (Diego, 2026-10-16): el cliente tendría
   * que volver a firmar. Con trazos sin confirmar no hay nada que preguntar. */
  const [borrando, setBorrando] = useState(false);

  const pluma = (ctx: CanvasRenderingContext2D) => {
    ctx.lineWidth = GROSOR;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = TINTA;
    ctx.fillStyle = TINTA;
  };

  const pintarTrazo = (ctx: CanvasRenderingContext2D, t: TrazoDeFirma, base: Caja) => {
    if (t.length === 0) return;
    const p0 = aLienzo(t[0]!, base, caja.current);
    ctx.beginPath();
    if (t.length === 1) {
      // El punto de una i: un toque suelto también deja tinta.
      ctx.arc(p0.x, p0.y, GROSOR / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < t.length; i += 1) {
      const p = aLienzo(t[i]!, base, caja.current);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  };

  /** Todo el lienzo, desde los trazos guardados. */
  const redibujar = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.beginPath();
    pluma(ctx);
    const c = cuaderno.current;
    const img = imagen.current;
    if (img && c.trazos.length === 0 && !c.enCurso) {
      // Sin deformar: cabe entera y centrada.
      const e = Math.min(caja.current.ancho / img.width, caja.current.alto / img.height);
      const w = img.width * e;
      const h = img.height * e;
      ctx.drawImage(img, (caja.current.ancho - w) / 2, (caja.current.alto - h) / 2, w, h);
    }
    if (!c.base) return;
    for (const t of c.trazos) pintarTrazo(ctx, t, c.base);
    if (c.enCurso) pintarTrazo(ctx, c.enCurso, c.base);
  }, []);

  /** Mide el lienzo y lo redibuja. Corre al montar, cuando cambia de tamaño
   *  (girar la tablet) y cuando cambia la densidad de píxeles (zoom, otra
   *  pantalla). Cambiar `canvas.width` borra el lienzo: por eso se redibuja. */
  const ajustar = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * ratio);
    const h = Math.round(rect.height * ratio);
    caja.current = { ancho: rect.width, alto: rect.height };
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(w / rect.width, 0, 0, h / rect.height, 0, 0);
    redibujar();
  }, [redibujar]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    ajustar();
    const observador =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => ajustar());
    observador?.observe(canvas);
    window.addEventListener("resize", ajustar);
    window.addEventListener("orientationchange", ajustar);
    /* El devicePixelRatio no avisa por `resize` en todos los casos: se escucha
     * la consulta de la densidad actual y se vuelve a armar con la nueva. */
    let media: MediaQueryList | null = null;
    const alCambiarDensidad = () => {
      ajustar();
      escucharDensidad();
    };
    function escucharDensidad() {
      media?.removeEventListener("change", alCambiarDensidad);
      media =
        typeof window.matchMedia === "function"
          ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
          : null;
      media?.addEventListener("change", alCambiarDensidad);
    }
    escucharDensidad();
    return () => {
      observador?.disconnect();
      window.removeEventListener("resize", ajustar);
      window.removeEventListener("orientationchange", ajustar);
      media?.removeEventListener("change", alCambiarDensidad);
    };
  }, [ajustar]);

  /* Se montó con el pedido ya firmado (se volvió a este paso): se enseña esa
   * firma, que es la que vale. Sólo al montar. */
  const firmaAlMontar = useRef(firma);
  useEffect(() => {
    const src = firmaAlMontar.current;
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      imagen.current = img;
      redibujar();
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [redibujar]);

  /** Lienzo, trazos, contadores y estado, en un paso. Cuantas veces sea. */
  const vaciar = useCallback(() => {
    borrarCuaderno(cuaderno.current);
    imagen.current = null;
    redibujar();
    setHayTinta(false);
    setTrazos(0);
    setConfirmada(false);
    setAviso(null);
  }, [redibujar]);

  /* EL PEDIDO TIRÓ LA FIRMA (cambió algo de lo firmado) con el recuadro
   * abierto: lo trazado ya no es la firma de nada. Se vacía para firmar otra
   * vez; el aviso de por qué lo da la sección. */
  const firmaAntes = useRef(firma);
  useEffect(() => {
    const habia = firmaAntes.current !== null;
    firmaAntes.current = firma;
    if (habia && firma === null) vaciar();
  }, [firma, vaciar]);

  const punto = (e: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (confirmada || guardando) return;
    if (caja.current.ancho <= 0) ajustar();
    if (!empezarTrazo(cuaderno.current, e, punto(e), caja.current)) return;
    /* La captura puede fallar (puntero que ya no existe): firmar no depende
     * de ella, sólo evita perder el trazo al salirse del recuadro. */
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
    const ctx = canvasRef.current?.getContext("2d");
    const c = cuaderno.current;
    if (ctx && c.base && c.enCurso) pintarTrazo(ctx, c.enCurso, c.base);
    // La línea guía se retira en cuanto el dedo toca.
    if (!hayTinta) setHayTinta(true);
    if (aviso) setAviso(null);
  };

  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = cuaderno.current;
    if (c.activo !== e.pointerId || !c.enCurso || !c.base) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    /* Todos los puntos que el sistema juntó entre dos cuadros: el trazo sale
     * fluido aunque el dedo vaya rápido. */
    const nativo = e.nativeEvent;
    const juntos =
      typeof nativo.getCoalescedEvents === "function" ? nativo.getCoalescedEvents() : [];
    const eventos = juntos.length > 0 ? juntos : [nativo];
    let desde = aLienzo(c.enCurso[c.enCurso.length - 1]!, c.base, caja.current);
    ctx.beginPath();
    ctx.moveTo(desde.x, desde.y);
    for (const ev of eventos) {
      const p = seguirTrazo(c, e.pointerId, punto(ev), caja.current);
      if (!p) continue;
      desde = aLienzo(p, c.base, caja.current);
      ctx.lineTo(desde.x, desde.y);
    }
    ctx.stroke();
  };

  /** El dedo se levantó: el trazo se guarda. La firma NO termina aquí. */
  const soltar = (pointerId: number) => {
    if (!soltarTrazo(cuaderno.current, pointerId)) return;
    setTrazos(cuaderno.current.trazos.length);
  };

  /** El sistema canceló el toque: el trazo en curso se descarta. */
  const cancelar = (pointerId: number) => {
    if (!cancelarTrazo(cuaderno.current, pointerId)) return;
    if (cuaderno.current.trazos.length === 0) cuaderno.current.base = null;
    redibujar();
    setHayTinta(cuaderno.current.trazos.length > 0);
  };

  /** Salir del recuadro sólo cierra el trazo si no se tiene la captura (con
   *  ella, el dedo sigue trazando afuera y `pointerup` llega aquí). */
  const salir = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cuaderno.current.activo !== e.pointerId) return;
    let capturado = false;
    try {
      capturado = e.currentTarget.hasPointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
    if (!capturado) soltar(e.pointerId);
  };

  const deshacer = () => {
    if (confirmada || guardando) return;
    deshacerEnCuaderno(cuaderno.current);
    redibujar();
    setTrazos(cuaderno.current.trazos.length);
    setHayTinta(cuaderno.current.trazos.length > 0);
    setAviso(null);
  };

  const borrar = () => {
    const habiaFirma = confirmada;
    vaciar();
    /* Borrar después de «Listo» invalida la firma del pedido. */
    if (habiaFirma) void onFirma(null);
  };

  const listo = async () => {
    if (confirmada || guardando) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!cuadernoEsFirma(cuaderno.current)) {
      setAviso(
        trazos === 0
          ? "Todavía no hay firma. El cliente firma en el recuadro y después se toca «Listo»."
          : "La firma quedó muy corta. Pide al cliente que firme completo y toca «Listo».",
      );
      return;
    }
    redibujar();
    setGuardando(true);
    let quedo = true;
    try {
      quedo = (await onFirma(canvas.toDataURL("image/png"))) !== false;
    } catch {
      quedo = false;
    }
    setGuardando(false);
    if (quedo) {
      setConfirmada(true);
      setAviso(null);
    } else {
      setAviso("No se pudo registrar la firma. Toca «Listo» otra vez.");
    }
  };

  return (
    <div className="space-y-3" data-testid="firma-pad" data-trazos={trazos}>
      <div className="relative overflow-hidden rounded-2xl border border-border bg-brand-50 shadow-[var(--tela-sombra-1)]">
        <canvas
          ref={canvasRef}
          data-testid="lienzo-firma"
          data-firmada={confirmada ? "" : undefined}
          className="h-56 w-full touch-none"
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={(e) => soltar(e.pointerId)}
          onPointerCancel={(e) => cancelar(e.pointerId)}
          onLostPointerCapture={(e) => soltar(e.pointerId)}
          onPointerLeave={salir}
        />
        {!hayTinta && (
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
        {/* Acuse claro al dar la firma por buena, dentro del propio recuadro:
         * nada de modal de "gracias por firmar" que interrumpa el cierre. */}
        {confirmada && (
          <span
            key={llaveAcuse}
            data-testid="firma-registrada"
            className="pop-in pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-[11px] font-bold text-success"
          >
            <Check className="size-3.5" strokeWidth={3} />
            Firma registrada
          </span>
        )}
        {aviso && (
          <p
            role="status"
            data-testid="firma-aviso"
            className="pointer-events-none absolute inset-x-2.5 bottom-2.5 rounded-xl border border-warning/60 bg-card px-3 py-1.5 text-center text-xs font-semibold text-foreground"
          >
            {aviso}
          </p>
        )}
      </div>
      {/* UN SOLO RENGLÓN, del alto de siempre (min-h-11 = 44 px): borrar y
       * deshacer a la izquierda, «Listo» a la derecha. Nada se mueve al firmar. */}
      <div className="flex min-h-11 items-center gap-2">
        <button
          type="button"
          data-testid="firma-borrar"
          onClick={() => (confirmada ? setBorrando(true) : borrar())}
          className="touch min-h-11 rounded-full border border-border px-5 text-sm font-semibold text-muted-foreground"
        >
          Borrar firma
        </button>
        {!confirmada && (
          <button
            type="button"
            data-testid="firma-deshacer"
            disabled={trazos === 0 || guardando}
            onClick={deshacer}
            className="touch inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-5 text-sm font-semibold text-muted-foreground disabled:opacity-40"
          >
            <Undo2 className="size-4" />
            Deshacer último trazo
          </button>
        )}
        {!confirmada && (
          <button
            type="button"
            data-testid="firma-lista"
            disabled={guardando}
            onClick={() => void listo()}
            className="touch press ml-auto inline-flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-xl bg-navy px-6 text-base font-bold text-white disabled:opacity-40"
          >
            <Check className="size-5" strokeWidth={3} />
            {guardando ? "Guardando…" : "Listo"}
          </button>
        )}
      </div>
      {borrando && (
        <ConfirmarAccion
          titulo="¿Borrar la firma? El cliente tendrá que volver a firmar."
          seguro="Conservar la firma"
          destruir="Borrar firma"
          onCancelar={() => setBorrando(false)}
          onConfirmar={() => {
            setBorrando(false);
            borrar();
          }}
        />
      )}
    </div>
  );
}
