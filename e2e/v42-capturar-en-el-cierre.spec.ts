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
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });

  /* Nada se captura en el paso 3. */
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 60_000 });
  await seguir.click();
  await irAlCierre(page, "pedido");

  /* «Datos del logotipo nuevo» ya no va en la prenda (Diego, 2026-10-14). La
   * tela va al final, en «Telas de muestra», PLEGADA y ya elegida (Diego,
   * 2026-10-28): sin botón que confirmar y sin frenar Levantar. */
  await expect(page.getByTestId("altas-por-capturar-en-la-prenda")).toHaveCount(0);
  const telas = page.getByTestId("telas-de-muestra");
  await expect(telas).toHaveAttribute("data-confirmacion", "confirmada");
  await expect(telas.getByTestId("confirmar-tela-de-muestra")).toHaveCount(0);
  await expect(telas.getByTestId("tela-de-muestra-tarjeta")).toBeHidden();
  await telas.getByText("Telas de muestra").click();
  await expect(telas.getByTestId("tela-de-muestra-tarjeta")).toHaveCount(1);
  await expect(telas.getByTestId("tela-de-muestra-tarjeta")).toHaveAttribute(
    "data-estado",
    "confirmada",
  );
  await expect(telas.getByTestId("cambiar-tela")).toBeVisible();

  /* El plan ya no tiene tela que capturar. */
  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  await expect(plan.getByTestId("plan-json")).not.toContainText(/Sin descripción del logotipo/);
  const captura = plan.getByTestId("pendientes-captura");
  if ((await captura.count()) > 0) await expect(captura).not.toContainText(/tela de muestra/i);
});
