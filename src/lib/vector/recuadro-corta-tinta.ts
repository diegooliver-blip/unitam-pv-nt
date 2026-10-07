/* I14a · ¿EL RECUADRO DE LA PERSONA CORTA LA TINTA?
 * Función pura para la UI y la evidencia: la máscara es la del pipeline
 * corriendo sobre la FOTO COMPLETA (no la del recorte). Si hay tinta que cruza
 * una orilla del recuadro (dentro y fuera, pegadas), esa orilla se empuja
 * hacia afuera hasta la primera línea de fondo (sin tinta en el tramo del
 * recuadro), y se repite hasta que ninguna orilla corte. El pipeline NO cambia:
 * sigue con la foto completa; esto sólo dice «Tu recuadro corta el logotipo». */

export type CajaXYAA = { x: number; y: number; ancho: number; alto: number };
export type MascaraBinaria = { data: Uint8Array; ancho: number; alto: number };

/** Píxeles de tinta que cruzan una orilla para llamarlo corte (uno o dos son ruido). */
export const PIXELES_PARA_CORTAR = 3;
export const MENSAJE_RECUADRO_CORTA = "Tu recuadro corta el logotipo";

export function recuadroCortaLaTinta(
  mascara: MascaraBinaria,
  recuadro: CajaXYAA,
): { corta: boolean; orillas: ("izq" | "arr" | "der" | "abj")[]; recuadroAmpliado: CajaXYAA } {
  const { data, ancho: W, alto: H } = mascara;
  const en = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[y * W + x] === 1;
  let x0 = Math.max(0, Math.floor(recuadro.x)), y0 = Math.max(0, Math.floor(recuadro.y));
  let x1 = Math.min(W - 1, Math.ceil(recuadro.x + recuadro.ancho) - 1), y1 = Math.min(H - 1, Math.ceil(recuadro.y + recuadro.alto) - 1);
  /* cruces por orilla: tinta en la última fila/columna de dentro Y en la primera de fuera */
  const cruces = () => {
    let i = 0, a = 0, d = 0, b = 0;
    for (let y = y0; y <= y1; y += 1) { if (en(x0, y) && en(x0 - 1, y)) i += 1; if (en(x1, y) && en(x1 + 1, y)) d += 1; }
    for (let x = x0; x <= x1; x += 1) { if (en(x, y0) && en(x, y0 - 1)) a += 1; if (en(x, y1) && en(x, y1 + 1)) b += 1; }
    return { izq: i, arr: a, der: d, abj: b };
  };
  const inicial = cruces();
  const orillas = (Object.keys(inicial) as (keyof typeof inicial)[]).filter((k) => inicial[k] >= PIXELES_PARA_CORTAR);
  if (!orillas.length) return { corta: false, orillas: [], recuadroAmpliado: { ...recuadro } };
  const filaVacia = (y: number) => { for (let x = x0; x <= x1; x += 1) if (en(x, y)) return false; return true; };
  const colVacia = (x: number) => { for (let y = y0; y <= y1; y += 1) if (en(x, y)) return false; return true; };
  for (let vuelta = 0; vuelta < 8; vuelta += 1) {
    const c = cruces();
    let movio = false;
    if (c.izq >= PIXELES_PARA_CORTAR) { while (x0 > 0 && !colVacia(x0 - 1)) x0 -= 1; movio = true; }
    if (c.der >= PIXELES_PARA_CORTAR) { while (x1 < W - 1 && !colVacia(x1 + 1)) x1 += 1; movio = true; }
    if (c.arr >= PIXELES_PARA_CORTAR) { while (y0 > 0 && !filaVacia(y0 - 1)) y0 -= 1; movio = true; }
    if (c.abj >= PIXELES_PARA_CORTAR) { while (y1 < H - 1 && !filaVacia(y1 + 1)) y1 += 1; movio = true; }
    if (!movio) break;
  }
  return { corta: true, orillas, recuadroAmpliado: { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 } };
}
