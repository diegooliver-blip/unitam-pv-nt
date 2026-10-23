import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
} from "./entrar";

/* v60 · PUNTOS VERDES Y ARRASTRAR (Diego, 2026-10-23).
 *
 * En el estudio, con el logotipo ya puesto, la prenda enseña sus puntos verdes
 * libres sin tener que ir a «Dónde va», la tira de logotipos está abajo, y
 * arrastrar un logotipo de la tira a un punto lo pone ahí (el toque sigue). */

test.beforeEach(() => test.slow());

async function alEstudio(page: import("@playwright/test").Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

test("de espalda, 3 puntos verdes (regiones del ERP) y arrastrar a uno lo pone en su posición exacta", async ({
  page,
}, info) => {
  await alEstudio(page);
  await page.screenshot({ path: info.outputPath("frente.png") });
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  const pendientes = page.getByTestId("espalda-punto-pendiente");
  /* 3 puntos, o los que tengan coordenada y el resto declarado pendiente. */
  const n = await libres.count();
  const conPendiente = (await pendientes.count()) > 0;
  expect(n === 3 || (conPendiente && n >= 1)).toBe(true);
  const conClave = libres.and(page.locator("[data-clave]"));
  expect(await conClave.count()).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("espalda.png") });

  const destino = conClave.last();
  const clave = (await destino.getAttribute("data-clave"))!;
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  /* Queda puesto en ESA posición exacta del ERP, no en la de la fila. */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
          partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
        } | null;
        return Object.keys(g?.partidas[0]?.renglones[0]?.elecciones ?? {});
      }),
    )
    .toContain(clave);
});

test("arrastrar el logotipo de la tira a un punto verde lo pone ahí", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);
  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  expect(await libres.count()).toBeGreaterThan(0);

  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toBeVisible();
  const destino = libres.first();
  const nombre = await destino.getAttribute("data-posicion");
  await expect(destino).toHaveAttribute("data-soltar-parte", nombre!);
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(puestos).toHaveCount(2);
});
