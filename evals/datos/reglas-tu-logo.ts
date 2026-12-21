import { readFileSync } from "node:fs";

/* C22 · «TU LOGO» (tanda 2 de sucursal, 2026-12-21): vista previa del logo
 * recortado con nombre y medida ANTES de los hilos.
 *
 *  1. La barra es Subir · Tu logo · Hilos · Bordado · Listo.
 *  2. «Continuar» sin nombre no avanza y dice por qué; con nombre, sí.
 *  3. 8.0 × 5.0 + nombre → lo que se guarda es lo que precarga el estudio
 *     (medidaEscrita, la sugerida no la pisa) y la solicitud/alta (descripcion).
 *  4. El lugar del camino «tu-logo» se retoma tras recargar, una vez.
 *  5. La pantalla está enganchada: [Usar] abre «Tu logo», no los hilos.
 *   npx tsx evals/datos/reglas-tu-logo.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const datos = new Map<string, string>();
const almacen = {
  getItem: (k: string) => datos.get(k) ?? null,
  setItem: (k: string, v: string) => void datos.set(k, v),
  removeItem: (k: string) => void datos.delete(k),
};
(globalThis as { window?: unknown }).window = { sessionStorage: almacen };

const pasos = await import("../../src/lib/pasos-del-logo");
const tu = await import("../../src/lib/tu-logo");
const lugar = await import("../../src/lib/lugar-del-camino");
const { esMedidaEscrita } = await import("../../src/lib/medida-del-logotipo-cm");
const { medidaEscrita } = await import("../../src/lib/medida-libre");

/* 1 ─ La barra. */
const barra = pasos.estadoDeLosPasos("tu-logo", {
  arte: true,
  recorte: false,
  nombre: false,
  hilos: false,
  colocado: false,
  generado: false,
});
comprobar(
  "la barra es Subir · Tu logo · Hilos · Bordado · Listo",
  barra.map((x) => x.rotulo).join(" · ") === "Subir · Tu logo · Hilos · Bordado · Listo",
);
comprobar("«Recortar» ya no es un paso propio", !pasos.PASOS_DEL_LOGO.includes("recortar" as never));
comprobar(
  "con arte y sin recorte, la pantalla está en «Tu logo»; abierta, también encima de los hilos",
  pasos.pasoActualDelLogo({
    subpaso: "logotipo",
    vista: "editor",
    enHilos: false,
    recortando: false,
    hayArte: true,
  }) === "tu-logo" &&
    pasos.pasoActualDelLogo({
      subpaso: "logotipo",
      vista: "editor",
      enHilos: true,
      recortando: true,
      hayArte: true,
    }) === "tu-logo",
);
comprobar(
  "«Tu logo» queda hecho con el nombre guardado; después siguen los hilos",
  pasos.estadoDeLosPasos("hilos", {
    arte: true,
    recorte: false,
    nombre: true,
    hilos: false,
    colocado: false,
    generado: false,
  })[1]!.estado === "hecho" && pasos.siguientePaso("tu-logo") === "hilos",
);

/* 2 ─ Continuar sin nombre. */
const sin = tu.faltaParaContinuar({ nombre: "   " });
comprobar("sin nombre «Continuar» no avanza", sin !== null);
comprobar("y dice qué falta", !!sin && sin.includes("nombre del logotipo"), sin ?? "");
comprobar("con nombre avanza", tu.faltaParaContinuar({ nombre: "Taller Ruiz" }) === null);
comprobar(
  "el nombre se guarda en mayúsculas y a lo más 60 caracteres",
  tu.nombreDelLogo("taller ruiz") === "TALLER RUIZ" &&
    tu.nombreDelLogo("x".repeat(80)).length === 60 &&
    tu.LARGO_NOMBRE_DEL_LOGO === 60,
);

/* 3 ─ 8.0 × 5.0 + nombre → precarga. */
const g = tu.loQueGuardaTuLogo(
  { nombre: "Taller Ruiz", ancho: "8.0", largo: "5,0" },
  { anchoCm: 7.2, altoCm: 4.5 },
);
comprobar(
  "8.0 × 5.0 se guarda tal cual, fijada y ESCRITA (C46)",
  g.arte?.anchoCm === 8 &&
    g.arte.altoCm === 5 &&
    g.arte.medidaFijada === true &&
    g.arte.medidaEscrita === true,
  JSON.stringify(g.arte),
);
const eleccion = { descripcion: g.descripcion, arte: { ...g.arte! } };
comprobar(
  "el estudio de bordado arranca con 8.0 × 5.0 (medidaEscrita de la elección)",
  JSON.stringify(medidaEscrita(eleccion as never)) === JSON.stringify({ anchoCm: 8, altoCm: 5 }) &&
    esMedidaEscrita(eleccion.arte),
);
comprobar(
  "la solicitud y el alta del cierre leen el mismo nombre (Eleccion.descripcion)",
  eleccion.descripcion === "TALLER RUIZ",
);
const menu = readFileSync("src/components/flujo/paso3/MenuDeTamano.tsx", "utf8");
comprobar(
  "la sugerida del menú no corre sobre una medida escrita",
  menu.includes("!el.arte?.medidaEscrita &&"),
);
const sinTocar = tu.loQueGuardaTuLogo(
  { nombre: "Taller Ruiz", ancho: "7.2", largo: "4.5" },
  { anchoCm: 7.2, altoCm: 4.5 },
);
comprobar("guardar sin tocar la medida no la vuelve «escrita»", sinTocar.arte === null);
comprobar(
  "la clase y la clave del 9 se dicen junto a la medida (o se declara pendiente)",
  /^(Chico|Mediano|Grande) · LG\w+$/.test(tu.claseYClave("Bordado", 8, 5)) &&
    tu.claseYClave("Bordado", null, 5) === "Escribe la medida para ver su clase",
  tu.claseYClave("Bordado", 8, 5),
);

/* 4 ─ Recargar en «Tu logo». */
datos.set(lugar.LLAVE_LUGAR, JSON.stringify({ momento: "armar" }));
lugar.anotarLugarDelCamino({ logoAbierto: "tu-logo", logoEn: "PECHO IZQUIERDO" }, almacen);
lugar.olvidarLugarAlCargar();
comprobar(
  "el lugar «tu-logo» se retoma tras recargar, sólo en ese logotipo y una vez",
  lugar.tomarEstudioDelLogo("ESPALDA") === undefined &&
    lugar.tomarEstudioDelLogo("PECHO IZQUIERDO") === "tu-logo" &&
    lugar.tomarEstudioDelLogo("PECHO IZQUIERDO") === undefined,
);

/* 5 ─ El enganche en pantalla. */
const logo = readFileSync("src/components/flujo/paso3/Logo.tsx", "utf8");
const pantalla = readFileSync("src/components/flujo/paso3/TuLogo.tsx", "utf8");
const arreglo = readFileSync("src/components/flujo/paso3/ArregloDelLogotipo.tsx", "utf8");
comprobar(
  "[Usar este logotipo] abre «Tu logo», no los hilos",
  /marca41\("usar"\);\s*setRecepcion\(false\);\s*setTuLogo\(true\);/.test(logo),
);
comprobar(
  "«Continuar» de «Tu logo» es el que abre los hilos; «Guardar cambios» se queda",
  /if \(!continuar\) return;\s*setTuLogo\(false\);[\s\S]{0,140}setSeccionHilos\(true\);/.test(logo),
);
comprobar(
  "«Tu logo» recarga en su lugar del camino",
  logo.includes('useState(delLugar === "tu-logo")') && logo.includes('? "tu-logo"'),
);
comprobar(
  "el nombre es el primer campo y el recorte es sobre la imagen ORIGINAL",
  pantalla.indexOf('data-testid="tu-logo-nombre"') < pantalla.indexOf("<CamposDeMedida") &&
    logo.includes("src: el.arte?.sinRecortar ?? el.arte?.fondoBase ?? src"),
);
comprobar(
  "«Verlo sobre la prenda» sólo con color de la prenda",
  pantalla.includes("{colorDePrenda && !recortando && ("),
);
comprobar(
  "Ancho × Largo es UN componente compartido (arreglo y «Tu logo»)",
  arreglo.includes("<CamposDeMedida") &&
    pantalla.includes("<CamposDeMedida") &&
    !arreglo.includes('aria-label="Ancho en centímetros"'),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
