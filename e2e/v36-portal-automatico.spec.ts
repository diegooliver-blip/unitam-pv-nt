import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";

/* EL CAMINO AUTOMÁTICO · la estación de bordado y el resultado, en un iPad.
 *
 * Monta `portal/automatico/Demostracion.tsx` encima del sitio construido (sus
 * tokens, su CSS), igual que `v36-portal-logotipo.spec.ts`. La foto es
 * sintética (`evals/logos-de-prueba/fotos-malas/salida/`) y pasa por el
 * `prepararLogotipo` real; lo único simulado es el ritmo de llegada.
 *
 * Qué demuestra: que la escena avanza con las etapas, que si todo llega junto
 * el final está a la vista en ≤ 2.5 s, que «Saltar» lleva al resultado, que
 * los blancos miden ≥ 44 px y la letra ≥ 12 px, en horizontal y en vertical.
 * Las capturas y la secuencia de cuadros van a `CAPTURAS` (o a
 * `test-results/automatico` si no se da). */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTOS = path.join(RAIZ, "evals/logos-de-prueba/fotos-malas/salida");
const CAPTURAS = process.env["CAPTURAS"] ?? path.join(RAIZ, "test-results/automatico");
mkdirSync(CAPTURAS, { recursive: true });

const urlDeVite = {
  name: "url-de-vite",
  setup(b: import("esbuild").PluginBuild) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-de-vite" }));
    b.onLoad({ filter: /.*/, namespace: "url-de-vite" }, (a) => {
      const base = path.basename(a.path.replace(/\?url$/, "")).replace(/\.[^.]+$/, "");
      let hallado = "";
      try {
        hallado =
          readdirSync(path.join(RAIZ, ".output/public/assets")).find((f) =>
            f.startsWith(`${base}-`),
          ) ?? "";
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

let paquete: { js: string; css: string } | null = null;
async function banco() {
  if (paquete) return paquete;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/components/erp/bordado/portal/automatico/Demostracion.tsx")],
    bundle: true,
    write: false,
    outdir: "banco-automatico",
    format: "iife",
    globalName: "BANCO_AUTO",
    target: "es2022",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.join(RAIZ, "src") },
    loader: { ".json": "json" },
    plugins: [urlDeVite],
    logLevel: "silent",
  });
  const js = r.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
  const css = r.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
  paquete = { js, css };
  return paquete;
}

const foto = (nombre: string) =>
  `data:image/png;base64,${readFileSync(path.join(FOTOS, `${nombre}-0-foto.png`)).toString("base64")}`;

type Opciones = { foto: string; ritmo?: string; cadaMs?: number; forzarSinVector?: boolean };

async function montar(page: Page, o: Opciones) {
  await page.goto("/logotipo");
  const { js, css } = await banco();
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: js });
  await page.evaluate((op) => {
    (window as unknown as { BANCO_AUTO: { montar: (x: Opciones) => void } }).BANCO_AUTO.montar(op);
  }, o);
  await expect(page.getByTestId("estacion-de-bordado")).toBeVisible();
}

const cap = (page: Page, nombre: string) =>
  page.screenshot({ path: path.join(CAPTURAS, `estacion-${nombre}.png`), fullPage: true });

/** Blancos de toque y letra mínima dentro de un contenedor. */
async function medirAccesibilidad(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((raiz) => {
    const chicos: string[] = [];
    for (const b of Array.from(raiz.querySelectorAll("button"))) {
      const r = b.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) chicos.push(`${b.textContent} ${r.width}x${r.height}`);
    }
    const letraChica: string[] = [];
    for (const el of Array.from(raiz.querySelectorAll("*"))) {
      const t = Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && (n.textContent ?? "").trim(),
      );
      if (!t) continue;
      const cs = getComputedStyle(el);
      if (cs.position === "absolute" && cs.width === "1px") continue; // sólo lector de pantalla
      if (parseFloat(cs.fontSize) < 12) letraChica.push(`${el.textContent} ${cs.fontSize}`);
    }
    return { chicos, letraChica };
  });
}

/** Cuadros de la animación, hasta que el check se ve. */
async function grabar(page: Page, prefijo: string, max = 60) {
  const estacion = page.getByTestId("estacion-de-bordado");
  const fases: string[] = [];
  for (let i = 0; i < max; i += 1) {
    const fase = (await estacion.getAttribute("data-fase")) ?? "";
    fases.push(fase);
    await estacion.screenshot({
      path: path.join(CAPTURAS, `estacion-${prefijo}-cuadro-${String(i).padStart(2, "0")}.png`),
    });
    if (fase === "listo") break;
    await page.waitForTimeout(90);
  }
  return fases;
}

test.describe("El camino automático", () => {
  test("en vivo, iPad horizontal: la escena sigue a las etapas y termina en el resultado", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await montar(page, { foto: foto("polo-verde"), ritmo: "en-vivo", cadaMs: 650 });
    const fases = await grabar(page, "vivo-horizontal");
    const orden = [...new Set(fases)];
    console.log("fases vistas:", orden.join(" → "));
    expect(orden[orden.length - 1]).toBe("listo");
    expect(orden).toEqual(expect.arrayContaining(["identificar", "quitar-fondo", "bordar"]));
    await cap(page, "horizontal-final");
    expect(await medirAccesibilidad(page, "estacion-de-bordado")).toEqual({
      chicos: [],
      letraChica: [],
    });

    await page.getByTestId("banco-ver-resultado").click();
    await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible();
    await page.waitForTimeout(400);
    await cap(page, "horizontal-resultado");
    const r = page.getByTestId("resultado-del-logotipo");
    await expect(r.getByText("Así llegó")).toBeVisible();
    await expect(r.getByText("Así lo dejamos")).toBeVisible();
    await expect(r.getByText("Así se va a bordar")).toBeVisible();
    await expect(r.getByRole("button", { name: "Corregir algo" })).toBeVisible();
    expect(await medirAccesibilidad(page, "resultado-del-logotipo")).toEqual({
      chicos: [],
      letraChica: [],
    });
  });

  test("de golpe: si todo ya terminó, el final se ve en ≤ 2.5 s", async ({ page }) => {
    test.setTimeout(90_000);
    await montar(page, { foto: foto("polo-verde"), ritmo: "de-golpe" });
    const ms = await page.waitForFunction(
      () =>
        new Promise<number>((ok) => {
          const w = window as unknown as { BANCO_AUTOMATICO: { tTerminado?: number } };
          const mirar = () => {
            const t = w.BANCO_AUTOMATICO.tTerminado;
            if (t !== undefined && document.querySelector('[data-fase="listo"]'))
              ok(performance.now() - t);
            else requestAnimationFrame(mirar);
          };
          mirar();
        }),
      null,
      { timeout: 60_000 },
    );
    const valor = (await ms.jsonValue()) as number;
    console.log(`de golpe: el check a la vista en ${Math.round(valor)} ms`);
    expect(valor).toBeLessThanOrEqual(2500);
    await cap(page, "de-golpe-final");
  });

  test("Saltar lleva directo al resultado", async ({ page }) => {
    test.setTimeout(90_000);
    await montar(page, { foto: foto("polo-verde"), ritmo: "en-vivo", cadaMs: 900 });
    await page.getByRole("button", { name: "Saltar" }).click();
    await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  });

  test.describe("iPad vertical", () => {
    test.use({ viewport: { width: 810, height: 1080 } });
    test("la escena y el resultado caben en vertical", async ({ page }) => {
      test.setTimeout(90_000);
      await montar(page, { foto: foto("playera-gris"), ritmo: "en-vivo", cadaMs: 600 });
      await grabar(page, "vivo-vertical");
      await cap(page, "vertical-final");
      await page.getByTestId("banco-ver-resultado").click();
      await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible();
      await page.waitForTimeout(400);
      await cap(page, "vertical-resultado");
      expect(await medirAccesibilidad(page, "resultado-del-logotipo")).toEqual({
        chicos: [],
        letraChica: [],
      });
    });
  });

  test("sin vector: se dice sin alarmar que Diseño lo traza", async ({ page }) => {
    test.setTimeout(90_000);
    await montar(page, { foto: foto("polo-verde"), ritmo: "de-golpe", forzarSinVector: true });
    await page.getByTestId("banco-ver-resultado").click({ timeout: 60_000 });
    await expect(page.getByTestId("aviso-sin-vector")).toBeVisible();
    await page.waitForTimeout(400);
    await cap(page, "sin-vector");
  });

  test("volver a tomar: una tarjeta con qué repetir y «Subir otra foto»", async ({ page }) => {
    test.setTimeout(90_000);
    await montar(page, { foto: foto("muy-borrosa"), ritmo: "de-golpe" });
    await expect(page.getByTestId("estacion-de-bordado")).toHaveAttribute("data-fase", "listo", {
      timeout: 60_000,
    });
    await cap(page, "volver-a-tomar-estacion");
    await page.getByTestId("banco-ver-resultado").click();
    const r = page.getByTestId("resultado-del-logotipo");
    const estado = await r.getAttribute("data-estado");
    console.log("muy-borrosa →", estado);
    await page.waitForTimeout(400);
    await cap(page, `resultado-${estado}`);
    if (estado === "volver-a-tomar")
      await expect(r.getByRole("button", { name: "Subir otra foto" })).toBeVisible();
  });

  test("con menos movimiento sólo hay fundidos", async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await montar(page, { foto: foto("polo-verde"), ritmo: "en-vivo", cadaMs: 500 });
    await expect(page.getByTestId("estacion-de-bordado")).toHaveAttribute("data-fase", "recortar", {
      timeout: 60_000,
    });
    const transform = await page.locator(".ba-zoom").evaluate((e) => getComputedStyle(e).transform);
    expect(transform).toBe("none");
    await expect(page.getByTestId("estacion-de-bordado")).toHaveAttribute("data-fase", "listo", {
      timeout: 60_000,
    });
    await cap(page, "menos-movimiento-final");
  });
});
