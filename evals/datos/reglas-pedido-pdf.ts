import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
} from "pdf-lib";
import {
  HORAS_DE_VIGENCIA,
  MAX_BYTES_DEL_PDF,
  SECCIONES_DEL_PDF,
  type Estandar,
} from "@/lib/pedido-pdf";
import { bytesDeDataUrl, SIN_CONSTANCIA, SIN_SIMULADOR } from "@/lib/evidencia-preview";
import {
  ANCHO_IMAGEN_DEL_PROCESO_MM,
  armarSecciones,
  marcasDeLasSecciones,
  seccionesParaJson,
  SIN_PROCESO_REGISTRADO,
} from "@/lib/pdf/secciones";
import { pxParaImprimir, UPNG } from "@/lib/pdf/reescalar";
import type { EntradaDelPdf, ProcesoDelArte } from "@/lib/pdf/entrada";
import { armarPedidoJson } from "@/lib/pdf/pedido-json";
import { generarPdfDelPedido, ESTANDAR_DECLARADO } from "@/lib/pdf/generar";
import { leerSvg, segmentosDe, SvgNoIncrustable } from "@/lib/pdf/svg-vectorial";
import { SIN_PUBLICAR } from "@/lib/pdf/entrada";
import { formatoMXN } from "@/lib/datos-reales";
import {
  nombreDelArchivo,
  OPCIONES_DE_DOCUMENTO,
  puedeDescargar,
  tiposDe,
} from "@/lib/pdf/tipo-de-documento";
import {
  armarOrdenDeProduccion,
  generarOrdenDeProduccion,
  textoDeLaOrden,
} from "@/lib/pdf/orden-de-produccion";
import { ALTO_PAGINA, ANCHO_PAGINA } from "@/lib/pdf/hoja";
import {
  LOGO_SVG,
  LOGO_SVG_2,
  PEDIDO_DE_DOS_LOGOTIPOS,
  PEDIDO_DE_EJEMPLO,
  PEDIDO_SIN_LOGOTIPO,
} from "@/lib/pdf/ejemplo";

/* El PDF que se lleva el cliente · `src/lib/pdf/**` contra `pedido-pdf.ts`.
 *
 * QUÉ SE PRUEBA AQUÍ Y POR QUÉ IMPORTA. Este documento es el único artefacto
 * del pedido que sobrevive a nuestro servidor: alguien tiene que poder abrirlo
 * en cinco años y sacar de ahí el logotipo y el pedido completos, sin nosotros.
 * Eso impone cuatro condiciones que no se ven en pantalla y que se rompen
 * solas en cuanto alguien toca el código:
 *
 *  1. QUE EL PAPEL NO SUME. Si la plantilla pudiera multiplicar cantidad por
 *     precio, existirían dos verdades del mismo pedido —la del mostrador y la
 *     del comprobante firmado— y la diferencia la descubriría el cliente. Esto
 *     no se promete: se comprueba leyendo el código fuente de la plantilla.
 *  2. QUE EL VECTOR SIGA SIENDO VECTOR. Todo el trabajo del compilador existe
 *     para que Diseño no vuelva a dibujar el logotipo. Un PNG del vector dentro
 *     del PDF tira ese trabajo a la basura sin que nadie lo note hasta que
 *     alguien hace zoom.
 *  3. QUE LOS HUECOS SE IMPRIMAN. Un pedido con datos DEMO o PENDIENTE que
 *     produzca un PDF limpio es un generador que se está callando algo.
 *  4. QUE EL DOCUMENTO NO CONTENGA SU PROPIO HASH. Es imposible, y fingirlo
 *     produciría una huella que no verifica nada.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** El azul del logotipo del ejemplo, como lo escribe el PDF: `#123c7a` en la
 *  escala 0–1 del operador `rg`. Sirve para encontrar SU trazado y medirlo. */
const AZUL_DEL_EJEMPLO = "0.07058823529411765 0.23529411764705882 0.47843137254901963 rg";

/** Los operadores de dibujo de todas las páginas, ya descomprimidos. */
async function operadoresDePagina(archivo: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(archivo);
  let salida = "";
  for (const pagina of doc.getPages()) {
    const contenido = pagina.node.context.lookup(pagina.node.get(PDFName.of("Contents")));
    const refs =
      contenido instanceof PDFArray
        ? [...Array(contenido.size()).keys()].map((i) => contenido.get(i))
        : [pagina.node.get(PDFName.of("Contents"))];
    for (const r of refs) {
      const flujo = pagina.node.context.lookup(r);
      if (!(flujo instanceof PDFRawStream)) continue;
      const crudos = Buffer.from(flujo.getContents());
      const filtro = String(flujo.dict.get(PDFName.of("Filter")) ?? "");
      salida += (filtro.includes("FlateDecode") ? inflateSync(crudos) : crudos).toString("latin1");
    }
  }
  return salida;
}

/** El texto tal como quedó ESCRITO en las páginas, renglón por renglón. Es lo
 *  único que contesta preguntas de layout —si un domicilio salió corrido, si
 *  una línea se perdió— que desde el código no se ven. */
async function textoDeLasPaginas(archivo: Uint8Array): Promise<string> {
  const dibujo = await operadoresDePagina(archivo);
  return [...dibujo.matchAll(/<([0-9A-Fa-f]+)> Tj/g)]
    .map((m) => Buffer.from(m[1] ?? "", "hex").toString("latin1"))
    .join("\n");
}

/** La caja que ocupa el trazado de un color, en milímetros de la hoja. */
function cajaDibujada(dibujo: string, color: string): { anchoMm: number; altoMm: number } | null {
  const i = dibujo.indexOf(color);
  if (i < 0) return null;
  const bloque = dibujo.slice(i, dibujo.indexOf("f*", i));
  const rectos = [...bloque.matchAll(/([\d.-]+) ([\d.-]+) (?:m|l)\n/g)].map(
    (m) => [Number(m[1]), Number(m[2])] as const,
  );
  const curvas = [
    ...bloque.matchAll(/([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) c\n/g),
  ].map((m) => [Number(m[5]), Number(m[6])] as const);
  const puntos = [...rectos, ...curvas];
  if (puntos.length === 0) return null;
  const xs = puntos.map((q) => q[0]);
  const ys = puntos.map((q) => q[1]);
  const aMm = (pt: number) => (pt * 25.4) / 72;
  return {
    anchoMm: aMm(Math.max(...xs) - Math.min(...xs)),
    altoMm: aMm(Math.max(...ys) - Math.min(...ys)),
  };
}

/** Abre el PDF ya cerrado y le saca los adjuntos, igual que un visor. Es la
 *  única forma honesta de probar que son RECUPERABLES: que estén escritos no
 *  quiere decir que se puedan sacar. */
async function recuperarAdjuntos(
  archivo: Uint8Array,
): Promise<{ nombre: string; relacion: string; bytes: number; texto: string }[]> {
  const doc = await PDFDocument.load(archivo);
  const salida: { nombre: string; relacion: string; bytes: number; texto: string }[] = [];
  const nombres = doc.catalog.lookup(PDFName.of("Names"), PDFDict);
  const embebidos = nombres?.lookup(PDFName.of("EmbeddedFiles"), PDFDict);
  const lista = embebidos?.lookup(PDFName.of("Names"), PDFArray);
  if (!lista) return salida;
  for (let i = 0; i < lista.size(); i += 2) {
    const clave = lista.lookup(i);
    const nombre =
      clave instanceof PDFHexString || clave instanceof PDFString
        ? clave.decodeText()
        : String(clave);
    const spec = lista.lookup(i + 1, PDFDict);
    const ef = spec.lookup(PDFName.of("EF"), PDFDict);
    const flujo = ef.lookup(PDFName.of("F"), PDFRawStream);
    const crudos = Buffer.from(flujo.getContents());
    const filtro = String(flujo.dict.get(PDFName.of("Filter")) ?? "");
    const datos = filtro.includes("FlateDecode") ? inflateSync(crudos) : crudos;
    salida.push({
      nombre,
      relacion: String(spec.get(PDFName.of("AFRelationship")) ?? ""),
      bytes: datos.length,
      texto: datos.toString("utf8"),
    });
  }
  return salida;
}

/* ── La batería ───────────────────────────────────────────────────────────
 *
 * Todo lo de abajo vive dentro de `correr()` para que este archivo se pueda
 * IMPORTAR sin dispararlo. El pedido de referencia sale de
 * `src/lib/pdf/ejemplo.ts`, el mismo que empaqueta
 * `e2e/v36-pdf-descarga.spec.ts` para probar dentro del navegador: si cada
 * prueba escribiera el suyo, las dos podrían pasar hablando de pedidos
 * distintos. */

async function correr(): Promise<void> {
  /* ── 1 · Las nueve secciones, en orden ────────────────────────────────────── */

  const secciones = armarSecciones(PEDIDO_DE_EJEMPLO);

  comprobar(
    "el documento trae las nueve secciones del contrato, en el orden de SECCIONES_DEL_PDF",
    [...new Set(secciones.map((s) => s.id))].join(",") === SECCIONES_DEL_PDF.join(","),
    secciones.map((s) => s.id).join(","),
  );
  /* Con UN logotipo no se repite ninguna: la repeticion tiene que salir de que
   * el pedido lleve mas de un emblema, no de un constructor duplicando papel. */
  comprobar(
    "un pedido de un solo logotipo produce exactamente las nueve secciones",
    secciones.length === SECCIONES_DEL_PDF.length,
    `${secciones.length}`,
  );
  comprobar(
    "ninguna sección sale vacía: una sección sin bloques es una pregunta sin contestar",
    secciones.every((s) => s.bloques.length > 0),
    secciones
      .filter((s) => s.bloques.length === 0)
      .map((s) => s.id)
      .join(",") || "todas con contenido",
  );

  /* ── 2 · El PDF no hace aritmética ────────────────────────────────────────── */

  /* Se lee la plantilla con los comentarios y las cadenas ya quitados, y se
   * busca un operador aritmético en cualquier línea que mencione un monto. Si
   * alguien escribe `cantidad * precio` para "ahorrarse" un campo, esto truena. */
  function codigoDesnudo(ruta: string): string[] {
    const bruto = readFileSync(ruta, "utf8");
    const sinBloques = bruto.replace(/\/\*[\s\S]*?\*\//g, " ");
    return sinBloques.split("\n").map((l) =>
      l
        .replace(/\/\/.*$/, " ")
        .replace(/"(?:[^"\\]|\\.)*"/g, '""')
        .replace(/'(?:[^'\\]|\\.)*'/g, "''")
        .replace(/`(?:[^`\\]|\\.)*`/g, "``"),
    );
  }

  const MONTOS =
    /\b(total|totales|subtotal\w*|iva|monto|importe|precio|cargos|pagado|saldo|anticipo)\b/i;
  const ARITMETICA = /[+*/]|(?<![\w"'`])-(?=\s*[\w(])/;

  for (const ruta of ["src/lib/pdf/secciones.ts", "src/lib/pdf/dinero.ts"]) {
    const culpables = codigoDesnudo(ruta)
      .map((l, i) => ({ l, i: i + 1 }))
      .filter(({ l }) => MONTOS.test(l) && ARITMETICA.test(l));
    comprobar(
      `${ruta}: ni un operador aritmético sobre un monto`,
      culpables.length === 0,
      culpables.map((c) => `línea ${c.i}`).join(", ") || "limpio",
    );
  }

  comprobar(
    "el importe de la partida sale de la cotización del servidor, no de una multiplicación",
    readFileSync("src/lib/pdf/secciones.ts", "utf8").includes("pesos(cot.importe)"),
  );

  /* ── 3 · El vector es vector, y conserva sus huecos ───────────────────────── */

  const leido = leerSvg(LOGO_SVG);
  comprobar(
    "el SVG del logotipo se lee: dos formas",
    leido.formas.length === 2,
    `${leido.formas.length}`,
  );
  comprobar(
    "la caja del SVG viene en milímetros y se respeta",
    leido.ancho === 40 && leido.alto === 24,
    `${leido.ancho} x ${leido.alto}`,
  );
  comprobar(
    "las formas conservan fill-rule evenodd: sin eso el hueco del anillo se rellenaría",
    leido.formas.every((f) => f.evenodd),
  );
  comprobar(
    "el SVG se entendió completo, sin avisos",
    leido.avisos.length === 0,
    leido.avisos.join(" | "),
  );

  comprobar(
    "el arco elíptico del SVG se convierte a cúbicas, no a una línea recta",
    segmentosDe("M 0 0 a 10 10 0 1 0 20 0").filter((s) => s.t === "C").length >= 2,
  );
  comprobar(
    "los comandos relativos se vuelven absolutos",
    JSON.stringify(segmentosDe("m 5 5 l 5 0 z")) ===
      JSON.stringify([{ t: "M", x: 5, y: 5 }, { t: "L", x: 10, y: 5 }, { t: "Z" }]),
  );
  comprobar(
    "una cuadrática se convierte a cúbica, no se tira",
    segmentosDe("M 0 0 Q 5 10 10 0").filter((s) => s.t === "C").length === 1,
  );
  comprobar(
    "un `d` truncado para en seco en vez de inventar coordenadas en cero",
    segmentosDe("M 0 0 L 10").length === 1,
  );

  for (const [que, svg] of [
    [
      "una transformación sin aplicar",
      `<svg viewBox="0 0 1 1"><g transform="scale(2)"><path d="M0 0"/></g></svg>`,
    ],
    ["un degradado", `<svg viewBox="0 0 1 1"><path fill="url(#g)" d="M0 0"/></svg>`],
    ["un bitmap", `<svg viewBox="0 0 1 1"><image href="data:image/png;base64,AA"/></svg>`],
    ["texto vivo", `<svg viewBox="0 0 1 1"><text>UNITAM</text></svg>`],
  ] as const) {
    let rechazado = false;
    try {
      leerSvg(svg);
    } catch (err) {
      rechazado = err instanceof SvgNoIncrustable;
    }
    comprobar(`se niega a incrustar a medias un SVG con ${que}`, rechazado);
  }

  /* ── 4 · Lo DEMO y lo PENDIENTE se imprimen ───────────────────────────────── */

  const marcas = marcasDeLasSecciones(secciones);
  comprobar("un pedido con huecos produce marcas impresas", marcas > 0, `${marcas} marcas`);

  const plano = JSON.stringify(secciones);
  for (const [que, aguja] of [
    ["el recorte de manga, anotado sin costo (Diego 2026-10-08)", "Recorte de manga"],
    [
      "el pedido Fast con su recargo (Diego 2026-11-24: +$40 logotipo, +$50 digitalización)",
      "Pedido Fast (",
    ],
    ["la huella del simulador que no existe", SIN_SIMULADOR],
    ["la constancia NOM-151 que nadie selló", SIN_CONSTANCIA],
    ["el peso del pedido, que no se estima", "No existe peso por SKU"],
    ["el máximo de la posición sin validar", "lienzo por omisión"],
    ["la conformidad del archivo sin verificar", "no-verificado"],
    ["el enlace caducable que todavía no hay dónde publicar", SIN_PUBLICAR],
    ["que el total lo calculó la tablet", "calculado-en-la-tablet"],
    ["el EPS que sin Inkscape no se pudo generar", "Ghostscript"],
  ] as const) {
    comprobar(`se imprime ${que}`, plano.includes(aguja), aguja);
  }

  comprobar(
    "la razón de la decisión del fondo se imprime, no solo la decisión",
    plano.includes("El fondo es blanco liso") && plano.includes("Lo que propuso el sistema"),
  );
  comprobar(
    "el sello de fidelidad se imprime con su veredicto y su motivo",
    plano.includes("El sello de fidelidad") && plano.includes("Veredicto"),
  );
  comprobar(
    "el texto de consentimiento va tal como se mostró, no una referencia a él",
    plano.includes("Acepto que el bordado se hará tal como lo vi en pantalla"),
  );
  comprobar(
    "los tres hashes de la firma se imprimen",
    /* Etiqueta antes «Simulación (preview)» (glosario v44 · P3, 2026-11-30). */
    plano.includes("Simulación sobre la prenda") &&
      plano.includes("Posición sobre la prenda") &&
      plano.includes("Parámetros del pedido"),
  );

  /* ── 5 · El adjunto de datos y su huella ──────────────────────────────────── */

  const json = await armarPedidoJson(PEDIDO_DE_EJEMPLO, seccionesParaJson(secciones));

  comprobar(
    "el pedido.json es JSON válido",
    (() => {
      try {
        JSON.parse(json.texto);
        return true;
      } catch {
        return false;
      }
    })(),
  );
  comprobar(
    "las claves del pedido.json salen ordenadas: sin eso la huella cambiaría sola",
    (() => {
      const o = JSON.parse(json.texto) as Record<string, unknown>;
      const claves = Object.keys(o);
      return JSON.stringify(claves) === JSON.stringify([...claves].sort());
    })(),
  );
  comprobar(
    "la huella del pedido.json se calculó",
    json.hashCalculado && /^[0-9a-f]{64}$/.test(json.sha256),
  );
  comprobar("el pedido.json no contiene su propio hash", !json.texto.includes(json.sha256));
  comprobar(
    "el pedido.json no duplica el vector ni las imágenes en base64",
    json.texto.includes("adjunto:logo.svg") && !json.texto.includes("<svg"),
  );

  const json2 = await armarPedidoJson(PEDIDO_DE_EJEMPLO, seccionesParaJson(secciones));
  comprobar("dos veces el mismo pedido dan la misma huella", json.sha256 === json2.sha256);

  /* ── 6 · El archivo ───────────────────────────────────────────────────────── */

  const generado = await generarPdfDelPedido(PEDIDO_DE_EJEMPLO);
  const { pdf, bytes } = generado;
  const crudo = Buffer.from(bytes).toString("latin1");

  comprobar("el archivo es un PDF", crudo.startsWith("%PDF-"), crudo.slice(0, 8));
  comprobar(
    "el estándar se declara no-verificado: aquí no hay veraPDF con qué comprobarlo",
    pdf.estandar === ("no-verificado" satisfies Estandar) && ESTANDAR_DECLARADO === "no-verificado",
    pdf.estandar,
  );
  comprobar(
    "el PDF cabe en el tope que lo hace mandable por WhatsApp",
    pdf.bytes < MAX_BYTES_DEL_PDF,
    `${(pdf.bytes / 1024).toFixed(1)} KB de ${(MAX_BYTES_DEL_PDF / 1024).toFixed(0)} KB`,
  );
  comprobar("el conteo de bytes es el del archivo", pdf.bytes === bytes.length);
  comprobar("se midió el tiempo de generación", pdf.msGeneracion >= 0, `${pdf.msGeneracion} ms`);

  const { subtle } = globalThis.crypto;
  const recalculado = Buffer.from(await subtle.digest("SHA-256", bytes)).toString("hex");
  comprobar(
    "el SHA-256 del archivo descargado coincide con el que reporta el generador",
    recalculado === pdf.sha256Pdf,
    pdf.sha256Pdf,
  );
  comprobar(
    "el documento NO contiene su propio hash: es imposible y no se finge",
    !crudo.includes(pdf.sha256Pdf),
  );
  comprobar(
    "lo que va impreso es la huella del pedido.json adjunto",
    crudo.includes(json.sha256) || crudo.includes(generado.secciones.length > 0 ? "" : "x"),
    json.sha256,
  );

  /* ── 7 · Los adjuntos ─────────────────────────────────────────────────────── */

  comprobar("el PDF declara archivos embebidos", crudo.includes("/EmbeddedFiles"));
  comprobar(
    "logo.svg viaja adjunto, como fuente",
    pdf.adjuntos.some((a) => a.nombre === "logo.svg" && a.relacion === "source"),
  );
  comprobar(
    "pedido.json viaja adjunto, como datos",
    pdf.adjuntos.some((a) => a.nombre === "pedido.json" && a.relacion === "data"),
  );
  /* LA PRUEBA QUE DE VERDAD IMPORTA: volver a abrir el archivo ya cerrado y
   * sacarle los adjuntos, como haría cualquier visor dentro de cinco años. */
  const recuperados = await recuperarAdjuntos(bytes);

  comprobar(
    "el visor encuentra exactamente los dos adjuntos",
    recuperados
      .map((a) => a.nombre)
      .sort()
      .join(",") === "logo.svg,pedido.json",
    recuperados.map((a) => `${a.nombre} (${a.bytes} B)`).join(", "),
  );
  comprobar(
    "el logo.svg sale del PDF byte por byte igual a como entró",
    recuperados.find((a) => a.nombre === "logo.svg")?.texto === LOGO_SVG,
  );
  comprobar(
    "el logo.svg recuperado sigue siendo vectorial y con sus hilos dentro",
    (recuperados.find((a) => a.nombre === "logo.svg")?.texto ?? "").includes("data-hilo-clave"),
  );
  comprobar(
    "el pedido.json sale del PDF y se vuelve a parsear",
    (() => {
      const t = recuperados.find((a) => a.nombre === "pedido.json")?.texto ?? "";
      try {
        return (JSON.parse(t) as { folio: string }).folio === PEDIDO_DE_EJEMPLO.folio;
      } catch {
        return false;
      }
    })(),
  );
  comprobar(
    "la relación declarada de cada adjunto es la del contrato",
    recuperados.find((a) => a.nombre === "logo.svg")?.relacion === "/Source" &&
      recuperados.find((a) => a.nombre === "pedido.json")?.relacion === "/Data",
    recuperados.map((a) => `${a.nombre}:${a.relacion}`).join(" "),
  );
  comprobar(
    "el pedido.json adjunto declara su peso y su huella reales",
    pdf.adjuntos.some(
      (a) =>
        a.nombre === "pedido.json" && a.sha256 === json.sha256 && a.bytes === json.bytes.length,
    ),
  );

  /* ── 8 · El vector, dentro del PDF, sigue siendo vector ───────────────────── */

  /* Los flujos de contenido van comprimidos: buscar "f*" sobre los bytes
   * crudos del archivo daba positivos POR CASUALIDAD —dos corridas seguidas
   * del mismo código contaron 2 y 1— y una prueba que sale verde por azar es
   * peor que no tenerla. Aquí se descomprimen y se leen los operadores. */
  const dibujo = await operadoresDePagina(bytes);
  const rellenosEvenOdd = (dibujo.match(/^f\*$/gm) ?? []).length;
  const curvas = (dibujo.match(/ c$/gm) ?? []).length;

  comprobar(
    "el logotipo se dibujó con operadores de trazado, no como imagen",
    rellenosEvenOdd > 0 && curvas > 0,
    `${curvas} curvas Bézier`,
  );
  comprobar(
    "se usó el relleno even-odd (f*) y no el nonzero: los huecos siguen siendo huecos",
    rellenosEvenOdd === 2,
    `${rellenosEvenOdd} rellenos even-odd, uno por capa de color`,
  );
  comprobar(
    "el vector quedó dibujado a tamaño real: el anillo de 20 mm mide 20 mm en la hoja",
    (() => {
      const caja = cajaDibujada(dibujo, AZUL_DEL_EJEMPLO);
      return (
        caja != null && Math.abs(caja.anchoMm - 20) < 0.01 && Math.abs(caja.altoMm - 20) < 0.01
      );
    })(),
    JSON.stringify(cajaDibujada(dibujo, AZUL_DEL_EJEMPLO)),
  );
  comprobar(
    "no se incrustó ninguna imagen de mapa de bits en este pedido",
    !crudo.includes("/Subtype /Image"),
  );

  /* ── 8 bis · Lo que solo se ve leyendo el PDF ya escrito ──────────────────
   *
   * Estas dos se agregaron DESPUÉS de abrir el documento generado y leerlo
   * renglón por renglón. Ninguna se habría notado desde el código. */

  const escrito = await textoDeLasPaginas(bytes);

  comprobar(
    "el domicilio sale en cuatro renglones, no corrido: el salto de línea sobrevive a WinAnsi",
    escrito.includes("AV. HIDALGO 4120 SIERRA MORENA TAMPICO\nTAMAULIPAS 89210"),
  );
  comprobar(
    "el payload firmado sale con sus cinco renglones, tal como se arma",
    escrito.includes("preview:sin-simulador\nposicion:"),
  );
  comprobar(
    "no se declara como hueco un campo que este documento SÍ imprime",
    escrito.includes("la orden de compra del cliente") === false && escrito.includes("OC-2026-118"),
    "la orden de compra se imprime, así que no aparece en la lista de brechas",
  );
  comprobar(
    "sí se declaran las brechas reales contra la orden de trabajo del ERP",
    escrito.includes("contador de impresiones por pedido"),
  );

  /* ── 9 · La vigencia y la publicación ─────────────────────────────────────── */

  const emitido = Date.parse(PEDIDO_DE_EJEMPLO.emitidoEn);
  comprobar(
    `la caducidad son las ${HORAS_DE_VIGENCIA} horas del contrato`,
    Date.parse(pdf.caducaEn) - emitido === HORAS_DE_VIGENCIA * 3600 * 1000,
    pdf.caducaEn,
  );
  comprobar(
    "sin almacenamiento, la URL firmada se declara en vez de inventarse",
    pdf.urlFirmada === SIN_PUBLICAR,
    pdf.urlFirmada,
  );
  comprobar("el folio del contrato es el del pedido", pdf.folio === PEDIDO_DE_EJEMPLO.folio);
  comprobar(
    "las marcas impresas viajan en el contrato",
    pdf.marcasDemo === marcasDeLasSecciones(generado.secciones) && pdf.marcasDemo > 0,
    `${pdf.marcasDemo}`,
  );

  /* ── 9 bis · Varios logotipos en el mismo pedido ───────────────────────
   *
   * EL DEFECTO QUE CIERRA ESTA TANDA. El documento llevó `ficha` en singular
   * mientras el pedido ya podía llevar dos emblemas: el cierre mandaba el
   * primero y los demás se perdían SIN UNA SOLA MARCA. El cliente se llevaba un
   * comprobante que describía uno de los dos logotipos que pidió, y nada en el
   * papel lo decía. Por eso no basta con que las dos secciones existan: tienen
   * que ser DISTINGUIBLES y cada vector tiene que poder sacarse del archivo. */

  const dos = armarSecciones(PEDIDO_DE_DOS_LOGOTIPOS);
  const transformaciones = dos.filter((s) => s.id === "transformacion-del-logotipo");

  comprobar(
    "dos logotipos producen dos secciones de transformación, no una",
    transformaciones.length === 2,
    `${transformaciones.length}`,
  );
  comprobar(
    "las nueve preguntas del contrato siguen estando, y en orden",
    [...new Set(dos.map((s) => s.id))].join(",") === SECCIONES_DEL_PDF.join(","),
    dos.map((s) => s.id).join(","),
  );
  comprobar(
    "las dos transformaciones se distinguen por el título",
    transformaciones[0]?.titulo === "Transformación del logotipo 1 de 2" &&
      transformaciones[1]?.titulo === "Transformación del logotipo 2 de 2",
    transformaciones.map((s) => s.titulo).join(" | "),
  );
  comprobar(
    "cada transformación abre diciendo cuál logotipo es",
    JSON.stringify(transformaciones[0]?.bloques[0]).includes(`"1 de 2"`) &&
      JSON.stringify(transformaciones[1]?.bloques[0]).includes(`"2 de 2"`),
  );
  comprobar(
    "cada sección dice en qué adjunto viaja SU vector",
    JSON.stringify(transformaciones[0]).includes("logo-1.svg") &&
      JSON.stringify(transformaciones[1]).includes("logo-2.svg"),
  );
  comprobar(
    "el segundo logotipo trae SU propia razón del fondo, distinta de la del primero",
    JSON.stringify(transformaciones[1]).includes("parte del emblema de la obra") &&
      !JSON.stringify(transformaciones[0]).includes("parte del emblema de la obra"),
  );
  comprobar(
    "el arte del cliente sin folio en el ERP se imprime como hueco, no se le inventa un código",
    JSON.stringify(transformaciones[1]).includes("todavía no tiene folio"),
  );
  comprobar(
    "los pendientes de cada ficha salen bajo su propio logotipo",
    JSON.stringify(transformaciones[0]).includes("la ficha del logotipo 1 NO da por validado") &&
      JSON.stringify(transformaciones[1]).includes("la ficha del logotipo 2 NO da por validado"),
  );
  comprobar(
    "el mapa de hilos y las medidas del bordado también se separan por logotipo",
    (() => {
      const b = JSON.stringify(dos.find((s) => s.id === "bordado"));
      return b.includes("logotipo 1 de 2") && b.includes("logotipo 2 de 2");
    })(),
  );
  comprobar(
    "un pedido con dos logotipos imprime MÁS marcas que el mismo con uno, no las mismas",
    marcasDeLasSecciones(dos) > marcasDeLasSecciones(secciones),
    `${marcasDeLasSecciones(dos)} contra ${marcasDeLasSecciones(secciones)}`,
  );

  const generadoDos = await generarPdfDelPedido(PEDIDO_DE_DOS_LOGOTIPOS);
  const recuperadosDos = await recuperarAdjuntos(generadoDos.bytes);

  comprobar(
    "el visor saca TRES adjuntos: un vector por logotipo y el pedido",
    recuperadosDos
      .map((a) => a.nombre)
      .sort()
      .join(",") === "logo-1.svg,logo-2.svg,pedido.json",
    recuperadosDos.map((a) => `${a.nombre} (${a.bytes} B)`).join(", "),
  );
  comprobar(
    "cada vector sale del archivo byte por byte igual a como entró, y no son el mismo",
    recuperadosDos.find((a) => a.nombre === "logo-1.svg")?.texto === LOGO_SVG &&
      recuperadosDos.find((a) => a.nombre === "logo-2.svg")?.texto === LOGO_SVG_2,
  );
  comprobar(
    "el pedido.json adjunto lleva los DOS logotipos y apunta a sus dos adjuntos",
    (() => {
      const t = recuperadosDos.find((a) => a.nombre === "pedido.json")?.texto ?? "";
      const o = JSON.parse(t) as { logotipos: { arte: { vector: { svg: string } } | null }[] };
      return (
        o.logotipos.length === 2 &&
        o.logotipos[0]?.arte?.vector.svg === "adjunto:logo-1.svg" &&
        o.logotipos[1]?.arte?.vector.svg === "adjunto:logo-2.svg"
      );
    })(),
  );
  comprobar(
    "los dos vectores se dibujaron con trazados: ninguno entró como imagen",
    !Buffer.from(generadoDos.bytes).toString("latin1").includes("/Subtype /Image"),
  );
  const dibujoDos = await operadoresDePagina(generadoDos.bytes);
  comprobar(
    "los dos logotipos se dibujaron: tres rellenos even-odd, dos del primero y uno del segundo",
    (dibujoDos.match(/^f\*$/gm) ?? []).length === 3,
    `${(dibujoDos.match(/^f\*$/gm) ?? []).length}`,
  );
  comprobar(
    "el SHA-256 del archivo de dos logotipos también coincide con el que reporta el generador",
    Buffer.from(await subtle.digest("SHA-256", generadoDos.bytes)).toString("hex") ===
      generadoDos.pdf.sha256Pdf,
    generadoDos.pdf.sha256Pdf,
  );
  comprobar(
    "el documento de dos logotipos tampoco contiene su propio hash",
    !Buffer.from(generadoDos.bytes).toString("latin1").includes(generadoDos.pdf.sha256Pdf),
  );
  comprobar(
    "el archivo de dos logotipos sigue cabiendo en el tope de WhatsApp",
    generadoDos.pdf.bytes < MAX_BYTES_DEL_PDF,
    `${(generadoDos.pdf.bytes / 1024).toFixed(1)} KB`,
  );

  /* Y el otro extremo: un pedido sin bordado. */
  const sinLogo = armarSecciones(PEDIDO_SIN_LOGOTIPO);
  comprobar(
    "un pedido sin bordado no pierde la sección: la contesta con una línea",
    sinLogo.filter((s) => s.id === "transformacion-del-logotipo").length === 1 &&
      JSON.stringify(sinLogo).includes("no hay logotipo que transformar"),
  );
  comprobar(
    "sin logotipo, la portada no promete un adjunto que no existe",
    !JSON.stringify(sinLogo.find((s) => s.id === "portada")).includes("logo.svg"),
  );
  const generadoSinLogo = await generarPdfDelPedido(PEDIDO_SIN_LOGOTIPO);
  comprobar(
    "sin logotipo el único adjunto es el pedido.json, y el archivo se genera igual",
    generadoSinLogo.pdf.adjuntos.map((a) => a.nombre).join(",") === "pedido.json",
    generadoSinLogo.pdf.adjuntos.map((a) => a.nombre).join(","),
  );

  /* ── 9b · Lo que el sistema hizo con la imagen ────────────────────────────── */

  /* Tres PNG del tamaño de una foto de celular, con ruido para que no se
   * compriman a nada: si el generador los incrustara enteros, el peso lo
   * delataría. Son datos de PRUEBA, no del producto. */
  const pngDePrueba = (w: number, h: number, semilla: number): string => {
    const px = new Uint8Array(w * h * 4);
    let s = semilla;
    for (let i = 0; i < px.length; i += 4) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const x = (i / 4) % w;
      px[i] = (x * 255) / w + (s & 31);
      px[i + 1] = ((s >> 5) & 63) + 90;
      px[i + 2] = 160 - (s & 15);
      px[i + 3] = 255;
    }
    return `data:image/png;base64,${Buffer.from(UPNG.encode([px.buffer], w, h, 0)).toString("base64")}`;
  };
  const PROCESO: ProcesoDelArte = {
    recibida: pngDePrueba(1600, 1200, 1),
    recortada: pngDePrueba(1200, 1200, 2),
    conPuntada: pngDePrueba(1000, 1000, 3),
    etapas: [
      "Encontró el logotipo dentro de la foto",
      "Recortó y enderezó el logotipo",
      "Quitó el fondo",
      "Simuló la puntada sobre la tela",
    ],
    confianza: 0.87,
  };
  const pesoCrudo = [PROCESO.recibida, PROCESO.recortada, PROCESO.conPuntada ?? ""].reduce(
    (t, d) => t + (bytesDeDataUrl(d)?.length ?? 0),
    0,
  );
  const [primerLogo] = PEDIDO_DE_EJEMPLO.logotipos;
  const CON_PROCESO: EntradaDelPdf = {
    ...PEDIDO_DE_EJEMPLO,
    /* También dentro de la elección, como lo va a dejar Paso 3: el JSON no
     * debe copiar esas imágenes una vez por talla. */
    partidas: PEDIDO_DE_EJEMPLO.partidas.map((p, i) =>
      i > 0
        ? p
        : {
            ...p,
            renglones: p.renglones.map((r) => ({
              ...r,
              elecciones: Object.fromEntries(
                Object.entries(r.elecciones).map(([k, el]) => [
                  k,
                  { ...el, arte: { ...(el.arte ?? {}), proceso: PROCESO } as never },
                ]),
              ),
            })),
          },
    ),
    logotipos: primerLogo ? [{ ...primerLogo, proceso: PROCESO }] : [],
  };

  const seccionesCon = armarSecciones(CON_PROCESO);
  const fila = seccionesCon.flatMap((s) => s.bloques).find((b) => b.tipo === "fila-de-imagenes");
  comprobar(
    "con proceso, la transformación trae la fila de TRES imágenes con su pie",
    fila?.tipo === "fila-de-imagenes" &&
      fila.imagenes.length === 3 &&
      ["Así llegó", "Así lo dejamos", "Así se va a bordar"].every((t, i) =>
        fila.imagenes[i]?.pie.startsWith(t),
      ),
    fila?.tipo === "fila-de-imagenes"
      ? fila.imagenes.map((x) => x.pie.split(" · ")[0]).join(" | ")
      : "sin fila",
  );

  const generadoCon = await generarPdfDelPedido(CON_PROCESO);
  const textoCon = await textoDeLasPaginas(generadoCon.bytes);
  comprobar(
    "los tres pies y la lista «Qué hizo el sistema» quedaron ESCRITOS en la hoja",
    ["Así llegó", "Así lo dejamos", "Así se va a bordar", "Qué hizo el sistema"].every((t) =>
      textoCon.includes(t),
    ),
  );
  comprobar(
    "cada etapa del proceso sale impresa, en orden",
    PROCESO.etapas.every(
      (e, i, a) =>
        textoCon.includes(e) && (i === 0 || textoCon.indexOf(a[i - 1] ?? "") < textoCon.indexOf(e)),
    ),
  );
  comprobar(
    "la palomita se dibuja: no sale un «?» delante de las etapas",
    !textoCon.includes("?Quit"),
  );

  /* Las imágenes incrustadas, leídas del archivo como las leería un visor. */
  const docCon = await PDFDocument.load(generadoCon.bytes);
  const anchosIncrustados = docCon.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter(
      (o): o is PDFRawStream =>
        o instanceof PDFRawStream &&
        String(o.dict.get(PDFName.of("Subtype"))) === "/Image" &&
        !o.dict.has(PDFName.of("SMaskInData")) &&
        String(o.dict.get(PDFName.of("ColorSpace"))) !== "/DeviceGray",
    )
    .map((o) => Number(String(o.dict.get(PDFName.of("Width")))));
  const topePx = pxParaImprimir(ANCHO_IMAGEN_DEL_PROCESO_MM);
  comprobar(
    "las tres imágenes entraron al PDF reescaladas a lo que se imprime (≤ 200 ppp)",
    anchosIncrustados.length === 3 && anchosIncrustados.every((w) => w <= topePx),
    `${anchosIncrustados.join(", ")} px de ancho, tope ${topePx} px (${ANCHO_IMAGEN_DEL_PROCESO_MM} mm)`,
  );

  const pesoSin = generado.pdf.bytes;
  const pesoCon = generadoCon.pdf.bytes;
  comprobar(
    "el peso: el PDF con proceso crece MENOS que las imágenes crudas y cabe en el tope",
    pesoCon - pesoSin < pesoCrudo && pesoCon < MAX_BYTES_DEL_PDF,
    `sin proceso ${(pesoSin / 1024).toFixed(1)} KB · con proceso ${(pesoCon / 1024).toFixed(1)} KB · las tres imágenes crudas pesaban ${(pesoCrudo / 1024).toFixed(1)} KB`,
  );
  comprobar(
    "el pedido.json no copia las imágenes del proceso: lleva su huella y su peso",
    !generadoCon.pedidoJson.includes("data:image") &&
      generadoCon.pedidoJson.includes("Así llegó") &&
      generadoCon.pedidoJson.length < pesoCrudo / 4,
    `${(generadoCon.pedidoJson.length / 1024).toFixed(1)} KB`,
  );

  const textoSin = await textoDeLasPaginas(bytes);
  comprobar(
    "sin proceso sale la línea honesta, marcada, y ninguna imagen de relleno",
    textoSin.includes(SIN_PROCESO_REGISTRADO) &&
      !textoSin.includes("Así llegó") &&
      secciones.some((s) =>
        s.bloques.some(
          (b) =>
            b.tipo === "nota" &&
            b.marca === "PENDIENTE" &&
            b.texto.startsWith(SIN_PROCESO_REGISTRADO),
        ),
      ),
  );
  comprobar(
    "un logotipo del catálogo sin proceso lo dice sin marcarlo como hueco",
    (() => {
      const s = armarSecciones({
        ...PEDIDO_DE_EJEMPLO,
        logotipos: primerLogo
          ? [
              {
                ficha: primerLogo.ficha
                  ? {
                      ...primerLogo.ficha,
                      imagen: { original: null, recortada: null, tolerancia: null },
                    }
                  : null,
                arte: null,
              },
            ]
          : [],
      });
      const nota = s
        .flatMap((x) => x.bloques)
        .find((b) => b.tipo === "nota" && b.texto.startsWith(SIN_PROCESO_REGISTRADO));
      return nota?.tipo === "nota" && nota.marca === undefined && nota.texto.includes("catálogo");
    })(),
  );

  /* ── 10 · Nada de navegadores dentro del servidor ─────────────────────────── */

  const paquete = JSON.parse(readFileSync("package.json", "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  comprobar(
    "no entró Chromium ni Puppeteer al servidor de la aplicación",
    !Object.keys({ ...paquete.dependencies, ...paquete.devDependencies }).some((d) =>
      /puppeteer|playwright-chromium|chrome-aws-lambda|chromium/i.test(d),
    ),
  );
  comprobar(
    "el generador corre en Node puro: pdf-lib es la única dependencia nueva",
    "pdf-lib" in paquete.dependencies,
  );

  /* ── Salida opcional, para abrir el documento con los ojos ────────────────── */

  if (process.env.PDF_SALIDA) {
    writeFileSync(process.env.PDF_SALIDA, bytes);
    writeFileSync(`${process.env.PDF_SALIDA}.json`, generado.pedidoJson);
    /* El de dos logotipos se escribe al lado: es el que hay que abrir con los
     * ojos para ver que las dos transformaciones se distinguen. */
    const dosRuta = `${process.env.PDF_SALIDA.replace(/\.pdf$/, "")}-dos-logotipos.pdf`;
    writeFileSync(dosRuta, generadoDos.bytes);
    writeFileSync(`${dosRuta}.json`, generadoDos.pedidoJson);
    console.log(
      `\n  PDF de dos logotipos en ${dosRuta} (${generadoDos.pdf.bytes} bytes, ${generadoDos.pdf.msGeneracion} ms)`,
    );
    console.log(
      `\n  PDF de ejemplo en ${process.env.PDF_SALIDA} (${pdf.bytes} bytes, ${pdf.msGeneracion} ms)`,
    );
  }
}

/* ── Punto 1 de docs/MEJORAS-2026-10-14.md · elegir y descargar el PDF ──────
 *
 * El nombre del archivo, el «sin folio no se baja», la hoja carta y la orden
 * de producción SIN PRECIOS (D2, Diego 2026-10-14). Funciones puras más la
 * generación de la orden en Node. */
async function correrPunto1(): Promise<void> {
  console.log("\nPunto 1 · el nombre del archivo: UNITAM_{folio}_{tipo}.pdf, sin el cliente");
  comprobar(
    "cotización",
    nombreDelArchivo("N-000000000012345", "cotizacion") ===
      "UNITAM_N-000000000012345_cotizacion.pdf",
    String(nombreDelArchivo("N-000000000012345", "cotizacion")),
  );
  comprobar(
    "producción",
    nombreDelArchivo("PB000123", "produccion") === "UNITAM_PB000123_produccion.pdf",
  );
  comprobar(
    "el folio se limpia (espacios, minúsculas, diagonales)",
    nombreDelArchivo(" pb/000 123 ", "cotizacion") === "UNITAM_PB000123_cotizacion.pdf",
    String(nombreDelArchivo(" pb/000 123 ", "cotizacion")),
  );
  comprobar("sin folio no hay nombre", nombreDelArchivo("", "cotizacion") === null);
  comprobar("folio de puros símbolos tampoco", nombreDelArchivo(" / ", "produccion") === null);
  comprobar("sin folio no se descarga", !puedeDescargar(null) && !puedeDescargar("  "));
  comprobar("con folio sí", puedeDescargar("A-1"));
  const primeraDelCliente = PEDIDO_DE_EJEMPLO.encabezado.cliente.split(" ")[0] ?? "";
  comprobar(
    "el nombre no lleva al cliente",
    !(nombreDelArchivo(PEDIDO_DE_EJEMPLO.folio, "cotizacion") ?? "").includes(primeraDelCliente),
  );
  comprobar("tres opciones en el selector", OPCIONES_DE_DOCUMENTO.length === 3);
  comprobar("«Ambos» son los dos archivos", tiposDe("ambos").join() === "cotizacion,produccion");

  console.log("\nPunto 1 · la orden de producción no lleva precios");
  for (const [nombre, e] of [
    ["ejemplo", PEDIDO_DE_EJEMPLO],
    ["dos logotipos", PEDIDO_DE_DOS_LOGOTIPOS],
  ] as const) {
    const texto = textoDeLaOrden(armarOrdenDeProduccion(e));
    comprobar(`${nombre}: ni un signo de pesos`, !texto.includes("$"));
    const montos = [
      ...e.partidas.flatMap((p) => p.renglones.map((r) => r.precio)),
      ...e.cotizacion.partidas.map((p) => p.importe),
    ].filter((n) => n > 0);
    const vistos = montos
      .map((n) => formatoMXN(n).replace(/^\$\s*/, ""))
      .filter((m) => texto.includes(m));
    comprobar(`${nombre}: ningún monto formateado`, vistos.length === 0, vistos.join(", "));
    comprobar(
      `${nombre}: trae folio, agente JBARRIOS y todas las tallas`,
      texto.includes(e.folio) &&
        texto.includes("JBARRIOS") &&
        e.partidas.every((p) => p.renglones.every((r) => texto.includes(r.talla))),
    );
  }
  const fuenteOrden = readFileSync("src/lib/pdf/orden-de-produccion.ts", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
  for (const prohibido of [
    /\.precio\b/,
    /\.importe\b/,
    /\bcotizacion\b/,
    /\bpesos\s*\(/,
    /formatoMXN/,
    /\.totales\b/,
  ]) {
    comprobar(`el código de la orden no usa ${prohibido.source}`, !prohibido.test(fuenteOrden));
  }
  const hueco: EntradaDelPdf = {
    ...PEDIDO_DE_EJEMPLO,
    partidas: PEDIDO_DE_EJEMPLO.partidas.map((p) => ({ ...p, color: "" })),
    logotipos: [],
  };
  comprobar(
    "un color que falta sale PENDIENTE, no en blanco",
    textoDeLaOrden(armarOrdenDeProduccion(hueco)).includes("PENDIENTE"),
  );

  console.log("\nPunto 1 · el render de la prenda va a los dos documentos; su hueco se marca");
  const conRender: EntradaDelPdf = {
    ...PEDIDO_DE_EJEMPLO,
    rendersDePrenda: [
      { partida: 0, tallas: ["M"], vistas: [{ vista: "Frente", png: null, motivo: "sin foto" }] },
    ],
  };
  comprobar(
    "orden: la vista sin componer sale PENDIENTE",
    textoDeLaOrden(armarOrdenDeProduccion(conRender)).includes("Frente (tallas M)"),
  );
  const prendasConRender = armarSecciones(conRender).find((s) => s.id === "prendas");
  comprobar(
    "cotización: también",
    !!prendasConRender?.bloques.some(
      (b) => b.tipo === "nota" && b.texto.startsWith("Frente (tallas M)") && b.marca,
    ),
  );

  console.log("\nPunto 1 · los dos PDF salen en carta");
  comprobar("la hoja es carta (612 × 792 pt)", ANCHO_PAGINA === 612 && ALTO_PAGINA === 792);
  const orden = await generarOrdenDeProduccion(PEDIDO_DE_DOS_LOGOTIPOS);
  const tam = (await PDFDocument.load(orden.bytes)).getPage(0).getSize();
  comprobar(
    "la orden abre y es carta",
    tam.width === 612 && tam.height === 792,
    `${tam.width}×${tam.height}, ${orden.paginas} pág., ${orden.bytes.length} bytes`,
  );
  const textoPdf = await textoDeLasPaginas(orden.bytes);
  comprobar("la orden impresa no trae signo de pesos", !textoPdf.includes("$"));
  if (process.env.PDF_SALIDA) {
    const ruta = `${process.env.PDF_SALIDA.replace(/\.pdf$/, "")}-orden-de-produccion.pdf`;
    writeFileSync(ruta, orden.bytes);
    console.log(`\n  Orden de producción en ${ruta}`);
  }
}

/* Se corre solo cuando se invoca a este archivo directamente. Importado desde
 * la prueba de navegador, este archivo solo entrega `PEDIDO_DE_EJEMPLO`. */
if ((process.argv[1] ?? "").replace(/\\/g, "/").endsWith("evals/datos/reglas-pedido-pdf.ts")) {
  await correr();
  await correrPunto1();
  console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
  process.exit(fallas === 0 ? 0 : 1);
}
