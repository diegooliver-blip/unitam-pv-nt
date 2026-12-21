import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import {
  arrastrarCaja,
  cajaCompleta,
  cajaDeLaTintaDe,
  cargarImagen,
  type Asa,
  type CajaPx,
} from "@/lib/recorte-del-logotipo";
import { usePedido } from "@/lib/pedido-erp";
import { GuardarCambios } from "@/components/GuardarCambios";
import { marcarRecorteAbierto } from "@/lib/pasos-del-logo";
import { huellaCorta } from "@/lib/personalizacion/grupos-de-piezas";

/* LA HERRAMIENTA DE RECORTE (Diego, 2026-11-30: «solo permíteles RECORTAR la
 * imagen»). Lo único que se le puede hacer al logotipo en la plataforma: un
 * rectángulo con cuatro esquinas y cuatro lados que se arrastran (asas de
 * 44 px), que se mueve entero, de relación libre, con la cuadrícula de tercios
 * mientras se arrastra. Sin girar, sin luz, sin filtros.
 *
 * Abre sobre la imagen de ANTES del último recorte (`src`) con el último
 * rectángulo puesto; la primera vez, con la caja de la tinta que encontró
 * (`cajaDeLaTintaDe`). «Aplicar recorte» entrega la caja en px de la imagen;
 * quien la usa hornea el PNG y lo guarda en el pedido. */

const ASAS: Exclude<Asa, "mover">[] = ["no", "n", "ne", "e", "se", "s", "so", "o"];

export function RecorteDelLogotipo({
  src,
  cajaGuardada,
  aplicando,
  error,
  onAplicar,
  onCancelar,
}: {
  /** La imagen que se recorta: la de antes de cualquier recorte. */
  src: string;
  /** El último rectángulo aplicado (px de `src`), si lo hay. */
  cajaGuardada: CajaPx | null;
  aplicando: boolean;
  error: string | null;
  onAplicar: (caja: CajaPx) => void;
  onCancelar: () => void;
}) {
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  const [inicial, setInicial] = useState<CajaPx | null>(cajaGuardada);
  /* EL RECORTE SIN APLICAR NO SE PIERDE (C38, 2026-12-21): el rectángulo a
   * medias vive en el borrador del pedido, por imagen; salir, volver o
   * recargar lo encuentra donde se dejó. «Cancelar» y «Aplicar» lo sueltan. */
  const { borradorDeEstudio, setBorradorDeEstudio } = usePedido();
  const claveDelBorrador = `recorte:${huellaCorta(src)}`;
  const [aMedias] = useState<CajaPx | null>(() => {
    const c = borradorDeEstudio<CajaPx>(claveDelBorrador);
    return c && typeof c === "object" ? c : null;
  });
  const [caja, setCaja] = useState<CajaPx | null>(aMedias ?? cajaGuardada);
  const [arrastrando, setArrastrando] = useState(false);
  useEffect(() => {
    if (arrastrando || !caja || !inicial) return;
    setBorradorDeEstudio(
      claveDelBorrador,
      JSON.stringify(caja) === JSON.stringify(inicial) ? undefined : caja,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al soltar o cambiar la caja
  }, [caja, arrastrando, inicial]);
  /* La barra de pasos dice «Recortar» mientras esto está abierto. */
  useEffect(() => {
    marcarRecorteAbierto(true);
    return () => marcarRecorteAbierto(false);
  }, []);
  const soltarBorrador = () => setBorradorDeEstudio(claveDelBorrador, undefined);
  const marco = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ asa: Asa; x: number; y: number; inicio: CajaPx } | null>(null);

  useEffect(() => {
    let vivo = true;
    void cargarImagen(src)
      .then((img) => {
        if (!vivo) return;
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        setTam({ w, h });
        if (cajaGuardada) return;
        let propuesta = cajaCompleta(w, h);
        try {
          propuesta = cajaDeLaTintaDe(img);
        } catch {
          /* Sin lienzo: toda la imagen. */
        }
        setInicial(propuesta);
        if (!aMedias) setCaja(propuesta);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  /** px de pantalla → px de la imagen (naturalWidth). */
  const escala = () => {
    const r = marco.current?.getBoundingClientRect();
    return r && tam && r.width > 0 ? tam.w / r.width : 1;
  };

  function empezar(asa: Asa, e: React.PointerEvent) {
    if (!caja) return;
    e.preventDefault();
    e.stopPropagation();
    marco.current?.setPointerCapture?.(e.pointerId);
    arrastre.current = { asa, x: e.clientX, y: e.clientY, inicio: caja };
    setArrastrando(true);
  }
  function mover(e: React.PointerEvent) {
    const a = arrastre.current;
    if (!a || !tam) return;
    const k = escala();
    setCaja(
      arrastrarCaja(a.inicio, a.asa, (e.clientX - a.x) * k, (e.clientY - a.y) * k, tam.w, tam.h),
    );
  }
  function soltar() {
    arrastre.current = null;
    setArrastrando(false);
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
    setCaja(arrastrarCaja(caja, e.shiftKey ? "se" : "mover", v[0], v[1], tam.w, tam.h));
  }

  const pct = (n: number, de: number) => `${(n / de) * 100}%`;

  return (
    <div className="recorte" data-testid="recorte-del-logotipo" role="group" aria-label="Recortar">
      <div className="recorte__lienzo">
        <div
          ref={marco}
          className="recorte__marco"
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <img src={src} alt="Imagen a recortar" draggable={false} className="recorte__foto" />
          {tam && caja && (
            <div
              className="recorte__caja"
              data-testid="recorte-rectangulo"
              data-caja={`${caja.x},${caja.y},${caja.ancho},${caja.alto}`}
              data-arrastrando={arrastrando ? "si" : undefined}
              role="slider"
              tabIndex={0}
              aria-label="Rectángulo de recorte. Flechas lo mueven; Shift y flechas cambian su tamaño."
              aria-valuetext={`${caja.ancho} por ${caja.alto} píxeles`}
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
              {arrastrando && <span className="recorte__tercios" aria-hidden="true" />}
              {ASAS.map((a) => (
                <span
                  key={a}
                  className={`recorte__asa recorte__asa--${a}`}
                  data-testid={`recorte-asa-${a}`}
                  aria-hidden="true"
                  onPointerDown={(e) => empezar(a, e)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="recorte__barra">
        <span className="recorte__medida" data-testid="recorte-medida">
          {caja ? `${caja.ancho} × ${caja.alto} px` : "…"}
        </span>
        <GuardarCambios />
        <button
          type="button"
          className="arreglo__secundario"
          data-testid="recorte-cancelar"
          disabled={aplicando}
          onClick={() => {
            soltarBorrador();
            onCancelar();
          }}
        >
          <X className="size-4" />
          Cancelar
        </button>
        <button
          type="button"
          className="arreglo__secundario"
          data-testid="recorte-restablecer"
          disabled={aplicando || !inicial}
          onClick={() => inicial && setCaja(inicial)}
        >
          <RotateCcw className="size-4" />
          Restablecer
        </button>
        <button
          type="button"
          className="arreglo__guardar recorte__aplicar"
          data-testid="recorte-aplicar"
          disabled={aplicando || !caja}
          onClick={() => {
            if (!caja) return;
            soltarBorrador();
            onAplicar(caja);
          }}
        >
          <Check className="size-5" />
          {aplicando ? "Guardando…" : "Aplicar recorte"}
        </button>
      </div>
      {error && (
        <p className="arreglo__error" role="alert" data-testid="recorte-error">
          {error}
        </p>
      )}
    </div>
  );
}
