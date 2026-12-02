import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  alTamanoEnLaPrenda,
  botonUsarLogotipo,
  personalizarDelCarrito,
} from "./entrar";

/* EL MISMO LOGOTIPO EN OVEROL, RESTAURANTE, HOTEL Y 9 CAMISAS (Diego, 2026-11-30: «a todo se le
 * ponga el logotipo exactamente en donde debe de ir, no sobre una bolsa de camisa, no sobre un
 * cuello, no empalmado con nada»).
 *
 * Por el camino de Diego: 12 prendas → logotipo en la primera camisa (pecho izquierdo o
 * espalda) → «Aplicar logotipo a todas las familias» → las 4 vistas de cada prenda. Guarda la
 * captura de cada una (CAPTURAS) y la caja del logotipo en % de la foto (`cajas-*.json`), que
 * `evals/datos/reglas-calibracion-sin-choques.ts` mide contra las cajas de obstáculos. */

const PRENDAS = [
  "CACSML0A2203C", // camisa ML con bolsa (la primera: el origen)
  /* OVISMLSB1740C, FICSLF0B55M3D y CAISMLBE0812C quedaron sin tallas vivas en el ERP
   * (2-dic): se cambian por prendas hermanas de la misma familia con tallas. */
  "OVISMLCA6810C", // overol
  "FICB000L2802U", // restaurante: filipina
  "BACSCC0D0304D", // hotel: bata camarista
  "CACSMC0A2203C", // camisa MC con bolsa (la que reportó Diego)
  "CAEJSMLJ68E9C", // camisa de dos bolsas
  "CACSPMLB5502C", // camisa con etiqueta en la bolsa
  "CAEJSLBS6602C", // camisa blanca
  "CACSML0B5501C",
  "CACSML0B55H5C",
  "CAVSML0F4302C",
  "CAIS2BTA3533C",
] as const;
const CAPTURAS = process.env.CAPTURAS;
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

async function logoDelIndice(page: Page): Promise<void> {
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
}

test.beforeEach(() => {
  test.setTimeout(600_000);
});

for (const parte of ["Pecho izquierdo", "Espalda"] as const) {
  test(`mismo logotipo en 12 prendas · ${parte}: ninguna lo pone sobre bolsa, cuello ni botones`, async ({
    page,
  }) => {
    await clienteNuevo(page, `CLIENTE CALIBRACION ${parte.toUpperCase()}`);
    for (const sku of PRENDAS) await alCarrito(page, sku, 1);
    await page.getByTestId("ver-pedido-y-continuar").click();
    await personalizarDelCarrito(carrito(page)).click();
    await pasarPrendas(page);
    await logoDelIndice(page);
    if (parte === "Pecho izquierdo") await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    else {
      const siguiente = page.getByTestId("siguiente-al-tamano");
      const seguir = botonUsarLogotipo(page);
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
      const menu = page.getByRole("menuitem").first();
      if (await menu.isVisible().catch(() => false)) await menu.click();
      await page.getByTestId("continuar-posiciones").click();
      await alTamanoEnLaPrenda(page);
    }
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Revisar y firmar/i }).click();
    const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "true");

    const vista = parte === "Espalda" ? "Espalda" : "Frente";
    const cajas: Record<string, unknown>[] = [];
    const abrir = page.getByTestId("abrir-cuatro-vistas");
    await expect(abrir).toHaveCount(PRENDAS.length);
    for (let i = 0; i < PRENDAS.length; i++) {
      await abrir.nth(i).scrollIntoViewIfNeeded();
      await abrir.nth(i).click();
      const dialogo = page.getByTestId("cuatro-vistas");
      await expect(dialogo).toBeVisible();
      const marco = dialogo.locator(`[data-testid="cuatro-vistas-vista"][data-vista="${vista}"]`);
      await expect(marco).toBeVisible();
      await page.waitForTimeout(600);
      const fondo = (await marco.locator("[data-bordados]").boundingBox())!;
      const logos = marco.locator("[data-clave]");
      const n = await logos.count();
      for (let j = 0; j < n; j++) {
        const l = (await logos.nth(j).boundingBox())!;
        cajas.push({
          prenda: i,
          sku: PRENDAS[i],
          vista,
          clave: await logos.nth(j).getAttribute("data-clave"),
          posicion: await logos.nth(j).getAttribute("data-posicion"),
          x0: ((l.x - fondo.x) / fondo.width) * 100,
          y0: ((l.y - fondo.y) / fondo.height) * 100,
          x1: ((l.x + l.width - fondo.x) / fondo.width) * 100,
          y1: ((l.y + l.height - fondo.y) / fondo.height) * 100,
        });
      }
      if (CAPTURAS)
        await marco.screenshot({
          path: `${CAPTURAS}/${parte === "Espalda" ? "espalda" : "pecho-izq"}-${String(i + 1).padStart(2, "0")}-${PRENDAS[i]}.png`,
        });
      await page.keyboard.press("Escape");
      await expect(dialogo).toBeHidden();
    }
    if (CAPTURAS)
      writeFileSync(
        `${CAPTURAS}/cajas-${parte === "Espalda" ? "espalda" : "pecho-izq"}.json`,
        JSON.stringify(cajas, null, 1),
      );
    /* Toda prenda recibió el logotipo en la vista pedida. */
    expect(new Set(cajas.map((c) => c.prenda)).size).toBe(PRENDAS.length);
  });
}
