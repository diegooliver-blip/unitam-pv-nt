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
  fichaParaElArchivo,
  MOTIVO_SIN_BORRADOR,
  CLIENTE_PENDIENTE,
} from "@/lib/paquete-arte/armar";
import { generarDerivados, MOTIVO_SIN_EPS } from "@/lib/paquete-arte/derivados";
import { bloquesDeLaHoja, renglonesDeHilos, NOTA_HILO_PENDIENTE } from "@/lib/paquete-arte/hoja";
import { panelesDeLaTira } from "@/lib/paquete-arte/transformacion";
import { codificarPng, decodificarPng, inflar, bytesDeDataUrl } from "@/lib/paquete-arte/png";
import { zipDelPaquete } from "@/lib/paquete-arte/zip";
import { leerSvg } from "@/lib/paquete-arte/raster";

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
  const { derivados, faltantes } = await generarDerivados(arte.vector);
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
  comprobar(
    "el PNG de colores planos sí se generó",
    (derivados.planosPng ?? "").startsWith("data:image/png;base64,"),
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
  const listo = await prepararPaquete({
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

  const listo = await prepararPaquete(base);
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

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} regla(s) rotas.\n`);
process.exit(fallas === 0 ? 0 : 1);
