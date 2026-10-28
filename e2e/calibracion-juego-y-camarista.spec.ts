import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  elegirTexto,
} from "./entrar";

/* HOSPITAL Y FILIPINA EN SU LUGAR (Diego, 2026-10-28: «para las prendas de
 * overoles y de hoteles y de hospitales, no estás calibrando correctamente los
 * logotipos en donde deben de ir»).
 *
 * Por el camino de Diego: polo con texto → cierre → «Aplicar logotipo a todas
 * las familias» → la otra prenda lo dibuja en SU foto:
 *  - JQHSCBAB5510C (cuello V con bolsa en el pecho izquierdo): el pecho
 *    izquierdo va ARRIBA de la bolsa (y ≈ 26), ya no sobre su orilla (33.4),
 *    centrado sobre la bolsa medida en la foto (x 60–75.5 → x ≈ 68).
 *  - FICSCC0L2808U (filipina de espalda lisa): la espalda se dibuja; antes
 *    heredaba la abertura de otra filipina y no se pintaba.
 * Reglas: evals/datos/reglas-calibracion-juego-y-camarista.ts. */

const POLO = "PLCSTPCJ6316C";
const CAPTURAS = process.env.CAPTURAS;

const CASOS = [
  { sku: "JQHSCBAB5510C", parte: "Pecho izquierdo", vista: "Frente", x: 68, y: 26 },
  { sku: "FICSCC0L2808U", parte: "Espalda", vista: "Espalda", x: 50, y: 35 },
] as const;

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

for (const caso of CASOS) {
  test(`polo ${caso.parte} → ${caso.sku}: cae en el lugar medido de su foto`, async ({
    page,
  }, info) => {
    await clienteNuevo(page, `CLIENTE ${caso.sku}`);
    for (const sku of [POLO, caso.sku]) await alCarrito(page, sku);

    await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
    await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
    await pasarPrendas(page);
    await elegirTexto(page);
    await page.getByLabel("Texto que va bordado").fill("UNITAM");
    await letraYColorDelTexto(page);
    await alTamanoEnLaPrenda(page, caso.parte);
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

    const interruptor = page.getByRole("switch", {
      name: /Aplicar logotipo a todas las familias/,
    });
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByTestId("no-se-aplico").filter({ hasText: /no se aplicó la personalización/ }),
    ).toHaveCount(0);

    await page.getByTestId("abrir-cuatro-vistas").nth(1).click();
    const dialogo = page.getByTestId("cuatro-vistas");
    await expect(dialogo).toBeVisible();
    const vista = dialogo.locator(
      `[data-testid="cuatro-vistas-vista"][data-vista="${caso.vista}"]`,
    );
    const logo = vista.locator("[data-clave]");
    await expect(logo).toHaveCount(1);
    const caja = (await vista.locator("[data-bordados]").boundingBox())!;
    const l = (await logo.boundingBox())!;
    const cx = ((l.x + l.width / 2 - caja.x) / caja.width) * 100;
    const cy = ((l.y + l.height / 2 - caja.y) / caja.height) * 100;
    console.log(
      `[${info.project.name}] ${caso.sku} ${await logo.getAttribute("data-clave")}: ` +
        `centro ${cx.toFixed(1)} % / ${cy.toFixed(1)} % (medido ${caso.x}/${caso.y})`,
    );
    expect(Math.abs(cx - caso.x)).toBeLessThan(4);
    expect(Math.abs(cy - caso.y)).toBeLessThan(4);
    await page.screenshot({
      path: CAPTURAS
        ? `${CAPTURAS}/calibracion-${caso.sku}-${info.project.name}.png`
        : `scripts/tmp-calib/e2e-${caso.sku}-${info.project.name}.png`,
    });
  });
}
