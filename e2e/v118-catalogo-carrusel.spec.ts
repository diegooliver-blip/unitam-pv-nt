import { expect, test, type Page } from "@playwright/test";
import { cerrarFicha, clienteNuevo } from "./entrar";

/* v118 · EL CATÁLOGO EN CARRUSEL (Diego, 2026-12-16, al recibir la pantalla
 * touch): «cambia completamente el formato del catálogo y que ahora sea de
 * arrastre: una prenda única al centro y si arrastro hacia la izquierda se va
 * cambiando la siguiente y la siguiente, y regresando a la derecha, rotativo».
 *
 * 1. Arrastrar a la izquierda avanza una prenda; a la derecha, regresa.
 * 2. Rotativo: antes de la primera está la última, y de la última se pasa a
 *    la primera.
 * 3. Tocar la prenda del centro abre su ficha (la de siempre) y al cerrarla el
 *    carrusel sigue en la misma prenda; tocar una vecina la trae al centro.
 * 4. El conmutador cambia a la cuadrícula, y se recuerda.
 * 5. Buscar vuelve a la primera prenda del resultado; la foto manda y todo
 *    cabe sin scroll.
 *
 * Lógica pura: evals/datos/reglas-carrusel.ts. */

/* La pantalla touch del mostrador. */
test.use({ viewport: { width: 1920, height: 1080 } });

const carrusel = (page: Page) => page.getByTestId("carrusel-de-prendas");
const centro = (page: Page) => page.getByTestId("prenda-al-centro");
const contador = (page: Page) => page.getByTestId("carrusel-contador");

async function enCarrusel(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem("unitam:catalogo-vista") === null)
        localStorage.setItem("unitam:catalogo-vista", "carrusel");
    } catch {
      /* sin storage: la vista por omisión ya es el carrusel */
    }
  });
  await clienteNuevo(page);
  await expect(carrusel(page)).toBeVisible({ timeout: 20_000 });
  await expect(centro(page)).toBeVisible();
}

/** Quieto en la prenda `indice` (0 = la primera). */
async function asentadoEn(page: Page, indice: number): Promise<void> {
  await expect(
    page.locator(
      `[data-testid="carrusel-de-prendas"][data-indice="${indice}"]:not([data-en-movimiento])`,
    ),
  ).toBeVisible();
}

const total = async (page: Page) => Number(await carrusel(page).getAttribute("data-total"));

/** Arrastra el escenario `prendas` lugares (positivo = hacia la izquierda =
 *  avanza), despacio y soltando quieto: se asienta en la más cercana, sin
 *  inercia que brinque de más. */
async function arrastrar(page: Page, prendas: number): Promise<void> {
  const escenario = await page.getByTestId("carrusel-escenario").boundingBox();
  const caja = await centro(page).boundingBox();
  if (!escenario || !caja) throw new Error("el carrusel no está en pantalla");
  /* Lo que separa el centro de su vecina (`medidasDelEscenario`). */
  const paso = caja.width * 0.88;
  const x = escenario.x + escenario.width / 2;
  const y = escenario.y + escenario.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - prendas * paso - Math.sign(prendas) * 8, y, { steps: 12 });
  await page.waitForTimeout(160);
  await page.mouse.up();
}

test("arrastrar a la izquierda avanza y a la derecha regresa", async ({ page }) => {
  await enCarrusel(page);
  await asentadoEn(page, 0);
  await expect(contador(page)).toHaveText(new RegExp(`^1 de ${await total(page)}$`));
  const primera = await centro(page).getAttribute("data-sku");

  await arrastrar(page, 1);
  await asentadoEn(page, 1);
  await expect(contador(page)).toContainText("2 de ");
  const segunda = await centro(page).getAttribute("data-sku");
  expect(segunda).not.toBe(primera);

  await arrastrar(page, 2);
  await asentadoEn(page, 3);

  await arrastrar(page, -1);
  await asentadoEn(page, 2);
  await arrastrar(page, -2);
  await asentadoEn(page, 0);
  await expect(centro(page)).toHaveAttribute("data-sku", primera!);
});

test("es rotativo: de la primera a la última y de la última a la primera", async ({ page }) => {
  await enCarrusel(page);
  await asentadoEn(page, 0);
  const n = await total(page);
  expect(n).toBeGreaterThan(3);

  /* Arrastrar a la derecha en la primera trae la última. */
  await arrastrar(page, -1);
  await asentadoEn(page, n - 1);
  await expect(contador(page)).toHaveText(`${n} de ${n}`);

  /* Y de la última, a la izquierda, vuelve la primera. */
  await arrastrar(page, 1);
  await asentadoEn(page, 0);
  await expect(contador(page)).toHaveText(`1 de ${n}`);

  /* Lo mismo con los botones y con el teclado. */
  await page.getByTestId("carrusel-anterior").click();
  await asentadoEn(page, n - 1);
  await page.getByTestId("carrusel-siguiente").click();
  await asentadoEn(page, 0);
  await centro(page).focus();
  await page.keyboard.press("ArrowRight");
  await asentadoEn(page, 1);
  await page.keyboard.press("ArrowLeft");
  await asentadoEn(page, 0);
});

test("tocar el centro abre la ficha; tocar una vecina la trae al centro", async ({ page }) => {
  await enCarrusel(page);
  await asentadoEn(page, 0);

  /* La vecina de la derecha pasa al centro con un toque. */
  const vecina = page.locator('[data-testid="prenda-vecina"][data-lado="der"]').first();
  const sku = await vecina.getAttribute("data-sku");
  await vecina.click();
  await asentadoEn(page, 1);
  await expect(centro(page)).toHaveAttribute("data-sku", sku!);

  /* El centro abre la ficha de siempre, de ESA prenda. */
  await centro(page).click();
  const hoja = page.locator("section.prendas-hoja");
  await expect(hoja).toBeVisible();
  await expect(carrusel(page)).toHaveCount(0);

  /* Al cerrarla, el carrusel sigue donde estaba. */
  await cerrarFicha(page);
  await asentadoEn(page, 1);
  await expect(centro(page)).toHaveAttribute("data-sku", sku!);

  /* Un arrastre no cuenta como toque: no abre nada. */
  await arrastrar(page, 1);
  await asentadoEn(page, 2);
  await expect(hoja).toHaveCount(0);
});

test("el conmutador cambia a la cuadrícula y se recuerda", async ({ page }) => {
  await enCarrusel(page);
  const conmutador = page.getByTestId("vista-del-catalogo");
  await expect(conmutador).toHaveAttribute("data-vista", "carrusel");
  /* En carrusel no hay tarjetas de cuadrícula ni páginas. */
  await expect(page.getByTestId("tarjeta-prenda")).toHaveCount(0);

  await conmutador.locator('button[data-vista="cuadricula"]').click();
  await expect(conmutador).toHaveAttribute("data-vista", "cuadricula");
  await expect(carrusel(page)).toHaveCount(0);
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Página siguiente" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("unitam:catalogo-vista"))).toBe(
    "cuadricula",
  );

  await conmutador.locator('button[data-vista="carrusel"]').click();
  await expect(carrusel(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("unitam:catalogo-vista"))).toBe("carrusel");
});

test("buscar vuelve a la primera; la foto manda y todo cabe sin scroll", async ({ page }) => {
  await enCarrusel(page);
  const n = await total(page);
  await arrastrar(page, 2);
  await asentadoEn(page, 2);

  /* Una familia: el carrusel vuelve a la primera prenda del resultado. */
  const familia = page.getByTestId("prendas-carretes").locator("button").nth(1);
  await familia.click();
  await asentadoEn(page, 0);
  expect(await total(page)).toBeLessThan(n);
  await expect(contador(page)).toContainText("1 de ");

  /* De 608 prendas hay unas cuantas montadas, no todas. */
  const montadas = (await centro(page).count()) + (await page.getByTestId("prenda-vecina").count());
  expect(montadas).toBeLessThanOrEqual(7);

  /* La prenda es la protagonista: ocupa más de la mitad del alto del
   * carrusel, y la descripción queda debajo de ella. */
  const caja = (await carrusel(page).boundingBox())!;
  const foto = (await centro(page).boundingBox())!;
  const texto = (await page.getByTestId("carrusel-descripcion").boundingBox())!;
  expect(foto.height).toBeGreaterThan(caja.height * 0.55);
  expect(texto.y).toBeGreaterThanOrEqual(foto.y + foto.height - 1);
  expect(texto.height).toBeLessThan(foto.height * 0.35);

  /* Sin scroll vertical, y el botón de avanzar a la vista. */
  const desborde = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(desborde).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("ver-pedido-y-continuar")).toBeInViewport();

  /* La tira de miniaturas salta a cualquier prenda. */
  const mini = page.locator('[data-testid="carrusel-miniatura"][data-indice="3"]');
  await mini.click();
  await asentadoEn(page, 3);
  await expect(mini).toHaveAttribute("aria-current", "true");
});
