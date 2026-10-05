import { compilarVector } from "@/lib/vector/compilar";
import { armarFicha, type FichaLogotipo } from "@/lib/ficha-logotipo";
import { ARCHIVOS_DEL_PAQUETE, carpetaDelPaquete } from "@/lib/paquete-de-arte";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import { arteDesdeCompilado } from "@/lib/paquete-arte/desde-compilado";
import {
  armarPaquete,
  archivosDelPaquete,
  pendientesDelPaquete,
  prepararPaquete,
  prepararPaqueteVectorial,
  fichaParaElArchivo,
  MOTIVO_SIN_BORRADOR,
  CLIENTE_PENDIENTE,
} from "@/lib/paquete-arte/armar";
import { generarDerivados, MOTIVO_SIN_EPS } from "@/lib/paquete-arte/derivados";
import { bloquesDeLaHoja, renglonesDeHilos, NOTA_HILO_PENDIENTE } from "@/lib/paquete-arte/hoja";
import { panelesDeLaTira } from "@/lib/paquete-arte/transformacion";
import { codificarPng, decodificarPng, inflar, bytesDeDataUrl } from "@/lib/paquete-arte/png";
import { zipDelPaquete } from "@/lib/paquete-arte/zip";
import { leerSvg, viewBoxDe, aplanarLeido } from "@/lib/paquete-arte/raster";
import {
  MARGEN_MM,
  PPP_MINIMO,
  LADO_LARGO_MINIMO_PX,
  TOPE_MEGAPIXELES_VECTOR,
  TOPE_MEGAPIXELES_RASTER,
  encuadrarSvg,
  planearResolucion,
} from "@/lib/paquete-arte/entregable";
import {
  ARCHIVO_PNG_RASTER,
  DECLARACION_NO_VECTORIAL,
  escalarLanczosPorPasos,
} from "@/lib/paquete-arte/escalado";
import {
  medidaDeLaFicha,
  prepararPaqueteSinVector,
  prepararPaqueteSinVectorEscalado,
  SUFIJO_NO_VECTORIAL,
} from "@/lib/paquete-arte/sin-vector";
import { PaginaPdf } from "@/lib/paquete-arte/pdf";
import {
  ARCHIVO_COLORES_PLANOS,
  ARCHIVO_LIMPIO,
  ARCHIVO_RECORTE,
  AVISO_LIMPIO,
  CARPETA_BORRADOR_VECTORIAL,
  INSTRUCCION_WILCOM,
  prepararPaqueteDeDiseno,
} from "@/lib/paquete-arte/diseno";
import { comoDataUrl, metadatosDePng } from "@/lib/paquete-arte/png";
import {
  fuenteDelArte,
  pruebaDeZoom,
  rgbaDelErpDesdeVector,
  MARGEN_DEL_ERP_PX,
} from "@/lib/paquete-arte/salidas";
import { LADO_DEL_ARCHIVO_DEL_ERP, medidaParaElErp } from "@/lib/formato-para-el-erp";
import { declaracionDelArte, type EleccionDelArte } from "@/lib/eleccion-del-arte";

/* El paquete que recibe Diseño · de una imagen a una carpeta con la que se
 * puede empezar a digitalizar.
 *
 * Las reglas que no se pueden romper sin romper el producto:
 *
 *  · LA FICHA ES LA ÚNICA FUENTE. El paquete se arma de ella y del vector, y
 *    NADA se recalcula al empaquetar. Recalcular es como se producen dos
 *    verdades del mismo pedido.
 *  · EL NOMBRE DE LA CARPETA SALE DE DATOS, NO DE LA HORA. Dos veces el mismo
 *    arte tiene que producir el mismo nombre, o no se puede encontrar un arte
 *    seis meses después.
 *  · UN DERIVADO QUE NO SE PUDO GENERAR SE DECLARA. No se omite en silencio y
 *    no se finge un `.ai` renombrando el PDF.
 *  · LOS PENDIENTES VAN PRIMERO. Antes del logotipo, en rojo. Quien va a bordar
 *    tiene derecho a saber qué no está validado antes de mirar nada.
 *  · EL PAQUETE NO INVENTA UN SOLO DATO que la Ficha no traiga. Sin hilo, dice
 *    PENDIENTE; sin motor de puntadas, dice que no hay borrador.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Byte a byte. `TextDecoder("latin1")` NO sirve aquí: el estándar lo resuelve
 * como windows-1252 y mueve los bytes 0x80–0x9F a otros puntos de código, que
 * es justo lo que rompería la lectura de un flujo comprimido. */
const comoTexto = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return s;
};

/* ── El arte de prueba, sintético: el de un cliente es dato de un tercero ── */

type Color = readonly [number, number, number];
const BLANCO: Color = [255, 255, 255];
const AZUL: Color = [20, 60, 140];
const ORO: Color = [235, 180, 40];
const ROJO: Color = [200, 30, 40];
type Imagen = { data: Uint8ClampedArray; width: number; height: number };

function emblema(ancho = 300, alto = 240): Imagen {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  const pintar = (x: number, y: number, c: Color) => {
    if (x < 0 || y < 0 || x >= ancho || y >= alto) return;
    const i = (y * ancho + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  for (let y = 0; y < alto; y += 1) for (let x = 0; x < ancho; x += 1) pintar(x, y, BLANCO);
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      const r = Math.hypot(x - 150, y - 100);
      if (r < 80) pintar(x, y, AZUL);
      if (r < 52) pintar(x, y, ORO);
    }
  }
  for (let y = 200; y < 224; y += 1) for (let x = 60; x < 240; x += 1) pintar(x, y, ROJO);
  return { data, width: ancho, height: alto };
}

const compilado = compilarVector(emblema(), { posicion: null, quitarFondo: true });

const ARTE = arteDesdeCompilado(compilado, {
  sha256Original: "a".repeat(64),
  codigoLogotipo: "25377",
  deteccion: {
    caja: { x: 0, y: 0, w: 300, h: 240 },
    confianza: 0.95,
    confirmadaPorPersona: true,
    texto: null,
    etiqueta: "Escudo circular con banda",
    marcaTerceros: false,
  },
  fondo: {
    decision: "quitado",
    propuesta: "quitar",
    razon: "El fondo es blanco liso y rodea al logotipo.",
    siguioPropuesta: true,
  },
  version: "compilador-arte/1.0.0",
});

if (!ARTE) {
  console.log(" FALLA  el compilador no entregó vector de prueba");
  process.exit(1);
}
const arte: ArteVectorial = ARTE;

const FICHA = armarFicha({
  codigo: "25377",
  tecnica: "BORDADO",
  posiciones: [
    {
      posicion: "PECHO IZQUIERDO",
      prenda: "CAMISOLA INDUSTRIAL",
      grupo: "INDUSTRIAL",
      tipo: "CAMISOLA",
      talla: "M",
      medidaFinal: { ancho: 8, alto: 7.6 },
      maximoAplicado: null,
      aro: 12,
      validada: false,
    },
  ],
  digitalizacion: { requerida: true, tamanoAmarrado: "CHICO", enlazadaAlCobro: false },
});

const CLIENTE = "Transportes del Golfo S.A. de C.V.";
const base = { ficha: FICHA, arte, cliente: CLIENTE, archivoOriginal: "original.png" };

console.log("\n— El nombre de la carpeta sale de datos, nunca de la hora —");
{
  const uno = armarPaquete(base);
  const dos = armarPaquete(base);
  comprobar(
    "dos veces el mismo arte producen el mismo nombre",
    uno.carpeta === dos.carpeta,
    uno.carpeta,
  );
  comprobar(
    "el nombre no lleva hora ni fecha de generación",
    !/\d{2}:\d{2}/.test(uno.carpeta) && !/20\d\d-?[01]\d-?[0-3]\d/.test(uno.carpeta),
    uno.carpeta,
  );
  comprobar(
    "trae código, cliente, técnica y medida, en ese orden",
    uno.carpeta ===
      carpetaDelPaquete({
        codigoLogotipo: "25377",
        cliente: CLIENTE,
        tecnica: "BORDADO",
        anchoMm: arte.vector.anchoMm,
        altoMm: arte.vector.altoMm,
      }),
    uno.carpeta,
  );
  comprobar(
    "la medida del nombre es la del VECTOR, que es la que Wilcom lee",
    uno.carpeta.endsWith(`${Math.round(arte.vector.anchoMm)}x${Math.round(arte.vector.altoMm)}mm`),
    uno.carpeta,
  );
  comprobar(
    "los acentos y los puntos no se cuelan al nombre",
    /^[A-Z0-9_x-]+mm$/.test(uno.carpeta),
    uno.carpeta,
  );

  /* SIN CLIENTE NO SE INVENTA UN CLIENTE. */
  const sinCliente = armarPaquete({ ...base, cliente: null });
  comprobar(
    "sin nombre de cliente la carpeta lo declara en vez de inventarlo",
    sinCliente.carpeta.includes(CLIENTE_PENDIENTE),
    sinCliente.carpeta,
  );
  comprobar(
    "y el paquete lo levanta como pendiente",
    sinCliente.pendientes.some((p) => p.includes("sin nombre de cliente")),
  );
}

console.log("\n— Un derivado que no se pudo generar se DECLARA, no se omite —");
{
  const resultado = await generarDerivados(arte.vector);
  const { derivados, faltantes } = resultado;
  comprobar("el EPS nace en null: aquí no hay Ghostscript ni Inkscape", derivados.eps === null);
  comprobar(
    "y sale en la lista de faltantes con su motivo",
    faltantes.some((f) => f.archivo === "logo.eps" && f.motivo === MOTIVO_SIN_EPS),
  );
  comprobar(
    "el motivo dice que un .ai moderno es un PDF y que no se finge uno",
    MOTIVO_SIN_EPS.includes(".ai") && /no se finge/i.test(MOTIVO_SIN_EPS),
  );
  comprobar(
    "el PDF del vector sí se generó, en Node puro",
    (derivados.pdf ?? "").startsWith("data:application/pdf;base64,"),
  );
  /* El PNG grande viaja en bytes, no en base64: pesa megas. En `derivados`
   * queda el nombre del archivo que sí se escribió. */
  comprobar(
    "el PNG de colores planos sí se generó, en bytes y con su nombre de archivo",
    derivados.planosPng === "logo-planos.png" && (resultado.png?.bytes.length ?? 0) > 0,
  );
  comprobar(
    "y el de previsualización también",
    (derivados.previewPng ?? "").startsWith("data:image/png;base64,"),
  );

  const pdf = bytesDeDataUrl(derivados.pdf ?? "");
  const cabecera = comoTexto((pdf ?? new Uint8Array()).slice(0, 8));
  comprobar(
    "el PDF es un PDF de verdad, con su firma",
    cabecera.startsWith("%PDF-1."),
    cabecera.trim(),
  );

  const conArte = { ...arte, vector: { ...arte.vector, derivados } };
  const paquete = armarPaquete({ ...base, arte: conArte, faltantes });
  comprobar(
    "el faltante sube a los pendientes del paquete",
    paquete.pendientes.some((p) => p.startsWith("logo.eps:")),
  );
  comprobar(
    "y logo.eps NO aparece en la lista de archivos: la lista es la real",
    !paquete.archivos.includes("logo.eps") && paquete.archivos.includes("logo.pdf"),
    paquete.archivos.join(", "),
  );
  comprobar(
    "los archivos van en el orden del contrato",
    paquete.archivos.every((a, i, xs) => {
      const orden = (n: string) =>
        ARCHIVOS_DEL_PAQUETE.indexOf(n as (typeof ARCHIVOS_DEL_PAQUETE)[number]);
      const previo = xs[i - 1];
      return i === 0 || previo === undefined || orden(previo) <= orden(a) || a === "original.png";
    }),
    paquete.archivos.join(", "),
  );

  /* NO SE PISA UN DERIVADO QUE YA VENÍA: dos versiones del mismo archivo es el
   * mismo error que dos medidas del mismo logotipo. */
  const yaTenia = {
    ...arte.vector,
    derivados: {
      pdf: "data:application/pdf;base64,AAA=",
      eps: "data:x;base64,BBB=",
      planosPng: null,
      previewPng: null,
    },
  };
  const segunda = await generarDerivados(yaTenia);
  comprobar(
    "un derivado que ya venía no se regenera",
    segunda.derivados.pdf === "data:application/pdf;base64,AAA=" &&
      segunda.derivados.eps === "data:x;base64,BBB=",
  );
  comprobar("y con EPS presente ya no hay faltante", segunda.faltantes.length === 0);
}

console.log("\n— La hoja de arte pone los pendientes ANTES que nada —");
{
  const paquete = armarPaquete(base);
  const bloques = bloquesDeLaHoja(paquete);
  comprobar(
    "el primer bloque de la hoja es el de pendientes",
    bloques[0]?.id === "pendientes",
    bloques[0]?.id,
  );
  comprobar("y va en rojo", bloques[0]?.severidad === "rojo");
  comprobar(
    "los pendientes van ANTES del logotipo, de los hilos y de todo lo demás",
    bloques.findIndex((b) => b.id === "pendientes") <
      bloques.findIndex((b) => b.id === "logotipo") &&
      bloques.findIndex((b) => b.id === "logotipo") < bloques.findIndex((b) => b.id === "hilos"),
  );
  comprobar(
    "ni un pendiente del paquete se queda fuera de la hoja",
    paquete.pendientes.every((p) => (bloques[0]?.renglones ?? []).includes(p)),
    `${paquete.pendientes.length} pendientes`,
  );
  comprobar(
    "el título dice cuántos son, para que no se lea la primera línea y ya",
    (bloques[0]?.titulo ?? "").includes(`(${paquete.pendientes.length})`),
    bloques[0]?.titulo,
  );
  comprobar(
    "la hoja imprime lo que este paquete NO hace: underlay, tirón, secuencia, trims, texto chico, gorras",
    ["underlay", "tirón", "secuencia", "trims", "texto chico", "gorras"].every((t) =>
      (bloques.find((b) => b.id === "no-automatiza")?.renglones ?? [])
        .join(" ")
        .toLowerCase()
        .includes(t),
    ),
  );
}

console.log("\n— Y en el PDF de verdad, no sólo en la estructura —");
{
  const listo = await prepararPaqueteVectorial({
    ...base,
    original: { nombre: "original.png", bytes: await codificarPng(emblema(40, 40)) },
  });
  const hoja = listo.contenidos.find((a) => a.nombre === "hoja-de-arte.pdf");
  comprobar("la carpeta trae la hoja de arte", hoja !== undefined);

  /* Se lee el flujo de contenido del PDF y se comprueba el ORDEN REAL en que
   * se dibujó el texto. Un orden correcto en la estructura y equivocado en el
   * papel sería exactamente el error que esta regla existe para atrapar. */
  const bytes = hoja?.bytes ?? new Uint8Array();
  const crudo = comoTexto(bytes);
  let contenido = "";
  /* Se busca «>>\nstream\n» y no «stream\n» a secas: «endstream\nendobj»
   * también contiene «stream\n», y buscar de menos deja pasar la regla. */
  const marca = ">>\nstream\n";
  let desde = 0;
  for (;;) {
    const i = crudo.indexOf(marca, desde);
    if (i < 0) break;
    const fin = crudo.indexOf("\nendstream", i);
    if (fin < 0) break;
    try {
      contenido += comoTexto(await inflar(bytes.slice(i + marca.length, fin)));
    } catch {
      /* no todos los flujos son texto: las imágenes no lo son */
    }
    desde = fin + 1;
  }
  const iPendientes = contenido.indexOf("PENDIENTES");
  const iLogotipo = contenido.indexOf("EL LOGOTIPO");
  const iHilos = contenido.indexOf("HILOS POR CAPA");
  comprobar(
    "en el papel, PENDIENTES se dibuja antes que EL LOGOTIPO",
    iPendientes >= 0 && iPendientes < iLogotipo,
    `${iPendientes} < ${iLogotipo}`,
  );
  comprobar("y antes que la tabla de hilos", iPendientes < iHilos);
  comprobar(
    "la hoja declara si el logotipo está a tamaño real",
    /TAMA.O REAL|REDUCIDO AL/.test(contenido),
  );
  comprobar(
    "la hoja marca que los umbrales de bordabilidad son fuente externa sin confirmar",
    contenido.includes("SIN confirmar con UNITAM"),
  );
  comprobar(
    "una sola página: la hoja se lee sin pasar hoja",
    (crudo.match(/\/Type \/Page[^s]/g) ?? []).length === 1,
  );

  const nombres = listo.contenidos.map((a) => a.nombre);
  comprobar(
    "lo escrito y lo declarado coinciden",
    JSON.stringify(nombres) === JSON.stringify([...listo.paquete.archivos]),
    nombres.join(", "),
  );
  comprobar("la tira de la transformación se escribió", nombres.includes("transformacion.png"));
  comprobar(
    "el original del cliente viaja intacto en la carpeta",
    nombres.includes("original.png"),
  );
}

console.log("\n— El paquete no inventa un solo dato que la Ficha no traiga —");
{
  const paquete = armarPaquete(base);
  comprobar(
    "la ficha viaja tal cual, sin recalcular",
    JSON.stringify(paquete.ficha) === JSON.stringify(FICHA),
  );
  comprobar(
    "todos los pendientes de la ficha están en los del paquete",
    FICHA.pendientes.every((p) => paquete.pendientes.includes(p.que)),
  );
  comprobar(
    "la medida del paquete es la del vector, no una segunda cuenta",
    paquete.arte.vector.anchoMm === compilado.resultado?.anchoMm &&
      paquete.arte.vector.altoMm === compilado.resultado?.altoMm,
    `${paquete.arte.vector.anchoMm} × ${paquete.arte.vector.altoMm} mm`,
  );
  const svg = leerSvg(paquete.arte.vector.svg);
  comprobar(
    "el SVG del paquete es el mismo del compilador: mismo ancho, mismo alto",
    Math.abs(svg.anchoMm - paquete.arte.vector.anchoMm) < 0.01 &&
      Math.abs(svg.altoMm - paquete.arte.vector.altoMm) < 0.01,
  );

  /* EL HUECO DE LOS HILOS, DECLARADO. Los 301 hilos IRIS no traen color
   * medible: la columna NO se deja vacía como si nadie hubiera decidido. */
  const hilos = renglonesDeHilos(paquete);
  comprobar(
    "hay un renglón de hilo por capa de color",
    hilos.length === paquete.arte.vector.capas.length,
  );
  comprobar(
    "ninguna capa inventa una clave de hilo",
    hilos.every((h) => h.hiloClave === null),
  );
  comprobar(
    "y la columna dice PENDIENTE y por qué, en vez de quedarse en blanco",
    hilos.every((h) => h.nota === NOTA_HILO_PENDIENTE && h.nota.includes("PENDIENTE")),
    NOTA_HILO_PENDIENTE,
  );
  comprobar(
    "cada renglón trae el color y el área que sí son datos del vector",
    hilos.every((h) => /^#[0-9a-f]{6}$/.test(h.hex) && h.areaMm2 > 0),
  );

  /* Si la ficha SÍ trae un hilo confirmado, manda la ficha. */
  const conHilo: FichaLogotipo = {
    ...FICHA,
    mapaHilos: paquete.arte.vector.capas.map((c, i) => ({
      area: c.id,
      hiloClave: `IRIS-${100 + i}`,
      hiloNombre: "AZUL REY",
      hiloRgb: c.hex,
      origen: "manual" as const,
      confianza: null,
    })),
  };
  const conFicha = renglonesDeHilos(armarPaquete({ ...base, ficha: conHilo }));
  comprobar(
    "cuando la ficha trae el hilo, la hoja usa el de la ficha",
    conFicha[0]?.hiloClave === "IRIS-100" && conFicha[0]?.nota === "elegido a mano",
  );

  /* SIN MOTOR DE PUNTADAS, SIN BORRADOR, Y SE DICE. */
  comprobar("el paquete sale sin borrador de puntadas", paquete.borradorPuntadas === null);
  comprobar("y lo declara con su motivo", paquete.pendientes.includes(MOTIVO_SIN_BORRADOR));
  comprobar(
    "el motivo dice que no hay motor y que no se inventa un conteo",
    /no.*motor/i.test(MOTIVO_SIN_BORRADOR) && /no se inventa/i.test(MOTIVO_SIN_BORRADOR),
  );
  const conBorrador = armarPaquete({
    ...base,
    borradorPuntadas: {
      proveedor: "x",
      emb: null,
      dst: "d",
      vistaPng: null,
      puntadas: 9000,
      colores: 3,
      usd: 0,
    },
  });
  comprobar(
    "con borrador de verdad, ese pendiente desaparece",
    !conBorrador.pendientes.includes(MOTIVO_SIN_BORRADOR),
  );

  /* LA FIDELIDAD NO SE PRESUME. */
  comprobar(
    "un vector que la compuerta no midió NO se declara fiel: se levanta pendiente",
    paquete.pendientes.some((p) => p.includes("NO está declarada fiel")),
  );

  /* DOS MEDIDAS DEL MISMO LOGOTIPO SE DENUNCIAN. */
  const fichaChica: FichaLogotipo = {
    ...FICHA,
    tamano: { nombre: "MINI", ancho: 2, alto: 2, clave: "M" },
  };
  comprobar(
    "si la ficha declara un tamaño menor que el vector, el paquete lo dice",
    pendientesDelPaquete({ ...base, ficha: fichaChica }).some((p) => p.includes("no coinciden")),
  );

  /* SIN ORIGINAL NO HAY CONTRA QUÉ COMPARAR, Y SE DICE. */
  comprobar(
    "un paquete sin el archivo original lo declara",
    pendientesDelPaquete({ ...base, archivoOriginal: null }).some((p) =>
      p.includes("sin el archivo original"),
    ),
  );
  comprobar(
    "y ese archivo desaparece de la lista real",
    !archivosDelPaquete({ ...base, archivoOriginal: null }).includes("original.png"),
  );

  const json = fichaParaElArchivo(paquete);
  comprobar(
    "el JSON del paquete lleva la ficha entera y los pendientes",
    JSON.stringify(json["ficha"]) === JSON.stringify(FICHA) &&
      JSON.stringify(json["pendientes"]) === JSON.stringify([...paquete.pendientes]),
  );
  const arteJson = json["arte"] as { vector: { svg: string } };
  comprobar(
    "y NO repite el SVG adentro: una sola copia del vector, un solo vector",
    arteJson.vector.svg === "logo.svg",
  );
}

console.log("\n— La tira cuenta la historia completa, y lo que le falta lo dibuja —");
{
  const paneles = await panelesDeLaTira(arte, {});
  comprobar("son cuatro paradas: original, recorte, fondo, vector", paneles.length === 4);
  comprobar(
    "en ese orden",
    paneles.map((p) => p.numero).join("") === "1234" &&
      paneles[0]?.titulo === "ORIGINAL" &&
      paneles[1]?.titulo === "RECORTE" &&
      (paneles[2]?.titulo ?? "").includes("FONDO"),
  );
  comprobar(
    "el panel del fondo dice si se quitó o se conservó, y de quién fue la decisión",
    paneles[2]?.titulo === "FONDO QUITADO" && (paneles[2]?.nota ?? "").includes("propuesta"),
    paneles[2]?.nota,
  );
  comprobar(
    "el panel del vector trae la medida declarada",
    (paneles[3]?.titulo ?? "").includes(`${Math.round(arte.vector.anchoMm * 10) / 10}`),
    paneles[3]?.titulo,
  );
  comprobar(
    "un panel sin imagen NO se salta: se declara con su motivo",
    paneles.slice(0, 3).every((p) => p.imagen === null && (p.motivoSinImagen ?? "").length > 10),
  );
  comprobar(
    "el panel del vector siempre se puede dibujar: sale del SVG",
    paneles[3]?.imagen !== null,
  );
}

console.log("\n— Los archivos que se escriben son archivos de verdad —");
{
  const img = emblema(60, 48);
  const png = await codificarPng({ data: img.data, width: img.width, height: img.height });
  const vuelta = await decodificarPng(png);
  comprobar(
    "un PNG escrito aquí se vuelve a leer aquí",
    vuelta.width === 60 && vuelta.height === 48,
  );
  let iguales = true;
  for (let i = 0; i < img.data.length; i += 1) if (img.data[i] !== vuelta.data[i]) iguales = false;
  comprobar("y vuelve con exactamente los mismos píxeles: sin pérdida", iguales);

  const listo = await prepararPaqueteVectorial(base);
  const zip = await zipDelPaquete(listo);
  const firma = comoTexto(zip.slice(0, 2));
  comprobar("el zip es un zip", firma === "PK", firma);
  comprobar(
    "el zip mete todo dentro de la carpeta con nombre, no suelto",
    comoTexto(zip).includes(`${listo.paquete.carpeta}/logo.svg`),
  );
  const otra = await zipDelPaquete(listo);
  comprobar(
    "dos zips del mismo paquete salen idénticos: sin la hora adentro",
    zip.length === otra.length && zip.every((b, i) => b === otra[i]),
  );
}

/* ══ EL ARTE QUE ABRE DISEÑO A 3000–4000 % ═══════════════════════════════════
 *
 * A ese zoom cualquier descuido se ve: un lienzo más grande que el logotipo, un
 * margen chueco, un PNG escalado desde 350 px, un halo gris alrededor de cada
 * color. Aquí se mide, sobre los archivos que de verdad van en la carpeta:
 *
 *  · el SVG lleva las curvas del compilador, el marco ceñido a la tinta y el
 *    mismo margen en las cuatro orillas, en milímetros reales;
 *  · el PNG sale del VECTOR, transparente, con la resolución de la regla
 *    (lado largo ≥ 8000 px y ≥ 1200 ppp, tope de memoria) y la declara;
 *  · el PNG y el SVG tienen el mismo marco: mismo centro, mismo margen;
 *  · sin vector, el PNG sale del ráster elegido con Lanczos por pasos, y la
 *    carpeta dice «no vectorial, escalado» antes que nada. */

type Medida = {
  ancho: number;
  alto: number;
  izq: number;
  der: number;
  arriba: number;
  abajo: number;
  transparentes: number;
  opacos: number;
  esquinasVacias: boolean;
  alfasDistintos: number;
};

function medirPng(img: Imagen): Medida {
  const { width: w, height: h, data } = img;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let transparentes = 0;
  let opacos = 0;
  const alfas = new Set<number>();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = data[(y * w + x) * 4 + 3] ?? 0;
      if (a === 0) {
        transparentes += 1;
        continue;
      }
      if (a === 255) opacos += 1;
      else alfas.add(a);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  const alfa = (x: number, y: number) => data[(y * w + x) * 4 + 3] ?? 255;
  return {
    ancho: w,
    alto: h,
    izq: x0,
    der: w - 1 - x1,
    arriba: y0,
    abajo: h - 1 - y1,
    transparentes,
    opacos,
    esquinasVacias:
      alfa(0, 0) === 0 && alfa(w - 1, 0) === 0 && alfa(0, h - 1) === 0 && alfa(w - 1, h - 1) === 0,
    alfasDistintos: alfas.size,
  };
}

/** Centrado ±1 % y margen parejo ±1 %: lo que pidió Diseño, medido. */
function comprobarEncuadre(nombre: string, m: Medida) {
  const cx = (m.izq + (m.ancho - 1 - m.der)) / 2;
  const cy = (m.arriba + (m.alto - 1 - m.abajo)) / 2;
  comprobar(
    `${nombre}: el contenido está centrado ±1 % en los dos ejes`,
    Math.abs(cx - (m.ancho - 1) / 2) <= m.ancho * 0.01 &&
      Math.abs(cy - (m.alto - 1) / 2) <= m.alto * 0.01,
    `centro (${cx.toFixed(1)}, ${cy.toFixed(1)}) en ${m.ancho} × ${m.alto}`,
  );
  comprobar(
    `${nombre}: el margen es parejo en las cuatro orillas (±1 % del lado largo)`,
    Math.max(m.izq, m.der, m.arriba, m.abajo) - Math.min(m.izq, m.der, m.arriba, m.abajo) <=
      Math.max(m.ancho, m.alto) * 0.01,
    `izq ${m.izq} · der ${m.der} · arriba ${m.arriba} · abajo ${m.abajo} px`,
  );
}

const hexARgb = (hex: string): Color => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** La distancia de un color al segmento entre dos colores de la paleta: una
 *  orilla legítima es la mezcla de dos capas, nunca un color oscurecido. */
function distanciaALaPaleta(c: Color, paleta: readonly Color[]): number {
  let mejor = Number.POSITIVE_INFINITY;
  for (const a of paleta) {
    for (const b of paleta) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const largo = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      const t =
        largo === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1] + (c[2] - a[2]) * d[2]) / largo,
              ),
            );
      mejor = Math.min(
        mejor,
        Math.hypot(c[0] - a[0] - t * d[0], c[1] - a[1] - t * d[1], c[2] - a[2] - t * d[2]),
      );
    }
  }
  return mejor;
}

/** El emblema sobre transparente y CORRIDO del centro: centrarlo es trabajo
 *  del paquete, no del recorte. */
function emblemaCorrido(ancho: number, alto: number, dx: number, dy: number): Imagen {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      const r = Math.hypot(x - 150 - dx, y - 100 - dy);
      let c: Color | null = null;
      if (r < 80) c = AZUL;
      if (r < 52) c = ORO;
      if (y - dy >= 200 && y - dy < 224 && x - dx >= 60 && x - dx < 240) c = ROJO;
      if (!c) continue;
      const i = (y * ancho + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  }
  return { data, width: ancho, height: alto };
}

const t0Entregable = performance.now();
const entregado = await prepararPaqueteVectorial({
  ...base,
  original: { nombre: "original.png", bytes: await codificarPng(emblema(40, 40)) },
});
const msEntregado = Math.round(performance.now() - t0Entregable);
const deLaCarpeta = (n: string) => entregado.contenidos.find((c) => c.nombre === n)?.bytes;
const svgEntregado = new TextDecoder().decode(deLaCarpeta("logo.svg"));
const eSvg = entregado.paquete.entregables?.svg ?? null;
const ePng = entregado.paquete.entregables?.png ?? null;

console.log("\n— El SVG: curvas, marco ceñido a la tinta y margen parejo en mm —");
{
  comprobar(
    "las curvas del compilador llegan al archivo empaquetado (`curvas: true`)",
    / C -?\d/.test(svgEntregado) && (eSvg?.cubicas ?? 0) > 0,
    `${eSvg?.cubicas ?? 0} cúbicas, ${eSvg?.rectas ?? 0} rectas`,
  );
  const dsCompilador = (arte.vector.svg.match(/\sd="[^"]*"/g) ?? []).join("|");
  const dsCarpeta = (svgEntregado.match(/\sd="[^"]*"/g) ?? []).join("|");
  comprobar(
    "el encuadre no toca un solo nodo: los trazados son byte a byte los del compilador",
    dsCompilador.length > 0 && dsCompilador === dsCarpeta,
  );
  comprobar("sin `transform` ni imágenes incrustadas", !/transform=|<image/.test(svgEntregado));

  /* La caja de la tinta, medida aparte y a lo bruto: 2000 puntos por cúbica. */
  const lectura = leerSvg(arte.vector.svg);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const f of lectura.figuras) {
    for (const a of f.trazos) {
      for (const p of aplanarLeido(a, { muestras: 2000 })) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    }
  }
  const vb = viewBoxDe(svgEntregado) ?? [0, 0, 0, 0];
  const s = lectura.escala;
  const tol = 0.005;
  comprobar(
    `el viewBox es la caja de la tinta más ${MARGEN_MM} mm en cada orilla (±${tol} mm)`,
    Math.abs(vb[0] - (x0 - MARGEN_MM) / s) <= tol &&
      Math.abs(vb[1] - (y0 - MARGEN_MM) / s) <= tol &&
      Math.abs(vb[2] - (x1 - x0 + 2 * MARGEN_MM) / s) <= tol &&
      Math.abs(vb[3] - (y1 - y0 + 2 * MARGEN_MM) / s) <= tol,
    `viewBox ${vb.join(" ")}`,
  );
  const empaquetado = leerSvg(svgEntregado);
  comprobar(
    "width/height en mm = viewBox × escala: el archivo se abre a su tamaño real",
    Math.abs(empaquetado.anchoMm - vb[2] * s) < 0.002 &&
      Math.abs(empaquetado.altoMm - vb[3] * s) < 0.002,
    `${empaquetado.anchoMm} × ${empaquetado.altoMm} mm`,
  );
  comprobar(
    "la tinta mide lo que decidió el ajuste (±0.1 mm): el marco no reescala",
    Math.abs((eSvg?.arteAnchoMm ?? 0) - arte.vector.anchoMm) <= 0.1 &&
      Math.abs((eSvg?.arteAltoMm ?? 0) - arte.vector.altoMm) <= 0.1,
    `tinta ${eSvg?.arteAnchoMm} × ${eSvg?.arteAltoMm} mm · ajuste ${arte.vector.anchoMm} × ${arte.vector.altoMm} mm`,
  );
  comprobar(
    "el SVG declara su propio margen y la medida del arte",
    svgEntregado.includes(`data-margen-mm="${MARGEN_MM}"`) &&
      svgEntregado.includes("data-arte-ancho-mm="),
  );
  const pagina = new PaginaPdf(empaquetado.anchoMm, empaquetado.altoMm).figuras(
    empaquetado,
    0,
    0,
    1,
  );
  comprobar(
    "logo.pdf dibuja las curvas con el operador `c` del PDF, no con polígonos",
    /\sc$/m.test(pagina.contenido()),
  );
}

console.log("\n— La medida del ajuste manda: width/height del SVG, no el viewBox —");
{
  /* `AjusteDelBordado` cambia width/height y deja el viewBox. El paquete tiene
   * que medir lo que dice la raíz. */
  const ancho = Number((arte.vector.anchoMm * 0.75).toFixed(1));
  const alto = Number((arte.vector.altoMm * 0.75).toFixed(1));
  const ajustado = arte.vector.svg.replace(
    /width="[\d.]+mm" height="[\d.]+mm"/,
    `width="${ancho}mm" height="${alto}mm"`,
  );
  const e = encuadrarSvg(ajustado, { anchoMm: ancho, altoMm: alto });
  comprobar(
    "la tinta sale a la medida del ajuste y el margen sigue en 2 mm reales",
    !!e &&
      Math.abs(e.arteAnchoMm - ancho) <= 0.1 &&
      Math.abs(e.anchoMm - (e.arteAnchoMm + 2 * MARGEN_MM)) < 0.01,
    e ? `${e.arteAnchoMm} × ${e.arteAltoMm} mm de tinta en ${e.anchoMm} × ${e.altoMm} mm` : "",
  );
  const chueco = arte.vector.svg.replace(
    /width="[\d.]+mm" height="[\d.]+mm"/,
    `width="${ancho}mm" height="${(alto * 1.3).toFixed(1)}mm"`,
  );
  comprobar(
    "una medida sin la proporción del vector se AVISA y sube a pendientes; no se estira",
    leerSvg(chueco).avisos.length === 1 &&
      pendientesDelPaquete({
        ...base,
        arte: { ...arte, vector: { ...arte.vector, svg: chueco } },
      }).some((p) => p.includes("no tiene la proporción del vector")),
  );
}

console.log("\n— La regla de resolución, medible —");
{
  const pecho = planearResolucion(84, 80);
  comprobar(
    "pecho (84 × 80 mm con margen): lado largo ≥ 8000 px y ≥ 1200 ppp",
    Math.max(pecho.anchoPx, pecho.altoPx) >= LADO_LARGO_MINIMO_PX && pecho.ppp >= PPP_MINIMO,
    `${pecho.anchoPx} × ${pecho.altoPx} px · ${pecho.ppp.toFixed(0)} ppp`,
  );
  const espalda = planearResolucion(254, 44);
  comprobar(
    "espalda ancha (254 × 44 mm): manda el mínimo de 1200 ppp, no los 8000 px",
    Math.abs(espalda.ppp - PPP_MINIMO) < 1 && espalda.anchoPx > LADO_LARGO_MINIMO_PX,
    `${espalda.anchoPx} × ${espalda.altoPx} px · ${espalda.ppp.toFixed(0)} ppp`,
  );
  const enorme = planearResolucion(304, 304);
  comprobar(
    `enorme (304 × 304 mm): el tope de ${TOPE_MEGAPIXELES_VECTOR} MP manda y se DECLARA`,
    (enorme.anchoPx * enorme.altoPx) / 1e6 <= TOPE_MEGAPIXELES_VECTOR + 0.1 &&
      enorme.topeAplicado &&
      enorme.ppp < PPP_MINIMO,
    `${enorme.anchoPx} × ${enorme.altoPx} px · ${enorme.ppp.toFixed(0)} ppp`,
  );
}

console.log("\n— El PNG sale del vector: transparente, centrado y a la resolución declarada —");
{
  const bytes = deLaCarpeta("logo-planos.png");
  comprobar("logo-planos.png va en la carpeta", !!bytes && bytes.length > 0);
  if (bytes && ePng && eSvg) {
    const meta = metadatosDePng(bytes);
    comprobar(
      "el manifiesto declara los píxeles que de verdad trae el archivo",
      meta.ancho === ePng.anchoPx && meta.alto === ePng.altoPx,
      `${meta.ancho} × ${meta.alto} px`,
    );
    comprobar("RGBA de 8 bits (tipo de color 6), con canal alfa", meta.tipoColor === 6);
    comprobar(
      "cumple la regla: lado largo ≥ 8000 px y ≥ 1200 ppp",
      Math.max(meta.ancho, meta.alto) >= LADO_LARGO_MINIMO_PX && (ePng.ppp ?? 0) >= PPP_MINIMO,
      `${Math.max(meta.ancho, meta.alto)} px · ${ePng.ppp} ppp`,
    );
    comprobar(
      "los ppp declarados son los reales: px ÷ (mm ÷ 25.4)",
      Math.abs((ePng.ppp ?? 0) - meta.ancho / ((ePng.anchoMm ?? 1) / 25.4)) < 0.5,
    );
    comprobar(
      "el PNG trae `pHYs`: se importa a tamaño real, no a 72 ppp",
      meta.pxPorMm !== null && Math.abs(meta.pxPorMm - (ePng.pxPorMm ?? 0)) < 0.01,
      `${meta.pxPorMm} px/mm`,
    );
    comprobar("sale del vector y lo dice", ePng.origen === "vector" && ePng.escalado === null);
    comprobar(
      "mide en mm lo mismo que el SVG: mismo marco",
      Math.abs((ePng.anchoMm ?? 0) - eSvg.anchoMm) < 0.01 &&
        Math.abs((ePng.altoMm ?? 0) - eSvg.altoMm) < 0.01,
      `${ePng.anchoMm} × ${ePng.altoMm} mm`,
    );
    comprobar(
      "la proporción del PNG es la del viewBox (±0.1 %)",
      Math.abs(meta.ancho / meta.alto - eSvg.viewBox[2] / eSvg.viewBox[3]) /
        (eSvg.viewBox[2] / eSvg.viewBox[3]) <
        0.001,
    );

    const img = await decodificarPng(bytes);
    const m = medirPng(img);
    comprobar("las cuatro esquinas son transparentes", m.esquinasVacias);
    comprobar(
      "hay fondo transparente y hay tinta opaca",
      m.transparentes > 0 && m.opacos > 0,
      `${((m.transparentes / (m.ancho * m.alto)) * 100).toFixed(1)} % transparente`,
    );
    comprobarEncuadre("PNG del vector", m);
    const margenPx = MARGEN_MM * (ePng.pxPorMm ?? 0);
    comprobar(
      `el margen en píxeles es ${MARGEN_MM} mm × px/mm (±2 px)`,
      [m.izq, m.der, m.arriba, m.abajo].every((v) => Math.abs(v - margenPx) <= 2),
      `${margenPx.toFixed(1)} px esperados`,
    );
    const tintaMm = (m.ancho - m.izq - m.der) / (ePng.pxPorMm ?? 1);
    comprobar(
      "la tinta del PNG mide lo que la del SVG (±0.03 mm)",
      Math.abs(tintaMm - eSvg.arteAnchoMm) <= 0.03,
      `${tintaMm.toFixed(3)} mm contra ${eSvg.arteAnchoMm} mm`,
    );

    /* SIN HALO. Una orilla a medio cubrir sobre transparente conserva su
     * color: con el alfa mal compuesto, el color se va hacia el negro. */
    const paleta = arte.vector.capas.map((c) => hexARgb(c.hex));
    let orillas = 0;
    let sucias = 0;
    for (let p = 0; p < img.width * img.height; p += 97) {
      const a = img.data[p * 4 + 3] ?? 0;
      if (a === 0 || a === 255) continue;
      orillas += 1;
      const c: Color = [img.data[p * 4] ?? 0, img.data[p * 4 + 1] ?? 0, img.data[p * 4 + 2] ?? 0];
      if (distanciaALaPaleta(c, paleta) > 12) sucias += 1;
    }
    comprobar(
      "las orillas son antialias de verdad y sin halo oscuro",
      orillas > 20 && sucias === 0,
      `${orillas} orillas muestreadas, ${sucias} fuera de la paleta`,
    );
    console.log(
      `  info  PNG del vector: ${meta.ancho} × ${meta.alto} px (${((meta.ancho * meta.alto) / 1e6).toFixed(1)} MP) · ` +
        `${ePng.ppp} ppp · ${(bytes.length / 1024).toFixed(0)} KB · render ${entregado.msPng ?? "?"} ms · paquete ${msEntregado} ms`,
    );
  }
}

console.log("\n— El manifiesto y la hoja lo dicen —");
{
  comprobar(
    "ficha-logotipo.json trae los entregables: marco, margen, px y ppp",
    !!eSvg && !!ePng && typeof ePng.ppp === "number" && eSvg.margenMm === MARGEN_MM,
  );
  const json = new TextDecoder().decode(deLaCarpeta("ficha-logotipo.json"));
  comprobar(
    "el JSON trae los entregables, sin el PNG en base64 ni el tiempo de render",
    json.includes('"entregables"') && json.length < 200_000 && !json.includes('"ms"'),
    `${(json.length / 1024).toFixed(0)} KB`,
  );
  const bloque = bloquesDeLaHoja(entregado.paquete).find((b) => b.id === "entregables");
  comprobar(
    "la hoja de arte imprime los px, los ppp y el margen",
    !!bloque &&
      bloque.renglones.some((r) => r.includes("ppp") && r.includes(" px")) &&
      bloque.renglones.some((r) => r.includes(`margen de ${MARGEN_MM} mm`)),
    bloque?.renglones[1],
  );
}

console.log("\n— Sin vector: Lanczos por pasos, centrado, y «no vectorial, escalado» primero —");
{
  const recorte = emblemaCorrido(360, 300, -20, -15);
  const eleccion: EleccionDelArte = {
    arte: "recorte-original",
    confianzaDelVector: 0.41,
    veredictoDelVector: null,
    vectorRechazado: true,
    png: comoDataUrl(await codificarPng(recorte), "image/png"),
    declaracion: declaracionDelArte("recorte-original", 0.41),
    en: "2026-09-25T10:00:00.000Z",
  };
  const t1 = performance.now();
  const sin = await prepararPaqueteSinVectorEscalado({ ficha: FICHA, eleccion, cliente: CLIENTE });
  const msSin = Math.round(performance.now() - t1);
  const p = sin.paquete;
  comprobar("la carpeta lo dice en el nombre", p.carpeta.endsWith(SUFIJO_NO_VECTORIAL), p.carpeta);
  comprobar(
    "no hay logo.svg ni logo.pdf: no se finge un vector",
    !p.archivos.includes("logo.svg") &&
      !p.archivos.includes("logo.pdf") &&
      p.entregables.svg === null,
    p.archivos.join(", "),
  );
  comprobar(
    "la declaración del portal es el PRIMER pendiente, y la del escalado va enseguida",
    p.pendientes[0] === eleccion.declaracion && p.pendientes[1] === DECLARACION_NO_VECTORIAL,
  );
  const bytes = sin.contenidos.find((c) => c.nombre === ARCHIVO_PNG_RASTER)?.bytes;
  const e = p.entregables.png;
  comprobar(`${ARCHIVO_PNG_RASTER} va en la carpeta`, !!bytes && !!e);
  if (bytes && e) {
    const meta = metadatosDePng(bytes);
    comprobar(
      "el manifiesto lo declara «raster-escalado», con el método",
      e.origen === "raster-escalado" && /Lanczos/.test(e.escalado ?? ""),
      e.escalado ?? "",
    );
    comprobar(
      `respeta el tope de ${TOPE_MEGAPIXELES_RASTER} MP del ráster`,
      (meta.ancho * meta.alto) / 1e6 <= TOPE_MEGAPIXELES_RASTER + 0.05,
      `${meta.ancho} × ${meta.alto} px`,
    );
    comprobar(
      "con la medida de la ficha declara ppp y trae pHYs",
      e.ppp !== null && meta.pxPorMm !== null && Math.abs(meta.pxPorMm - (e.pxPorMm ?? 0)) < 0.01,
      `${e.ppp} ppp`,
    );
    const img = await decodificarPng(bytes);
    const m = medirPng(img);
    comprobar("las esquinas son transparentes", m.esquinasVacias);
    comprobarEncuadre("PNG escalado", m);
    const anchoArte = (m.ancho - m.izq - m.der) / (e.pxPorMm ?? 1);
    const altoArte = (m.alto - m.arriba - m.abajo) / (e.pxPorMm ?? 1);
    const deLaFicha = medidaDeLaFicha(FICHA);
    const anchoFicha = deLaFicha?.anchoMm ?? 0;
    const altoFicha = deLaFicha?.altoMm ?? 0;
    comprobar(
      "el arte cabe en la medida de la ficha sin deformarse y toca un lado (±0.5 mm)",
      anchoArte <= anchoFicha + 0.5 &&
        altoArte <= altoFicha + 0.5 &&
        (Math.abs(anchoArte - anchoFicha) <= 0.5 || Math.abs(altoArte - altoFicha) <= 0.5),
      `${anchoArte.toFixed(1)} × ${altoArte.toFixed(1)} mm en ${anchoFicha} × ${altoFicha} mm`,
    );
    comprobar(
      "NO es vecino más cercano: la orilla tiene decenas de alfas intermedios",
      m.alfasDistintos > 50,
      `${m.alfasDistintos} valores de alfa entre 1 y 254`,
    );
    console.log(
      `  info  PNG escalado: ${meta.ancho} × ${meta.alto} px · ${e.ppp} ppp · ${(bytes.length / 1024).toFixed(0)} KB · ` +
        `render ${sin.msPng ?? "?"} ms · paquete ${msSin} ms`,
    );
  }
  const json = JSON.parse(
    new TextDecoder().decode(sin.contenidos.find((c) => c.nombre === "ficha-logotipo.json")?.bytes),
  ) as { vectorial: boolean; eleccion: { png: string | null } };
  comprobar(
    "el JSON dice `vectorial: false` y no duplica el PNG en base64",
    json.vectorial === false && json.eleccion.png === ARCHIVO_PNG_RASTER,
  );
  /* Sin medida en la ficha, no hay ppp que declarar, y el tope se respeta. */
  const sinMedida = await prepararPaqueteSinVectorEscalado({
    ficha: { ...FICHA, posiciones: [], tamano: { ...FICHA.tamano, ancho: null, alto: null } },
    eleccion,
    cliente: CLIENTE,
  });
  const eSinMedida = sinMedida.paquete.entregables.png;
  comprobar(
    "sin medida en la ficha: ppp en null, tope respetado y el pendiente lo dice",
    !!eSinMedida &&
      eSinMedida.ppp === null &&
      (eSinMedida.anchoPx * eSinMedida.altoPx) / 1e6 <= TOPE_MEGAPIXELES_RASTER &&
      sinMedida.paquete.pendientes.some((x) => x.includes("no declara ppp")),
    eSinMedida ? `${eSinMedida.anchoPx} × ${eSinMedida.altoPx} px` : "",
  );
  const zipSin = await zipDelPaquete(sin);
  comprobar("la carpeta sin vector también sale en zip", comoTexto(zipSin.slice(0, 2)) === "PK");

  /* Lanczos contra vecino más cercano, en chico: un borde duro agrandado ×8
   * por pasos deja niveles intermedios; el vecino no deja ninguno. */
  const duro: Imagen = { data: new Uint8ClampedArray(8 * 8 * 4), width: 8, height: 8 };
  for (let i = 0; i < 64; i += 1) {
    duro.data[i * 4] = 200;
    duro.data[i * 4 + 3] = i % 8 < 4 ? 255 : 0;
  }
  const grande = escalarLanczosPorPasos(duro, 64, 64);
  const niveles = new Set<number>();
  for (let x = 0; x < 64; x += 1) niveles.add(grande.data[(32 * 64 + x) * 4 + 3] ?? 0);
  comprobar(
    "Lanczos por pasos: un borde duro de 8 px sale suave a 64 px",
    grande.width === 64 && grande.height === 64 && niveles.size > 6,
    `${niveles.size} niveles de alfa en un renglón`,
  );
}

/* ═══ LAS DOS SALIDAS: el JPG del ERP y el PNG + SVG de Diseño ═══════════════
 *
 *  · Las dos salen DEL VECTOR cuando el vector pasó la compuerta (`salidas.ts`).
 *  · PNG de Diseño: transparente, colores planos exactos (los hilos), margen
 *    parejo, ≥ 600 ppp y ≥ 4000 px (la regla del módulo es más alta: 1200 ppp
 *    y 8000 px, `entregable.ts`).
 *  · JPG del ERP: 350 px de lado mayor, opaco, blanco, margen parejo, sin halo.
 *  · A 2500 % de zoom el PNG no se pixela más que el vector, o se dice que la
 *    fuente para zoom es el SVG.
 *  · Si el vector no es fiel, la fuente para Diseño es el original. */
{
  const conLetra = () => {
    const ancho = 300;
    const alto = 240;
    const data = new Uint8ClampedArray(ancho * alto * 4).fill(255);
    const pintar = (x: number, y: number, c: Color) => {
      const i = (y * ancho + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
    };
    for (let y = 0; y < alto; y += 1) {
      for (let x = 0; x < ancho; x += 1) {
        const r = Math.hypot(x - 150, y - 100);
        if (r < 80) pintar(x, y, AZUL);
        if (r < 52) pintar(x, y, ORO);
        const enT =
          (y >= 70 && y < 84 && x >= 125 && x < 175) || (y >= 84 && y < 135 && x >= 143 && x < 157);
        if (enT) pintar(x, y, AZUL);
      }
    }
    for (let y = 200; y < 224; y += 1) for (let x = 60; x < 240; x += 1) pintar(x, y, ROJO);
    return { data, width: ancho, height: alto };
  };
  const crudo = arteDesdeCompilado(
    compilarVector(conLetra(), { posicion: null, quitarFondo: true }),
    {
      sha256Original: "b".repeat(64),
      codigoLogotipo: "25377",
      deteccion: arte.deteccion,
      fondo: arte.fondo,
      version: "compilador-arte/1.0.0",
    },
  );
  if (!crudo) throw new Error("el compilador no entregó el vector con letra");
  const FIEL: ArteVectorial = {
    ...crudo,
    fidelidad: { ...crudo.fidelidad, veredicto: "fiel", motivo: "Medido en la prueba." },
  };
  const hilos = FIEL.vector.capas.map((c) => c.hex.toLowerCase());
  const hex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const original = { nombre: "original.png", bytes: await codificarPng(emblema(40, 40)) };
  const t0 = performance.now();
  const listo = await prepararPaqueteVectorial({ ...base, arte: FIEL, original });
  const msPaquete = Math.round(performance.now() - t0);
  const deAqui = (n: string) => listo.contenidos.find((c) => c.nombre === n)?.bytes;
  const svg = new TextDecoder().decode(deAqui("logo.svg"));
  const pngBytes = deAqui("logo-planos.png");
  const e = listo.paquete.entregables;

  console.log("\n— Salida a Diseño · el PNG sale del vector, transparente, colores planos —");
  comprobar("hay PNG y declara que salió del vector", !!pngBytes && e?.png?.origen === "vector");
  comprobar("la fuente para Diseño es el vector (compuerta: fiel)", e?.fuente?.fuente === "vector");
  const ppp = e?.png?.ppp ?? 0;
  const mayor = Math.max(e?.png?.anchoPx ?? 0, e?.png?.altoPx ?? 0);
  comprobar(
    "≥ 600 ppp a la medida real y ≥ 4000 px de lado mayor",
    ppp >= 600 && mayor >= 4000,
    `${e?.png?.anchoPx} × ${e?.png?.altoPx} px, ${ppp} ppp, ${e?.png?.anchoMm} × ${e?.png?.altoMm} mm · paquete en ${msPaquete} ms`,
  );
  const img = await decodificarPng(pngBytes ?? new Uint8Array());
  let transparentes = 0;
  let parciales = 0;
  const opacos = new Map<string, number>();
  let x0 = img.width;
  let y0 = img.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const i = (y * img.width + x) * 4;
      const a = img.data[i + 3] ?? 0;
      if (a === 0) {
        transparentes += 1;
        continue;
      }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (a === 255) {
        const h = hex(img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0);
        opacos.set(h, (opacos.get(h) ?? 0) + 1);
      } else parciales += 1;
    }
  }
  const total = img.width * img.height;
  comprobar(
    "fondo transparente",
    transparentes > 0,
    `${((100 * transparentes) / total).toFixed(1)} % con alfa 0`,
  );
  const ajenos = [...opacos.keys()].filter((h) => !hilos.includes(h));
  const pixAjenos = ajenos.reduce((s, h) => s + (opacos.get(h) ?? 0), 0);
  comprobar(
    "los píxeles opacos son los colores de las capas: ≤ hilos + costura de antialias",
    pixAjenos / total < 0.001,
    `${hilos.length} capas (${hilos.join(" ")}); opacos distintos ${opacos.size}, ajenos ${ajenos.length} (${pixAjenos} px, ${((100 * pixAjenos) / total).toFixed(3)} %)`,
  );
  comprobar(
    "el antialias vive sólo en la orilla: < 2 % de píxeles parciales",
    parciales / total < 0.02,
    `${parciales} parciales (${((100 * parciales) / total).toFixed(2)} %)`,
  );
  const m = [x0, img.width - 1 - x1, y0, img.height - 1 - y1];
  const esperadoPx = (e?.png?.pxPorMm ?? 0) * (e?.png?.margenMm ?? 0);
  comprobar(
    "margen parejo en las cuatro orillas (±2 px) y del tamaño declarado",
    Math.max(...m) - Math.min(...m) <= 2 && Math.abs(Math.min(...m) - esperadoPx) <= 2,
    `izq ${m[0]} der ${m[1]} arr ${m[2]} abj ${m[3]} px · declarado ${esperadoPx.toFixed(1)} px`,
  );

  console.log("\n— Salida a Diseño · el SVG técnico, limpio —");
  const paths = (svg.match(/<path\b/g) ?? []).length;
  comprobar(
    "relleno par-impar",
    paths > 0 && /fill-rule="evenodd"/.test(svg),
    `${paths} paths, ${(svg.match(/fill-rule="evenodd"/g) ?? []).length} con evenodd`,
  );
  comprobar(
    "sin capas de antialias: sin trazos, opacidades, filtros, degradados ni bitmaps",
    !/stroke=|opacity=|<filter|Gradient|<image|transform=/.test(svg),
  );
  comprobar(
    "sin metadatos de terceros (inkscape, sodipodi, adobe, <metadata>, comentarios)",
    !/inkscape|sodipodi|adobe|illustrator|<metadata|<!--/i.test(svg),
  );
  const ds = (svg.match(/\sd="([^"]*)"/g) ?? []).map((s) => s.slice(4, -1)).join(" ");
  comprobar(
    "los trazados sólo usan M, L, C, Z absolutos",
    ds.length > 0 && !/[HVSQTAmlhvcsqtaz]/.test(ds),
  );
  const colores = new Set(
    (svg.match(/fill="(#[0-9a-fA-F]{6})"/g) ?? []).map((s) => s.slice(6, 13).toLowerCase()),
  );
  comprobar(
    "cada capa es un color plano exacto de la paleta",
    colores.size > 0 && [...colores].every((c) => hilos.includes(c)),
    [...colores].join(" "),
  );

  console.log("\n— Salida al ERP · 350 px, opaco, desde el vector, margen parejo, sin halo —");
  const erp = rgbaDelErpDesdeVector(FIEL.vector.svg);
  comprobar("el JPG del ERP se pinta desde el vector", erp !== null);
  if (erp) {
    const { width: w, height: h, data } = erp.imagen;
    comprobar(
      `lado mayor exacto de ${LADO_DEL_ARCHIVO_DEL_ERP} px`,
      Math.max(w, h) === LADO_DEL_ARCHIVO_DEL_ERP,
      `${w} × ${h} px a ${erp.pxPorMm.toFixed(2)} px/mm`,
    );
    const med = medidaParaElErp(w, h);
    comprobar(
      "`medidaParaElErp` no lo cambia: `validarAlta` lo acepta",
      med.ancho === w && med.alto === h,
    );
    const pal: Color[] = hilos.map((c) => [
      parseInt(c.slice(1, 3), 16),
      parseInt(c.slice(3, 5), 16),
      parseInt(c.slice(5, 7), 16),
    ]);
    const B: Color = [255, 255, 255];
    const segs: [Color, Color][] = [];
    for (const a of pal) segs.push([B, a]);
    for (const a of pal) for (const b of pal) if (a !== b) segs.push([a, b]);
    const aSegmento = (p: Color, a: Color, b: Color) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
      const l = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l));
      return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
    };
    let opaco = true;
    let halo = 0;
    let ex0 = w;
    let ey0 = h;
    let ex1 = -1;
    let ey1 = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (data[i + 3] !== 255) opaco = false;
        const p: Color = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
        if (p[0] === 255 && p[1] === 255 && p[2] === 255) continue;
        if (x < ex0) ex0 = x;
        if (x > ex1) ex1 = x;
        if (y < ey0) ey0 = y;
        if (y > ey1) ey1 = y;
        /* Blanco, un hilo, o la mezcla de a lo más dos hilos con el blanco (la
         * orilla donde dos capas y el fondo caen en el mismo píxel). */
        let dmin = Math.min(...segs.map(([a, b]) => aSegmento(p, a, b)));
        for (let ia = 0; ia < pal.length && dmin > 12; ia += 1) {
          for (let ib = ia + 1; ib < pal.length && dmin > 12; ib += 1) {
            const A = pal[ia] as Color;
            const Bb = pal[ib] as Color;
            for (let u = 0; u <= 1.0001 && dmin > 12; u += 0.05) {
              for (let v = 0; u + v <= 1.0001 && dmin > 12; v += 0.05) {
                const q = [0, 1, 2].map((k) => u * A[k] + v * Bb[k] + (1 - u - v) * 255);
                dmin = Math.min(dmin, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
              }
            }
          }
        }
        if (dmin > 12) halo += 1;
      }
    }
    comprobar("opaco: alfa 255 en todo el archivo, fondo blanco", opaco);
    const em = [ex0, w - 1 - ex1, ey0, h - 1 - ey1];
    comprobar(
      `margen parejo (±1 px) y ≥ ${MARGEN_DEL_ERP_PX - 1} px: la tinta no se corta ni se corre`,
      Math.abs((em[0] ?? 0) - (em[1] ?? 0)) <= 1 &&
        Math.abs((em[2] ?? 0) - (em[3] ?? 0)) <= 1 &&
        Math.min(...em) >= MARGEN_DEL_ERP_PX - 1,
      `izq ${em[0]} der ${em[1]} arr ${em[2]} abj ${em[3]} px`,
    );
    comprobar(
      "sin halo: todo píxel es blanco, un hilo o la mezcla de hilos con blanco (±12 RGB)",
      halo === 0,
      `${halo} px fuera de la mezcla`,
    );
  }

  console.log("\n— La compuerta · un vector no fiel no se entrega como bueno —");
  const revisar = await prepararPaqueteVectorial({ ...base, arte: crudo, original });
  comprobar(
    "fuente = original cuando la compuerta dice «revisar»",
    revisar.paquete.entregables?.fuente?.fuente === "original",
  );
  comprobar(
    "y es el PRIMER pendiente, nombrando el original",
    (revisar.paquete.pendientes[0] ?? "").startsWith(
      "FUENTE PARA DISEÑO: EL ORIGINAL (original.png)",
    ),
    (revisar.paquete.pendientes[0] ?? "").slice(0, 80),
  );
  comprobar(
    "el original va en la carpeta, intacto",
    revisar.contenidos.some((c) => c.nombre === "original.png" && c.bytes === original.bytes),
  );
  comprobar(
    "el JPG del ERP tampoco sale de un vector no fiel",
    fuenteDelArte(crudo.fidelidad).fuente === "original",
  );
  comprobar(
    "un vector traído por el cliente (no-aplica) sí es fuente",
    fuenteDelArte({ ...crudo.fidelidad, veredicto: "no-aplica" }).fuente === "vector",
  );

  console.log("\n— Zoom extremo · PNG ampliado contra el SVG, ventana 256 × 256 del borde —");
  const z = pruebaDeZoom(svg, 2500);
  comprobar(
    "pecho (8 cm) a 2500 %: el PNG no se pixela más que el vector",
    z.aguanta,
    `PNG ${z.pxPngPorMm} px/mm vs pantalla ${z.pxPantallaPorMm} px/mm → ${z.pantallaPorPixelPng} px de pantalla por px; error en orilla ${z.errorEnOrilla} (máx ${z.errorMaximo}, ${z.pixelesDeOrilla} px)`,
  );
  const z4 = pruebaDeZoom(svg, 4000);
  console.log(
    `   info  pecho a 4000 %: ${z4.pantallaPorPixelPng} px de pantalla por px, error ${z4.errorEnOrilla} → ${z4.aguanta ? "el PNG aguanta" : "el SVG es la fuente"}`,
  );
  const grande = svg.replace(
    /width="([\d.]+)mm" height="([\d.]+)mm"/,
    (_s, a: string, b: string) => `width="${Number(a) * 4}mm" height="${Number(b) * 4}mm"`,
  );
  const lg = leerSvg(grande);
  const plan = planearResolucion(lg.anchoMm, lg.altoMm);
  const zg = pruebaDeZoom(grande, 2500);
  comprobar(
    "espalda (×4) a 2500 %: el PNG topado a 64 MP ya no aguanta y la prueba lo detecta",
    !zg.aguanta && plan.topeAplicado,
    `${plan.anchoPx} × ${plan.altoPx} px (${plan.ppp.toFixed(0)} ppp) → ${zg.pantallaPorPixelPng} px de pantalla por px, error ${zg.errorEnOrilla}: EL SVG ES LA FUENTE PARA ZOOM`,
  );
}

/* ── EL PAQUETE PARA DISEÑO (2026-10-04) · el arte es el RECORTE ──────────
 *
 * «El vectorizado no nos sirve» (Diego). Lo que sale a Diseño por la puerta de
 * la pantalla (`prepararPaquete` y `prepararPaqueteSinVector`) ya no es la
 * carpeta del vector: es el original, el recorte nativo, el limpio, los
 * colores planos del ráster, la ficha y la hoja; el vector sólo si es «fiel»,
 * aparte. Las secciones de arriba siguen protegiendo los derivados del vector
 * con `prepararPaqueteVectorial`, que ya no sale a Diseño. */
{
  console.log("\n— Paquete para Diseño · el arte es el recorte, no el vector —");
  const recorteImg = emblema(120, 90);
  const recorteUrl = comoDataUrl(await codificarPng(recorteImg), "image/png");
  const limpioUrl = comoDataUrl(await codificarPng(emblema(120, 90)), "image/png");
  const conHilos: FichaLogotipo = {
    ...FICHA,
    mapaHilos: [
      {
        area: "rojo",
        hiloClave: "1018",
        hiloNombre: "FOXY RED",
        hiloRgb: "#C81414",
        origen: "manual",
        confianza: null,
      },
      {
        area: "negro",
        hiloClave: "1000",
        hiloNombre: "NEGRO",
        hiloRgb: "#111111",
        origen: "manual",
        confianza: null,
      },
    ],
  };
  const originalPng = { nombre: "original.png", bytes: await codificarPng(emblema(40, 40)) };
  const noFiel: ArteVectorial = {
    ...arte,
    fidelidad: { ...arte.fidelidad, veredicto: "revisar", motivo: "IoU bajo." },
  };
  const listo = await prepararPaquete({
    ficha: conHilos,
    arte: noFiel,
    cliente: CLIENTE,
    original: originalPng,
    recorte: recorteUrl,
    limpio: limpioUrl,
  });
  const nombres = listo.contenidos.map((c) => c.nombre);
  const json = JSON.parse(
    new TextDecoder().decode(
      listo.contenidos.find((c) => c.nombre === "ficha-logotipo.json")?.bytes,
    ),
  ) as Record<string, unknown>;
  comprobar(
    "en orden: original, logo-recorte, logo-limpio, logo-colores-planos … ficha y hoja al final",
    nombres[0] === "original.png" &&
      nombres[1] === ARCHIVO_RECORTE &&
      nombres[2] === ARCHIVO_LIMPIO &&
      nombres[3] === ARCHIVO_COLORES_PLANOS &&
      nombres.at(-2) === "ficha-logotipo.json" &&
      nombres.at(-1) === "hoja-de-arte.pdf",
    nombres.join(", "),
  );
  comprobar(
    "ya no van logo-planos.png ni logo.svg/pdf/eps en la raíz ni el escalado NO-VECTORIAL",
    !nombres.some((n) => /^logo(-planos)?\.(png|svg|pdf|eps)$|NO-VECTORIAL/.test(n)),
  );
  comprobar(
    "la lista del paquete es lo que trae la carpeta",
    JSON.stringify(listo.paquete.archivos) === JSON.stringify(nombres),
  );
  const rec = await decodificarPng(
    listo.contenidos.find((c) => c.nombre === ARCHIVO_RECORTE)?.bytes ?? new Uint8Array(),
  );
  const metaRec = metadatosDePng(
    listo.contenidos.find((c) => c.nombre === ARCHIVO_RECORTE)?.bytes ?? new Uint8Array(),
  );
  comprobar(
    "logo-recorte.png va a resolución NATIVA: mismos px que el recorte, sin agrandar",
    rec.width === recorteImg.width && rec.height === recorteImg.height,
    `${rec.width} × ${rec.height} px`,
  );
  comprobar(
    "y declara su tamaño real en pHYs con la medida del ajuste (80 mm de ancho)",
    metaRec.pxPorMm != null && Math.abs(metaRec.pxPorMm - 120 / 80) < 0.01,
    `${metaRec.pxPorMm} px/mm`,
  );
  comprobar(
    "el nombre de la carpeta lleva la medida del ajuste por posición, no la del vector",
    listo.paquete.carpeta.endsWith("_80x76mm"),
    listo.paquete.carpeta,
  );
  const planos = await decodificarPng(
    listo.contenidos.find((c) => c.nombre === ARCHIVO_COLORES_PLANOS)?.bytes ?? new Uint8Array(),
  );
  const colores = new Set<string>();
  for (let i = 0; i < planos.data.length; i += 4) {
    if ((planos.data[i + 3] ?? 0) > 0) {
      colores.add(`${planos.data[i]},${planos.data[i + 1]},${planos.data[i + 2]}`);
    }
  }
  comprobar(
    "logo-colores-planos.png sale del RÁSTER, del mismo tamaño, sólo con los hilos propuestos",
    planos.width === 120 &&
      [...colores].every((c) => c === "200,20,20" || c === "17,17,17") &&
      colores.size > 0,
    [...colores].join(" | "),
  );
  comprobar(
    "el aviso del limpio va en los pendientes: puede comerse blancos internos",
    listo.paquete.pendientes.includes(AVISO_LIMPIO),
  );
  comprobar(
    "un vector «revisar» NO entra a la carpeta, y se dice",
    !nombres.some((n) => n.startsWith(CARPETA_BORRADOR_VECTORIAL)) &&
      listo.paquete.pendientes.some((p) => /no «fiel»/.test(p)),
  );
  comprobar(
    "la ficha JSON dice qué abrir: «Arte para trazar en Wilcom: logo-recorte.png…»",
    json.instruccion === INSTRUCCION_WILCOM &&
      json.arteParaTrazar === ARCHIVO_RECORTE &&
      /logo-recorte\.png/.test(INSTRUCCION_WILCOM) &&
      /solo un borrador/.test(INSTRUCCION_WILCOM),
  );
  comprobar(
    "la ficha completa sigue en el JSON (nada se recalcula)",
    JSON.stringify(json.ficha) === JSON.stringify(conHilos),
  );

  const fielArte: ArteVectorial = {
    ...arte,
    fidelidad: { ...arte.fidelidad, veredicto: "fiel", motivo: "Medido en la prueba." },
  };
  const conFiel = await prepararPaquete({
    ficha: conHilos,
    arte: fielArte,
    cliente: CLIENTE,
    original: { nombre: "marca.ai", bytes: new Uint8Array([37, 80, 68, 70]) },
    recorte: recorteUrl,
    limpio: limpioUrl,
  });
  const nf = conFiel.contenidos.map((c) => c.nombre);
  comprobar(
    "con vector «fiel», va aparte en borrador-vectorial-opcional/ (svg y pdf), nunca en la raíz",
    nf.includes(`${CARPETA_BORRADOR_VECTORIAL}/logo.svg`) &&
      nf.includes(`${CARPETA_BORRADOR_VECTORIAL}/logo.pdf`) &&
      !nf.includes("logo.svg"),
    nf.join(", "),
  );
  comprobar(
    "un AI del cliente se marca «vector de origen · usar este» en el nombre",
    nf[0] === "marca_VECTOR-DE-ORIGEN_usar-este.ai" && conFiel.paquete.archivos[0] === nf[0],
  );
  const zipFiel = Buffer.from(await zipDelPaquete(conFiel)).toString("latin1");
  comprobar(
    "el zip trae la subcarpeta del borrador dentro de la carpeta con nombre",
    zipFiel.includes(`${conFiel.paquete.carpeta}/${CARPETA_BORRADOR_VECTORIAL}/logo.svg`) &&
      zipFiel.includes(`${conFiel.paquete.carpeta}/${ARCHIVO_RECORTE}`),
  );

  const eleccionRecorte: EleccionDelArte = {
    arte: "recorte-original",
    confianzaDelVector: 0.4,
    veredictoDelVector: null,
    vectorRechazado: true,
    png: recorteUrl,
    declaracion: "Recorte original, sin vectorizar.",
    en: "2026-10-04T00:00:00.000Z",
  };
  const sinVec = await prepararPaqueteSinVector({
    ficha: conHilos,
    eleccion: eleccionRecorte,
    cliente: CLIENTE,
    original: originalPng,
  });
  comprobar(
    "sin vector ya no es caso especial: sin _NO-VECTORIAL y con logo-recorte.png nativo",
    !sinVec.paquete.carpeta.includes("NO-VECTORIAL") &&
      sinVec.contenidos.some((c) => c.nombre === ARCHIVO_RECORTE),
    sinVec.paquete.carpeta,
  );
  const sinNada = await prepararPaqueteDeDiseno({ ficha: FICHA, cliente: CLIENTE });
  comprobar(
    "sin recorte ni limpio, la carpeta lo declara en rojo en vez de inventar un arte",
    sinNada.paquete.arteParaTrazar === null &&
      sinNada.paquete.pendientes.some((p) => p.startsWith(`${ARCHIVO_RECORTE}:`)),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} regla(s) rotas.\n`);
process.exit(fallas === 0 ? 0 : 1);
