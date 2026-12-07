import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sembrarSesion } from "./entrar";

/* LA HUELLA DE LO QUE EL CLIENTE VIO · `src/lib/evidencia-preview.ts`.
 *
 * QUÉ DEMUESTRA ESTA PRUEBA. Que el PNG de la previsualización se captura UNA
 * vez, a tamaño fijo, y que el SHA-256 de ESE ARCHIVO —recalculado después,
 * fuera del navegador, con la implementación de Node— es exactamente el que se
 * enseñó en pantalla. Sin eso, la firma sigue demostrando nada más que alguien
 * firmó.
 *
 * POR QUÉ TIENE QUE CORRER EN UN NAVEGADOR. Dos cosas del módulo no se pueden
 * probar en Node: el lienzo (canvas) y `crypto.subtle`, que solo existe en
 * contexto seguro —`localhost` lo es, la IP de la red de la sucursal no—. Y la
 * afirmación central, "el PNG no depende del `devicePixelRatio` del aparato",
 * se comprueba abriendo DOS contextos con densidades distintas y comparando
 * los bytes.
 *
 * POR QUÉ NO NAVEGA A LA PANTALLA DEL PEDIDO. El enganche en `Paso4Cerrar.tsx`
 * es de otro agente y todavía no existe. Esto prueba el módulo dentro del
 * navegador, contra el sitio ya construido; la prueba de pantalla se agrega
 * encima cuando el enganche esté, sin tocar nada de aquí.
 *
 * El módulo se empaqueta al vuelo con esbuild y se inyecta como `window.EV`:
 * lo que se prueba es EL CÓDIGO DEL REPO, no una copia escrita en la prueba. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function moduloEmpaquetado(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/lib/evidencia-preview.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "EV",
    target: "es2022",
    platform: "browser",
    alias: { "@": path.join(RAIZ, "src") },
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

/** Tipo mínimo de lo que la prueba usa de `window.EV`. */
type ModuloEnLaPagina = {
  capturarPosicion: (e: {
    fotoSrc: string | null;
    bordadoSrc: string | null;
    posicion: { xPct: number; yPct: number };
    anchoPct: number | null;
  }) => Promise<{
    png: string;
    ancho: number;
    alto: number;
    sha256: string;
    hashCorto: string;
    estado: string;
    aviso: string | null;
  }>;
  sha256DeDataUrl: (d: string) => Promise<{ hex: string; calculada: boolean }>;
  LIENZO_EVIDENCIA: { ancho: number; alto: number };
};

declare global {
  interface Window {
    EV: ModuloEnLaPagina;
  }
}

async function conModulo(page: Page): Promise<void> {
  await sembrarSesion(page);
  await page.goto("/");
  await page.addScriptTag({ content: await moduloEmpaquetado() });
  await expect.poll(() => page.evaluate(() => typeof window.EV)).toBe("object");
}

/** Captura una previsualización con la foto de la prenda y el arte del bordado
 *  dibujados al vuelo dentro de la página —así no entran binarios al repo— y
 *  con colores planos, que son deterministas: el mismo PNG en cada corrida. */
async function capturar(page: Page, anchoPct = 22) {
  return page.evaluate(async (pct) => {
    const prenda = document.createElement("canvas");
    prenda.width = 600;
    prenda.height = 800;
    const p = prenda.getContext("2d")!;
    p.fillStyle = "rgb(30,60,120)";
    p.fillRect(0, 0, 600, 800);
    p.fillStyle = "rgb(20,40,90)";
    p.fillRect(0, 520, 600, 280);

    const arte = document.createElement("canvas");
    arte.width = 200;
    arte.height = 120;
    const a = arte.getContext("2d")!;
    a.fillStyle = "rgb(246,200,42)";
    a.fillRect(0, 0, 200, 120);
    a.fillStyle = "rgb(196,30,42)";
    a.fillRect(20, 20, 80, 80);

    return window.EV.capturarPosicion({
      fotoSrc: prenda.toDataURL("image/png"),
      bordadoSrc: arte.toDataURL("image/png"),
      posicion: { xPct: 34, yPct: 28 },
      anchoPct: pct,
    });
  }, anchoPct);
}

test.describe("La previsualización que se firma", () => {
  test("se captura a tamaño fijo y su PNG guardado vuelve a dar el mismo SHA-256", async ({
    page,
  }, testInfo) => {
    await conModulo(page);

    const captura = await capturar(page);

    /* 1. Se capturó de verdad, con lienzo y con huella. */
    expect(captura.estado).toBe("capturada");
    expect(captura.aviso).toBeNull();
    expect(captura.png.startsWith("data:image/png;base64,")).toBe(true);

    /* 2. Tamaño FIJO. El proyecto corre en un iPad con densidad 2: si el lienzo
     *    siguiera al `devicePixelRatio`, aquí saldría 1800 x 2400. */
    const dpr = await page.evaluate(() => window.devicePixelRatio);
    /*    La pantalla de 1920 × 1080 (2026-10-15) es de densidad 1: ahí el tamaño
     *    fijo no se distingue del natural, y lo cubre la prueba de las dos
     *    densidades (1 y 3) de abajo. En el iPad la densidad tiene que ser > 1. */
    if (testInfo.project.name === "ipad") expect(dpr).toBeGreaterThan(1);
    else expect(dpr).toBe(1);
    expect(captura.ancho).toBe(900);
    expect(captura.alto).toBe(1200);

    /* 3. LA COMPROBACIÓN DE ENTREGA. El PNG guardado se vuelve a hashear —aquí,
     *    en Node, con otra implementación de SHA-256— y tiene que dar el mismo
     *    hash que el módulo enseñó en pantalla. */
    const base64 = captura.png.slice(captura.png.indexOf(",") + 1);
    const recalculado = createHash("sha256").update(Buffer.from(base64, "base64")).digest("hex");
    expect(recalculado).toBe(captura.sha256);

    /* 4. Y el hash corto que se enseña bajo la previsualización son sus 8
     *    primeros hex: lo que una persona puede cotejar contra el papel. */
    expect(captura.hashCorto).toHaveLength(8);
    expect(captura.sha256.startsWith(captura.hashCorto)).toBe(true);

    /* 5. Recalcular el hash del ARCHIVO, cuantas veces sea, da lo mismo. Lo que
     *    nunca se hace es volver a DIBUJARLO: ver la cabecera del módulo. */
    const otraVez = await page.evaluate((png) => window.EV.sha256DeDataUrl(png), captura.png);
    expect(otraVez.hex).toBe(captura.sha256);
  });

  test("el mismo pedido en dos tablets de distinta densidad da el mismo archivo", async ({
    browser,
  }) => {
    const js = await moduloEmpaquetado();
    const huellas: string[] = [];

    for (const deviceScaleFactor of [1, 3]) {
      const contexto = await browser.newContext({
        viewport: { width: 1080, height: 810 },
        deviceScaleFactor,
      });
      const page = await contexto.newPage();
      await sembrarSesion(page);
      await page.goto("/");
      await page.addScriptTag({ content: js });
      const captura = await capturar(page);
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(deviceScaleFactor);
      expect(captura.ancho).toBe(900);
      huellas.push(captura.sha256);
      await contexto.close();
    }

    /* Esta es la razón de que el lienzo no mire el DPR: si mirara, estas dos
     * huellas serían distintas y la evidencia de la sucursal A no verificaría
     * contra la de la sucursal B. */
    expect(huellas[0]).toBe(huellas[1]);
  });

  test("si cambia lo que se dibuja, cambia la huella", async ({ page }) => {
    await conModulo(page);

    const a = await capturar(page, 22);
    const b = await capturar(page, 26);

    /* Un bordado 4 puntos más grande es otra previsualización, y la huella lo
     * dice. Una huella que no distinguiera esto no serviría para nada. */
    expect(a.sha256).not.toBe(b.sha256);
    expect(a.estado).toBe("capturada");
    expect(b.estado).toBe("capturada");
  });
});
