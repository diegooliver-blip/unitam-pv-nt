import { expect, test } from "@playwright/test";
import { altaRapida, elegirCamino, entrar } from "./entrar";

/* v41 · SIN BRIDGE DEL ERP la plataforma funciona como antes.
 *
 * Esta suite corre contra un build SIN `VITE_ERP_BRIDGE_URL`: el cliente del
 * bridge queda en modo «sin ERP», no se hace ninguna petición a `/erp/*`, el
 * paso 1 busca en el índice de siempre, el catálogo carga completo y la
 * pastilla «ERP sin conexión» NO aparece (no hay ERP que extrañar). */

test("sin ERP: el paso 1 busca en el índice y no hay pastilla del ERP", async ({ page }) => {
  const alErp: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/erp/")) alErp.push(r.url());
  });
  await entrar(page);
  await elegirCamino(page, "registrado");
  await page.getByPlaceholder(/nombre, empresa/i).fill("escuela");
  /* Las coincidencias del índice (o, sin servidor, el campo libre): lo que
   * importa es que la pantalla siga viva y no pida nada al bridge. */
  await expect(page.getByText(/clientes en la base|Tres letras bastan/i).first()).toBeVisible();
  await expect(page.getByTestId("aviso-erp")).toHaveCount(0);
  expect(alErp).toEqual([]);
});

test("sin ERP: el catálogo carga y las tallas no traen leyenda de existencia", async ({ page }) => {
  await entrar(page);
  await altaRapida(page);
  const tarjetas = page.getByTestId("tarjeta-prenda");
  await expect(tarjetas.first()).toBeVisible({ timeout: 20_000 });
  expect(await tarjetas.count()).toBeGreaterThan(3);
  await expect(page.getByTestId("tarjeta-prenda").and(page.locator("[disabled]"))).toHaveCount(0);
  await tarjetas.first().click();
  const chips = page.getByTestId("chip-talla");
  if ((await chips.count()) > 0) {
    await expect(chips.first()).toHaveAttribute("data-estado", "sin-verificar");
    await expect(page.getByText(/^(Agotado|En almacén)$/)).toHaveCount(0);
  }
  await expect(page.getByTestId("aviso-erp")).toHaveCount(0);
});
