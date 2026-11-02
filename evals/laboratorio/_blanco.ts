/* scratch it8 (sin commit): PNG blanco opaco 300×300 por el camino sin red. */
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
const foto = { data: new Uint8ClampedArray(300 * 300 * 4).fill(255), width: 300, height: 300 };
for (const m of ["sin-modelo", "sin-detecciones"] as const) {
  const loc = localizarYPreAnalizar(foto, m === "sin-modelo" ? null : [], m);
  const p = loc.preAnalisis;
  const r = prepararDesdeLaLocalizacion(loc);
  console.log(m, p.intacto, p.veredicto, JSON.stringify(p.diagnostico.logo.caja), p.problemas.map((x) => x.id).join(","), "|", r.estado, r.etapas.map((e) => `${e.id}:${e.estado}`).join(" "));
}
