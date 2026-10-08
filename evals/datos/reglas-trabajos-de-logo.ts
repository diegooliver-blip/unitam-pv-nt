import {
  MAX_IMAGENES,
  SIN_TRABAJOS,
  cuantasCaben,
  estadoDeLaEstacion,
  reducirTrabajos,
  siguienteEnFila,
  trabajoActivo,
  type EntradaDeTrabajo,
  type EstadoDeTrabajos,
} from "@/lib/trabajos-de-logo";

/* VARIAS IMÁGENES · `trabajos-de-logo.ts` (pedido de Diego, 2026-10-07).
 * El reductor puro: tope de 3, dedupe por id, activo, quitar, y la cola de
 * uno en uno. La pantalla se prueba en e2e/v36-integracion-varias-imagenes. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const etapas = () => [];
const e = (id: string): EntradaDeTrabajo => ({
  id,
  nombre: `${id}.png`,
  origen: "archivo",
  original: `data:${id}`,
  marcado: true,
});
const agregar = (s: EstadoDeTrabajos, ...ids: string[]) =>
  reducirTrabajos(s, { tipo: "agregar", entradas: ids.map(e), etapas });

comprobar("el tope es 3", MAX_IMAGENES === 3);
let s = agregar(SIN_TRABAJOS, "a", "b", "c", "d");
comprobar("de 4 entran 3", s.trabajos.length === 3, s.trabajos.map((t) => t.id).join());
comprobar("la 4.ª se avisa", cuantasCaben([], ["a", "b", "c", "d"].map(e)).sobran === 1);
comprobar("el activo es la primera", trabajoActivo(s)?.id === "a");
comprobar("lleno, no entra otra", agregar(s, "z").trabajos.length === 3);

let d = agregar(SIN_TRABAJOS, "a");
d = agregar(d, "a", "b");
comprobar("dedupe por id", d.trabajos.map((t) => t.id).join() === "a,b");
comprobar("repetida contada", cuantasCaben(d.trabajos, [e("a")]).repetidas === 1);

s = reducirTrabajos(s, { tipo: "activo", id: "b" });
comprobar("activo cambia", trabajoActivo(s)?.id === "b");
comprobar(
  "activo a un id ajeno no cambia",
  reducirTrabajos(s, { tipo: "activo", id: "x" }).activo === "b",
);
s = reducirTrabajos(s, { tipo: "actualizar", id: "b", cambios: { imagenAlNt: "bordar" } });
comprobar(
  "la elección de la 2 no toca la 1",
  s.trabajos[0]?.imagenAlNt === "dejamos" && s.trabajos[1]?.imagenAlNt === "bordar",
);
const q = reducirTrabajos(s, { tipo: "quitar", id: "b" });
comprobar("quitar la activa pasa a la vecina", q.activo === "c" && q.trabajos.length === 2);
comprobar(
  "quitar la última vacía",
  reducirTrabajos(agregar(SIN_TRABAJOS, "a"), { tipo: "quitar", id: "a" }).activo === null,
);

/* LA COLA DE UNO EN UNO */
let c = agregar(SIN_TRABAJOS, "a", "b", "c");
comprobar("arranca la primera", siguienteEnFila(c.trabajos) === "a");
c = reducirTrabajos(c, { tipo: "actualizar", id: "a", cambios: { iniciado: true } });
comprobar("con una corriendo, nadie más", siguienteEnFila(c.trabajos) === null);
comprobar(
  "estados: en vivo y en fila",
  estadoDeLaEstacion(c.trabajos[0]!) === "en-vivo" &&
    estadoDeLaEstacion(c.trabajos[1]!) === "en-fila",
);
c = reducirTrabajos(c, { tipo: "actualizar", id: "a", cambios: { terminado: true } });
comprobar("terminó la 1, sigue la 2", siguienteEnFila(c.trabajos) === "b");
comprobar("la 1 está lista", estadoDeLaEstacion(c.trabajos[0]!) === "listo");
c = reducirTrabajos(c, { tipo: "reiniciar", id: "a", etapas });
comprobar(
  "reiniciar deja en blanco y sube la vuelta",
  c.trabajos[0]?.vuelta === 1 && !c.trabajos[0]?.iniciado && c.trabajos[0]?.resultado === null,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo bien");
process.exit(fallas ? 1 : 0);
