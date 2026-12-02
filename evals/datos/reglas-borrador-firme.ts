import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/* v50 · EL BORRADOR NO SE PIERDE POR UN LOGOTIPO GRANDE, Y DESCARGAR NO SACA
 * DE LA APP (Diego, 2026-12-02: «me regresa a la primera pantalla»).
 *
 * 1. Con una cuota de 5 MB y sin IndexedDB (el peor caso), un borrador con un
 *    logotipo de ~4 MB se GUARDA: el JSON chico entra y la imagen se marca
 *    perdida. Antes se borraba el borrador entero.
 * 2. Ninguna descarga del código navega la pestaña: todo `download` pasa por
 *    `src/lib/descargar-archivo.ts`.
 *   npx tsx evals/datos/reglas-borrador-firme.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* localStorage con la cuota de Safari (~5 M caracteres) y sin IndexedDB. */
const CUOTA = 5_000_000;
const datos = new Map<string, string>();
const almacen = {
  getItem: (k: string) => datos.get(k) ?? null,
  setItem: (k: string, v: string) => {
    let total = v.length;
    for (const [kk, vv] of datos) if (kk !== k) total += vv.length;
    if (total > CUOTA) throw new Error("QuotaExceededError");
    datos.set(k, v);
  },
  removeItem: (k: string) => void datos.delete(k),
};
(globalThis as unknown as { localStorage: typeof almacen }).localStorage = almacen;

const { guardarBorrador, leerBorrador, leerBorradorCompleto } = await import("@/lib/borrador");
const { partida } = await import("./fixture-pedido-pv");

const LOGO = `data:image/png;base64,${"A".repeat(5_200_000)}`;
const base = partida();
const conLogo = {
  ...base,
  renglones: base.renglones.map((r) => ({
    ...r,
    elecciones: {
      X: { tipo: "logo", arte: { png: LOGO } },
    } as unknown as typeof r.elecciones,
  })),
};
const encabezado = { cliente: "CLIENTE DE PRUEBA" } as Parameters<
  typeof guardarBorrador
>[0]["encabezado"];

await guardarBorrador({
  encabezado,
  opciones: {} as never,
  partidas: [conLogo, base],
  entrega: {} as never,
  observaciones: "",
  pagos: [],
});
const enDisco = datos.get("unitam:borrador") ?? "";
comprobar(
  "con un logotipo de 5 MB el borrador SÍ queda en el disco",
  enDisco.length > 0,
  `${enDisco.length} caracteres`,
);
comprobar("el JSON en localStorage es chico (< 100 KB)", enDisco.length < 100_000);
const mismaPestana = JSON.stringify(leerBorrador()?.partidas ?? []);
comprobar("en la misma pestaña el logotipo vuelve de memoria", mismaPestana.includes(LOGO));
/* Una pestaña nueva (o una recarga) sin IndexedDB: la memoria está vacía. */
const { olvidarArtes } = await import("@/lib/borrador-imagenes");
await olvidarArtes();
const b = leerBorrador();
comprobar("se lee: dos partidas", b?.partidas.length === 2);
comprobar(
  "la imagen que no volvió se cuenta, no se calla",
  b?.imagenesPerdidas === 1,
  String(b?.imagenesPerdidas),
);
const completo = await leerBorradorCompleto();
comprobar("la lectura completa tampoco tumba el borrador", completo?.partidas.length === 2);

/* 2 · Descargas: ningún `download` fuera del ayudante. */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const culpables = archivos("src").filter((p) => {
  if (p.replace(/\\/g, "/").endsWith("lib/descargar-archivo.ts")) return false;
  const s = readFileSync(p, "utf8");
  return /\.download\s*=|\sdownload=\{|\sdownload\b(?=[\s>])/.test(s);
});
comprobar(
  "todas las descargas pasan por descargarArchivo",
  culpables.length === 0,
  culpables.join(", "),
);

if (fallas > 0) {
  console.error(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nTodo en orden.");
