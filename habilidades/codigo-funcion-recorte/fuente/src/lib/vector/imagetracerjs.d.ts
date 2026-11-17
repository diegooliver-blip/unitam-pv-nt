/* Los tipos de `imagetracerjs` 1.2.6, que no trae ninguno.
 *
 * Están leídos del código del paquete (`imagetracer_v1.2.6.js`), no de la
 * documentación: sólo se declara lo que este repo usa de verdad. Si mañana
 * hace falta otra opción, se agrega aquí con su línea de origen, no se pone
 * `any` para salir del paso. */
declare module "imagetracerjs" {
  export type ColorRgba = { r: number; g: number; b: number; a: number };

  /** `tracepath` produce dos formas de segmento y nada más: recta y curva
   *  cuadrática. `x1,y1` es el inicio; en la cuadrática `x2,y2` es el control
   *  y `x3,y3` el final. */
  export type SegmentoTrazado =
    | { type: "L"; x1: number; y1: number; x2: number; y2: number }
    | { type: "Q"; x1: number; y1: number; x2: number; y2: number; x3: number; y3: number };

  export type RutaTrazada = {
    segments: SegmentoTrazado[];
    /** `[x0, y0, x1, y1]` en píxeles. */
    boundingbox: [number, number, number, number];
    /** Índices, dentro de la misma capa, de las rutas que son hueco de ésta. */
    holechildren: number[];
    isholepath: boolean;
  };

  export type DatosDeTrazo = {
    /** Una entrada por color de la paleta, en el orden de la paleta. */
    layers: RutaTrazada[][];
    palette: ColorRgba[];
    width: number;
    height: number;
  };

  /** Sólo las opciones que este repo fija. El resto toma su valor por omisión
   *  de `optionpresets.default`. */
  export type OpcionesDeTrazo = {
    /** Paleta impuesta. Con esto puesto, `colorsampling` y `numberofcolors` no
     *  se miran (`colorquantization`, línea 262). */
    pal: ColorRgba[];
    /** Vueltas de promediado de la paleta. **Tiene que ser 1**: a partir de la
     *  segunda vuelta el paquete PROMEDIA la paleta impuesta y deja de ser la
     *  del ERP (`colorquantization`, líneas 281-289). */
    colorquantcycles: number;
    /** Rutas con menos de este número de puntos se tiran. Aquí va en 0: la
     *  limpieza de motas se hace después, con área en mm² y reportando qué se
     *  quitó. */
    pathomit: number;
    ltres: number;
    qtres: number;
    rightangleenhance: boolean;
    linefilter: boolean;
    mincolorratio: number;
    blurradius: number;
    layering: 0 | 1;
    scale: number;
    roundcoords: number;
    viewbox: boolean;
    desc: boolean;
    strokewidth: number;
  };

  export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

  const ImageTracer: {
    versionnumber: string;
    imagedataToTracedata(imgd: ImagenRgba, options?: Partial<OpcionesDeTrazo>): DatosDeTrazo;
    imagedataToSVG(imgd: ImagenRgba, options?: Partial<OpcionesDeTrazo>): string;
  };

  export default ImageTracer;
}
