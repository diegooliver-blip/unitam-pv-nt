/* LA MATRIZ DE POSICIONES, EMPACADA PARA EL NAVEGADOR.
 *
 * `matriz-posiciones.json` pesa 3.1 MB ya minificado dentro del programa y se
 * baja en la carga inicial de la portada (hallazgo 49). Casi todo es repetición:
 * 5 782 posiciones con sólo 117 listas de genéricos distintas, 1 433 tablas de
 * medidas distintas y 516 medidas talla distintas. Aquí se guardan una sola vez
 * y cada posición apunta a ellas; `src/lib/matriz-compacta.ts` las vuelve a
 * armar, idénticas, al cargar el módulo. El original sigue siendo la fuente.
 *
 * Se corre solo al final de `npm run datos:importar`, o a mano:
 *   node scripts/compactar-matriz.mjs
 * `evals/datos/reglas-matriz-compacta.ts` falla si la compacta no reproduce
 * exactamente la original (por ejemplo, si se importó y no se compactó). */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(process.cwd(), "datos-reales", "derivados");
export const ORIGINAL = join(DIR, "matriz-posiciones.json");
export const COMPACTA = join(DIR, "matriz-posiciones.compacta.json");

export function compactar(doc) {
  const tablas = { textos: [], genericos: [], valores: [], tallas: [], medidas: [] };
  const idx = {
    textos: new Map(),
    genericos: new Map(),
    valores: new Map(),
    tallas: new Map(),
    medidas: new Map(),
  };
  const una = (t, llave, valor) => {
    if (!idx[t].has(llave)) {
      idx[t].set(llave, tablas[t].length);
      tablas[t].push(valor);
    }
    return idx[t].get(llave);
  };
  const campos = Object.keys(doc.posiciones[0]);
  const filas = doc.posiciones.map((p) => {
    const ks = Object.keys(p);
    if (ks.join() !== campos.join()) throw new Error(`campos distintos en ${p.idPosicionPrenda}`);
    return campos.map((c) => {
      const v = p[c];
      if (c === "genericos") return una("genericos", JSON.stringify(v), v);
      if (c === "medidas") {
        const plano = Object.entries(v).flatMap(([talla, m]) => {
          const mk = Object.keys(m).join();
          if (mk !== "ancho,alto,diametro") throw new Error(`medida rara en ${p.idPosicionPrenda}`);
          return [
            una("tallas", talla, talla),
            una("valores", JSON.stringify([m.ancho, m.alto, m.diametro]), [
              m.ancho,
              m.alto,
              m.diametro,
            ]),
          ];
        });
        return una("medidas", JSON.stringify(plano), plano);
      }
      // Un texto se guarda como su índice escrito en texto: en la fila, todo
      // texto es índice y todo número, booleano o null es el valor tal cual.
      if (typeof v === "string") return String(una("textos", v, v));
      return v;
    });
  });
  return {
    origen:
      "Compactada de matriz-posiciones.json por scripts/compactar-matriz.mjs; no se edita a mano.",
    cobertura: doc.cobertura,
    hallazgo: doc.hallazgo,
    campos,
    ...tablas,
    filas,
  };
}

export function escribirCompacta() {
  const doc = JSON.parse(readFileSync(ORIGINAL, "utf8"));
  writeFileSync(COMPACTA, `${JSON.stringify(compactar(doc))}\n`, "utf8");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) escribirCompacta();
