/* TEXTOS BORDADOS · LAS REGLAS DEL ERP Y SU VIAJE AL PV Y AL NT (paquete C2,
 * orden de Diego 2026-11-14: «YA implementes todo lo de textos»).
 *   npx tsx evals/datos/reglas-textos-erp.ts
 * Fuente de cada regla: conocimiento/negocio/textos-bordados.md (archivo:línea
 * del NT y SP vivos). Datos SINTÉTICOS: ningún cliente real. */
import { HILOS_DISPONIBLES, cveColorDelErp } from "@/lib/catalogo-hilos";
import {
  ALTURAS_DE_LETRA_MM,
  ANCHO_POR_OMISION_CM,
  ARTICULOS_DE_TEXTO_MUERTOS,
  LOGOS_DE_NOMBRE,
  altoDeLetraMm,
  articuloDeRuta,
  caracteresDeLetra,
  convertirTexto,
  copiarLetraYColorATodos,
  initCapRechaza,
  letrasQueAdmiten,
  mensajeSobrepasaDelSp,
  minMayDe,
  nombresDeLista,
  opcionesDeTexto,
  renglonesSinCobro,
  rutaDeRenglones,
  textosDeLaPosicion,
  validarTexto,
  xmlDeValidacionDeTextos,
} from "@/lib/erp/textos-bordados";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { JsonPedidoPvZ } from "@/lib/erp/pedido-pv/tipos";
import { armarPedidoNT, llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { registroDe } from "./fixture-pedido-pv";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const hilo = HILOS_DISPONIBLES.find((h) => cveColorDelErp(h.clave) != null)!;
const cveColor = cveColorDelErp(hilo.clave)!;

console.log("— M3 · herramientas de captura (UscNombresDeptos.cs:165-190) —");
comprobar("MAYÚSCULAS con acento", convertirTexto("juan pérez", "mayusculas") === "JUAN PÉREZ");
comprobar("minúsculas", convertirTexto("JUAN PÉREZ", "minusculas") === "juan pérez");
comprobar(
  "Capitalizar",
  convertirTexto("jUAN pérez-lópez", "capitalizar") === "Juan Pérez-López",
  convertirTexto("jUAN pérez-lópez", "capitalizar"),
);
comprobar("Oración", convertirTexto("DEPTO DE VENTAS", "oracion") === "Depto de ventas");
comprobar("Ñ se respeta", convertirTexto("ñandú", "mayusculas") === "ÑANDÚ");
comprobar(
  "M1 · Capitalizar pasa InitCap de la cursiva",
  !initCapRechaza(convertirTexto("MARÍA DEL CARMEN", "capitalizar")),
);

console.log("— M2 · minMay (UscGridPedidosAdv.cs:851-858) —");
comprobar("todo mayúscula → 0", minMayDe("JUAN PÉREZ") === 0);
comprobar("con minúscula → 1", minMayDe("Juan") === 1);

console.log("— L2 · la letra es el tamaño —");
comprobar("letra 14 = 7 mm", altoDeLetraMm("14") === 7);
comprobar("letra 26 = 22 mm", altoDeLetraMm("26") === 22);
comprobar("letra vieja 01 sin mm → null (no se inventa)", altoDeLetraMm("01") === null);
comprobar(
  "alturas = 7, 8.5, 10, 10.5, 13, 15, 22",
  ALTURAS_DE_LETRA_MM.join(",") === "7,8.5,10,10.5,13,15,22",
  ALTURAS_DE_LETRA_MM.join(","),
);

console.log("— C2 · caracteres por letra —");
comprobar("letra 14 trae «É»", caracteresDeLetra("14").includes("É"));
comprobar("letra PIN 20 no trae nada", caracteresDeLetra("20").length === 0);
const conE = letrasQueAdmiten("JUAN PÉREZ");
comprobar(
  "«JUAN PÉREZ» se escribe en alguna letra bordable",
  conE.length > 0,
  conE.map((l) => l.cve).join(","),
);

console.log("— V1 / $3 · ruta y cobro —");
comprobar("ruta de [A,'',C] = 13", rutaDeRenglones(["A", "", "C"]) === "13");
comprobar("ruta de [A,B] = 12", rutaDeRenglones(["A", "B"]) === "12");
comprobar(
  "texto 2 sin cobro de 2 → bloquea el 2",
  renglonesSinCobro("1", ["A", "B"]).join() === "2",
);
comprobar("ruta 1 → LG006A", articuloDeRuta("1").articulo === "LG006A");
comprobar("ruta 12 → LG007A", articuloDeRuta("12").articulo === "LG007A");
comprobar("posición TEXTO 1 Y TEXTO 2 → LG007A", articuloDeRuta("1", true).articulo === "LG007A");
comprobar(
  "ruta con 3 → sin artículo + hueco (no se inventa)",
  articuloDeRuta("123").articulo === null && !!articuloDeRuta("123").hueco,
);
comprobar("$4 · LG008B muerto", ARTICULOS_DE_TEXTO_MUERTOS.includes("LG008B"));
comprobar("$5 · pvLogosNombre con 14 claves", LOGOS_DE_NOMBRE.length === 14);

console.log("— P1 / P2 · posiciones —");
comprobar("logo → 0", textosDeLaPosicion("ARRIBA DE LA BOLSA IZQUIERDA") === 0);
comprobar("BORDAR TEXTO → 1", textosDeLaPosicion("BORDAR TEXTO LADO IZQUIERDO") === 1);
comprobar(
  "TEXTO 1 Y TEXTO 2 → 2",
  textosDeLaPosicion(" BORDAR TEXTO 1 Y TEXTO 2 LADO DERECHO") === 2,
);
const op = opcionesDeTexto("BORDAR TEXTO LADO IZQUIERDO");
comprobar(
  "opciones: 3 renglones, 50 letras, 13 cm por omisión",
  op.renglonesMax === 3 && op.largoMax === 50 && op.anchoDisponibleCm === ANCHO_POR_OMISION_CM,
);
comprobar("opciones: 16 letras bordables", op.letras.length === 16, String(op.letras.length));
comprobar(
  "opciones en posición de logo: no permitido",
  !opcionesDeTexto("ARRIBA DE LA BOLSA").permitido,
);

console.log("— validarTexto (API de la pantalla) —");
const ok = validarTexto({
  renglones: [{ texto: "JUAN PÉREZ", cveLetra: "14", hiloIris: hilo.clave }],
  descripcionPosicion: "BORDAR TEXTO LADO IZQUIERDO",
  anchoCm: 10,
});
comprobar(
  "«JUAN PÉREZ» en letra 14 pasa",
  ok.ok && ok.articulo === "LG006A",
  ok.bloqueos.join(" | "),
);
const cursiva = validarTexto({
  renglones: [{ texto: "JUAN", cveLetra: "15", hiloIris: hilo.clave }],
  descripcionPosicion: "BORDAR TEXTO LADO IZQUIERDO",
});
comprobar("M1 · MAYÚSCULAS en cursiva bloquea", !cursiva.ok);
const enLogo = validarTexto({
  renglones: [{ texto: "JUAN", cveLetra: "14", hiloIris: hilo.clave }],
  descripcionPosicion: "ARRIBA DE LA BOLSA IZQUIERDA",
});
comprobar("P1 · en posición de logo bloquea", !enLogo.ok);
const largo = validarTexto({
  renglones: [{ texto: "A".repeat(51), cveLetra: "14", hiloIris: hilo.clave }],
  descripcionPosicion: "BORDAR TEXTO",
});
comprobar("50 caracteres · 51 bloquea", !largo.ok);
const ancho = validarTexto({
  renglones: [{ texto: "JUAN PEREZ GONZALEZ", cveLetra: "14", hiloIris: hilo.clave }],
  descripcionPosicion: "BORDAR TEXTO",
  anchoCm: 3,
});
comprobar("W3 · no cabe en 3 cm bloquea", !ancho.ok);
const sinLetra = validarTexto({
  renglones: [{ texto: "JUAN", cveLetra: null, hiloIris: hilo.clave }],
  descripcionPosicion: "BORDAR TEXTO",
});
comprobar("G2 · sin letra bloquea", !sinLetra.ok);
const cobro = validarTexto({
  renglones: [
    { texto: "JUAN", cveLetra: "14", hiloIris: hilo.clave },
    { texto: "VENTAS", cveLetra: "14", hiloIris: hilo.clave },
  ],
  descripcionPosicion: "BORDAR TEXTO",
  rutaCobrada: "1",
});
comprobar(
  "V1 · texto 2 sin su cobro bloquea con el mensaje del NT",
  cobro.bloqueos.includes("Primero debes hacer el cobro para el texto 2"),
);

console.log("— W4 · mensaje literal del SP —");
comprobar(
  "W4",
  mensajeSobrepasaDelSp({
    numTexto: 1,
    texto: "JUAN ",
    sku10: "CACSML0A24",
    talla: "46",
    posicion: "0803O6",
    descPosicion: "BOLSA ",
  }) ===
    "El texto 1(JUAN) del articulo CACSML0A2446 en la posición (0803O6) BOLSA sobrepasan el número de caracteres permitidos, cualquier aclaración favor de comunicarse con el Dpto de Bordados.",
);

console.log("— N4 / N5 · lista de nombres —");
const lista = nombresDeLista("Juan\r\n\r\n  Ana  \nLuis", { cveLetra: "14", hiloIris: hilo.clave });
comprobar(
  "pegar lista: 3 nombres recortados, heredan letra",
  lista.length === 3 && lista[1]!.texto === "Ana" && lista.every((n) => n.cveLetra === "14"),
);
const copiados = copiarLetraYColorATodos(
  [
    {
      consecutivo: 1,
      renglones: [
        { texto: "A", cveLetra: "14", hiloIris: null },
        { texto: "", cveLetra: null, hiloIris: null },
        { texto: "", cveLetra: null, hiloIris: null },
      ],
    },
  ],
  1,
  { cveLetra: "17", hiloIris: hilo.clave },
);
comprobar(
  "copiar letra/color: sólo renglones con texto",
  copiados[0]!.renglones[0].cveLetra === "17" && copiados[0]!.renglones[1].cveLetra === null,
);

console.log("— XML de Usp_ObtieneCaracteresTextosPrendas —");
const xml = xmlDeValidacionDeTextos([
  {
    numTexto: 1,
    texto: "Juan",
    cveLetra: "14",
    posicion: "0803O6",
    descPosicion: "X",
    clase: "PT_CAMISA",
    sku15: "CACSML0A2414C46",
  },
]);
comprobar(
  "nodo con talla, sku10, minMay y espacios imaginarios",
  !!xml &&
    /talla="46"/.test(xml) &&
    /sku10="CACSML0A24"/.test(xml) &&
    /minMay="1"/.test(xml) &&
    /espaciosImaginario="3"/.test(xml),
  xml ?? "",
);

console.log("— ENVÍO · un texto viaja al PV y al NT —");
const TEXTO = { pos: "0801PZ", texto: "JUAN PÉREZ", hiloClave: hilo.clave, tipoLetra: "14" };
const reg = await registroDe(false, false, TEXTO);
const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
const pv = armarPedidoPv({ registro: reg, claves: { [llave]: "LN0042" } });
comprobar("PV · JSON válido", JsonPedidoPvZ.safeParse(pv.json).success);
const nom = pv.json.PedidoNombres;
comprobar(
  "PV · PedidoNombres: un nombre «JUAN PÉREZ» con su color y letra",
  nom.length === 1 &&
    nom[0]!.nombre === "JUAN PÉREZ" &&
    nom[0]!.cve_letran === "14" &&
    nom[0]!.cve_colorn === cveColor,
  JSON.stringify(nom),
);
comprobar(
  "PV · PedidoNombresPartidas liga el nombre a los 3 renglones",
  pv.json.PedidoNombresPartidas.length === 3,
  JSON.stringify(pv.json.PedidoNombresPartidas),
);
const kitTexto = pv.json.Pedlogos.filter((k) => k.logo === "LG006A");
comprobar(
  "PV · Pedlogos: el cobro LG006A, ruta «1», posición 0801PZ, 29 piezas, precio del servidor",
  kitTexto.length > 0 &&
    kitTexto.every(
      (k) =>
        k.cve_logotipo === "LG006A" &&
        k.ruta === "1" &&
        k.cve_posic === "PZ" &&
        k.cve_linea === "08" &&
        k.cve_sublinea === "01" &&
        k.preciou != null,
    ) &&
    kitTexto.reduce((a, k) => a + k.cantidad, 0) === 29,
  JSON.stringify(kitTexto),
);
const sinTexto = pv.pendientes.filter((p) => /texto|nombre/i.test(p.campo + p.motivo));
comprobar("PV · sin pendientes de texto", sinTexto.length === 0, JSON.stringify(sinTexto));

const nt = armarPedidoNT(reg, { [llave]: "LN0042" });
const valor = (k: string) => {
  const c = (nt.parametros as Record<string, unknown>)[k] as { valor?: unknown } | undefined;
  return String(c && typeof c === "object" && "valor" in c ? c.valor : c);
};
comprobar(
  "NT · pNombres con JUAN PÉREZ, letra 14 y su color",
  valor("pNombres").includes('Nombre="JUAN PÉREZ"') &&
    valor("pNombres").includes('LetraN="14"') &&
    valor("pNombres").includes(`ColorN="${cveColor}"`),
  valor("pNombres"),
);
comprobar(
  "NT · pNombresPartidas: una fila por pieza (29)",
  (valor("pNombresPartidas").match(/<Item /g) ?? []).length === 29,
);
const logos = valor("pLogotipos");
const itemsTexto = logos.match(/<Item [^>]*Clave="LG006A"[^>]*\/>/g) ?? [];
comprobar(
  "NT · pLogotipos lleva el cobro del texto (Clave=Tamanio=LG006A, Texto=1, Posicion PZ)",
  itemsTexto.length === 3 &&
    itemsTexto.every(
      (i) =>
        /Tamanio="LG006A"/.test(i) &&
        /Texto="1"/.test(i) &&
        /Posicion="PZ"/.test(i) &&
        /Linea="08"/.test(i) &&
        /Sublinea="01"/.test(i),
    ),
  itemsTexto.join("\n"),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTextos del ERP: todas las reglas pasan.");
process.exit(fallas ? 1 : 0);
