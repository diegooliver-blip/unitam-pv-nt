import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  confirmarPosicionPocoUsada,
  elegirAlSoltar,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
  logotipoListo,
  cruzarLosHilos,
} from "./entrar";

/* v69 · EL SEGUNDO LOGOTIPO SE ARRASTRA A PECHO IZQUIERDO SIN BORRAR EL PRIMERO
 * (Diego, 2026-10-26: «no me deja arrastrar el segundo logo», «no me deja
 * arrastrar hacia pecho izquierdo»).
 *
 * El primer logotipo «sin posición» espera en un cajón que es justo la clave de
 * Pecho izquierdo. Soltar ahí el segundo lo REEMPLAZABA (el punto contaba como
 * ocupado) y el primero desaparecía de la tira. Ahora el que espera se
 * estaciona en otra clave y siguen los dos. Elegir una posición desde el menú
 * lleva la prenda a esa vista (`pulsoDeLente`). */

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

test("arrastrar el 2.º logotipo a pecho izquierdo deja los dos; el menú lleva a la vista", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "polo", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await subir(page, "#c0392b", "logo-1.png");
  await page.getByTestId("otro-logotipo").getByTestId("agregar-otro-logotipo").click();
  await subir(page, "#1f4fbf", "logo-2.png");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio. */
  if (await seguir.isVisible()) {
    await seguir.click();
    /* 2026-12-14: [Usar] encadena los hilos; «Elegir después» los cruza. */
    await cruzarLosHilos(page);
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

  const logos = page.getByTestId("logotipo-para-asignar");
  await expect(logos).toHaveCount(2);
  const punto = page.locator('[data-punto-parte="Pecho izquierdo"]');
  await expect(punto).toBeVisible();

  /* Arrastre con el ratón, como lo hace Diego. */
  const de = (await logos.nth(1).boundingBox())!;
  const a = (await punto.boundingBox())!;
  const [x0, y0] = [de.x + de.width / 2, de.y + de.height / 2];
  const [x1, y1] = [a.x + a.width / 2, a.y + a.height / 2];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let k = 1; k <= 15; k++)
    await page.mouse.move(x0 + ((x1 - x0) * k) / 15, y0 + ((y1 - y0) * k) / 15);
  await page.mouse.up();
  /* Soltar pregunta la posición exacta del pecho (Diego, 30-nov): la primera. */
  await elegirAlSoltar(page, "Pecho izquierdo");

  await expect(page.locator('[data-punto-parte="Pecho izquierdo"]').first()).toHaveAttribute(
    "data-puesta",
    /.+/,
  );
  /* Los dos siguen: el 1 sin posición, el 2 en pecho izquierdo. */
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(0)).toHaveAttribute("data-sin-posicion", "si");
  await expect(logos.nth(1)).toContainText(/Pecho izquierdo/);

  /* El 1, desde el menú, a Espalda: la prenda gira a la espalda. */
  await logos.nth(0).click();
  await expect(logos.nth(0)).toHaveAttribute("data-seleccionado", "si");
  /* Ola 24-nov: los puntos son por vista; los de atrás («Espalda#<clave>»)
   * viven en la vista «Espalda». Se gira y se toca su punto. */
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  /* En esta foto dos puntos de la espalda se enciman («Espalda baja» tapa a
   * «Espalda alta») y el tapado nunca recibe el toque: se toca el primero que
   * de verdad lo recibe, como lo haría quien atiende. */
  const deEspalda = page.locator('button[data-punto-parte^="Espalda"]');
  await expect(deEspalda.first()).toBeVisible();
  let tocado = false;
  for (const p of await deEspalda.all()) {
    if (
      await p
        .click({ trial: true, timeout: 1500 })
        .then(() => true)
        .catch(() => false)
    ) {
      await p.click();
      tocado = true;
      break;
    }
  }
  expect(tocado, "ningún punto de la espalda recibe el toque").toBe(true);
  /* Tocar el punto pregunta la posición exacta (2026-12-04): la más usada. */
  await elegirAlSoltar(page, null);
  /* El punto que recibe el toque es «Espalda baja» (0801HZ), poco usada: la
   * alarma del 9-dic pide confirmarla y a veces llega después del menú. */
  await confirmarPosicionPocoUsada(page);
  await expect(page.locator('[data-punto-parte^="Espalda"][data-puesta]').first()).toHaveAttribute(
    "data-puesta",
    /.+/,
  );
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(0)).not.toHaveAttribute("data-sin-posicion", "si");
  await expect(
    page.getByTestId("vistas-de-la-prenda").locator('button[aria-pressed="true"]'),
  ).toHaveAttribute("title", /espalda/i);
});
