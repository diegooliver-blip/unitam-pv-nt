/* DE LA REGIÓN DEL NT AL PIXEL DEL DIBUJO (2026-11-18).
 *
 * El NT guarda cada región de posición (`UNITAM.dbo.pvuRegionPrenda.PoscTop/PoscLeft`) en px
 * DEL CONTROL, no del dibujo. Cómo lo pinta (SVN UnitamCode):
 *   - UscImagenPrendaPosicion.cs:206-216 (y UscPosicionesEdit.cs:203-210, el editor de regiones):
 *       uiImagenPrenda.Image = dibujo GruposSolicitud\{Clase}\{vista}.jpg; SizeMode = Zoom;
 *       Tile { CoordinateX = PoscLeft − 103, CoordinateY = PoscTop + 10, 12×12, óvalo }
 *   - Controls/Prenda/ImagenPrenda.cs:151-170: el Tile se pinta en coordenadas del CONTROL
 *     (`new Rectangle(CoordinateX, CoordinateY, 12, 12)`), sin pasar por la escala del Zoom.
 *   - UscImagenPrendaPosicion.Designer.cs:128-133,180-181: PictureBox 568×388 con
 *     AutoScaleMode.Font y AutoScaleDimensions 8×16.
 *
 * El tamaño del control EN EJECUCIÓN no es 568×388: el diseño se hizo con 8×16 y en la
 * máquina del mostrador la fuente del control mide 6×13 (Tahoma 8.25 a 96 ppp, la de DevExpress),
 * así que WinForms lo reescala 6/8 a lo ancho y 13/16 a lo alto → 426 × 315.25.
 * Medido, no supuesto: en 120 vistas con pares Izq/Der el eje de simetría del ERP cae en
 * PoscLeft ≈ 309 sea cual sea la proporción del dibujo (de 0.36 a 1.73), es decir, el centro
 * del control está en 309 − 103 + 6 ≈ 212 → ancho ≈ 424 ≈ 568·6/8. Con 568 el eje caería en
 * 284 + 97 = 381 y los puños de la blusa quedarían fuera del dibujo. La verificación sobre los
 * dibujos (evals/datos/reglas-nt-dibujo.ts) fija también el alto.
 *
 * Convención de lados: igual que la app — la izquierda de quien usa la prenda queda a la
 * DERECHA del dibujo de frente. Esta función no voltea nada.
 */

/** Tamaño del PictureBox según el Designer (antes del reescalado por fuente). */
export const CONTROL_DISENO = { ancho: 568, alto: 388 } as const;
/** Reescalado AutoScaleMode.Font: 8×16 de diseño → 6×13 en ejecución. */
export const ESCALA_FUENTE = { x: 6 / 8, y: 13 / 16 } as const;
/** Tamaño del PictureBox en ejecución, en px. */
export const CONTROL_NT = {
  ancho: CONTROL_DISENO.ancho * ESCALA_FUENTE.x,
  alto: CONTROL_DISENO.alto * ESCALA_FUENTE.y,
} as const;
/** Desplazamiento que el NT suma a la región antes de pintar el óvalo. */
export const DESPLAZAMIENTO_NT = { x: -103, y: 10 } as const;
/** El óvalo mide 12×12: su centro está 6 px adentro de la esquina. */
export const MEDIO_OVALO = 6;

export type RegionNt = { PoscLeft: number; PoscTop: number };
export type PuntoEnDibujo = {
  /** px del dibujo nativo (0..ancho, 0..alto). */
  px: number;
  py: number;
  /** % del dibujo (0..100), lados tal como se ven. */
  x: number;
  y: number;
  /** true si cae fuera del dibujo (el ERP lo pintó sobre el fondo del control). */
  fuera: boolean;
};

/** Rectángulo que ocupa el dibujo dentro del control con SizeMode.Zoom (centrado, sin deformar). */
export function rectanguloZoom(
  anchoDibujo: number,
  altoDibujo: number,
  control: { ancho: number; alto: number } = CONTROL_NT,
) {
  const escala = Math.min(control.ancho / anchoDibujo, control.alto / altoDibujo);
  const w = anchoDibujo * escala;
  const h = altoDibujo * escala;
  return { escala, x0: (control.ancho - w) / 2, y0: (control.alto - h) / 2, w, h };
}

/** Centro del óvalo del NT, en px del control. */
export function centroOvaloEnControl(region: RegionNt) {
  return {
    cx: region.PoscLeft + DESPLAZAMIENTO_NT.x + MEDIO_OVALO,
    cy: region.PoscTop + DESPLAZAMIENTO_NT.y + MEDIO_OVALO,
  };
}

/** Invierte el Zoom del PictureBox: región del ERP → punto del dibujo nativo. */
export function deRegionNtAPixelDibujo(
  region: RegionNt,
  anchoDibujo: number,
  altoDibujo: number,
  control: { ancho: number; alto: number } = CONTROL_NT,
): PuntoEnDibujo {
  if (!(anchoDibujo > 0 && altoDibujo > 0)) throw new Error("dibujo sin tamaño");
  const { escala, x0, y0 } = rectanguloZoom(anchoDibujo, altoDibujo, control);
  const { cx, cy } = centroOvaloEnControl(region);
  const px = (cx - x0) / escala;
  const py = (cy - y0) / escala;
  return {
    px,
    py,
    x: (px / anchoDibujo) * 100,
    y: (py / altoDibujo) * 100,
    fuera: px < 0 || py < 0 || px > anchoDibujo || py > altoDibujo,
  };
}
