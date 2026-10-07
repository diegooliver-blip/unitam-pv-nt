import { precioOficialDe } from "@/lib/precio-de-partida";
import type { PartidaSolicitada } from "@/server/pedidos/contrato";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import {
  AVISO_PRECIO_DE_COPIA,
  cargarPreciosVivos,
  llaveDePrecio,
  listaErp,
  ORIGEN_COPIA,
  precioDelRenglon,
  preciosDeFilas,
  TTL_PRECIOS_VIVOS_MS,
  vaciarCacheDePrecios,
  type ConsultaDePrecios,
  type FilaDePrecioVivo,
} from "@/server/pedidos/precio-vivo";

/* EL PRECIO VIVO DEL ERP GANA · la copia del 2026-09-10 sólo entra declarada.
 * Correr: npx tsx evals/datos/reglas-precio-vivo.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Fixture del ERP, IV00108 real al 2026-10-07: JQCSDCPB55 en APROMOCION vale
 * 369.83 desde el 2026-09-17. La copia del 10-sep no lo trae en esa lista. */
const MODELO = "JQCSDCPB55";
const FILAS_APROMOCION: FilaDePrecioVivo[] = [
  { sku: "JQCSDCPB55AZM-M", talla: "M", color: "AZM", precio: 369.83 },
  { sku: "JQCSDCPB55VIN-M", talla: "M", color: "VIN", precio: 369.83 },
  { sku: "JQCSDCPB55AZM-2L", talla: "2L", color: "AZM", precio: 386.21 },
];

console.log("\nLa copia, tal como está");
comprobar(
  "la copia del 10-sep NO vende JQCSDCPB55 en APROMOCION (el caso que motivó esto)",
  precioOficialDe(MODELO, "M", "APROMOCION") === 0,
);

console.log("\nVivo gana");
const vivo = new Map([
  [llaveDePrecio(MODELO, "APROMOCION"), preciosDeFilas(FILAS_APROMOCION, "2026-10-07T12:00:00Z")],
]);
const p = precioDelRenglon(vivo, MODELO, "M", "APROMOCION");
comprobar(
  "APROMOCION M sale del ERP: 369.83",
  p.precio === 369.83 && p.origenDelPrecio === "erp",
  JSON.stringify(p),
);
comprobar(
  "2L con su propio precio del ERP",
  precioDelRenglon(vivo, MODELO, "2L", "APROMOCION").precio === 386.21,
);
comprobar("la llave usa el ID del ERP de la lista", listaErp("MEDIO MAYOREO") === "MED MAYORE");

console.log("\nLista sin precio → «no se vende en esa lista» sólo si el ERP lo dice");
const vacia = new Map([
  [llaveDePrecio(MODELO, "MAYOREO"), preciosDeFilas([], "2026-10-07T12:00:00Z")],
]);
const nv = precioDelRenglon(vacia, MODELO, "M", "MAYOREO");
comprobar(
  "el ERP contestó sin renglones → 0 con origen ERP (aunque la copia sí tenga precio)",
  nv.precio === 0 && nv.origenDelPrecio === "erp" && precioOficialDe(MODELO, "M", "MAYOREO") > 0,
);
const talla = precioDelRenglon(vivo, MODELO, "XS", "APROMOCION");
comprobar(
  "talla sin precio en el ERP → 0 (el cierre la frena), no la copia",
  talla.precio === 0 && talla.origenDelPrecio === "erp",
);

console.log("\nSin ERP cae a la copia, MARCADA");
const caido = new Map([[llaveDePrecio(MODELO, "MENUDEO"), null]]);
const c = precioDelRenglon(caido, MODELO, "M", "MENUDEO");
comprobar(
  "ERP caído → precio de la copia con origen «copia 2026-09-10»",
  c.precio === precioOficialDe(MODELO, "M", "MENUDEO") && c.origenDelPrecio === ORIGEN_COPIA,
);
comprobar(
  "sin tabla → copia marcada",
  precioDelRenglon(null, MODELO, "M", "MENUDEO").origenDelPrecio === ORIGEN_COPIA,
);
comprobar(
  "el aviso del cierre lo dice",
  /copia/.test(AVISO_PRECIO_DE_COPIA) && /10-sep/.test(AVISO_PRECIO_DE_COPIA),
);

console.log("\nCarga con caché de 60 s; nunca lanza");
vaciarCacheDePrecios();
let llamadas = 0;
const t = 1_000_000;
const consultar: ConsultaDePrecios = async (modelo, lista) => {
  llamadas += 1;
  if (lista === "MAYOREO") throw new Error("túnel caído");
  if (lista === "MENUDEO") return null;
  return modelo === MODELO && lista === "APROMOCION" ? FILAS_APROMOCION : [];
};
const pares = [
  { modelo: MODELO, lista: "APROMOCION" },
  { modelo: MODELO, lista: "APROMOCION" },
  { modelo: MODELO, lista: "MAYOREO" },
  { modelo: MODELO, lista: "MENUDEO" },
];
const tabla = await cargarPreciosVivos(pares, consultar, () => t);
comprobar("una consulta por modelo × lista", llamadas === 3, `llamadas=${llamadas}`);
comprobar("excepción → null (copia)", tabla.get(llaveDePrecio(MODELO, "MAYOREO")) === null);
comprobar("null → null (copia)", tabla.get(llaveDePrecio(MODELO, "MENUDEO")) === null);
await cargarPreciosVivos([pares[0]!], consultar, () => t + TTL_PRECIOS_VIVOS_MS - 1);
comprobar("dentro de 60 s no vuelve al ERP", llamadas === 3);
await cargarPreciosVivos([pares[0]!], consultar, () => t + TTL_PRECIOS_VIVOS_MS + 1);
comprobar("pasados 60 s vuelve al ERP", llamadas === 4);
await cargarPreciosVivos([pares[0]!], consultar, () => t, true);
comprobar("«Actualizar precios» (fresco) salta la caché", llamadas === 5);

console.log("\nEl servidor cobra con el ERP, no con el navegador");
const partidas = [
  {
    id: "par1",
    modelo: MODELO,
    descripcion: "JUEGO QUIRURGICO VENUS DAMA",
    color: "AZM",
    lista: "APROMOCION",
    mc: false,
    express: false,
    renglones: [
      { sku: "JQCSDCPB55AZM-M", talla: "M", cantidad: 2, manga: "Original", bordados: [] },
    ],
  },
] as unknown as PartidaSolicitada[];
const srv = partidasDelServidor(partidas, tabla);
comprobar("el renglón lleva 369.83 del ERP", srv[0]!.renglones[0]!.precio === 369.83);
comprobar(
  "sin ERP, el mismo renglón quedaría en 0 (copia: no se vende)",
  partidasDelServidor(partidas, null)[0]!.renglones[0]!.precio === 0,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
