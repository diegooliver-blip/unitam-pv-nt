import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sembrarSesion } from "./entrar";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
} from "pdf-lib";

/* EL DOCUMENTO QUE SE LLEVA EL CLIENTE, GENERADO EN LA TABLET ·
 * `src/lib/pdf/**`.
 *
 * QUÉ DEMUESTRA ESTA PRUEBA, Y POR QUÉ NO BASTA CON EL EVAL DE NODE. El
 * generador corre EN EL NAVEGADOR: el botón está en la pantalla de
 * confirmación del folio y el archivo se arma ahí mismo, porque meter Chromium
 * dentro del servidor de la aplicación está prohibido por contrato. Node prueba
 * las reglas del documento; esto prueba que el mismo código produce el mismo
 * archivo en el motor del iPad, donde `crypto.subtle` solo existe en contexto
 * seguro y donde no hay `Buffer` ni `node:zlib` que valgan.
 *
 * LA AFIRMACIÓN CENTRAL: el SHA-256 que el navegador reporta es el del archivo
 * que se descarga. Se recalcula aquí, fuera del navegador, con la
 * implementación de Node, sobre los bytes que de verdad salieron. Si no
 * coincidiera, el número que se guarda junto al pedido no probaría nada.
 *
 * POR QUÉ NO NAVEGA AL BOTÓN. `DescargaPdf.tsx` existe y es de este agente,
 * pero su enganche en `Paso4Cerrar.tsx` es de otro y todavía no está. Esta
 * prueba ataca el módulo dentro del navegador, contra el sitio ya construido;
 * la prueba de pantalla se agrega encima cuando el enganche esté, sin tocar
 * nada de aquí.
 *
 * El módulo se empaqueta al vuelo con esbuild y se inyecta como `window.PDFGEN`:
 * lo que se prueba es EL CÓDIGO DEL REPO, no una copia escrita en la prueba. Y
 * el pedido de referencia sale de `src/lib/pdf/ejemplo.ts`, el mismo que usa el
 * eval de Node, para que las dos pruebas hablen del mismo pedido. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function moduloEmpaquetado(): Promise<string> {
  if (empaquetado) return empaquetado;
  /* EL PEDIDO DE REFERENCIA VIAJA DENTRO DEL PAQUETE, no por `page.evaluate`.
   * Importarlo aquí en Node no se puede: la cadena de `@/lib/calculo` arrastra
   * los JSON de `datos-reales/`, y el cargador de Playwright exige atributos
   * de importación para JSON. Empaquetarlo con esbuild resuelve eso y además
   * garantiza que el navegador prueba EL MISMO pedido que prueba Node. */
  const r = await build({
    stdin: {
      contents: [
        'export { generarPdfDelPedido } from "@/lib/pdf/generar";',
        'export { PEDIDO_DE_EJEMPLO, LOGO_SVG } from "@/lib/pdf/ejemplo";',
      ].join("\n"),
      resolveDir: RAIZ,
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "PDFGEN",
    target: "es2022",
    platform: "browser",
    alias: { "@": path.join(RAIZ, "src") },
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

type Generado = {
  bytes: Uint8Array;
  pdf: Record<string, unknown>;
  secciones: { id: string }[];
};

type Generador = {
  generarPdfDelPedido: (e: unknown) => Promise<Generado>;
  PEDIDO_DE_EJEMPLO: { folio: string; cotizacion: { totales: { total: number } } };
};

type Salida = {
  base64: string;
  sha256Pdf: string;
  bytes: number;
  msGeneracion: number;
  marcasDemo: number;
  estandar: string;
  adjuntos: { nombre: string; relacion: string; bytes: number; sha256: string }[];
  secciones: string[];
  tiempos: number[];
};

/** Deja el módulo cargado en una página del sitio real. `localhost` es contexto
 *  seguro, que es lo que `crypto.subtle` exige. */
async function conElGenerador(page: Page): Promise<void> {
  await sembrarSesion(page);
  await page.goto("/");
  await page.addScriptTag({ content: await moduloEmpaquetado() });
  await expect
    .poll(() => page.evaluate(() => typeof (window as never as { PDFGEN?: unknown }).PDFGEN))
    .toBe("object");
}

/** Genera el documento en el navegador `veces` veces y devuelve el último
 *  archivo más los tiempos de todas las corridas. */
async function generarEnElNavegador(page: Page, veces: number): Promise<Salida> {
  return page.evaluate(async (cuantas) => {
    const gen = (window as never as { PDFGEN: Generador }).PDFGEN;
    const entrada = gen.PEDIDO_DE_EJEMPLO;
    const tiempos: number[] = [];
    let ultimo: Generado | null = null;
    for (let i = 0; i < cuantas; i += 1) {
      const t0 = performance.now();
      ultimo = await gen.generarPdfDelPedido(entrada);
      tiempos.push(Math.round(performance.now() - t0));
    }
    const r = ultimo!;
    let binario = "";
    for (const b of r.bytes) binario += String.fromCharCode(b);
    return {
      base64: btoa(binario),
      sha256Pdf: r.pdf["sha256Pdf"] as string,
      bytes: r.pdf["bytes"] as number,
      msGeneracion: r.pdf["msGeneracion"] as number,
      marcasDemo: r.pdf["marcasDemo"] as number,
      estandar: r.pdf["estandar"] as string,
      adjuntos: r.pdf["adjuntos"] as Salida["adjuntos"],
      secciones: r.secciones.map((s) => s.id),
      tiempos,
    };
  }, veces);
}

/** Los operadores de dibujo de todas las páginas, ya descomprimidos. */
async function operadoresDePagina(archivo: Buffer): Promise<string> {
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

/** Los adjuntos, sacados del archivo ya cerrado, como haría cualquier visor. */
function adjuntosDelArchivo(archivo: Buffer): Promise<{ nombre: string; texto: string }[]> {
  return PDFDocument.load(archivo).then((doc) => {
    const salida: { nombre: string; texto: string }[] = [];
    const nombres = doc.catalog.lookup(PDFName.of("Names"), PDFDict);
    const lista = nombres
      ?.lookup(PDFName.of("EmbeddedFiles"), PDFDict)
      ?.lookup(PDFName.of("Names"), PDFArray);
    if (!lista) return salida;
    for (let i = 0; i < lista.size(); i += 2) {
      const clave = lista.lookup(i);
      const nombre =
        clave instanceof PDFHexString || clave instanceof PDFString
          ? clave.decodeText()
          : String(clave);
      const flujo = lista
        .lookup(i + 1, PDFDict)
        .lookup(PDFName.of("EF"), PDFDict)
        .lookup(PDFName.of("F"), PDFRawStream);
      const crudos = Buffer.from(flujo.getContents());
      const filtro = String(flujo.dict.get(PDFName.of("Filter")) ?? "");
      const datos = filtro.includes("FlateDecode") ? inflateSync(crudos) : crudos;
      salida.push({ nombre, texto: datos.toString("utf8") });
    }
    return salida;
  });
}

test.describe("El PDF del pedido, generado en la tablet", () => {
  test("el archivo que sale del navegador es el que dice su SHA-256", async ({ page }) => {
    await conElGenerador(page);
    const r = await generarEnElNavegador(page, 1);
    const archivo = Buffer.from(r.base64, "base64");

    expect(archivo.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(archivo.length).toBe(r.bytes);

    /* La afirmación central, recalculada fuera del navegador. */
    expect(createHash("sha256").update(archivo).digest("hex")).toBe(r.sha256Pdf);

    /* Un documento no puede contener su propio hash. */
    expect(archivo.toString("latin1")).not.toContain(r.sha256Pdf);

    /* Lo que se declara es lo que se pudo comprobar. */
    expect(r.estandar).toBe("no-verificado");

    /* Un pedido con huecos sale con sus huecos impresos. */
    expect(r.marcasDemo).toBeGreaterThan(0);

    expect(r.secciones).toEqual([
      "portada",
      "cliente",
      "prendas",
      "transformacion-del-logotipo",
      "bordado",
      "simulacion-en-tela",
      "cargos",
      "entrega",
      "firma-y-evidencia",
    ]);
  });

  test("el visor puede sacar el logo.svg y el pedido.json del archivo", async ({ page }) => {
    await conElGenerador(page);
    const r = await generarEnElNavegador(page, 1);
    const archivo = Buffer.from(r.base64, "base64");
    const dentro = await adjuntosDelArchivo(archivo);

    expect(dentro.map((a) => a.nombre).sort()).toEqual(["logo.svg", "pedido.json"]);

    const svg = dentro.find((a) => a.nombre === "logo.svg")!.texto;
    expect(svg).toContain("<svg");
    expect(svg).toContain("data-hilo-clave");
    /* Vectorial de verdad: ni un bitmap incrustado dentro del propio vector. */
    expect(svg).not.toContain("data:image/");

    const json = JSON.parse(dentro.find((a) => a.nombre === "pedido.json")!.texto) as {
      folio: string;
      cotizacion: { totales: { total: number } };
    };
    const referencia = await page.evaluate(() => {
      const p = (window as never as { PDFGEN: Generador }).PDFGEN.PEDIDO_DE_EJEMPLO;
      return { folio: p.folio, total: p.cotizacion.totales.total };
    });
    expect(json.folio).toBe(referencia.folio);
    /* El monto del adjunto es el del servidor, sin recalcular. */
    expect(json.cotizacion.totales.total).toBe(referencia.total);

    /* Y lo que el navegador reportó como adjunto coincide con lo que hay. */
    for (const a of r.adjuntos) {
      const real = dentro.find((d) => d.nombre === a.nombre)!;
      expect(createHash("sha256").update(Buffer.from(real.texto, "utf8")).digest("hex")).toBe(
        a.sha256,
      );
    }
  });

  test("el logotipo va dentro como trazado vectorial, no como imagen", async ({ page }) => {
    await conElGenerador(page);
    const r = await generarEnElNavegador(page, 1);
    const archivo = Buffer.from(r.base64, "base64");

    /* Los flujos de contenido van comprimidos: buscar `f*` en los bytes crudos
     * acierta por casualidad. Se descomprimen y se leen los operadores. */
    const dibujo = await operadoresDePagina(archivo);

    /* `f*` es el relleno even-odd: es lo que conserva los huecos del logotipo.
     * Con el relleno nonzero, la contra de una «o» se pintaría sólida. Son dos
     * porque el logotipo del ejemplo tiene dos capas de color. */
    expect((dibujo.match(/^f\*$/gm) ?? []).length).toBe(2);
    /* Y son curvas de verdad, no una poligonal que finge una curva. */
    expect((dibujo.match(/ c$/gm) ?? []).length).toBeGreaterThan(0);
    /* Este pedido no trae fotos: si apareciera una imagen, sería el vector
     * rasterizado, que es justo lo que este documento existe para evitar. */
    expect(archivo.toString("latin1")).not.toContain("/Subtype /Image");
  });

  test("diez generaciones seguidas, cronometradas en el navegador", async ({ page }) => {
    test.setTimeout(120_000);
    await conElGenerador(page);
    const r = await generarEnElNavegador(page, 10);

    const ordenados = [...r.tiempos].sort((a, b) => a - b);
    const mediana = ordenados[Math.floor(ordenados.length / 2)]!;
    console.log(
      `  10 generaciones · min ${ordenados[0]} ms · mediana ${mediana} ms · max ${ordenados[9]} ms · ${(r.bytes / 1024).toFixed(1)} KB`,
    );

    expect(r.tiempos).toHaveLength(10);
    /* Mostrador no espera. Si una generación pasa de dos segundos en la tablet,
     * el botón deja de sentirse como un botón. */
    expect(mediana).toBeLessThan(2000);
    /* Y el archivo tiene que seguir cabiendo en un WhatsApp. */
    expect(r.bytes).toBeLessThan(2 * 1024 * 1024);
  });
});
