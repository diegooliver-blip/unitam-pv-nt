/* «EDITAR LOGOTIPO» (Diego, 2026-11-13): lo puro de la edición, aparte del
 * componente para poder probarlo sin navegador.
 *
 * LA EDICIÓN VIAJA COMO ARGUMENTO, NO EN UN REF. Un ref armado que nadie
 * limpia (cancelar, «otra foto», cerrar la ventana) hacía que el SIGUIENTE
 * guardado cualquiera se tomara por edición y apagara el «generado» de todo
 * el pedido. Con argumento, sólo el guardado que nació de «Editar logotipo»
 * sabe que es una edición. */

/** Qué arte se está sustituyendo. */
export type Edicion = { anterior: string };

/** Lo mínimo de una elección que mira la sustitución. */
type ConArte = { logoNombre: string; generado: boolean };

/** Cuándo un guardado cambia el arte en las demás posiciones y prendas, y con
 *  qué parche. Sin edición: sólo las no generadas (lo de siempre). Con
 *  edición: todas las que llevan el arte viejo, y se les apaga el generado. */
export function sustitucionDelArte(
  edicion: Edicion | null | undefined,
  anterior: string,
  nueva: string,
): { aplica: (e: ConArte) => boolean; parche: { logoNombre: string; generado?: false } } | null {
  if (!anterior || nueva === anterior) return null;
  if (edicion)
    return {
      aplica: (e) => e.logoNombre === anterior,
      parche: { logoNombre: nueva, generado: false },
    };
  return { aplica: (e) => !e.generado && e.logoNombre === anterior, parche: { logoNombre: nueva } };
}

/** Lo que ya está generado con ese arte en TODO el pedido (no sólo la
 *  posición abierta): `sustitucionDelArte` les apaga el generado a todas, así
 *  que el aviso cuenta todas (revisor, 2026-11-13). `prendas` = partidas
 *  distintas; `posiciones` = elecciones (talla × posición). */
export function generadasConElArte(
  partidas: readonly {
    id: string;
    renglones: readonly {
      elecciones: Readonly<Record<string, ConArte>>;
      /** Grupos de piezas (2026-12-09): los juegos apartados de la talla. */
      grupos?: readonly { elecciones: Readonly<Record<string, ConArte>> }[];
    }[];
  }[],
  arte: string,
): { prendas: number; posiciones: number } {
  let prendas = 0;
  let posiciones = 0;
  if (!arte) return { prendas, posiciones };
  for (const p of partidas) {
    let aqui = 0;
    /* La sustitución (`quitarArteDelPedido`) alcanza TODOS los juegos de la
     * talla; el aviso cuenta los mismos. Sin grupos: sólo `r.elecciones`. */
    for (const r of p.renglones)
      for (const juego of [r.elecciones, ...(r.grupos ?? []).map((g) => g.elecciones)])
        for (const e of Object.values(juego)) if (e.generado && e.logoNombre === arte) aqui++;
    if (aqui > 0) prendas++;
    posiciones += aqui;
  }
  return { prendas, posiciones };
}

/** Lado mayor con el que se guarda la foto original del cliente: suficiente
 *  para volver a marcar el recuadro, y cabe en el almacenamiento local. */
export const LADO_MAYOR_DE_LA_ORIGINAL = 2000;

/** Medidas a las que se reduce una foto (nunca se agranda). */
export function medidaReducida(
  ancho: number,
  alto: number,
  lado = LADO_MAYOR_DE_LA_ORIGINAL,
): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= lado || mayor <= 0) return { ancho, alto };
  const f = lado / mayor;
  return { ancho: Math.max(1, Math.round(ancho * f)), alto: Math.max(1, Math.round(alto * f)) };
}

/** La foto original del cliente, reducida a ≤ 2000 px por lado y en WEBP
 *  calidad alta, SÓLO si su lado mayor pasa de 2000 px (si el navegador no hace WEBP: JPEG para una foto JPEG, PNG
 *  para lo demás, para no perder la transparencia). `escala` convierte px de
 *  la foto recibida a px de la guardada. Si no ahorra nada, o falla, devuelve
 *  la foto tal cual. */
export async function reducirFotoOriginal(src: string): Promise<{ src: string; escala: number }> {
  const igual = { src, escala: 1 };
  if (typeof document === "undefined" || !src.startsWith("data:")) return igual;
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((ok, mal) => {
      img.onload = () => ok();
      img.onerror = () => mal(new Error("No se pudo leer la imagen"));
      img.src = src;
    });
    const m = medidaReducida(img.naturalWidth, img.naturalHeight);
    /* Sólo cuando hace falta: un PNG chico no se recodifica a WEBP con
     * pérdida (revisor, 2026-11-13). */
    if (m.ancho === img.naturalWidth && m.alto === img.naturalHeight) return igual;
    const lienzo = document.createElement("canvas");
    lienzo.width = m.ancho;
    lienzo.height = m.alto;
    const ctx = lienzo.getContext("2d");
    if (!ctx) return igual;
    ctx.drawImage(img, 0, 0, m.ancho, m.alto);
    let out = lienzo.toDataURL("image/webp", 0.92);
    if (!out.startsWith("data:image/webp"))
      out = src.startsWith("data:image/jpeg")
        ? lienzo.toDataURL("image/jpeg", 0.92)
        : lienzo.toDataURL("image/png");
    if (out.length >= src.length) return igual;
    return { src: out, escala: img.naturalWidth > 0 ? m.ancho / img.naturalWidth : 1 };
  } catch {
    return igual;
  }
}
