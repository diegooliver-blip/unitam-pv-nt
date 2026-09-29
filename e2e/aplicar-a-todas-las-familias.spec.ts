import { expect, test, type Page } from "@playwright/test";
import { entrar, pasarPrendas, abrirTalla } from "./entrar";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * Encenderlo copia el bordado ya trabajado a TODAS las prendas del carrito,
 * de cualquier familia (misma lógica que `bordado-para-todas.ts`); apagarlo les devuelve lo que
 * tenían. El estado se lee del pedido, no de un booleano guardado. Ver
 * `src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx`. */

const CAMISAS = ["CACSML0A2203C", "CACSML0A2245C"] as const;
const POLO = "PLCSTPCJ6316C";
const CAPTURAS = process.env.CAPTURAS;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function alCarrito(page: Page, sku: string) {
  await buscador(page).fill(sku);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    await page.waitForTimeout(700);
    await page.locator("ul.grid > li button").first().click();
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

test("encender copia el logotipo a todas las prendas; apagar las deja como estaban", async ({
  page,
}) => {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE INTERRUPTOR");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
  for (const sku of [...CAMISAS, POLO]) await alCarrito(page, sku);

  /* Toques 2 a 4 en UNA prenda: activar, elegir, generar. */
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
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

  /* Las otras dos se marcan a mano: el interruptor no marca ninguna. */
  const lleva = page.getByRole("radio", { name: "Lleva bordado" });
  await lleva.nth(1).click();
  await lleva.nth(2).click();
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(2);

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  const alto = (await interruptor.boundingBox())!.height;
  expect(alto).toBeGreaterThanOrEqual(44);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cierre-interruptor-apagado.png` });

  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  /* Las tres lo llevan, el polo también. Su catálogo no confirma el pecho
   * izquierdo: se dice en pantalla, y la posición la confirma Bordados. */
  await expect(page.getByText("Bordado definido")).toHaveCount(3);
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(0);
  await expect(page.getByTestId("familia-sin-posicion")).toContainText(
    /posición sin confirmar en su catálogo, la confirma Bordados/,
  );
  await expect(page.getByText(/sin posición del catálogo/)).toHaveCount(0);
  /* La firma no se da por puesta: el consentimiento sigue sin marcar. */
  await expect(page.getByTestId("consentimiento-casilla")).not.toBeChecked();
  if (CAPTURAS) {
    await page.screenshot({ path: `${CAPTURAS}/cierre-interruptor-encendido.png` });
    /* Con texto no hay digitalización: la sección solo sale con logotipo. */
    const serv = page.getByRole("heading", { name: "Servicios del pedido" });
    if ((await serv.count()) > 0) console.log("SERVICIOS", await serv.locator("..").innerText());
  }

  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(2);
  await expect(page.getByText("Bordado definido")).toHaveCount(1);
});
