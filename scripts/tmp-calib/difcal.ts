import { pathToFileURL } from "node:url";
const [a, b] = process.argv.slice(2);
const A = (await import(pathToFileURL(a!).href)).MEDIDAS_POR_FOTO, B = (await import(pathToFileURL(b!).href)).MEDIDAS_POR_FOTO;
const fam: Record<string, { fotos: Set<string>; pos: number; obst: number }> = {};
for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
  const x = A[k] ?? {}, y = B[k] ?? {};
  let pos = 0;
  for (const p of new Set([...Object.keys(x), ...Object.keys(y)].filter((p) => p !== "obstaculos" && p !== "zonas")))
    if (JSON.stringify(x[p]) !== JSON.stringify(y[p])) pos++;
  for (const z of new Set([...Object.keys(x.zonas ?? {}), ...Object.keys(y.zonas ?? {})]))
    if (JSON.stringify(x.zonas?.[z]) !== JSON.stringify(y.zonas?.[z])) pos++;
  const obst = JSON.stringify(x.obstaculos) !== JSON.stringify(y.obstaculos) ? 1 : 0;
  if (!pos && !obst) continue;
  const f = k.slice(0, 2);
  fam[f] ??= { fotos: new Set(), pos: 0, obst: 0 };
  fam[f].fotos.add(k); fam[f].pos += pos; fam[f].obst += obst;
}
for (const [f, v] of Object.entries(fam)) console.log(f, "fotos", v.fotos.size, "posiciones movidas", v.pos, "fotos con obstáculos cambiados", v.obst, "|", [...v.fotos].join(" "));
