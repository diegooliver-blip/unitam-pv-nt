/* El bordado se pinta a la escala de la foto: cm × % por cm, no por el
 * encuadre de la posición. Caso real (2026-10-27): polo PLCSTPCJ6310C, pecho
 * izquierdo 8.5 cm y espalda 23 cm salían al 72 % y 80 % de su medida. */
import { posicionesDelMapa, PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { posicionEnLaTalla } from "@/components/erp/bordado/posiciones-del-bordado";
import { anchoDelBordadoPct } from "@/components/flujo/paso3/vistas";
import type { Eleccion } from "@/lib/pedido-erp";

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
/* La foto lo respalda: el torso de la polo mide 59 % del ancho (silueta de
 * PLCSTPCJ6310C-frente.webp a y=45–70 %) ≈ 52 cm → 1.13 %/cm ≈ 15/13. */
console.log(fallas ? `${fallas} falla(s)` : "escala del bordado: todo ok");
process.exit(fallas ? 1 : 0);
