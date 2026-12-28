import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  botonUsarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
  elegirAlSoltar,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v63 · PERSONALIZACIÓN 1 Y 2 EN LA HOJA (Diego, 2026-10-23). Prenda 1 con el
 * logo A, prenda 2 con el logo B: son la Personalización 1 y la 2. La prenda 3,
 * sin personalización propia, enseña «Aplicar personalización 1» y «… 2»,
 * excluyentes: prender la 2 le pone B, cambiar a la 1 le pone A, apagar la deja
 * sin bordado. Las prendas personalizadas a mano sólo dicen su número. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const CAPTURAS = process.env.CAPTURAS ?? "test-results";
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, color: string, nombre: string) {
  const arte = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) {
    await seguir.click();
    /* [Usar] lleva a los hilos (o, sin ellos, al estudio): se espera a que
     * salga uno de los dos antes de decidir (antes se preguntaba demasiado
     * pronto y se esperaba un «Siguiente» que en los hilos no existe). */
    await expect(hilos.or(siguiente).first()).toBeVisible({ timeout: 30_000 });
  }
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else if (await siguiente.isVisible()) await siguiente.click();
}

/* Los logotipos de la ficha (su tabla de personalización), como un juego. */
const logoDe = async (ficha: ReturnType<Page["locator"]>) =>
  (
    await ficha
      .locator(".hoja-tabla--personalizacion img")
      .evaluateAll((xs) => xs.map((x) => x.getAttribute("src") ?? ""))
  )
    .sort()
    .join("|");

test("la prenda 3 prende la Personalización 2, cambia a la 1 y la apaga", async ({ page }) => {
  test.setTimeout(480_000);
  await clienteNuevo(page, "CLIENTE DOS PERSONALIZACIONES");
  await alCarrito(page, "CACSML0A2203C");
  await alCarrito(page, "CACSMC0A2979C");
  await alCarrito(page, "CACSML0A2238C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await subir(page, "#c0392b", "logo-a.png");
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();

  const todas = page.locator(".hoja-variante");
  await expect(todas).toHaveCount(3);
  /* Por modelo, no por orden: la hoja agrupa por producto. */
  const ficha = (sku: string) =>
    todas.filter({
      has: page.locator(".hoja-variante__modelo").getByText(sku, { exact: true }),
    });
  const f1 = ficha("CACSML0A2203C");
  const f2 = ficha("CACSMC0A2979C");
  const f3 = ficha("CACSML0A2238C");
  const fichas = { nth: (i: number) => [f1, f2, f3][i]! };

  /* Prenda 2: en su ventana se sube el logo B y se pone en el pecho derecho (si la
   * bandeja compartida ya puso A, su juego es A+B: otro juego, otra
   * personalización). */
  await f2.getByTestId("hoja-personalizar-prenda").click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  const nuevo = ventana.getByTestId("subir-nuevo-bordado");
  if ((await nuevo.count()) > 0) {
    await nuevo.click();
    await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  }
  await subir(page, "#1f4fbf", "logo-b.png");
  /* La tarjeta «Así quedó» de B se acepta con [Usar]; B entra a la tira SIN
   * posición (A ya vive en el pecho izquierdo de esta prenda por la bandeja
   * compartida). Se elige por eso, no por orden: la tira no garantiza que el
   * recién llegado quede al final. */
  const nuevoB = ventana
    .locator('[data-testid="logotipo-para-asignar"][data-sin-posicion="si"]')
    .first();
  await expect(nuevoB).toBeVisible({ timeout: 30_000 });
  if ((await nuevoB.getAttribute("data-seleccionado")) !== "si") await nuevoB.click();
  const pecho = ventana.locator('[data-punto-parte="Pecho derecho"]').first();
  await pecho.click();
  /* Tocar el punto pregunta la posición exacta (2026-12-04): la más usada. */
  await elegirAlSoltar(page, null);
  await expect(pecho).toHaveAttribute("data-puesta", /.+/);
  await page.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);

  const logoA = await logoDe(fichas.nth(0));
  const logoB = await logoDe(fichas.nth(1));
  expect(logoA).toBeTruthy();
  expect(logoB).toBeTruthy();
  expect(logoB).not.toBe(logoA);

  /* Las personalizadas a mano dicen su número; la 3 ofrece las dos. */
  await expect(fichas.nth(0).getByTestId("personalizacion-propia")).toHaveText("Personalización 1");
  await expect(fichas.nth(1).getByTestId("personalizacion-propia")).toHaveText("Personalización 2");
  const p1 = fichas.nth(2).getByTestId("aplicar-personalizacion-1");
  const p2 = fichas.nth(2).getByTestId("aplicar-personalizacion-2");
  await expect(p1).toBeVisible();
  await expect(p2).toBeVisible();
  /* Si ya heredó la 1 (misma familia que la prenda 1), sale prendida la 1. */
  if ((await logoDe(fichas.nth(2))) === logoA)
    await expect(p1).toHaveAttribute("aria-checked", "true");

  await p2.click();
  await expect(p2).toHaveAttribute("aria-checked", "true");
  await expect(p1).toHaveAttribute("aria-checked", "false");
  await expect(fichas.nth(2).locator(".hoja-tabla--personalizacion")).toBeVisible();
  expect(await logoDe(fichas.nth(2))).toBe(logoB);
  await fichas.nth(2).screenshot({ path: `${CAPTURAS}/v63-personalizacion-2-prendida.png` });

  await p1.click();
  await expect(p1).toHaveAttribute("aria-checked", "true");
  await expect(p2).toHaveAttribute("aria-checked", "false");
  expect(await logoDe(fichas.nth(2))).toBe(logoA);
  /* Las prendas 1 y 2 no cambian. */
  expect(await logoDe(fichas.nth(0))).toBe(logoA);
  expect(await logoDe(fichas.nth(1))).toBe(logoB);
  await page
    .getByTestId("hoja-del-pedido")
    .screenshot({ path: `${CAPTURAS}/v63-fichas-personalizaciones.png` });

  await p1.click();
  await expect(p1).toHaveAttribute("aria-checked", "false");
  await expect(fichas.nth(2).locator(".hoja-tabla--personalizacion")).toHaveCount(0);
});
