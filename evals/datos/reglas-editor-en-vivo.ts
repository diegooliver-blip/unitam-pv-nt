import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  aplicarHabilidad,
  HABILIDADES,
  interpretar,
  type Especial,
  type Habilidad,
  type Imagen,
} from "@/lib/editor-en-vivo";

/* 2026-10-29 · Editor en vivo del logotipo: cada habilidad hace lo que dice y
 * nada más. Lo encerrado se quita sin tocar el trazo (IoU = 1), lo blanco con
 * sombreado se queda, el color no mueve el alfa, los recortes y giros cuadran,
 * todo cabe en 300 ms a 1024², y lo que escribe el cliente en el mostrador se
 * entiende. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let fallas = 0;
const ok = (q: string, b: boolean, d = "") => {
  console.log(`${b ? "  ok  " : " FALLA"}  ${q}${d ? " — " + d : ""}`);
  if (!b) fallas++;
};

type Px = [number, number, number, number];
function lienzo(w: number, h: number, f: (x: number, y: number) => Px | null): Imagen {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = f(x, y);
      if (c) data.set(c, (y * w + x) * 4);
    }
  return { data, width: w, height: h };
}
const alfa = (img: Imagen, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3]!;
const ROJO: Px = [200, 20, 30, 255];
const BLANCO: Px = [255, 255, 255, 255];
const BLANCO_RGB = { r: 255, g: 255, b: 255 };
const radio = (x: number, y: number, c: number) => Math.hypot(x + 0.5 - c, y + 0.5 - c);

/** IoU de las máscaras (alfa ≥ 128) restringidas a `dentro`. */
function iou(a: Imagen, b: Imagen, dentro: (x: number, y: number) => boolean) {
  let i = 0;
  let u = 0;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) {
      if (!dentro(x, y)) continue;
      const pa = alfa(a, x, y) >= 128;
      const pb = alfa(b, x, y) >= 128;
      if (pa && pb) i++;
      if (pa || pb) u++;
    }
  return u ? i / u : 1;
}
function mismosBytes(a: Imagen, b: Imagen) {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
}
function mismoAlfa(a: Imagen, b: Imagen) {
  for (let i = 3; i < a.data.length; i += 4) if (a.data[i] !== b.data[i]) return false;
  return true;
}
function luzMedia(img: Imagen) {
  let s = 0;
  let n = 0;
  for (let i = 0; i < img.data.length; i += 4)
    if (img.data[i + 3]! >= 128) {
      s += 0.2126 * img.data[i]! + 0.7152 * img.data[i + 1]! + 0.0722 * img.data[i + 2]!;
      n++;
    }
  return s / Math.max(1, n);
}

/* 1) Anillo rojo con el interior blanco plano → el interior se va, el anillo
 *    queda idéntico. Con el color de fondo dado y estimado (halo blanco). */
const esAnillo = (x: number, y: number) => radio(x, y, 100) >= 60 && radio(x, y, 100) < 80;
const anillo = lienzo(200, 200, (x, y) => {
  const r = radio(x, y, 100);
  return r < 60 ? BLANCO : r < 80 ? ROJO : null;
});
{
  const r = aplicarHabilidad(anillo, "quitar-fondo-entre-secciones", { colorFondo: BLANCO_RGB });
  let interior = 0;
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 200; x++)
      if (radio(x, y, 100) < 58 && alfa(r.imagen, x, y) === 0) interior++;
  let total = 0;
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) if (radio(x, y, 100) < 58) total++;
  const i = iou(anillo, r.imagen, esAnillo);
  ok(
    `anillo: el interior blanco queda transparente`,
    r.cambio && interior === total,
    `${interior}/${total} · ${r.nota}`,
  );
  ok(`anillo: el anillo intacto (IoU = 1)`, i === 1, `IoU ${i.toFixed(4)}`);
  let colorIgual = true;
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 200; x++)
      if (esAnillo(x, y))
        for (let c = 0; c < 4; c++)
          if (r.imagen.data[(y * 200 + x) * 4 + c] !== anillo.data[(y * 200 + x) * 4 + c])
            colorIgual = false;
  ok(`anillo: los píxeles del anillo ni cambian de color`, colorIgual);
}
{
  /* Sin color de fondo: un halo blanco de 2 px afuera delata el fondo. */
  const conHalo = lienzo(200, 200, (x, y) => {
    const r = radio(x, y, 100);
    return r < 60 ? BLANCO : r < 80 ? ROJO : r < 82 ? BLANCO : null;
  });
  const r = aplicarHabilidad(conHalo, "quitar-fondo-entre-secciones");
  ok(
    `anillo con halo, fondo estimado: quita el interior`,
    r.cambio && alfa(r.imagen, 100, 100) === 0,
    r.nota,
  );
  const sinPista = aplicarHabilidad(anillo, "quitar-fondo-entre-secciones");
  ok(
    `anillo sin pista del fondo: no toca nada y lo dice`,
    !sinPista.cambio && mismosBytes(sinPista.imagen, anillo),
    sinPista.nota,
  );
}

/* 2) Círculo blanco con sombreado gris dentro de un anillo (el oso blanco con
 *    sombras): NO se borra, ni con gradiente lineal ni radial. */
for (const [nombre, gris] of [
  ["lineal", (_x: number, y: number) => 255 - (105 * (y - 40)) / 120],
  ["radial", (x: number, y: number) => 255 - (105 * radio(x, y, 100)) / 60],
] as const) {
  const oso = lienzo(200, 200, (x, y) => {
    const r = radio(x, y, 100);
    if (r < 60) {
      const v = Math.round(gris(x, y));
      return [v, v, v, 255];
    }
    return r < 80 ? ROJO : null;
  });
  const r = aplicarHabilidad(oso, "quitar-fondo-entre-secciones", { colorFondo: BLANCO_RGB });
  ok(
    `oso blanco con sombreado ${nombre}: no se borra`,
    !r.cambio && mismosBytes(r.imagen, oso),
    r.nota,
  );
}

/* 3) Mejorar luz sube la luz de un logo oscuro y no cambia el alfa; lo mismo
 *    vale para todas las habilidades de color. */
const oscuro = lienzo(160, 160, (x, y) => {
  const r = radio(x, y, 80);
  if (r >= 70) return null;
  const v = 20 + Math.round((60 * x) / 160);
  return [v, Math.round(v * 0.6), v + 30, r > 68 ? 120 : 255];
});
{
  const r = aplicarHabilidad(oscuro, "mejorar-luz");
  const antes = luzMedia(oscuro);
  const despues = luzMedia(r.imagen);
  ok(
    `mejorar luz: sube la luz media`,
    r.cambio && despues > antes * 1.5,
    `${antes.toFixed(1)} → ${despues.toFixed(1)} · ${r.nota}`,
  );
  ok(`mejorar luz: alfa intacto`, mismoAlfa(oscuro, r.imagen));
  let bajo128 = true;
  for (let i = 0; i < oscuro.data.length; i += 4)
    if (oscuro.data[i + 3]! < 128)
      for (let c = 0; c < 3; c++) if (r.imagen.data[i + c] !== oscuro.data[i + c]) bajo128 = false;
  ok(`mejorar luz: no toca píxeles con alfa < 128`, bajo128);
}
const { data: datosReal, info } = await sharp(
  readFileSync(`${RAIZ}/evals/logos-de-prueba/01-recorte.png`),
)
  .ensureAlpha()
  .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
  .raw()
  .toBuffer({ resolveWithObject: true });
const real: Imagen = {
  data: new Uint8ClampedArray(datosReal),
  width: info.width,
  height: info.height,
};
for (const id of ["mejorar-luz", "mas-contraste", "mas-nitidez", "colores-vivos"] as Habilidad[])
  for (const [nombre, img] of [
    ["logo oscuro", oscuro],
    ["01-recorte", real],
  ] as const) {
    const r = aplicarHabilidad(img, id);
    let bajo128 = true;
    for (let i = 0; i < img.data.length; i += 4)
      if (img.data[i + 3]! < 128)
        for (let c = 0; c < 3; c++) if (r.imagen.data[i + c] !== img.data[i + c]) bajo128 = false;
    ok(
      `${id} en ${nombre}: alfa intacto y nada bajo 128`,
      mismoAlfa(img, r.imagen) && bajo128 && r.imagen.width === img.width,
      r.nota,
    );
  }

/* 4) Recortar orillas al contenido + 3 %; girar cambia ancho↔alto y cuatro
 *    giros (o dos espejos) regresan la misma imagen. */
{
  const chico = lienzo(300, 200, (x, y) =>
    x >= 100 && x < 200 && y >= 50 && y < 110 ? ROJO : null,
  );
  const r = aplicarHabilidad(chico, "recortar-orillas");
  ok(
    `recortar orillas: 100×60 + 3 % → 106×66`,
    r.cambio && r.imagen.width === 106 && r.imagen.height === 66,
    `${r.imagen.width}×${r.imagen.height}`,
  );
  const otra = aplicarHabilidad(r.imagen, "recortar-orillas");
  ok(`recortar orillas otra vez: ya no sobra nada`, !otra.cambio, otra.nota);
  const g = aplicarHabilidad(chico, "girar-derecha").imagen;
  ok(`girar derecha: 300×200 → 200×300`, g.width === 200 && g.height === 300);
  let v = chico;
  for (let k = 0; k < 4; k++) v = aplicarHabilidad(v, "girar-derecha").imagen;
  ok(`4 giros a la derecha regresan la misma imagen`, mismosBytes(v, chico));
  const ida = aplicarHabilidad(
    aplicarHabilidad(real, "girar-derecha").imagen,
    "girar-izquierda",
  ).imagen;
  ok(`derecha + izquierda regresan la misma imagen`, mismosBytes(ida, real));
  const e2 = aplicarHabilidad(aplicarHabilidad(real, "espejo").imagen, "espejo").imagen;
  ok(`dos espejos regresan la misma imagen`, mismosBytes(e2, real));
}

/* 5) Quitar manchas: una mota de 3 px suelta se va y el cuerpo no se toca;
 *    un agujerito de 2 px dentro se tapa con el color de alrededor. */
{
  const mota = new Set(["20,20", "21,20", "20,21"]);
  const img = lienzo(200, 200, (x, y) => {
    if (mota.has(`${x},${y}`)) return [10, 10, 10, 255];
    if (radio(x, y, 110) < 60 && !(x === 110 && (y === 110 || y === 111))) return ROJO;
    return null;
  });
  const r = aplicarHabilidad(img, "quitar-manchas");
  const cuerpo = (x: number, y: number) =>
    radio(x, y, 110) < 60 && !(x === 110 && (y === 110 || y === 111));
  ok(
    `quitar manchas: la mota de 3 px se va`,
    r.cambio && alfa(r.imagen, 20, 20) === 0 && alfa(r.imagen, 21, 20) === 0,
    r.nota,
  );
  ok(`quitar manchas: el cuerpo intacto (IoU = 1)`, iou(img, r.imagen, cuerpo) === 1);
  const i = (111 * 200 + 110) * 4;
  ok(
    `quitar manchas: el agujerito se tapa con el rojo vecino`,
    alfa(r.imagen, 110, 110) === 255 && r.imagen.data[i] === 200 && r.imagen.data[i + 1] === 20,
  );
}

/* 6) Reescanear el límite: una franja blanca pegada a la orilla se va y se
 *    recorta al contorno; la mota lejana también se va. */
{
  const AZUL: Px = [20, 60, 180, 255];
  const img = lienzo(300, 240, (x, y) => {
    if (x < 16) return BLANCO;
    if (x >= 280 && x < 283 && y >= 10 && y < 13) return AZUL;
    const r = radio(x - 30, y, 120);
    return r < 50 ? AZUL : r < 52 ? BLANCO : null;
  });
  const r = aplicarHabilidad(img, "reescanear-limite");
  let blancos = 0;
  let azules = 0;
  for (let i = 0; i < r.imagen.data.length; i += 4) {
    const d = r.imagen.data;
    if (d[i + 3]! >= 128 && d[i]! > 240 && d[i + 2]! > 240) blancos++;
    if (d[i + 3]! >= 128 && d[i + 2] === 180) azules++;
  }
  let azulesAntes = 0;
  for (let y = 0; y < 240; y++)
    for (let x = 0; x < 300; x++) if (radio(x - 30, y, 120) < 50) azulesAntes++;
  ok(
    `reescanear: la franja de la orilla y el halo se van`,
    r.cambio && blancos === 0,
    `quedan ${blancos} px blancos · ${r.nota}`,
  );
  ok(`reescanear: el cuerpo azul completo`, azules === azulesAntes, `${azules}/${azulesAntes}`);
  ok(
    `reescanear: recorta al contorno`,
    r.imagen.width < 120 && r.imagen.height < 120,
    `${r.imagen.width}×${r.imagen.height}`,
  );
}
{
  /* Letras blancas sobre transparente con un filo azul al lado: el blanco ES
   * dibujo (toca lo transparente pero no es franja angosta) y se queda. */
  const AZUL: Px = [20, 60, 180, 255];
  const img = lienzo(200, 120, (x, y) => {
    if (y >= 30 && y < 90 && x >= 20 && x < 90) return BLANCO;
    if (y >= 30 && y < 90 && x >= 110 && x < 180) return AZUL;
    if (y >= 90 && y < 93 && x >= 20 && x < 180) return BLANCO;
    return null;
  });
  const r = aplicarHabilidad(img, "reescanear-limite");
  let blancos = 0;
  for (let i = 0; i < r.imagen.data.length; i += 4)
    if (r.imagen.data[i + 3]! >= 128 && r.imagen.data[i]! === 255 && r.imagen.data[i + 2]! === 255)
      blancos++;
  ok(
    `reescanear: un bloque blanco del dibujo se queda`,
    blancos >= 70 * 60,
    `${blancos} px blancos · ${r.nota}`,
  );
}

/* 7) Tiempos a 1024² con un logo realista (anillos, huecos, motas). */
{
  const S = 1024;
  const grande = lienzo(S, S, (x, y) => {
    const r = radio(x, y, 512);
    if (x % 97 === 0 && y % 89 === 0) return [0, 0, 0, 255];
    if (r < 200) return BLANCO;
    if (r < 300) return [Math.round((x * 255) / S), 40, Math.round((y * 255) / S), 255];
    if (r < 420) return [30, 30, 30, 255];
    if (r < 424) return BLANCO;
    return null;
  });
  const ids = [...new Set<Habilidad>([...HABILIDADES.map((h) => h.id), "girar-izquierda"])];
  for (const id of ids) {
    const t0 = performance.now();
    aplicarHabilidad(grande, id);
    const ms = performance.now() - t0;
    ok(`${id} a 1024² < 300 ms`, ms < 300, `${ms.toFixed(0)} ms`);
  }
}

/* 8) Frases reales de mostrador. */
const FRASES: [string, Habilidad[], Especial[]][] = [
  ["quitale el fondo de adentro de las letras", ["quitar-fondo-entre-secciones"], []],
  ["la o todavía tiene blanco", ["quitar-fondo-entre-secciones"], []],
  ["Kitale lo blanco que quedo entre las letras", ["quitar-fondo-entre-secciones"], []],
  ["está muy oscuro", ["mejorar-luz"], []],
  ["dale más luz", ["mejorar-luz"], []],
  ["que se vea más nítido", ["mas-nitidez"], []],
  ["se ve borroso", ["mas-nitidez"], []],
  ["recorta lo que sobra", ["recortar-orillas"], []],
  ["vuelve a escanear el logo", ["reescanear-limite"], []],
  ["quedó mal recortado, todavía tiene fondo en la orilla", ["reescanear-limite"], []],
  ["gíralo", ["girar-derecha"], []],
  ["gíralo a la izquierda", ["girar-izquierda"], []],
  ["ponlo como espejo", ["espejo"], []],
  ["deshaz", [], ["deshacer"]],
  ["regrésalo como estaba", [], ["deshacer"]],
  ["ctrl+z", [], ["deshacer"]],
  ["mejor empezar de nuevo", [], ["original"]],
  ["regrésalo al original", [], ["original"]],
  ["hazla nueva", [], ["reconstruir"]],
  ["convertir la imagen a una nueva", [], ["reconstruir"]],
  ["vectorízala de nuevo", [], ["reconstruir"]],
  ["usa la foto como la subí", [], ["imagen-del-cliente"]],
  ["déjala tal cual", [], ["imagen-del-cliente"]],
  ["continuar con la imagen del cliente", [], ["imagen-del-cliente"]],
  ["quítale las manchitas", ["quitar-manchas"], []],
  ["tiene puntitos negros alrededor", ["quitar-manchas"], []],
  ["más contraste y colores más vivos", ["mas-contraste", "colores-vivos"], []],
  [
    "quítale el fondo de adentro y dale más luz",
    ["quitar-fondo-entre-secciones", "mejorar-luz"],
    [],
  ],
  ["los colores se ven deslavados", ["colores-vivos"], []],
];
for (const [frase, h, e] of FRASES) {
  const r = interpretar(frase);
  const bien =
    JSON.stringify(r.habilidades) === JSON.stringify(h) &&
    JSON.stringify(r.especiales) === JSON.stringify(e);
  ok(
    `«${frase}»`,
    bien,
    `${[...r.especiales, ...r.habilidades].join(" → ") || "nada"} · ${r.respuesta}`,
  );
}
{
  const r = interpretar("asdf el perro de mi tía");
  ok(
    `frase sin sentido: vacía y ofrece opciones`,
    !r.habilidades.length && !r.especiales.length && /Puedo/.test(r.respuesta),
    r.respuesta,
  );
}
ok(
  `chips: «Girar a la izquierda» sin chip`,
  !HABILIDADES.some((h) => h.id === "girar-izquierda"),
  `${HABILIDADES.length} chips`,
);

/* MEJORAR LUZ NUNCA OSCURECE (Diego, 2026-10-29: «siempre, MEJORÁNDOLA»).
 * Un logotipo claro con delineado oscuro, como BIMBO: la primera versión
 * estiraba desde el punto negro y hundía los rojos. Ningún canal de ningún
 * píxel opaco puede bajar; y uno un poco apagado, sube. */
for (const [nombre, tope] of [
  ["claro con delineado", 255],
  ["apagado con delineado", 200],
] as const) {
  const k = (v: number) => Math.round((v * tope) / 255);
  const claro = lienzo(160, 120, (x, y) => {
    if (x < 8 || y < 8 || x > 151 || y > 111) return [20, 24, 60, 255];
    return x < 80 ? [k(225), k(40), 50, 255] : [k(240), k(240), k(235), 255];
  });
  const r = aplicarHabilidad(claro, "mejorar-luz");
  let bajo = 0;
  for (let i = 0; i < claro.data.length; i += 4)
    if (claro.data[i + 3]! >= 128)
      for (let c = 0; c < 3; c++) if (r.imagen.data[i + c]! < claro.data[i + c]! - 1) bajo++;
  ok(
    `mejorar-luz en logo ${nombre}: ningún píxel se oscurece`,
    bajo === 0,
    `${bajo} canales bajaron · ${r.nota}`,
  );
  if (tope < 255)
    ok(
      `mejorar-luz en logo ${nombre}: sube la luz`,
      luzMedia(r.imagen) > luzMedia(claro) + 5,
      `${luzMedia(claro).toFixed(1)} → ${luzMedia(r.imagen).toFixed(1)}`,
    );
}

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
