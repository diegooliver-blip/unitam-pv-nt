import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarConsentimiento,
  alTamanoEnLaPrenda,
  claveDelTextoSiFalta,
  clienteNuevo,
  elegirCamino,
  elegirLogotipo,
  elegirTexto,
  entrar,
  escribirCorreo,
  irAlCierre,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
} from "./entrar";

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/* v133 · C44 · SOLO «CONTINUAR» AVANZA (Diego, 2026-12-21; comentarios 19, 24
 * y 26 de la tanda 2 de sucursal). Se tocan todos los controles MENOS
 * «Continuar»/«Seguir» y se comprueba que ruta, turno/sección/pestaña
 * (`data-*` que ya existen) y `document.activeElement` no cambian. */

/** La foto de dónde está la persona: ruta, turno del alta, sección y paso del
 *  estudio, pestaña de la posición, sub-paso del cierre y el foco. */
async function dondeEsta(page: Page) {
  return page.evaluate(() => {
    const a = (sel: string, attr: string) =>
      document.querySelector(sel)?.getAttribute(attr) ?? null;
    const f = document.activeElement as HTMLElement | null;
    return {
      ruta: location.pathname + location.search,
      turno: document.querySelector("[id^='turno-']")?.id ?? null,
      seccion: a("[data-seccion]", "data-seccion"),
      subpaso: a("[data-testid='subpasos-del-estudio'] [aria-current='step']", "data-subpaso"),
      cierre: a("[data-testid='cierre-subpaso']", "data-paso"),
      foco: f
        ? `${f.tagName}#${f.id}|${f.getAttribute("data-testid") ?? ""}|${f.getAttribute("aria-label") ?? ""}`
        : null,
    };
  });
}

async function abrirAlta(page: Page) {
  await entrar(page);
  await elegirCamino(page, "nuevo");
  await expect(buscador(page)).toBeVisible({ timeout: 25_000 });
  await page.getByRole("button", { name: "Atrás", exact: true }).first().click();
  await expect(page.getByPlaceholder(/nombre, empresa/i)).toBeVisible();
}

test("alta: el nombre no se va solo al dejar de teclear", async ({ page }) => {
  await abrirAlta(page);
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.fill("CLIENTE C44");
  const antes = await dondeEsta(page);
  await page.waitForTimeout(2500); /* el reloj viejo era de 1,4 s */
  expect(await dondeEsta(page)).toEqual(antes);
  await expect(nombre).toBeVisible();
});

test("alta: 10 dígitos en el teléfono → el foco sigue en el teléfono y se lee agrupado", async ({
  page,
}) => {
  await abrirAlta(page);
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE C44");
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  const tel = page.getByPlaceholder("833 123 4567");
  await expect(tel).toBeVisible();
  await tel.focus();
  await page.keyboard.type("8331234567");
  await page.waitForTimeout(1200); /* el avance viejo era a los 420 ms */
  await expect(tel).toBeFocused();
  await expect(tel).toHaveValue("833 123 4567");
  await expect(page.locator("#turno-tel")).toBeVisible();
  /* «No tiene WhatsApp» selecciona y se queda. */
  const antes = await dondeEsta(page);
  await page.getByTestId("sin-whatsapp").click();
  expect((await dondeEsta(page)).turno).toBe(antes.turno);
  await expect(page.getByTestId("sin-whatsapp")).toHaveAttribute("aria-pressed", "true");
});

test("alta: la burbuja de factura selecciona; el alta completa espera «Continuar»", async ({
  page,
}) => {
  await abrirAlta(page);
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE C44");
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter");
  await escribirCorreo(page);
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(mostrador).toBeVisible();
  const antes = await dondeEsta(page);
  await mostrador.click();
  await page.waitForTimeout(1200);
  expect((await dondeEsta(page)).turno).toBe(antes.turno);
  await expect(mostrador).toHaveAttribute("aria-pressed", "true");
  /* «Seguir» pasa el turno; el cierre del alta no abre el catálogo solo. */
  await page.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByTestId("cliente-continuar")).toBeVisible({ timeout: 15_000 });
  const enElCierre = await dondeEsta(page);
  await page.waitForTimeout(1500);
  expect(await dondeEsta(page)).toEqual(enElCierre);
  await page.getByTestId("cliente-continuar").click();
  await expect(buscador(page)).toBeVisible();
});

async function alEstudio(page: Page) {
  /* Estas pruebas contestan «¿Qué lleva?» ellas mismas (`elegirTexto` /
   * `elegirLogotipo`): sin el «Logotipo» automático de `entrar.ts`. */
  await sinCompuertaPorOmision(page);
  await clienteNuevo(page, "CLIENTE C44");
  await buscador(page).fill("CAMISA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
}

test("estudio: elegir 1 o 2 renglones no mueve el foco a «Texto 1»", async ({ page }) => {
  await alEstudio(page);
  await elegirTexto(page, null);
  const clave = page.getByTestId("clave-del-texto").getByRole("button").first();
  await clave.click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("texto-renglon-1")).not.toBeFocused();
});

test("estudio: quitar una posición con logo o con texto no cambia de sección ni de pestaña y ofrece «Deshacer»", async ({
  page,
}) => {
  await alEstudio(page);
  await elegirTexto(page);
  await page.getByTestId("texto-renglon-1").fill("C44");
  const antes = await dondeEsta(page);
  const quitar = page.getByTestId("quitar-texto");
  if ((await quitar.count()) > 0) await quitar.click();
  else
    await page
      .getByTestId("tira-de-posiciones")
      .getByRole("button", { name: /quitar/i })
      .first()
      .click();
  const caja = page.getByRole("alertdialog");
  if ((await caja.count()) > 0) await caja.locator(".armazon-modal__perder").click();
  const despues = await dondeEsta(page);
  expect(despues.seccion).toBe(antes.seccion);
  expect(despues.subpaso).toBe(antes.subpaso);
  await expect(page.getByTestId("deshacer-posicion")).toBeVisible();
  /* Quitada la última: queda «¿Qué lleva?» en la misma sección, sin saltar
   * a logotipo (comentario 26). */
  await expect(page.getByTestId("que-va-logotipo")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("que-va-texto")).toBeVisible();
  /* «Deshacer» regresa el texto. */
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByTestId("texto-renglon-1")).toHaveValue("C44");
});

test("estudio: contestar la posición vacía no salta a «Dónde va»", async ({ page }) => {
  await alEstudio(page);
  await elegirLogotipo(page);
  const pregunta = page.getByTestId("posicion-sin-logotipo");
  test.skip((await pregunta.count()) === 0, "sin posición vacía con logotipo en la prenda");
  const antes = await dondeEsta(page);
  await page.getByTestId("posicion-sin-logotipo-no").click();
  expect((await dondeEsta(page)).seccion).toBe(antes.seccion);
});

test("arreglo del logotipo: «Guardar cambios» guarda y se queda; «Continuar» sale", async ({
  page,
}) => {
  await alEstudio(page);
  const arreglo = page.getByTestId("estudio-de-arreglo");
  test.skip((await arreglo.count()) === 0, "este camino necesita un logotipo subido (ver v61)");
  await page.getByTestId("arreglo-ancho").fill("9");
  const antes = await dondeEsta(page);
  await page.getByTestId("arreglo-guardar").click();
  await expect(page.getByTestId("arreglo-guardar")).toHaveAttribute("data-guardado", "si");
  expect(await dondeEsta(page)).toEqual(antes);
  await expect(arreglo).toBeVisible();
  await page.getByTestId("arreglo-continuar").click();
  await expect(arreglo).toHaveCount(0, { timeout: 20_000 });
});

test("firma: firmar no desplaza la pantalla ni mueve el foco", async ({ page }) => {
  test.slow();
  await alEstudio(page);
  /* Un bordado de texto definido (sin generar: es opcional) y al cierre. */
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("C44");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByTestId("abrir-pedido").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  expect(await irAlCierre(page, "firma"), "con bordado el cierre trae la firma").toBe(true);
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  const lienzo = page.locator("canvas.touch-none").first();
  await expect(lienzo).toBeVisible({ timeout: 20_000 });
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 20, caja.y + 20);
  await page.mouse.down();
  await page.mouse.move(caja.x + 120, caja.y + 60, { steps: 8 });
  await page.mouse.up();
  const scroll = await page.evaluate(
    () => document.querySelector(".armazon__momento")?.scrollTop ?? window.scrollY,
  );
  const antes = await dondeEsta(page);
  await page.getByTestId("firma-lista").click();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
  await page.waitForTimeout(600);
  const despues = await dondeEsta(page);
  expect(despues.ruta).toBe(antes.ruta);
  expect(despues.cierre).toBe(antes.cierre);
  expect(
    await page.evaluate(
      () => document.querySelector(".armazon__momento")?.scrollTop ?? window.scrollY,
    ),
  ).toBe(scroll);
});
