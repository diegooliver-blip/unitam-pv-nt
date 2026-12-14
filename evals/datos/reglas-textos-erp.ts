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
import { cobroDeTexto, precioTexto, rutaDelTexto } from "@/lib/texto-bordado";
import { irisDeCveColor } from "@/lib/catalogo-hilos";
import { textoDelPedidoDelErp } from "@/lib/comprar-otra-vez";
import { adaptarPedido } from "../../bridge/historial";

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
/* Lo que el ERP cobra de verdad (pvpedkitlog vivo, 2026-11-14): «3» LG006A
 * (1 256 filas), «13» LG007A (120), «23» LG007A (468); «123» nunca (0 filas). */
comprobar("ruta 2 → LG006A", articuloDeRuta("2").articulo === "LG006A");
comprobar(
  "ruta 3 → LG006A, sin hueco",
  articuloDeRuta("3").articulo === "LG006A" && articuloDeRuta("3").hueco === null,
);
comprobar(
  "ruta 13 → LG007A, sin hueco",
  articuloDeRuta("13").articulo === "LG007A" && articuloDeRuta("13").hueco === null,
);
comprobar(
  "ruta 23 → LG007A, sin hueco",
  articuloDeRuta("23").articulo === "LG007A" && articuloDeRuta("23").hueco === null,
);
comprobar(
  "ruta 123 → LG007A por dos + hueco declarado del tercero (el ERP nunca la cobró)",
  articuloDeRuta("123").articulo === "LG007A" && !!articuloDeRuta("123").hueco,
);
comprobar(
  "cobroDeTexto usa la MISMA regla (13 → LG007A, 3 → LG006A)",
  cobroDeTexto("13", 2, "MENUDEO").partidas[0]!.sku === "LG007A" &&
    cobroDeTexto("13", 2, "MENUDEO").huecos.length === 0 &&
    cobroDeTexto("3", 2, "MENUDEO").partidas[0]!.sku === "LG006A",
);
comprobar(
  "rutaDelTexto conserva la posición (A, vacío, C → 13; vacío, B → 2)",
  rutaDelTexto("A\n\nC") === "13" && rutaDelTexto("\nB") === "2" && rutaDelTexto("A\n") === "1",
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

console.log("— COBRO DEL TEXTO · una sola regla en servidor, PV y NT —");
const CASOS: { texto: string; ruta: string; art: string; hueco: boolean }[] = [
  { texto: "JUAN", ruta: "1", art: "LG006A", hueco: false },
  { texto: "JUAN\nVENTAS", ruta: "12", art: "LG007A", hueco: false },
  { texto: "JUAN\n\nTURNO A", ruta: "13", art: "LG007A", hueco: false },
  { texto: "JUAN\nVENTAS\nTURNO A", ruta: "123", art: "LG007A", hueco: true },
];
const pLogotiposDe = (n: ReturnType<typeof armarPedidoNT>) =>
  JSON.stringify((n.parametros as Record<string, unknown>)["pLogotipos"]);
for (const c of CASOS) {
  const r = await registroDe(false, false, { ...TEXTO, texto: c.texto });
  const ll = llaveDeLogo(r.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
  const precioServidor = r.calculado.renglones[0]!.bordados?.find(
    (b) => b.posicion === TEXTO.pos,
  )?.precioUnitario;
  const iv = precioTexto(c.art === "LG007A" ? 2 : 1, "MENUDEO");
  comprobar(
    `ruta ${c.ruta} · el servidor (calculo.ts) cobra ${c.art} (${iv})`,
    precioServidor === iv,
    String(precioServidor),
  );
  const p = armarPedidoPv({ registro: r, claves: { [ll]: "LN0042" } });
  const kit = p.json.Pedlogos.filter((k) => k.ruta === c.ruta);
  comprobar(
    `ruta ${c.ruta} · PV Pedlogos con ${c.art}`,
    kit.length > 0 && kit.every((k) => k.logo === c.art && k.preciou === iv),
    JSON.stringify(kit.map((k) => [k.logo, k.ruta, k.preciou])),
  );
  const precioMal = p.pendientes.filter((x) => /precio del texto/.test(x.motivo));
  comprobar(`ruta ${c.ruta} · PV sin aviso de precio`, precioMal.length === 0);
  const pl = pLogotiposDe(armarPedidoNT(r, { [ll]: "LN0042" }));
  if (c.hueco)
    comprobar(
      `ruta ${c.ruta} · NT: el tercero queda como hueco declarado`,
      pl.includes("tres textos"),
      pl.slice(0, 300),
    );
  else
    comprobar(
      `ruta ${c.ruta} · NT pLogotipos: Clave=Tamanio=${c.art}, Texto=${c.ruta}, sin pendiente`,
      pl.includes(`Clave=\\"${c.art}\\"`) &&
        pl.includes(`Tamanio=\\"${c.art}\\"`) &&
        pl.includes(`Texto=\\"${c.ruta}\\"`) &&
        !/sin artículo|tres textos|precio del texto|pendiente/i.test(pl),
      pl.slice(0, 400),
    );
}

console.log("— NT · el precio del texto se cruza contra IV00108 antes de mandar —");
{
  const r = await registroDe(false, false, TEXTO);
  const ll = llaveDeLogo(r.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
  for (const ren of r.calculado.renglones)
    for (const b of ren.bordados ?? []) if (b.posicion === TEXTO.pos) b.precioUnitario = 99;
  const pl = pLogotiposDe(armarPedidoNT(r, { [ll]: "LN0042" }));
  comprobar(
    "precio del servidor 99 ≠ LG006A 31.9 → pendiente que lo dice",
    pl.includes("precio del texto del servidor (99) no es el de IV00108 para LG006A"),
    pl.slice(0, 300),
  );
}

console.log("— LECTURA · acento y color de un pedido del ERP (PB 10653) —");
{
  /* Bytes REALES de pvpednombre (SELECT CAST(nombre AS VARBINARY(50)),
   * 2026-11-14): 0x4A55414E2050C952455A = «JUAN PÉREZ» en CP1252, guardado
   * bien. spu_Pedidos_Sel por el bridge y GET /erp/pedido lo entregan en UTF-8
   * (C3 89); el «�» fue de la consola que lo mostró. */
  const crudo = Buffer.from("4A55414E2050C952455A", "hex").toString("latin1");
  comprobar("0xC9 en CP1252 es «É»", crudo === "JUAN PÉREZ");
  const det = adaptarPedido([
    [{ serie: "PB", folio: "000000000010653", mc: "N" }],
    [
      {
        num_part: "0001",
        nombre: crudo,
        cve_colorn: "76",
        cve_letran: "14",
        depto: "",
        texto3: "",
      },
    ],
    [],
    [],
    [],
  ]);
  const json = Buffer.from(JSON.stringify(det), "utf8");
  comprobar(
    "el detalle viaja en UTF-8 sin carácter de reemplazo (EF BF BD)",
    !json.includes(Buffer.from("EFBFBD", "hex")),
  );
  comprobar("cve_color 76 ↔ IRIS 1000", irisDeCveColor("76") === "1000");
  comprobar(
    "cveColorDelErp acepta el cve_color que ya viene del ERP (sin aviso falso)",
    cveColorDelErp("76") === "76",
  );
  const t = textoDelPedidoDelErp({
    cantidad: 1,
    mangaCorta: false,
    renglones: [{ texto: crudo, letra: "14", color: "76" }],
  });
  comprobar(
    "«Comprar otra vez» elige el hilo por IRIS (1000), no por el cve_color",
    t.hiloClave === "1000" && t.porRenglon[0]!.hiloClave === "1000" && t.texto === "JUAN PÉREZ",
    JSON.stringify(t),
  );
}

console.log("— NOMBRE POR PIEZA · un nombre distinto por pieza y por talla (Diego, 2026-11-17) —");
/* Como el NT (PedidoItemTalla.cs:130-137, EditorPedido.cs:2130-2210) y el real
 * VR-6695: N pvpednombre, pvpednommod por (nombre, talla) con su cantidad, y el
 * cobro LG006A por la partida entera. 40×16, 44×3, 46×10 = 29 piezas. */
const POR_PIEZA = [
  { talla: "40", cantidad: 1, textos: ["ANA RUIZ"] },
  { talla: "40", cantidad: 15, textos: ["LUIS SOTO"] },
  { talla: "44", cantidad: 1, textos: ["MARÍA LÓPEZ"] },
  { talla: "44", cantidad: 1, textos: ["PEDRO DÍAZ"] },
  { talla: "44", cantidad: 1, textos: ["ANA RUIZ"] },
  { talla: "46", cantidad: 10, textos: ["JOSÉ MEJÍA"] },
];
const regPP = await registroDe(false, false, {
  ...TEXTO,
  texto: "ANA RUIZ\nVENTAS",
  nombresPorPieza: POR_PIEZA,
});
const solTexto = regPP.solicitud.partidas[0]!.renglones[0]!.bordados.find(
  (b) => b.modo === "texto",
);
comprobar(
  "solicitud · nombresPorPieza pasa el contrato y llega al servidor",
  ((solTexto?.texto as { nombresPorPieza?: unknown[] } | undefined)?.nombresPorPieza?.length ?? 0) >
    0,
  JSON.stringify(solTexto?.texto),
);
const pvPP = armarPedidoPv({ registro: regPP, claves: { [llave]: "LN0042" } });
const nomPP = pvPP.json.PedidoNombres;
comprobar(
  "PV · PedidoNombres: un renglón por persona distinta (5), depto común «VENTAS»",
  nomPP.length === 5 &&
    ["ANA RUIZ", "LUIS SOTO", "MARÍA LÓPEZ", "PEDRO DÍAZ", "JOSÉ MEJÍA"].every((n) =>
      nomPP.some((x) => x.nombre === n),
    ) &&
    nomPP.every((x) => x.depto === "VENTAS" && x.cve_letran === "14" && x.cve_colorn === cveColor),
  JSON.stringify(nomPP),
);
const ligPP = pvPP.json.PedidoNombresPartidas;
const piezasDe = (t: string) =>
  ligPP.filter((l) => l.talla === t).reduce((a, l) => a + l.cantidad, 0);
comprobar(
  "PV · PedidoNombresPartidas: Σ cantidad por talla = piezas (16/3/10), sin duplicar",
  piezasDe("40") === 16 && piezasDe("44") === 3 && piezasDe("46") === 10 && ligPP.length === 6,
  JSON.stringify(ligPP),
);
const numAna = String(nomPP.findIndex((x) => x.nombre === "ANA RUIZ") + 1).padStart(4, "0");
comprobar(
  "PV · el mismo nombre en dos tallas es UN pvpednombre ligado a las dos",
  ligPP
    .filter((l) => l.num_part === numAna)
    .map((l) => `${l.talla}×${l.cantidad}`)
    .sort()
    .join(",") === "40×1,44×1",
  JSON.stringify(ligPP),
);
comprobar(
  "PV · el cobro del texto (LG007A, 2 renglones) sigue por la partida entera (29 piezas)",
  pvPP.json.Pedlogos.filter((k) => /^LG00[67]A$/.test(k.logo)).reduce(
    (a, k) => a + k.cantidad,
    0,
  ) === 29,
);
comprobar(
  "PV · sin pendientes de texto con la lista completa",
  pvPP.pendientes.filter((p) => /texto|nombre/i.test(p.campo + p.motivo)).length === 0,
  JSON.stringify(pvPP.pendientes),
);
/* 2026-12-14 · el servidor ya no levanta un pedido con una pieza sin texto
 * (`textos/texto-incompleto.ts`, candado de Diego). La defensa de `armar` se
 * sigue probando: se levanta la lista completa y se vacía UNA pieza en el
 * registro, como si el candado no existiera. */
const regFalta = structuredClone(
  await registroDe(false, false, {
    ...TEXTO,
    nombresPorPieza: [
      { talla: "40", cantidad: 16, textos: ["ANA"] },
      { talla: "44", cantidad: 2, textos: ["LUIS"] },
      { talla: "44", cantidad: 1, textos: ["EVA"] },
      { talla: "46", cantidad: 10, textos: ["JOSÉ"] },
    ],
  }),
);
for (const p of regFalta.solicitud.partidas)
  for (const r of p.renglones)
    for (const b of r.bordados)
      for (const n of b.texto.nombresPorPieza ?? []) if (n.textos[0] === "EVA") n.textos[0] = "";
const pvFalta = armarPedidoPv({ registro: regFalta, claves: { [llave]: "LN0042" } });
comprobar(
  "PV · una pieza sin nombre → Pendiente de captura (no viaja con el nombre de otra)",
  pvFalta.pendientes.some((p) => p.tipo === "captura" && /sin nombre/i.test(p.motivo)),
  JSON.stringify(pvFalta.pendientes),
);

/* NT · el mismo nombre por pieza que el PV (revisión 2026-11-17): sin esto el
 * NT mandaba el texto base en las 29 piezas. */
const campoNt = (n: ReturnType<typeof armarPedidoNT>, k: string) =>
  (n.parametros as Record<string, unknown>)[k] as
    { valor?: unknown; pendiente?: true; motivo?: string; candidato?: string } | undefined;
const ntPP = armarPedidoNT(regPP, { [llave]: "LN0042" });
const nomNt = String(campoNt(ntPP, "pNombres")?.valor ?? "");
const parNt = String(campoNt(ntPP, "pNombresPartidas")?.valor ?? "");
const consecDe = (nombre: string) =>
  [...nomNt.matchAll(/<Nombre [^>]*\/>/g)]
    .map((m) => m[0])
    .filter((x) => x.includes(`Nombre="${nombre}"`))
    .map((x) => /Consecutivo="(\d+)"/.exec(x)![1]!);
const itemsDe = (nombre: string) =>
  consecDe(nombre).reduce(
    (a, c) => a + (parNt.match(new RegExp(`Consecutivo="${c}"`, "g")) ?? []).length,
    0,
  );
comprobar(
  "NT · pNombres lleva a cada persona (no el texto base en todas)",
  ["ANA RUIZ", "LUIS SOTO", "MARÍA LÓPEZ", "PEDRO DÍAZ", "JOSÉ MEJÍA"].every(
    (n) => consecDe(n).length > 0,
  ),
  nomNt,
);
comprobar(
  "NT · pNombresPartidas: 29 piezas, LUIS 15, JOSÉ 10, ANA 2",
  (parNt.match(/<Item /g) ?? []).length === 29 &&
    itemsDe("LUIS SOTO") === 15 &&
    itemsDe("JOSÉ MEJÍA") === 10 &&
    itemsDe("ANA RUIZ") === 2,
  parNt,
);
const ntFalta = armarPedidoNT(regFalta, { [llave]: "LN0042" });
comprobar(
  "NT · una pieza sin nombre → pNombresPartidas Pendiente (no sale en silencio)",
  campoNt(ntFalta, "pNombresPartidas")?.pendiente === true &&
    /sin nombre/i.test(campoNt(ntFalta, "pNombresPartidas")?.motivo ?? ""),
  JSON.stringify(campoNt(ntFalta, "pNombresPartidas")),
);

/* Pantalla · el interruptor y la pieza enfocada (revisión 2026-11-17). */
{
  const { alternarNombrePorPieza, conNombresPorPieza } = await import("@/lib/bordado");
  const filas = [
    { talla: "40", cantidad: 1, textos: [""] },
    { talla: "40", cantidad: 1, textos: [""] },
  ];
  const prendido = alternarNombrePorPieza(
    { ...TEXTO, texto: "BASE\nVENTAS", porRenglon: undefined },
    filas,
  );
  const tecleado = conNombresPorPieza(prendido, [
    { ...filas[0]!, textos: ["ANA"] },
    { ...filas[1]!, textos: ["LUIS"] },
  ]);
  const apagado = alternarNombrePorPieza({ ...tecleado, piezaEnVista: 1 }, filas);
  comprobar(
    "Pantalla · apagar «nombre por pieza» devuelve el texto base de antes (no «ANA»)",
    tecleado.texto === "ANA\nVENTAS" &&
      apagado.texto === "BASE\nVENTAS" &&
      apagado.nombresPorPieza === undefined &&
      apagado.piezaEnVista === undefined,
    JSON.stringify({ tecleado: tecleado.texto, apagado: apagado.texto }),
  );
  const enfocada = { ...tecleado, piezaEnVista: 1 };
  const menos = conNombresPorPieza(enfocada, [{ ...filas[0]!, textos: ["ANA"] }], true);
  comprobar(
    "Pantalla · «Ajustar»/«Repartir» reinician la pieza enfocada (no queda fuera de rango)",
    menos.piezaEnVista === undefined &&
      conNombresPorPieza(enfocada, [filas[0]!]).piezaEnVista === undefined &&
      conNombresPorPieza(enfocada, [...filas, filas[0]!]).piezaEnVista === 1,
    JSON.stringify(menos.piezaEnVista),
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTextos del ERP: todas las reglas pasan.");
process.exit(fallas ? 1 : 0);
