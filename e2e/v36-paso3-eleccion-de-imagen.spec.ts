import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirTalla, asignarPosicion, clienteNuevo } from "./entrar";

/* EL FONDO DEL LOGOTIPO QUE CONTINÚA, EN EL 4.1 DEL PEDIDO (Diego, 2026-10-20;
 * sustituye los circulitos «Así lo dejamos / Así se va a bordar» del 07-oct).
 *
 * El resultado enseña UNA imagen, sin fondo por omisión, con los fondos del
 * estudio de hilos arriba: Transparente · Claro · Oscuro. Elegir uno NO vuelve
 * a correr la foto, y el elegido es el arte que llega a los hilos y a la
 * prenda (`arte.fondoFinal`, `Logo.tsx`). */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

test("4.1: una sola imagen; el fondo elegido es el que continúa, sin volver a correr la foto", async ({
  page,
}) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(240_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);

  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 120_000 });

  await expect(resultado).toHaveAttribute("data-fondo", "transparente");
  await expect(page.getByTestId("elegir-imagen-bordar")).toHaveCount(0);
  await expect(page.getByTestId("fondo-transparente")).toHaveAttribute("aria-checked", "true");
  const img = resultado.locator(".br-una__marco img");
  const srcSinFondo = await img.getAttribute("src");

  /* Oscuro: otra imagen (el logotipo sobre navy), sin volver a correr la foto. */
  await page.getByTestId("fondo-oscuro").click();
  await expect(resultado).toHaveAttribute("data-fondo", "oscuro");
  await expect(page.getByTestId("estacion-de-bordado")).toHaveCount(0);
  await expect.poll(async () => img.getAttribute("src")).not.toBe(srcSinFondo);
  const srcOscuro = await img.getAttribute("src");

  /* El elegido es el que continúa: llega a los hilos y a la prenda. */
  await page.getByTestId("resultado-seguir").click();
  const hilos = page.getByTestId("seccion-de-hilos-paso3").locator(".hl-img");
  await expect(hilos).toBeVisible({ timeout: 30_000 });
  const srcHilos = await hilos.getAttribute("src");
  expect(srcHilos).toBe(srcOscuro);
  await page.getByTestId("hilos-continuar").click();
  /* LOGOTIPO PRIMERO (2026-10-15): tras los hilos viene 4.2 «Dónde va»; el
   * logotipo se pinta en la prenda en cuanto tiene posición. */
  await asignarPosicion(page, "Pecho izquierdo");
  const enPrenda = page.getByTestId("logo-sobre-la-prenda");
  await expect(enPrenda).toBeVisible({ timeout: 30_000 });
  expect(await enPrenda.getAttribute("src")).toBe(srcOscuro);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
