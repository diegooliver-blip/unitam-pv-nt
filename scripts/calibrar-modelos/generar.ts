/* GENERA src/lib/calibracion-por-modelo.generado.ts (2026-10-21).
 *
 * Entrada:
 *  - `medidas/*.json`: los puntos medidos A OJO SOBRE REJILLA AL 1 % en la foto
 *    representante de cada silueta (ver INSTRUCCIONES.md).
 *  - `grupos.json`: las fotos agrupadas por silueta (mismo corte en otro color;
 *    máscara 48×64 con IoU ≥ 0.92, `grupos` en este README).
 *
 * Cada foto del grupo recibe los puntos de su representante TRASLADADOS a su
 * propia silueta (caja de la silueta → caja de la silueta). Después, cada caja
 * se comprueba sobre la tela de SU foto (`tela.ts`): si se sale de la tela, se busca
 * el lugar más cercano donde cabe entera (radio 6 % en manga y puño, 3 % en el
 * cuello, para no bajarlo al pecho); si no lo hay, el punto se
 * descarta y esa foto se dibuja con la calibración de su familia (declarado).
 *
 *   npx tsx scripts/calibrar-modelos/generar.ts
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { puntosFuera, telaDe, type Tela } from "./tela";

type Pt = { x: number; y: number; ancho?: number; giro?: number };
type Medida = Record<string, unknown>;
const DIR = "scripts/calibrar-modelos";
const VISTAS = ["frente", "espalda", "lado-der", "lado-izq"] as const;
const PUNTOS = [
  "cuelloDer",
  "cuelloIzq",
  "mangaDer",
  "mangaIzq",
  "punoDer",
  "punoIzq",
  "cuelloAtras",
  "manga_pt",
  "puno",
] as const;

type Mascara = Tela;
const mascara = telaDe;
const cabe = (m: Mascara, p: Pt) => puntosFuera(m, p.x, p.y, p.ancho ?? 5) === 0;

function acercar(m: Mascara, p: Pt, radio: number): Pt | null {
  if (cabe(m, p)) return p;
  let mejor: Pt | null = null;
  let dist = Infinity;
  for (let dy = -radio; dy <= radio; dy += 0.5)
    for (let dx = -radio; dx <= radio; dx += 0.5) {
      const q = { ...p, x: p.x + dx, y: p.y + dy };
      const d = dx * dx + dy * dy;
      if (d < dist && cabe(m, q)) {
        mejor = q;
        dist = d;
      }
    }
  return mejor;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

async function main() {
  const medidas: Record<string, Medida> = {};
  for (const f of readdirSync(`${DIR}/medidas`).filter((x) => x.endsWith(".json")))
    Object.assign(medidas, JSON.parse(readFileSync(`${DIR}/medidas/${f}`, "utf8")));
  const grupos = JSON.parse(readFileSync(`${DIR}/grupos.json`, "utf8")) as Record<string, string[][]>;

  const salida: Record<string, Record<string, unknown>> = {};
  const informe = { trasladadas: 0, acercadas: 0, descartadas: [] as string[], sinMedida: [] as string[] };
  for (const vista of VISTAS) {
    for (const grupo of grupos[vista] ?? []) {
      const rep = `${grupo[0]}-${vista}`;
      const med = medidas[rep];
      if (!med) {
        if (!grupo[0]!.startsWith("GO")) informe.sinMedida.push(rep);
        continue;
      }
      const mRep = await mascara(rep);
      for (const modelo of grupo) {
        const foto = `${modelo}-${vista}`;
        const m = modelo === grupo[0] ? mRep : await mascara(foto);
        const [ax0, ay0, ax1, ay1] = mRep.caja;
        const [bx0, by0, bx1, by1] = m.caja;
        const sx = (bx1 - bx0) / Math.max(1, ax1 - ax0);
        const sy = (by1 - by0) / Math.max(1, ay1 - ay0);
        const fila: Record<string, unknown> = {};
        if (typeof med.manga === "string") fila.manga = med.manga;
        for (const k of PUNTOS) {
          const p = med[k] as Pt | null | undefined;
          if (p === undefined) continue;
          if (p === null) {
            fila[k] = null;
            continue;
          }
          const t: Pt = {
            x: r1(bx0 + (p.x - ax0) * sx),
            y: r1(by0 + (p.y - ay0) * sy),
            ...(p.ancho != null ? { ancho: r1(p.ancho * sx) } : {}),
            ...(p.giro ? { giro: p.giro } : {}),
          };
          const q = acercar(m, t, /^cuello/.test(k) ? 3 : 6);
          if (!q) {
            informe.descartadas.push(`${foto}.${k}`);
            continue;
          }
          if (q !== t) informe.acercadas++;
          informe.trasladadas++;
          fila[k] = {
            x: r1(q.x),
            y: r1(q.y),
            ...(q.ancho != null ? { ancho: r1(q.ancho) } : {}),
            ...(q.giro ? { giro: q.giro } : {}),
          };
        }
        salida[foto] = fila;
      }
    }
  }

  const cuerpo = Object.entries(salida)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join("\n");
  writeFileSync(
    "src/lib/calibracion-por-modelo.generado.ts",
    `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/calibrar-modelos/generar.ts
 * con las medidas de scripts/calibrar-modelos/medidas/ (a ojo sobre rejilla al 1 %, en la foto
 * representante de cada silueta) trasladadas a la silueta de cada foto y comprobadas píxel por
 * píxel sobre su tela. Coordenadas en % de la caja 3:4 de la foto. */
import type { MedidasDeLaFoto } from "./calibracion-por-modelo";

export const MEDIDAS_POR_FOTO: Readonly<Record<string, MedidasDeLaFoto>> = {
${cuerpo}
};
`,
  );
  console.log(
    `fotos ${Object.keys(salida).length} · puntos ${informe.trasladadas} · acercados a la tela ${informe.acercadas} · descartados ${informe.descartadas.length} · representantes sin medida ${informe.sinMedida.length}`,
  );
  if (informe.descartadas.length) console.log("descartados:", informe.descartadas.join(", "));
  if (informe.sinMedida.length) console.log("sin medida:", informe.sinMedida.join(", "));
}
void main();
