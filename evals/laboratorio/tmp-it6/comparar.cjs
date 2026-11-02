const fs = require("fs");
const p = require("path");
const R = p.join(__dirname, "..", "resultados");
const base = require("C:/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/evals/laboratorio/resultados/base-it3.json").casos;
const banco = require("../banco.json").casos;
const ref = new Map(banco.map((c) => [c.id, c]));
const nuevo = new Map();
for (const f of fs.readdirSync(R).filter((n) => n.startsWith("it6.shard-")))
  for (const l of fs.readFileSync(p.join(R, f), "utf8").split("\n").filter(Boolean)) { const r = JSON.parse(l); nuevo.set(r.id, r); }
const iou = (a, b) => { if (!a || !b) return 0; const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]); const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0); return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i); };
const t = {};
let cambios = [];
for (const b of base) {
  const n = nuevo.get(b.id); if (!n || b.split === "validacion" && !/^val/.test(b.id)) {}
  if (!n) continue;
  const rc = ref.get(b.id).ref.caja;
  const ib = b.hayLogo ? iou(b.caja, rc) : 0, inn = n.hayLogo ? iou(n.caja, rc) : 0;
  const k = `${b.split}/${b.tipo}`; t[k] ??= { n: 0, b85: 0, n85: 0, b50: 0, n50: 0 };
  if (rc) { t[k].n++; t[k].b85 += ib >= 0.85; t[k].n85 += inn >= 0.85; t[k].b50 += ib >= 0.5; t[k].n50 += inn >= 0.5; }
  if (Math.abs(ib - inn) > 0.05 || b.hayLogo !== n.hayLogo || b.nColores !== n.nColores) cambios.push(`${b.id.padEnd(38)} iou ${ib.toFixed(2)}->${inn.toFixed(2)} hay ${b.hayLogo}->${n.hayLogo} col ${b.nColores}->${n.nColores}/${b.nColoresRef}`);
}
console.log(`medidos ${nuevo.size}`);
for (const [k, v] of Object.entries(t)) console.log(k.padEnd(30), `n=${v.n} IoU>=.85 ${v.b85}->${v.n85}  >=.5 ${v.b50}->${v.n50}`);
console.log(cambios.join("\n"));
