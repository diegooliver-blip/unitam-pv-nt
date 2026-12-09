import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  LADO_MAXIMO,
  MAX_BYTES_DE_ENTRADA,
  detectarFormato,
  formatoPorBytes,
  formatoPorNombre,
  mensajeDeArchivoGrande,
  type FormatoDeEntrada,
} from "@/lib/entrada-de-imagen";
import {
  ACCEPT_DE_ARCHIVO,
  FORMATOS_QUE_VIAJAN,
  motivoNoSePudoLeer,
} from "@/lib/formato-para-el-erp";

/* LA ENTRADA DE IMAGEN · `entrada-de-imagen.ts`.
 *
 * Lo que se prueba sin navegador: que el formato se sepa por los BYTES (los
 * celulares mandan MIMEs equivocados), que cada mensaje diga qué hacer, y que
 * TODA puerta de archivo del código use la misma lista y la misma función.
 * La decodificación de verdad se prueba en `e2e/formatos-de-entrada.spec.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const bytes = (...xs: (number | string)[]) =>
  new Uint8Array(
    xs.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])),
  );

console.log("\nLos archivos de prueba se reconocen por sus bytes");
const DIR = "e2e/fixtures/formatos";
const esperado: Record<string, FormatoDeEntrada> = {
  "logo.png": "png",
  "logo.jpg": "jpeg",
  "logo-exif-6.jpg": "jpeg",
  "logo.webp": "webp",
  "logo.gif": "gif",
  "logo.avif": "avif",
  "logo.tiff": "tiff",
  "logo.bmp": "bmp",
  "logo.svg": "svg",
  "logo.pdf": "pdf",
  "logo.heic": "heic",
  "logo-danado.png": "png",
};
const hay = new Set(readdirSync(DIR));
for (const [archivo, formato] of Object.entries(esperado)) {
  if (!hay.has(archivo)) {
    comprobar(`${archivo} existe`, false, "falta: node scripts/generar-formatos-de-entrada.mjs");
    continue;
  }
  const b = new Uint8Array(readFileSync(join(DIR, archivo)).subarray(0, 1024));
  const f = formatoPorBytes(b);
  comprobar(`${archivo} → ${formato}`, f === formato, f);
}

console.log("\nLos bytes mandan sobre el nombre y el MIME");
const heic = new Uint8Array(readFileSync(join(DIR, "logo.heic")).subarray(0, 1024));
comprobar(
  "un HEIC que llega como foto.jpg / image/jpeg sigue siendo HEIC",
  detectarFormato(heic, { nombre: "foto.jpg", mime: "image/jpeg" }) === "heic",
);
const png = new Uint8Array(readFileSync(join(DIR, "logo.png")).subarray(0, 1024));
comprobar(
  "un PNG como application/octet-stream sin extensión es PNG",
  detectarFormato(png, { nombre: "descarga", mime: "application/octet-stream" }) === "png",
);
comprobar(
  "si los bytes no dicen nada, cuenta la extensión",
  detectarFormato(bytes(0, 1, 2, 3), { nombre: "Logo.HEIC" }) === "heic",
);
comprobar("…o el MIME", formatoPorNombre("x", "image/tiff") === "tiff");
comprobar("y sin nada es desconocido", detectarFormato(bytes(1, 2, 3)) === "desconocido");

console.log("\nLas firmas que confunden");
comprobar(
  "AVIF que también declara mif1 es AVIF, no HEIC",
  formatoPorBytes(bytes(0, 0, 0, 0x20, "ftyp", "avif", 0, 0, 0, 0, "mif1", "miaf", "MA1B")) ===
    "avif",
);
comprobar(
  "HEIC con marca mayor mif1 y compatible heic",
  formatoPorBytes(bytes(0, 0, 0, 0x18, "ftyp", "mif1", 0, 0, 0, 0, "mif1", "heic")) === "heic",
);
comprobar(
  "TIFF big-endian (MM)",
  formatoPorBytes(bytes(0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8)) === "tiff",
);
comprobar(
  "SVG con BOM, declaración XML y comentario antes",
  formatoPorBytes(
    bytes(0xef, 0xbb, 0xbf, '<?xml version="1.0"?>\n<!-- hecho a mano -->\n<svg>'),
  ) === "svg",
);
comprobar("un HTML no es SVG", formatoPorBytes(bytes("<html><body><svg></svg>")) !== "svg");
comprobar("PDF con basura antes de %PDF-", formatoPorBytes(bytes("\n\n%PDF-1.7\n")) === "pdf");
comprobar("ICO", formatoPorBytes(bytes(0, 0, 1, 0, 1, 0, 16, 16)) === "ico");
comprobar("un texto que empieza con BM no basta para BMP", formatoPorBytes(bytes("BMW")) !== "bmp");

console.log("\nLos topes y sus mensajes");
comprobar("entra hasta 25 MB", MAX_BYTES_DE_ENTRADA === 25 * 1024 * 1024);
comprobar("sale a lo más de 4 000 px", LADO_MAXIMO === 4000);
const grande = mensajeDeArchivoGrande(31.4 * 1024 * 1024);
comprobar(
  "el de peso dice cuánto pesa y cuál es el tope",
  /31\.4 MB/.test(grande) && /25 MB/.test(grande),
  grande,
);
comprobar("y qué hacer", /WhatsApp|captura/.test(grande));
const danado = motivoNoSePudoLeer("logo.png", "image/png", "png");
comprobar("un PNG dañado se dice dañado, no «formato no aceptado»", /dañado/.test(danado), danado);
comprobar(
  "un PDF que no abre menciona contraseña",
  /contraseña/.test(motivoNoSePudoLeer("a.pdf", "application/pdf", "pdf")),
);

console.log("\nEl selector acepta lo que la puerta sabe abrir");
for (const x of [
  ".heic",
  ".heif",
  ".svg",
  ".pdf",
  ".tif",
  ".tiff",
  ".gif",
  ".bmp",
  ".avif",
  "image/heic",
  "application/pdf",
]) {
  comprobar(`accept incluye ${x}`, ACCEPT_DE_ARCHIVO.split(",").includes(x));
}
comprobar(
  "lo que viaja por el relevo sigue siendo solo PNG, JPEG y WEBP",
  FORMATOS_QUE_VIAJAN.length === 3 &&
    ["image/png", "image/jpeg", "image/webp"].every((m) =>
      (FORMATOS_QUE_VIAJAN as readonly string[]).includes(m),
    ),
);

console.log("\nTODA puerta de archivo usa la misma lista y la misma función");
const PUERTAS = [
  "src/routes/logotipo.tsx",
  "src/routes/logotipo_.banco.tsx",
  "src/routes/subir.$sesion.tsx",
  "src/components/erp/bordado/DeDondeSale.tsx",
];
for (const p of PUERTAS) {
  const t = readFileSync(p, "utf8");
  comprobar(`${p} usa ACCEPT_DE_ARCHIVO`, /accept=\{ACCEPT_DE_ARCHIVO\}/.test(t));
}
for (const p of [
  "src/routes/logotipo.tsx",
  "src/routes/logotipo_.banco.tsx",
  "src/routes/subir.$sesion.tsx",
  /* La lectura del archivo del estudio de bordado vive en `paso3/Logo.tsx`
   * desde que `Paso3Bordado.tsx` se partió por piezas. */
  "src/components/flujo/paso3/Logo.tsx",
  "src/components/erp/bordado/LlegaDelCelular.tsx",
]) {
  const t = readFileSync(p, "utf8");
  /* El celular entra por `prepararParaElRelevo`, que abre el archivo con la
   * MISMA `abrirFuente` que `normalizarImagen` (se comprueba abajo). */
  comprobar(`${p} pasa por normalizarImagen`, /normalizarImagen\(|prepararParaElRelevo\(/.test(t));
  comprobar(`${p} ya no lee con FileReader`, !/new FileReader\(/.test(t));
}
{
  const e = readFileSync("src/lib/entrada-de-imagen.ts", "utf8");
  const cuerpo = (f: string) =>
    e.slice(e.indexOf(`export async function ${f}(`)).split(String.fromCharCode(10) + "}")[0]!;
  comprobar(
    "normalizarImagen y prepararParaElRelevo abren con la misma abrirFuente",
    /abrirFuente\(/.test(cuerpo("normalizarImagen")) &&
      /abrirFuente\(/.test(cuerpo("prepararParaElRelevo")),
  );
}
const todo = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? todo(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : [],
  );
const fuentes = todo("src").map((p) => [p, readFileSync(p, "utf8")] as const);
/* UN SELECTOR DE ARCHIVOS nunca acepta `image/*` a secas. EL BOTÓN DE CÁMARA sí
 * (DEFINIDO-POR-DIEGO.md, 2026-12-02 · «Pedido desde foto o documento»: «Tomar
 * captura con dispositivo móvil», el celular sube la FOTO de la hoja): un
 * `<input capture>` no escoge archivo, abre la cámara, y con una lista de
 * formatos el celular deja de abrirla directo. Se le exige lo mismo que a las
 * demás puertas: que lo que tome pase por la misma apertura y sin FileReader. */
const conImagenASecas = fuentes.flatMap(([p, t]) =>
  [...t.matchAll(/accept="image\/\*"/g)].map((m) => ({
    p,
    t,
    /* Los atributos vecinos del mismo `<input>`. */
    esCamara: /\bcapture=/.test(t.slice(Math.max(0, m.index - 160), m.index + 160)),
  })),
);
const sueltos = conImagenASecas.filter((x) => !x.esCamara).map((x) => x.p);
comprobar("nadie acepta `image/*` a secas", sueltos.length === 0, sueltos.join(", "));
for (const { p, t } of conImagenASecas.filter((x) => x.esCamara)) {
  comprobar(
    `${p}: la foto de la cámara pasa por la misma puerta`,
    /normalizarImagen\(|prepararParaElRelevo\(/.test(t) && !/new FileReader\(/.test(t),
  );
}
/* El worker de HEIC sí lo importa arriba: el worker mismo ya es lo diferido. */
const estaticos = fuentes
  .filter(([p]) => !/-worker\.ts$/.test(p))
  .filter(([, t]) => /^import[^;]*from\s+["'](heic-to|libheif-js|utif2|pdfjs-dist)/m.test(t))
  .map(([p]) => p);
const directos = fuentes
  .filter(([p]) => !p.replace(/\\/g, "/").endsWith("lib/entrada-de-imagen.ts"))
  .filter(([, t]) => /^import\s+\{[^}]*\}\s+from\s+["']@\/lib\/entrada-de-imagen["']/m.test(t))
  .map(([p]) => p);
comprobar(
  "la puerta misma también se carga con import() en las pantallas",
  directos.length === 0,
  directos.join(", "),
);
comprobar(
  "HEIC, TIFF y PDF solo se cargan con import() (el bundle inicial no crece)",
  estaticos.length === 0,
  estaticos.join(", "),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
