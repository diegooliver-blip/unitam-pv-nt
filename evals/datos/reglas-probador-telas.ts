import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  telasDelProbador,
  telaDeLaPrenda,
  tejidosConColores,
  TEJIDOS_SIN_COLOR,
  ORDEN_TEJIDOS,
} from "@/lib/probador-telas/catalogo";

/* El catálogo del probador de telas: todo color real, con procedencia y foto
 * que existe; ningún tejido vacío sin motivo; el generador es determinista. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const RAIZ = process.cwd();
const JSON_TELAS = path.join(RAIZ, "datos-reales/derivados/probador-telas.json");
const telas = telasDelProbador();

comprobar("hay telas", telas.length > 0, `${telas.length}`);
const sinProc = telas.filter(
  (t) => !t.procedencia.sku || !t.procedencia.foto || !/^#[0-9A-F]{6}$/.test(t.colorHex),
);
comprobar(
  "todo color con SKU, foto y hex medido",
  sinProc.length === 0,
  sinProc.map((t) => t.id).join(", "),
);
const sinFoto = telas.filter((t) => !fs.existsSync(path.join(RAIZ, "public", t.procedencia.foto)));
comprobar(
  "la foto de cada color existe en public/",
  sinFoto.length === 0,
  sinFoto.map((t) => t.id).join(", "),
);
const ids = new Set(telas.map((t) => t.id));
comprobar("ids únicos", ids.size === telas.length);

for (const tej of ORDEN_TEJIDOS) {
  const n = telas.filter((t) => t.tejido === tej).length;
  comprobar(
    `tejido ${tej}: ${n} colores o motivo declarado`,
    n > 0 || Boolean(TEJIDOS_SIN_COLOR[tej]),
    n ? "" : (TEJIDOS_SIN_COLOR[tej] ?? "SIN MOTIVO"),
  );
}
comprobar(
  "tejidosConColores no lista tejidos vacíos",
  tejidosConColores().every((t) => telas.some((x) => x.tejido === t)),
);

const una = telas[0];
comprobar(
  "telaDeLaPrenda encuentra la tela de su SKU",
  telaDeLaPrenda(una.procedencia.sku)?.id === una.id,
);
comprobar(
  "telaDeLaPrenda acepta SKU de 15 (con talla)",
  telaDeLaPrenda(una.procedencia.sku + "CH")?.id === una.id,
);
comprobar(
  "telaDeLaPrenda sin SKU = null",
  telaDeLaPrenda(null) === null && telaDeLaPrenda("ZZZZZZZZZZZZZ") === null,
);

/* La tela de la prenda manda (Diego vio una camisa abrir en «Piqué de polo»). */
import { telaInicialDeLaPrenda } from "@/lib/probador-telas/catalogo";
for (const [sku, tejido] of [
  ["CACSML0A2203C", "gabardina"], // camisa casual: Borus (gabardina) en 162 de 184 artículos
  ["PLCSMLCJ6302C", "pique"], // playera polo
  ["BLCSML0A2414D", "mezclilla"], // blusa de mezclilla
  ["BAISTCBA6830U", "gabardina"], // bata industrial de gabardina
] as const) {
  const t = telaInicialDeLaPrenda(sku);
  comprobar(
    `${sku} abre en ${tejido} con SU color medido`,
    t?.tela.tejido === tejido && t.como === "exacta" && t.tela.skus.includes(sku),
    t ? `${t.tela.id} ${t.como}` : "null",
  );
}
comprobar("una camisa no abre en piqué", telaDeLaPrenda("CACSML0A2203C")?.tejido !== "pique");

/* Determinismo: correr el generador otra vez deja el JSON idéntico. */
const antes = fs.readFileSync(JSON_TELAS, "utf8");
execFileSync(
  process.execPath,
  [path.join(RAIZ, "node_modules/tsx/dist/cli.mjs"), "scripts/probador/generar-telas.ts"],
  {
    cwd: RAIZ,
    stdio: "ignore",
  },
);
comprobar("el generador es determinista", fs.readFileSync(JSON_TELAS, "utf8") === antes);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
