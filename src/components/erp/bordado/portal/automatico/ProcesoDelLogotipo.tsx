/* LA TIRA DEL PROCESO · cómo llegó el logotipo, qué se le hizo y cómo viaja.
 *
 * Cinco miniaturas REALES en una fila desplazable, una línea por paso:
 *   ① Recibida            → `recibida` (la foto tal cual) + su tamaño en px y
 *                            de dónde vino (celular por QR o archivo).
 *   ② Recortada y derecha → la misma foto con la caja que encontró
 *                            `identificar` (`etapa.caja`) dibujada encima, y el
 *                            recorte rectificado (`imagen` de «recortar», o
 *                            `imagenes.recorte`).
 *   ③ Sin fondo           → `imagen` de «quitar-fondo» (o `imagenes.final`)
 *                            sobre damero, y los hilos leídos como chips.
 *   ④ Así queda           → la vista con puntada sobre tela (`conPuntada`); sin
 *                            ella, el arte limpio.
 *   ⑤ Así se envía al NT  → el JPG que arma `imagenParaElNT` (la MISMA función
 *                            del alta, `alta-nt/imagen.ts`) a partir del PNG
 *                            limpio, con el contorno que sale de `contornoDe`
 *                            (`logo-trazo.ts`, el que alimenta el XML) sobre la
 *                            máscara de ese mismo arte, más clave y medida.
 *
 * NO SE RECALCULA EL PIPELINE: las imágenes ①–④ son las que ya dejó. Lo único
 * que se arma aquí es ⑤, y con las funciones del alta, para que lo que se ve
 * sea lo que viaja. Si algo falta, su lugar lo dice (placeholder honesto). */

import { useEffect, useState } from "react";
import { Smartphone, Upload, X } from "lucide-react";
import type { EtapaAutomatica, CajaNormalizada } from "./tipos";
import type { HiloDelResultado } from "./ResultadoDelLogotipo";
import type { Segmento } from "@/lib/logo-compilador";
import { normalizadoAlRecorte } from "@/lib/erp/contorno-nt";
import { TablaDelContornoNt } from "@/components/erp/bordado/ContornoDelNt";

export type OrigenDeLaFoto = "celular" | "archivo";

export type PropsProcesoDelLogotipo = {
  /** El PNG que se manda al NT (arte del pedido), si ya lo hay. */
  alNt?: string | null;
  recibida: string;
  origen?: OrigenDeLaFoto | null;
  etapas: readonly EtapaAutomatica[];
  /** El recorte rectificado con fondo (`imagenes.recorte`). */
  recorte?: string | null;
  /** El logotipo sin fondo (`imagenes.final`): también es el PNG del NT. */
  sinFondo: string | null;
  conPuntada: string | null;
  hilos?: HiloDelResultado[];
  medidaCm?: { ancho: number; alto: number };
  /** La clave de tamaño del ERP (LG001A/C/B…), si ya se resolvió. */
  claveTamano?: string | null;
  /** Los segmentos del resultado (`r.segmentos`): lo que viaja al NT. Con
   *  ellos el contorno de ⑤ es ESE arreglo normalizado, no un recálculo. */
  segmentosNt?: readonly Segmento[] | null;
  aro?: number | null;
};

type Px = { ancho: number; alto: number };
type Punto = { x: number; y: number };
type ParaElNT = { jpg: string; px: Px; contorno: Punto[] } | { fallo: string };

/** Tamaño natural de una imagen; `null` mientras carga o si no abre. */
function useTamano(src: string | null | undefined): Px | null {
  const [t, setT] = useState<{ de: string; px: Px } | null>(null);
  useEffect(() => {
    if (!src) return;
    let vigente = true;
    const img = new Image();
    img.onload = () =>
      vigente && setT({ de: src, px: { ancho: img.naturalWidth, alto: img.naturalHeight } });
    img.src = src;
    return () => {
      vigente = false;
    };
  }, [src]);
  return t && t.de === src ? t.px : null;
}

/** ⑤ · El JPG del NT y su contorno, con las funciones del alta. */
function useParaElNT(png: string | null): ParaElNT | null {
  const [r, setR] = useState<{ de: string; v: ParaElNT } | null>(null);
  useEffect(() => {
    if (!png) return;
    let vigente = true;
    (async () => {
      const [{ imagenParaElNT }, { mascaraDeImagen }, { recorteParaElNt }] = await Promise.all([
        import("@/lib/alta-nt/imagen"),
        import("@/lib/logo-imagen"),
        import("@/lib/erp/contorno-nt"),
      ]);
      const alta = await imagenParaElNT(png);
      /* El contorno sobre el arte A LA MEDIDA DEL JPG: mismas proporciones,
       * y así no se recorre una foto de 4000 px para una miniatura. */
      const img = await new Promise<HTMLImageElement>((bien, mal) => {
        const i = new Image();
        i.onload = () => bien(i);
        i.onerror = () => mal(new Error("No se pudo abrir el arte limpio."));
        i.src = png;
      });
      const c = document.createElement("canvas");
      c.width = alta.anchoPx;
      c.height = alta.altoPx;
      const cx = c.getContext("2d");
      if (!cx) throw new Error("El navegador no dio un lienzo para el contorno.");
      cx.drawImage(img, 0, 0, alta.anchoPx, alta.altoPx);
      const { mascara } = mascaraDeImagen(cx.getImageData(0, 0, alta.anchoPx, alta.altoPx));
      const contorno = recorteParaElNt(mascara).map((p) => ({
        x: p.x / alta.anchoPx,
        y: p.y / alta.altoPx,
      }));
      return {
        jpg: `data:${alta.mime};base64,${alta.base64}`,
        px: { ancho: alta.anchoPx, alto: alta.altoPx },
        contorno,
      };
    })().then(
      (v) => vigente && setR({ de: png, v }),
      (e: unknown) =>
        vigente &&
        setR({ de: png, v: { fallo: e instanceof Error ? e.message : "No se pudo armar." } }),
    );
    return () => {
      vigente = false;
    };
  }, [png]);
  return r && r.de === png ? r.v : null;
}

const cm = (n: number) =>
  n.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const px = (t: Px | null) => (t ? `${t.ancho} × ${t.alto} px` : "midiendo…");

/** La imagen con lo que se le dibuja encima (caja o contorno), en coordenadas 0..1. */
function ConTrazo({
  src,
  caja,
  contorno,
}: {
  src: string;
  caja?: CajaNormalizada | undefined;
  contorno?: Punto[] | undefined;
}) {
  return (
    <span className="pl-trazo">
      <img src={src} alt="" />
      {(caja || (contorno && contorno.length > 2)) && (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          {caja && <rect x={caja.x} y={caja.y} width={caja.w} height={caja.h} />}
          {contorno && contorno.length > 2 && (
            <polygon points={contorno.map((p) => `${p.x},${p.y}`).join(" ")} />
          )}
        </svg>
      )}
    </span>
  );
}

type Grande = { titulo: string; src: string; caja?: CajaNormalizada; contorno?: Punto[] };

/** Una miniatura tocable: abre la imagen grande con lo mismo encima. */
function Miniatura({
  g,
  fondo,
  etiqueta,
  onAbrir,
}: {
  g: Grande;
  fondo?: "damero" | "tela" | "blanco";
  etiqueta?: string;
  onAbrir: (g: Grande) => void;
}) {
  return (
    <button
      type="button"
      className={`pl-mini${fondo ? ` pl-mini--${fondo}` : ""}`}
      onClick={() => onAbrir(g)}
      aria-label={`Ver grande: ${g.titulo}`}
    >
      <ConTrazo src={g.src} caja={g.caja} contorno={g.contorno} />
      {etiqueta && <span className="pl-mini__etiqueta">{etiqueta}</span>}
    </button>
  );
}

export function ProcesoDelLogotipo(p: PropsProcesoDelLogotipo) {
  const [grande, setGrande] = useState<Grande | null>(null);
  const etapa = (id: EtapaAutomatica["id"]) => p.etapas.find((e) => e.id === id);
  const identificar = etapa("identificar");
  const recortar = etapa("recortar");
  const quitar = etapa("quitar-fondo");

  const recorte = recortar?.imagen ?? p.recorte ?? null;
  const limpio = quitar?.imagen ?? p.sinFondo;
  const final = p.conPuntada ?? p.sinFondo;
  const tamRecibida = useTamano(p.recibida);
  const tamRecorte = useTamano(recorte);
  /* ⑤ usa EXACTAMENTE el PNG que viaja al alta (el arte ajustado del pedido,
   * `listo?.png ?? final` en Logo.tsx); sin pedido, el sin fondo. */
  const nt = useParaElNT(p.alNt ?? p.sinFondo);

  useEffect(() => {
    if (!grande) return;
    const fuera = (e: KeyboardEvent) => e.key === "Escape" && setGrande(null);
    window.addEventListener("keydown", fuera);
    return () => window.removeEventListener("keydown", fuera);
  }, [grande]);

  return (
    <div className="pl-proceso" data-testid="tira-del-proceso">
      <ol className="pl-tira">
        {/* ① RECIBIDA */}
        <li className="pl-paso" data-testid="proceso-recibida">
          <span className="pl-num">1</span>
          <div className="pl-fotos">
            <Miniatura onAbrir={setGrande} g={{ titulo: "Así la recibimos", src: p.recibida }} />
          </div>
          <p className="pl-rotulo">Recibida</p>
          <p className="pl-linea">
            {p.origen === "celular" ? (
              <Smartphone aria-hidden="true" size={13} />
            ) : p.origen === "archivo" ? (
              <Upload aria-hidden="true" size={13} />
            ) : null}
            {p.origen === "celular"
              ? "Del celular por QR"
              : p.origen === "archivo"
                ? "Archivo de la tablet"
                : "Foto original"}{" "}
            · {px(tamRecibida)}
          </p>
        </li>

        {/* ② RECORTADA Y ENDEREZADA */}
        <li className="pl-paso" data-testid="proceso-recortada">
          <span className="pl-num">2</span>
          <div className="pl-fotos">
            {identificar?.caja && (
              <Miniatura
                onAbrir={setGrande}
                g={{
                  titulo: "Dónde encontramos el logotipo",
                  src: p.recibida,
                  caja: identificar.caja,
                }}
                etiqueta="caja"
              />
            )}
            {recorte ? (
              <Miniatura
                onAbrir={setGrande}
                g={{ titulo: "Recortado y derecho", src: recorte }}
                etiqueta="recorte"
              />
            ) : (
              <span className="pl-mini pl-mini--vacio">Sin recorte</span>
            )}
          </div>
          <p className="pl-rotulo">Recortada y derecha</p>
          <p className="pl-linea">
            {recortar?.que || identificar?.que || "Bordes recortados al logotipo"}
            {tamRecorte ? ` · ${px(tamRecorte)}` : ""}
          </p>
        </li>

        {/* ③ SIN FONDO */}
        <li className="pl-paso" data-testid="proceso-sin-fondo">
          <span className="pl-num">3</span>
          <div className="pl-fotos">
            {limpio ? (
              <Miniatura
                onAbrir={setGrande}
                g={{ titulo: "Sin fondo", src: limpio }}
                fondo="damero"
              />
            ) : (
              <span className="pl-mini pl-mini--vacio">No se pudo quitar</span>
            )}
          </div>
          <p className="pl-rotulo">Sin fondo</p>
          <p className="pl-linea">{quitar?.que || "Lo cuadriculado es lo que se quitó"}</p>
        </li>

        {/* ④ ASÍ QUEDA */}
        <li className="pl-paso" data-testid="proceso-asi-queda">
          <span className="pl-num">4</span>
          <div className="pl-fotos">
            {final ? (
              <Miniatura
                onAbrir={setGrande}
                g={{ titulo: "Así queda", src: final }}
                fondo={p.conPuntada ? "tela" : "damero"}
              />
            ) : (
              <span className="pl-mini pl-mini--vacio">Pendiente de Diseño</span>
            )}
          </div>
          <p className="pl-rotulo">Así queda</p>
          <p className="pl-linea">
            {p.conPuntada ? "Vista aproximada con puntada" : "Arte limpio, sin puntada todavía"}
          </p>
        </li>

        {/* ⑤ ASÍ SE ENVÍA AL NT */}
        <li className="pl-paso" data-testid="proceso-al-nt">
          <span className="pl-num">5</span>
          <div className="pl-fotos">
            {!p.sinFondo ? (
              <span className="pl-mini pl-mini--vacio">Sin arte que enviar</span>
            ) : !nt ? (
              <span className="pl-mini pl-mini--vacio">Armando el JPG…</span>
            ) : "fallo" in nt ? (
              <span className="pl-mini pl-mini--vacio">{nt.fallo}</span>
            ) : (
              <Miniatura
                onAbrir={setGrande}
                g={{
                  titulo: "Así viaja al NT",
                  src: nt.jpg,
                  contorno:
                    p.segmentosNt && p.segmentosNt.length > 2
                      ? normalizadoAlRecorte(p.segmentosNt)
                      : nt.contorno,
                }}
                fondo="blanco"
                etiqueta="JPG"
              />
            )}
          </div>
          <p className="pl-rotulo">Así se envía al NT</p>
          <p className="pl-linea">
            {nt && !("fallo" in nt) ? `JPG ${px(nt.px)} + contorno` : "JPG + contorno XML"}
            {" · "}
            {p.claveTamano ? <b>{p.claveTamano}</b> : "clave al levantar"}
            {p.medidaCm ? ` · ${cm(p.medidaCm.ancho)} × ${cm(p.medidaCm.alto)} cm` : ""}
          </p>
          {p.segmentosNt && <TablaDelContornoNt segmentos={p.segmentosNt} aro={p.aro ?? null} />}
        </li>
      </ol>

      {grande && (
        <div
          className="pl-grande"
          role="dialog"
          aria-modal="true"
          aria-label={grande.titulo}
          onClick={() => setGrande(null)}
        >
          <figure onClick={(e) => e.stopPropagation()}>
            <ConTrazo src={grande.src} caja={grande.caja} contorno={grande.contorno} />
            <figcaption>{grande.titulo}</figcaption>
          </figure>
          <button
            type="button"
            className="pl-grande__cerrar"
            aria-label="Cerrar"
            onClick={() => setGrande(null)}
          >
            <X aria-hidden="true" size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
