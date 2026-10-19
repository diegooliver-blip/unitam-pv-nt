import { useEffect, useState, type ReactNode } from "react";
import { alternaDe } from "@/lib/erp/imagen-del-nt";

/* UNA IMAGEN QUE PUEDE NO EXISTIR (Diego, 2026-10-18).
 *
 * La imagen de un logotipo del catálogo sólo está publicada para una parte de
 * NORTE (blob de Azure, `urlArteLogo`); las de las demás sucursales y PRUEBAS
 * viven en el servidor de imágenes del NT, cuya URL está pendiente de Sistemas.
 * Antes, al fallar, la imagen se escondía y el logotipo desaparecía de la
 * prenda. Ahora se prueba primero: si carga, se pinta lo de siempre
 * (`children`); si no, el `respaldo` —un recuadro con la clave—, que dice que
 * falta la imagen en vez de callarlo. */
export function ImagenConRespaldo({
  src,
  respaldo,
  children,
}: {
  src: string;
  respaldo: ReactNode;
  children: ReactNode;
}) {
  const [estado, setEstado] = useState<{ src: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!src) return;
    let vivo = true;
    /* Si el blob no la tiene, se prueba la del NT por el bridge (2026-10-19,
     * `imagen-del-nt.ts`); el <img> de `children` cambia de fuente solo. */
    const probar = (u: string, siFalla: () => void) => {
      const i = new Image();
      i.onload = () => vivo && setEstado({ src, ok: true });
      i.onerror = siFalla;
      i.src = u;
    };
    probar(src, () => {
      const alterna = alternaDe(src);
      if (alterna) probar(alterna, () => vivo && setEstado({ src, ok: false }));
      else if (vivo) setEstado({ src, ok: false });
    });
    return () => {
      vivo = false;
    };
  }, [src]);
  if (estado?.src === src && !estado.ok) return <>{respaldo}</>;
  return <>{children}</>;
}

/** El recuadro que ocupa el lugar del logotipo en la prenda cuando su imagen no
 *  está publicada: mismo ancho y proporción, con la clave. */
export function LogotipoSinImagen({
  clave,
  proporcion,
}: {
  clave: string;
  /** ancho / alto; sin dato, 3:2. */
  proporcion?: number | null | undefined;
}) {
  return (
    <span
      data-testid="logo-sin-imagen"
      title={`${clave}: imagen pendiente (servidor de imágenes del NT)`}
      className="grid w-full place-items-center overflow-hidden rounded-sm border-2 border-dashed border-white bg-[var(--primary)]/75 px-0.5 text-center font-mono text-[9px] leading-none font-bold text-white shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
      style={{ aspectRatio: proporcion && proporcion > 0 ? String(proporcion) : "3 / 2" }}
    >
      <span className="truncate">{clave}</span>
    </span>
  );
}
