import { expect, test, type Page } from "@playwright/test";
import {
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  alTamanoEnLaPrenda,
  personalizarDelCarrito,
} from "./entrar";

/* APLICAR A TODAS, FAMILIA POR FAMILIA · overol, chamarra, chaleco y filipina
 * (Diego, 2026-10-15 noche: «cada posición calibrada para cada familia, 100 %
 * por la imagen»).
 *
 * Por el camino de Diego: polo con bordado en el pecho izq. → cierre →
 * «Aplicar logotipo a todas las familias» → la otra prenda recibe la posición
 * de SU catálogo del ERP y se DIBUJA en su foto dentro del área calibrada
 * (`src/lib/calibracion-de-dibujo.ts`), o, si su familia no tiene equivalente,
 * la carga dice «elige posición» y no se pinta nada. Pantalón y mandil no
 * tienen foto propia: no hay caso aquí (declarado en procedencia.ts). */

const POLO = "PLCSTPCJ6341C";
const CAPTURAS = process.env.CAPTURAS;

/* Familia → modelo con foto, nombre en la carga y punto calibrado esperado.
 * Overol, chaleco y filipina, AL DÍA con la calibración por modelo del 18-nov
 * (4e1a30e1): producción (entrega/previa-23nov) dibuja en 61.5/18.0, 69.7/17.0
 * y 73.9/30.6, igual que esta ola; los 66/27, 70/32 y 66/30 eran de la
 * calibración por familia del 15-oct (cierre de pruebas, 24-nov). */
const CASOS = [
  { sku: "OVISMLCA6810C", familia: /Overol/i, zona: "Pecho izquierdo", x: 62, y: 18 },
  { sku: "CHISCAZI6510U", familia: /Chamarra/i, zona: "Pecho izquierdo", x: 65, y: 28 },
  {
    sku: "CLISRG0J6411U",
    familia: /Accesor|Chaleco/i,
    zona: "Pecho izq. al ras de la cinta",
    x: 70,
    y: 17,
  },
  { sku: "FICB000L2802U", familia: /Restaur|Filipina/i, zona: "Pecho izquierdo", x: 74, y: 31 },
  /* La bata JQHSCBAB5510C y todas sus hermanas CBAB quedaron descontinuadas en
   * el ERP (2-dic); el juego quirúrgico JQCSDCPB5510D (mismo modelo que
   * JQCSDCPB5546D, con el que se midió la familia Hospital) tiene 8 tallas vivas. */
  { sku: "JQCSDCPB5510D", familia: /Hospital/i, zona: "Pecho izquierdo", x: 66, y: 30 },
] as const;

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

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

for (const caso of CASOS) {
  test(`polo + ${caso.sku}: se dibuja en el área calibrada de su foto`, async ({ page }, info) => {
    await clienteNuevo(page, `CLIENTE ${caso.sku}`);
    for (const sku of [POLO, caso.sku]) await alCarrito(page, sku);

    await page.getByTestId("ver-pedido-y-continuar").click();
    await personalizarDelCarrito(carrito(page)).click();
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
    /* Sin confirmación: un toque aplica y las líneas por familia salen como
     * resultado (orden de Diego, 2026-10-20, «quita la doble verificación»). */
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "true");
    /* 2026-10-23: lo que no se aplicó lo dice la ficha de la prenda. */
    const eligePosicion =
      (await page
        .getByTestId("no-se-aplico")
        .filter({ hasText: /no se aplicó la personalización/ })
        .count()) > 0;

    await page.getByTestId("abrir-cuatro-vistas").nth(1).click();
    const dialogo = page.getByTestId("cuatro-vistas");
    await expect(dialogo).toBeVisible();
    const frente = dialogo.locator('[data-testid="cuatro-vistas-vista"][data-vista="Frente"]');

    if (eligePosicion) {
      /* Sin equivalente: no se pinta a ciegas. */
      await expect(frente.locator("[data-clave]")).toHaveCount(0);
      return;
    }
    const logo = frente.locator("[data-clave]");
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveAttribute("data-posicion", caso.zona);
    const caja = (await frente.locator("[data-bordados]").boundingBox())!;
    const l = (await logo.boundingBox())!;
    const cx = ((l.x + l.width / 2 - caja.x) / caja.width) * 100;
    const cy = ((l.y + l.height / 2 - caja.y) / caja.height) * 100;
    console.log(
      `[${info.project.name}] ${caso.sku} ${await logo.getAttribute("data-clave")}: ` +
        `centro ${cx.toFixed(1)} % / ${cy.toFixed(1)} % (calibrado ${caso.x}/${caso.y})`,
    );
    expect(Math.abs(cx - caso.x)).toBeLessThan(6);
    expect(Math.abs(cy - caso.y)).toBeLessThan(6);
    if (CAPTURAS)
      await page.screenshot({ path: `${CAPTURAS}/v43-${caso.sku}-${info.project.name}.png` });
  });
}
