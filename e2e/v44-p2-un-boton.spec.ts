import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, pasarPrendas } from "./entrar";

/* UN SOLO BOTÓN DE LOGOTIPO POR PRENDA (Diego, 2026-11-30): «En el carrito hay
 * un botón en cada prenda que dice PERSONALIZAR BORDADO, se confunde con el
 * botón para agregar logotipos, eliminar ese botón en cada prenda y dejar solo
 * el de personalizar el logotipo».
 *
 * Desde el 30-nov (noche) ni siquiera queda uno por prenda: «quita el botón
 * PERSONALIZAR LOGOTIPO de cada una de las prendas del carrito, sólo debe de
 * haber 1, el largo y grande dentro del carrito». Cada fila enseña sólo su
 * línea de estado. Y desde el 2026-12-01 (v46), con prendas y CERO logotipos,
 * ese único «Personalizar logotipo» va fijo al pie, a la vista sin desplazar,
 * como el único azul; «Pagar ahora» queda secundario con «Sin bordado». */

const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, nombre: /CAMISA DE VESTIR/i },
  { sku: "BAHSMCCC4202D", piezas: 2, nombre: /BATA CORTA/i },
] as const;

test.beforeEach(() => {
  test.slow();
});

test("el pedido: un solo «Personalizar logotipo», al pie con 0 logotipos, y «Pagar ahora · Sin bordado» secundario", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE UN BOTON");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();

  const filas = hoja.getByTestId("carrito-partida");
  await expect(filas).toHaveCount(PEDIDO.length);
  for (let i = 0; i < PEDIDO.length; i++) {
    const fila = filas.nth(i);
    /* Ningún botón de logotipo por prenda; sólo su estado en una línea. */
    await expect(fila.getByRole("button", { name: /Personalizar logotipo/i })).toHaveCount(0);
    await expect(fila.getByRole("button", { name: /Personalizar bordado/i })).toHaveCount(0);
    await expect(fila.getByRole("button", { name: /Editar bordado/i })).toHaveCount(0);
    await expect(fila.getByTestId("estado-logotipo-partida")).toHaveText("Sin logotipo");
  }
  await expect(hoja.getByText("Personalizar bordado", { exact: true })).toHaveCount(0);

  /* UNO solo en toda la hoja, a la vista sin desplazar y ≥ 44 px. */
  const unico = hoja.getByRole("button", { name: "Personalizar logotipo" });
  await expect(unico).toHaveCount(1);
  await expect(unico).toBeInViewport({ ratio: 1 });
  const caja = await unico.boundingBox();
  expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44);

  /* «Pagar ahora» sigue, pero secundario y diciendo que va sin bordado. */
  const pagar = hoja.getByTestId("pagar-ahora");
  await expect(pagar).toContainText("Pagar ahora");
  await expect(pagar).toContainText("Sin bordado");
  await expect(pagar).not.toHaveAttribute("data-avanza", "si");

  /* Tocarlo abre el estudio de bordado. */
  await unico.click();
  await pasarPrendas(page);
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
});
