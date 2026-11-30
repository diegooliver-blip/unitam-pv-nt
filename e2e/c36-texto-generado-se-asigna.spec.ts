import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, letraYColorDelTexto, sinCompuertaPorOmision } from "./entrar";

/* C36 · EL TEXTO RECIÉN ESCRITO SE VE Y SE ASIGNA (Diego, 2026-11-16: «no me
 * deja asignar el texto que acabo de generar, no puedo arrastrarlo ni verlo»).
 * Hoja del pedido → «Personalizar esta prenda» → Texto → «Siguiente: dónde
 * va». El texto nace en el cajón «sin posición» (como un logotipo nuevo), y el
 * estudio no lo pintaba en la prenda ni lo ponía en la tira: no había nada que
 * tocar ni arrastrar, y «Generar el bordado» quedaba apagado sin salida. */

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test("texto desde «Personalizar esta prenda»: sale en la tira y se arrastra a un punto", async ({
  page,
}, info) => {
  test.slow();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await clienteNuevo(page, "CLIENTE TEXTO C36");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();

  await ventana.getByTestId("que-va-texto").click();
  /* La clave va primero (Diego, 2026-11-23). */
  await ventana.getByTestId("clave-texto-LG006A").click();
  await expect(ventana.getByTestId("texto-completo")).toBeVisible();
  await ventana.getByLabel("Texto que va bordado").fill("JUAN PÉREZ");
  await letraYColorDelTexto(page);
  await ventana.getByRole("button", { name: /Siguiente: d[oó]nde va/i }).click();

  /* El texto espera en la tira, con su nombre, como un logotipo. */
  const texto = ventana.getByTestId("logotipo-para-asignar").filter({ hasText: "JUAN PÉREZ" });
  await expect(texto).toBeVisible();
  await expect(texto).toHaveAttribute("data-sin-posicion", "si");
  await page.screenshot({ path: info.outputPath("tira-con-texto.png") });

  /* Se arrastra al punto de Pecho izquierdo y queda pintado ahí. */
  const destino = ventana
    .getByTestId("posicion-libre-en-la-prenda")
    .and(page.locator('[data-posicion="Pecho izquierdo"]'))
    .first();
  await expect(destino).toBeVisible();
  const a = (await texto.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  /* Con 2 o más posiciones de TEXTO libres en el pecho, soltar pregunta la
   * exacta junto al dedo (DEFINIDO 2026-11-25 noche): sólo posiciones de
   * TEXTO (`menu-del-punto-texto`); se toca la primera libre. */
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("data-parte", "Pecho izquierdo");
  await expect(menu.getByTestId("menu-del-punto-renglon")).toHaveCount(0);
  await menu.locator('[data-testid="menu-del-punto-texto"]:enabled').first().click();
  await expect(menu).toHaveCount(0);

  const puesto = ventana
    .locator('[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]')
    .and(page.locator('[data-posicion="Pecho izquierdo"]'));
  await expect(puesto).toBeVisible();
  await expect(puesto).toHaveAttribute("aria-label", /JUAN PÉREZ/);
  /* Ya no espera: sale de la tira y se puede generar. */
  await expect(texto).toHaveCount(0);
  await expect(ventana.getByTestId("estudio-de-la-prenda-generar")).toBeEnabled();
  await page.screenshot({ path: info.outputPath("texto-puesto.png") });
  expect(errores).toEqual([]);
});
