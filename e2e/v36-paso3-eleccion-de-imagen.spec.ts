import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirTalla, asignarPosicion, clienteNuevo } from "./entrar";

/* LA IMAGEN QUE VIAJA AL NT, EN EL PASO 3 DEL PEDIDO (Diego, 2026-10-07).
 *
 * Los mismos circulitos de /logotipo: «Así lo dejamos» por omisión, un toque
 * elige «Así se va a bordar», y cambiar de elección NO vuelve a correr la foto
 * (la estación no reaparece; la prenda sigue con su logotipo). Lo que viaja lo
 * derivan el alta, el PDF y el plan de `arte.imagenAlNt` (`arteAlNtDe`); eso lo
 * fija `evals/datos/reglas-imagen-al-nt.ts`. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

test("paso 3: el cliente elige la imagen que viaja al NT sin volver a correr la foto", async ({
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

  const dejamos = page.getByTestId("elegir-imagen-dejamos");
  const bordar = page.getByTestId("elegir-imagen-bordar");
  await expect(page.getByTestId("eleccion-de-imagen")).toBeVisible();
  await expect(dejamos).toHaveAttribute("aria-checked", "true");

  /* Sin vista con puntada la opción se deshabilita: entonces no hay qué elegir. */
  test.skip(
    (await bordar.getAttribute("aria-disabled")) === "true",
    "Esta foto no dio vista con puntada.",
  );

  await bordar.click();
  await expect(bordar).toHaveAttribute("aria-checked", "true");
  await expect(dejamos).toHaveAttribute("aria-checked", "false");
  /* La leyenda «Se manda al sistema…» se quitó (Diego, 2026-10-16). */
  await expect(page.getByTestId("imagen-que-se-envia")).toHaveCount(0);
  const srcBordar = await bordar.locator("img").getAttribute("src");
  /* No se volvió a correr la foto. */
  await expect(page.getByTestId("estacion-de-bordado")).toHaveCount(0);
  await expect(resultado).toBeVisible();

  /* Y de regreso: la elección vive en el pedido, no en la pantalla. */
  await dejamos.click();
  await expect(dejamos).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("eleccion-de-imagen")).toHaveAttribute("data-elegida", "dejamos");

  /* EL REPORTE DE DIEGO: con «Así lo dejamos» elegida, después de «Listo,
   * seguir» los hilos y «Tamaño en la prenda» enseñan ESA, no la puntada. */
  await page.getByTestId("resultado-seguir").click();
  const hilos = page.getByTestId("seccion-de-hilos-paso3").locator(".hl-img");
  await expect(hilos).toBeVisible({ timeout: 30_000 });
  const srcHilos = await hilos.getAttribute("src");
  expect(srcHilos).not.toBe(srcBordar);
  await page.getByTestId("hilos-continuar").click();
  /* LOGOTIPO PRIMERO (2026-10-15): tras los hilos viene 4.2 «Dónde va»; el
   * logotipo se pinta en la prenda en cuanto tiene posición. */
  await asignarPosicion(page, "Pecho izquierdo");
  const enPrenda = page.getByTestId("logo-sobre-la-prenda");
  await expect(enPrenda).toBeVisible({ timeout: 30_000 });
  expect(await enPrenda.getAttribute("src")).not.toBe(srcBordar);
  expect(await enPrenda.getAttribute("src")).toBe(srcHilos);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
