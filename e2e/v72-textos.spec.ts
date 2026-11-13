import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirLogotipo,
  elegirTexto,
  firmarElBordado,
  letraYColorDelTexto,
  pasarPrendas,
  sinCompuertaPorOmision,
} from "./entrar";

/* v72 · TEXTOS EN LA PANTALLA (Diego, 2026-10-28; «YA implementes todo lo de
 * textos», 2026-11-14). Sólo textos: cintas y bordado cosido siguen en pausa.
 *  1. COMPUERTA ESTRICTA: al entrar a la posición sólo se ven Logotipo · Texto;
 *     nada elegido por omisión, ni QR / base de datos / esta tablet.
 *  2. Texto → «JUAN PÉREZ» con su letra, hilo y medida → generar → la hoja del
 *     pedido con la miniatura del texto, como la del logotipo → firma.
 *  3. Logotipo sigue igual, y el ir y venir no pierde el camino. */

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });
const CAPTURAS = process.env.CAPTURAS_V72 ?? "test-results/v72";

async function alEstudio(page: Page, nombre: string) {
  await clienteNuevo(page, nombre);
  /* Esta prueba mira la compuerta cerrada: sin el manejador que la cruza. */
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
}

test.beforeEach(() => {
  test.slow();
});

test("compuerta estricta: sólo Logotipo · Texto hasta elegir; Logotipo sigue igual", async ({
  page,
}, info) => {
  await alEstudio(page, "CLIENTE COMPUERTA V72");
  const gate = page.getByTestId("que-va-en-la-posicion");
  await expect(gate).toBeVisible({ timeout: 15_000 });
  await expect(gate).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("que-va-logotipo")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("que-va-texto")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  await expect(page.getByTestId("texto-completo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Un texto" })).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/textos-compuerta-${info.project.name}.png` });

  await elegirLogotipo(page);
  await expect(gate).toHaveAttribute("data-pendiente", "no");
  const origenes = page.getByTestId("de-donde-sale");
  await expect(origenes).toBeVisible();
  /* Al texto y de regreso: los orígenes del logotipo siguen ahí. */
  await elegirTexto(page);
  await expect(origenes).toHaveCount(0);
  await elegirLogotipo(page);
  await expect(origenes).toBeVisible();
});

test("texto JUAN PÉREZ: generar, miniatura en la hoja del pedido y firma", async ({
  page,
}, info) => {
  page.on("dialog", (d) => void d.accept());
  await alEstudio(page, "CLIENTE TEXTO V72");
  await elegirTexto(page);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);

  await page.getByLabel("Texto que va bordado").fill("JUAN PÉREZ");
  await letraYColorDelTexto(page);
  await expect(page.getByTestId("medida-1")).toContainText("Cabe");
  await expect(page.getByTestId("texto-fallos")).toHaveAttribute("data-fallos", "0");
  await page.screenshot({ path: `${CAPTURAS}/textos-editor-${info.project.name}.png` });

  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  const generar = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  await expect(generar).toBeEnabled();
  await generar.click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });
  await page.screenshot({ path: `${CAPTURAS}/textos-generado-${info.project.name}.png` });

  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible();
  const mini = hoja.getByTestId("hoja-texto-mini").first();
  await expect(mini).toBeVisible();
  await expect(mini).toHaveAttribute("aria-label", /JUAN PÉREZ/);
  await mini.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/textos-hoja-${info.project.name}.png` });

  await firmarElBordado(page);
  await page.screenshot({ path: `${CAPTURAS}/textos-firma-${info.project.name}.png` });
});
