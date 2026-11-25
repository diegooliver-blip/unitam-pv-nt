import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  hilosHex,
  ladoParaPantalla,
  llaveVistaBordada,
  pantallaParaVista,
  retenerVista,
  vistaBordada,
  vistaBordadaLista,
  type VistaBordadaHD,
} from "@/lib/bordado/vista-bordada";

/** El logotipo bordado HD sobre la prenda (ver `src/lib/bordado/vista-bordada.ts`).
 *
 * Mientras llega el HD —o si el arte es un render sobre tela de color, o el
 * motor falla— se ve `alterno`, que es la composición de hoy. El lado de la
 * capa se pide a 2 × devicePixelRatio × ancho en pantalla (escalones de
 * 512–2048), así la lente, que pinta el bordado más grande, recibe la versión
 * grande y se ven los hilos. */
export function LogoBordadoHD({
  src,
  anchoMm,
  paleta,
  alterno,
  aumento = 1,
  pausa = false,
  encima = false,
  className,
}: {
  src: string;
  anchoMm?: number | undefined;
  paleta?: ReadonlyArray<{ r: number; g: number; b: number }> | undefined;
  alterno: ReactNode;
  /** Escala con la que se pinta (la lente): el lado se pide a ese tamaño. */
  aumento?: number;
  /** Mientras se arrastra no se piden renders nuevos (se ve lo que ya hay). */
  pausa?: boolean;
  /** El HD va ENCIMA de `alterno`, que se queda invisible debajo (conserva
   *  su caja, sus `data-testid` y sus medidas). Para las marcas del estudio. */
  encima?: boolean;
  className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [anchoCss, setAnchoCss] = useState(0);
  /* El ancho SIN transformaciones (offsetWidth): la lente escala con
   * `transform`, que ni ResizeObserver ni el layout ven; por eso el aumento
   * llega como dato y se multiplica aquí. */
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setAnchoCss(el.offsetWidth || 0);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const ladoPedido = ladoParaPantalla((anchoCss || 200) * Math.max(1, aumento), dpr);
  /* A tamaño de prenda (40–120 px) el motor engruesa hilo y relieve para
   * que se lea bordado (2026-11-16). */
  const pantalla = pantallaParaVista((anchoCss || 200) * Math.max(1, aumento), dpr);
  /* Durante el arrastre se congela el lado (no se piden renders nuevos). */
  const ladoFijo = useRef<number | null>(null);
  if (!pausa || ladoFijo.current == null) ladoFijo.current = anchoCss ? ladoPedido : null;
  const lado = ladoFijo.current;

  const hilos = hilosHex(paleta);
  const llave = lado ? llaveVistaBordada(src, { hilos, anchoMm, lado, pantalla }) : "";
  const [estado, setEstado] = useState<{ llave: string; v: VistaBordadaHD | null | undefined }>({
    llave: "",
    v: undefined,
  });

  useEffect(() => {
    if (!lado || pausa) return;
    if (vistaBordadaLista(llave) !== undefined) return;
    let vivo = true;
    /* Al desmontarse (o cambiar de llave) se suelta el pedido: si ya nadie
     * más lo espera, se cancela y no le quita el turno a lo que sí se ve. */
    const corte = new AbortController();
    void vistaBordada(src, { hilos, anchoMm, lado, pantalla }, corte.signal).then((v) => {
      if (vivo && v !== undefined) setEstado({ llave, v });
    });
    return () => {
      vivo = false;
      corte.abort();
    };
    // La llave resume src, hilos, medida y lado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, pausa]);

  const nueva = llave
    ? (vistaBordadaLista(llave) ?? (estado.llave === llave ? estado.v : undefined))
    : undefined;
  /* Mientras llega la versión de otro tamaño, se sigue viendo la anterior
   * (no se regresa a lo de hoy a medio acercamiento). */
  const ultima = useRef<{ llave: string; v: VistaBordadaHD } | null>(null);
  const sinLado = (k: string) => k.slice(0, k.lastIndexOf("|"));
  if (nueva) ultima.current = { llave, v: nueva };
  else if (nueva === null || (ultima.current && sinLado(ultima.current.llave) !== sinLado(llave)))
    ultima.current = null;
  const v = nueva === null ? null : (nueva ?? ultima.current?.v);
  const llaveMostrada = nueva ? llave : ultima.current?.llave;

  /* La URL que se muestra se retiene: la caché no la revoca mientras esté
   * montada (cuenta referencias). */
  useEffect(() => {
    if (!llaveMostrada) return;
    return retenerVista(llaveMostrada);
  }, [llaveMostrada]);

  const img = v && (
    <img
      src={v.url}
      alt=""
      draggable={false}
      data-bordado-hd="si"
      data-clase-arte={v.clase}
      data-camino={v.camino}
      data-res={Math.max(v.ancho, v.alto)}
      width={v.ancho}
      height={v.alto}
      className={
        encima
          ? "pointer-events-none absolute inset-0 block size-full object-contain"
          : "pointer-events-none relative block h-auto w-full"
      }
    />
  );
  /* UN SOLO ÁRBOL (2026-11-13): el arte de siempre nunca se desmonta al llegar
   * el HD —sólo se oculta—, para que su <img> (y quien lo esté tocando o
   * arrastrando) no pierda el nodo. */
  return (
    <div
      ref={caja}
      className={`relative ${className ?? ""}`}
      data-bordado-hd-caja="si"
      {...(!v ? { "data-bordado-hd": v === null ? "no" : "calculando" } : {})}
    >
      <div
        className={v ? (encima ? "opacity-0" : "hidden") : "contents"}
        aria-hidden={v ? true : undefined}
      >
        {alterno}
      </div>
      {img}
    </div>
  );
}
