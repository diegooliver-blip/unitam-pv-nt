import { expect, test } from "@playwright/test";
import { abrirTalla, alTamanoEnLaPrenda, clienteNuevo } from "./entrar";

/* v40 · LA DIGITALIZACIÓN SE AVISA MIENTRAS SE ARMA, NO EN EL CIERRE.
 *
 * Un logotipo del catálogo que se pasa de su técnica a otra genera una
 * digitalización (regla D2 de `reglas-digitalizacion.json`). Aquí se afirma
 * que eso se ve en el momento, en tres lugares:
 *   · el aviso en línea junto a técnica y tamaño, con el motivo y la clave,
 *   · la pastilla del estudio, que cuenta las digitalizaciones del pedido,
 *   · el punto en la pestaña de la posición.
 * Y que al regresar a la técnica original el cargo desaparece: el aviso se
 * retira y la pastilla vuelve a cero. */

test.beforeEach(() => {
  test.slow();
});

test("cambiar la técnica de un logotipo avisa la digitalización y revertirla la retira", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DIGITALIZACION");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  const pastilla = page.getByTestId("pastilla-digitalizaciones");
  /* En cero la pastilla no se pinta (auditoría UX #9). */
  await expect(pastilla).toHaveCount(0);

  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();

  /* Un logotipo del índice: con clave, sin digitalización todavía. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const primero = page.locator('[data-testid="de-donde-sale"] ul button').first();
  /* La clave del logotipo se ve en el selector, en el chip mono. */
  await expect(primero.getByTestId("clave-de-logo")).toBeVisible({ timeout: 15_000 });
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();
  await primero.click();

  await expect(page.getByTestId("aviso-digitalizacion")).toHaveCount(0);
  /* En cero la pastilla no se pinta (auditoría UX #9). */
  await expect(pastilla).toHaveCount(0);
  /* La pestaña de la posición enseña la clave. */
  const pestana = page.getByRole("button", { name: "Editar Pecho izquierdo" });
  await expect(pestana.getByTestId("clave-de-logo")).toHaveText(clave);

  /* Estudio en sub-pasos (af102ae): «Más opciones» vive en «Tamaño en la
   * prenda», al que se llega con «Siguiente». */
  const mas = page.getByText("Más opciones · tamaño, técnica y nota");
  if (!(await mas.isVisible())) await alTamanoEnLaPrenda(page);
  await mas.click();

  const tecnicas = page.locator(".estudio-mas__cuerpo");
  const original = (
    await tecnicas.locator('button[aria-pressed="true"]').last().innerText()
  ).trim();
  const otra = original === "Impreso" ? "Bordado" : "Impreso";
  await tecnicas.getByRole("button", { name: otra, exact: true }).click();

  const aviso = page.getByTestId("aviso-digitalizacion");
  await expect(aviso).toHaveCount(1);
  await expect(aviso).toHaveAttribute("data-regla", /D2/);
  await expect(aviso).toContainText("Cambio de técnica");
  await expect(aviso.getByTestId("clave-de-logo")).toHaveText(clave);
  await expect(pastilla).toHaveAttribute("data-cuantas", "1");
  await expect(pastilla).toContainText("Digitalizaciones: 1");
  await expect(pestana.getByTestId("punto-de-cargo")).toBeVisible();

  /* El desglose: una línea con su clave; Escape lo cierra. */
  await pastilla.click();
  const desglose = page.getByTestId("desglose-digitalizaciones");
  await expect(desglose).toContainText("Cambio de técnica");
  await expect(desglose.getByTestId("clave-de-logo")).toHaveText(clave);
  await expect(desglose).toContainText("Pecho izquierdo");
  await page.keyboard.press("Escape");
  await expect(desglose).toHaveCount(0);

  /* Regresar a la técnica original retira el cargo. */
  await tecnicas.getByRole("button", { name: original, exact: true }).click();
  await expect(page.getByTestId("aviso-digitalizacion")).toHaveCount(0);
  /* En cero la pastilla no se pinta (auditoría UX #9). */
  await expect(pastilla).toHaveCount(0);
  await expect(pestana.getByTestId("punto-de-cargo")).toHaveCount(0);
});
