import { expect, test, type Page } from "@playwright/test";
import { entrar, abrirTalla } from "./entrar";

/* EL CAMINO QUE REPORTÓ EL USUARIO, TAL CUAL.
 *
 * Tres prendas de familias distintas → carrito → «Lleva bordado» en la primera
 * → el estudio pregunta «¿Qué prendas van a llevar bordado?» → se marcan las
 * tres → Seguir → Pecho izquierdo, texto, generar → en «Revisa tu bordado y
 * cierra» se enciende «Aplicar logotipo a todas las familias» → las tres llevan
 * bordado y ninguna queda por verificar ni por definir. Ver
 * `src/components/flujo/paso3/Editor.tsx` (paso 1) y
 * `src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx`. */

/** Camisa casual (PT_CAMISA), polo (PT_PLAYERA) y bata corta: tres familias. */
const PEDIDO = ["CACSML0A2203C", "PLCSTPCJ6316C", "BAHSMCCC4202D"] as const;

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
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE TODAS LAS PRENDAS");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
}

async function alCarrito(page: Page, sku: string) {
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
  await talla.fill("2");
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

test.beforeEach(() => {
  test.slow();
});

test("carrito → estudio con las tres marcadas → cierre → aplicar a todas las familias", async ({
  page,
}) => {
  await clienteNuevo(page);
  for (const sku of PEDIDO) await alCarrito(page, sku);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  /* La primera pregunta se VE, aunque se haya llegado desde el carrito. */
  const paso1 = page.getByTestId("paso-1");
  await expect(paso1).toHaveAttribute("data-estado", "abierto");
  await expect(paso1.getByText("¿Qué prendas van a llevar bordado?")).toBeVisible();

  const tarjetas = page.getByTestId("prenda-a-bordar").locator("button[aria-pressed]");
  await expect(tarjetas).toHaveCount(PEDIDO.length);
  /* La prenda con la que se llegó ya viene marcada; se marcan las otras dos. */
  await expect(tarjetas.nth(0)).toHaveAttribute("aria-pressed", "true");
  for (const i of [1, 2]) {
    await expect(tarjetas.nth(i)).toHaveAttribute("aria-pressed", "false");
    await tarjetas.nth(i).click();
  }
  for (const i of [0, 1, 2]) await expect(tarjetas.nth(i)).toHaveAttribute("aria-pressed", "true");

  await paso1.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  const interruptor = page.getByTestId("interruptor-todas-las-familias");
  await expect(interruptor).toBeVisible();
  await expect(interruptor).toHaveAttribute("role", "switch");
  /* «Ver desglose y firmar» YA aplicó el mismo logotipo a las otras dos
   * marcadas (`pagar` en routes/index.tsx): se llega al cierre con el
   * interruptor encendido, sin que el estudio pida definir las demás. */
  await expect(interruptor).toHaveAttribute("aria-checked", "true");

  /* Las tres llevan bordado; ninguna por verificar ni por definir. */
  await expect(page.getByText("Bordado definido")).toHaveCount(PEDIDO.length);
  await expect(page.getByTestId("verifica-este-bordado")).toHaveCount(0);
  await expect(page.getByText(/falta definir/i)).toHaveCount(0);

  /* Y SE PUEDE APAGAR: el bordado se queda solo en la prenda original. */
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Bordado definido")).toHaveCount(1);
  /* Y volver a encender lo pone otra vez en las tres. */
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Bordado definido")).toHaveCount(PEDIDO.length);
});
