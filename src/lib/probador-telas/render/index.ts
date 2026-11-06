// STUB pieza 1/2 — se reemplaza al integrar
import type { EscenaDelProbador, MapasDelBordado } from "../tipos";

export function crearProbador(_canvas: HTMLCanvasElement) {
  return {
    soportado: false,
    dibujar(_escena: EscenaDelProbador) {},
    cargarMapas(_m: MapasDelBordado) {},
    destruir() {},
  };
}
