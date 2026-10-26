/* OBSTÁCULOS DE LA PRENDA (2026-10-26) · lo que un logotipo NO tapa en la foto:
 * bolsas, botones/tapeta, cierres, cinta reflejante, costuras gruesas y
 * etiquetas. Puro (sin catálogo ni fotos): lo usan la pantalla, generar.ts
 * y la eval reglas-calibracion-sin-obstaculos.ts. Dato de PRESENTACIÓN. */

type PuntoMedido = { x: number; y: number; ancho?: number; giro?: number };
export type TipoDeObstaculo =
  | "bolsa"
  | "botones"
  | "cierre"
  | "reflejante"
  | "costura"
  | "etiqueta"
  | "visera";
/** Caja de algo que no se borda encima: [x0, y0] arriba-izquierda, [x1, y1] abajo-derecha. */
export type Obstaculo = { tipo: TipoDeObstaculo; x0: number; y0: number; x1: number; y1: number };

/** La clave de una zona de la familia: minúsculas, sin acentos ni puntos, con guiones. */
export function claveDeZona(zona: string): string {
  return zona
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** La caja que ocupa el logotipo en un punto medido: el 90 % del ancho útil
 *  (el tope de `alinearAlModelo`), alto = ¾ del ancho. */
export function cajaDelLogotipo(p: PuntoMedido): [number, number, number, number] {
  const a = ((p.ancho ?? 5) * 0.9) / 2;
  const b = a * 0.75;
  return [p.x - a, p.y - b, p.x + a, p.y + b];
}

/** ¿La caja del logotipo en esa zona tapa un obstáculo? Las zonas que SON la
 *  bolsa («Bolsa izquierda», «Bolsa inferior derecha») van sobre la bolsa:
 *  ahí sólo cuentan botones, cierres, cinta y costuras. */
export function obstaculosTapados(
  clave: string,
  p: PuntoMedido,
  obstaculos: readonly Obstaculo[] | undefined,
): Obstaculo[] {
  const [x0, y0, x1, y1] = cajaDelLogotipo(p);
  const esBolsa = /^bolsa/.test(clave);
  return (obstaculos ?? []).filter(
    (o) => !(esBolsa && o.tipo === "bolsa") && x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0,
  );
}
