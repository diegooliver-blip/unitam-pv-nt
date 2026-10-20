import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { alCarrito, clienteNuevo, cruzarElMarcado, marcarDesdeElCarrito } from "./entrar";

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
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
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
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  await subir(page, "#c0392b", "logo-1.png");
  const bloque = page.getByTestId("otro-logotipo");
  /* El logo 2 nace sin posición (Diego, 2026-10-19); va al pecho derecho en 4.2. */
  await bloque.getByTestId("agregar-otro-logotipo").click();
  await subir(page, "#1f4fbf", "logo-2.png");
  await expect(bloque.getByTestId("cuenta-de-logotipos")).toHaveText("2 de 3 logotipos");
  await alDondeVa(page);

  const logos = page.getByTestId("logotipo-para-asignar");
  const pechoIzq = page.getByTestId("parte-Pecho-izquierdo");
  const pechoDer = page.getByTestId("parte-Pecho-derecho");
  const espalda = page.getByTestId("parte-Espalda");
  const dialogo = page.getByTestId("confirmar-perder-logotipo");
  /* Desde el 2026-10-19 el logotipo se queda tomado tras ponerlo: para tocar una
   * parte «sin logotipo tocado» primero se suelta (tocándolo otra vez). */
  /* Tomar sin soltar: tocar el logotipo ya tomado lo suelta (2026-10-19). */
  const tomar = async (i: number) => {
    const l = logos.nth(i);
    if ((await l.getAttribute("data-seleccionado")) !== "si") await l.click();
    await expect(l).toHaveAttribute("data-seleccionado", "si");
  };
  const soltar = async () => {
    const tomado = page.locator('[data-testid="logotipo-para-asignar"][data-seleccionado="si"]');
    if ((await tomado.count()) > 0) await tomado.first().click();
    await expect(tomado).toHaveCount(0);
  };
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(1)).toHaveAttribute("data-sin-posicion", "si");
  await tomar(1);
  await pechoDer.click();
  await expect(pechoDer).toHaveAttribute("data-puesta", "si");

  /* Logo 1 (sin posición) tocado + parte encendida del logo 2: no se pisa. */
  await tomar(0);
  await pechoDer.click();
  await expect(logos).toHaveCount(2);
  await expect(pechoDer).toHaveAttribute("data-puesta", "si");

  /* Logo 2 tocado + la parte del cajón del logo 1: el 1 sigue esperando. */
  await tomar(1);
  await pechoIzq.click();
  await expect(logos).toHaveCount(2);
  await expect(pechoIzq).toHaveAttribute("data-puesta", "si");

  /* Volver a tocar la parte (ya sin logotipo tocado): el logo 2 sigue en el
   * pecho derecho, así que se apaga sin preguntar y no se pierde nada. */
  await soltar();
  await pechoIzq.click();
  await expect(dialogo).toHaveCount(0);
  await expect(logos).toHaveCount(2);

  /* Logo 1 → espalda; logo 2 tocado → espalda (ya encendida): asignar, no apagar. */
  await tomar(0);
  await espalda.click();
  await expect(espalda).toHaveAttribute("data-puesta", "si");
  await tomar(1);
  await espalda.click();
  await expect(espalda).toHaveAttribute("data-puesta", "si");
  await expect(logos).toHaveCount(2);

  /* Apagar la ÚNICA parte del logo 2: pregunta, «Cancelar» con el foco. */
  await soltar();
  await pechoDer.click();
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText("Se va a perder el logotipo que subiste");
  await expect(page.getByTestId("no-perder-logotipo")).toBeFocused();
  await page.getByTestId("no-perder-logotipo").click();
  await expect(dialogo).toHaveCount(0);
  await expect(pechoDer).toHaveAttribute("data-puesta", "si");
  await expect(logos).toHaveCount(2);

  /* «Sí, quitar» sí lo quita, y «Deshacer» lo devuelve. */
  await pechoDer.click();
  await page.getByTestId("si-perder-logotipo").click();
  await expect(logos).toHaveCount(1);
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(logos).toHaveCount(2);
});
