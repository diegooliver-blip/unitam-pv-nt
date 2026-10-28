/* Medición antes/después de la pista «calibración» (2026-10-28): cada posición
 * del ERP de cada modelo, dibujada sola. Escribe JSON en argv[2]. */
import { writeFileSync } from "node:fs";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

const SKUS = process.argv.slice(3);
const out: Record<string, string> = {};
for (const sku of SKUS) {
  for (const p of posicionesDeLaPrenda(sku).posiciones) {
    const k = `${p.linea}${p.sublinea}${p.clave}`;
    const d = posicionesParaDibujar({ [k]: { activo: true } }, sku);
    out[`${sku} ${k} r${p.idRegion ?? "-"}`] = d
      .map((x) => `${x.nombre}|${x.vista}|${x.xPct}/${x.yPct}|${x.anchoMaxPct}`)
      .join(";") || "NO-SE-DIBUJA";
  }
}
writeFileSync(process.argv[2]!, JSON.stringify(out, null, 1));
console.log(Object.keys(out).length, "posiciones");
