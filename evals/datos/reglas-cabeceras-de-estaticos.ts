/* Cabeceras de lo ESTÁTICO (vercel.json · auditoría del 2026-12-14).
 *   npx tsx evals/datos/reglas-cabeceras-de-estaticos.ts
 * `cabeceras-seguridad.ts` cubre el documento (pasa por la función); lo de
 * `public/` y `assets/` lo sirve el CDN sin pasar por ahí. Aquí se fija lo que
 * `vercel.json` le pone a eso, y lo que a propósito NO le pone. */
import { readFileSync } from "node:fs";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
type Regla = { source: string; headers: Array<{ key: string; value: string }> };
const reglas = (JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: Regla[] }).headers;
const de = (source: string, key: string) =>
  reglas.find((r) => r.source === source)?.headers.find((h) => h.key.toLowerCase() === key)?.value;

comprobar(
  "1 · todo lo estático lleva nosniff",
  de("/(.*)", "x-content-type-options") === "nosniff",
);
comprobar(
  "2 · y la misma política de referencia que el documento",
  de("/(.*)", "referrer-policy") === "strict-origin-when-cross-origin" &&
    /"referrer-policy": "strict-origin-when-cross-origin"/.test(
      readFileSync("src/lib/cabeceras-seguridad.ts", "utf8"),
    ),
);
comprobar(
  "3 · los archivos con huella (/assets) se guardan un año, inmutables",
  de("/assets/(.*)", "cache-control") === "public, max-age=31536000, immutable",
);
comprobar(
  "4 · /modelos conserva su caché de un día (las fotos se regeneran sin cambiar de nombre)",
  de("/modelos/(.*)", "cache-control") === "public, max-age=86400, stale-while-revalidate=604800",
);
/* A propósito: sin Cross-Origin-Resource-Policy. La instalación en IIS de la
 * tienda y los documentos del pedido pueden pedir fotos de prendas desde otro
 * origen; cerrarlo sin medir quién las pide las dejaría en blanco. Tampoco va
 * una CSP aquí: la del documento vive en `cabeceras-seguridad.ts`. */
comprobar(
  "5 · no se cierra el uso entre orígenes ni se duplica la CSP sin haberlo medido",
  !reglas.some((r) =>
    r.headers.some((h) => /cross-origin-resource-policy|content-security-policy/i.test(h.key)),
  ),
);
comprobar(
  "6 · ninguna regla general pisa el Cache-Control de las fotos",
  !reglas.find((r) => r.source === "/(.*)")!.headers.some((h) => /cache-control/i.test(h.key)),
);

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) rota(s).`);
  process.exit(1);
}
console.log("\nTodo en orden: cabeceras de estáticos.");
