import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { abrirTalla, altaRapida, alTamanoEnLaPrenda, cruzarElMarcado, entrar } from "./entrar";

/* v73 · EL LOGOTIPO YA BORDADO, CON EL TRUEVIEW DEL MOTOR DE PUNTADAS (Diego,
 * 2026-10-28: «sigo viendo los logotipos exactamente igual que antes»; lo
 * quiere «PEGADO o PLASMADO» en la prenda, como el TrueView de Wilcom).
 *
 * Sube una foto real de entrenamiento, genera, y comprueba que en «Revisar y
 * confirmar» la capa del arte es el TrueView (`trueview-puntadas`, calculado
 * en el worker) y no sólo la vista de antes. La foto vive fuera de git
 * (`evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/`): sin ella,
 * la prueba se salta y lo dice. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const RELATIVA = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg";
/* En un worktree (`.claude/worktrees/<n>`) la foto está en el checkout principal. */
const FOTO = [resolve(RELATIVA), resolve("../../..", RELATIVA)].find((p) => existsSync(p));

test("al generar, el logotipo se pinta con el TrueView del motor de puntadas", async ({ page }) => {
  test.skip(!FOTO, `falta la foto de entrenamiento (${RELATIVA}, fuera de git)`);
  test.setTimeout(300_000);
  await entrar(page);
  await altaRapida(page, "CLIENTE TRUEVIEW");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "01.jpeg",
    mimeType: "image/jpeg",
    buffer: readFileSync(FOTO!),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();

  const tv = page.getByTestId("trueview-puntadas").first();
  await expect(tv).toBeVisible({ timeout: 30_000 });
  /* Mientras calcula se ve la vista de antes; el worker tiene 8 s de tope. */
  await expect(tv).toHaveAttribute("data-estado", "listo", { timeout: 20_000 });
  await expect(tv.getByTestId("trueview-puntadas-lienzo")).toBeVisible();
  expect(Number(await tv.getAttribute("data-puntadas"))).toBeGreaterThan(50);
  console.log(`TrueView en ${await tv.getAttribute("data-ms")} ms`);
});
