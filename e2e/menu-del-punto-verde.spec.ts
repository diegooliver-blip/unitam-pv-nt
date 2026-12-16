import { expect, test } from "@playwright/test";
import {
  clienteNuevo,
  abrirTalla,
  aceptarRecodificacionSiAparece,
  botonUsarLogotipo,
  cruzarLosHilos,
  confirmarPosicionPocoUsada,
} from "./entrar";

/* EL CLIC DERECHO SOBRE UN PUNTO VERDE (Diego, 2026-10-26): «les salen los
 * nombres de las subposiciones y sus coordenadas. Quiero que salga igual acá.»
 * Camisa → logotipo del índice → estudio → clic derecho en un punto libre →
 * el menú con descripción, clave y coordenadas → escoger una. */

test("clic derecho en un punto verde de la camisa enseña sus subposiciones", async ({ page }) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("CAMISA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) {
    await seguir.click();
    /* 2026-12-14: [Usar] encadena los hilos; «Elegir después» los cruza y deja
     * ya en el estudio. */
    await cruzarLosHilos(page);
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();

  const punto = page.getByTestId("posicion-libre-en-la-prenda").first();
  await expect(punto).toBeVisible({ timeout: 15_000 });
  const parte = await punto.getAttribute("data-posicion");
  await punto.click({ button: "right" });

  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  /* El menú del bordado puesto (2026-10-20) es otro y no se abre aquí. */
  await expect(page.getByTestId("menu-del-bordado")).toHaveCount(0);
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  expect(await renglones.count()).toBeGreaterThan(0);
  await expect(renglones.first()).toContainText(/Clave \w+-\w+-\w+/);
  await expect(menu).toContainText(/\(X \d+, Y \d+\)/);
  await expect(menu).not.toContainText(/\bBATA\b/i);

  const clave = await renglones.last().getAttribute("data-clave");
  expect(clave).toBeTruthy();
  await renglones.last().click();
  /* La última suele ser poco usada: desde el 9-dic-2026 pide confirmarla. */
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toHaveCount(0);
  /* La subposición escogida quedó elegida. La botonera con su interruptor se
   * fue (Diego, 2026-11-24, orden 9): ahora se comprueba que su clave quedó en
   * el pedido y que el punto de esa región quedó ocupado. */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
          partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
        } | null;
        return Object.keys(b?.partidas[0]?.renglones[0]?.elecciones ?? {});
      }),
    )
    .toContain(clave);
  await expect(
    page.locator(`[data-testid="posicion-ocupada-en-la-prenda"][data-posicion="${parte}"]`),
  ).toHaveCount(1);
  expect(parte).toBeTruthy();
});
