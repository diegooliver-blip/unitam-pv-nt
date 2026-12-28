import fs from "node:fs";
import path from "node:path";
import catalogo from "../../datos-reales/derivados/erp-catalogo-letras.json";
import {
  estiloDeLetra,
  esEstiloCursivo,
  FUENTES_DE_BORDADO,
  type EstiloDeLetra,
} from "@/lib/fuentes-de-bordado";
import { familiaDeLaPrevia } from "@/lib/texto-junto-al-logo";

/* LAS FUENTES DE LA VISTA PREVIA DE CADA LETRA DEL ERP · `src/lib/fuentes-de-bordado.ts`
 * (comentario 4 de Diego, 28-dic-2026: «la cursiva no cambia con respecto a las
 * demás»). Causa raíz: la previa pedía la genérica `cursive`, que en Windows es
 * Comic Sans MS. Invariante: cada letra de `pvcatletras` tiene un estilo; cada
 * estilo, su @font-face en `src/styles-fuentes-bordado.css` con un archivo
 * .woff2 que existe en public/ (sin CDN); y ninguna previa cae a una genérica. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}

const RAIZ = path.resolve(import.meta.dirname, "../..");
const CSS = fs.readFileSync(path.join(RAIZ, "src/styles-fuentes-bordado.css"), "utf8");
const caras = [...CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => ({
  familia: /font-family:\s*"([^"]+)"/.exec(m[1]!)?.[1] ?? "",
  urls: [...m[1]!.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((u) => u[1]!),
}));
const familiasConCara = new Set(caras.map((c) => c.familia));

console.log("Cada estilo tiene su @font-face y su archivo servido localmente");
const estilos = Object.keys(FUENTES_DE_BORDADO) as EstiloDeLetra[];
for (const e of estilos) {
  const f = FUENTES_DE_BORDADO[e];
  const cara = caras.find((c) => c.familia === f.familia);
  comprobar(`${e}: @font-face «${f.familia}»`, !!cara);
  comprobar(
    `${e}: el @font-face apunta a ${f.archivo}`,
    !!cara && cara.urls.length === 1 && cara.urls[0] === f.archivo,
    cara?.urls.join(", "),
  );
  const ruta = path.join(RAIZ, "public", f.archivo);
  const existe = fs.existsSync(ruta);
  comprobar(`${e}: el archivo existe en public/`, existe, ruta);
  if (existe) {
    const b = fs.readFileSync(ruta);
    comprobar(
      `${e}: es un woff2 de verdad (firma wOF2, ${b.length} bytes)`,
      b.subarray(0, 4).toString("latin1") === "wOF2" && b.length > 5000,
    );
  }
  comprobar(`${e}: licencia libre y origen declarado`, f.licencia === "OFL-1.1" && f.origen.length > 10);
}
comprobar(
  "ningún @font-face sale a un CDN (todas las url son rutas locales /fuentes-bordado/)",
  caras.length > 0 && caras.every((c) => c.urls.every((u) => u.startsWith("/fuentes-bordado/"))),
);
comprobar(
  "un archivo distinto por estilo (la Cursiva ya no comparte letra con las demás)",
  new Set(estilos.map((e) => FUENTES_DE_BORDADO[e].archivo)).size === estilos.length,
);
comprobar(
  "styles.css importa las fuentes de bordado",
  /@import\s+["']\.\/styles-fuentes-bordado\.css["']/.test(
    fs.readFileSync(path.join(RAIZ, "src/styles.css"), "utf8"),
  ),
);

console.log("\nCada letra del catálogo del ERP tiene su fuente y no cae a la genérica");
const letras = (catalogo as { letras: { cve: string; nombre: string }[] }).letras;
comprobar(`el catálogo trae letras (${letras.length})`, letras.length >= 35);
for (const l of letras) {
  const e = estiloDeLetra(l.nombre);
  const fam = familiaDeLaPrevia(l.nombre);
  const primera = /^"([^"]+)"/.exec(fam)?.[1];
  comprobar(
    `${l.cve} «${l.nombre}» → ${e ?? "SIN ESTILO"}`,
    e != null && !!primera && familiasConCara.has(primera),
    fam,
  );
}

console.log("\nLas cursivas son cursivas y distintas de las demás");
const porNombre = (n: string) => estiloDeLetra(n);
comprobar("Cursiva Chica 10.5mm → cursiva", porNombre("Cursiva Chica 10.5mm") === "cursiva");
comprobar("Cursiva Grande 13mm → cursiva", porNombre("Cursiva Grande 13mm") === "cursiva");
comprobar("Script6 chica 7mm → script6", porNombre("Script6 chica 7mm") === "script6");
comprobar("NOM.CURSIVA \\ DEPTO.NORMAL → cursiva (la del nombre)", porNombre("NOM.CURSIVA \\ DEPTO.NORMAL") === "cursiva");
comprobar("CURSIVA / NORMA → cursiva", porNombre("CURSIVA / NORMA") === "cursiva");
comprobar("NORMAL / CURSIVA → normal", porNombre("NORMAL / CURSIVA") === "normal");
comprobar("Sm cooper extra grande 22mm → cooper", porNombre("Sm cooper extra grande 22mm") === "cooper");
comprobar("Western extra grande 15mm → western", porNombre("Western extra grande 15mm") === "western");
comprobar("Sager grande 8.5mm → sager", porNombre("Sager grande 8.5mm") === "sager");
comprobar("Especial Chica 10mm → especial", porNombre("Especial Chica 10mm") === "especial");
comprobar("cursiva y script6 se leen como «Cursiva»", esEstiloCursivo("cursiva") && esEstiloCursivo("script6"));
comprobar("normal y especial no", !esEstiloCursivo("normal") && !esEstiloCursivo("especial"));
comprobar(
  "la Cursiva no usa la misma familia que la Normal",
  familiaDeLaPrevia("Cursiva Chica 10.5mm") !== familiaDeLaPrevia("Normal Chica 7mm"),
);
comprobar(
  "las de forma sin confirmar están declaradas (placeholder honesto)",
  estilos.filter((e) => FUENTES_DE_BORDADO[e].forma === "sin confirmar").sort().join(",") ===
    "especial,sager",
);

console.log("\nNingún componente vuelve a pedir la genérica");
{
  const malos: string[] = [];
  const andar = (d: string) => {
    for (const n of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, n.name);
      if (n.isDirectory()) andar(p);
      else if (/\.(tsx?|css)$/.test(n.name)) {
        const s = fs.readFileSync(p, "utf8");
        if (/fontFamily:\s*["']cursive["']|return\s+["']cursive["']|font-family:\s*cursive/.test(s))
          malos.push(path.relative(RAIZ, p));
      }
    }
  };
  andar(path.join(RAIZ, "src"));
  comprobar("sin `cursive` genérica suelta en src/", malos.length === 0, malos.join(", "));
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
