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

/* v42 · LOS DATOS DEL ALTA SE CAPTURAN EN EL CIERRE (Diego, 2026-10-08).
 *
 * Logo nuevo SIN tocar descripción ni tela en el paso 3. La descripción ya va
 * guardada (el nombre del cliente); la tela espera «Confirmar». En el cierre
 * se ven los campos antes de simular, y en «Falta capturar» se capturan ahí
 * mismo, en palabras de mostrador: al confirmar la tela, el pendiente se va. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

test.beforeEach(({ page }) => cruzarElMarcado(page));

test("logo nuevo: descripción y tela de muestra se capturan en el cierre", async ({ page }) => {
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

  /* Nada se captura en el paso 3. */
  await alTamanoEnLaPrenda(page);
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 60_000 });
  await seguir.click();
  await irAlCierre(page, "pedido");

  /* Antes de simular: el cierre ya muestra el logo nuevo pendiente, con la
   * descripción guardada. */
  const enLaPrenda = page.getByTestId("altas-por-capturar-en-la-prenda").first();
  await expect(enLaPrenda).toBeVisible();
  await expect(enLaPrenda.getByTestId("descripcion-del-logotipo")).toHaveValue("CLIENTE DE PRUEBA");
  /* La tela ya no se elige dentro de la prenda: va al final, en «Telas de
   * muestra» (2026-10-13), con su tarjeta por logotipo. */
  await expect(enLaPrenda.getByTestId("tela-al-final")).toBeVisible();
  const telas = page.getByTestId("telas-de-muestra");
  await expect(telas).toBeVisible();
  await expect(telas.getByTestId("tela-de-muestra-tarjeta")).toHaveCount(1);
  await expect(telas.getByTestId("cambiar-tela")).toBeVisible();

  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  const captura = plan.getByTestId("pendientes-captura");
  await expect(captura).toBeVisible();
  const alta = captura.getByTestId("alta-por-capturar").first();
  await expect(alta).toBeVisible();
  /* Lenguaje de mostrador; lo técnico, plegado para Sistemas. */
  await expect(alta).toContainText("Logo 1: falta elegir la tela de muestra");
  await expect(alta).not.toContainText("falta la descripción");
  await expect(captura.getByTestId("detalle-para-sistemas")).toContainText("cve_tipotela");
  await expect(alta.getByTestId("descripcion-del-logotipo")).toHaveValue("CLIENTE DE PRUEBA");

  const confirmar = alta.getByTestId("confirmar-tela");
  if (await confirmar.isVisible()) await confirmar.click();
  else {
    await alta.getByTestId("cambiar-tela").click();
    await alta.getByTestId("opcion-de-tela").first().click();
  }

  /* El plan se recalcula: ya no queda nada del alta por capturar, y la
   * tarjeta del resumen dice «Confirmada». */
  await expect(
    page.getByTestId("telas-de-muestra").getByTestId("tela-de-muestra-tarjeta"),
  ).toHaveAttribute("data-estado", "confirmada");
  await expect(plan.getByTestId("alta-por-capturar")).toHaveCount(0);
  if ((await captura.count()) > 0) {
    await expect(captura).not.toContainText(/pvcatlogotipos|tela|descripci/i);
  }
  await expect(plan.getByTestId("plan-json")).not.toContainText(/Sin descripción del logotipo/);
});
