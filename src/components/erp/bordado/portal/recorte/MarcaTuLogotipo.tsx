/* «MARCA TU LOGOTIPO» · la etapa antes del escáner (Diego, 2026-10-07).
 *
 * La foto se ve completa con un recuadro ajustable. Arranca en toda la imagen
 * y, cuando llega la sugerencia del detector (`sugerirCaja`), se acomoda a
 * ella SALVO que la persona ya lo haya tocado. Nada corre hasta «Procesar este
 * logotipo» o «Usar toda la imagen». Las dos mandan al pipeline la FOTO
 * COMPLETA (mide mejor, bitácora I12/I13); el recuadro viaja como evidencia.
 * Ver `src/lib/recorte-manual.ts`. */
import { useEffect, useRef, useState } from "react";
import { Crop, Maximize } from "lucide-react";
import { arrastrar, cajaCompleta, sugerirCaja, type Asa, type Caja } from "@/lib/recorte-manual";
import "../automatico/automatico.css";
import "./recorte.css";

export type Props = {
  src: string;
  nombre?: string | undefined;
  /** La caja guardada («Volver a marcar»): manda sobre la sugerencia. */
  cajaGuardada?: Caja | null;
  /** «Procesar»: la caja (px de la original), la imagen que entra al pipeline
   *  (siempre la completa, `src`) y el tamaño de esa imagen. */
  onProcesar: (caja: Caja, entrada: string, tam: { ancho: number; alto: number }) => void;
};

const ASAS: Exclude<Asa, "mover">[] = ["no", "n", "ne", "e", "se", "s", "so", "o"];

export function MarcaTuLogotipo({ src, nombre, cajaGuardada, onProcesar }: Props) {
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  const [caja, setCaja] = useState<Caja | null>(cajaGuardada ?? null);
  const [sugerida, setSugerida] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const tocado = useRef(cajaGuardada != null);
  const marco = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ asa: Asa; x: number; y: number; inicio: Caja } | null>(null);

  useEffect(() => {
    let vivo = true;
    const img = new Image();
    img.onload = () => {
      if (!vivo) return;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      setTam({ w, h });
      setCaja((c) => c ?? cajaCompleta(w, h));
      if (tocado.current) return;
      void sugerirCaja(src, w, h)
        .then((s) => {
          if (!vivo || !s || tocado.current) return;
          setCaja(s);
          setSugerida(true);
        })
        .catch(() => {});
    };
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);

  /** px de pantalla → px de la original. */
  const escala = () => {
    const r = marco.current?.getBoundingClientRect();
    return r && tam ? tam.w / r.width : 1;
  };

  function empezar(asa: Asa, e: React.PointerEvent) {
    if (!caja) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    tocado.current = true;
    arrastre.current = { asa, x: e.clientX, y: e.clientY, inicio: caja };
  }
  function mover(e: React.PointerEvent) {
    const a = arrastre.current;
    if (!a || !tam) return;
    const k = escala();
    setCaja(arrastrar(a.inicio, a.asa, (e.clientX - a.x) * k, (e.clientY - a.y) * k, tam.w, tam.h));
  }
  function soltar() {
    arrastre.current = null;
  }

  function teclas(e: React.KeyboardEvent) {
    if (!caja || !tam) return;
    const paso = Math.max(1, Math.round(Math.max(tam.w, tam.h) * 0.01));
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    const v = d[e.key];
    if (!v) return;
    e.preventDefault();
    tocado.current = true;
    setCaja(arrastrar(caja, e.shiftKey ? "se" : "mover", v[0], v[1], tam.w, tam.h));
  }

  function procesar(c: Caja) {
    if (!tam) return;
    setTrabajando(true);
    try {
      onProcesar(c, src, { ancho: tam.w, alto: tam.h });
    } finally {
      setTrabajando(false);
    }
  }

  const pct = (n: number, de: number) => `${(n / de) * 100}%`;

  return (
    <section
      className="rm-etapa"
      role="region"
      aria-label="Marca tu logotipo"
      data-testid="marca-tu-logotipo"
    >
      <header className="rm-cabeza">
        <h2 className="rm-titulo">Marca tu logotipo</h2>
        <p className="rm-sub">
          Ajusta el recuadro sobre el logotipo{nombre ? ` de «${nombre}»` : ""}. Se procesa la foto
          completa y te avisamos si el recuadro corta el logotipo.
        </p>
      </header>

      <div className="rm-lienzo">
        <div
          ref={marco}
          className="rm-marco"
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <img
            src={src}
            alt="La imagen completa que subiste"
            className="rm-foto"
            draggable={false}
          />
          {tam && caja && (
            <div
              className={`rm-caja${sugerida ? " rm-caja--sugerida" : ""}`}
              data-testid="recorte-caja"
              data-caja={`${caja.x},${caja.y},${caja.ancho},${caja.alto}`}
              role="slider"
              tabIndex={0}
              aria-label="Recuadro del logotipo. Flechas lo mueven; Shift y flechas cambian su tamaño."
              aria-valuetext={`x ${caja.x}, y ${caja.y}, ${caja.ancho} por ${caja.alto} píxeles`}
              aria-valuenow={caja.ancho}
              style={{
                left: pct(caja.x, tam.w),
                top: pct(caja.y, tam.h),
                width: pct(caja.ancho, tam.w),
                height: pct(caja.alto, tam.h),
              }}
              onPointerDown={(e) => empezar("mover", e)}
              onKeyDown={teclas}
            >
              {ASAS.map((a) => (
                <span
                  key={a}
                  className={`rm-asa rm-asa--${a}`}
                  data-testid={`recorte-asa-${a}`}
                  aria-hidden="true"
                  onPointerDown={(e) => empezar(a, e)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rm-acciones">
        <button
          type="button"
          className="br-otra"
          data-testid="recorte-procesar"
          disabled={!caja || trabajando}
          onClick={() => caja && procesar(caja)}
        >
          <Crop aria-hidden="true" size={22} />
          Procesar este logotipo
        </button>
        <button
          type="button"
          className="br-corregir"
          data-testid="recorte-toda"
          disabled={!tam || trabajando}
          onClick={() => tam && procesar(cajaCompleta(tam.w, tam.h))}
        >
          <Maximize aria-hidden="true" size={20} />
          Usar toda la imagen
        </button>
      </div>
    </section>
  );
}
