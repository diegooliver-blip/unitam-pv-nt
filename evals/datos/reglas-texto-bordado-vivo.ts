/* TEXTOS BORDADOS · el bridge contra la BASE VIVA (sólo SELECT).
 *
 * Corre las consultas de `/textos/letras` y `/textos/ancho-posicion` contra
 * SQL Server con las credenciales de .env.local (cargadas al proceso, nunca
 * impresas) y compara con el snapshot `erp-catalogo-letras.json` que usa la
 * lógica cuando no hay ERP. Sin VPN/credenciales, se declara y sale en 0.
 *
 *   npx tsx evals/datos/reglas-texto-bordado-vivo.ts
 */
import fs from "node:fs";
import * as C from "../../bridge/consultas-catalogo";
import { FUENTES_PARA_PRENDA } from "@/lib/texto-bordado";
import { anchoDelErpCm } from "@/lib/erp/textos-bordados";

try {
  for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)$/.exec(l);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, "$2");
  }
} catch {
  console.log("Sin .env.local: no se puede probar contra la base viva (declarado, no falla).");
  process.exit(0);
}

let fallas = 0;
const ok = (c: boolean, que: string, det = "") => {
  console.log(`${c ? "  ok  " : " FALLA"}  ${que}${det ? ` — ${det}` : ""}`);
  if (!c) fallas++;
};

let letras: Awaited<ReturnType<typeof C.letrasDeTexto>>;
try {
  letras = await C.letrasDeTexto();
} catch (e) {
  console.log(`Base viva inalcanzable (${(e as Error).name}): declarado, no falla.`);
  process.exit(0);
}
ok(letras.length === 16, "16 letras activas con caracteres en la base viva", `${letras.length}`);
const snap = new Set(FUENTES_PARA_PRENDA.map((f) => f.cve));
ok(
  letras.every((l) => snap.has(l.cve)),
  "las mismas claves que el snapshot",
  letras.map((l) => l.cve).join(","),
);
/* El ancho del snapshot = el del vivo para un texto de prueba en cada letra. */
for (const l of letras) {
  const x = new Map(l.caracteres.map((c) => [c[0], c[1]]));
  const t = "JUAN PEREZ";
  if (![...t].every((c) => x.has(c))) continue;
  const vivo = (Math.round([...t].reduce((s, c) => s + x.get(c)!, 0) * 10) / 10 + 3 + 4) / 10;
  ok(
    Math.abs(vivo - (anchoDelErpCm(t, l.cve) ?? -1)) < 0.001,
    `ancho de «${t}» en ${l.nombre}`,
    `${vivo} cm`,
  );
}
const anch = await C.anchoDePosicionParaTexto({
  query: new URLSearchParams({ sku10: "CACSML0A24", posicion: "0803O6", talla: "46" }),
});
ok(anch.anchoCm > 0, "ancho de posición responde (Ancho ?? Diámetro ?? 13)", JSON.stringify(anch));

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
