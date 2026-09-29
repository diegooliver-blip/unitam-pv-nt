import { expect, test, type Page } from "@playwright/test";
import { entrar, abrirTalla } from "./entrar";

/* ¿QUÉ PRENDAS VAN A LLEVAR BORDADO? · la primera pregunta del estudio.
 *
 * Antes era «¿qué prenda vas a bordar?» y se elegía UNA. Ahora cada prenda es
 * un botón conmutable y se marcan varias; la marca es la misma «lleva bordado»
 * del carrito y del cierre (`marcarBordado` en `pedido-erp.tsx`), no un
 * segundo estado. La PRIMERA que se marcó queda como la prenda activa y es la
 * que se ve en la previsualización. */

const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, nombre: /CAMISA DE VESTIR/i },
  { sku: "BAHSMCCC4202D", piezas: 3, nombre: /BATA CORTA/i },
  { sku: "PAISCR0A19", piezas: 3, nombre: /PANT C.RECTO/i },
] as const;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

async function clienteNuevo(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE VARIAS PRENDAS");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(mostrador).toBeVisible();
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
}

async function alCarrito(page: Page, sku: string, piezas: number) {
  await buscador(page).fill(sku);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await abrirTalla(page);
  await expect(talla).toBeVisible();
  await talla.fill(String(piezas));
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

/** Capturas de evidencia, solo si se pide una carpeta. */
async function capturar(page: Page, nombre: string) {
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

test.beforeEach(() => {
  test.slow();
});

test("se marcan 2 de 3 prendas y la primera marcada es la que se ve", async ({ page }) => {
  await clienteNuevo(page);
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: /Personalizar el bordado/i })
    .click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  const paso1 = page.getByTestId("paso-1");
  await expect(paso1).toHaveAttribute("data-estado", "abierto");
  await capturar(page, "1-primera-pregunta");

  await expect(page.getByText("¿Qué prendas van a llevar bordado?")).toBeVisible();
  const marca = (n: RegExp) =>
    page.getByTestId("prenda-a-bordar").filter({ hasText: n }).getByRole("button").first();

  /* Ninguna nace marcada: la pregunta no se contesta sola. */
  for (const p of PEDIDO) await expect(marca(p.nombre)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Seguir", exact: true })).toBeDisabled();

  /* Se marca la BATA primero y luego el pantalón: la activa es la bata. */
  await marca(PEDIDO[1].nombre).click();
  await marca(PEDIDO[2].nombre).click();
  await expect(marca(PEDIDO[1].nombre)).toHaveAttribute("aria-pressed", "true");
  await expect(marca(PEDIDO[2].nombre)).toHaveAttribute("aria-pressed", "true");
  await expect(marca(PEDIDO[0].nombre)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[1].nombre,
  );
  await capturar(page, "2-dos-marcadas");

  /* Desmarcar la activa pasa a la siguiente marcada; volver a marcarla la
   * pone al final de la fila. */
  await marca(PEDIDO[1].nombre).click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[2].nombre,
  );
  await marca(PEDIDO[1].nombre).click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[2].nombre,
  );

  await page.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(paso1).toHaveAttribute("data-estado", "hecho");
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[2].nombre,
  );
  await capturar(page, "3-paso-2-abierto");

  /* La marca es la del pedido: el carrito dice lo mismo. */
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(
    page
      .getByRole("dialog", { name: "Carrito del pedido" })
      .getByRole("radio", { name: "Lleva bordado", checked: true }),
  ).toHaveCount(2);
});
