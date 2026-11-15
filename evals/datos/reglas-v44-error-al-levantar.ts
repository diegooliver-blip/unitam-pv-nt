/* v44 · H01 · EL ERROR AL LEVANTAR DICE LA CAUSA VERDADERA.
 *
 * Antes, todo lo que llegaba sin el código de plataforma salía como
 * SIN_CONEXION («cuando regrese la red»), aunque el servidor SÍ contestó con
 * un 500. Ahora SIN_CONEXION es solo para el fetch que no llegó al servidor
 * (TypeError de red, abort/timeout); cualquier respuesta sin código es INTERNO.
 *
 * Corre: npx tsx evals/datos/reglas-v44-error-al-levantar.ts
 */
import { falloDeLlamada } from "@/lib/pedido-solicitud";
import { QUE_HACER } from "@/server/pedidos/contrato";

let fallas = 0;
function regla(nombre: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "ok  " : "FALLA"} ${nombre}${ok ? "" : ` · ${detalle}`}`);
  if (!ok) fallas++;
}

/* 1 · El servidor contestó 500 sin código. TanStack Start lanza
 *     `new Error(await response.text())` (serverFnFetcher.js): un Error común
 *     con el cuerpo, vacío o con HTML/texto del proxy. */
for (const [nombre, e] of [
  ["500 con cuerpo vacío", new Error("")],
  ["500 con texto del proxy", new Error("Internal Server Error")],
  ["500 con HTML", new Error("<html><body>502 Bad Gateway</body></html>")],
  ["500 sin content-type (invariant)", new Error("Invariant failed")],
] as const) {
  const r = falloDeLlamada(e);
  regla(`${nombre} → INTERNO`, r.codigo === "INTERNO", JSON.stringify(r));
  regla(
    `${nombre} → no dice «No hay conexión»`,
    !/No hay conexión|regrese la red/i.test(r.mensaje),
    r.mensaje,
  );
  regla(
    `${nombre} → no enseña el cuerpo crudo`,
    !/Internal Server Error|<html|Invariant/i.test(r.mensaje),
    r.mensaje,
  );
}

/* 2 · El fetch NO llegó al servidor: eso sí es SIN_CONEXION. */
for (const [nombre, e] of [
  ["TypeError de Chrome", new TypeError("Failed to fetch")],
  ["TypeError de Firefox", new TypeError("NetworkError when attempting to fetch resource.")],
  ["TypeError de Safari", new TypeError("Load failed")],
  ["Abort", new DOMException("The operation was aborted.", "AbortError")],
  ["Timeout", new DOMException("signal timed out", "TimeoutError")],
] as const) {
  const r = falloDeLlamada(e);
  regla(`${nombre} → SIN_CONEXION`, r.codigo === "SIN_CONEXION", JSON.stringify(r));
}

/* 3 · Lo que ya traía código sigue igual (no se toca el contrato). */
{
  const r = falloDeLlamada(new Error("Se cayó la base. [INTERNO · ref abc-123]"));
  regla(
    "INTERNO con código conserva su referencia",
    r.codigo === "INTERNO" && r.referencia === "abc-123",
    JSON.stringify(r),
  );
  const v = falloDeLlamada(
    new Error("Datos con mala forma. (partidas.0: too_small) [ENTRADA_INVALIDA · ref r9]"),
  );
  regla(
    "ENTRADA_INVALIDA sigue con sus campos",
    v.codigo === "ENTRADA_INVALIDA" && v.campos.join() === "partidas.0: too_small",
    JSON.stringify(v),
  );
  const i = falloDeLlamada(new Error(""));
  regla(
    "INTERNO sin código usa la frase del contrato y referencia nula",
    i.codigo === "INTERNO" && i.mensaje === QUE_HACER.INTERNO && i.referencia === null,
    JSON.stringify(i),
  );
}

console.log(fallas ? `\n${fallas} regla(s) fallan` : "\ntodas pasan");
process.exit(fallas ? 1 : 0);
