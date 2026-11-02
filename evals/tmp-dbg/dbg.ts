import { CASOS, cargarLogos, sintetizar } from "../logos-de-prueba/fotos-malas/sintetizar";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { refinarLaCajaGanadora } from "@/lib/vector/rescate-forma-cerrada";
import { preAnalizar } from "@/lib/vector/pre-analisis";
import { iou } from "@/lib/vector/detector-logotipo";
const logos = await cargarLogos();
for (const id of process.argv.slice(2)) {
  const caso = CASOS.find((c) => c.id === id)!;
  const { foto, verdad } = await sintetizar(caso, logos);
  const p0 = preAnalizar(foto);
  console.log(id, "verdad", verdad, "foto", foto.width, foto.height);
  console.log(" pre:", p0.veredicto, p0.aplicado, p0.diagnostico.logo.caja, p0.diagnostico.soporte.tipo, p0.hecho.map((h) => h.id), p0.diagnostico.logo.caja && iou(p0.diagnostico.logo.caja, verdad).toFixed(2));
  const r = refinarLaCajaGanadora(foto, p0, []);
  console.log(" ref:", r.aplicado, r.diagnostico.logo.caja, r.hecho.map((h) => h.id + ": " + h.que), r.diagnostico.logo.caja && iou(r.diagnostico.logo.caja, verdad).toFixed(2));
  const l = localizarYPreAnalizar(foto, null, "sin-modelo").preAnalisis;
  console.log(" loc:", l.veredicto, l.aplicado, l.diagnostico.logo.caja, l.hecho.map((h) => h.id), l.diagnostico.logo.caja && iou(l.diagnostico.logo.caja, verdad).toFixed(2));
}
