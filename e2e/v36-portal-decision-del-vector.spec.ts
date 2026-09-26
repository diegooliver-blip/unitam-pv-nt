import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readdirSync } from "node:fs";

/* EL PORTAL YA PASA POR `prepararLogotipo`, y esa cadena importa el motor de
 * trazo como `…wasm?url` (convención de Vite). Esbuild no la conoce: aquí se
 * resuelve al MISMO asset que sirve el sitio construido (`.output/public/
 * assets`), así el banco traza con el vtracer real y no con un respaldo. */
const urlDeVite = {
  name: "url-de-vite",
  setup(b: import("esbuild").PluginBuild) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-de-vite" }));
    b.onLoad({ filter: /.*/, namespace: "url-de-vite" }, (a) => {
      const base = path.basename(a.path.replace(/\?url$/, "")).replace(/\.[^.]+$/, "");
      const dir = path.join(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
        ".output/public/assets",
      );
      let hallado = "";
      try {
        hallado = readdirSync(dir).find((f) => f.startsWith(`${base}-`)) ?? "";
      } catch {
        hallado = "";
      }
      return {
        contents: `export default ${JSON.stringify(hallado ? `/assets/${hallado}` : "")};`,
        loader: "js",
      };
    });
  },
};

/* LA PARADA 3 DECIDE, NO CONFIRMA.
 *
 * Qué demuestra: que el vector se APRUEBA o se RECHAZA con dos botones que no
 * vienen puestos; que la confianza del vectorizado se MIDE de verdad
 * (`src/lib/vector/confianza.ts`): pasa por «midiendo…» y luego enseña el % con
 * su veredicto y sus motivos, y ese mismo número sale en la elección; que
 * al rechazar aparecen las dos alternas con su miniatura; que nada sale del
 * portal hasta elegir; y que lo elegido sale declarado como no aprobado.
 *
 * Monta el portal con el banco de `portal/Demostracion.tsx`, igual que
 * `v36-portal-logotipo.spec.ts`: el código que se prueba es el del repo. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function banco(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/components/erp/bordado/portal/Demostracion.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "BANCO",
    target: "es2022",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.join(RAIZ, "src") },
    loader: { ".json": "json" },
    plugins: [urlDeVite],
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

type Salida = {
  marca: string | null;
  svg: string | null;
  vector: unknown;
  recortePng: string;
  toques: number;
  eleccion: {
    arte: string;
    confianzaDelVector: number | null;
    veredictoDelVector: string | null;
    vectorRechazado: boolean;
    png: string | null;
    declaracion: string | null;
  };
};

const portal = (page: Page) => page.getByTestId("portal-del-logotipo");
const toques = async (page: Page) => Number(await portal(page).getAttribute("data-taps"));
const salida = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { SALIDA_DEL_PORTAL?: Salida }).SALIDA_DEL_PORTAL ?? null,
  );

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/portal", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Hasta la parada 3 con el vector ya trazado: dos toques. */
async function llegarAlVector(page: Page) {
  await page.goto("/logotipo");
  await page.addScriptTag({ content: await banco() });
  await page.evaluate(() => {
    (window as unknown as { BANCO: { montar: (o: object) => void } }).BANCO.montar({});
  });
  await page.getByTestId("confirmar-recorte").click();
  await page.getByTestId("elegir-fondo-quitado").click();
  await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("sello-fidelidad")).not.toHaveAttribute(
    "data-veredicto",
    "midiendo",
    { timeout: 30_000 },
  );
  expect(await toques(page)).toBe(2);
}

test.describe("La decisión del vector", () => {
  test("la confianza se mide y aprobar es el tercer toque", async ({ page }, info) => {
    await llegarAlVector(page);

    /* LA CONFIANZA, MEDIDA: primero «midiendo…», luego el % real. */
    const conf = page.getByTestId("confianza-del-vector");
    await expect(conf).toBeVisible();
    await expect(conf).toHaveAttribute("data-estado", "medida", { timeout: 30_000 });
    await expect(conf).toHaveAttribute("data-veredicto", /^(alta|media|baja)$/);
    await expect(conf).toContainText(/\d+\s?%/);
    await expect(conf).toContainText(/Confianza (alta|media|baja)/);
    const pct = Number(await conf.getAttribute("data-confianza"));
    expect(pct).toBeGreaterThanOrEqual(0);
    expect(pct).toBeLessThanOrEqual(100);

    /* NINGUNO DE LOS DOS VIENE PUESTO, y los dos miden 44 px como mínimo. */
    const decision = page.getByTestId("decision-del-vector");
    await expect(decision).toHaveAttribute("data-estado", "sin-decidir");
    for (const id of ["confirmar-vector", "rechazar-vector"]) {
      const b = page.getByTestId(id);
      await expect(b).toBeEnabled();
      const caja = await b.boundingBox();
      expect(caja!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByTestId("confirmar-vector")).toHaveText(/Aprobar vector/);
    await expect(page.getByTestId("alternas-del-arte")).toHaveCount(0);
    expect(await salida(page)).toBeNull();
    await capturar(page, info, "decision-1-sin-decidir");

    await page.getByTestId("confirmar-vector").click();
    expect(await toques(page)).toBe(3);
    await expect(decision).toHaveAttribute("data-estado", "aprobado");
    await expect(portal(page)).toHaveAttribute("data-arte", "vector-aprobado");

    const s = await salida(page);
    expect(s).not.toBeNull();
    expect(s!.marca).toBeNull();
    expect(s!.svg).toBeTruthy();
    expect(s!.eleccion.arte).toBe("vector-aprobado");
    expect(s!.eleccion.declaracion).toBeNull();
    expect(s!.eleccion.png).toBeNull();
    /* El número que salió es el mismo que se enseñó. */
    expect(s!.eleccion.confianzaDelVector).not.toBeNull();
    expect(Math.round(s!.eleccion.confianzaDelVector! * 100)).toBe(pct);
    expect(s!.eleccion.veredictoDelVector).toMatch(/^(alta|media|baja)$/);
    await capturar(page, info, "decision-2-aprobado");
  });

  test("rechazar abre las dos alternas y el recorte original viaja declarado", async ({
    page,
  }, info) => {
    await llegarAlVector(page);
    await expect(page.getByTestId("confianza-del-vector")).toHaveAttribute(
      "data-estado",
      "medida",
      { timeout: 30_000 },
    );

    await page.getByTestId("rechazar-vector").click();
    expect(await toques(page)).toBe(3);
    await expect(page.getByTestId("decision-del-vector")).toHaveAttribute(
      "data-estado",
      "rechazado",
    );

    /* RECHAZAR NO DECIDE: no sale nada hasta elegir, y el vector se puede
     * aprobar todavía. */
    expect(await salida(page)).toBeNull();
    await expect(page.getByTestId("confirmar-vector")).toBeEnabled();
    await expect(page.getByTestId("alternas-del-arte")).toBeVisible();
    for (const id of ["recorte-original", "logotipo-paso-2"]) {
      const img = page.getByTestId(`miniatura-${id}`);
      await expect(img).toBeVisible();
      expect(await img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      const caja = await page.getByTestId(`usar-${id}`).boundingBox();
      expect(caja!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByTestId("usar-recorte-original")).toHaveText(/Usar el recorte original/);
    await expect(page.getByTestId("usar-logotipo-paso-2")).toHaveText(
      /Usar el logotipo del paso 2/,
    );
    await capturar(page, info, "decision-3-rechazado-alternas");

    await page.getByTestId("usar-recorte-original").click();
    expect(await toques(page)).toBe(4);
    await expect(page.getByTestId("arte-elegido")).toContainText("No es un vector aprobado");
    await expect(page.getByTestId("marca-sin-vectorizar")).toContainText("recorte original");
    await expect(page.getByTestId("confirmar-vector")).toBeDisabled();
    await expect(portal(page)).toHaveAttribute("data-arte", "recorte-original");

    const s = await salida(page);
    expect(s!.marca).toBe("sin-vectorizar");
    expect(s!.svg).toBeNull();
    expect(s!.vector).toBeNull();
    expect(s!.eleccion.arte).toBe("recorte-original");
    expect(s!.eleccion.vectorRechazado).toBe(true);
    expect(s!.eleccion.png).toBe(s!.recortePng);
    expect(s!.eleccion.declaracion).toMatch(/NO es un vector aprobado/);
    expect(s!.eleccion.declaracion).toMatch(/confianza del vectorizado \d+ %/);
    await capturar(page, info, "decision-4-recorte-original");
  });

  test("rechazar y elegir el logotipo del paso 2", async ({ page }, info) => {
    await llegarAlVector(page);
    await page.getByTestId("rechazar-vector").click();
    await page.getByTestId("usar-logotipo-paso-2").click();
    expect(await toques(page)).toBe(4);
    await expect(page.getByTestId("alterna-logotipo-paso-2")).toHaveAttribute("data-elegida", "si");
    await expect(portal(page)).toHaveAttribute("data-arte", "logotipo-paso-2");

    const s = await salida(page);
    expect(s!.marca).toBe("sin-vectorizar");
    expect(s!.eleccion.arte).toBe("logotipo-paso-2");
    /* En el paso 2 se quitó el fondo: lo que viaja NO es el recorte con fondo. */
    expect(s!.eleccion.png).toBeTruthy();
    expect(s!.eleccion.png).not.toBe(s!.recortePng);
    expect(s!.eleccion.declaracion).toMatch(/paso 2/);
    await capturar(page, info, "decision-5-logotipo-paso-2");
  });
});
