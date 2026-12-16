import { expect, test, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  alTamanoEnLaPrenda,
} from "./entrar";
import {
  abrirLetraDelRenglon,
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
} from "./entrar";

/* v53 · TEXTOS BORDADOS COMPLETOS (Diego, 2026-10-16).
 *
 * «Ya hay un espacio pero no se ve tan detallado.» El camino «Un texto» de 4.1
 * es ahora hasta 3 renglones con la LETRA REAL DEL ERP (el alto lo fija la
 * letra), hilo por renglón, medida por talla contra el ancho de la posición,
 * reglas del NT en vivo (`revisarTextoBordado`), nombre por pieza y el cobro
 * LG006A/LG007A. `src/components/flujo/paso3/TextoCompleto.tsx`. */

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const CAPTURAS = "test-results/v53";

async function alTexto(page: Page, nombre: string) {
  await clienteNuevo(page, nombre);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await pasarPrendas(page);
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  /* La clave va primero (Diego, 2026-11-23): sin ella no hay captura. */
  await page.getByTestId("clave-texto-LG007A").click();
  await expect(page.getByTestId("texto-completo")).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

test("dos renglones con letras distintas, InitCap corregido, nombre por pieza y cobro", async ({
  page,
}) => {
  await alTexto(page, "CLIENTE TEXTOS V53");

  /* Renglón 1: Nombre, letra por omisión del ERP (14, 7 mm). */
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await page.getByTestId("hilo-renglon-1").getByRole("radio").nth(1).click();
  /* Bitácora NV-11 (4-dic): el contador «/50» se quitó; el 50 sólo avisa al pasarse. */
  await expect(page.getByTestId("contador-1")).toHaveCount(0);
  await expect(page.getByTestId("medida-1")).toContainText("Cabe ✓");

  /* Renglón 2 en cursiva: sólo admite mayúscula inicial → se corrige de un toque. */
  /* Con LG007A el renglón 2 ya viene (la clave dice cuántos). */
  await page.getByLabel(/Texto del renglón 2/).fill("VENTAS");
  await abrirLetraDelRenglon(page, 2);
  await page.getByTestId("fuente-2-15").click();
  await expect(page.getByTestId("fuente-2-15")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("hilo-renglon-2").getByRole("radio").nth(1).click();
  await expect(page.getByTestId("corregir-initcap-2")).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/01-initcap.png` });
  await page.getByTestId("corregir-initcap-2").click();
  await expect(page.getByLabel(/Texto del renglón 2/)).toHaveValue("Ventas");
  await expect(page.getByTestId("texto-fallos")).toHaveAttribute("data-fallos", "0");

  /* Cobro: dos renglones = LG007A. */
  await expect(page.getByTestId("cobro-texto")).toContainText("LG007A");
  await expect(page.getByTestId("cobro-texto")).toContainText("por pieza");

  /* Nombre por pieza: no cuadra hasta que cada pieza lleva el suyo. */
  await abrirLetraDelRenglon(page, 1);
  await page.getByTestId("nombre-por-pieza").check();
  const filas = page.locator('[data-testid^="nombre-pieza-"]');
  const n = await filas.count();
  expect(n).toBeGreaterThan(0);
  await expect(page.getByTestId("texto-fallos")).not.toHaveAttribute("data-fallos", "0");
  await page.getByTestId("pegar-lista").click();
  await page
    .getByTestId("lista-de-nombres")
    .fill(Array.from({ length: n }, (_, k) => `PIEZA ${k + 1}`).join("\n"));
  await page.getByTestId("repartir-lista").click();
  await expect(page.getByTestId("cuenta-nombres")).toHaveText(`${n} de ${n} con texto`);
  await expect(page.getByTestId("texto-fallos")).toHaveAttribute("data-fallos", "0");
  await page.screenshot({ path: `${CAPTURAS}/02-completo.png` });

  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeEnabled();
});

test("un texto que no cabe no deja generar", async ({ page }) => {
  await alTexto(page, "CLIENTE NO CABE V53");
  await page.getByLabel("Texto que va bordado").fill("UNIFORMES DE TAMPICO SA DE CV");
  await abrirLetraDelRenglon(page, 1);
  await page.getByTestId("fuente-1-27").click();
  await page.getByTestId("hilo-renglon-1").getByRole("radio").nth(1).click();
  await expect(page.getByTestId("medida-1")).toContainText("No cabe");
  await expect(page.getByTestId("texto-fallos")).not.toHaveAttribute("data-fallos", "0");
  await page.screenshot({ path: `${CAPTURAS}/03-no-cabe.png` });
  /* TEXTOS QUE NO CABEN NO AVANZAN (orden 11 del 24-nov, DEFINIDO 2026-11-24):
   * el freno ya no espera a «Generar»; desde el editor del texto no se sigue. */
  await expect(page.getByTestId("siguiente-al-tamano")).toBeDisabled();
});
