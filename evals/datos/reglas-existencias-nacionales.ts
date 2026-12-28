import fs from "node:fs";
import {
  avisoDeTraspaso,
  limpiarCiudad,
  tablaNacional,
  TRASPASO_INTEGRADO,
} from "@/lib/erp/existencias-nacionales";
import type { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";
import { revisarConsulta } from "../../bridge/consultar-catalogo";
import * as E from "../../bridge/consultas-entrega";

/* EXISTENCIAS A NIVEL NACIONAL (comentario 8 de Diego, 2026-12-28).
 *   npx tsx evals/datos/reglas-existencias-nacionales.ts
 * Filas inventadas con forma de Spu_ExistenciaxSuc (sin teléfonos reales). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const f = (
  suc: string,
  talla: string,
  disponible: number,
  enConteo = false,
): ExistenciaEnSucursal => ({
  sku: `PLAHT0101AZUL${talla}`.padEnd(15, "0").slice(0, 15),
  sucursal: suc,
  nombreSucursal: suc,
  almacen: `C-${suc}`,
  existencia: Math.max(0, disponible),
  asignado: 0,
  disponible,
  enConteo,
});
const SKU = "PLAHT0101AZUL";
const filas = [
  f("RENO", "0M", 3),
  f("RENO", "0G", 1),
  f("MADERO", "0M", 9),
  f("SUR", "0G", 4),
  f("NORTE", "0G", -2),
  f("CONTEO", "0M", 0, true),
  f("OTRO", "0M", 2),
];
filas.push({ ...f("AJENO", "0M", 50), sku: "PLAHT0101ROJO0M" });
const orden = (t: string) => ({ "0M": 2, "0G": 3 })[t];
const contactos = [
  { clave: "RENO", nombre: "RENO", telefono1: "000 000 0001", telefono2: null },
  { clave: "MADERO", nombre: "MADERO", telefono1: null, telefono2: "000 000 0002" },
];
const ubicaciones = [
  { clave: "RENO", ciudad: "C.P. 89359 Tampico,Tamaulipas, México" },
  { clave: "MADERO", ciudad: "XXXXXXXXXXXXXX" },
];
const t = tablaNacional({
  sku13: SKU,
  filas,
  contactos,
  ubicaciones,
  sucursalPropia: "norte",
  ordenDeTalla: orden,
});

comprobar(
  "la sucursal propia va arriba aunque no tenga",
  t.filas[0]?.clave === "NORTE" && t.filas[0].propia,
);
comprobar("un disponible negativo cuenta 0", t.filas[0]?.total === 0);
comprobar(
  "luego de más a menos piezas",
  t.filas
    .slice(1)
    .map((s) => s.clave)
    .join() === "MADERO,RENO,SUR,OTRO",
  t.filas.map((s) => `${s.clave}:${s.total}`).join(),
);
comprobar("otro color del mismo modelo no se cuela", !t.filas.some((s) => s.clave === "AJENO"));
comprobar("sin piezas (o en conteo) no aparece", !t.filas.some((s) => s.clave === "CONTEO"));
comprobar("contador: sucursales con disponibilidad sin la propia", t.conDisponibilidad === 4);
comprobar("tallas del país en el orden del catálogo", t.tallas.join() === "0M,0G");
const reno = t.filas.find((s) => s.clave === "RENO")!;
comprobar(
  "existencia por talla",
  reno.porTalla["0M"] === 3 && reno.porTalla["0G"] === 1 && reno.total === 4,
);
comprobar("teléfonos del ERP", reno.telefonos.join() === "000 000 0001");
comprobar(
  "ciudad limpia: «Tampico, Tamaulipas»",
  reno.ciudad === "Tampico, Tamaulipas",
  String(reno.ciudad),
);
comprobar(
  "ciudad basura del ERP → null",
  t.filas.find((s) => s.clave === "MADERO")?.ciudad === null,
);
comprobar("el ERP mandó ciudades", t.hayCiudades);

const g = tablaNacional({
  sku13: SKU,
  filas,
  contactos,
  ubicaciones: null,
  sucursalPropia: "NORTE",
  talla: "0G",
  ordenDeTalla: orden,
});
comprobar(
  "filtro por talla: sólo las que tienen esa talla, ordenadas por ella",
  g.filas.map((s) => s.clave).join() === "NORTE,SUR,RENO",
  g.filas.map((s) => s.clave).join(),
);
comprobar(
  "con filtro el contador es de esa talla",
  g.conDisponibilidad === 2 && g.totalNacional === 5,
);
comprobar(
  "sin la ruta de ciudades: null, no relleno",
  g.filas.every((s) => s.ciudad === null) && !g.hayCiudades,
);

comprobar(
  "limpiarCiudad quita C.P. y México",
  limpiarCiudad("C.P. 44520 Guadalajara, Jalisco, México") === "Guadalajara, Jalisco",
);
comprobar("limpiarCiudad vacío → null", limpiarCiudad("") === null && limpiarCiudad(null) === null);

comprobar("el traspaso NO está integrado", TRASPASO_INTEGRADO === false);
comprobar(
  "el aviso es el texto de Diego",
  avisoDeTraspaso("XXXX", "NORTE") ===
    "Hola XXXX, la sucursal NORTE está solicitando un traspaso, favor de revisar la solicitud en el ERP.",
);

/* Bridge: la ruta nueva sólo lee clave y ciudad, nunca la calle ni paquetería. */
let guarda = true;
try {
  revisarConsulta({ nombre: "u", texto: E.SQL_SUCURSALES_UBICACION, parametros: [], timeoutMs: 1 });
} catch {
  guarda = false;
}
comprobar("SQL_SUCURSALES_UBICACION pasa la guarda (SELECT con TOP)", guarda);
comprobar(
  "ubicación: ciudadyedo sí; calle, paquetería y contraseña no",
  /ciudadyedo/.test(E.SQL_SUCURSALES_UBICACION) &&
    !/calleycol|Paq|pass/i.test(E.SQL_SUCURSALES_UBICACION),
);

/* Pantalla. */
const hoja = fs.readFileSync("src/components/flujo/ExistenciasDeLaPrenda.tsx", "utf8");
const nac = fs.readFileSync("src/components/flujo/ExistenciasNacionales.tsx", "utf8");
const css = fs.readFileSync("src/components/flujo/existencias-de-la-prenda.css", "utf8");
comprobar(
  "pestañas «En mi sucursal» y «A nivel nacional»",
  hoja.includes("En mi sucursal") && hoja.includes("A nivel nacional"),
);
comprobar(
  "columnas Sucursal · Ciudad · Teléfono · Total",
  ["Sucursal", "Ciudad", "Teléfono", "Total"].every(
    (c) => nac.includes(`>${c}<`) || nac.includes(`>\n                ${c}`),
  ),
);
comprobar(
  "«Solicitar traspaso» con «Próximamente» y aria-disabled",
  /Solicitar traspaso[\s\S]{0,200}Próximamente/.test(nac) && nac.includes("aria-disabled"),
);
comprobar(
  "no hay envío de traspaso en la pantalla",
  !/fetch\(|bridge\.(enviar|traspaso)/.test(nac),
);
comprobar("sólo tokens en el CSS", !/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(css));

console.log(fallas === 0 ? "\nExistencias nacionales: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
