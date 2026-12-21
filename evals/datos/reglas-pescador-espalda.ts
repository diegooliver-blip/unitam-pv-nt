/* ESPALDA DE LA FAMILIA PESCADOR (retro de sucursal 2026-12-21, comentario 15).
 *
 *   npx tsx evals/datos/reglas-pescador-espalda.ts
 *
 * Tipos del ERP 19 (caballero) y 82 (dama), vista espalda, las 8 fotos. La guía de cada clave se
 * arma AQUÍ con la medida de su texto y su ancla (no con el lector del generador):
 *   cuello   = pie del cuello leído en la foto (fotos-landmarks.json → cuelloAbajo);
 *   bastilla = bastilla leída en la foto (bastillaCentro);
 *   solapa   = borde inferior de la solapa medido en la foto (BORDE_DE_SOLAPA_MEDIDO);
 *   escala   = (bastilla − cuello) / largo ESTIMADO de la espalda (hueco declarado).
 *  P1 cada clave corregida cae en su guía con error ≤ 2 mm a escala.
 *  P2 0801JF va a la derecha (x > eje + 5, a 5 cm del costado leído en la tela) en las 5 fotos de caballero.
 *  P3 «a 5, 6, 7 cm del cuello» (08013U, 08013T, 0801BU) van en ese orden, de arriba abajo.
 *  P4 ninguna clave de espalda cae fuera de la tela de su foto.
 *  P5 dos claves que miden distinto (ancla, cm, lado, borde) no caen en el mismo punto.
 *  P6 el lector lee las redacciones que fallaban. */
import landmarks from "../../datos-reales/derivados/fotos-landmarks.json";
import { PUNTOS_POR_CLAVE } from "@/lib/calibracion-por-clave.generado";
import { TIPO_DE_SKU_PADRE } from "@/lib/erp/principales-por-tipo.generado";
import {
  BORDE_DE_SOLAPA_MEDIDO,
  LARGO_DE_ESPALDA_ESTIMADO_CM,
  TIPOS_PESCADOR,
  leerPosicionDeEspaldaPescador,
} from "@/lib/calibracion/espalda-pescador";
import { telaDe } from "../../scripts/calibrar-modelos/tela";

let fallas = 0;
const falla = (m: string) => {
  fallas++;
  console.log(`  FALLA ${m}`);
};

type Marca = { p: { x: number; y: number } | null };
const FOT = (
  landmarks as unknown as { fotos: Record<string, Record<string, Marca> & { eje: number }> }
).fotos;
const MODELOS = Object.keys(BORDE_DE_SOLAPA_MEDIDO);
const tipoDe = (m: string) =>
  String(TIPO_DE_SKU_PADRE[m.slice(0, 10) as keyof typeof TIPO_DE_SKU_PADRE]);

/* clave → [ancla, cm, sentido]: 1 = hacia abajo (borde superior del logo en la línea). */
const GUIA: Record<string, Record<string, ["cuello" | "bastilla" | "solapa", number, 1 | -1]>> = {
  "19": {
    "08013T": ["cuello", 6, 1],
    "08013U": ["cuello", 5, 1],
    "0801BU": ["cuello", 7, 1],
    "0801JF": ["bastilla", 10, -1],
    "0801XQ": ["solapa", 0, -1],
    "08012V": ["solapa", 0, -1],
    "0801WZ": ["solapa", 0, -1],
    "080120": ["solapa", 1, -1],
    "08013V": ["solapa", 2, -1],
    "08033O": ["solapa", 3, 1],
  },
  "82": {
    "0801PG": ["solapa", 1, -1],
    "08037E": ["solapa", 1, -1],
    "0801F3": ["solapa", 0, -1],
    "0801M9": ["solapa", 3, 1],
  },
};

async function main() {
  let p1 = 0;
  let p4 = 0;
  let p5 = 0;
  if (MODELOS.length !== 8)
    falla(`se esperaban 8 fotos de espalda de pescador, hay ${MODELOS.length}`);
  for (const modelo of MODELOS) {
    const tipo = tipoDe(modelo);
    if (!TIPOS_PESCADOR.includes(tipo)) falla(`${modelo}: tipo ${tipo} no es pescador`);
    const f = FOT[`${modelo}-espalda`]!;
    const cuello = f.cuelloAbajo!.p!.y;
    const bastilla = f.bastillaCentro!.p!.y;
    const cmY = (bastilla - cuello) / LARGO_DE_ESPALDA_ESTIMADO_CM[tipo]!;
    const linea = { cuello, bastilla, solapa: BORDE_DE_SOLAPA_MEDIDO[modelo]! };
    const ps = PUNTOS_POR_CLAVE.filter((p) => p.modelo === modelo && p.vista === "espalda");
    const de = (c: string) => ps.find((p) => p.clave === c);
    // P1
    for (const [clave, [ancla, cm, s]] of Object.entries(GUIA[tipo] ?? {})) {
      const p = de(clave);
      if (!p || p.y == null) {
        falla(`P1 ${modelo} ${clave}: sin punto`);
        continue;
      }
      const guia = linea[ancla] + s * cm * cmY;
      const errCm = Math.abs(p.y - guia) / cmY;
      p1++;
      if (errCm > 0.2 || p.borde !== s)
        falla(
          `P1 ${modelo} ${clave}: y ${p.y} borde ${p.borde}, guía ${guia.toFixed(1)} (${ancla} ${cm} cm), error ${(errCm * 10).toFixed(1)} mm`,
        );
    }
    if (tipo === "19") {
      // P2
      const jf = de("0801JF");
      if (!jf || jf.x == null || jf.x <= f.eje + 5)
        falla(`P2 ${modelo} 0801JF: x ${jf?.x}, eje ${f.eje} (debe ir a la derecha)`);
      // P3
      const [a, b, c] = ["08013U", "08013T", "0801BU"].map((k) => de(k)?.y ?? NaN);
      if (!(a! < b! && b! < c!)) falla(`P3 ${modelo}: 5/6/7 cm del cuello en y ${a}, ${b}, ${c}`);
    }
    // P4
    const tela = await telaDe(`${modelo}-espalda`);
    for (const p of ps) {
      if (p.x == null || p.y == null) continue;
      p4++;
      // un punto adentro de la tela: el centro de la línea, medio cm hacia el lado del logo
      const y = p.y + (p.borde ?? 0) * 0.5 * cmY;
      if (!tela.es(p.x, y)) falla(`P4 ${modelo} ${p.clave}: (${p.x}, ${p.y}) fuera de la tela`);
    }
    // P5
    const con = ps.filter((p) => p.x != null && p.y != null);
    for (let i = 0; i < con.length; i++)
      for (let j = i + 1; j < con.length; j++) {
        const [a, b] = [con[i]!, con[j]!];
        if (Math.hypot(a.x! - b.x!, a.y! - b.y!) >= 0.5) continue;
        if ((a.borde ?? 0) !== (b.borde ?? 0)) continue; // misma línea, logo hacia lados opuestos
        p5++;
        const firma = (p: typeof a) => `${p.ancla}|${p.cm ?? ""}|${p.lado ?? ""}`;
        if (firma(a) !== firma(b))
          falla(
            `P5 ${modelo}: ${a.clave} (${firma(a)}) y ${b.clave} (${firma(b)}) en (${a.x}, ${a.y})`,
          );
      }
  }
  console.log(`P1 claves en su guía (≤ 2 mm): ${p1}`);
  console.log(`P4 puntos sobre la tela: ${p4}`);
  console.log(`P5 pares en el mismo punto, todos con la misma medida: ${p5}`);

  // P6
  const LECTURAS: [string, string][] = [
    ["SM LOGO A 6CM DEL CUELLO HACIA ABAJO SIN SELLAR LA BATA", "cuello|6|1|"],
    [
      "BORDAR LOGOTIPO EN LADO DERECHO DE LA ESPALDA BAJA A 5CM DEL COSTADO Y A 10 DE LA BASTILLA",
      "bastilla|10|-1|der",
    ],
    [
      "BORDAR LOGOTIPO EN LA SOLAPA  A 1  CM DE LA BASTILLA HACIA ARRIBA SIN SELLAR  LA SOLAPA",
      "solapa|1|-1|",
    ],
    ["BORDAR LOGOTIPO EN ESPALDA BAJA A 5 CM DE LA BASTILLA HACIA ARRIBA", "bastilla|5|-1|"],
    ["LOGO EN ESPALDA A 2CM DE COSTURA DE SOLAPA P/ARRIBA SIN SELLAR", "solapa|2|-1|"],
    ["BORDAR LOGOTIPO CENTRADO EN LA ESPALDA SELLANDO LA SOLAPA", "solapa|0|-1|"],
    ["LOGO CENTRADO EN SOLAPA DE ESPALDA SIN SELLAR.", "null"],
  ];
  for (const [descr, esperado] of LECTURAS) {
    const l = leerPosicionDeEspaldaPescador(descr);
    const leido = l ? `${l.ancla}|${l.cm}|${l.borde}|${l.alCostado ?? ""}` : "null";
    if (leido !== esperado) falla(`P6 «${descr}»: ${leido}, se esperaba ${esperado}`);
  }
  console.log(`P6 redacciones leídas: ${LECTURAS.length}`);

  if (fallas) {
    console.log(`\n${fallas} FALLA(S)`);
    process.exit(1);
  }
  console.log("\nTodo en orden.");
}
void main();
