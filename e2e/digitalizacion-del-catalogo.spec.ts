import { expect, test } from "@playwright/test";
import { clienteNuevo, logotipoListo, botonCorregirLogotipo } from "./entrar";

/* Diego, 2026-11-04 · la DIGITALIZACIÓN como producto del catálogo
 * (`DigitalizacionDelCatalogo.tsx`): pendiente y con logotipo, hasta el
 * resumen «¿Así va tu pedido?», sin ninguna prenda. */

/* 2026-12-21 (comentarios 12 y 7): un pedido de SOLO digitalización ya no existe
 * —es una solicitud de logotipo— y sin prendas ya no hay «pagar y dejar
 * pendiente». Los dos caminos de abajo quedan en `fixme`; el camino nuevo lo
 * prueba `v127-digitalizacion-es-solicitud.spec.ts`. Para revivirlos habría que
 * meter antes una prenda al carrito y elegir «Va con las prendas». */
test.fixme("pendiente: catálogo → DIGITALIZACIÓN → resumen con «LOGOTIPO PENDIENTE» y $160.00", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  const tarjeta = page.getByTestId("tarjeta-digitalizacion");
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta.getByTestId("precio-digitalizacion")).toContainText("$137.93 + IVA");
  await expect(tarjeta.getByTestId("precio-digitalizacion")).toContainText("$160.00 con IVA");
  await tarjeta.click();
  await expect(page.getByText(/¿Quieres digitalizar un logotipo o sólo pagar/)).toBeVisible();
  await page.getByTestId("digitalizacion-pendiente").click();
  await page.getByTestId("digitalizacion-tamano").filter({ hasText: "Mediano" }).click();
  await page.getByTestId("digitalizacion-agregar").click();

  await page.getByTestId("ver-pedido-y-continuar").click();
  const ficha = page.getByTestId("ficha-digitalizacion").first();
  await expect(ficha.getByTestId("placa-logotipo-pendiente")).toBeVisible();
  await page.getByRole("button", { name: "Pagar ahora" }).click();

  const cierre = page.getByTestId("cierre-subpaso");
  await expect(cierre).toHaveAttribute("data-paso", "pedido");
  const enCierre = cierre.getByTestId("ficha-digitalizacion");
  await expect(enCierre.getByTestId("placa-logotipo-pendiente")).toContainText(
    "LOGOTIPO PENDIENTE",
  );
  await expect(enCierre.getByTestId("digitalizacion-planeado")).toContainText("Tamaño Mediano");
  await expect(page.getByTestId("total-del-cierre").first()).toContainText("$160.00");
  /* Editable: cambia el tamaño desde el resumen. */
  await enCierre.getByTestId("digitalizacion-editar").click();
  await page.getByTestId("digitalizacion-tamano").filter({ hasText: "Grande" }).click();
  await page.getByTestId("digitalizacion-agregar").click();
  await expect(enCierre.getByTestId("digitalizacion-planeado")).toContainText("Tamaño Grande");
});

test.fixme("con logotipo de la laptop: arreglo del arte y resumen con la imagen", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByTestId("tarjeta-digitalizacion").click();
  await page.getByTestId("digitalizacion-con-logo").click();
  await page.setInputFiles(
    '[data-testid="de-donde-sale"] input[type="file"]',
    "e2e/fixtures/formatos/logo.png",
  );
  /* El MISMO camino que al subir un logotipo a una prenda: el automático
   * (quitado de fondo, recorte, medida con trazo) y luego el estudio. */
  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  await botonCorregirLogotipo(resultado).click();
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible();
  await page.getByTestId("arreglo-continuar").click();
  await expect(page.getByTestId("hoja-digitalizacion")).toHaveAttribute("data-paso", "planeado");
  await page.getByTestId("digitalizacion-agregar").click();

  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByRole("button", { name: "Pagar ahora" }).click();
  const enCierre = page.getByTestId("cierre-subpaso").getByTestId("ficha-digitalizacion");
  await expect(enCierre.getByTestId("digitalizacion-imagen")).toBeVisible();
  await expect(enCierre.getByTestId("placa-logotipo-pendiente")).toHaveCount(0);
  await expect(page.getByTestId("total-del-cierre").first()).toContainText("$160.00");
});
