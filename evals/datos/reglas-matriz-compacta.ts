/* Espejo de `src/lib/matriz-compacta.ts` (hallazgo 49): la matriz de posiciones
 * que baja el navegador va empacada y, al armarse, sale IDÉNTICA a
 * `matriz-posiciones.json`. Si alguien importa el ERP y la compacta no se
 * rehízo (`node scripts/compactar-matriz.mjs`), aquí truena. */
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { expandirMatriz, type MatrizCompacta } from "@/lib/matriz-compacta";
import { POSICIONES, COBERTURA } from "@/lib/ajuste-logo";

let fallas = 0;
function comprobar(nombre: string, ok: boolean) {
  console.log(`${ok ? "ok   " : "FALLA"} ${nombre}`);
  if (!ok) fallas++;
}

const dir = "datos-reales/derivados/";
const original = JSON.parse(readFileSync(`${dir}matriz-posiciones.json`, "utf8"));
const compacta = JSON.parse(
  readFileSync(`${dir}matriz-posiciones.compacta.json`, "utf8"),
) as MatrizCompacta & { cobertura: unknown; hallazgo: unknown };

const armada = expandirMatriz(compacta);
comprobar(
  `mismas posiciones (${original.posiciones.length})`,
  armada.length === original.posiciones.length,
);
const distinta = armada.findIndex((p, i) => !isDeepStrictEqual(p, original.posiciones[i]));
comprobar(
  distinta < 0
    ? "cada posición idéntica, campo por campo y en el mismo orden de tallas"
    : `posición ${distinta} distinta`,
  distinta < 0,
);
comprobar(
  "el orden de las tallas se conserva",
  armada.every((p, i) =>
    isDeepStrictEqual(
      Object.keys(p.medidas as object),
      Object.keys(original.posiciones[i].medidas),
    ),
  ),
);
comprobar(
  "cobertura y hallazgo iguales",
  isDeepStrictEqual(compacta.cobertura, original.cobertura) &&
    isDeepStrictEqual(compacta.hallazgo, original.hallazgo),
);
comprobar(
  "POSICIONES de ajuste-logo es la original",
  isDeepStrictEqual(POSICIONES, original.posiciones),
);
comprobar(
  "COBERTURA de ajuste-logo es la original",
  isDeepStrictEqual(COBERTURA, original.cobertura),
);
comprobar(
  "las medidas no se comparten entre posiciones",
  new Set(armada.map((p) => p.medidas)).size === armada.length,
);
const tam = readFileSync(`${dir}matriz-posiciones.compacta.json`).length;
comprobar(`la compacta pesa menos de 1.2 MB (${(tam / 1e6).toFixed(2)} MB)`, tam < 1.2e6);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
