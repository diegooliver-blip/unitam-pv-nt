/* Lo mínimo de `libheif-js` que usa `decodificar-heic-worker.ts`. El paquete
 * trae sus tipos para la versión CommonJS, no para el `.mjs` con el WASM
 * embebido, que es el que sirve en un worker del navegador. */
declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  export interface ImagenHeif {
    get_width(): number;
    get_height(): number;
    display(
      destino: { data: Uint8ClampedArray; width: number; height: number },
      listo: (resultado: { data: Uint8ClampedArray } | null) => void,
    ): void;
    free?(): void;
  }
  export interface LibHeif {
    HeifDecoder: new () => { decode(datos: Uint8Array): ImagenHeif[] };
  }
  const fabrica: (opciones?: object) => LibHeif;
  export default fabrica;
}
