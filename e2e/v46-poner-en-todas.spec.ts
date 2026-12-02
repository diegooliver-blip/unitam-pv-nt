import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  encabezadoDelCierre,
  tocarPunto,
} from "./entrar";

/* v46 · «PONER EN LAS OTRAS 2 PRENDAS» desde el estudio (2026-12-01).
 * Pedido industrial real: filipina + overol + camisa. Un logotipo en la
 * filipina, un toque y queda en las tres (misma lógica que el interruptor
 * «Aplicar logotipo a todas las familias» de la revisión).
 *   E2E_URL=http://localhost:8113 npx playwright test -c playwright.sin-servidor.config.ts e2e/v46-poner-en-todas.spec.ts */

const CAPS = process.env["CAPS"];
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const LOGO = readFileSync("evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg");
const PEDIDO = [
  ["FICBU00L2801U", 2],
  ["OVISMLCA3811C", 3],
  ["CACSPMLB5501C", 4],
] as const;

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("un logotipo en una prenda → «Poner en las otras 2» → 3 de 3 y cobro por las 3", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE INDUSTRIAL");
  for (const [sku, piezas] of PEDIDO) await alCarrito(page, sku, piezas);
  await page.getByTestId("ver-pedido-y-continuar").click();
  /* Con 0 logotipos, «Personalizar logotipo» va fijo al pie de la hoja (v46). */
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  await hoja
    .getByRole("button", { name: /^Personalizar logotipo$/ })
    .first()
    .click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, { name: "escudo.jpeg", mimeType: "image/jpeg", buffer: LOGO });
  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta).toBeVisible({ timeout: 120_000 });
  /* [Usar] vive en la barra única de abajo (DEFINIDO 2026-12-01 noche). */
  await page.getByTestId("tarjeta-usar").click();
  await tocarPunto(page, "Pecho izquierdo");

  /* La tira: la filipina con 1 logotipo, las otras sin. */
  const tira = page.getByTestId("tira-de-prendas-del-estudio");
  await expect(tira.getByTestId("prenda-del-estudio")).toHaveCount(3);
  const accion = page.getByTestId("poner-en-las-otras-boton");
  await expect(accion).toBeVisible({ timeout: 15_000 });
  await expect(accion).toHaveText(/Poner en las otras 2 prendas/);
  if (CAPS) await page.screenshot({ path: `${CAPS}/poner-antes-${info.project.name}.png` });

  /* UN toque. */
  await accion.click();
  await expect(page.getByTestId("poner-en-las-otras-hecho")).toBeVisible();
  for (const l of await page.getByTestId("poner-a-mano").allTextContents())
    console.log(`[v46-poner] ${l}`);
  await expect(tira.getByTestId("logos-de-la-prenda")).toHaveText([
    /1 logotipo/,
    /1 logotipo/,
    /1 logotipo/,
  ]);
  if (CAPS) await page.screenshot({ path: `${CAPS}/poner-despues-${info.project.name}.png` });

  /* «Deshacer» regresa el pedido como estaba; se vuelve a poner. */
  await page.getByTestId("poner-en-las-otras-deshacer").click();
  await expect(tira.getByTestId("logos-de-la-prenda").nth(1)).toHaveText(/Sin logotipo/);
  await page.getByTestId("poner-en-las-otras-boton").click();
  await expect(tira.getByTestId("logos-de-la-prenda").nth(2)).toHaveText(/1 logotipo/);

  /* A la revisión: generar es opcional (2026-11-14). */
  const revisar = page.getByRole("button", { name: /revisar y (firmar|confirmar)/i }).first();
  if (!(await revisar.isVisible().catch(() => false))) {
    const generar = page.getByRole("button", { name: /generar mi bordado/i }).first();
    if (await generar.isVisible().catch(() => false)) await generar.click();
  }
  await expect(revisar).toBeVisible({ timeout: 30_000 });
  /* El encabezado del pedido lo dice: «Logotipo 3 de 3». */
  await expect(page.getByRole("button", { name: /^Logotipo: 3 de 3/ })).toBeVisible();
  await revisar.click();
  /* «Revisar y confirmar» (la vista bordada) y luego «Revisar y firmar» al cierre. */
  const firmar = page.getByRole("button", { name: /^Revisar y firmar$/ });
  await firmar
    .first()
    .waitFor({ state: "visible", timeout: 10_000 })
    .catch(() => {});
  if (await firmar.first().isVisible()) await firmar.first().click();
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });

  const prendas = page.getByTestId("cierre-prenda");
  await expect(prendas).toHaveCount(3);
  let conLogo = 0;
  for (const p of await prendas.all())
    if ((await p.getByRole("button", { name: /^Ver el logotipo/ }).count()) > 0) conLogo++;
  console.log(`[v46-poner] ${conLogo} de 3 prendas con logotipo en la revisión`);
  expect(`${conLogo} de 3`).toBe("3 de 3");

  /* El interruptor de la revisión lee lo mismo: encendido. */
  await expect(page.getByTestId("interruptor-todas-las-familias")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  /* El cobro: «Total de logotipos» cuenta las piezas de las 3 prendas. */
  const piezas = PEDIDO.reduce((s, [, n]) => s + n, 0);
  const renglon = page.locator("tr", { hasText: "Total de logotipos" }).first();
  await expect(renglon.locator("td").nth(1)).toHaveText(String(piezas));
  if (CAPS) await page.screenshot({ path: `${CAPS}/poner-revision-${info.project.name}.png` });
});
