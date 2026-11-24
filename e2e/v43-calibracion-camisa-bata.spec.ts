import { expect, test, type Page } from "@playwright/test";
import {
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  alTamanoEnLaPrenda,
} from "./entrar";

/* APLICAR A TODAS · camisa, blusa y bata se dibujan sobre SU foto (2026-10-15).
 *
 * Por el camino de Diego: polo + otra familia → bordado en el pecho izq. de la
 * polo → cierre → «Aplicar logotipo a todas las familias» → la segunda prenda
 * recibe su posición del ERP y el logotipo cae dentro de la zona calibrada de
 * SU foto (`src/lib/calibracion-de-dibujo.ts`, zona «Pecho izquierdo»). */

const POLO = "PLCSTPCJ6316C";
const CAPTURAS = process.env.CAPTURAS;

/* Centro calibrado del pecho izquierdo de cada familia, en % de la caja 3:4. */
const FAMILIAS = [
  { nombre: "bata", sku: "BAISTC0A3810U", x: 69, y: 27 },
  { nombre: "camisa", sku: "CACSML0B5501C", x: 68, y: 28 },
  { nombre: "blusa", sku: "BLCSML0B5501D", x: 66, y: 30 },
];

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

/** OLA 24-NOV: un LOGOTIPO del índice, no un texto. Con texto tomado sólo se
 *  dibujan los puntos con posiciones de texto (R5: pechos, en su clave de
 *  texto), así que ni la espalda ni el centro calibrado del logotipo se
 *  alcanzan con un texto. */
async function logoDelIndice(page: Page): Promise<void> {
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
}

test.beforeEach(() => {
  test.slow();
});

for (const f of FAMILIAS) {
  test(`polo + ${f.nombre}: el logotipo cae en el pecho izq. calibrado de su foto`, async ({
    page,
  }, info) => {
    await clienteNuevo(page, `CLIENTE ${f.nombre.toUpperCase()}`);
    for (const sku of [POLO, f.sku]) await alCarrito(page, sku);

    await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
    await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
    await pasarPrendas(page);
    await logoDelIndice(page);
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Revisar y firmar/i }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

    const interruptor = page.getByRole("switch", {
      name: /Aplicar logotipo a todas las familias/,
    });
    await interruptor.click();
    /* Sin confirmación: un toque aplica (orden de Diego, 2026-10-20, «quita la doble verificación»). */
    await expect(interruptor).toHaveAttribute("aria-checked", "true");

    /* Las 4 vistas de la segunda prenda. */
    await page.getByTestId("abrir-cuatro-vistas").nth(1).click();
    const dialogo = page.getByTestId("cuatro-vistas");
    await expect(dialogo).toBeVisible();
    const frente = dialogo.locator('[data-testid="cuatro-vistas-vista"][data-vista="Frente"]');
    const logo = frente.locator("[data-clave]");
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveAttribute("data-posicion", "Pecho izquierdo");

    const caja = (await frente.locator("[data-bordados]").boundingBox())!;
    const l = (await logo.boundingBox())!;
    const cx = ((l.x + l.width / 2 - caja.x) / caja.width) * 100;
    const cy = ((l.y + l.height / 2 - caja.y) / caja.height) * 100;
    console.log(
      `[${info.project.name}] ${f.nombre} ${await logo.getAttribute("data-clave")}: ` +
        `centro ${cx.toFixed(1)} % / ${cy.toFixed(1)} %`,
    );
    expect(Math.abs(cx - f.x)).toBeLessThan(5);
    expect(Math.abs(cy - f.y)).toBeLessThan(6);
    if (CAPTURAS)
      await page.screenshot({ path: `${CAPTURAS}/v43-${f.nombre}-${info.project.name}.png` });
  });
}

/* Espalda: la polo en «Espalda» → cada familia recibe la suya y se ve en la
 * vista de espalda de SU foto, centrada y sobre la tela. */
for (const f of FAMILIAS) {
  test(`polo + ${f.nombre}: la espalda se dibuja en la espalda de su foto`, async ({
    page,
  }, info) => {
    await clienteNuevo(page, `CLIENTE ${f.nombre.toUpperCase()} ESPALDA`);
    for (const sku of [POLO, f.sku]) await alCarrito(page, sku);
    await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
    await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
    await pasarPrendas(page);
    await logoDelIndice(page);
    /* La espalda se ve en SU vista y sus puntos son «Espalda#<clave>» (ola 24-nov):
     * se cambia a la vista «Espalda» y se toca su punto (la centrada). */
    const siguiente = page.getByTestId("siguiente-al-tamano");
    const seguir = page.getByTestId("resultado-seguir");
    const hilos = page.getByTestId("hilos-continuar");
    await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
    if (await seguir.isVisible()) await seguir.click();
    if (await hilos.isVisible()) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    } else await siguiente.click();
    await page.getByTestId("logotipo-para-asignar").first().click();
    await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
    await page.locator('button[data-punto-parte^="Espalda"]').first().click();
    await page.getByTestId("continuar-posiciones").click();
    await alTamanoEnLaPrenda(page);
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Revisar y firmar/i }).click();
    const interruptor = page.getByRole("switch", {
      name: /Aplicar logotipo a todas las familias/,
    });
    await interruptor.click();
    /* Sin confirmación: un toque aplica (orden de Diego, 2026-10-20, «quita la doble verificación»). */
    await expect(interruptor).toHaveAttribute("aria-checked", "true");

    await page.getByTestId("abrir-cuatro-vistas").nth(1).click();
    const dialogo = page.getByTestId("cuatro-vistas");
    const espalda = dialogo.locator('[data-testid="cuatro-vistas-vista"][data-vista="Espalda"]');
    const logo = espalda.locator("[data-clave]");
    await expect(logo).toHaveCount(1);
    const caja = (await espalda.locator("[data-bordados]").boundingBox())!;
    const l = (await logo.boundingBox())!;
    const cx = ((l.x + l.width / 2 - caja.x) / caja.width) * 100;
    const cy = ((l.y + l.height / 2 - caja.y) / caja.height) * 100;
    console.log(
      `[${info.project.name}] ${f.nombre} espalda ${await logo.getAttribute("data-clave")} ` +
        `«${await logo.getAttribute("data-posicion")}»: ${cx.toFixed(1)} % / ${cy.toFixed(1)} %`,
    );
    expect(Math.abs(cx - 50)).toBeLessThan(3);
    expect(cy).toBeGreaterThan(8);
    expect(cy).toBeLessThan(75);
    if (CAPTURAS)
      await page.screenshot({
        path: `${CAPTURAS}/v43-${f.nombre}-espalda-${info.project.name}.png`,
      });
  });
}
