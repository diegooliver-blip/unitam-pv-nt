import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  marcarDesdeElCarrito,
  selectorDelPunto,
  tocarPunto,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

/* v51 · CON DOS LOGOTIPOS SUBIDOS, 4.2 NO PIERDE NINGUNO (Diego, 2026-10-16).
 *
 * «Subí 2 logotipos; en DÓNDE VA EL BORDADO me eliminó OTRA VEZ un logotipo
 * que ya había subido». Con el logo 1 «sin posición» (cajón del 4.1) y el logo
 * 2 colocado desde «Agregar otro logotipo», se prueban los toques de 4.2: tocar
 * un logotipo y una parte encendida, tocar el otro y la parte del cajón, apagar
 * una parte. Los dos logotipos siguen ahí después de cada toque; apagar la
 * ÚNICA parte que lleva un logotipo subido pregunta antes, con «Cancelar». */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, color: string, nombre: string) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
}

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
  if (await seguir.isVisible()) {
    await seguir.click();
    const hayHilos = await hilos
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hayHilos) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    }
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado");
}

test("dos logotipos subidos: ningún toque de 4.2 borra uno sin preguntar", async ({ page }) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);

  await subir(page, "#c0392b", "logo-1.png");
  const bloque = page.getByTestId("otro-logotipo");
  /* El logo 2 nace sin posición (Diego, 2026-10-19); va al pecho derecho en 4.2. */
  await bloque.getByTestId("agregar-otro-logotipo").click();
  await subir(page, "#1f4fbf", "logo-2.png");
  await alDondeVa(page);

  const logos = page.getByTestId("logotipo-para-asignar");
  /* SIN BOTONERA (orden 9 del 24-nov): la posición se asigna tocando el punto
   * verde LIBRE; el ocupado queda como marca (`posicion-ocupada-en-la-prenda`)
   * y ya no se apaga tocándolo, así que el viejo «tocar la parte encendida
   * apaga» no existe. Lo que sigue valiendo: ningún toque de 4.2 pierde uno
   * de los dos logotipos subidos. */
  const ocupado = (parte: string) =>
    page.locator(selectorDelPunto('[data-testid="posicion-ocupada-en-la-prenda"]', parte));
  /* Tomar sin soltar: tocar el logotipo ya tomado lo suelta (2026-10-19). */
  const tomar = async (i: number) => {
    const l = logos.nth(i);
    if ((await l.getAttribute("data-seleccionado")) !== "si") await l.click();
    await expect(l).toHaveAttribute("data-seleccionado", "si");
  };
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(1)).toHaveAttribute("data-sin-posicion", "si");

  /* Logo 2 → pecho derecho. */
  await tomar(1);
  await tocarPunto(page, "Pecho derecho");
  await expect(ocupado("Pecho derecho").first()).toHaveAttribute("data-puesta", /.+/);
  await expect(logos).toHaveCount(2);

  /* Logo 1 → pecho izquierdo: el 2 sigue en el derecho. */
  await tomar(0);
  await tocarPunto(page, "Pecho izquierdo");
  await expect(ocupado("Pecho izquierdo").first()).toHaveAttribute("data-puesta", /.+/);
  await expect(ocupado("Pecho derecho").first()).toHaveAttribute("data-puesta", /.+/);
  await expect(logos).toHaveCount(2);

  /* Logo 2 tocado → espalda (gira a su vista): se agrega, no se pierde nada. */
  await tomar(1);
  await tocarPunto(page, "Espalda");
  await expect(ocupado("Espalda").first()).toHaveAttribute("data-puesta", /.+/);
  await expect(logos).toHaveCount(2);
  for (const l of [0, 1]) await expect(logos.nth(l)).not.toHaveAttribute("data-sin-posicion", "si");
});
