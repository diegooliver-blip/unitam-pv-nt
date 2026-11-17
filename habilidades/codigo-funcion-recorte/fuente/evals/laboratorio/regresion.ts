/* COMPUERTA DE REGRESIÓN · los evals que ya existían, junto al banco.
 *
 * POR QUÉ EXISTE. El banco del laboratorio mide caja, máscara y colores sobre
 * 272 fotos, pero el repo ya tenía otros evals del pipeline del logotipo que
 * el banco no cubre. Dos iteraciones aprobadas por el juez rompieron cuatro de
 * ellos sin que nadie se enterara (2026-10-02): la 1 y la 4 tiraron
 * `reglas-detector-logotipo` de 20/20 a 18/20, y la 2b rompió
 * `reglas-vector-calidad`, `-confianza` y `-trazo-fiel`. Un cambio no está
 * aprobado si rompe algo que ya pasaba (C19), lo mida el banco o no.
 *
 * USO.
 *   npx tsx evals/laboratorio/regresion.ts --etiqueta <nombre>        corre y guarda
 *   npx tsx evals/laboratorio/regresion.ts --base <a> --candidato <b>  compara
 * Guarda en evals/laboratorio/resultados/regresion-<etiqueta>.json. Al comparar,
 * sale con código 1 si algún eval que pasaba en la base falla en el candidato.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Los evals de evals/datos que tocan el camino foto → logotipo → ajuste. */
export const EVALS_DEL_LOGOTIPO = [
  "area-de-medida",
  "aro-posicion",
  "arte-logotipo",
  "catalogo-hilos",
  "corte-en-el-aro",
  "detector-logotipo",
  "determinismo-fotos",
  "encajar",
  "limites-logo",
  "logica-de-fotos",
  "logo-alta",
  "logo-compilador",
  "logo-observaciones",
  "logos-uniformes",
  "logotipo-catalogo",
  "logo-trazo",
  "medidas-aro",
  "nombre-logo",
  "paquete-arte",
  "porque-del-ajuste",
  "reconstruccion-ia",
  "relevo-compartido",
  "sin-reflejo",
  "vector-basico",
  "vector-calidad",
  "vector-confianza",
  "vector-contraformas",
  "vector-entrenamiento",
  "vector-entrenamiento-recorte",
  "vector-fotos-malas",
  "vector-preparar-logotipo",
  "vector-trazo-fiel",
  "vector-vtracer",
  /* El recorte estándar (Diego, 2026-11-16: «que SIEMPRE funcione»). */
  "vector-cuarto-con-puerta",
  "recorte-hueco-de-letra",
  "recorte-letras-pegadas",
  "recorte-imagen-chica",
  "recorte-orilla-suave",
  "caja-sugerida",
  "arte-vigente",
  "vista-bordada-fondo-liso",
] as const;

/** Un eval colgado no puede tumbar la compuerta: pasado este tiempo, cuenta como fallo. */
const MINUTOS_POR_EVAL = 25;

const RESULTADOS = join("evals", "laboratorio", "resultados");
const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? null : (process.argv[i + 1] ?? null);
};
const archivo = (e: string) => join(RESULTADOS, `regresion-${e}.json`);

type Corrida = { etiqueta: string; evals: Record<string, { pasa: boolean; segundos: number }> };

function correr(etiqueta: string) {
  mkdirSync(RESULTADOS, { recursive: true });
  const corrida: Corrida = { etiqueta, evals: {} };
  for (const e of EVALS_DEL_LOGOTIPO) {
    const ruta = join("evals", "datos", `reglas-${e}.ts`);
    if (!existsSync(ruta)) continue;
    const t0 = Date.now();
    const r = spawnSync("npx", ["tsx", ruta], {
      shell: true,
      encoding: "utf8",
      timeout: MINUTOS_POR_EVAL * 60_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    const pasa = r.status === 0;
    corrida.evals[e] = { pasa, segundos: Math.round((Date.now() - t0) / 1000) };
    console.log(`${pasa ? "  ok   " : "  FALLA"} ${e} (${corrida.evals[e]!.segundos} s)`);
    writeFileSync(archivo(etiqueta), JSON.stringify(corrida, null, 2));
  }
  const fallan = Object.entries(corrida.evals)
    .filter(([, v]) => !v.pasa)
    .map(([k]) => k);
  console.log(
    `\n${etiqueta}: ${Object.keys(corrida.evals).length - fallan.length} pasan, ${fallan.length} fallan${fallan.length ? `: ${fallan.join(", ")}` : ""}`,
  );
}

function comparar(base: string, candidato: string) {
  const b = JSON.parse(readFileSync(archivo(base), "utf8")) as Corrida;
  const c = JSON.parse(readFileSync(archivo(candidato), "utf8")) as Corrida;
  const rotos = Object.entries(b.evals)
    .filter(([e, v]) => v.pasa && c.evals[e]?.pasa !== true)
    .map(([e]) => e);
  const arreglados = Object.entries(b.evals)
    .filter(([e, v]) => !v.pasa && c.evals[e]?.pasa === true)
    .map(([e]) => e);
  if (arreglados.length) console.log(`Arreglados: ${arreglados.join(", ")}`);
  if (rotos.length) {
    console.log(`RECHAZADO: pasaban en ${base} y fallan en ${candidato}: ${rotos.join(", ")}`);
    process.exit(1);
  }
  console.log(`SIN REGRESIÓN: todo lo que pasaba en ${base} pasa en ${candidato}.`);
}

const etiqueta = arg("etiqueta");
if (etiqueta) correr(etiqueta);
else if (arg("base") && arg("candidato")) comparar(arg("base")!, arg("candidato")!);
else {
  console.log("Uso: --etiqueta <nombre>  |  --base <a> --candidato <b>");
  process.exit(2);
}
