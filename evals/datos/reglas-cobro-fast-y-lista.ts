import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  cargoFastDelPedido,
  ELECCION_INICIAL,
  RECARGO_FAST_DIGITALIZACION,
  RECARGO_FAST_LOGOTIPO,
  serviciosDe,
  type Eleccion,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { conLista, precioOficialDe } from "@/lib/precio-de-partida";

/* COBRO DEL PEDIDO FAST Y LISTA PARA TODO (Diego, 2026-11-24).
 *
 * «PEDIDO FAST: +$40 por cada logotipo y +$50 por cada digitalización de logo.
 * Textos, cintas y corte de mangas NO tienen fast. Las recodificaciones no se
 * cobran.» Los $40/$50 son `pvPrecioSF` con IVA (34.48 IdTamano 2/3/4 y 43.10
 * IdTamano 9, SELECT 2026-11-23). Y «LISTAS DE PRECIOS: aplica la lista a TODO
 * y luego se edita lo puntual». */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const MODELO = "BAISTCBA6830U";
const OPC: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const existente = (logo: string): Eleccion => ({
  ...ELECCION_INICIAL,
  logo,
  logoNombre: logo,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: { ...TEXTO_INICIAL },
  generado: true,
});
const nuevo: Eleccion = {
  ...existente("ARTE-CLIENTE"),
  logoNombre: "data:image/png;base64,iVBORw0KGgo=",
  arteDelCliente: true,
};
const texto: Eleccion = {
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...TEXTO_INICIAL, texto: "JUAN" },
  generado: true,
};
function partida(
  id: string,
  express: boolean,
  elecciones: Record<string, Eleccion>,
  lista = "MENUDEO",
  cantidad = 1,
): Partida {
  return {
    id,
    grupo: id,
    modelo: MODELO,
    descripcion: "PRENDA REAL",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista,
    mc: false,
    express,
    costoCintas: 0,
    renglones: [
      {
        sku: `${MODELO}-40`,
        talla: "40",
        cantidad,
        precio: precioOficialDe(MODELO, "40", lista),
        manga: "Original",
        recorte: false,
        elecciones,
      },
    ],
  };
}
const iva = (x: number) => Math.round(x * 1.16 * 100) / 100;

comprobar(
  "los recargos son pvPrecioSF sin IVA: $40 y $50 con IVA",
  iva(RECARGO_FAST_LOGOTIPO) === 40 && iva(RECARGO_FAST_DIGITALIZACION) === 50,
  `${iva(RECARGO_FAST_LOGOTIPO)} / ${iva(RECARGO_FAST_DIGITALIZACION)}`,
);

/* 1 · 2 logotipos (uno nuevo con su digitalización) + Fast = +$130 con IVA. */
const dosLogos = [partida("a", true, { "0803Y1": existente("LG-PRUEBA"), "0803Y2": nuevo })];
const digits = serviciosDe(dosLogos).length;
const f1 = cargoFastDelPedido(dosLogos, true);
comprobar(
  "2 logos + 1 digitalización: cuenta 2 y 1",
  f1.logotipos === 2 && f1.digitalizaciones === digits && digits === 1,
  JSON.stringify(f1),
);
comprobar(
  "2 logos + 1 digitalización Fast = +$130 con IVA",
  Math.abs(iva(f1.monto) - 130) <= 0.01,
  `${f1.monto} + IVA = ${iva(f1.monto)}`,
);
const sinFast = calcularTotales([{ ...dosLogos[0]!, express: false }], OPC, "PRUEBAS");
const conFast = calcularTotales(dosLogos, OPC, "PRUEBAS");
comprobar(
  "el motor (el mismo del servidor) suma el Fast al subtotal",
  Math.abs(conFast.subtotal - sinFast.subtotal - f1.monto) < 0.005,
  `${sinFast.subtotal} → ${conFast.subtotal}`,
);

/* 2 · Texto con Fast = +$0. */
const f2 = cargoFastDelPedido([partida("t", true, { "0803Y1": texto })], true);
comprobar("texto con Fast = +$0", f2.monto === 0 && f2.logotipos === 0, JSON.stringify(f2));

/* 3 · Recodificación: no lleva Fast (ni cuenta como digitalización). */
const recod: Eleccion = {
  ...existente("LG-OTRA"),
  recodificar: { deSucursal: "CENTRO", cveLogo: "LG-OTRA" },
};
const f3 = cargoFastDelPedido([partida("r", true, { "0803Y1": recod })], true);
comprobar(
  "recodificación con Fast: $0 de digitalización Fast",
  f3.digitalizaciones === 0,
  JSON.stringify(f3),
);

/* 4 · Sin Fast marcado no hay recargo; Fast por pieza bordada (como el NT). */
comprobar(
  "sin Fast = +$0",
  cargoFastDelPedido([{ ...dosLogos[0]!, express: false }], true).monto === 0,
);
const f4 = cargoFastDelPedido(
  [partida("p", true, { "0803Y1": existente("LG-PRUEBA") }, "MENUDEO", 3)],
  true,
);
comprobar("1 logotipo × 3 piezas = 3 recargos", f4.logotipos === 3, JSON.stringify(f4));
comprobar(
  "con el bordado apagado no hay Fast de logotipos",
  cargoFastDelPedido(dosLogos, false).monto === 0,
);

/* 5 · Lista para todo: todas las prendas toman la lista y su precio. */
const mezcladas = [partida("x", false, {}, "MENUDEO"), partida("y", false, {}, "MAYOREO")];
const todas = conLista(mezcladas, "MAYOREO");
comprobar(
  "la lista se aplica a TODAS las partidas",
  todas.every((p) => p.lista === "MAYOREO"),
);
comprobar(
  "y cada renglón se recotiza con la lista nueva",
  todas.every((p) =>
    p.renglones.every((r) => r.precio === precioOficialDe(MODELO, r.talla, "MAYOREO")),
  ),
);
const puntual = [...todas.slice(0, 1), ...conLista(todas.slice(1), "MENUDEO")];
comprobar(
  "después se edita una partida puntual sin tocar las demás",
  puntual[0]!.lista === "MAYOREO" && puntual[1]!.lista === "MENUDEO",
);

if (fallas) {
  console.log(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nreglas-cobro-fast-y-lista: todo ok");
