import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  personalizarDelCarrito,
} from "./entrar";

/* APLICAR A TODAS, FAMILIA POR FAMILIA · la gorra.
 *
 * Regla vigente (Diego, 2026-10-23): «aplicar a todas las prendas» NO le pone
 * bordados a una gorra. Su ficha lo dice en rojo («En esta prenda no se aplicó
 * la personalización: es gorra») y el aviso va a la campana
 * (`restriccionesPorPrenda`). Antes (2026-10-15) la gorra recibía su frente
 * izquierdo por equivalencia; eso ya no aplica. */

const POLO = "PLCSTPCJ6301C";
const GORRA = "GOCSTP0A2801U";
const CAPTURAS = process.env.CAPTURAS;

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test.beforeEach(() => {
  test.slow();
});

test("polo + gorra: «aplicar a todas» no le pone bordado a la gorra y lo dice en su ficha", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE GORRA");
  for (const sku of [POLO, GORRA]) await alCarrito(page, sku);

  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await pasarPrendas(page);
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  await interruptor.click();
  /* La gorra no cuenta para decir si está encendido: nunca recibe. */
  await expect(interruptor).toHaveAttribute("aria-checked", "true");

  const leyenda = page
    .getByTestId("no-se-aplico")
    .filter({ hasText: "En esta prenda no se aplicó la personalización: es gorra" });
  await expect(leyenda).toHaveCount(1);
  /* La gorra queda sin bordado: «Bordado: 1 de 2» (forma corta, 2026-11-14). */
  await expect(page.getByRole("button", { name: /Logotipo: 1 de 2(\.|$)/i })).toBeVisible();
  if (CAPTURAS) {
    await leyenda.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/v43-gorra-fuera-${info.project.name}.png` });
  }
});
