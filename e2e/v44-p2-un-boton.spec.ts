import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, pasarPrendas } from "./entrar";

/* UN SOLO BOTÓN DE LOGOTIPO POR PRENDA (Diego, 2026-11-30): «En el carrito hay
 * un botón en cada prenda que dice PERSONALIZAR BORDADO, se confunde con el
 * botón para agregar logotipos, eliminar ese botón en cada prenda y dejar solo
 * el de personalizar el logotipo».
 *
 * Cada prenda del pedido muestra exactamente un «Personalizar logotipo», cero
 * «Personalizar bordado» / «Editar bordado», y su línea de estado debajo.
 * Tocarlo abre el estudio (4.1) en ESA prenda. */

const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, nombre: /CAMISA DE VESTIR/i },
  { sku: "BAHSMCCC4202D", piezas: 2, nombre: /BATA CORTA/i },
] as const;

test.beforeEach(() => {
  test.slow();
});

test("cada prenda del carrito: un solo «Personalizar logotipo» que abre el estudio en ella", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE UN BOTON");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
  await expect(hoja).toBeVisible();

  const filas = hoja.getByTestId("carrito-partida");
  await expect(filas).toHaveCount(PEDIDO.length);
  for (let i = 0; i < PEDIDO.length; i++) {
    const fila = filas.nth(i);
    await expect(fila.getByRole("button", { name: "Personalizar logotipo" })).toHaveCount(1);
    await expect(fila.getByRole("button", { name: /Personalizar bordado/i })).toHaveCount(0);
    await expect(fila.getByRole("button", { name: /Editar bordado/i })).toHaveCount(0);
    await expect(fila.getByText(/Personalizar bordado/i)).toHaveCount(0);
    /* Estado en una línea debajo del botón. */
    await expect(fila.getByTestId("estado-logotipo-partida")).toHaveText("Sin logotipo");
    /* Área táctil ≥ 44 px. */
    const caja = await fila.getByRole("button", { name: "Personalizar logotipo" }).boundingBox();
    expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  /* En todo el carrito no queda ningún «Personalizar bordado». */
  await expect(hoja.getByText("Personalizar bordado", { exact: true })).toHaveCount(0);

  /* Tocar el de la SEGUNDA prenda abre el estudio con esa prenda. */
  await filas
    .filter({ hasText: PEDIDO[1].nombre })
    .getByRole("button", { name: "Personalizar logotipo" })
    .click();
  await pasarPrendas(page);
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[1].nombre,
  );
});
