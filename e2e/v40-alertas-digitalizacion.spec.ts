import { expect, test } from "@playwright/test";
import {
  abrirMasOpcionesTamano,
  abrirTalla,
  alTamanoEnLaPrenda,
  clienteNuevo,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v40 · LA DIGITALIZACIÓN SE AVISA MIENTRAS SE ARMA, NO EN EL CIERRE.
 *
 * Un logotipo del catálogo que se pasa de su técnica a otra genera una
 * digitalización (regla D2 de `reglas-digitalizacion.json`). Aquí se afirma
 * que eso se ve en el momento: el aviso en línea junto a técnica y tamaño (4.3),
 * con el motivo (compacto desde el 24-nov; la clave, en su posición). El punto de la pestaña de la posición no se ve en
 * 4.3: ahí los chips de posiciones ya no se pintan (un solo menú, 2026-10-15).
 * (La pastilla «Digitalizaciones: N» del estudio y su desglose se quitaron en
 * la limpieza del flujo del 2026-10-15; la línea de digitalización la sigue
 * exigiendo el cierre.)
 * Y que al regresar a la técnica original el cargo desaparece: el aviso se
 * retira. */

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
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  /* Un logotipo del índice: con clave, sin digitalización todavía. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const primero = page.locator('[data-testid="de-donde-sale"] ul button').first();
  /* La clave del logotipo se ve en el selector, en el chip mono. */
  await expect(primero.getByTestId("clave-de-logo")).toBeVisible({ timeout: 15_000 });
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();
  await primero.click();
  await aceptarRecodificacionSiAparece(page);

  await expect(page.getByTestId("aviso-digitalizacion")).toHaveCount(0);
  /* La pestaña de la posición enseña la clave. */
  const pestana = page.getByRole("button", { name: "Editar Pecho izquierdo" });
  await expect(pestana.getByTestId("clave-de-logo")).toHaveText(clave);

  /* Estudio en sub-pasos (af102ae): la técnica vive en el panel de «Tamaño en
   * la prenda», siempre a la vista desde la reestructura del 2026-10-14. */
  const panel = page.getByTestId("panel-del-tamano");
  if (!(await panel.isVisible())) await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* Desde el 2026-10-20 la técnica va plegada (Diego): su cabeza dice la
   * elegida y los chips se despliegan con un toque. */
  await abrirMasOpcionesTamano(page);
  const tecnicas = panel.getByTestId("plegable-tecnica");
  await tecnicas.locator("summary").click();
  const original = (
    await tecnicas.locator('button[aria-pressed="true"]').last().innerText()
  ).trim();
  const otra = original === "Impreso" ? "Bordado" : "Impreso";
  await tecnicas.getByRole("button", { name: otra, exact: true }).click();

  const aviso = page.getByTestId("aviso-digitalizacion");
  await expect(aviso).toHaveCount(1);
  await expect(aviso).toHaveAttribute("data-regla", /D2/);
  await expect(aviso).toContainText("Cambio de técnica");
  /* Desde a81eb7c0 (24-nov, «Tamaño y ajustes» cabe sin desplazar a 1536×730,
   * DEFINIDO 2026-10-24 tarde) el aviso del estudio va COMPACTO en un renglón
   * («Digitalización · motivo · monto»), sin el chip de la clave: la clave del
   * logotipo que la genera sigue a la vista en «Logotipos del pedido». */
  await expect(aviso).toContainText("Digitalización");
  await expect(
    page
      .getByRole("listbox", { name: "Logotipos del pedido" })
      .getByRole("option", { selected: true }),
  ).toContainText(clave);

  /* Regresar a la técnica original retira el cargo. */
  await tecnicas.getByRole("button", { name: original, exact: true }).click();
  await expect(page.getByTestId("aviso-digitalizacion")).toHaveCount(0);
});
