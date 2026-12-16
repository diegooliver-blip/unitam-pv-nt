import { expect, test, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  alCarrito,
  elegirCamino,
  entrar,
  sinCompuertaPorOmision,
} from "./entrar";

/* ATRÁS EXACTO (orden de Diego, 2026-10-15, docs/FLUJO-2026-10-15.md).
 *
 * «Si le doy para atrás, me va a regresar exactamente a lo que acabo de hacer.»
 * Por el camino de Diego —cliente registrado → datos → catálogo → hoja de
 * prenda → carrito → «Personalizar el bordado» → cierre— se toca atrás en cada
 * pantalla con los TRES atrás (flecha del encabezado, «Atrás» de la pantalla,
 * atrás del navegador) y se comprueba que llega a la anterior exacta; después
 * se vuelve a avanzar. El paso vivo se lee de `data-paso-del-flujo` en <html>
 * (`useMarcarPaso`, src/components/flujo/navegacion.ts).
 *
 * El nombre del archivo es v36-integracion-* porque es el que el rol puede
 * escribir; la orden lo pedía como v42-atras-exacto. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string | RegExp) =>
  expect
    .poll(() => paso(page), { timeout: 15_000 })
    .toMatch(typeof p === "string" ? new RegExp(`^${p.replace(".", "\\.")}$`) : p);

const flecha = (page: Page) => page.getByTitle("Regresar un paso");
const botonAtras = (page: Page) => page.getByRole("button", { name: "Atrás", exact: true });
const navegador = async (page: Page) => {
  await page.evaluate(() => window.history.back());
};
/* Desde el 2026-11-06 la búsqueda y los datos del cliente son UNA pantalla:
 * el «2» es la tarjeta del cliente bajo la búsqueda. */
const datos = (page: Page) => page.getByTestId("tarjeta-del-cliente");

async function capturar(page: Page, nombre: string) {
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

test("los tres atrás regresan exactamente un nivel por el camino de Diego", async ({ page }) => {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await esperarPaso(page, "1");

  /* 1 → 2 · y atrás (flecha) regresa a 1, no a la bienvenida. */
  const campo = page.getByPlaceholder(/nombre, empresa/i);
  await campo.fill("cartagena");
  /* Dentro del formulario: el hilo del encabezado también dice su nombre. */
  const elegirlo = () =>
    page
      .locator("main form")
      .getByRole("button", { name: /DIEGO CARTAGENA/i })
      .first()
      .click();
  await elegirlo();
  await expect(datos(page)).toBeVisible();
  await esperarPaso(page, "2");
  await capturar(page, "01-datos");
  await flecha(page).click();
  await esperarPaso(page, "1");
  await expect(campo).toBeVisible();
  await expect(datos(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /ya es cliente/i })).toHaveCount(0);

  /* Avanza otra vez: 1 → 2 → 3. Y el navegador desde 2 regresa a 1. */
  await elegirlo();
  await esperarPaso(page, "2");
  await navegador(page);
  await esperarPaso(page, "1");
  await elegirlo();
  await esperarPaso(page, "2");
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await esperarPaso(page, "3");
  await capturar(page, "02-catalogo");

  /* 3 → atrás del navegador → 2 (datos, no la búsqueda ni la bienvenida). */
  await navegador(page);
  await esperarPaso(page, "2");
  await expect(datos(page)).toBeVisible();
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await esperarPaso(page, "3");

  /* «N de M · K prendas» es el paginador; el hilo del pedido tiene su propio
   * «1 de 4 pasos cerrados» (sr-only, aria-live) y no es el que se mira. */
  /* La página del catálogo es un nivel: página 2 → «Atrás» de la pantalla →
   * página 1, sin salir del catálogo. */
  const siguiente = page.getByRole("button", { name: "Página siguiente" });
  if (await siguiente.isEnabled()) {
    await siguiente.click();
    await expect(page.getByText(/^2 de \d+ ·/)).toBeVisible();
    await botonAtras(page).click();
    await expect(page.getByText(/^1 de \d+ ·/)).toBeVisible();
    await esperarPaso(page, "3");
  }

  /* La hoja de la prenda es un nivel: la flecha la cierra y deja el catálogo. */
  await page.locator("img[src*='/prendas/']").first().click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  await capturar(page, "03-hoja-de-prenda");
  await flecha(page).click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toHaveCount(0);
  await esperarPaso(page, "3");

  /* El carrito es un nivel: el navegador lo cierra y se queda en el catálogo. */
  await alCarrito(page, "CAVSML0F4301C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  await capturar(page, "04-carrito");
  await navegador(page);
  await expect(hoja).toHaveCount(0);
  await esperarPaso(page, "3");

  /* 3 → 4 (estudio). Atrás recorre los sub-pasos del estudio, uno por uno, y
   * el último regresa a 3; nunca a 2 ni a 1. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  /* UN solo botón (Diego, 2026-10-15): sin prendas marcadas no hay
   * «Personalizar el bordado»; marcar «Lleva bordado» abre el estudio. */
  /* La compuerta «Logotipo · Texto» se deja SIN contestar: contestada, se
   * pliega y «Atrás» la vuelve a abrir (v48, 2026-12-02), y el ayudante que la
   * contesta por omisión la cerraba otra vez, sin fin. */
  await sinCompuertaPorOmision(page);
  await personalizarDelCarrito(hoja).click();
  await esperarPaso(page, /^4/);
  await capturar(page, "05-estudio");
  for (let i = 0; i < 6 && (await paso(page)) !== "3"; i++) {
    const antes = await paso(page);
    await flecha(page).click();
    /* Salir del estudio pregunta (Diego, 2026-10-23); aquí se confirma. */
    const salir = page.getByTestId("alarma-salir-confirmar");
    await salir.waitFor({ timeout: 1500 }).then(
      () => salir.click(),
      () => {},
    );
    await expect.poll(() => paso(page)).not.toBe(antes);
    expect(await paso(page)).toMatch(/^(4(\.\d)?|3)$/);
  }
  await esperarPaso(page, "3");

  /* Otra vez al estudio; sin bordado, «Revisar y cerrar» → 5. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  /* Salir del estudio sin definir nada deja la prenda lisa (sin «Lleva / Sin
   * bordado» desde el 2026-11-23): no queda «Falta definir», «Pagar ahora»
   * sigue a mano y el botón grande del carrito vuelve al estudio. */
  await expect(
    hoja.locator(
      '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
    ),
  ).toHaveCount(0);
  await expect(hoja.getByRole("button", { name: "Pagar ahora" })).toBeVisible();
  /* «Este pedido lleva bordado» salió del estudio (Diego, 2026-12-02): sin
   * bordado, al cierre se va desde el carrito con «Pagar ahora». */
  await hoja.getByTestId("pagar-ahora").click();
  await esperarPaso(page, "5.1");
  await capturar(page, "06-cierre");

  /* Resumen y levantar en UNA pantalla (2026-11-24): sin «Sí, así va»,
   * «Levantar» ya está bajo la hoja; no hay sub-paso al que regresar. */
  await expect(page.getByTestId("cierre-continuar")).toHaveCount(0);
  await expect(page.locator('[data-testid="cierre-firmar"] [data-levantar]')).toBeAttached();

  /* 5 sin bordado → atrás → 3 (catálogo), no al estudio ni al cliente. */
  await flecha(page).click();
  await esperarPaso(page, "3");
  await capturar(page, "07-de-vuelta-al-catalogo");
});
