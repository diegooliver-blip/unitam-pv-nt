/* «CALIBRAR» CON LA FOTO DEL MODELO (Diego, 2026-12-28, comentario 13).
 * Regla: src/lib/calibracion/calibrar-con-foto.ts, sobre fotos REALES de public/prendas.
 *
 *  F1  la silueta se lee (forma de torso, eje entre 40 y 60 %, torso medido).
 *  F2  todo punto recalibrado cae DENTRO de la silueta (la tela de esa foto).
 *  F3  izquierda/derecha de quien usa quedan de su lado del eje real de la foto
 *      (de frente su izquierda va a la derecha de la imagen; de espalda, al revés).
 *  F4  pecho izq y der son simétricos respecto al eje (|Δ| ≤ 1.5 %) y a la misma altura.
 *  F5  la manga cae entre el hombro y la punta de SU manga.
 *  F6  determinista: dos corridas dan lo mismo.
 *  Imprime la tabla de cifras por foto (lo que se reporta a Diego). */
import { existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
  analizarFoto,
  dentroDeLaSilueta,
  deCaja34,
  enSuLado,
  recalibrarPunto,
  rolDeZona,
  type VistaCalibrable,
} from "@/lib/calibracion/calibrar-con-foto";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const DIR = join(process.cwd(), "public", "prendas");
/* Los puntos de partida son los de una familia genérica (calibracion-de-dibujo.ts, polo). */
const DE_FRENTE: Array<[string, number, number]> = [
  ["Pecho izquierdo", 65, 28],
  ["Pecho derecho", 35, 28],
  ["Manga izquierda", 89, 30],
  ["Manga derecha", 11, 30],
  ["Cuello izquierdo", 57, 15],
  ["Bolsa izquierda", 66, 40],
];
const DE_ESPALDA: Array<[string, number, number]> = [
  ["Espalda centrada", 50, 35],
  ["Atrás del cuello", 50, 10],
];
const FOTOS: Array<[string, string, VistaCalibrable]> = [
  ["camisa MC", "CACSMC0A2203C-frente.webp", "Frente"],
  ["camisa MC espalda", "CACSMC0A2203C-espalda.webp", "Espalda"],
  ["polo", "PLCSCCHD1001C-frente.webp", "Frente"],
  ["camisa ejecutiva", "CAEJ", "Frente"],
  ["overol", "OVIS", "Frente"],
];

async function rgba(archivo: string) {
  const { data, info } = await sharp(join(DIR, archivo))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
}

import { readdirSync } from "node:fs";
const resolver = (n: string) =>
  n.endsWith(".webp")
    ? n
    : (readdirSync(DIR).find((f) => f.startsWith(n) && f.endsWith("-frente.webp")) ?? "");

let total = 0;
let dentro = 0;
let ladosOk = 0;
let ladosTotal = 0;
for (const [nombre, archivoBase, vista] of FOTOS) {
  const archivo = resolver(archivoBase);
  if (!archivo || !existsSync(join(DIR, archivo))) {
    comprobar(`${nombre}: foto ${archivoBase} existe`, false);
    continue;
  }
  const img = await rgba(archivo);
  const a = analizarFoto(img);
  console.log(
    `\n· ${nombre} (${archivo}) — forma ${a.L.forma}, eje ${a.L.eje} %, torso ${a.L.anchoTorsoAxilas ?? "—"} %, ${a.pctPorCmX ? a.pctPorCmX.toFixed(3) : "—"} %/cm`,
  );
  comprobar(`F1 ${nombre}: silueta de torso leída`, a.L.forma.startsWith("torso"));
  comprobar(`F1 ${nombre}: eje entre 40 y 60 %`, a.L.eje >= 40 && a.L.eje <= 60);
  const puntos = vista === "Frente" ? DE_FRENTE : DE_ESPALDA;
  const res = puntos.map(([z, x, y]) => recalibrarPunto(a, vista, z, { x, y }));
  for (const r of res) {
    total++;
    const enTela = dentroDeLaSilueta(a, deCaja34(r.despues, a.ancho, a.alto));
    if (enTela) dentro++;
    const lado = enSuLado(a, vista, r);
    if (lado !== null) {
      ladosTotal++;
      if (lado) ladosOk++;
    }
    const mov = Math.hypot(r.despues.x - r.antes.x, r.despues.y - r.antes.y).toFixed(1);
    console.log(
      `     ${r.rol.padEnd(13)} (${r.antes.x},${r.antes.y}) → (${r.despues.x},${r.despues.y})  Δ ${mov} %  ${r.regla}  tela:${enTela ? "sí" : "NO"}  lado:${lado === null ? "—" : lado ? "sí" : "NO"}`,
    );
    comprobar(`F2 ${nombre} ${r.rol}: dentro de la silueta`, enTela);
    if (lado !== null) comprobar(`F3 ${nombre} ${r.rol}: de su lado`, lado);
  }
  const pi = res.find((r) => r.rol === "pechoIzq");
  const pd = res.find((r) => r.rol === "pechoDer");
  if (pi && pd && pi.regla === "referencias" && pd.regla === "referencias") {
    const ejeCaja = a.L.eje;
    comprobar(
      `F4 ${nombre}: pechos simétricos al eje (${(pi.despues.x - ejeCaja).toFixed(1)} / ${(ejeCaja - pd.despues.x).toFixed(1)})`,
      Math.abs(pi.despues.x - ejeCaja - (ejeCaja - pd.despues.x)) <= 1.5 &&
        Math.abs(pi.despues.y - pd.despues.y) <= 0.5,
    );
  }
  for (const r of res.filter((x) => x.rol === "mangaIzq" || x.rol === "mangaDer")) {
    if (r.regla !== "referencias") continue;
    const m = a.L.mangas[(r.rol === "mangaIzq") === (vista === "Frente") ? "imgDer" : "imgIzq"]!;
    const p = deCaja34(r.despues, a.ancho, a.alto);
    const entre =
      p.x >= Math.min(m.hombro.x, m.punta.x) - 2 &&
      p.x <= Math.max(m.hombro.x, m.punta.x) + 2 &&
      p.y >= Math.min(m.hombro.y, m.punta.y) - 2 &&
      p.y <= Math.max(m.hombro.y, m.punta.y) + 2;
    comprobar(`F5 ${nombre} ${r.rol}: entre hombro y punta de su manga`, entre);
  }
  if (a.pctPorCmX == null && vista === "Frente")
    comprobar(
      `F7 ${nombre}: sin torso legible el pecho NO se inventa (sólo eje)`,
      !!pi && !!pd && pi.regla === "eje" && pd.regla === "eje",
    );
  const otra = puntos.map(([z, x, y]) => recalibrarPunto(analizarFoto(img), vista, z, { x, y }));
  comprobar(`F6 ${nombre}: determinista`, JSON.stringify(otra) === JSON.stringify(res));
}

/* F8 el papel de cada zona por su nombre del ERP (izq/der de quien usa). */
for (const [z, rol] of [
  ["Pecho izquierdo", "pechoIzq"],
  ["Frente lado derecho", "pechoDer"],
  ["Manga izquierda", "mangaIzq"],
  ["Puño derecho", "punoDer"],
  ["Atrás del cuello", "nuca"],
  ["Cuello izquierdo", "cuelloIzq"],
  ["Espalda", "espaldaCentro"],
  ["Pecho centrado", "otro"],
  ["Bolsa izquierda", "otro"],
] as const)
  comprobar(`F8 «${z}» → ${rol}`, rolDeZona(z) === rol);

console.log(
  `\nResumen: ${dentro}/${total} puntos dentro de la tela · ${ladosOk}/${ladosTotal} del lado correcto`,
);
if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
