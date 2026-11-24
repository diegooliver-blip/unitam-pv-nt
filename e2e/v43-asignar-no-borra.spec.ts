import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v43 · ASIGNAR NUNCA BORRA UN LOGOTIPO YA COLOCADO (Diego, 2026-10-15 tarde).
 *
 * Reporte de producción: «me eliminó un logotipo que ya había escogido… al
 * escoger las otras posiciones y seleccionar el logotipo con el que iba a
 * querer asignar, me lo borró». En 4.2 tocar un logotipo y luego una parte es
 * «tal logotipo, en tal posición»; si la parte ya estaba encendida, el toque
 * caía en el interruptor y la APAGABA (`desactivar`): el logotipo se iba.
 * Asignar sólo agrega; quitar es apagar la parte sin logotipo tocado. */

test.beforeEach(() => {
  test.slow();
});

const tira = (page: Page) => page.getByTestId("subpasos-del-estudio");
const subpaso = (page: Page) => tira(page).locator('[aria-current="step"]');

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(subpaso(page)).toContainText("Estudio de bordado");
}

test("tocar el logotipo y una parte que ya lo lleva no la apaga", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  await expect(subpaso(page)).toContainText("Logotipo");
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alDondeVa(page);

  const logo = page.getByTestId("logotipo-para-asignar").first();
  const espalda = page.locator('[data-punto-parte="Espalda"]').first();
  const pecho = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
  await expect(logo).toContainText("Sin posición");
  /* Desde el 2026-10-19 el logotipo se queda tomado tras ponerlo y tocarlo otra
   * vez lo suelta: «tomar» sólo toca si no está tomado. */
  const tomar = async () => {
    if ((await logo.getAttribute("data-seleccionado")) !== "si") await logo.click();
  };

  /* Logotipo → Espalda: se coloca. */
  await logo.click();
  await espalda.click();
  await expect(espalda).toHaveAttribute("data-puesta", /.+/);
  await expect(logo).toContainText("Espalda");

  /* Otra parte con el mismo logotipo: se copia. */
  await tomar();
  await pecho.click();
  await expect(pecho).toHaveAttribute("data-puesta", /.+/);
  await expect(espalda).toHaveAttribute("data-puesta", /.+/);

  /* Volver a tocar el logotipo y una parte que YA lo lleva: no se borra. */
  await tomar();
  await espalda.click();
  await page.waitForTimeout(300);
  await expect(espalda).toHaveAttribute("data-puesta", /.+/);
  await expect(pecho).toHaveAttribute("data-puesta", /.+/);
  await expect(logo).toContainText("Espalda");

  /* Apagar explícito (sin logotipo tocado) sí quita. Desde el 2026-10-19 el
   * logotipo se queda tomado tras ponerlo: se suelta volviéndolo a tocar. */
  if ((await logo.getAttribute("data-seleccionado")) === "si") await logo.click();
  await expect(logo).not.toHaveAttribute("data-seleccionado", "si");
  await pecho.click();
  await expect(pecho).not.toHaveAttribute("data-puesta", /.+/);
  await expect(espalda).toHaveAttribute("data-puesta", /.+/);
});
