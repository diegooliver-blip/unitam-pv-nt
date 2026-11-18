/* REGIÓN DEL NT → DIBUJO DEL NT (2026-11-18).
 *
 * Fija la inversión del Zoom del PictureBox del NT (`src/lib/calibracion/nt-dibujo.ts`) con
 * casos MEDIDOS a ojo sobre los dibujos reales (datos-reales/derivados/nt-dibujos), pintados con
 * scripts/calibrar-modelos/nt/verificar-dibujos-nt.ts: el punto de cada región cae en la parte de
 * la prenda que dice su NombreRegion. Las cajas son las de la prenda en el dibujo (bolsa, puño),
 * leídas del render, no el punto calculado con holgura.
 *
 *   npx tsx evals/datos/reglas-nt-dibujo.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONTROL_DISENO,
  CONTROL_NT,
  deRegionNtAPixelDibujo,
  rectanguloZoom,
} from "../../src/lib/calibracion/nt-dibujo";

type Region = { Id_Region: number; Id_Clase: string; vista_nombre: string; NombreRegion: string; PoscTop: number; PoscLeft: number };
const j = JSON.parse(readFileSync(join(process.cwd(), "datos-reales/derivados/nt-regiones.json"), "utf8")) as {
  regiones: Region[];
  dibujos: Record<string, { archivo: string | null; ancho?: number; alto?: number }>;
};
const fallas: string[] = [];
const ok = (c: boolean, m: string) => {
  if (!c) fallas.push(m);
};

function punto(id: number, control = CONTROL_NT) {
  const r = j.regiones.find((x) => x.Id_Region === id);
  if (!r) throw new Error(`sin región ${id}`);
  const d = j.dibujos[`${r.Id_Clase}/${r.vista_nombre}`]!;
  return { r, p: deRegionNtAPixelDibujo(r, d.ancho!, d.alto!, control) };
}
/** Caja medida sobre el dibujo, en % [x0, x1, y0, y1]. */
function dentro(id: number, caja: [number, number, number, number], que: string) {
  const { r, p } = punto(id);
  ok(
    p.x >= caja[0] && p.x <= caja[1] && p.y >= caja[2] && p.y <= caja[3],
    `${id} ${r.Id_Clase}/${r.vista_nombre} «${r.NombreRegion}» debe caer en ${que} ${JSON.stringify(caja)}; cae en ${p.x.toFixed(1)},${p.y.toFixed(1)}`,
  );
}

// 1. Fórmula: el control en ejecución es 568×388 reescalado 6/8 × 13/16.
ok(CONTROL_NT.ancho === 426 && Math.abs(CONTROL_NT.alto - 315.25) < 1e-9, "control en ejecución 426×315.25");
const z = rectanguloZoom(306, 316);
ok(Math.abs(z.escala - 315.25 / 316) < 1e-9 && Math.abs(z.y0) < 1e-9, "blusa 306×316: limita el alto, sin margen vertical");

// 2. Casos medidos (render de verificación, 2026-11-18).
// Blusa vista_frente 306×316: puños en las bocas de manga, en las esquinas de abajo.
dentro(4, [3, 13, 86, 95], "el puño de la manga a la izquierda del dibujo (derecha de quien la usa)");
dentro(2, [84, 94, 86, 95], "el puño de la manga a la derecha del dibujo (izquierda de quien la usa)");
// Camisa vista_frente_camisa 2247×2284: la bolsa del pecho está a la derecha del dibujo.
dentro(82, [55.6, 70.2, 34.4, 52.2], "la bolsa de la camisa");
dentro(80, [86, 100, 87, 94], "el puño izquierdo de la camisa");
// Overol vista_frente_overol 1080×1309: dos bolsas de pecho.
dentro(41, [53.1, 64.2, 21.7, 32.3], "la bolsa izquierda del overol (derecha del dibujo)");
dentro(44, [35.6, 46.7, 21.7, 32.3], "la bolsa derecha del overol (izquierda del dibujo)");
dentro(39, [90, 100, 39, 46], "el puño izquierdo del overol");
// Cubreboca 2000×1158 (más ancho que el control: limita el ancho y centra en vertical).
dentro(124, [45, 55, 45, 58], "el centro del cubreboca");

// 3. Lados: la izquierda de quien usa la prenda queda a la derecha del dibujo (blusa).
ok(punto(5).p.x > 50 && punto(6).p.x < 50, "Pecho Lado Izquierdo a la derecha del dibujo, Derecho a la izquierda");

// 4. Global: con el control en ejecución casi nada cae fuera; con el del Designer, mucho.
function fueraCon(control: { ancho: number; alto: number }) {
  return j.regiones.filter((r) => {
    const d = j.dibujos[`${r.Id_Clase}/${r.vista_nombre}`];
    return d?.archivo && deRegionNtAPixelDibujo(r, d.ancho!, d.alto!, control).fuera;
  });
}
const fueraNt = fueraCon(CONTROL_NT);
ok(
  fueraNt.length <= 1 && fueraNt.every((r) => r.Id_Region === 211),
  `solo la región 211 (mandil cint doble rev, «Inferior Centro», 2 % bajo el dibujo, así está en el ERP) cae fuera; caen ${fueraNt.map((r) => r.Id_Region).join(",")}`,
);
ok(fueraCon(CONTROL_DISENO).length > 50, "sin el reescalado por fuente (568×388) muchas regiones caen fuera del dibujo");

// 5. Eje de simetría: en toda vista con pares Izquierdo/Derecho el promedio cae en el centro ±4 %.
const porVista = new Map<string, Region[]>();
for (const r of j.regiones) porVista.set(`${r.Id_Clase}/${r.vista_nombre}`, [...(porVista.get(`${r.Id_Clase}/${r.vista_nombre}`) ?? []), r]);
/** Vistas cuyo eje del ERP ya viene corrido (así se capturó; no se corrige aquí). */
const EJE_CORRIDO_EN_EL_ERP: Record<string, string> = {
  "PT_GORRA/vista_frente_pescador": "sus pares tienen el eje en PoscLeft 300; las demás 120 vistas, en ≈309",
};
let vistasEje = 0;
for (const [k, rs] of porVista) {
  const d = j.dibujos[k];
  if (!d?.archivo) continue;
  const xs: number[] = [];
  for (const a of rs.filter((r) => /izquierd/i.test(r.NombreRegion))) {
    const llave = a.NombreRegion.toLowerCase().replace(/izquierd[oa]/, "·");
    const b = rs.find((r) => r.NombreRegion.toLowerCase().replace(/derech[oa]/, "·") === llave && /derech/i.test(r.NombreRegion));
    if (b) xs.push((deRegionNtAPixelDibujo(a, d.ancho!, d.alto!).x + deRegionNtAPixelDibujo(b, d.ancho!, d.alto!).x) / 2);
  }
  if (!xs.length || EJE_CORRIDO_EN_EL_ERP[k]) continue;
  vistasEje++;
  const eje = xs.reduce((s, v) => s + v, 0) / xs.length;
  ok(Math.abs(eje - 50) <= 4, `${k}: eje de simetría en ${eje.toFixed(1)} %`);
}
ok(vistasEje >= 100, `al menos 100 vistas con pares para el eje (hay ${vistasEje})`);

if (fallas.length) {
  console.error(`✘ ${fallas.length} fallas en la traducción región del NT → dibujo:`);
  for (const f of fallas) console.error("   " + f);
  process.exit(1);
}
console.log(`✓ región del NT → dibujo: casos medidos, lados, ${vistasEje} ejes de simetría y 897/898 regiones dentro del dibujo`);
