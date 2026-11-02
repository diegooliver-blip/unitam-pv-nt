const fs = require("fs");
const filas = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const ORILLA = +(process.argv[3] ?? 0.01), IOUD = +(process.argv[4] ?? 0.1), S = 0.6;
const iou = (a, b) => {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const i = ix * iy, u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i;
  return u > 0 ? i / u : 0;
};
const duda = (f) => {
  if (!f.caja || f.intacto) return null;
  const [x0, y0, x1, y1] = f.caja;
  if (Math.min(x0, y0, f.W - x1, f.H - y1) / Math.min(f.W, f.H) < ORILLA) return "orilla";
  if (f.diag.soporte.tipo === "superficie" && f.diag.logo.parteDeLaFoto >= +(process.argv[5] ?? 0.45) && !f.hecho.includes("foto-llena")) return "area";
  const seg = f.red.filter((d) => d.s >= S);
  if (seg.length && seg.every((d) => iou(f.caja, d.c) < IOUD)) return "desacuerdo";
  return null;
};
const res = {};
for (const f of filas) {
  if (!f.listo17 || f.veredicto === "volver-a-tomar") continue;
  const s = (res[f.split] ??= { listo: 0, bien: 0, quitaBien: 0, quitaMal: 0, ids: [] });
  s.listo++; if (f.bien) s.bien++;
  const d = duda(f);
  if (d) { f.bien ? s.quitaBien++ : s.quitaMal++; s.ids.push(`${f.bien ? "OK" : "MAL"}:${f.id}:${d}`); }
}
for (const [k, s] of Object.entries(res)) {
  const l2 = s.listo - s.quitaBien - s.quitaMal;
  console.log(k, `listo ${s.listo} prec ${(100 * s.bien / s.listo).toFixed(1)}% -> listo ${l2} prec ${(100 * (s.bien - s.quitaBien) / l2).toFixed(1)}% · quita bien ${s.quitaBien} mal ${s.quitaMal}`);
  console.log("  " + s.ids.join(" "));
}
