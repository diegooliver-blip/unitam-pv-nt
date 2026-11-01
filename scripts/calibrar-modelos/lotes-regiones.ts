/* LOTES DE «REGIONES COMPLETAS» (2026-10-26).
 *
 * Diego: «que TODOS los bordados se calibren y que NO queden sobre las bolsas
 * ni sobre botones ni desalineados respecto a su familia». Cuello, manga y
 * puño ya se midieron por silueta; aquí se reparten las DEMÁS zonas de cada
 * familia (pecho, bolsas, espalda, pierna, gorra…) para medirlas en la foto
 * representante de cada silueta (`grupos.json`, frente y espalda; de lado sólo
 * hay manga y puño, ya medidos).
 *
 * Cada renglón del lote: `<foto>\t<clase>\t<zona-1>, <zona-2>, …` con las
 * claves que el medidor llena en `zonas` (ver INSTRUCCIONES.md). Las zonas
 * salen de `CALIBRACION[clase]` (`calibracion-de-dibujo.ts`): las mismas que
 * el ERP ofrece a esa familia, nada inventado.
 *
 *   npx tsx scripts/calibrar-modelos/lotes-regiones.ts   → lotes/regiones-<familia>-<n>.txt
 */
import { readFileSync, writeFileSync } from "node:fs";
import { CALIBRACION, calibracionDeLaPrenda } from "@/lib/calibracion-de-dibujo";
import { claveDeZona } from "@/lib/obstaculos-de-la-prenda";

const DIR = "scripts/calibrar-modelos";
const TAM = 25;
/** Cuello, manga, puño y atrás del cuello ya se miden con sus campos propios. */
const YA_MEDIDA = /^(Puño|Manga|Cuello derecho|Cuello izquierdo|Atrás del cuello)/i;
const FAMILIA: Record<string, string> = {
  PT_CAMISA: "camisas-blusas",
  PT_BLUSA: "camisas-blusas",
  PT_BATA: "batas-medicos",
  PT_HOSPITA: "batas-medicos",
  PT_PLAYERA: "playeras-polos",
  PT_CHAMARR: "chamarras-chalecos",
  PT_ACCESOR: "chamarras-chalecos",
  PT_OVEROL: "overoles-pantalones",
  PT_RESTAUR: "restaurante",
  PT_GORRA: "gorras-accesorios",
};
const VISTA = { frente: "Frente", espalda: "Espalda" } as const;
const DEL_MAPA = {
  frente: [
    "pecho-derecho",
    "pecho-izquierdo",
    "frente-centrado",
    "parte-baja-derecha",
    "parte-baja-izquierda",
  ],
  espalda: ["espalda"],
};

const grupos = JSON.parse(readFileSync(`${DIR}/grupos.json`, "utf8")) as Record<string, string[][]>;
const porFamilia = new Map<string, string[]>();
const sinFamilia: string[] = [];
for (const v of ["frente", "espalda"] as const) {
  for (const grupo of grupos[v] ?? []) {
    const modelo = grupo[0]!;
    const cal = calibracionDeLaPrenda(modelo);
    const fam = cal ? (Object.keys(CALIBRACION).find((k) => CALIBRACION[k] === cal) ?? "") : "";
    if (!cal || !FAMILIA[fam]) {
      sinFamilia.push(`${modelo}-${v}`);
      continue;
    }
    let zonas = [
      ...new Set(
        Object.values(cal.regiones)
          .filter((p) => p.vista === VISTA[v] && !YA_MEDIDA.test(p.zona))
          .map((p) => claveDeZona(p.zona)),
      ),
    ];
    /* Vista que la familia no calibra (frente de la playera y la polo): sus
     * posiciones se dibujan con las filas del mapa (`mapa-de-posiciones.ts`),
     * y por el nombre de esa fila se busca la zona del modelo. */
    if (!zonas.length) zonas = DEL_MAPA[v];
    if (!zonas.length) continue;
    const lista = porFamilia.get(FAMILIA[fam]!) ?? [];
    lista.push(
      `${modelo}-${v}\t${fam}\t${zonas.join(", ")}\t(${grupo.length} foto${grupo.length > 1 ? "s" : ""})`,
    );
    porFamilia.set(FAMILIA[fam]!, lista);
  }
}

let total = 0;
for (const [fam, lineas] of [...porFamilia].sort()) {
  const n = Math.ceil(lineas.length / TAM);
  const tam = Math.ceil(lineas.length / n);
  for (let i = 0; i < n; i++) {
    const trozo = lineas.slice(i * tam, (i + 1) * tam);
    writeFileSync(`${DIR}/lotes/regiones-${fam}-${i + 1}.txt`, trozo.join("\n") + "\n");
    total += trozo.length;
  }
  console.log(`${fam}: ${lineas.length} siluetas → ${n} lote(s)`);
}
console.log(`total ${total} siluetas`);
if (sinFamilia.length)
  console.log(`sin familia calibrada (no se reparten): ${sinFamilia.join(", ")}`);
