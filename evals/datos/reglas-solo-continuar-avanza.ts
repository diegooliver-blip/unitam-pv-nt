import { readFileSync } from "node:fs";
import { telefonoAgrupado, turnoDelAlta } from "@/lib/solo-continuar";

/* C44 · SOLO «CONTINUAR» AVANZA (Diego, 2026-12-21; comentarios 19, 24 y 26
 * de la tanda 2 de sucursal). Ningún otro botón, selección, borrado, guardado
 * ni campo completo cambia de pantalla, pestaña, paso, sección ni mueve el
 * foco por sí solo. Regla de fuente: falla si reaparece un avance solo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}
const leer = (r: string) => readFileSync(new URL(`../../${r}`, import.meta.url), "utf8");
/** El código sin comentarios: lo quitado se cita en comentarios a propósito. */
const codigo = (r: string) =>
  leer(r)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

console.log("\nLógica pura · el turno del alta no cambia al completarse");
comprobar("«8331234567» se lee «833 123 4567»", telefonoAgrupado("8331234567") === "833 123 4567");
comprobar("a medias también se agrupa", telefonoAgrupado("833123") === "833 123");
comprobar(
  "dato completo: derivado avanza, el turno se queda",
  turnoDelAlta<string>(null, "tel", "correo") === "tel",
);
comprobar("«Seguir» fija el turno nuevo", turnoDelAlta<string>(null, "correo", "correo") === "correo");
comprobar("reabrir a mano manda", turnoDelAlta<string>("nombre", "cierre", "cierre") === "nombre");
comprobar(
  "alta completa no se va sola: el cierre espera su «Continuar»",
  turnoDelAlta<string>(null, "cierre", "cierre") === "cierre",
);
comprobar(
  "clave repetida descubierta en el cierre: regresa a corregirla",
  turnoDelAlta<string>(null, "cierre", "clave") === "clave",
);

console.log("\nAlta de cliente · BloqueCliente y el teclado");
const bloque = codigo("src/components/momentos/BloqueCliente.tsx");
comprobar("sin `onCompleto={() => salir(`", !bloque.includes("onCompleto={() => salir("));
comprobar("sin reloj de 1400 ms del nombre", !/setTimeout\([^)]*1400/.test(bloque));
comprobar("sin `tecleandoNombre`", !bloque.includes("tecleandoNombre"));
comprobar(
  "el alta completa no llama `onListo` desde un efecto",
  !/useEffect\(\(\) => \{\s*if \(listo[^}]*onListo\(\)/.test(bloque),
);
comprobar("hay un «Continuar» final del alta", bloque.includes('data-testid="cliente-continuar"'));
comprobar(
  "las burbujas de factura y régimen no limpian `editando`",
  !/function responder[\s\S]{0,400}setEditando\(null\)/.test(bloque) &&
    !/regimenFiscal: o\.clave \}\);\s*setEditando\(null\)/.test(bloque),
);
comprobar(
  "«No tiene WhatsApp» selecciona, no sale",
  !/setSinWhatsApp\(true\);\s*salir\(/.test(bloque),
);
comprobar("el teléfono no se salta «Seguir» (`sinSeguir`)", !/^\s*sinSeguir\s*$/m.test(bloque));
const teclado = codigo("src/components/ficha/TecladoNumerico.tsx");
comprobar("el teclado no avanza solo a los 10 dígitos", !teclado.includes("onCompleto"));
comprobar("el teclado sólo avanza con Enter", teclado.includes('ev.key !== "Enter"'));

console.log("\nArreglo del logotipo y lote");
const arreglo = codigo("src/components/flujo/paso3/ArregloDelLogotipo.tsx");
comprobar("«Así está bien, seguir» ya no existe", !arreglo.includes("Así está bien, seguir"));
comprobar("hay «Continuar» que guarda y sale", arreglo.includes("guardar(arte, true)"));
comprobar(
  "«Guardar cambios» guarda sin salir",
  /data-testid="arreglo-guardar"[\s\S]{0,400}guardar\(\);/.test(arreglo),
);
comprobar("«Usar la imagen del cliente» no sale", arreglo.includes("guardar(original);"));
const logo = codigo("src/components/flujo/paso3/Logo.tsx");
comprobar(
  "guardar el arreglo sólo sale con `salir`",
  /if \(!salir\) return;\s*soltar\(\);\s*onAlTamano\?\.\(\);/.test(logo),
);
comprobar(
  "el lote no se usa solo al quedar lista la tarjeta",
  !/marcarParaRevisar\(auto\.foto, false\);\s*return;\s*\}\s*seguirElLote\(\);/.test(logo),
);
comprobar("«Usar todos» no salta de tarjeta", !logo.includes("onUsarTodos={seguirElLote}"));
comprobar("la tarjeta del lote dice «Continuar con el siguiente»", logo.includes("Continuar con el siguiente"));

console.log("\nEstudio · posición vacía, quitar y textos");
const editor = codigo("src/components/flujo/paso3/Editor.tsx");
const contestar = editor.match(/const contestarVacia = [\s\S]*?\n {2}\};/)?.[0] ?? "";
comprobar("`contestarVacia` existe", contestar.length > 0);
comprobar("`contestarVacia` no llama `irAlTamano()`", !contestar.includes("irAlTamano()"));
comprobar(
  "todo quitar borra lo contestado en «¿Qué lleva?»",
  /const quitarPosicion = [\s\S]{0,300}quitarDelPedido\([\s\S]{0,200}setQueVaElegido/.test(editor),
);
comprobar("quitar ofrece «Deshacer»", editor.includes("const quitarConDeshacer"));
comprobar(
  "elegir renglones no enfoca «Texto 1»",
  !/querySelector<HTMLInputElement>\(\s*'\[data-testid="texto-renglon-1"\]'/.test(editor),
);

console.log("\nCierre, alarmas, prendas y piezas");
comprobar(
  "resolver una alarma no regresa solo a los 1200 ms",
  !/setTimeout\(volverAlResumen, 1200\)/.test(codigo("src/routes/index.tsx")),
);
comprobar(
  "quitar todas las prendas no regresa solo",
  !/if \(sinPrendas\) onAtras\(\)/.test(codigo("src/components/flujo/Paso3Bordado.tsx")),
);
comprobar(
  "firmar no desplaza a «Levantar»",
  !codigo("src/components/flujo/cierre/SeccionFirma.tsx").includes("scrollIntoView"),
);
comprobar(
  "abrir Observaciones no desplaza a «Levantar»",
  !/setVerObs\(\(v\) => !v\);\s*requestAnimationFrame/.test(
    codigo("src/components/flujo/Paso4Cerrar.tsx"),
  ),
);
comprobar(
  "la salida del bloqueo no enfoca el color",
  !codigo("src/components/personalizacion/PersonalizarPieza.tsx").includes(
    "colorRef.current?.focus()",
  ),
);
comprobar(
  "tocar una talla no enfoca su campo",
  !/campos\.current\.get\(s\.sku\)\?\.focus\(/.test(codigo("src/components/flujo/FichaPrenda.tsx")),
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
