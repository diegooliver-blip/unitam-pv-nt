import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  compuertaCerrada,
  elegirCinta,
  elegirLogotipo,
  elegirTexto,
  pasarPrendas,
} from "./entrar";

/* v72 · TEXTO Y CINTAS (Diego, 2026-10-28).
 *  1. COMPUERTA ESTRICTA: al entrar a la posición sólo se ven Logotipo ·
 *     Texto · Cinta; nada de QR / base de datos / esta tablet hasta tocar
 *     «Logotipo». Texto lleva ahí mismo a escribir.
 *  2. Texto con reglas del ERP: M3 (MAYÚSCULAS / Oración) y el ancho que
 *     bloquea GENERAR.
 *  3. Cinta elegida y pintada en la prenda; volver a «Logotipo» no pierde lo
 *     que el logotipo traía (el panel no se desmonta).
 *  El cobro sin doble cinta (64.65, no 129.30) lo cuadra al centavo
 *  `evals/datos/reglas-cintas.ts`; aquí se mira que la hoja no lo duplique. */

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function alEstudio(page: Page, nombre: string, sku = "CACSML0A2203C") {
  await clienteNuevo(page, nombre);
  /* Esta prueba mira la compuerta cerrada: sin el manejador que la cruza. */
  await page.removeLocatorHandler(compuertaCerrada(page));
  await alCarrito(page, sku);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
}

test.beforeEach(() => {
  test.slow();
});

test("compuerta estricta: sólo Logotipo · Texto · Cinta hasta elegir", async ({ page }) => {
  await alEstudio(page, "CLIENTE COMPUERTA V72");
  const gate = page.getByTestId("que-va-en-la-posicion");
  await expect(gate).toBeVisible({ timeout: 15_000 });
  await expect(gate).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("que-va-logotipo")).toBeVisible();
  await expect(page.getByTestId("que-va-texto")).toBeVisible();
  /* Nada de los orígenes del logotipo ni del editor del texto todavía. */
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  await expect(page.getByTestId("ver-indice")).toHaveCount(0);
  await expect(page.getByTestId("texto-completo")).toHaveCount(0);
  /* El nombre accesible de siempre. */
  await expect(page.getByRole("button", { name: "Un texto" })).toBeVisible();

  await elegirLogotipo(page);
  await expect(gate).toHaveAttribute("data-pendiente", "no");
  await expect(
    page.getByTestId("de-donde-sale").or(page.getByTestId("ver-indice")).first(),
  ).toBeVisible();
});

test("texto: ahí mismo a escribir, MAYÚSCULAS/Oración y el que no cabe bloquea", async ({
  page,
}) => {
  await alEstudio(page, "CLIENTE TEXTO V72");
  await elegirTexto(page);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);

  const campo = page.getByLabel("Texto que va bordado");
  await campo.fill("depto de ventas");
  await page.getByTestId("texto-a-mayusculas").click();
  await expect(campo).toHaveValue("DEPTO DE VENTAS");
  await page.getByTestId("texto-a-oracion").click();
  await expect(campo).toHaveValue("Depto de ventas");

  await campo.fill("UNIFORMES DE TAMPICO SA DE CV");
  await page.getByTestId("fuente-1-27").click();
  await page.getByLabel("Color del renglón 1").selectOption({ index: 1 });
  await expect(page.getByTestId("medida-1")).toContainText("No cabe");
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeDisabled();
});

test("cinta: se elige, se pinta y el logotipo no se desmonta", async ({ page }) => {
  await alEstudio(page, "CLIENTE CINTA V72");
  await elegirCinta(page);
  await expect(page.getByTestId("cinta-en-la-posicion")).toBeVisible();
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  const opcion = page.locator('[data-testid^="cinta-CR"]').first();
  await expect(opcion).toBeVisible();
  await opcion.click();
  await expect(page.getByTestId("cinta-resumen")).toBeVisible();
  await expect(page.getByTestId("cinta-en-la-prenda").first()).toBeVisible();

  /* Logotipo: los orígenes salen; de vuelta a la cinta y otra vez a
   * logotipo, el panel sigue montado (oculto mientras se ve la cinta). */
  await elegirLogotipo(page);
  const origenes = page.getByTestId("de-donde-sale").or(page.getByTestId("ver-indice")).first();
  await expect(origenes).toBeVisible();
  await elegirCinta(page);
  await expect(page.locator('.que-va__panel[data-que="imagen"]')).toBeHidden();
  await expect(page.locator('.que-va__panel[data-que="imagen"]')).toHaveCount(1);
  await elegirLogotipo(page);
  await expect(origenes).toBeVisible();
});
