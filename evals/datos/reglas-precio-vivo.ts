import { readFileSync } from "node:fs";

import { precioOficialDe } from "@/lib/precio-de-partida";
import type { PartidaSolicitada } from "@/server/pedidos/contrato";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import {
  AVISO_PRECIO_DE_COPIA,
  cargarPreciosVivos,
  conPreciosVivos,
  paresDePrecio,
  tablaDeLasPartidas,
  tablaDeLasRespuestas,
  llaveDePrecio,
  listaErp,
  ORIGEN_COPIA,
  precioDelRenglon,
  preciosDeFilas,
  tablaDeLaRespuesta,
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

console.log("\nMismo precio en pantalla (Paso 2) y en cobro (servidor)");
{
  /* La respuesta de `/api/v1/precios` tal como la entrega la server fn. */
  const respuesta = {
    datos: {
      modelo: MODELO,
      lista: listaErp("APROMOCION"),
      moneda: "MXP",
      precios: FILAS_APROMOCION.map((f) => ({ ...f, colorNombre: null, vigente: true })),
      descontinuadas: [],
    },
    origen: "vivo",
    al: "2026-10-07T12:00:00Z",
    copiaLocal: false,
  };
  const pantalla = tablaDeLaRespuesta(MODELO, "APROMOCION", respuesta);
  const servidor = await cargarPreciosVivos(
    [{ modelo: MODELO, lista: "APROMOCION" }],
    async () => respuesta.datos.precios,
    () => 9_000_000,
    true,
  );
  const iguales = ["M", "2L", "XS"].every(
    (t) =>
      precioDelRenglon(pantalla, MODELO, t, "APROMOCION").precio ===
      precioDelRenglon(servidor, MODELO, t, "APROMOCION").precio,
  );
  comprobar("pantalla y cobro dan el mismo precio por talla (M, 2L, XS)", iguales);
  comprobar(
    "pantalla: 369.83 del ERP en M",
    precioDelRenglon(pantalla, MODELO, "M", "APROMOCION").precio === 369.83,
  );
  const nulo = tablaDeLaRespuesta(MODELO, "APROMOCION", { ...respuesta, datos: null });
  comprobar(
    "404 (datos null) = el ERP contestó que no se vende: 0, igual que el servidor",
    precioDelRenglon(nulo, MODELO, "M", "APROMOCION").precio === 0,
  );
  comprobar(
    "copia local del navegador → null → copia declarada (como el servidor sin ERP)",
    tablaDeLaRespuesta(MODELO, "APROMOCION", { ...respuesta, copiaLocal: true }) === null,
  );
  /* La misma ruta: Paso 2 usa `usePreciosDelModelo` (→ `/api/v1/precios`) y el
   * servidor `precio-vivo.server.ts` (→ `/precios` de la API v1). */
  /* La ficha salió a su archivo el 2026-12-21 (comentario 6): se leen los dos. */
  const paso2 =
    readFileSync("src/components/flujo/Paso2Prendas.tsx", "utf8") +
    readFileSync("src/components/flujo/FichaPrenda.tsx", "utf8");
  const cobro = readFileSync("src/server/pedidos/precio-vivo.server.ts", "utf8");
  const cliente = readFileSync("src/lib/erp/bridge-cliente.ts", "utf8");
  comprobar(
    "Paso 2 lee el precio de usePreciosDelModelo con la lista del ERP, no del artículo",
    /usePreciosDelModelo\(prenda\.sku, listaErp\(lista\)\)/.test(paso2) &&
      /precioDelRenglon\(tablaDePrecios/.test(paso2) &&
      !/t\.precios\[lista\]/.test(paso2),
  );
  comprobar(
    "ambos leen la ruta /precios de la API v1",
    /llamarApi\("\/precios"/.test(cobro) && /\/api\/v1\/precios\?/.test(cliente),
  );
}

console.log("\nUn solo precio en la tablet (carrito, cierre y JSON al NT)");
{
  const al = "2026-11-12T12:00:00Z";
  /* Una partida editada en el carrito con la copia: M en 0 (la copia no la
   * vende en APROMOCION) y otra de MENUDEO sin respuesta del ERP. */
  const editadas = [
    {
      modelo: MODELO,
      lista: "APROMOCION",
      renglones: [
        { talla: "M", precio: 0 },
        { talla: "2L", precio: 386.21 },
      ],
    },
    { modelo: "OTROMODELO", lista: "MENUDEO", renglones: [{ talla: "M", precio: 123.45 }] },
  ];
  const tabla = tablaDeLasRespuestas([
    {
      modelo: MODELO,
      lista: "APROMOCION",
      respuesta: { datos: { precios: FILAS_APROMOCION }, al, copiaLocal: false },
    },
    { modelo: "OTROMODELO", lista: "MENUDEO", respuesta: null },
  ]);
  comprobar(
    "la tabla del pedido junta lo que contestó el ERP y deja fuera lo que no",
    tabla.size === 1 && !!tabla.get(llaveDePrecio(MODELO, "APROMOCION")),
  );
  const r = conPreciosVivos(editadas, tabla);
  comprobar(
    "re-cotizar cambia sólo el renglón que difiere del precio vivo (M → 369.83)",
    r.cambiados === 1 &&
      r.partidas[0].renglones[0].precio === 369.83 &&
      r.partidas[0].renglones[1] === editadas[0].renglones[1],
  );
  comprobar(
    "un modelo × lista sin respuesta del ERP conserva su precio (misma partida)",
    r.partidas[1] === editadas[1],
  );
  const otra = conPreciosVivos(r.partidas, tabla);
  comprobar(
    "ya cotizado: cero cambios y el MISMO arreglo (no re-render en bucle)",
    otra.cambiados === 0 && otra.partidas === r.partidas,
  );
  comprobar(
    "re-cotizado con la tabla viva = lo que cobra el servidor, renglón por renglón",
    r.partidas[0].renglones.every(
      (x) => x.precio === precioDelRenglon(tabla, MODELO, x.talla, "APROMOCION").precio,
    ),
  );
  comprobar(
    "paresDePrecio no repite modelo × lista",
    paresDePrecio([...editadas, editadas[0]]).length === 2,
  );
  const firmados = tablaDeLasPartidas(r.partidas, al);
  comprobar(
    "respaldo del JSON al NT: el precio firmado del renglón, no la copia",
    precioDelRenglon(firmados, MODELO, "M", "APROMOCION").precio === 369.83 &&
      precioDelRenglon(firmados, "OTROMODELO", "M", "MENUDEO").precio === 123.45,
  );
  const plan = readFileSync("src/lib/erp/plan-json.ts", "utf8");
  const planUi = readFileSync("src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx", "utf8");
  const pedidoUi = readFileSync("src/lib/pedido-erp.tsx", "utf8");
  comprobar(
    "el plan al NT cotiza con la tabla que recibe, no sólo con la copia",
    /calcularPedido\(sol, e\.precios/.test(plan) &&
      /precios,\n/.test(planUi) &&
      /usePreciosVivosDelPedido\(pares\)/.test(planUi),
  );
  comprobar(
    "el pedido de la tablet se re-cotiza con el precio vivo tras cada edición",
    /usePreciosVivosDelPedido\(paresDelPedido\)/.test(pedidoUi) &&
      /conPreciosVivos\(partidas, preciosVivos\)/.test(pedidoUi),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
