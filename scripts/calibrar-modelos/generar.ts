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
 *   npx tsx scripts/calibrar-modelos/generar.ts [--solo-tandas]
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { puntosFuera, telaDe, type Tela } from "./tela";
import { obstaculosTapados, type Obstaculo } from "../../src/lib/obstaculos-de-la-prenda";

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

const SOLO = process.argv.includes("--solo-tandas")
  ? new Set(
      (
        JSON.parse(readFileSync("scripts/fotos-tandas.json", "utf8")) as {
          tandas: { modelos: string[] }[];
        }
      ).tandas.flatMap((t) => t.modelos),
    )
  : null;

async function main() {
  const medidas: Record<string, Medida> = {};
  for (const f of readdirSync(`${DIR}/medidas`).filter((x) => x.endsWith(".json")))
    /* Por foto se FUSIONAN los archivos (2026-11-02): el `regiones-*.json` de una
     * foto ya no borra los puntos de cuello/manga de su `frente-*.json`; antes la
     * corrección de un cuello en frente-*.json no llegaba nunca al generado. */
    for (const [k, v] of Object.entries(
      JSON.parse(readFileSync(`${DIR}/medidas/${f}`, "utf8")) as Record<string, Medida>,
    ))
      medidas[k] = { ...medidas[k], ...v };
  const grupos = JSON.parse(readFileSync(`${DIR}/grupos.json`, "utf8")) as Record<
    string,
    string[][]
  >;

  /* Lo ya generado se conserva (hay medidas de lotes que no viven en medidas/, p. ej.
   * lado-extra): cada foto medida hoy se ENCIMA sobre su fila anterior. */
  const previo = (await import("../../src/lib/calibracion-por-modelo.generado")).MEDIDAS_POR_FOTO;
  const salida: Record<string, Record<string, unknown>> = JSON.parse(JSON.stringify(previo));
  const informe = {
    trasladadas: 0,
    acercadas: 0,
    descartadas: [] as string[],
    sinMedida: [] as string[],
    tapados: [] as string[],
  };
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
        /* MEDIDA PROPIA (2026-10-26): si esta foto, sin ser la representante, tiene
         * su propia medida en medidas/ (regiones-correcciones-*.json: su bolsa, su
         * costura o su etiqueta no están donde las del representante), sus zonas y
         * obstáculos ganan sobre los heredados y se usan tal cual, sin trasladar. */
        const propia = modelo === grupo[0] ? undefined : medidas[foto];
        let propio = false;
        const tx = (x: number) => r1(propio ? x : bx0 + (x - ax0) * sx);
        const ty = (y: number) => r1(propio ? y : by0 + (y - ay0) * sy);
        /* Traslada un punto a la silueta de esta foto y lo acerca a la tela.
         * Las zonas de la familia (pecho, bolsa, espalda…) no se mueven más de
         * 2 %: más lejos ya cae en otra parte de la prenda (la bolsa, la tapeta). */
        const trasladar = (
          k: string,
          p: Pt | null | undefined,
          radio: number,
        ): Pt | null | undefined => {
          if (p === undefined || p === null) return p;
          const t: Pt = {
            x: tx(p.x),
            y: ty(p.y),
            ...(p.ancho != null ? { ancho: r1(p.ancho * (propio ? 1 : sx)) } : {}),
            ...(p.giro ? { giro: p.giro } : {}),
          };
          const q = acercar(m, t, radio);
          if (!q) {
            informe.descartadas.push(`${foto}.${k}`);
            return undefined;
          }
          if (q !== t) informe.acercadas++;
          informe.trasladadas++;
          return {
            x: r1(q.x),
            y: r1(q.y),
            ...(q.ancho != null ? { ancho: r1(q.ancho) } : {}),
            ...(q.giro ? { giro: q.giro } : {}),
          };
        };
        for (const k of PUNTOS) {
          /* Punto propio (2026-12-14): la foto comparte silueta con su representante pero ese
           * punto cae en otro lado (PLCSCPPJ6241C: la manga queda 4 % más abajo que en la
           * PLCSCPPJ6201C). Su medida propia gana y se usa tal cual, sin trasladar. */
          propio = propia?.[k] !== undefined;
          const q = trasladar(
            k,
            (propio ? propia![k] : med[k]) as Pt | null | undefined,
            /^cuello/.test(k) ? 3 : 6,
          );
          if (q !== undefined) fila[k] = q;
        }
        /* REGIONES COMPLETAS (2026-10-26): zonas de la familia y obstáculos. */
        propio = !!propia?.zonas;
        const zonas = (propio ? propia!.zonas : med.zonas) as Record<string, Pt | null> | undefined;
        if (zonas) {
          const z: Record<string, Pt | null> = {};
          for (const [k, p] of Object.entries(zonas)) {
            const q = trasladar(`zonas.${k}`, p, 2);
            if (q !== undefined) z[k] = q;
          }
          fila.zonas = z;
        }
        propio = !!propia?.obstaculos;
        const obst = (propio ? propia!.obstaculos : med.obstaculos) as Obstaculo[] | undefined;
        if (obst?.length) {
          fila.obstaculos = obst.map((o) => ({
            tipo: o.tipo,
            x0: tx(o.x0),
            y0: ty(o.y0),
            x1: tx(o.x1),
            y1: ty(o.y1),
          }));
          for (const [k, p] of Object.entries((fila.zonas ?? {}) as Record<string, Pt | null>))
            for (const o of p ? obstaculosTapados(k, p, fila.obstaculos as Obstaculo[]) : [])
              informe.tapados.push(`${foto}.zonas.${k} sobre ${o.tipo}`);
        }
        /* `--solo-tandas` (2026-12-14): sólo se escriben los modelos de scripts/fotos-tandas.json
         * (los que llegaron con fotos nuevas); las filas de los demás quedan como estaban. */
        if (SOLO && !SOLO.has(modelo)) continue;
        salida[foto] = { ...salida[foto], ...fila };
        /* Medida propia SIN obstáculos (`"obstaculos": []`, 2026-11-02): la foto
         * está lisa donde la representante no (espalda sin malla); los heredados
         * de la fila anterior se borran. */
        if (propio && !obst?.length) delete salida[foto]!.obstaculos;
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
  if (informe.tapados.length) {
    console.log("LOGOTIPO SOBRE UN OBSTÁCULO:", informe.tapados.join(", "));
    process.exitCode = 1;
  }
}
void main();
