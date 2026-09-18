import { escalaDelBordadoEnPx } from "@/lib/bordado-en-prenda";

/* Escala del bordado sobre la prenda · el último eslabón.
 *
 * `escalaDelBordadoEnPx` (en `bordado-en-prenda.ts`) convierte "el bordado
 * mide X cm, la prenda mide Y cm, la foto tiene Z px de ancho" en cuántos
 * píxeles debe medir el bordado en la previsualización que el cliente firma.
 *
 * Estas son las pruebas mínimas del encargo:
 *  1. la escala sale correcta a partir de medidas reales en cm,
 *  2. si falta el ancho real de la prenda, se DECLARA, no se inventa
 *     (el hueco de MASTER-DATOS-REALES.md §8),
 *  3. lo mismo si falta cualquier otro dato o si la medida no es creíble,
 *  4. la salida es determinista.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— La escala sale correcta a partir de medidas reales en cm —");
{
  // Un bordado de 9 cm sobre una prenda de 45 cm de ancho, fotografiada a
  // 900 px de ancho natural: 9/45 = 20 % → 180 px.
  const r = escalaDelBordadoEnPx({ anchoLogoCm: 9, anchoPrendaCm: 45, anchoFotoPx: 900 });
  comprobar("ok: true", r.ok === true);
  if (r.ok) {
    comprobar("180 px de ancho", r.anchoPx === 180, String(r.anchoPx));
    comprobar("20% del ancho de la foto", r.anchoPct === 20, String(r.anchoPct));
  }
}

console.log("\n— El redondeo da un entero, con un mínimo de 1px —");
{
  // Un bordado minúsculo sobre una prenda grande: la proporción real da
  // menos de medio píxel, pero 0px no se puede dibujar.
  const r = escalaDelBordadoEnPx({ anchoLogoCm: 0.1, anchoPrendaCm: 200, anchoFotoPx: 50 });
  comprobar("ok: true", r.ok === true);
  if (r.ok) {
    comprobar("nunca menos de 1px", r.anchoPx >= 1, String(r.anchoPx));
    comprobar("el resultado es un entero", Number.isInteger(r.anchoPx), String(r.anchoPx));
  }
}

console.log("\n— Falta el ancho real de la prenda: se declara, no se inventa —");
{
  const r = escalaDelBordadoEnPx({ anchoLogoCm: 9, anchoPrendaCm: null, anchoFotoPx: 900 });
  comprobar("ok: false", r.ok === false);
  if (!r.ok) {
    /* EL MOTIVO TIENE QUE SER ACCIONABLE, NO SOLO HONESTO.
     *
     * Decir "falta un dato" deja a quien lee sin saber a quién pedírselo. Este
     * motivo nombra el archivo y el estado concreto —las 15 ranuras en
     * PENDIENTE— porque esa es la diferencia entre un hueco declarado y un
     * hueco que alguien puede cerrar mañana. Antes esta prueba exigía la cadena
     * "MASTER-DATOS-REALES"; se cambió por lo que de verdad importa: que diga
     * QUÉ falta y DÓNDE está. */
    comprobar(
      "el motivo nombra el hueco declarado, no dibuja un tamaño a ojo",
      r.motivo.includes("ancho real de la prenda") && r.motivo.includes("PENDIENTE"),
      r.motivo,
    );
    comprobar(
      "y dice qué lo destrabaría, para que no se quede como un pendiente sin dueño",
      r.motivo.includes("limites-bordado.json"),
      r.motivo,
    );
  }
}

console.log("\n— Falta la medida real del bordado: también se declara —");
{
  const r = escalaDelBordadoEnPx({ anchoLogoCm: null, anchoPrendaCm: 45, anchoFotoPx: 900 });
  comprobar("ok: false", r.ok === false);
  if (!r.ok) {
    comprobar(
      "el motivo habla del bordado, no de la prenda",
      r.motivo.includes("bordado"),
      r.motivo,
    );
  }
}

console.log("\n— La foto sin tamaño en píxeles válido también se declara —");
{
  const cero = escalaDelBordadoEnPx({ anchoLogoCm: 9, anchoPrendaCm: 45, anchoFotoPx: 0 });
  const negativo = escalaDelBordadoEnPx({ anchoLogoCm: 9, anchoPrendaCm: 45, anchoFotoPx: -10 });
  comprobar("0 px: ok false", cero.ok === false);
  comprobar("px negativo: ok false", negativo.ok === false);
}

console.log("\n— Una medida no creíble (bordado más ancho que la prenda) se declara —");
{
  const r = escalaDelBordadoEnPx({ anchoLogoCm: 50, anchoPrendaCm: 45, anchoFotoPx: 900 });
  comprobar("ok: false", r.ok === false);
  if (!r.ok) {
    comprobar(
      "el motivo dice que la medida no es creíble",
      r.motivo.includes("no es creíble"),
      r.motivo,
    );
  }
}

console.log("\n— Un bordado exactamente del ancho de la prenda sí se acepta (100%) —");
{
  const r = escalaDelBordadoEnPx({ anchoLogoCm: 45, anchoPrendaCm: 45, anchoFotoPx: 900 });
  comprobar("ok: true, 900px, 100%", r.ok === true && r.anchoPx === 900 && r.anchoPct === 100);
}

console.log("\n— La salida es determinista: la misma entrada da la misma salida —");
{
  const entrada = { anchoLogoCm: 7.4, anchoPrendaCm: 38.2, anchoFotoPx: 812 };
  const primera = escalaDelBordadoEnPx(entrada);
  const segunda = escalaDelBordadoEnPx(entrada);
  comprobar(
    "dos corridas sobre la misma entrada dan el mismo resultado",
    JSON.stringify(primera) === JSON.stringify(segunda),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} comprobacion(es) fallaron.\n`);
process.exit(fallas === 0 ? 0 : 1);
