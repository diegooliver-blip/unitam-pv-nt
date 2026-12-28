import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirAlSoltar,
} from "./entrar";

/* v63 · LOS PUNTOS NO SE ESCONDEN Y EL LOGOTIPO PUESTO SE MUEVE (Diego,
 * 2026-10-23). Con un logotipo en espalda siguen los 3 puntos de atrás (uno
 * ocupado, dos libres) y arrastrar ese logotipo a otro punto lo muda a la
 * posición exacta del ERP de ese punto.
 * Regla v2 (Diego, 2026-11-14): el primer punto de atrás es la centrada
 * («LOGOTIPO ESPALDA CENTRADO»); al asignarla se apaga ese punto y los encimados
 * con él, los demás vacíos siguen. Mover el logotipo ya puesto a otro punto
 * libre lo muda a ESA posición (la centrada ya no está libre: es la que se va). */

test.beforeEach(() => test.slow());

const SCRATCH = process.env.CAPTURAS_V63;

const elecciones = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(g?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });

test("espalda con logo sigue mostrando sus 3 puntos y el logo se arrastra de un punto a otro", async ({
  page,
}, info) => {
  const ruta = (n: string) => (SCRATCH ? `${SCRATCH}\\${n}` : info.outputPath(n));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  const ocupados = page.getByTestId("posicion-ocupada-en-la-prenda");
  /* De frente, el pecho con logotipo sigue con su punto (ocupado). */
  await expect(ocupados.and(page.locator('[data-posicion="Pecho izquierdo"]'))).toHaveCount(1);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ruta("v63-frente.png") });

  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  await expect(libres).toHaveCount(3);
  /* Pone el logotipo en el primer punto de espalda (desde la tira). */
  const p1 = libres.first();
  /* Cualquier punto del cuerpo de atrás cae en «LOGOTIPO ESPALDA CENTRADO»
   * (0803B8 en la polo, descripción exacta; decisión 2026-11-14), no en la
   * clave del punto que se tocó. */
  const clave1 = "0803B8";
  const logo = page.getByTestId("logotipo-para-asignar").first();
  let a = (await logo.boundingBox())!;
  let b = (await p1.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => elecciones(page)).toContain(clave1);
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();

  /* Los 3 puntos siguen: 1 ocupado + 2 libres. */
  await expect(ocupados).toHaveCount(1);
  await expect(libres).toHaveCount(2);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ruta("v63-espalda.png") });

  /* Agarrar el logotipo puesto y arrastrarlo a otro punto libre de espalda. */
  const marca = page.locator(
    `[data-testid="bordado-en-la-prenda"][data-se-mueve], [data-testid="posicion-enfocada-en-la-prenda"][data-se-mueve]`,
  );
  const enEspalda = marca.filter({ has: page.locator("img") }).last();
  const destino = libres.first();
  const clave2 = (await destino.getAttribute("data-clave"))!;
  expect(clave2).not.toBe(clave1);
  const ocupado = (await ocupados.first().boundingBox())!;
  b = (await destino.boundingBox())!;
  a = { x: ocupado.x, y: ocupado.y, width: ocupado.width, height: ocupado.height };
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 + 15, { steps: 4 });
  await expect(page.getByTestId("logotipo-moviendose")).toBeVisible();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await expect(destino).toHaveAttribute("data-soltar-sobre", "si");
  await page.mouse.up();
  /* 2026-12-28 (C10): mover un bordado puesto SIEMPRE pregunta la posición exacta. */
  await elegirAlSoltar(page, null, clave2);
  await expect.poll(() => elecciones(page)).toContain(clave2);
  expect(await elecciones(page)).not.toContain(clave1);
  await expect(ocupados).toHaveCount(1);
  await expect(libres).toHaveCount(2);
  expect(await enEspalda.count()).toBeGreaterThan(0);

  const vistas = page.locator('[data-testid="vistas-de-la-prenda"] button');
  const titulos = await vistas.evaluateAll((bs) => bs.map((b) => b.getAttribute("title") ?? ""));
  const lateral = titulos.find((t) => !/^(Frente|Espalda)$/.test(t))!;
  await page.locator(`[data-testid="vistas-de-la-prenda"] button[title="${lateral}"]`).click();
  /* De lado se ve la manga de ese lado (libre u ocupada). */
  await expect(
    page.locator('[data-posicion^="Manga"]').and(page.locator("[data-punto-parte]")),
  ).not.toHaveCount(0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ruta("v63-lateral.png") });
});
