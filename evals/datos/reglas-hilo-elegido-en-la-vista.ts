/* El hilo elegido manda sobre el color del arte en la previsualización
 * (Diego, 2026-11-16: «el color del hilo no se actualiza en la
 * previsualización»). Regla: src/lib/hilo-por-prenda.ts. Mapas sintéticos.
 *
 * Antes sólo recoloreaba un cambio de la hoja 5.1 (`cambioEnHoja`); el hilo
 * puesto en «Hilos y fondo» (`asignarHilo`, origen "manual") no se pintaba y
 * el motor HD recibía de paleta el color del arte. */
import { asignarHilo, type AreaDelLogo, type MapaDeHilos } from "../../src/lib/hilos-mapa";
import {
  cambiarHiloDelArea,
  cambiosQueSePintan,
  coloresQueSeVen,
  huellaDeCambios,
} from "../../src/lib/hilo-por-prenda";
import type { Hilo } from "../../src/lib/logo-compilador";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const area = (id: string, r: number, g: number, b: number, rgb: string): AreaDelLogo => ({
  id,
  color: { r, g, b },
  poblacion: 0.5,
  hiloClave: `S-${id}`,
  hiloNombre: `SUGERIDO ${id}`,
  hiloRgb: rgb,
  origen: "sugerido",
  confianza: "alta",
  deltaE: 1,
});
const base: MapaDeHilos = {
  areas: [
    area("rojo", 192, 57, 43, "rgb(192, 57, 43)"),
    area("blanco", 255, 255, 255, "rgb(255, 255, 255)"),
  ],
  confirmado: true,
  catalogoDemo: false,
};
const azul: Hilo = { clave: "1054", nombre: "AZUL 1054", rgb: "rgb(30, 115, 190)" };

// 1 · Lo sugerido no recolorea: el arte se ve como se subió.
comprobar("sugerido: sin cambios que pintar", cambiosQueSePintan(base).length === 0);
comprobar("sugerido: huella vacía", huellaDeCambios(base) === "");
const sinCambio = coloresQueSeVen(base)!;
comprobar(
  "sugerido: la paleta es el color del arte",
  sinCambio[0]!.r === 192 && sinCambio[1]!.r === 255,
);

// 2 · El estudio de hilos («Hilos y fondo»): asignarHilo → se pinta.
const estudio = asignarHilo(base, "rojo", azul);
comprobar("estudio: el área elegida se pinta", cambiosQueSePintan(estudio).length === 1);
comprobar("estudio: la huella cambia (llave de caché)", huellaDeCambios(estudio) !== "");
const enEstudio = coloresQueSeVen(estudio)!;
comprobar(
  "estudio: la paleta del motor lleva el hilo azul, no el rojo del arte",
  enEstudio[0]!.r === 0x1e && enEstudio[0]!.g === 0x73 && enEstudio[0]!.b === 0xbe,
);
comprobar("estudio: el área no tocada conserva el color del arte", enEstudio[1]!.r === 255);

// 3 · La hoja 5.1 sigue igual.
const hoja = cambiarHiloDelArea(base, "rojo", azul);
comprobar("hoja: el área cambiada se pinta", cambiosQueSePintan(hoja).length === 1);

// 4 · Un hilo sin RGB en el catálogo no se pinta: no se inventa su color.
const sinRgb = asignarHilo(base, "rojo", { ...azul, rgb: "" });
comprobar("sin RGB: no se pinta", cambiosQueSePintan(sinRgb).length === 0);
comprobar("sin RGB: la paleta queda con el color del arte", coloresQueSeVen(sinRgb)![0]!.r === 192);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo bien");
process.exit(fallas ? 1 : 0);
