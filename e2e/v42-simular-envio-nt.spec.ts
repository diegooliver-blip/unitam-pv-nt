import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  abrirTalla,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  irAlCierre,
} from "./entrar";

/* v42 · «SIMULAR ENVÍO AL PUNTO DE VENTA» (Usp_InsPedidoPv).
 *
 * Un pedido con logo nuevo («Usar toda la imagen»), dos tallas, Hilos y
 * posición. Con la descripción y la tela de muestra confirmadas en el paso 3,
 * el bloque «Falta capturar» no sale; los avisos de Sistemas y de la conexión
 * sí. Y no regresan las faltas ya resueltas: ref_logo, U4/NX, S/C, talla DIGIT
 * ni express/recorte (sin cobro desde Diego 2026-10-08). */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

test.beforeEach(({ page }) => cruzarElMarcado(page));

test("simular el envío al NT: JSON de Usp_InsPedidoPv y pendientes agrupados", async ({ page }) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(300_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, 0)).fill("1");
  await (await abrirTalla(page, 1)).fill("2");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });

  /* Los datos del alta viven en «Logotipos de este pedido», que sólo se pinta
   * en el paso del logotipo: se capturan ANTES de pasar a Hilos y al tamaño.
   * Descripción prellenada y tela confirmada. */
  const datos = page.getByTestId("datos-del-alta-nt").first();
  await expect(datos).toBeVisible();
  const desc = datos.getByTestId("descripcion-del-logotipo");
  if (!(await desc.inputValue()).trim()) await desc.fill("CLIENTE DE PRUEBA");
  const confirmar = datos.getByTestId("confirmar-tela");
  if (await confirmar.isVisible()) await confirmar.click();
  else {
    const sel = datos.getByTestId("tela-de-muestra");
    const opcion = await sel.locator("option:not([value=''])").first().getAttribute("value");
    if (opcion) await sel.selectOption(opcion);
  }
  await expect(datos.getByTestId("tela-sugerida")).toHaveCount(0);

  /* Hilos → tamaño en la prenda. */
  await alTamanoEnLaPrenda(page);

  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 60_000 });
  await seguir.click();
  await irAlCierre(page, "pedido");

  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  await expect(plan.getByTestId("plan-json")).toContainText("Usp_InsPedidoPv");
  await expect(plan.getByTestId("pendientes-pedido-pv")).toBeVisible();
  /* Después del SP, la imagen al servicio PHP del ERP (Diego 2026-10-08). */
  await expect(plan.getByTestId("paso-imagen-logotipo")).toContainText("SolicitudLogotiposweb.php");
  await expect(plan.getByTestId("paso-imagen-logotipo")).toContainText(".jpg");
  await expect(
    plan.getByTestId("pendientes-sistemas").or(plan.getByTestId("pendientes-erp")).first(),
  ).toBeVisible();

  /* Con descripción y tela confirmadas, nada queda por capturar del logotipo. */
  const captura = plan.getByTestId("pendientes-captura");
  if ((await captura.count()) > 0) {
    await expect(captura).not.toContainText(/tela|descripci/i);
  }

  const pendientes = (await plan.getByTestId("pendientes-pedido-pv").innerText()).toUpperCase();
  for (const prohibido of [
    /REF_LOGO/,
    /\bU4\b/,
    /\bNX\b/,
    /S\/C/,
    /TALLA DIGIT/,
    /EXPRESS/,
    /RECORTE/,
  ])
    expect(pendientes).not.toMatch(prohibido);
});
