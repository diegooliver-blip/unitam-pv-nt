import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
} from "./entrar";

/* APLICAR A TODAS, FAMILIA POR FAMILIA · la gorra (Diego, 2026-10-15 noche).
 *
 * Reportado: con polo + gorra, «Aplicar logotipo a todas las familias» ponía
 * la gorra como si fuera camisa: el logotipo flotaba donde iría el pecho. Por
 * el camino de Diego: bordado en la polo (pecho izq.) → cierre → interruptor →
 * la gorra recibe una posición de SU catálogo del ERP (región «frente lado
 * izquierdo») y se DIBUJA en el frente de su foto, dentro del área calibrada
 * (`src/lib/calibracion-de-dibujo.ts`, PT_GORRA región 415: x 64 %, y 44.4 %). */

const POLO = "PLCSTPCJ6316C";
const GORRA = "GOCSTP0A2801U";
/* Posiciones de la gorra en la región 415 (frente lado izquierdo) del ERP. */
const DE_LA_GORRA = ["0803M1", "0801XM", "08019F", "0803EW"];
const CAPTURAS = process.env.CAPTURAS;

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

test("polo + gorra: la gorra recibe su frente y se dibuja en el frente de su foto", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE GORRA");
  for (const sku of [POLO, GORRA]) await alCarrito(page, sku);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  /* Un toque aplica, sin plan que confirmar (orden de Diego, 2026-10-20,
   * «quita la doble verificación»); el resultado dice, familia por familia,
   * dónde quedó. */
  await interruptor.click();
  const gorraEnElPlan = page.getByTestId("linea-de-familia").filter({ hasText: /Gorra/ });
  await expect(gorraEnElPlan).toContainText(/Frente/);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v43-plan-${info.project.name}.png` });
  await expect(interruptor).toHaveAttribute("aria-checked", "true");

  /* Las 4 vistas de la gorra (la segunda prenda). */
  await page.getByTestId("abrir-cuatro-vistas").nth(1).click();
  const dialogo = page.getByTestId("cuatro-vistas");
  await expect(dialogo).toBeVisible();
  const frente = dialogo.locator('[data-testid="cuatro-vistas-vista"][data-vista="Frente"]');
  const logo = frente.locator("[data-clave]");
  await expect(logo).toHaveCount(1);
  const clave = (await logo.getAttribute("data-clave"))!;
  expect(DE_LA_GORRA).toContain(clave);
  await expect(logo).toHaveAttribute("data-posicion", "Frente lado izquierdo");

  /* La caja del logotipo, en % de la caja de la foto: dentro del área calibrada. */
  const caja = (await frente.locator("[data-bordados]").boundingBox())!;
  const l = (await logo.boundingBox())!;
  const cx = ((l.x + l.width / 2 - caja.x) / caja.width) * 100;
  const cy = ((l.y + l.height / 2 - caja.y) / caja.height) * 100;
  console.log(
    `[${info.project.name}] gorra ${clave}: centro ${cx.toFixed(1)} % / ${cy.toFixed(1)} %`,
  );
  expect(Math.abs(cx - 64)).toBeLessThan(6);
  expect(Math.abs(cy - 44.4)).toBeLessThan(8);
  /* Y NO en el pecho de la camisa (67 % / 31 %). */
  expect(cy).toBeGreaterThan(36);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v43-gorra-${info.project.name}.png` });
});
