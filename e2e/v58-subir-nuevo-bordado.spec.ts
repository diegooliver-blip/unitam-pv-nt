import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
  elegirAlSoltar,
} from "./entrar";

/* v58 · «SUBIR NUEVO BORDADO» DESDE EL ESTUDIO (Diego, 2026-10-21).
 *
 * «En el ESTUDIO DE BORDADO, dame la opción de SUBIR NUEVO BORDADO, para
 * agregar (subir) desde ahí mismo un nuevo logotipo y poderlo poner en la
 * prenda para verlo.» Con un logotipo ya puesto, el botón abre el 4.1 en la
 * ventana de «Reemplazar archivo»; al terminar, el nuevo se SUMA (no reemplaza),
 * queda tomado sin posición y se ve en la prenda en cuanto se asigna. Cerrar la
 * ventana sin subir nada no deja rastro ni quita el logotipo que ya estaba. */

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
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

async function terminarElLogo(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  /* v46 · una tarjeta por logotipo: [Usar] lleva directo al estudio. */
  const seguir = botonUsarLogotipo(page).or(page.getByTestId("tarjeta-usar"));
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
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
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado");
}

const enLaPrenda = (page: Page, posicion: string) =>
  page.locator(
    `[data-testid="bordado-en-la-prenda"][data-posicion="${posicion}"], [data-testid="posicion-enfocada-en-la-prenda"][data-posicion="${posicion}"]`,
  );

test("subir nuevo bordado desde el estudio: se suma, se asigna y se ve", async ({ page }) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);

  await subir(page, "#c0392b", "logo-1.png");
  await terminarElLogo(page);

  const logos = page.getByTestId("logotipo-para-asignar");
  const pechoIzq = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
  const pechoDer = page.locator('[data-punto-parte="Pecho derecho"]').first();
  await expect(logos).toHaveCount(1);
  if ((await logos.first().getAttribute("data-seleccionado")) !== "si") await logos.first().click();
  await pechoIzq.click();
  /* Tocar el punto pregunta la posición exacta (2026-12-04): la más usada. */
  await elegirAlSoltar(page, null);
  await expect(pechoIzq).toHaveAttribute("data-puesta", /.+/);
  await expect(enLaPrenda(page, "Pecho izquierdo")).toHaveCount(1);

  /* Cerrar la ventana sin subir nada: no se pierde ni se agrega nada. */
  const boton = page.getByTestId("subir-nuevo-bordado");
  await expect(boton).toBeVisible();
  await boton.click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await page.getByTestId("ventana-reemplazar-archivo").getByRole("button").click();
  await expect(page.getByTestId("ventana-reemplazar-archivo")).toHaveCount(0);
  await expect(logos).toHaveCount(1);
  await expect(pechoIzq).toHaveAttribute("data-puesta", /.+/);

  /* Ahora sí: subir el segundo desde la ventana. */
  await boton.click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await subir(page, "#1f4fbf", "logo-2.png");
  await terminarElLogo(page);
  await expect(page.getByTestId("ventana-reemplazar-archivo")).toHaveCount(0);

  /* Quedan 2: el primero sigue en su posición; el nuevo, tomado y sin posición. */
  await expect(logos).toHaveCount(2);
  await expect(pechoIzq).toHaveAttribute("data-puesta", /.+/);
  await expect(enLaPrenda(page, "Pecho izquierdo")).toHaveCount(1);
  const nuevo = logos.nth(1);
  await expect(nuevo).toHaveAttribute("data-sin-posicion", "si");
  await expect(nuevo).toHaveAttribute("data-seleccionado", "si");

  /* Se asigna a otra posición y se ve en la prenda; el primero no se mueve. */
  await pechoDer.click();
  await elegirAlSoltar(page, null);
  await expect(pechoDer).toHaveAttribute("data-puesta", /.+/);
  await expect(enLaPrenda(page, "Pecho derecho")).toHaveCount(1);
  await expect(enLaPrenda(page, "Pecho izquierdo")).toHaveCount(1);
  await expect(pechoIzq).toHaveAttribute("data-puesta", /.+/);
  await expect(logos).toHaveCount(2);
  await expect(nuevo).not.toHaveAttribute("data-sin-posicion", "si");
});
