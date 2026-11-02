const fs = require("fs");
const filas = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const split = process.argv[3] || "calibracion";
const xs = filas.filter((f) => f.split === split && f.listo17 && f.veredicto !== "volver-a-tomar");
const rasgo = (f) => {
  const [x0, y0, x1, y1] = f.caja || [0, 0, 0, 0];
  const m = Math.min(x0, y0, f.W - x1, f.H - y1) / Math.min(f.W, f.H);
  return {
    borde: +m.toFixed(3),
    parte: +(f.diag.logo.parteDeLaFoto).toFixed(3),
    iouRed: f.iouRed == null ? null : +f.iouRed.toFixed(2),
    sTop: f.sTop == null ? null : +f.sTop.toFixed(2),
    contr: Math.round(f.diag.contraste),
    conf: +f.confianza.toFixed(2),
    sop: f.diag.soporte.tipo[0],
    det: f.detector[0] + "/" + (f.motivo || "-"),
    fondo: +(f.diag.fondoComplejo).toFixed(2),
    lado: Math.round(f.diag.logo.ladoMayorPx),
    prob: f.problemas.join(","),
  };
};
let bien = 0;
for (const f of xs) {
  if (f.bien) bien++;
  console.log((f.bien ? "OK " : f.cajaOk === false || !f.hayRef ? "CAJ" : "OTR") + " " + f.id.padEnd(36), f.iouRef == null ? "-" : f.iouRef.toFixed(2), JSON.stringify(rasgo(f)));
}
console.log(split, "listo", xs.length, "bien", bien);
