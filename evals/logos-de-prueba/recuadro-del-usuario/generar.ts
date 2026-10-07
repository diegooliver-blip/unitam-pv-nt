/* LABORATORIO I12 · familia «recuadro-del-usuario».
 *
 *   npx tsx evals/logos-de-prueba/recuadro-del-usuario/generar.ts
 *
 * Desde «Marca tu logotipo» la persona encierra el logotipo con un recuadro y
 * ESE recorte entra al pipeline. Se simula sobre casos del banco que ya traen
 * su caja verdadera y un solo logotipo: la caja + un margen de 5–25 % del lado
 * por orilla con ±5 % de ruido; uno de cada seis casos corta la tinta por UNA
 * orilla (0–3 % del lado), el error humano que hay que ver. Semilla fija:
 * mismo comando, mismos bytes (sha256 por caso).
 *
 * Lee `evals/laboratorio/banco.json` SIN modificarlo (las familias actuales no
 * cambian); las imágenes van a `evals/laboratorio/banco/rec-*.png` (fuera de
 * git) y la lista a `banco-recuadro.json` junto a este archivo, que lleva los
 * recortes Y sus casos padre, para correr el MISMO caso sobre la foto
 * completa. Máscara y verdad se llevan al recorte con el mismo
 * desplazamiento. PNG: el lienzo del navegador no recomprime el recorte.
 *
 * Vive aquí y no en `generar-banco.ts` porque `evals/laboratorio/` no es de
 * este dominio: petición al orquestador de integrarla como `--solo`. */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { type CasoDelBanco, type Caja4, azar } from "../../laboratorio/comun";

const AQUI = dirname(fileURLToPath(import.meta.url));
const LAB = join(AQUI, "..", "..", "laboratorio");
const BANCO = join(LAB, "banco");
const SEMILLA = 0x1ab0_2026 ^ 0x12ec;
mkdirSync(BANCO, { recursive: true });

const todos = (JSON.parse(readFileSync(join(LAB, "banco.json"), "utf8")) as { casos: CasoDelBanco[] }).casos;
const uno = (c: CasoDelBanco) => c.ref.hayLogo && c.ref.nLogos === 1 && c.ref.caja !== null;
const elegir = (cat: string, cada: number, veces = 1) =>
  todos
    .filter((c) => c.categoria === cat && uno(c))
    .filter((_, i) => i % cada === 0)
    .flatMap((c) => Array.from({ length: veces }, (_, v) => [c, v] as const));
const padres = [...elegir("original", 1, 2), ...elegir("sintetico", 3), ...elegir("bordado-tela-oscura", 2), ...elegir("baja-resolucion", 5)];

const rnd = azar(SEMILLA);
type Rec = CasoDelBanco & { padre?: string; cortaLaTinta?: boolean; recuadro?: Caja4; deRecuadro?: string };
const casos: Rec[] = [];
/* I13 (C): el MISMO recuadro con 50 % de su lado por orilla, como entrada. */
const ampliados: Rec[] = [];
const AMPLIACION = 0.5;
const usados = new Set<string>();
let k = 0;
for (const [p, v] of padres) {
  const ruta = join(LAB, p.foto);
  if (!existsSync(ruta)) throw new Error(`falta ${ruta}: genera el banco primero`);
  const meta = await sharp(ruta).metadata();
  const W = meta.width!, H = meta.height!;
  const [a0, b0, a1, b1] = p.ref.caja!;
  const lw = a1 - a0, lh = b1 - b0;
  const corta = k % 6 === 5 ? Math.floor(rnd() * 4) : -1; // 0 izq, 1 arriba, 2 der, 3 abajo
  const m = [0, 1, 2, 3].map((lado) => {
    const L = lado % 2 ? lh : lw;
    if (lado === corta) return -rnd() * 0.03 * L;
    return Math.max(0.01, 0.05 + rnd() * 0.2 + (rnd() - 0.5) * 0.1) * L;
  });
  const x0 = Math.max(0, Math.round(a0 - m[0]!)), y0 = Math.max(0, Math.round(b0 - m[1]!));
  const x1 = Math.min(W, Math.round(a1 + m[2]!)), y1 = Math.min(H, Math.round(b1 + m[3]!));
  const id = `rec-${p.id}${v ? `-${v}` : ""}`;
  const region = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  const png = await sharp(ruta).extract(region).png().toBuffer();
  writeFileSync(join(BANCO, `${id}.png`), png);
  const h = createHash("sha256").update(png);
  let mascara: string | null = null;
  if (p.mascara) {
    const mb = await sharp(join(LAB, p.mascara)).extract(region).png().toBuffer();
    writeFileSync(join(BANCO, `${id}.mask.png`), mb);
    h.update(mb);
    mascara = `banco/${id}.mask.png`;
  }
  const c4 = p.ref.caja!;
  const caja: Caja4 = [Math.max(0, c4[0] - x0), Math.max(0, c4[1] - y0), Math.min(x1 - x0, c4[2] - x0), Math.min(y1 - y0, c4[3] - y0)];
  casos.push({
    id, split: p.split === "validacion" ? "validacion" : "calibracion",
    categoria: "recuadro-del-usuario" as CasoDelBanco["categoria"], tipo: p.tipo,
    ...(p.verdad ? { verdad: { ...p.verdad, x: p.verdad.x - x0, y: p.verdad.y - y0 } } : {}),
    foto: `banco/${id}.png`, mascara,
    ref: { ...p.ref, caja, cajaMin: caja, cajas: [caja] },
    que: `recuadro sobre ${p.id}: margen ${m.map((x, i) => `${((x / (i % 2 ? lh : lw)) * 100).toFixed(0)}%`).join("/")} (izq/arr/der/abj)${corta >= 0 ? ` · CORTA LA TINTA por ${["izq", "arr", "der", "abj"][corta]}` : ""}`,
    sha256: h.digest("hex"),
    padre: p.id,
    cortaLaTinta: corta >= 0,
    recuadro: [x0, y0, x1, y1],
  });
  {
    const ax = Math.round(AMPLIACION * (x1 - x0)), ay = Math.round(AMPLIACION * (y1 - y0));
    const X0 = Math.max(0, x0 - ax), Y0 = Math.max(0, y0 - ay), X1 = Math.min(W, x1 + ax), Y1 = Math.min(H, y1 + ay);
    const idA = `r50-${id.slice(4)}`;
    const reg = { left: X0, top: Y0, width: X1 - X0, height: Y1 - Y0 };
    const pngA = await sharp(ruta).extract(reg).png().toBuffer();
    writeFileSync(join(BANCO, `${idA}.png`), pngA);
    let mascaraA: string | null = null;
    if (p.mascara) {
      writeFileSync(join(BANCO, `${idA}.mask.png`), await sharp(join(LAB, p.mascara)).extract(reg).png().toBuffer());
      mascaraA = `banco/${idA}.mask.png`;
    }
    const cA: Caja4 = [Math.max(0, c4[0] - X0), Math.max(0, c4[1] - Y0), Math.min(X1 - X0, c4[2] - X0), Math.min(Y1 - Y0, c4[3] - Y0)];
    ampliados.push({
      id: idA, split: p.split === "validacion" ? "validacion" : "calibracion",
      categoria: "recuadro-del-usuario" as CasoDelBanco["categoria"], tipo: p.tipo,
      ...(p.verdad ? { verdad: { ...p.verdad, x: p.verdad.x - X0, y: p.verdad.y - Y0 } } : {}),
      foto: `banco/${idA}.png`, mascara: mascaraA,
      ref: { ...p.ref, caja: cA, cajaMin: cA, cajas: [cA] },
      que: `I13 (C): el recuadro de ${id} con ${AMPLIACION * 100} % de su lado por orilla`,
      sha256: createHash("sha256").update(pngA).digest("hex"),
      deRecuadro: id,
    });
  }
  usados.add(p.id);
  k += 1;
}
const conPadres = [...casos, ...todos.filter((c) => usados.has(c.id)), ...ampliados];
writeFileSync(
  join(AQUI, "banco-recuadro.json"),
  `${JSON.stringify({ _que_es: "I12: recortes «recuadro del usuario» (generar.ts, semilla fija) + sus casos padre del banco.", semilla: SEMILLA, recortes: casos.length, total: conPadres.length, casos: conPadres }, null, 1)}\n`,
);
console.log(`recuadro del usuario: ${casos.length} recortes (${casos.filter((c) => c.cortaLaTinta).length} cortan la tinta) + ${usados.size} padres`);
