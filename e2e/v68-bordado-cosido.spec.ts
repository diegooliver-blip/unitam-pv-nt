import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v68 · EL BORDADO ENTRA COSIDO (Diego, 2026-10-28): «que en el botón de
 * GENERAR BORDADO PERSONALIZADO ya se aplique realmente el bordado en la
 * prenda… con una animación… literalmente pegada a la prenda».
 *
 * El toque de «Generar» es el mismo (intocable). Después: el bordado realista
 * entra cosido (data-cosido="cosiendo" → "listo") y el hilo hereda la luz de la
 * foto de la prenda (data-tela="si"). Capturas antes / durante / después. */

const PUERTO = process.env.E2E_URL ?? "http://localhost:4173";
test.use({ baseURL: PUERTO });

test.beforeEach(() => {
  test.slow();
});

async function hastaGenerar(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await page.getByTestId("logotipo-para-asignar").first().click();
  await page.locator('[data-testid^="mas-posiciones-Pecho"]').first().click();
  await page.getByTestId("posicion-top").and(page.locator(":enabled")).first().click();
  await page.getByTestId("continuar-posiciones").click();
}

/** Registra en la página cada valor de data-cosido (con su hora y su
 *  elemento) de los bordados realistas que aparezcan. */
async function grabarCosido(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __cosido: { v: string; t: number; visor: boolean; id: number }[];
    };
    w.__cosido = [];
    const ids = new WeakMap<Element, number>();
    const ultimo = new WeakMap<Element, string>();
    const ver = (el: Element) => {
      const v = el.getAttribute("data-cosido");
      if (!v || el.getAttribute("data-realista") === null || ultimo.get(el) === v) return;
      ultimo.set(el, v);
      if (!ids.has(el)) ids.set(el, w.__cosido.length + 1);
      const visor = !!el.closest('[data-testid="visor-de-vistas"]');
      w.__cosido.push({ v, t: performance.now(), visor, id: ids.get(el)! });
    };
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "attributes") ver(m.target as Element);
        for (const n of m.addedNodes)
          if (n instanceof Element) {
            ver(n);
            n.querySelectorAll("[data-cosido]").forEach(ver);
          }
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-cosido"],
    });
  });
}

type Paso = { v: string; t: number; visor: boolean; id: number };
const pasos = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cosido: Paso[] }).__cosido);

/** Cuánto duró «cosiendo» antes de «listo» (ms) en el mismo bordado, en la
 *  rejilla o en el visor. −1 si nunca cosió. */
function duracionCosiendo(seq: Paso[], visor: boolean): number {
  const ini = seq.find((x) => x.visor === visor && x.v === "cosiendo");
  const fin = ini && seq.find((x) => x.id === ini.id && x.v === "listo" && x.t > ini.t);
  return ini && fin ? fin.t - ini.t : -1;
}

test.describe("con movimiento (la animación sí corre)", () => {
  test.use({ reducedMotion: "no-preference" });

  test("generar: el bordado entra cosido y queda pegado a la tela", async ({ page }, info) => {
    await hastaGenerar(page);
    await page.screenshot({ path: info.outputPath("v68-antes.png") });
    await grabarCosido(page);
    await page.getByTestId("generar-bordado").click();
    const render = page.getByTestId("render-de-prenda").first();
    await expect(render).toBeVisible();
    const realista = render.locator('[data-realista="si"]').first();
    await expect(realista).toBeVisible({ timeout: 15_000 });
    await expect(realista).toHaveAttribute("data-cosido", "cosiendo", { timeout: 15_000 });
    await page.screenshot({ path: info.outputPath("v68-durante.png") });
    await expect(realista).toHaveAttribute("data-cosido", "listo", { timeout: 8_000 });
    await expect(realista).toHaveAttribute("data-tela", "si", { timeout: 8_000 });
    /* El reloj arranca con el lienzo listo, no en el toque: la aguja se ve
     * trabajar un tiempo medible (2.4 s de animación; ≥ 1 s con holgura). */
    const seq = await pasos(page);
    expect(duracionCosiendo(seq, false), JSON.stringify(seq)).toBeGreaterThanOrEqual(1_000);
    /* Mientras se preparaba no se enseñó el arte plano: o «esperando» o
     * directo a «cosiendo», nunca «listo» primero. */
    expect(seq.find((x) => !x.visor)?.v).not.toBe("listo");
    await render.scrollIntoViewIfNeeded();
    await render.screenshot({ path: info.outputPath("v68-despues.png") });

    /* El visor de 4 vistas también cose (su vista activa, a 2048 px). */
    await render.getByRole("button", { name: /4 vistas/ }).click();
    const visor = page.getByTestId("visor-de-vistas");
    await expect(visor).toBeVisible();
    const enVisor = visor.locator('[data-activa] [data-realista="si"]').first();
    await expect(enVisor).toHaveAttribute("data-cosido", "listo", { timeout: 20_000 });
    const seq2 = await pasos(page);
    expect(duracionCosiendo(seq2, true), JSON.stringify(seq2)).toBeGreaterThanOrEqual(1_000);
    await visor.screenshot({ path: info.outputPath("v68-visor.png") });
  });
});

test("prefers-reduced-motion: sin animación, misma imagen final", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hastaGenerar(page);
  await grabarCosido(page);
  await page.getByTestId("generar-bordado").click();
  const realista = page
    .getByTestId("render-de-prenda")
    .first()
    .locator('[data-realista="si"]')
    .first();
  await expect(realista).toHaveAttribute("data-cosido", "listo", { timeout: 15_000 });
  /* Con «reduce» nunca pasa por «cosiendo». */
  expect((await pasos(page)).some((x) => x.v === "cosiendo")).toBe(false);
});
