import fs from "node:fs";
import {
  estadoDeLaConsulta,
  resumenDeLlegada,
  tablaDeExistencias,
  type RespuestaDeExistencias,
} from "@/lib/erp/existencias-de-la-prenda";
import { ArticuloDelErp } from "@/lib/erp/contrato-bridge";
import { adaptarArticulo } from "../../bridge/adaptadores";

/* EXISTENCIAS DE LA PRENDA A PETICIÓN (orden de Diego, 2026-12-14).
 *
 * El botón «Existencias» de la hoja de la prenda enseña lo de «Agregar
 * productos» del NT: por talla, piezas en tienda y en almacén
 * (UscSelectorProducto.Designer.cs:251, :278) y, en el «+», las órdenes de
 * producción con su fecha (:133-154; ProductosPedido.cs:184-195).
 *
 * Las filas de abajo son las que el ERP vivo devolvió el 2026-12-14 para
 * CAVSML0F4302C en NORTE (spu_ConsultaArticulo RS0/RS3), recortadas a 3 tallas.
 *
 *   npx tsx evals/datos/reglas-existencias-de-la-prenda.ts
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const RS0 = [
  {
    SKU: "CAVSML0F4302C36   ",
    Talla: "36",
    ExiTienda: 2,
    ExiAlmacen: 606,
    Tipo: 1,
    Fecha: "2027-01-15T00:00:00.000Z",
    Programada: 271,
    Maximo: 1,
    Transito: 0,
    Muestras: 0,
  },
  {
    SKU: "CAVSML0F4302C32   ",
    Talla: "32",
    ExiTienda: 1,
    ExiAlmacen: 262,
    Tipo: 1,
    Fecha: "2027-01-15T00:00:00.000Z",
    Programada: 198,
    Maximo: 1,
    Transito: 0,
    Muestras: 0,
  },
  {
    SKU: "CAVSML0F4302C38   ",
    Talla: "38",
    ExiTienda: -3,
    ExiAlmacen: 627,
    Tipo: 1,
    Fecha: "1900-01-01T00:00:00.000Z",
    Programada: 0,
    Maximo: 1,
    Transito: 0,
    Muestras: 0,
  },
];
const RS3 = [
  {
    ITEMNMBR: "CAVSML0F4302C32     ",
    OP: "OP0110653 ",
    Fecha: "2027-01-15T00:00:00.000Z",
    Cantidad: 72,
  },
  {
    ITEMNMBR: "CAVSML0F4302C32     ",
    OP: "OP0110224 ",
    Fecha: "2026-12-25T00:00:00.000Z",
    Cantidad: 54,
  },
  {
    ITEMNMBR: "CAVSML0F4302C32     ",
    OP: "OP0110432 ",
    Fecha: "2027-01-06T00:00:00.000Z",
    Cantidad: 72,
  },
  {
    ITEMNMBR: "CAVSML0F4302C36     ",
    OP: "OP0110057 ",
    Fecha: "2026-12-25T00:00:00.000Z",
    Cantidad: 0,
  },
  {
    ITEMNMBR: "CAVSML0F4302C36     ",
    OP: "OP0110999 ",
    Fecha: "1900-01-01T00:00:00.000Z",
    Cantidad: 12,
  },
];

const articulo = adaptarArticulo(
  "CAVSML0F4302C",
  "NORTE",
  RS0,
  [],
  "2026-12-14T18:00:00.000Z",
  RS3,
);
comprobar("lo que arma el bridge cumple el contrato", ArticuloDelErp.safeParse(articulo).success);

const orden = (t: string) => ({ "32": 1, "36": 2, "38": 3 })[t];
const tabla = tablaDeExistencias(articulo, orden);

comprobar(
  "una fila por talla, en el orden del catálogo",
  tabla.filas.map((f) => f.talla).join() === "32,36,38",
);
comprobar("la tabla dice de qué sucursal es la tienda", tabla.sucursal === "NORTE");
const t32 = tabla.filas[0]!;
comprobar("tienda y almacén van por separado", t32.enTienda === 1 && t32.enAlmacen === 262);
comprobar(
  "el «+» trae las llegadas de la más próxima a la más lejana",
  t32.llegadas.map((l) => l.fecha).join() === "2026-12-25,2027-01-06,2027-01-15",
);
comprobar(
  "la próxima llegada es la primera con fecha",
  t32.proxima?.fecha === "2026-12-25" && t32.proxima.cantidad === 54,
);
comprobar("el folio de la OP llega sin espacios", t32.llegadas[0]?.op === "OP0110224");
const t36 = tabla.filas[1]!;
comprobar(
  "una OP con cantidad 0 no es una llegada",
  !t36.llegadas.some((l) => l.op === "OP0110057"),
);
comprobar(
  "la fecha centinela 1900-01-01 no se enseña como fecha",
  t36.llegadas.length === 1 && t36.llegadas[0]?.fecha === null && t36.proxima === null,
);
const t38 = tabla.filas[2]!;
comprobar("un disponible negativo del ERP se enseña como 0", t38.enTienda === 0);
comprobar("sin OPs no hay llegadas ni próxima", t38.llegadas.length === 0 && t38.proxima === null);
comprobar(
  "los totales suman las filas",
  tabla.totalEnTienda === 3 && tabla.totalEnAlmacen === 1495,
);
comprobar(
  "lo que el ERP no mandó (tránsito) viaja null, no 0",
  tablaDeExistencias({
    sucursal: "NORTE",
    tallas: [{ ...articulo.tallas[0]!, transito: undefined }],
  }).filas[0]?.enTransito === null,
);

const f = (iso: string) => `<${iso}>`;
comprobar(
  "resumen con próxima y cuántas más",
  resumenDeLlegada(t32, f) === "54 pzas · <2026-12-25> · +2 más",
);
comprobar("resumen sin producción", resumenDeLlegada(t38, f) === "Sin producción programada");
comprobar(
  "resumen con OP sin fecha lo dice",
  resumenDeLlegada(t36, f) === "Producción programada sin fecha en el ERP",
);

const r = (
  origen: "vivo" | "snapshot" | "simulado",
  copiaLocal: boolean,
  tallas = articulo.tallas,
): RespuestaDeExistencias => ({
  datos: { sucursal: "NORTE", tallas },
  origen,
  al: "2026-12-14T18:00:00.000Z",
  copiaLocal,
});
comprobar(
  "mientras consulta no hay cifras",
  JSON.stringify(estadoDeLaConsulta(true, r("vivo", false))) === '{"fase":"consultando"}',
);
comprobar(
  "sin respuesta del ERP: se dice y no hay tabla",
  JSON.stringify(estadoDeLaConsulta(false, null)) === '{"fase":"sin-respuesta"}',
);
comprobar(
  "respuesta viva: al momento",
  estadoDeLaConsulta(false, r("vivo", false)).fase === "al-momento",
);
comprobar(
  "copia de la tablet: última conocida, no «al momento»",
  estadoDeLaConsulta(false, r("vivo", true)).fase === "ultima-conocida",
);
comprobar(
  "snapshot del bridge: última conocida",
  estadoDeLaConsulta(false, r("snapshot", false)).fase === "ultima-conocida",
);
comprobar(
  "bridge simulado: demostración declarada",
  estadoDeLaConsulta(false, r("simulado", false)).fase === "demostracion",
);
comprobar(
  "ERP vivo sin tallas: lo dice",
  estadoDeLaConsulta(false, r("vivo", false, [])).fase === "sin-tallas",
);
comprobar(
  "copia vacía no se hace pasar por «no hay tallas»",
  estadoDeLaConsulta(false, r("snapshot", false, [])).fase === "sin-respuesta",
);

/* La pantalla: el botón vive en la hoja de la prenda, la consulta sale al abrir
 * y fresca, y la rejilla de tallas sigue sin conteos (DEFINIDO 2026-10-06). */
/* La ficha salió a su archivo el 2026-12-21 (comentario 6): se leen los dos. */
const paso2 =
  fs.readFileSync("src/components/flujo/Paso2Prendas.tsx", "utf8") +
  fs.readFileSync("src/components/flujo/FichaPrenda.tsx", "utf8");
const hoja = fs.readFileSync("src/components/flujo/ExistenciasDeLaPrenda.tsx", "utf8");
const css = fs.readFileSync("src/components/flujo/existencias-de-la-prenda.css", "utf8");
comprobar(
  "Paso 2 monta el botón «Existencias» en la hoja de la prenda",
  /<BotonExistencias\s+sku=\{prenda\.sku\}/.test(paso2),
);
comprobar(
  "la consulta sale al abrir y salta la caché",
  /bridge\.articulo\(sku, true\)/.test(hoja) && /abierta && \(\s*<HojaDeExistencias/.test(hoja),
);
comprobar(
  "columnas: Talla · En tienda (sucursal) · En almacén · Llega a tienda",
  /En tienda \(\{estado\.tabla\.sucursal\}\)/.test(hoja) &&
    hoja.includes("En almacén") &&
    hoja.includes("Llega a tienda"),
);
comprobar("sin ERP ofrece reintentar", /existencias-sin-erp[\s\S]{0,400}Reintentar/.test(hoja));
comprobar("el «+» despliega con aria-expanded", hoja.includes("aria-expanded={abierta}"));
comprobar(
  "la hoja no trae colores propios: sólo tokens",
  !/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(css) && !/#[0-9a-fA-F]{6}\b/.test(hoja),
);

console.log(fallas === 0 ? "\nExistencias de la prenda: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
