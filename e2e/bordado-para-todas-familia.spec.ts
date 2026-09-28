import { expect, test, type Page } from "@playwright/test";
import { entrar, cobrarLoDeHoy } from "./entrar";

/* «APLICAR BORDADO A TODAS LAS FAMILIAS» · lo que se hereda y lo que no.
 *
 * Dentro de la familia del origen (misma clasificación ERP y misma manga) la
 * copia es la misma vista previa que el cliente ya vio: hereda el «generado»
 * y «Pagar ahora» va directo al cierre, sin volver al estudio. Una prenda de
 * otra familia queda «Verifica este bordado» y «Pagar ahora» lleva al estudio.
 * La firma sigue en el cierre, sobre todo el pedido. Ver
 * `src/lib/bordado-para-todas.ts`. */

/** Tres camisas casuales de manga larga: PT_CAMISA · manga larga. */
const CAMISAS = ["CACSML0A2203C", "CACSML0A2245C", "CACSML0A2284C"] as const;
/** Polo con catálogo de posiciones que admite la espalda: PT_PLAYERA. */
const POLO = "PLCSTPCJ6316C";

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });
const estudio = (page: Page) => page.getByRole("heading", { name: /personaliza el bordado/i });
const cierre = (page: Page) =>
  page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i });

async function clienteNuevo(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE MISMA FAMILIA");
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
  if ((await talla.count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await expect(talla).toBeVisible();
  await talla.fill(String(piezas));
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

/** Borda la primera prenda con un texto en `parte`, lo genera (toque 4) y
 *  abre el carrito para aplicarlo a todas las familias. */
async function bordarGenerarYAplicar(page: Page, parte: string) {
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(estudio(page)).toBeVisible();
  await page.getByTestId(`parte-${parte}`).click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
}

/** Consentimiento, firma y folio. La cadena de evidencia no se salta. */
async function firmarYLevantar(page: Page) {
  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();

  await page.getByTestId("consentimiento-casilla").check();
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });

  const lienzo = page.locator("canvas.touch-none").first();
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();

  await cobrarLoDeHoy(page);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

test("misma familia: se genera una vez, se aplica a todas y se paga sin volver al estudio", async ({
  page,
}) => {
  await clienteNuevo(page);
  for (const sku of CAMISAS) await alCarrito(page, sku, 2);

  await bordarGenerarYAplicar(page, "Pecho-izquierdo");
  const hoja = carrito(page);
  await expect(hoja.getByText(`3 de 3 prendas llevan bordado`)).toBeVisible();
  await expect(hoja.getByText(/lista, misma vista previa/)).toBeVisible();
  /* Ninguna de la misma familia pide verificarse. */
  await expect(hoja.getByTestId("verifica-este-bordado")).toHaveCount(0);

  /* «Pagar ahora» llega a Revisa y cierra, sin pasar por el estudio. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(cierre(page)).toBeVisible();
  await expect(estudio(page)).toHaveCount(0);

  /* La firma y el folio siguen existiendo, en su orden. */
  await firmarYLevantar(page);
});

test("otra familia: queda «Verifica este bordado» y pagar lleva al estudio", async ({ page }) => {
  await clienteNuevo(page);
  await alCarrito(page, CAMISAS[0], 2);
  await alCarrito(page, CAMISAS[1], 2);
  await alCarrito(page, POLO, 2);

  await bordarGenerarYAplicar(page, "Espalda");
  const hoja = carrito(page);
  await expect(hoja.getByText(`3 de 3 prendas llevan bordado`)).toBeVisible();
  /* Solo el polo —otra familia— pide verificarse, con su botón al estudio. */
  const verifica = hoja.getByTestId("verifica-este-bordado");
  await expect(verifica).toHaveCount(1);
  await expect(verifica).toContainText("Verifica este bordado");
  await expect(verifica.getByRole("button", { name: "Verificar en el estudio" })).toBeVisible();

  /* «Pagar ahora» no se salta la vista previa del polo: va al estudio. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(estudio(page)).toBeVisible();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(cierre(page)).toBeVisible();
});
