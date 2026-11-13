import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  hilosHex,
  ladoParaPantalla,
  llaveVistaBordada,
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
}: {
  src: string;
  anchoMm?: number | undefined;
  paleta?: ReadonlyArray<{ r: number; g: number; b: number }> | undefined;
  alterno: ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [lado, setLado] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ancho = el.getBoundingClientRect().width;
    setLado(ladoParaPantalla(ancho || 200, window.devicePixelRatio || 1));
  }, []);

  const hilos = hilosHex(paleta);
  const llave = lado ? llaveVistaBordada(src, { hilos, anchoMm, lado }) : "";
  const [estado, setEstado] = useState<{ llave: string; v: VistaBordadaHD | null | undefined }>({
    llave: "",
    v: undefined,
  });

  useEffect(() => {
    if (!lado) return;
    if (vistaBordadaLista(llave) !== undefined) return;
    let vivo = true;
    void vistaBordada(src, { hilos, anchoMm, lado }).then((v) => {
      if (vivo) setEstado({ llave, v });
    });
    return () => {
      vivo = false;
    };
    // La llave resume src, hilos, medida y lado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave]);

  const v = llave
    ? (vistaBordadaLista(llave) ?? (estado.llave === llave ? estado.v : undefined))
    : undefined;

  if (!v)
    return (
      <div ref={caja} data-bordado-hd={v === null ? "no" : "calculando"} className="relative">
        {alterno}
      </div>
    );
  return (
    <div ref={caja} className="relative">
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
        className="pointer-events-none relative block h-auto w-full"
      />
    </div>
  );
}
