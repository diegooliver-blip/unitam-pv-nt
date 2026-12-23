import { expect, test, type Page } from "@playwright/test";
import {
  abrirAltaClasica,
  abrirTalla,
  alCarrito,
  altaRapida,
  elegirCamino,
  entrar,
  escribirCorreo,
} from "./entrar";

/* v44 · Lote 4 — Cliente, catálogo y encabezado. Una prueba por hallazgo;
 * cada una se vio fallar antes del arreglo. */

test.beforeEach(() => {
  test.slow();
});

const buscador = (page: Page) => page.getByPlaceholder(/buscar: playera/i);

async function altaHastaFactura(page: Page, nombre: string) {
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const campo = page.getByPlaceholder(/nombre, empresa/i);
  await campo.fill(nombre);
  await campo.press("Enter");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter"); // C44
  await escribirCorreo(page);
  await expect(page.getByRole("button", { name: /venta de mostrador/i })).toBeVisible();
}

test("H08 · sin prendas, la tira no marca faltas en rojo en Prendas", async ({ page }) => {
  await entrar(page);
  await altaRapida(page);
  const prendas = page.getByTestId("ticket-del-pedido").locator('[data-paso="prendas"]');
  await expect(prendas).toContainText("Sin prendas");
  await expect(prendas).not.toContainText("Falta:");
  await expect(page.getByTestId("pendientes-prendas")).toHaveCount(0);
});

test("H09 · H14 · T-H11 · el alta no trae leyendas internas y la opción contesta la pregunta", async ({
  page,
}) => {
  await altaHastaFactura(page, "CLIENTE DE PRUEBA");
  await expect(page.getByText(/sin comprobar contra todo el ERP/i)).toHaveCount(0);
  const sinFactura = page.getByRole("button", { name: /^sin factura/i });
  await expect(sinFactura).toBeVisible();
  await expect(sinFactura).toContainText("Venta de mostrador · sin datos fiscales");
});

test("T-H11 · los buscadores llevan enterkeyhint", async ({ page }) => {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await expect(page.getByPlaceholder(/nombre, empresa/i)).toHaveAttribute("enterkeyhint", "search");
});

test("S-H5 · con «polo», las familias sin resultados llevan aria-disabled", async ({ page }) => {
  await entrar(page);
  await altaRapida(page);
  await expect(buscador(page)).toHaveAttribute("enterkeyhint", "search");
  await buscador(page).fill("polo");
  const chips = page.getByTestId("prendas-carretes").getByRole("button");
  await expect(chips.first()).toBeVisible();
  await page.waitForTimeout(600);
  const n = await chips.count();
  let ceros = 0;
  for (let i = 0; i < n; i++) {
    const c = chips.nth(i);
    if (((await c.locator(".chip-conteo").textContent()) ?? "").trim() === "0") {
      ceros++;
      await expect(c).toHaveAttribute("aria-disabled", "true");
    }
  }
  expect(ceros).toBeGreaterThan(0);
});

test("T-H7 · S-H12 · H11 · la ficha: talla sobre la barra, Bordar distinto e IVA en el monto", async ({
  page,
}) => {
  await entrar(page);
  await altaRapida(page);
  await buscador(page).fill("polo");
  await page.waitForTimeout(900);
  await page.locator("ul.grid > li button").first().click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();

  /* S-H12: con 0 piezas el botón del bordado no se ve igual que «Al carrito»;
   * desde el 2026-11-30 dice «Personalizar logotipo» (glosario v44 · P3). */
  const fondo = (n: string) =>
    page
      .getByRole("button", { name: n, exact: true })
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect.soft(await fondo("Personalizar logotipo")).not.toBe(await fondo("Agregar al pedido"));

  /* T-H7: el campo de piezas de la talla tocada queda arriba de la barra. */
  const campo = await abrirTalla(page, 3);
  await page.waitForTimeout(400);
  const caja = (await campo.boundingBox())!;
  const barra = (await page.locator("section.prendas-hoja footer").boundingBox())!;
  expect.soft(caja.y + caja.height).toBeLessThanOrEqual(barra.y);

  /* H11: el subtotal de la ficha dice su base. */
  await campo.fill("2");
  await expect(page.getByTestId("subtotal-ficha")).toContainText("+ IVA");
});

test("H11 · H17 · el carrito: cada monto con su marca de IVA y etiquetas sin cortar", async ({
  page,
}) => {
  await entrar(page);
  await altaRapida(page);
  await alCarrito(page, "polo", 2);
  await page.getByTestId("abrir-pedido").click();
  /* v48 (Diego 2026-12-02): sin contadores en el carrito; las etiquetas del
   * pie (Prendas, IVA, Total) son las que no se cortan. */
  await expect(page.getByTestId("contadores-carrito")).toHaveCount(0);
  await expect.soft(page.getByText(/c\/u/).first()).toContainText("+ IVA");
  const cortadas = await page
    .getByTestId("panel-del-pedido")
    .locator("footer dt")
    .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).length);
  expect(cortadas).toBe(0);
});
