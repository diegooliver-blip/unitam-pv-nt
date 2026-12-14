/* El tamaño de la imagen se lee de su CABECERA antes de decodificarla
 * (src/lib/dimensiones-de-cabecera.ts · auditoría del 2026-12-14).
 *   npx tsx evals/datos/reglas-dimensiones-de-cabecera.ts
 * Un PNG liso de 30 000 × 30 000 pesa KB, pasaba el tope de 25 MB y se iba a
 * `createImageBitmap`: 3.6 GB de píxeles. Aquí se arman a mano los bytes
 * mínimos de cada formato y se comprueba que el tamaño se lee sin decodificar
 * y que la puerta (`abrirFuente`) lo revisa antes que cualquier decodificador. */
import { readFileSync } from "node:fs";
import {
  dimensionesPorCabecera,
  esDemasiadoGrande,
  MAX_MEGAPIXELES,
  mensajeDeImagenEnorme,
} from "@/lib/dimensiones-de-cabecera";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const A = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >> 8) & 255];
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const B = (...partes: number[][]) => new Uint8Array(partes.flat());
const mide = (que: string, bytes: Uint8Array, ancho: number, alto: number) => {
  const d = dimensionesPorCabecera(bytes);
  comprobar(
    `${que}: ${ancho} × ${alto}`,
    d?.ancho === ancho && d?.alto === alto,
    JSON.stringify(d),
  );
};

const png = (w: number, h: number) =>
  B([0x89, ...A("PNG"), 13, 10, 26, 10], be32(13), A("IHDR"), be32(w), be32(h), [8, 6, 0, 0, 0]);
const gif = (w: number, h: number) => B(A("GIF89a"), le16(w), le16(h), [0, 0, 0]);
const bmp = (w: number, h: number) =>
  B(A("BM"), le32(54), [0, 0, 0, 0], le32(54), le32(40), le32(w), le32(h >>> 0), le16(1), le16(24));
const bmpViejo = (w: number, h: number) =>
  B(A("BM"), le32(26), [0, 0, 0, 0], le32(26), le32(12), le16(w), le16(h), le16(1), le16(24));
const segmento = (marca: number, cuerpo: number[]) => [
  0xff,
  marca,
  ...be16(cuerpo.length + 2),
  ...cuerpo,
];
const sof = (marca: number, w: number, h: number) =>
  segmento(marca, [8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
const jpeg = (w: number, h: number, marca = 0xc0, exif = 0) =>
  B(
    [0xff, 0xd8],
    segmento(0xe0, [...A("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    /* Un APP1 con una miniatura dentro que TRAE su propio SOF: no se confunde. */
    exif
      ? segmento(0xe1, [
          ...A("Exif"),
          0,
          0,
          0xff,
          0xd8,
          ...sof(0xc0, 160, 120),
          ...Array(exif).fill(0),
        ])
      : [],
    segmento(0xdb, Array(65).fill(1)),
    sof(marca, w, h),
    [0xff, 0xda, 0, 2],
  );
const riff = (trozo: string, cuerpo: number[]) =>
  B(A("RIFF"), le32(cuerpo.length + 12), A("WEBP"), A(trozo), le32(cuerpo.length), cuerpo);
const webpVp8 = (w: number, h: number) =>
  riff("VP8 ", [0x10, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h), 0, 0, 0, 0]);
const webpVp8l = (w: number, h: number) =>
  riff("VP8L", [0x2f, ...le32(((w - 1) | ((h - 1) << 14)) >>> 0), 0, 0, 0, 0, 0]);
const webpVp8x = (w: number, h: number) =>
  riff("VP8X", [0x10, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]);
const tiff = (w: number, h: number, chico = true, largo = true) => {
  const n16 = chico ? le16 : be16;
  const n32 = chico ? le32 : be32;
  const entrada = (etiqueta: number, v: number) =>
    largo
      ? [...n16(etiqueta), ...n16(4), ...n32(1), ...n32(v)]
      : [...n16(etiqueta), ...n16(3), ...n32(1), ...n16(v), 0, 0];
  return B(
    A(chico ? "II" : "MM"),
    n16(42),
    n32(8),
    n16(2),
    entrada(256, w),
    entrada(257, h),
    n32(0),
  );
};
const heic = (w: number, h: number) =>
  B(
    be32(24),
    A("ftypheic"),
    [0, 0, 0, 0],
    A("heicmif1"),
    be32(40),
    A("meta"),
    [0, 0, 0, 0],
    /* una miniatura y la imagen: gana la más grande */
    be32(20),
    A("ispe"),
    [0, 0, 0, 0],
    be32(160),
    be32(120),
    be32(20),
    A("ispe"),
    [0, 0, 0, 0],
    be32(w),
    be32(h),
  );

console.log("— CADA FORMATO DICE SU TAMAÑO EN LA CABECERA —");
mide("1 · PNG (IHDR)", png(640, 480), 640, 480);
mide("2 · PNG de 30 000 × 30 000", png(30_000, 30_000), 30_000, 30_000);
mide("3 · JPEG base (SOF0)", jpeg(1200, 900), 1200, 900);
mide("4 · JPEG progresivo (SOF2)", jpeg(4000, 3000, 0xc2), 4000, 3000);
mide("5 · JPEG con EXIF y miniatura por delante", jpeg(8000, 6000, 0xc0, 3000), 8000, 6000);
mide("6 · GIF", gif(500, 300), 500, 300);
mide("7 · WebP con pérdida (VP8)", webpVp8(1024, 768), 1024, 768);
mide("8 · WebP sin pérdida (VP8L)", webpVp8l(16_000, 9_000), 16_000, 9_000);
mide("9 · WebP extendido (VP8X)", webpVp8x(40_000, 40_000), 40_000, 40_000);
mide("10 · BMP", bmp(800, 600), 800, 600);
mide("11 · BMP de arriba hacia abajo (alto negativo)", bmp(800, -600), 800, 600);
mide("12 · BMP de cabecera vieja (OS/2)", bmpViejo(320, 200), 320, 200);
mide("13 · TIFF II con LONG (etiquetas 256/257)", tiff(50_000, 40_000), 50_000, 40_000);
mide("14 · TIFF MM con SHORT", tiff(3000, 2000, false, false), 3000, 2000);
mide("15 · HEIC (caja ispe, la mayor)", heic(4032, 3024), 4032, 3024);

console.log("— LO QUE NO SE SABE, NO SE INVENTA —");
comprobar(
  "16 · bytes que no son imagen: null",
  dimensionesPorCabecera(B(A("%PDF-1.7 hola mundo cualquiera cosa"))) == null,
);
comprobar(
  "17 · PNG truncado antes del IHDR: null",
  dimensionesPorCabecera(png(10, 10).subarray(0, 18)) == null,
);
comprobar(
  "18 · JPEG sin SOF: null",
  dimensionesPorCabecera(
    B([0xff, 0xd8], segmento(0xe0, A("JFIF")), [0xff, 0xda, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]),
  ) == null,
);
comprobar("19 · vacío: null", dimensionesPorCabecera(new Uint8Array(0)) == null);
{
  /* Un TIFF cuyo directorio apunta a sí mismo no nos atrapa. */
  const ciclo = tiff(100, 100);
  ciclo.set(le32(8), ciclo.length - 4);
  const t0 = performance.now();
  const d = dimensionesPorCabecera(ciclo);
  comprobar(
    "20 · TIFF con un ciclo de directorios termina",
    d?.ancho === 100 && performance.now() - t0 < 100,
  );
  const basura = new Uint8Array(1024 * 1024).fill(0xff);
  basura[1] = 0xd8;
  const t1 = performance.now();
  dimensionesPorCabecera(basura);
  comprobar("21 · 1 MB de relleno FF no traba la lectura", performance.now() - t1 < 300);
}

console.log("— EL TOPE —");
comprobar(
  "22 · 30 000 × 30 000 (900 MP) no entra",
  esDemasiadoGrande({ ancho: 30_000, alto: 30_000 }),
);
comprobar(
  "23 · una foto de celular de 50 MP (8160 × 6120) entra",
  !esDemasiadoGrande({ ancho: 8160, alto: 6120 }),
);
comprobar("24 · 12 MP (4032 × 3024) entra", !esDemasiadoGrande({ ancho: 4032, alto: 3024 }));
comprobar(
  "25 · una tira de 100 000 × 10 no entra (lado desmesurado)",
  esDemasiadoGrande({ ancho: 100_000, alto: 10 }),
);
comprobar(
  `26 · el tope es de ${MAX_MEGAPIXELES} MP`,
  esDemasiadoGrande({ ancho: 8000, alto: 7501 }) && !esDemasiadoGrande({ ancho: 8000, alto: 7500 }),
);
comprobar(
  "27 · el mensaje es para mostrador y dice la medida",
  /^La imagen es demasiado grande: mide 30,000 × 30,000 px \(900 megapíxeles\)/.test(
    mensajeDeImagenEnorme({ ancho: 30_000, alto: 30_000 }),
  ),
  mensajeDeImagenEnorme({ ancho: 30_000, alto: 30_000 }),
);

console.log("— LA PUERTA LO REVISA ANTES DE DECODIFICAR —");
{
  const ts = readFileSync("src/lib/entrada-de-imagen.ts", "utf8");
  const puerta = ts.slice(
    ts.indexOf("async function abrirFuente("),
    ts.indexOf("/** Dibuja la fuente con el lado mayor"),
  );
  const revisa = puerta.indexOf("esDemasiadoGrande(medida)");
  comprobar(
    "28 · `abrirFuente` mide por cabecera antes de HEIC, TIFF y `createImageBitmap`",
    revisa > 0 &&
      ["decodificarHeic(", "decodificarTiff(", "decodificarNativo("].every(
        (d) => puerta.indexOf(d) > revisa,
      ),
  );
  comprobar(
    "29 · el TIFF se lee entero para medirlo (su directorio va en cualquier parte)",
    /formato === "tiff" \? blob\.size/.test(puerta),
  );
  const tiffTs = ts.slice(ts.indexOf("async function decodificarTiff("));
  comprobar(
    "30 · el decodificador de TIFF vuelve a medir la página antes de `decodeImage`",
    tiffTs.indexOf("esDemasiadoGrande(declarada)") > 0 &&
      tiffTs.indexOf("esDemasiadoGrande(declarada)") < tiffTs.indexOf("UTIF.decodeImage("),
  );
  /* El QR del celular entra por la misma puerta, en el celular y al llegar. */
  comprobar(
    "31 · lo del QR pasa por la misma puerta (subir.$sesion, LlegaDelCelular, OyenteDelRelevo)",
    /prepararParaElRelevo\(/.test(readFileSync("src/routes/subir.$sesion.tsx", "utf8")) &&
      /normalizarImagen\(recibido\.dataUrl/.test(
        readFileSync("src/components/erp/bordado/LlegaDelCelular.tsx", "utf8"),
      ) &&
      /normalizarImagen\(r\.dataUrl/.test(
        readFileSync("src/components/erp/bordado/OyenteDelRelevo.tsx", "utf8"),
      ) &&
      /const a = await abrirFuente\(|await abrirFuente\(/.test(ts),
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) rota(s).`);
  process.exit(1);
}
console.log("\nTodo en orden: dimensiones por cabecera.");
