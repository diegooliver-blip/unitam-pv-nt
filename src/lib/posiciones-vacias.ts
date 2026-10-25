/* POSICIONES MARCADAS SIN LOGOTIPO (Diego, 2026-10-24) · la lógica pura que usa
 * la mini ventana `components/flujo/paso3/PosicionSinLogotipo.tsx`. */
import type { Eleccion, Partida } from "@/lib/calculo";
import { cuentaComoBordado } from "@/lib/calculo";

export type PosicionVacia = { sku: string; talla: string; clave: string };

/** Las posiciones encendidas sin logotipo ni texto (las que esperan posición
 *  —`sinPosicion`— son otra cosa: logotipo sin lugar, lo coloca el sistema). */
export function posicionesVacias(p: Partida): PosicionVacia[] {
  return p.renglones.flatMap((r) =>
    Object.entries(r.elecciones)
      .filter(([, e]) => e && !e.sinPosicion && !cuentaComoBordado(e))
      .map(([clave]) => ({ sku: r.sku, talla: r.talla, clave })),
  );
}

/** El logotipo que se le ofrece: el de la misma talla primero, luego el de
 *  cualquier talla de la prenda. `null` si la prenda no lleva ninguno. */
export function logotipoParaAsignar(p: Partida, sku: string): Eleccion | null {
  const conArte = (e: Eleccion | undefined): e is Eleccion =>
    cuentaComoBordado(e) && e.modo === "imagen" && Boolean(e.logo);
  const propia = p.renglones.find((r) => r.sku === sku);
  const deLaTalla = propia ? Object.values(propia.elecciones).find(conArte) : undefined;
  if (deLaTalla) return deLaTalla;
  for (const r of p.renglones) {
    const e = Object.values(r.elecciones).find(conArte);
    if (e) return e;
  }
  return null;
}
