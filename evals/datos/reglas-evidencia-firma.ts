import { armarPayload, CAMBIOS_QUE_INVALIDAN } from "@/lib/evidencia-firma";
import {
  armarEvidencia,
  avisoDeInvalidacion,
  bytesDeDataUrl,
  capturarPosicion,
  CAPTURA_VACIA,
  compararParams,
  consentimientoAceptado,
  contextoDeFirma,
  hashCorto,
  huellaDeParams,
  LIENZO_EVIDENCIA,
  paramsDeLaFirma,
  revisarFirma,
  sha256DeDataUrl,
  sha256Hex,
  SIN_HUELLA,
  SIN_SIMULADOR,
  textoDeParams,
  textoLegal,
  type EntradaDeBordado,
  type EntradaDeParams,
  cambioLoQueSeVio,
  huellasDelPedido,
  llaveDeEleccion,
  revisarLoFirmado,
  esTrazoDeFirma,
  evidenciaVencida,
} from "@/lib/evidencia-preview";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { avisoDelCobro, huellaDelCobro } from "@/lib/cierre";

/* La evidencia de la firma · `evidencia-preview.ts` contra `evidencia-firma.ts`.
 *
 * QUÉ SE PRUEBA AQUÍ Y POR QUÉ IMPORTA. Hoy la firma demuestra que alguien
 * firmó. Lo que convierte eso en "aprobó ESTO" son dos hashes: el de la imagen
 * que el cliente tenía enfrente y el de los parámetros del pedido. Los dos
 * tienen que cumplir una condición que no se ve en pantalla y que se rompe
 * sola en cuanto alguien toca el código: SER DETERMINISTAS. Un `params.json`
 * cuyas claves salgan en otro orden, un total con un decimal de más por una
 * suma de coma flotante, un arreglo de hilos ordenado por el orden en que el
 * usuario los tocó — cualquiera de esas tres produce un hash distinto del
 * mismo pedido, y un hash que no coincide no prueba nada: prueba que el
 * sistema no sabe lo que firmó.
 *
 * LA OTRA MITAD ES LA NEGATIVA. Cambiar la tela, la medida, el hilo, la
 * posición, las cantidades o el total DESPUÉS de firmar tiene que invalidar la
 * firma; cambiar la nota para quien borda, NO. Si invalidara todo, mostrador
 * aprendería a re-firmar por reflejo y la firma volvería a no significar nada. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Un pedido de referencia, escrito a mano ──────────────────────────────
 * Dos bordados en dos tallas, tres hilos, dos renglones de cantidad. Es el
 * caso que obliga el modelo de datos: el bordado cuelga del RENGLÓN DE TALLA,
 * no de la partida. */
const BORDADO_FRENTE: EntradaDeBordado = {
  partida: "p1",
  sku: "PL-ROJ-M",
  talla: "M",
  posicion: "Frente izquierdo",
  logo: "LOG-0042",
  tipo: "Bordado",
  tamano: "LG004A",
  anchoMm: 70,
  altoMm: 45,
  hilos: [
    { area: "a2", hiloClave: "1018", origen: "sugerido", catalogo: "DEMO" },
    { area: "a1", hiloClave: "1254", origen: "manual", catalogo: "DEMO" },
  ],
  nota: "que quede un dedo arriba de la bolsa",
  logoNombre: "Ferretería La Central",
};

const BORDADO_ESPALDA: EntradaDeBordado = {
  partida: "p1",
  sku: "PL-ROJ-XL",
  talla: "XL",
  posicion: "Espalda",
  logo: "LOG-0042",
  tipo: "Bordado",
  tamano: "LG006B",
  anchoMm: 200,
  altoMm: 120,
  hilos: [{ area: "a1", hiloClave: "1018", origen: "sugerido", catalogo: "DEMO" }],
};

const PEDIDO: EntradaDeParams = {
  bordados: [BORDADO_FRENTE, BORDADO_ESPALDA],
  cantidades: [
    { sku: "PL-ROJ-XL", talla: "XL", cantidad: 8 },
    { sku: "PL-ROJ-M", talla: "M", cantidad: 5 },
  ],
  tela: { tipo: null, colorClave: null, colorHex: null, procedencia: "PENDIENTE" },
  total: {
    subtotal: 4250,
    tasaIva: 0.16,
    iva: 680,
    total: 4930,
    origen: "calculado-en-la-tablet",
  },
  observaciones: "entregar en recepción",
  agente: "MOSTRADOR",
  fechaEntrega: "2026-10-01",
};

const base = paramsDeLaFirma(PEDIDO);

/** Copia del pedido con un bordado cambiado. */
function conBordado(i: number, parche: Partial<EntradaDeBordado>): EntradaDeParams {
  const bordados = PEDIDO.bordados.map((b, j) => (j === i ? { ...b, ...parche } : b));
  return { ...PEDIDO, bordados };
}

console.log("\nEl params.json es determinista: las mismas entradas, el mismo texto");
comprobar(
  "dos armados seguidos dan el mismo texto",
  textoDeParams(paramsDeLaFirma(PEDIDO)) === textoDeParams(base),
);
comprobar(
  "el orden en que se capturaron los bordados NO cambia el texto",
  textoDeParams(paramsDeLaFirma({ ...PEDIDO, bordados: [BORDADO_ESPALDA, BORDADO_FRENTE] })) ===
    textoDeParams(base),
);
comprobar(
  "ni el orden de los renglones de cantidad",
  textoDeParams(
    paramsDeLaFirma({
      ...PEDIDO,
      cantidades: [...PEDIDO.cantidades].reverse(),
    }),
  ) === textoDeParams(base),
);
comprobar(
  "ni el orden en que se asignaron los hilos",
  textoDeParams(paramsDeLaFirma(conBordado(0, { hilos: [...BORDADO_FRENTE.hilos].reverse() }))) ===
    textoDeParams(base),
);

console.log("\nY es reconstruible a mano: JSON valido, con las claves ordenadas");
const texto = textoDeParams(base);
const releido = JSON.parse(texto) as unknown;
comprobar("vuelve a leerse como JSON", typeof releido === "object" && releido !== null);
comprobar("y re-serializarlo da exactamente lo mismo", JSON.stringify(releido, null, 2) === texto);
const clavesRaiz = Object.keys(releido as Record<string, unknown>);
comprobar(
  "las claves de la raiz salen ordenadas",
  JSON.stringify(clavesRaiz) === JSON.stringify([...clavesRaiz].sort()),
  clavesRaiz.join(","),
);
comprobar(
  "trae las cinco piezas que se firman",
  clavesRaiz.join(",") === "bordados,cantidades,formato,tela,total",
  clavesRaiz.join(","),
);
comprobar("el texto dice de que formato es", texto.includes("params-firma-1"));

console.log("\nEl hash de unos params dados NO cambia entre corridas");
/* El valor de abajo se calculó una vez y se clavó aquí a propósito. Si esta
 * línea se pone roja, alguien cambió la forma del `params.json` —una clave, un
 * redondeo, un orden— y con eso invalidó TODAS las firmas ya guardadas: las
 * viejas dejarían de verificar. No se "actualiza el número"; se decide si el
 * cambio vale la pena y se versiona el formato. */
const ORO = "512ac6a01b66c9f7a8a7eac5cf96ed08fe03ee67e4a98a8811f05c3700119cd2";
const huella = await huellaDeParams(base);
comprobar("se pudo calcular (Node trae crypto.subtle)", huella.calculada, huella.hex);
comprobar("y vale el hash de oro", huella.hex === ORO, huella.hex);
const otraVez = await huellaDeParams(paramsDeLaFirma(PEDIDO));
comprobar("dos corridas del mismo pedido dan el mismo hash", otraVez.hex === huella.hex);

console.log("\nUn decimal de coma flotante no vuelve a pedir la firma");
const conRuido = await huellaDeParams(
  paramsDeLaFirma({
    ...PEDIDO,
    total: { ...PEDIDO.total, iva: 680.0000000000001, total: 4929.999999999999 },
  }),
);
comprobar(
  "4929.999999999999 y 4930 son el mismo pedido",
  conRuido.hex === huella.hex,
  conRuido.hex,
);

console.log("\nLos seis cambios de CAMBIOS_QUE_INVALIDAN invalidan, y se dicen por su nombre");
const CASOS: Record<(typeof CAMBIOS_QUE_INVALIDAN)[number], EntradaDeParams> = {
  medida: conBordado(0, { anchoMm: 90 }),
  posicion: conBordado(0, { posicion: "Manga derecha" }),
  hilo: conBordado(0, {
    hilos: [
      { area: "a1", hiloClave: "1900", origen: "manual", catalogo: "DEMO" },
      { area: "a2", hiloClave: "1018", origen: "sugerido", catalogo: "DEMO" },
    ],
  }),
  tela: {
    ...PEDIDO,
    tela: { tipo: "Dry action", colorClave: "AZ-01", colorHex: null, procedencia: "DEMO" },
  },
  cantidades: {
    ...PEDIDO,
    cantidades: [
      { sku: "PL-ROJ-M", talla: "M", cantidad: 6 },
      { sku: "PL-ROJ-XL", talla: "XL", cantidad: 8 },
    ],
  },
  total: { ...PEDIDO, total: { ...PEDIDO.total, total: 5100 } },
};

for (const cambio of CAMBIOS_QUE_INVALIDAN) {
  const despues = paramsDeLaFirma(CASOS[cambio]);
  const r = compararParams(base, despues);
  comprobar(`cambiar ${cambio} invalida`, r.invalida);
  comprobar(`  y el motivo nombra "${cambio}"`, r.cambios.includes(cambio), r.cambios.join(","));
  comprobar(`  el cambio queda clasificado`, !r.desconocido);
  comprobar(`  y el hash cambia con el`, textoDeParams(despues) !== textoDeParams(base));
  comprobar(`  el aviso esta en lenguaje de mostrador`, (r.aviso ?? "").includes("firme otra vez"));
}

console.log("\nCambiar la medida NO se confunde con cambiar la posicion");
const soloMedida = compararParams(base, paramsDeLaFirma(CASOS.medida));
comprobar(
  "solo dice medida",
  soloMedida.cambios.join(",") === "medida",
  soloMedida.cambios.join(","),
);
const soloHilo = compararParams(base, paramsDeLaFirma(CASOS.hilo));
comprobar("solo dice hilo", soloHilo.cambios.join(",") === "hilo", soloHilo.cambios.join(","));
const soloTotal = compararParams(base, paramsDeLaFirma(CASOS.total));
comprobar("solo dice total", soloTotal.cambios.join(",") === "total", soloTotal.cambios.join(","));

console.log("\nLo que NO invalida: lo que no cambia lo que el cliente aprobo");
const conNotaNueva = paramsDeLaFirma(
  conBordado(0, { nota: "el azul un poco mas oscuro que la muestra" }),
);
comprobar("la nota para quien borda no entra al hash", textoDeParams(conNotaNueva) === texto);
comprobar("y no invalida", !compararParams(base, conNotaNueva).invalida);
const conOtroNombre = paramsDeLaFirma(conBordado(0, { logoNombre: "FERRETERIA LA CENTRAL SA" }));
comprobar("el nombre bonito del logotipo tampoco", !compararParams(base, conOtroNombre).invalida);
const conOtrasObs = paramsDeLaFirma({
  ...PEDIDO,
  observaciones: "otra cosa",
  agente: "GERENTE",
  fechaEntrega: "2026-11-30",
});
comprobar(
  "ni las observaciones, el agente o la fecha de entrega",
  !compararParams(base, conOtrasObs).invalida,
);
comprobar("re-armar el mismo pedido no invalida nada", !compararParams(base, base).invalida);
comprobar("y sin cambios no hay aviso", compararParams(base, base).aviso === null);

console.log("\nLa clave del logotipo si esta dentro: cambiarlo es otro bordado");
const otroLogo = compararParams(base, paramsDeLaFirma(conBordado(0, { logo: "LOG-9999" })));
comprobar("cambiar de logotipo invalida", otroLogo.invalida);
comprobar("y queda clasificado, no desconocido", !otroLogo.desconocido);

console.log("\nEl trazo se vuelve a pedir solo cuando hay trazo que invalidar");
comprobar(
  "sin firma todavia, no hay nada que volver a pedir",
  !revisarFirma({ firmadoCon: null, ahora: base, hayTrazo: false }).hayQueVolverAFirmar,
);
const firmadoYQuieto = revisarFirma({ firmadoCon: base, ahora: base, hayTrazo: true });
comprobar("firmado y sin cambios: vigente", firmadoYQuieto.vigente);
comprobar("  y no se vuelve a pedir", !firmadoYQuieto.hayQueVolverAFirmar);
const telaCambiada = revisarFirma({
  firmadoCon: base,
  ahora: paramsDeLaFirma(CASOS.tela),
  hayTrazo: true,
});
comprobar("cambiar la tela despues de firmar: se vuelve a pedir", telaCambiada.hayQueVolverAFirmar);
comprobar("  la firma deja de estar vigente", !telaCambiada.vigente);
comprobar("  y el aviso nombra la tela", (telaCambiada.aviso ?? "").includes("la tela"));
comprobar(
  "  el motivo tecnico queda para el expediente",
  telaCambiada.motivo === "tela",
  String(telaCambiada.motivo),
);

console.log("\nEl aviso se lee como lo diria una persona en el mostrador");
const dosCambios = avisoDeInvalidacion(["medida", "hilo"]);
comprobar(
  "enumera con 'y'",
  dosCambios.includes("la medida del bordado y el color del hilo"),
  dosCambios,
);
comprobar("no dice 'parametro' ni 'invalido'", !/par[aá]metro|inv[aá]lid/i.test(dosCambios));
comprobar("dice que hay que volver a firmar", dosCambios.includes("Pídele que firme otra vez"));

console.log("\nsha256Preview dice sin-simulador, y eso es lo que se imprime");
const evidencia = await armarEvidencia({
  folioProvisional: "A-000000000000001",
  captura: CAPTURA_VACIA,
  params: base,
  ahora: new Date("2026-09-23T17:45:00.000Z"),
});
comprobar("vale exactamente 'sin-simulador'", evidencia.sha256Preview === SIN_SIMULADOR);
comprobar("no es cadena vacia", evidencia.sha256Preview !== "");
comprobar("no es null ni undefined", evidencia.sha256Preview != null);
comprobar(
  "y el payload lo lleva escrito tal cual",
  evidencia.payload.includes("preview:sin-simulador"),
  evidencia.payload.split("\n")[0] ?? "",
);
comprobar(
  "el hueco se dice en voz alta, no se calla",
  evidencia.avisos.some((a) => a.includes("sin-simulador")),
);
comprobar(
  "la constancia NOM-151 se declara ausente",
  evidencia.avisos.some((a) => a.includes("sin-constancia")),
);
comprobar(
  "y que el total no viene del servidor",
  evidencia.avisos.some((a) => a.includes("servidor que lo confirme")),
);
comprobar(
  "y que el texto legal no lo ha visto un abogado",
  evidencia.avisos.some((a) => a.includes("abogado")),
);

console.log("\nEl payload es el de evidencia-firma.ts, no otro");
comprobar(
  "cinco renglones, en el orden del contrato",
  evidencia.payload ===
    armarPayload({
      sha256Preview: SIN_SIMULADOR,
      sha256Posicion: evidencia.sha256Posicion,
      sha256Params: evidencia.sha256Params,
      timestampCliente: "2026-09-23T17:45:00.000Z",
      folioProvisional: "A-000000000000001",
    }),
);
comprobar(
  "el orden es preview, posicion, params, hora, folio",
  evidencia.payload
    .split("\n")
    .map((l) => l.split(":")[0])
    .join(",") === "preview,posicion,params,hora,folio",
);
comprobar("el params guardado es el texto ordenado", evidencia.params === texto);

console.log("\nEl hash corto: ocho hex para cotejar a ojo, o nada");
comprobar("son ocho", hashCorto(ORO).length === 8, hashCorto(ORO));
comprobar("y son los primeros del hash", ORO.startsWith(hashCorto(ORO)));
comprobar("un hash degradado no finge tener huella", hashCorto(SIN_HUELLA) === "sin huella");
comprobar("una cadena vacia tampoco", hashCorto("") === "sin huella");

console.log("\nSe hashea el ARCHIVO, no la cadena con su encabezado");
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const bytes = bytesDeDataUrl(PNG_1PX);
comprobar("se decodifica el base64", bytes !== null && bytes.length > 0, String(bytes?.length));
comprobar(
  "los primeros bytes son la firma PNG",
  bytes !== null &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47,
);
const porDataUrl = await sha256DeDataUrl(PNG_1PX);
const porBytes = await sha256Hex(bytes!);
comprobar("hashear el dataURL es hashear sus bytes", porDataUrl.hex === porBytes.hex);
comprobar(
  "y NO es el hash del texto del dataURL",
  porDataUrl.hex !== (await sha256Hex(PNG_1PX)).hex,
);
comprobar(
  "un dataURL que no es base64 no se inventa una huella",
  !(await sha256DeDataUrl("data:image/png,xx")).calculada,
);

console.log("\nEl lienzo de la captura es fijo: no depende del aparato");
comprobar("900 x 1200", LIENZO_EVIDENCIA.ancho === 900 && LIENZO_EVIDENCIA.alto === 1200);
comprobar(
  "proporcion 3:4, la misma del recuadro de la prenda",
  LIENZO_EVIDENCIA.ancho / LIENZO_EVIDENCIA.alto === 3 / 4,
);
const sinLienzo = await capturarPosicion({
  fotoSrc: null,
  bordadoSrc: null,
  posicion: { xPct: 50, yPct: 30 },
  anchoPct: 20,
});
comprobar("fuera del navegador no revienta", sinLienzo.estado === "sin-lienzo");
comprobar("no entrega un PNG inventado", sinLienzo.png === "");
comprobar("ni una huella inventada", sinLienzo.sha256 === SIN_HUELLA);
comprobar("y lo dice", (sinLienzo.aviso ?? "").length > 0, String(sinLienzo.aviso));

console.log("\nEl texto legal es dato, y su estado de revision viaja con el");
const consent = textoLegal("consentimiento");
comprobar("hoy es provisional", !consent.revisado);
comprobar(
  "trae la advertencia para la pantalla",
  (consent.advertencia ?? "").includes("NO REVISADO"),
);
comprobar("y su version", consent.version === "0.1-provisional", consent.version);
comprobar("el texto no esta vacio", consent.texto.length > 100);
comprobar(
  "habla de lo que se aprueba, no de terminos genericos",
  consent.texto.includes("logotipo") && consent.texto.includes("posicion"),
);
const avisoTrazo = textoLegal("aviso-trazo-biometrico");
comprobar("el aviso del trazo tambien existe", avisoTrazo.clave === "aviso-trazo-biometrico");
comprobar("y dice que el trazo es dato personal", avisoTrazo.texto.includes("dato personal"));
comprobar("y que no se comparte", avisoTrazo.texto.includes("no se comparte"));

console.log("\nLa firma guarda CLAVE y VERSION del texto, no el texto suelto");
const aceptado = consentimientoAceptado(consent, new Date("2026-09-23T17:45:00.000Z"));
comprobar(
  "la version lleva clave@version",
  aceptado.version === "consentimiento@0.1-provisional",
  aceptado.version,
);
comprobar("el texto integro va guardado", aceptado.texto === consent.texto);
comprobar("con la hora en que se acepto", aceptado.aceptadoEn === "2026-09-23T17:45:00.000Z");

console.log("\nLa sucursal viene de su ficha; al navegador NO se le pide ubicacion");
const ctx = contextoDeFirma({ sucursal: "NORTE", versionApp: "v36" });
comprobar("guarda la clave de la sucursal", ctx.sucursal.clave === "NORTE");
comprobar("lat en null: el dato no existe, no se estima", ctx.sucursal.lat === null);
comprobar("lng tambien", ctx.sucursal.lng === null);
comprobar("sin sesion de colaboradora, PENDIENTE declarado", ctx.colaboradora === null);
/* Node 24 trae `navigator.userAgent`, asi que aqui sale "escritorio". Lo que
 * se prueba no es la etiqueta: es que NUNCA se invente un aparato que no es.
 * Una evidencia que dice "tablet-ipad" desde un servidor es una mentira
 * pequena que en un juicio se paga cara. */
comprobar(
  "el aparato se deduce del navegador, no se inventa",
  ctx.dispositivo === (ctx.userAgent === "" ? "sin-navegador" : "escritorio"),
  `${ctx.dispositivo} / ${ctx.userAgent.slice(0, 20)}`,
);
comprobar(
  "y el userAgent queda tal cual, sin adornos",
  ctx.userAgent === (typeof navigator === "undefined" ? "" : navigator.userAgent),
);
const conFicha = contextoDeFirma({
  sucursal: "NORTE",
  versionApp: "v36",
  coordenadas: { lat: 22.2553, lng: -97.8686 },
});
comprobar("si la ficha trae coordenadas, se usan", conFicha.sucursal.lat === 22.2553);

/* ── El store: firmar y después tocar el bordado ──────────────────────────
 * `pedido-erp.tsx` guarda `huellasDelPedido` en cuanto aparece el trazo y, en
 * cada escritura, pregunta `revisarLoFirmado` y `cambioLoQueSeVio`. Aquí se
 * recorre esa misma secuencia sin React. */
const ARTE_FIRMADO = {
  aro: 12,
  anchoCm: 8,
  altoCm: 5,
  vertices: [],
  segmentos: [],
  claveTamano: "BO-08",
  confianza: 0.9,
  anchoPx: 800,
  altoPx: 500,
  posicionAjuste: "R4",
};
const ELECCION_FIRMADA: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "LOG-0042",
  logoNombre: "Clinica Norte",
  arte: ARTE_FIRMADO,
  generado: true,
};
const pedidoCon = (el: Eleccion) => [
  { id: "p1", renglones: [{ sku: "PL-ROJ-M", cantidad: 5, elecciones: { R4: el } }] },
];
/* Lo que hace `setEleccion`: la elección nueva pierde su "generado" si cambió
 * lo que se vio. */
const escribir = (previa: Eleccion, parche: Partial<Eleccion>): Eleccion => {
  const siguiente = { ...previa, ...parche };
  if (cambioLoQueSeVio(previa, siguiente, "R4")) siguiente.generado = false;
  return siguiente;
};
const firmadoSobre = huellasDelPedido(pedidoCon(ELECCION_FIRMADA));
const LLAVE = llaveDeEleccion("p1", "PL-ROJ-M", "R4");

console.log("\nFirmar y luego cambiar la medida invalida la firma y su generado");
{
  const nueva = escribir(ELECCION_FIRMADA, {
    arte: { ...ARTE_FIRMADO, anchoCm: 9.5, altoCm: 5.9, medidaFijada: true } as Eleccion["arte"],
  });
  const r = revisarLoFirmado(firmadoSobre, huellasDelPedido(pedidoCon(nueva)));
  comprobar("la firma se cae", r.invalida);
  comprobar("dejan de coincidir los dos hashes", r.cambioPreview && r.cambioParams);
  comprobar("se dice cual bordado", r.llaves.length === 1 && r.llaves[0] === LLAVE);
  comprobar("el generado se apaga: hay que volver a generar", nueva.generado === false);
  comprobar("el aviso es de mostrador", !!r.aviso && /firme otra vez/.test(r.aviso));
}

console.log("\nFirmar y volver a abrir el ajuste sin cambiar nada la conserva");
{
  /* El ajuste reabre y vuelve a escribir el arte: objeto nuevo, la misma
   * medida, otra confianza y un contorno recalculado. */
  const nueva = escribir(ELECCION_FIRMADA, {
    arte: { ...ARTE_FIRMADO, confianza: 0.87, vertices: [{ x: 1, y: 2 }] } as Eleccion["arte"],
    logo: "LOG-0042",
  });
  const r = revisarLoFirmado(firmadoSobre, huellasDelPedido(pedidoCon(nueva)));
  comprobar("la firma sigue valiendo", !r.invalida && r.aviso === null);
  comprobar("el generado se conserva", nueva.generado === true);
  const conNota = escribir(ELECCION_FIRMADA, { nota: "un dedo mas arriba" });
  comprobar(
    "la nota para quien borda tampoco la tira",
    !revisarLoFirmado(firmadoSobre, huellasDelPedido(pedidoCon(conNota))).invalida &&
      conNota.generado,
  );
}

console.log("\nArte, aro, posicion, tamano, hilos y fondo invalidan cada uno");
{
  const casos: [string, Partial<Eleccion>][] = [
    ["el arte", { logo: "LOG-0099" }],
    ["el aro", { arte: { ...ARTE_FIRMADO, aro: 15 } as Eleccion["arte"] }],
    [
      "la posicion del ajuste",
      { arte: { ...ARTE_FIRMADO, posicionAjuste: "R3" } as Eleccion["arte"] },
    ],
    ["el tamano", { tamano: "grande" }],
    [
      "los hilos",
      {
        mapaHilos: {
          areas: [
            {
              id: "area-1",
              color: { r: 0, g: 0, b: 255 },
              poblacion: 1,
              hiloClave: "IRIS-1",
              hiloNombre: null,
              hiloRgb: null,
              origen: "manual",
              confianza: null,
              deltaE: null,
            },
          ],
          confirmado: true,
          catalogoDemo: true,
        } as unknown as Eleccion["mapaHilos"],
      },
    ],
    [
      "el fondo",
      { fondo: { decision: "conservado", propuesta: "dejar", razon: "", siguioPropuesta: true } },
    ],
  ];
  for (const [que, parche] of casos) {
    const nueva = escribir(ELECCION_FIRMADA, parche);
    const r = revisarLoFirmado(firmadoSobre, huellasDelPedido(pedidoCon(nueva)));
    comprobar(`cambiar ${que} tira la firma y el generado`, r.invalida && !nueva.generado);
  }
}

console.log("\nCantidades, lista y total tambien son lo firmado (A9)");
{
  /* El cliente firma un desglose, no solo un diseño. Cambiar cuántas piezas,
   * la lista o el total después de firmar tiene que tirar la firma; volver a
   * calcular lo mismo, no. */
  type Minimo = Parameters<typeof huellaDelCobro>[0];
  const renglon = (cantidad: number, precio = 250) => ({
    id: "p1",
    renglones: [{ sku: "PL-ROJ-M", cantidad, precio }],
  });
  const huella = (ps: unknown[], lista = "MENUDEO", total = 1450) =>
    huellaDelCobro(ps as unknown as Minimo, lista, total);
  const firmado = huella([renglon(5)]);
  comprobar(
    "el mismo pedido da la misma huella y no hay aviso",
    avisoDelCobro(firmado, huella([renglon(5)])) === null,
  );
  const casos: [string, string][] = [
    ["la cantidad", huella([renglon(6)])],
    ["la lista", huella([renglon(5)], "MAYOREO")],
    ["el precio del renglon", huella([renglon(5, 230)])],
    ["el total", huella([renglon(5)], "MENUDEO", 1510.5)],
  ];
  for (const [que, ahora] of casos) {
    const aviso = avisoDelCobro(firmado, ahora);
    comprobar(`cambiar ${que} tira la firma`, aviso !== null && /firme otra vez/.test(aviso));
  }
  const conTallaEnCero = {
    id: "p1",
    renglones: [...renglon(5).renglones, { sku: "PL-ROJ-XL", cantidad: 0, precio: 270 }],
  };
  comprobar(
    "un renglon en cero no cuenta: no entra a la firma",
    avisoDelCobro(firmado, huella([conTallaEnCero])) === null,
  );
}

console.log("\nUn toque no es firma (auditoría, 2026-11-12)");
comprobar("dedo que baja y sube sin moverse: no firma", !esTrazoDeFirma(0, 0));
comprobar("un roce corto: no firma", !esTrazoDeFirma(2, 6));
comprobar("un trazo de verdad: sí firma", esTrazoDeFirma(12, 180));

console.log("\nLa evidencia armada antes del trazo se tira si el pedido cambia");
{
  const otro = paramsDeLaFirma({
    ...PEDIDO,
    cantidades: PEDIDO.cantidades.map((c, i) => (i === 0 ? { ...c, cantidad: c.cantidad + 2 } : c)),
  });
  comprobar(
    "se tocó «Firmar», se cambió el pedido y aún no hay trazo: vencida",
    evidenciaVencida({ armadaCon: base, ahora: otro, hayTrazo: false }),
  );
  comprobar(
    "sin cambios: sigue valiendo",
    !evidenciaVencida({ armadaCon: base, ahora: paramsDeLaFirma(PEDIDO), hayTrazo: false }),
  );
  comprobar(
    "con trazo no decide esto (lo decide revisarFirma)",
    !evidenciaVencida({ armadaCon: base, ahora: otro, hayTrazo: true }),
  );
  comprobar(
    "sin evidencia armada no hay nada que tirar",
    !evidenciaVencida({ armadaCon: null, ahora: otro, hayTrazo: false }),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
