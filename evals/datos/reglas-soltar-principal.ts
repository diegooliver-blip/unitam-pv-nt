import { readFileSync } from "node:fs";
import datosPorPrenda from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import {
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import { principalDeLaFila, posicionesDeLaZona } from "@/lib/posicion-principal";

/* v46 · SOLTAR = LA PRINCIPAL (Diego, 2026-12-01 noche: «Al soltar en un punto
 * verde se pone sola la posición principal de esa parte para ese modelo, con
 * "Pecho izquierdo · cambiar posición exacta" para elegir otra»). Sustituye
 * 2026-11-25 (noche) «soltar pregunta la posición exacta».
 * Correr: `tsx evals/datos/reglas-soltar-principal.ts`.
 *
 * (a) Para 3 modelos distintos (filipina, overol, camisa), soltar en el pecho
 *     izquierdo y en la espalda da la clave principal esperada, que es de esa
 *     zona y es de logotipo.
 * (b) El editor ya no abre la pregunta al soltar y ofrece el enlace. */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};
const datos = datosPorPrenda as unknown as PosicionesPorPrenda;

/** Lo que hace `activar` en el Editor al soltar sin posición exacta. */
const alSoltar = (sku: string, zona: string) => {
  const fila = posicionesDelMapa(sku).find((f) => f.nombre === zona);
  if (!fila) return { fila: null, clave: null };
  const marcas = marcasPrincipalesDeLaPrenda(datos, sku);
  const pop = usosDePosicionEnLaPrenda(sku, "0M");
  return { fila, clave: principalDeLaFila(fila, sku, marcas, pop.usos) };
};

/* Claves medidas sobre los datos reales del ERP (2026-12-01). */
const ESPERADAS: Array<[sku: string, prenda: string, zona: string, clave: string]> = [
  ["FICBU00L2801U", "filipina", "Pecho izquierdo", "0803QQ"],
  ["FICBU00L2801U", "filipina", "Espalda", "0801ZY"],
  ["OVISMLCA3811C", "overol", "Pecho izquierdo", "0803E0"],
  ["OVISMLCA3811C", "overol", "Espalda", "0803G6"],
  ["CACSML0B5501C", "camisa", "Pecho izquierdo", "0803O0"],
  ["CACSML0B5501C", "camisa", "Espalda", "0803R2"],
];

for (const [sku, prenda, zona, esperada] of ESPERADAS) {
  const { fila, clave } = alSoltar(sku, zona);
  if (!fila) {
    comprobar(`${prenda} ${sku} tiene «${zona}»`, false, "la zona no está en el mapa");
    continue;
  }
  const deLaZona = posicionesDeLaZona(fila, sku).find((x) => x.clave === clave);
  comprobar(
    `${prenda} · soltar en ${zona} → principal ${esperada}`,
    clave === esperada,
    `dio ${clave}`,
  );
  comprobar(
    `${prenda} · ${zona}: la principal es de la zona y de logotipo`,
    Boolean(deLaZona) && !/TEXTO/i.test(deLaZona?.descripcion ?? ""),
    deLaZona?.descripcion ?? "fuera de la zona",
  );
}

/* (b) El Editor: SOLTAR PREGUNTA (Diego, 2026-12-02: vuelve la regla del 25-nov
 * y sustituye «soltar pone sola la principal» del 1-dic) y TOCAR un punto verde
 * pregunta igual (Diego, 2026-12-04). Esta regla decía lo contrario desde el
 * 1-dic y quedó en rojo cuando Diego regresó la pregunta. */
const editor = readFileSync("src/components/flujo/paso3/Editor.tsx", "utf8");
comprobar(
  "soltar abre «¿En cuál posición exacta?» (preguntarAlSoltar)",
  /if \(g && preguntarAlSoltar\(parte, al\)\) return;/.test(editor),
);
comprobar(
  "tocar un punto verde pregunta igual que soltar",
  /if \(preguntarAlSoltar\(p\.parte, al\)\) return;\s+return ponerEnParte\(p\.parte\);/.test(
    editor,
  ),
);
comprobar(
  "el panel ofrece «cambiar posición exacta»",
  editor.includes("cambiar posición exacta") && editor.includes('data-testid="cambiar-exacta"'),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
