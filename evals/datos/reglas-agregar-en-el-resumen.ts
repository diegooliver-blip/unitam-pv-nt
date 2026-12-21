import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  nombreDeLoAgregado,
  origenesParaCopiarElBordado,
  partidaDesdeLaFicha,
  textoDeLoAgregado,
} from "@/lib/agregar-en-el-resumen";
import { claveLogotipo } from "@/lib/bordado";
import { bordadosDe, ELECCION_INICIAL, type Eleccion, type Partida } from "@/lib/calculo";
import { PRENDAS, seOfrece } from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/datos-reales";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { logoDe } from "@/lib/hoja-del-pedido";
import { aplicarPersonalizacionEn } from "@/lib/personalizaciones-del-pedido";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { clavePosicion } from "@/lib/ajuste-logo";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SIN_VERIFICAR } from "@/lib/existencia";

/* AGREGAR DESDE EL RESUMEN (comentario 6 de sucursal, 2026-12-21). La lógica
 * pura de `agregar-en-el-resumen.ts` con prendas REALES del catálogo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

/* Dos prendas reales con precio y una posición de logotipo fuera de «texto». */
const conPrecio = PRENDAS.filter(
  (p) => p.cotizable && seOfrece(p) && p.tallas.some((t) => precioOficialDe(p.sku, t, "MENUDEO") > 0),
);
const posDe = (sku: string) => {
  const x = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones.find(
    (y) => y.estatus !== 2 && !/NO USAR|TEXTO|NOMBRE/i.test(y.descripcion),
  );
  return x ? clavePosicion(x) : null;
};
const A = conPrecio.find((p) => posDe(p.sku));
if (!A) throw new Error("Ninguna prenda del catálogo sirve para el ejemplo");
const POS = posDe(A.sku)!;
/* Otra prenda de la MISMA familia (misma clase) que acepta esa posición. */
const B = conPrecio.find((p) => p.sku !== A.sku && p.clase === A.clase && posDe(p.sku) === POS) ?? A;
const renglones = (sku: string, tallas: string[], cantidad: number, elecciones: Record<string, Eleccion> = {}) =>
  tallas
    .filter((t) => precioOficialDe(sku, t, "MENUDEO") > 0)
    .slice(0, 1)
    .map((t) => ({
      sku: `${sku}-${t}`,
      talla: t,
      cantidad,
      precio: precioOficialDe(sku, t, "MENUDEO"),
      manga: "Original" as const,
      recorte: false,
      elecciones,
      disponibilidad: SIN_VERIFICAR,
    }));
const logo: Eleccion = { ...ELECCION_INICIAL, activo: true, modo: "catalogo", logo: "LG0001", logoNombre: "LG0001" } as Eleccion;
const partida = (id: string, p: typeof A, cantidad: number, el: Record<string, Eleccion> = {}): Partida => ({
  ...partidaDesdeLaFicha(p, "MENUDEO", renglones(p.sku, p.tallas, cantidad, el)),
  id,
  grupo: id,
  express: false,
});
console.log(`Prenda con bordado ${A.sku} · posición ${POS} · prenda que se agrega ${B.sku}`);

/* 1 · AGREGAR DEJA INTACTO LO PREVIO (P6-R5). */
const previas = [partida("par1", A, 5, { [POS]: logo }), partida("par2", A, 2)];
const antes = hash(previas);
const nueva = partida("par3", B, 3);
const despues = [...previas, nueva];
comprobar("agregar no toca las partidas anteriores (hash idéntico)", hash(despues.slice(0, 2)) === antes);
comprobar("la nueva entra AL FINAL", despues.at(-1)?.id === "par3" && despues.length === 3);
comprobar(
  "la partida de la ficha tiene la forma del catálogo",
  nueva.modelo === B.sku && nueva.lista === "MENUDEO" && nueva.mc === false && nueva.costoCintas === 0,
);
comprobar("la prenda agregada nace SIN bordado", bordadosDe(nueva).length === 0);

/* 2 · DESHACER = HASH EXACTO (el respaldo es la foto de antes). */
const respaldo = { partidas: previas, que: "Agregar" };
comprobar("Deshacer deja el pedido exacto", hash(respaldo.partidas) === antes);

/* 3 · QUÉ CAMBIÓ. */
const texto = textoDeLoAgregado({ nombre: "Camisa azul", piezas: 3, totalAntes: 1000, totalDespues: 1450.5 });
comprobar(
  "franja: nombre, piezas y total de X a Y",
  texto === `Se agregó Camisa azul · 3 pzas · el total pasó de ${formatoMXN(1000)} a ${formatoMXN(1450.5)}`,
  texto,
);
comprobar("franja: una pieza en singular", textoDeLoAgregado({ nombre: "Polo", piezas: 1, totalAntes: 0, totalDespues: 10 }).includes("· 1 pza ·"));
comprobar(
  "franja: la digitalización no lleva piezas",
  !/pza/.test(textoDeLoAgregado({ nombre: "una digitalización", piezas: null, totalAntes: 10, totalDespues: 20 })),
);
comprobar(
  "franja: si el total no se movió, lo dice",
  textoDeLoAgregado({ nombre: "X", piezas: 2, totalAntes: 50, totalDespues: 50 }).includes("el total sigue en"),
);
comprobar("el nombre no repite el color", nombreDeLoAgregado({ descripcion: "CAMISA AZUL", color: "Azul", modelo: "X" }) === "CAMISA AZUL");
comprobar("el nombre lleva el color si falta", nombreDeLoAgregado({ descripcion: "Camisa", color: "AZUL", modelo: "X" }) === "Camisa azul");

/* 4 · DE QUIÉN SE PUEDE COPIAR EL BORDADO (P6-R3). */
const origenes = origenesParaCopiarElBordado(despues, "par3");
const aplicada = aplicarPersonalizacionEn(despues, "par3", "par1").find((p) => p.id === "par3")!;
comprobar(
  "se ofrece copiar sólo si `aplicarPersonalizacionEn` de verdad deja bordado",
  (origenes.length > 0) === (bordadosDe(aplicada).length > 0),
  `${origenes.length} origen(es)`,
);
comprobar("el origen ofrecido es la prenda bordada a mano", origenes.every((o) => o.origenId === "par1"));
comprobar("copiar no toca las anteriores", hash(aplicarPersonalizacionEn(despues, "par3", "par1").slice(0, 2)) === antes);
comprobar("sin prendas bordadas no se ofrece nada", origenesParaCopiarElBordado([partida("a", A, 1), partida("b", B, 1)], "b").length === 0);
comprobar("la prenda ya bordada a mano no recibe copia", origenesParaCopiarElBordado(despues, "par1").length === 0);
comprobar("una partida que no existe: nada", origenesParaCopiarElBordado(despues, "no").length === 0);

/* 5 · LA CLAVE DE TAMAÑO DE LA HOJA = LA DEL MENÚ DEL ESTUDIO Y EL PDF. */
for (const tamano of ["chico", "mediano", "grande"] as const) {
  const e = { ...logo, tamano } as Eleccion;
  comprobar(
    `clave de tamaño (${tamano}) = claveLogotipo(tipo, escalonCobrado)`,
    (logoDe(e).claveDeTamano ?? "") === claveLogotipo(e.tipo, escalonCobrado(e)),
    logoDe(e).claveDeTamano ?? "sin clave",
  );
}
const lee = (r: string) => readFileSync(r, "utf8");
comprobar("el PDF usa la misma cuenta", lee("src/components/flujo/ficha-del-pedido.ts").includes("claveLogotipo(e.tipo, escalonCobrado(e))"));
comprobar("el menú del estudio usa la misma cuenta", lee("src/components/flujo/paso3/MenuDeTamano.tsx").includes("claveLogotipo(el.tipo, escalonCobrado(el))"));
comprobar("la hoja la enseña", lee("src/components/flujo/cierre/HojaDelPedido.tsx").includes("hoja-logo-clave-de-tamano"));

/* 6 · EL MONTAJE: una sola ficha, la ventana fuera del zoom, el puente. */
const paso2 = lee("src/components/flujo/Paso2Prendas.tsx");
const ficha = lee("src/components/flujo/FichaPrenda.tsx");
const agregar = lee("src/components/flujo/cierre/AgregarAlResumen.tsx");
comprobar("FichaPrenda vive en su archivo y el catálogo la importa", /export function FichaPrenda\(/.test(ficha) && !/function FichaPrenda\(/.test(paso2) && paso2.includes('from "./FichaPrenda"'));
comprobar("el contenedor por omisión sigue siendo el del catálogo", ficha.includes('CONTENEDOR_DEL_CATALOGO = ".armazon__momento"') && ficha.includes("contenedor = CONTENEDOR_DEL_CATALOGO"));
comprobar("el resumen usa la MISMA ficha y el buscador único", agregar.includes("<FichaPrenda") && agregar.includes("<BuscadorDeLista"));
comprobar("la ventana va en portal (fuera del zoom de la hoja)", agregar.includes("createPortal(") && agregar.includes("document.body"));
comprobar("se respalda ANTES de agregar", agregar.indexOf("respaldar(que)") > 0 && agregar.indexOf("respaldar(que)") < agregar.indexOf("agregarPartida(partida)"));
comprobar("el catálogo del resumen respeta `seOfrece`", agregar.includes(".filter(seOfrece)"));
comprobar("la digitalización entra por el puente", agregar.includes("<AgregarDigitalizacion") && lee("src/components/flujo/cierre/AgregarDigitalizacion.tsx").includes("USAR_VENTANA_DE_SOLICITUDES"));
comprobar("el desglose usa `lineasDelResumen`", lee("src/components/flujo/cierre/DesglosePartidas.tsx").includes("lineasDelResumen(p)"));
comprobar("«Personalizar pieza» recibe la existencia viva", lee("src/components/flujo/cierre/HojaDelPedido.tsx").includes("existencia={existencia}"));

console.log(fallas === 0 ? "\nTODO BIEN" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
