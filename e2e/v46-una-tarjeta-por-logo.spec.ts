import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  usarTodosYContinuar, pasarTuLogo } from "./entrar";

/* v46 · UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche).
 *
 * Llega el logotipo (aquí, «Desde esta tablet») → UNA tarjeta «Así quedó · N
 * hilos» con [Usar] y [Corregir] → [Usar] lleva directo al estudio. Meta: ≤ 2
 * toques desde que llega hasta el estudio. Sin la cadena vieja «¿Así está
 * bien?» → arreglo → «Estudio de hilos».
 *   REPRO_URL=http://localhost:8110 npx playwright test -c e2e/v46-una-tarjeta.config.ts */

const CAPS = process.env["CAPS"];
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const LOGO = readFileSync("evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg");
/* Las fotos de entrenamiento no viajan en git: en una copia aislada (worktree)
 * se leen de la carpeta principal del repo. */
const FOTO_01 = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg";
const LOGO_2 = readFileSync(existsSync(FOTO_01) ? FOTO_01 : `../../../${FOTO_01}`);

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function hastaLaTarjeta(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: "escudo.jpeg",
    mimeType: "image/jpeg",
    buffer: LOGO,
  });
  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta).toBeVisible({ timeout: 120_000 });
  return tarjeta;
}

test("llega el logotipo: una tarjeta y [Usar] lleva al estudio en 1 toque", async ({
  page,
}, info) => {
  const tarjeta = await hastaLaTarjeta(page);
  /* UNA sola tarjeta, sin las pantallas de la cadena vieja. */
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(1);
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toHaveCount(0);
  await expect(
    tarjeta.getByRole("heading", { name: /Así quedó · (\d+ hilos?|leyendo)/ }),
  ).toBeVisible();
  await expect(tarjeta.getByTestId("tarjeta-del-logotipo-imagen")).toBeVisible();
  await expect(tarjeta.getByTestId("tarjeta-cargo")).toContainText("Digitalización");
  await expect(tarjeta.getByTestId("tarjeta-corregir")).toBeVisible();
  if (CAPS) await page.screenshot({ path: `${CAPS}/tarjeta-${info.project.name}.png` });

  let toques = 0;
  /* [Usar] vive en la barra única de abajo (DEFINIDO 2026-12-01 noche). */
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  toques++;
  /* 2026-12-14: [Usar] encadena los hilos; «Elegir después» es un toque más. */
  if (await cruzarLosHilos(page)) toques++;
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado", { timeout: 15_000 });
  /* El logotipo llega listo para arrastrar. */
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(1);
  expect(toques).toBeLessThanOrEqual(2);
  console.log(`[v46-tarjeta] toques desde que llega hasta el estudio: ${toques}`);
  if (CAPS) await page.screenshot({ path: `${CAPS}/estudio-${info.project.name}.png` });
});

/** El botón entero dentro de la ventana y sin nada encima (la barra de abajo). */
async function aLaVistaSinDesplazar(page: Page, testId: string) {
  const b = page.getByTestId(testId).first();
  const caja = await b.boundingBox();
  expect(caja, `${testId} sin caja`).not.toBeNull();
  const vp = page.viewportSize()!;
  expect(caja!.y).toBeGreaterThanOrEqual(0);
  expect(caja!.y + caja!.height).toBeLessThanOrEqual(vp.height);
  const encima = await b.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    return [r.top + 4, r.top + r.height / 2, r.bottom - 4].every((y) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && (hit === el || el.contains(hit));
    });
  });
  expect(encima, `${testId} tapado`).toBe(true);
}

test("la tarjeta cabe entera: [Usar] y [Corregir] sin desplazar, título «Así quedó tu logotipo»", async ({
  page,
}, info) => {
  const tarjeta = await hastaLaTarjeta(page);
  await expect(tarjeta.getByTestId("tarjeta-cargo")).toBeVisible();
  await page.waitForTimeout(600);
  await aLaVistaSinDesplazar(page, "tarjeta-usar");
  await aLaVistaSinDesplazar(page, "tarjeta-corregir");
  await expect(page.getByText("Así quedó tu logotipo").first()).toBeVisible();
  await expect(page.getByText("Arreglo del logotipo", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("tira-de-posiciones")).toHaveCount(0);
  if (CAPS) await page.screenshot({ path: `${CAPS}/sin-desplazar-${info.project.name}.png` });
});

test("dos logotipos a la vez: rejilla, [Usar todos] y los dos en la tira del estudio", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, [
    { name: "escudo.jpeg", mimeType: "image/jpeg", buffer: LOGO },
    { name: "foto-01.jpeg", mimeType: "image/jpeg", buffer: LOGO_2 },
  ]);
  const lote = page.getByTestId("lote-de-logotipos");
  await expect(lote).toBeVisible({ timeout: 120_000 });
  await expect(lote.getByTestId("tarjeta-del-lote")).toHaveCount(2);
  await expect(lote.getByTestId("lote-corregir")).toHaveCount(2);
  await page.waitForTimeout(600);
  await aLaVistaSinDesplazar(page, "lote-usar-todos");
  if (CAPS) await page.screenshot({ path: `${CAPS}/lote-${info.project.name}.png` });
  await usarTodosYContinuar(page, 2);
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado", { timeout: 180_000 });
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(2, { timeout: 60_000 });
  if (CAPS) await page.screenshot({ path: `${CAPS}/lote-estudio-${info.project.name}.png` });
});

test("[Corregir] abre el arreglo sin perder el logotipo", async ({ page }, info) => {
  const tarjeta = await hastaLaTarjeta(page);
  await tarjeta.getByTestId("tarjeta-corregir").click();
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible({ timeout: 15_000 });
  if (CAPS) await page.screenshot({ path: `${CAPS}/corregir-${info.project.name}.png` });
});
