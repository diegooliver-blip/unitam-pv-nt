import regionesPorPrenda from "../../datos-reales/derivados/regiones-por-prenda.json";
import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  posicionesParaDibujar,
  SIN_FOTO_DE_ESPALDA,
  SIN_FOTO_DEL_PANTALON,
  sinLugarEnLaPrenda,
} from "@/lib/calibracion-de-dibujo";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { MEDIDAS_POR_FOTO } from "@/lib/calibracion-por-modelo.generado";

/* HOSPITAL, CAMARISTA Y FILIPINA EN SU LUGAR (Diego, 2026-10-28: «para las
 * prendas de overoles y de hoteles y de hospitales, no estás calibrando
 * correctamente los logotipos en donde deben de ir»).
 *
 * 1. Las regiones «Pantalon …» del ERP (pantalón del juego quirúrgico y del
 *    camarista) no se pintan sobre la camisola: viven en la fila «Pantalón» y
 *    dicen por qué no se ven (no hay foto del pantalón, hueco declarado).
 * 2. En la vista `quirur_basico_cab` del ERP el orden vertical de lo dibujado
 *    respeta el PoscTop: «Arriba de la bolsa» (10) < «Pecho Frente» (25) <
 *    «Bolsa» (35) < «Inferior» (85).
 * 3. La filipina de espalda lisa (FICSCC0L2808U, FICSCVUL28C9U) sí dibuja la
 *    espalda (región 238); antes heredaba la abertura de su representante.
 * 4. Un modelo sin foto de espalda (BACSCC0D03R6D) lo dice; no pinta atrás.
 * Fuentes: datos-reales/derivados/regiones-por-prenda.json (pvuRegionPrenda),
 * src/lib/calibracion-de-dibujo.ts, scripts/calibrar-modelos/medidas/
 * regiones-correcciones-calibracion.json. */

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
};

type Region = { idRegion: number; nombreRegion: string; poscTop: number };
const NOMBRE = new Map<number, string>();
for (const p of (regionesPorPrenda as { prendas: Record<string, Region[] | string>[] }).prendas)
  for (const lado of ["frente", "espalda", "lateral"])
    for (const r of (p[lado] as Region[] | undefined) ?? []) NOMBRE.set(r.idRegion, r.nombreRegion);

const clave = (q: { linea: string; sublinea: string; clave: string }) =>
  `${q.linea}${q.sublinea}${q.clave}`;
const dibujo = (k: string, sku: string) => posicionesParaDibujar({ [k]: { activo: true } }, sku);

/* ── 1. Pantalón ─────────────────────────────────────────────────────────── */
const juegos = PRENDAS.filter((p) => /PT_HOSPITA|PT_RESTAUR/.test(p.clase ?? "") && p.foto);
let pantalon = 0;
const malas: string[] = [];
for (const p of juegos)
  for (const q of posicionesDeLaPrenda(p.sku).posiciones) {
    if (q.idRegion == null || !/^pantal/i.test(NOMBRE.get(q.idRegion) ?? "")) continue;
    pantalon += 1;
    const k = clave(q);
    const fila = posicionDeClave(k, p.sku)?.nombre;
    const sin = sinLugarEnLaPrenda({ [k]: { activo: true } }, p.sku)[0]?.motivo;
    if (fila !== "Pantalón" || dibujo(k, p.sku).length > 0 || sin !== SIN_FOTO_DEL_PANTALON)
      malas.push(`${p.sku} ${k} r${q.idRegion} → ${fila}`);
  }
comprobar(
  `${pantalon} posiciones «Pantalon …» en ${juegos.length} juegos: fila «Pantalón», no se pintan y dicen por qué`,
  pantalon > 0 && malas.length === 0,
  malas.slice(0, 5).join(" · "),
);

/* ── 2. Orden del ERP en quirur_basico_cab ──────────────────────────────── */
const alturaDeRegion = (sku: string, region: number): number | null => {
  const q = posicionesDeLaPrenda(sku).posiciones.find((x) => x.idRegion === region);
  const d = q ? dibujo(clave(q), sku)[0] : undefined;
  return d && d.vista === "Frente" ? d.yPct : null;
};
for (const sku of ["JQHSCBAB5510C", "JQHSCBAB5546C", "JQHSBLCB5501C"]) {
  const [r32, r28, r31, r34] = [32, 28, 31, 34].map((r) => alturaDeRegion(sku, r));
  comprobar(
    `${sku}: arriba de la bolsa < pecho frente < bolsa < inferior (PoscTop 10/25/35/85)`,
    r32 != null && r28 != null && r31 != null && r34 != null && r32 < r28 && r28 < r31 && r31 < r34,
    `y ${r32} / ${r28} / ${r31} / ${r34}`,
  );
}

/* ── 3. Filipina de espalda lisa ────────────────────────────────────────── */
for (const sku of ["FICSCC0L2808U", "FICSCVUL28C9U"]) {
  const qs = posicionesDeLaPrenda(sku).posiciones.filter((x) => x.idRegion === 238);
  const dib = qs.map((q) => dibujo(clave(q), sku)[0]);
  comprobar(
    `${sku}: la espalda (región 238) se dibuja en la espalda (o bajo el cuello si el texto lo dice)`,
    qs.length > 0 && dib.every((d) => d?.vista === "Espalda" && d.yPct > 12 && d.yPct < 60),
    dib.map((d) => (d ? `${d.xPct}/${d.yPct}` : "no")).join(", "),
  );
}

/* ── 4. Sin foto de espalda ─────────────────────────────────────────────── */
{
  const sku = "BACSCC0D03R6D";
  const qs = posicionesDeLaPrenda(sku).posiciones.filter(
    (x) => x.idRegion === 382 || x.idRegion === 56,
  );
  const motivos = qs.map(
    (q) => sinLugarEnLaPrenda({ [clave(q)]: { activo: true } }, sku)[0]?.motivo,
  );
  comprobar(
    `${sku}: lo de atrás dice «${SIN_FOTO_DE_ESPALDA}»`,
    qs.length > 0 && motivos.every((m) => m === SIN_FOTO_DE_ESPALDA),
    `${qs.length} posiciones`,
  );
  const frente = posicionesDeLaPrenda(sku).posiciones.find(
    (x) => x.idRegion === 59 || x.idRegion === 60,
  );
  comprobar(
    `${sku}: el frente se sigue dibujando`,
    !!frente && dibujo(clave(frente), sku)[0]?.vista === "Frente",
  );
}

/* ── 5. Medido sobre la foto (2026-10-28, superposición en sharp) ─────────
 * - JQHSCBAB*: la bolsa del pecho va de x≈59–60.5 a x≈73.5–77 (cada color
 *   medido), y el pecho izquierdo queda arriba de ella, centrado.
 * - OVISMLCA6810C: la cinta reflejante de la manga va en y 29.5–34.3 (frente)
 *   y 31–35.4 (espalda); el puño termina en y 77.5 y el logotipo del puño
 *   cabe entero en la manga.
 * - OVISSNPA3843C: la cinta va en el antebrazo (y 64–68.5), no arriba del codo.
 * - OVISMLSA6843C, OVISMLSB1743C: sin cinta en la foto, sin obstáculo «reflejante». */
{
  type Caja = { x: number; y: number; ancho?: number };
  type Ob = { tipo: string; x0: number; y0: number; x1: number; y1: number };
  const fila = (k: string) =>
    MEDIDAS_POR_FOTO[k] as unknown as Record<string, Caja> & {
      zonas?: Record<string, Caja | null>;
      obstaculos?: Ob[];
    };
  for (const c of ["5502", "5510", "5511", "5546", "55J9", "55L8"]) {
    const f = fila(`JQHSCBAB${c}C-frente`);
    const b = f.obstaculos?.find((o) => o.tipo === "bolsa");
    const p = f.zonas?.["pecho-izquierdo"];
    comprobar(
      `JQHSCBAB${c}C: bolsa medida (x0 58.5–60.5, x1 73.5–77) y pecho izquierdo arriba y centrado`,
      !!b &&
        !!p &&
        b.x0 >= 58.5 &&
        b.x0 <= 60.5 &&
        b.x1 >= 73.5 &&
        b.x1 <= 77 &&
        Math.abs(p.x - (b.x0 + b.x1) / 2) <= 1 &&
        p.y + ((p.ancho ?? 5) * 0.75) / 2 < b.y0,
      b ? `bolsa ${b.x0}–${b.x1} · pecho ${p?.x}/${p?.y}` : "sin bolsa",
    );
  }
  const cubre = (k: string, y0: number, y1: number) =>
    (fila(k).obstaculos ?? []).filter((o) => o.tipo === "reflejante" && o.y0 <= y0 && o.y1 >= y1)
      .length === 2;
  comprobar(
    "OVISMLCA6810C frente: la cinta reflejante (y 29.5–34.3) queda cubierta",
    cubre("OVISMLCA6810C-frente", 29.5, 34.3),
  );
  comprobar(
    "OVISMLCA6810C espalda: la cinta reflejante (y 31–35.4) queda cubierta",
    cubre("OVISMLCA6810C-espalda", 31, 35.4),
  );
  comprobar(
    "OVISSNPA3843C: la cinta del antebrazo (y 64–68.5) queda cubierta",
    cubre("OVISSNPA3843C-frente", 64, 68.5),
  );
  for (const k of ["OVISMLSA6843C-frente", "OVISMLSB1743C-frente"])
    comprobar(
      `${k}: sin obstáculo «reflejante» (la foto no tiene cinta)`,
      !(fila(k).obstaculos ?? []).some((o) => o.tipo === "reflejante"),
    );
  const f = fila("OVISMLCA6810C-frente");
  for (const k of ["punoDer", "punoIzq"] as const) {
    const p = f[k];
    const abajo = p ? p.y + ((p.ancho ?? 5) * 0.75) / 2 : 999;
    comprobar(
      `OVISMLCA6810C ${k}: el logotipo no se sale por abajo del puño (termina en y 77.5)`,
      abajo <= 77.5,
      `borde ${abajo}`,
    );
  }
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
