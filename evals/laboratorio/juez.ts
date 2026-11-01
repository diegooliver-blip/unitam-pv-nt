/* LABORATORIO · el JUEZ: ¿el candidato es mejor que la base, sin romper nada?
 *
 *   npx tsx evals/laboratorio/juez.ts --base base-main --candidato mi-cambio [--objetivo iouCaja]
 *
 * Lee `resultados/<etiqueta>.json` de cada lado (lo escribe
 * `correr-banco.ts --resumir`), y RECALCULA las métricas de ambos con las
 * definiciones vigentes de `metricas.ts` contra el `banco.json` actual: las dos
 * corridas se miden con la misma vara aunque una sea vieja.
 *
 * Dicta APROBADO (exit 0) o RECHAZADO (exit 1) con la lista de motivos. Las
 * tolerancias tienen nombre en `metas.ts` (TOL_*). Reglas:
 *  - el candidato debe cubrir TODO el banco (una corrida parcial no se juzga);
 *  - ninguna métrica global baja más de TOL_CAIDA_GLOBAL_PP;
 *  - ninguna métrica de una categoría o un tipo baja más de TOL_CAIDA_GRUPO_PP;
 *  - inventados en sin-logo no suben más de TOL_INVENTADOS_EXTRA;
 *  - p95 no sube más de TOL_SUBIDA_P95;
 *  - determinismo no baja (TOL_CAIDA_DETERMINISMO_PP);
 *  - en validación, ningún chequeo que pasaba deja de pasar;
 *  - con --objetivo, esa métrica tiene que mejorar (MEJORA_MINIMA_OBJETIVO_PP);
 *  - (I1) la precisión de «listo» no baja nada (TOL_CAIDA_PRECISION_LISTO_PP);
 *    validacion-variantes se reporta aparte por split y tampoco puede bajar. */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CasoDelBanco } from "./comun";
import * as M from "./metas";
import {
  METRICAS_DE_GRUPO,
  METRICAS_GLOBALES,
  type Metricas,
  type Resultado,
  calcular,
  tablaVector,
} from "./metricas";

const AQUI = dirname(fileURLToPath(import.meta.url));
const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? null : (process.argv[i + 1] ?? null);
};
const BASE = arg("base"),
  CAND = arg("candidato"),
  OBJ = arg("objetivo");
const OBJETIVOS = [...Object.keys(METRICAS_GLOBALES), "inventados", "p95"];
if (!BASE || !CAND) {
  console.error(
    "uso: npx tsx evals/laboratorio/juez.ts --base <etiqueta> --candidato <etiqueta> [--objetivo <métrica>]",
  );
  process.exit(2);
}
if (OBJ && !OBJETIVOS.includes(OBJ)) {
  console.error(`--objetivo desconocido «${OBJ}». Opciones: ${OBJETIVOS.join(", ")}`);
  process.exit(2);
}

const banco = JSON.parse(readFileSync(join(AQUI, "banco.json"), "utf8")) as {
  casos: CasoDelBanco[];
};
function cargar(et: string): { m: Metricas; ids: Set<string> } {
  const ruta = join(AQUI, "resultados", `${et}.json`);
  if (!existsSync(ruta)) {
    console.error(
      `no existe ${ruta}: corre antes «npx tsx evals/laboratorio/correr-banco.ts --etiqueta ${et} --resumir».`,
    );
    process.exit(2);
  }
  const filas = (JSON.parse(readFileSync(ruta, "utf8")) as { casos: Resultado[] }).casos;
  return { m: calcular(filas, banco.casos), ids: new Set(filas.map((r) => r.id)) };
}
const b = cargar(BASE),
  c = cargar(CAND);
const motivos: string[] = [];
const pp = (x: number) => `${(x * 100).toFixed(1)} %`;
const d = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)} pp`;

/* 1. Cobertura */
const total = banco.casos.length;
if (c.m.medidos < total)
  motivos.push(`corrida parcial: el candidato midió ${c.m.medidos} de ${total} casos`);
const faltan = [...b.ids].filter((id) => !c.ids.has(id));
if (faltan.length)
  motivos.push(
    `el candidato no midió ${faltan.length} casos que la base sí (${faltan.slice(0, 5).join(", ")}…)`,
  );
if (b.m.medidos < total)
  console.log(
    `AVISO  la base midió ${b.m.medidos} de ${total}: la comparación es sólo sobre lo medido.`,
  );

/* 2. Globales */
const lineas: string[] = [
  "| métrica | base | candidato | Δ | tolerancia |",
  "|---|---|---|---|---|",
];
for (const [nombre, get] of Object.entries(METRICAS_GLOBALES)) {
  const vb = get(b.m),
    vc = get(c.m),
    delta = vc - vb;
  const tol =
    nombre === "determinismo"
      ? M.TOL_CAIDA_DETERMINISMO_PP
      : nombre === "precisionListo"
        ? M.TOL_CAIDA_PRECISION_LISTO_PP
        : M.TOL_CAIDA_GLOBAL_PP;
  const rompe = !Number.isNaN(vb) && (Number.isNaN(vc) || -delta * 100 > tol + 1e-9);
  lineas.push(
    `| ${nombre} | ${pp(vb)} | ${pp(vc)} | ${d(delta)} | −${tol} pp${rompe ? " **ROMPE**" : ""} |`,
  );
  if (rompe)
    motivos.push(`${nombre} global bajó ${d(delta)} (${pp(vb)} → ${pp(vc)}; tolerancia ${tol} pp)`);
}
const ib = b.m.inventadosEnSinLogo.n,
  ic = c.m.inventadosEnSinLogo.n;
lineas.push(
  `| inventados en sin-logo | ${ib} | ${ic} | ${ic - ib >= 0 ? "+" : ""}${ic - ib} | +${M.TOL_INVENTADOS_EXTRA} |`,
);
if (ic > ib + M.TOL_INVENTADOS_EXTRA) motivos.push(`inventados en sin-logo subieron ${ib} → ${ic}`);
const p95b = b.m.p95Ms,
  p95c = c.m.p95Ms;
lineas.push(
  `| p95 | ${(p95b / 1000).toFixed(1)} s | ${(p95c / 1000).toFixed(1)} s | ${(((p95c - p95b) / p95b) * 100).toFixed(0)} % | +${M.TOL_SUBIDA_P95 * 100} % |`,
);
if (p95c > p95b * (1 + M.TOL_SUBIDA_P95))
  motivos.push(
    `p95 subió ${(p95b / 1000).toFixed(1)} s → ${(p95c / 1000).toFixed(1)} s (tolerancia +${M.TOL_SUBIDA_P95 * 100} %)`,
  );
if (c.m.fallos > b.m.fallos)
  motivos.push(`fallos del pipeline subieron ${b.m.fallos} → ${c.m.fallos}`);

/* 2b. Por split (I1): validacion-variantes (degradaciones de las 7 fotos del
 * negocio) se reporta APARTE; no se calibra con ellas, pero no pueden bajar. */
lineas.push("", "| split | métrica | base | candidato | Δ |", "|---|---|---|---|---|");
for (const [g, vc] of Object.entries(c.m.porSplit ?? {}))
  for (const k of [
    "caja",
    "nColores",
    "coloresAUnHilo",
    "precisionListo",
    "utilParaBordar",
  ] as const) {
    const vb = b.m.porSplit?.[g]?.[k];
    lineas.push(
      `| ${g} (n=${vc.n}) | ${k} | ${vb ? pp(vb.tasa) : "—"} | ${pp(vc[k].tasa)} | ${vb ? d(vc[k].tasa - vb.tasa) : "—"} |`,
    );
  }

/* 3. Por split, categoría y tipo */
for (const [eje, gb, gc] of [
  ["split", b.m.porSplit, c.m.porSplit],
  ["categoría", b.m.porCategoria, c.m.porCategoria],
  ["tipo", b.m.porTipo, c.m.porTipo],
] as const)
  for (const [g, vb] of Object.entries(gb)) {
    const vc = gc[g];
    if (!vc) continue;
    for (const k of METRICAS_DE_GRUPO) {
      if (!vb[k].n || !vc[k].n) continue;
      const delta = vc[k].tasa - vb[k].tasa;
      if (-delta * 100 > M.TOL_CAIDA_GRUPO_PP + 1e-9)
        motivos.push(
          `${eje} ${g}: ${k} bajó ${d(delta)} (${pp(vb[k].tasa)} → ${pp(vc[k].tasa)}, n=${vc[k].n}; tolerancia ${M.TOL_CAIDA_GRUPO_PP} pp)`,
        );
    }
  }

/* 3b. Vector entregado, por familia (contra la VERDAD). Ofrecido-no-fiel y
 * fiel-sin-logo no pueden subir; las tasas de grupo caen con TOL_CAIDA_GRUPO_PP. */
const vecLineas = [
  "",
  "Vector entregado por familia · candidato:",
  "",
  ...tablaVector("familia", c.m.vectorPorCategoria),
];
if (Object.keys(c.m.vectorPorLado).length)
  vecLineas.push("", ...tablaVector("baja-resolucion · lado px", c.m.vectorPorLado));
for (const k of ["ofrecidoNoFiel", "fielSinLogo"] as const)
  if (b.m.vector.medidos && c.m.vector[k] > b.m.vector[k])
    motivos.push(`vector ${k} subió ${b.m.vector[k]} → ${c.m.vector[k]}`);
for (const [g, vb] of Object.entries(b.m.vectorPorCategoria)) {
  const vc = c.m.vectorPorCategoria[g];
  if (!vc) continue;
  for (const k of ["silueta", "orilla", "huecos", "nodos"] as const) {
    if (!vb[k].n || !vc[k].n || !vb.medidos) continue;
    const delta = vc[k].tasa - vb[k].tasa;
    if (-delta * 100 > M.TOL_CAIDA_GRUPO_PP + 1e-9)
      motivos.push(
        `familia ${g}: vector ${k} bajó ${d(delta)} (${pp(vb[k].tasa)} → ${pp(vc[k].tasa)})`,
      );
  }
}

/* 4. Validación caso por caso */
if (M.VALIDACION_SIN_REGRESION)
  for (const [id, kb] of Object.entries(b.m.validacion)) {
    const kc = c.m.validacion[id];
    /* Los colores solo cuentan como acierto si se leyeron del logotipo: con la
     * caja equivocada, acertar el número de colores es casualidad (val-03 en
     * base-main daba 4 colores leídos de media mochila, con IoU 0.08). Proteger
     * esa casualidad castigaría al candidato que arregla la caja. */
    for (const k of ["hayLogo", "caja", "nColores"] as const) {
      const paso = (x: typeof kb | undefined) =>
        x?.[k] === true && (k !== "nColores" || x.caja === true);
      if (paso(kb) && !paso(kc))
        motivos.push(`validación ${id}: «${k}» pasaba en la base y ya no pasa`);
    }
  }

/* 5. Objetivo */
if (OBJ) {
  let mejora: number, dice: string;
  if (OBJ === "inventados") {
    mejora = ib - ic;
    dice = `${ib} → ${ic}`;
  } else if (OBJ === "p95") {
    mejora = (p95b - p95c) / p95b;
    dice = `${(p95b / 1000).toFixed(1)} s → ${(p95c / 1000).toFixed(1)} s`;
  } else {
    const get = METRICAS_GLOBALES[OBJ as keyof typeof METRICAS_GLOBALES];
    mejora = (get(c.m) - get(b.m)) * 100;
    dice = `${pp(get(b.m))} → ${pp(get(c.m))}`;
  }
  const umbral =
    OBJ === "inventados"
      ? 1
      : OBJ === "p95"
        ? M.MEJORA_MINIMA_OBJETIVO_PP / 100
        : M.MEJORA_MINIMA_OBJETIVO_PP;
  console.log(`Objetivo ${OBJ}: ${dice}`);
  if (!(mejora >= umbral)) motivos.push(`el objetivo «${OBJ}» no mejoró (${dice})`);
}

console.log(`# Juez · ${BASE} → ${CAND}\n`);
console.log(lineas.join("\n"));
console.log(vecLineas.join("\n"));
console.log("");
if (motivos.length) {
  console.log(`RECHAZADO (${motivos.length} motivos):`);
  for (const m of motivos) console.log(`  - ${m}`);
  process.exit(1);
}
console.log("APROBADO: ninguna tolerancia rota" + (OBJ ? ` y el objetivo «${OBJ}» mejoró.` : "."));
process.exit(0);
