import { expect, test, type Page } from "@playwright/test";
import { entrar, pasarPrendas, abrirTalla } from "./entrar";

/* EL CARRITO ES EL CENTRO DEL PEDIDO, no el estudio de bordado.
 *
 * Lo que se reportó: «Al carrito» mandaba solo a «Personaliza el bordado» y no
 * había forma de agregar la segunda prenda sin ir y volver. Aquí se comprueba
 * el camino correcto: agregar varias prendas sin salir del catálogo, abrir el
 * carrito, decidir cuáles llevan bordado, copiar el mismo a todas y pagar. */

const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, nombre: /CAMISA DE VESTIR/i },
  { sku: "BAHSMCCC4202D", piezas: 3, nombre: /BATA CORTA/i },
  { sku: "PAISCR0A19", piezas: 3, nombre: /PANT C.RECTO/i },
] as const;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function clienteNuevo(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE CARRITO");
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

test.beforeEach(() => {
  test.slow();
});

test("Al carrito se queda en el catálogo, y el carrito lleva a pagar", async ({ page }) => {
  await clienteNuevo(page);
  for (const p of PEDIDO) {
    await alCarrito(page, p.sku, p.piezas);
    /* Ni una sola vez salta al estudio. */
    await expect(buscador(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toHaveCount(0);
  }

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  await expect(hoja).toBeVisible();
  /* El resumen completo: cada modelo, y el IVA de la sucursal. */
  for (const p of PEDIDO) await expect(hoja.getByText(p.sku, { exact: true })).toBeVisible();
  await expect(hoja.getByText(/IVA \d+ %/)).toBeVisible();

  /* Sin bordado marcado, pagar lleva directo al cierre. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();
  /* Y en el cierre se puede decidir lo mismo que en el carrito. */
  await expect(page.getByRole("radio", { name: "Lleva bordado" })).toHaveCount(PEDIDO.length);
});

test("se marca qué lleva bordado, se copia a todas y se paga", async ({ page }) => {
  await clienteNuevo(page);
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  const radios = hoja.getByRole("radio", { name: "Lleva bordado" });
  /* Prender la primera prenda manda directo a personalizarla. */
  await radios.nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  /* Con varias prendas, la primera pregunta es cuáles llevan bordado. */
  await pasarPrendas(page);
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");

  /* Con un bordado ya definido, prender otra prenda se queda en el carrito. */
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(1).click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).getByText("Falta definir el bordado")).toHaveCount(1);

  /* Un solo diseño a todas las marcadas, de cualquier familia. La bata recibe
   * el mismo logotipo en la misma posición; su catálogo no la confirma y se
   * dice en pantalla (la confirma Bordados), no se le inventa otra. */
  await carrito(page)
    .getByRole("button", { name: "Aplicar el mismo bordado a todas las prendas" })
    .click();
  await expect(
    carrito(page).getByText(/posición sin confirmar en el catálogo de esta prenda/),
  ).toBeVisible();
  await expect(carrito(page).getByText(/“UNITAM”/)).toHaveCount(2);
  await expect(carrito(page).getByText("Falta definir el bordado")).toHaveCount(0);

  /* Aún sin generar: pagar regresa al estudio para generar (toque 4), una
   * vez por cada bordado que el cliente todavía no ha visto. */
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  const cierre = page.getByRole("heading", { name: /revisa tu bordado y cierra/i });
  const estudio = page.getByRole("heading", { name: /personaliza el bordado/i });
  await expect(estudio).toBeVisible();
  for (let i = 0; i < 3 && (await cierre.count()) === 0; i++) {
    await expect(estudio).toBeVisible();
    await pasarPrendas(page);
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
    await expect(cierre.or(estudio)).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
});

test("un bordado se aplica a todas las familias desde Revisa y cierra", async ({ page }) => {
  await clienteNuevo(page);
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  /* Solo la primera lleva bordado: se define y se va al cierre. */
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await pasarPrendas(page);
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");

  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
  await expect(page.getByText(`1 de ${PEDIDO.length} prendas llevan bordado`)).toBeVisible();

  await page.getByTestId("aplicar-a-todas-las-familias").click();
  /* Todas quedan marcadas; las familias sin posición en el catálogo lo dicen. */
  await expect(
    page.getByText(`${PEDIDO.length} de ${PEDIDO.length} prendas llevan bordado`),
  ).toBeVisible();
});
