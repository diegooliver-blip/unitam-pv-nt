/* PARADA 1 · «ENCONTRÉ TU LOGO AQUÍ»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUÉ ESTA ES LA PRIMERA PANTALLA Y NO OTRA. Casi todo lo que sale mal más
 * adelante —un vector con media foto adentro, una medida inflada por una sombra
 * en la esquina, un mapa de hilos con el color de la mesa— empieza aquí, en un
 * recorte que nadie miró. Y mirarlo cuesta un toque.
 *
 * Por eso el rectángulo YA VIENE PUESTO sobre la foto, del tamaño que el
 * sistema propone, y confirmarlo es un solo toque. Quien quiera moverlo, lo
 * mueve: se arrastra el cuadro o cualquiera de sus cuatro esquinas. Si lo
 * mueve, eso se guarda como corrección —es el dato con el que algún día se
 * sabrá cuánto acierta la detección—; si no lo mueve, no se guarda nada.
 *
 * LO QUE NO HACE. No aplica el recorte solo, ni siquiera cuando la confianza
 * sale en 98 %. La caja confirmada por una persona es lo que `ArteVectorial`
 * llama `deteccion.confirmadaPorPersona`, y sin ese `true` el resto del portal
 * no avanza.
 */

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Check, Crop, Undo2 } from "lucide-react";
import { BotonGrande, MarcaDePropuesta, Rotulo, Titulo } from "./piezas";
import { BLANCO_DE_TOQUE } from "./estilos";
import type { CajaPx, Deteccion } from "./propuesta";

/** El lado mínimo de la caja, en píxeles de la imagen. Por debajo de esto no
 *  hay logotipo que recortar y sí hay dedos que se resbalan. */
const MINIMO_PX = 16;

type Asa = "mover" | "ni" | "ne" | "si" | "se";

export function EncontreTuLogo({
  src,
  ancho,
  alto,
  deteccion,
  caja,
  alMover,
  alConfirmar,
  alDeshacer,
  movida,
}: {
  src: string;
  ancho: number;
  alto: number;
  deteccion: Deteccion;
  caja: CajaPx;
  alMover: (c: CajaPx) => void;
  alConfirmar: () => void;
  alDeshacer: () => void;
  movida: boolean;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const [lienzo, setLienzo] = useState({ w: 0, h: 0 });

  /* La imagen se dibuja con `object-contain`, así que el rectángulo tiene que
   * medirse contra el ÁREA PINTADA y no contra el contenedor: con una foto
   * apaisada dentro de un marco cuadrado, la diferencia son las barras de
   * arriba y abajo, y el cuadro caería desplazado. */
  useLayoutEffect(() => {
    const el = marco.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const escala = Math.min(r.width / ancho, r.height / alto);
      setLienzo({ w: ancho * escala, h: alto * escala });
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [ancho, alto]);

  const arrastre = useRef<{ asa: Asa; x: number; y: number; caja: CajaPx } | null>(null);

  const alBajar = useCallback(
    (asa: Asa) => (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      arrastre.current = { asa, x: e.clientX, y: e.clientY, caja };
    },
    [caja],
  );

  const alMoverPuntero = useCallback(
    (e: React.PointerEvent) => {
      const a = arrastre.current;
      if (!a || lienzo.w === 0) return;
      const escala = ancho / lienzo.w;
      const dx = (e.clientX - a.x) * escala;
      const dy = (e.clientY - a.y) * escala;

      let { x, y, w, h } = a.caja;
      if (a.asa === "mover") {
        x = Math.max(0, Math.min(ancho - w, x + dx));
        y = Math.max(0, Math.min(alto - h, y + dy));
      } else {
        const izq = a.asa === "ni" || a.asa === "si";
        const arr = a.asa === "ni" || a.asa === "ne";
        if (izq) {
          const nx = Math.max(0, Math.min(x + w - MINIMO_PX, x + dx));
          w += x - nx;
          x = nx;
        } else {
          w = Math.max(MINIMO_PX, Math.min(ancho - x, w + dx));
        }
        if (arr) {
          const ny = Math.max(0, Math.min(y + h - MINIMO_PX, y + dy));
          h += y - ny;
          y = ny;
        } else {
          h = Math.max(MINIMO_PX, Math.min(alto - y, h + dy));
        }
      }
      alMover({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
    },
    [alMover, ancho, alto, lienzo.w],
  );

  const alSoltar = useCallback(() => {
    arrastre.current = null;
  }, []);

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return (
    <section data-testid="parada-recorte" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>Encontré tu logotipo aquí</Titulo>
        <MarcaDePropuesta confianza={deteccion.confianza} />
      </header>

      <p className="text-[13px] leading-snug text-muted-foreground" data-testid="etiqueta-recorte">
        {deteccion.etiqueta} Si el cuadro no está donde debe, muévalo o jale una esquina; si está
        bien, confirme.
      </p>

      <div
        ref={marco}
        className="relative grid aspect-[4/3] w-full touch-none place-items-center overflow-hidden rounded-2xl border border-border bg-secondary select-none"
        onPointerMove={alMoverPuntero}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
      >
        <div className="relative" style={{ width: lienzo.w, height: lienzo.h }}>
          <img
            src={src}
            alt="El logotipo como llegó, completo"
            data-testid="foto-original"
            className="absolute inset-0 size-full object-fill"
            draggable={false}
          />

          {/* LO DE AFUERA SE APAGA, NO SE TAPA. Cuatro franjas oscuras alrededor
           * del cuadro: se sigue viendo qué queda fuera —que es justo lo que
           * hay que juzgar— pero la mirada cae en el recorte. */}
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background: "color-mix(in oklab, var(--foreground) 55%, transparent)",
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${pct(caja.x, ancho)} ${pct(caja.y, alto)}, ${pct(caja.x, ancho)} ${pct(caja.y + caja.h, alto)}, ${pct(caja.x + caja.w, ancho)} ${pct(caja.y + caja.h, alto)}, ${pct(caja.x + caja.w, ancho)} ${pct(caja.y, alto)}, ${pct(caja.x, ancho)} ${pct(caja.y, alto)})`,
            }}
          />

          <div
            data-testid="caja-del-recorte"
            data-caja={`${caja.x},${caja.y},${caja.w},${caja.h}`}
            onPointerDown={alBajar("mover")}
            className="absolute cursor-move border-2 border-azure"
            style={{
              left: pct(caja.x, ancho),
              top: pct(caja.y, alto),
              width: pct(caja.w, ancho),
              height: pct(caja.h, alto),
            }}
          >
            {(["ni", "ne", "si", "se"] as const).map((asa) => (
              <button
                key={asa}
                type="button"
                aria-label={`Jalar la esquina ${asa}`}
                data-testid={`asa-${asa}`}
                onPointerDown={alBajar(asa)}
                className={`absolute ${BLANCO_DE_TOQUE} grid place-items-center`}
                style={{
                  left: asa === "ni" || asa === "si" ? "-22px" : undefined,
                  right: asa === "ne" || asa === "se" ? "-22px" : undefined,
                  top: asa === "ni" || asa === "ne" ? "-22px" : undefined,
                  bottom: asa === "si" || asa === "se" ? "-22px" : undefined,
                }}
              >
                <span className="size-4 rounded-full border-2 border-azure bg-card" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <BotonGrande onClick={alConfirmar} testid="confirmar-recorte">
          <Check className="size-5" aria-hidden />
          Sí, es este
        </BotonGrande>
        {movida && (
          <BotonGrande onClick={alDeshacer} tono="segundo" testid="deshacer-recorte">
            <Undo2 className="size-4" aria-hidden />
            Volver a la propuesta
          </BotonGrande>
        )}
        <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[12px] font-bold tabular-nums text-muted-foreground">
          <Crop className="size-3.5" aria-hidden />
          {caja.w} × {caja.h} px
        </span>
      </div>

      {deteccion.dudas.length > 0 && (
        <div className="rounded-2xl border border-warning/60 bg-card p-3">
          <Rotulo>Lo que no cuadró</Rotulo>
          <ul className="mt-1.5 space-y-1" data-testid="dudas-del-recorte">
            {deteccion.dudas.map((d) => (
              <li key={d.id} className="text-[12px] leading-snug text-foreground">
                {d.que}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
