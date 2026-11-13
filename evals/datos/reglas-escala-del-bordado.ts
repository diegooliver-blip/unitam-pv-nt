/* El bordado se pinta a la escala de la foto: cm × % por cm, no por el
 * encuadre de la posición. Caso real (2026-10-27): polo PLCSTPCJ6310C, pecho
 * izquierdo 8.5 cm y espalda 23 cm salían al 72 % y 80 % de su medida. */
import { posicionesDelMapa, PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { posicionEnLaTalla } from "@/components/erp/bordado/posiciones-del-bordado";
import { anchoDelBordadoPct } from "@/components/flujo/paso3/vistas";
import type { Eleccion } from "@/lib/pedido-erp";
import { cmDeTamano } from "@/lib/bordado";

const sku = "PLCSTPCJ6310C";
const casos: Record<string, { cm: number; vista: string }> = {
  "Pecho izquierdo": { cm: 8.5, vista: "Frente" },
  Espalda: { cm: 23, vista: "Espalda" },
};
let fallas = 0;
for (const f of posicionesDelMapa(sku).filter((x) => x.nombre in casos)) {
  const { cm, vista } = casos[f.nombre]!;
  const e = {
    modo: "imagen",
    logo: "X",
    arte: { anchoCm: cm, altoCm: 2, medidaFijada: true },
  } as unknown as Eleccion;
  for (const p of posicionesParaDibujar({ [f.clave]: e }, sku)) {
    for (const talla of ["CH", "0M", "2L"]) {
      const pct = anchoDelBordadoPct(posicionEnLaTalla(p, talla, sku), e, vista);
      const esperado = cm * PCT_POR_CM_FRENTE;
      const ok = Math.abs(pct - esperado) < 0.05;
      if (!ok) fallas++;
      console.log(
        `${ok ? "ok  " : "FALLA"} ${f.nombre} ${talla} ${cm} cm → ${pct.toFixed(2)} % (esperado ${esperado.toFixed(2)} %)`,
      );
    }
  }
}
/* SIN AJUSTE TAMBIÉN A ESCALA REAL (Diego, 2026-11-13: «se ven excesivamente
 * chiquitos»). Antes se pintaba el encuadre × factor: pecho chico 8.5 cm salía a
 * 6.1 cm en la polo y a 5.1 cm en la camisa. Proporción logo/prenda real, ±10 %. */
const sinAjuste: {
  sku: string;
  pos: string;
  tam: "chico" | "mediano" | "grande";
  vista: string;
}[] = [
  { sku: "PLCSTPCJ6310C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "PLCSTPCJ6310C", pos: "Pecho izquierdo", tam: "mediano", vista: "Frente" },
  { sku: "PLCSTPCJ6310C", pos: "Frente centrado", tam: "chico", vista: "Frente" },
  { sku: "PLCSTPCJ6310C", pos: "Espalda", tam: "grande", vista: "Espalda" },
  { sku: "CACSMC0A2203C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "CACSMC0A2203C", pos: "Pecho derecho", tam: "mediano", vista: "Frente" },
];
for (const c of sinAjuste) {
  const f = posicionesDelMapa(c.sku).find((x) => x.nombre === c.pos);
  if (!f) {
    fallas++;
    console.log(`FALLA ${c.sku} sin ${c.pos}`);
    continue;
  }
  const e = { modo: "imagen", logo: "X", tamano: c.tam } as unknown as Eleccion;
  for (const p of posicionesParaDibujar({ [f.clave]: e }, c.sku)) {
    const pt = posicionEnLaTalla(p, "0M", c.sku);
    const cm = cmDeTamano(pt, c.tam)!;
    const pct = anchoDelBordadoPct(pt, e, c.vista);
    const esperado = cm * PCT_POR_CM_FRENTE;
    const ok = Math.abs(pct / esperado - 1) <= 0.1;
    if (!ok) fallas++;
    console.log(
      `${ok ? "ok  " : "FALLA"} sin ajuste ${c.sku} ${c.pos} ${c.tam} ${cm} cm → ${pct.toFixed(2)} % (real ${esperado.toFixed(2)} % ±10 %)`,
    );
  }
}
/* La foto lo respalda: el torso de la polo mide 59 % del ancho (silueta de
 * PLCSTPCJ6310C-frente.webp a y=45–70 %) ≈ 52 cm → 1.13 %/cm ≈ 15/13. */
console.log(fallas ? `${fallas} falla(s)` : "escala del bordado: todo ok");
process.exit(fallas ? 1 : 0);
