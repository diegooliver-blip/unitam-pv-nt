import { expect, test, type Page } from "@playwright/test";
import {
  aceptarLogotipo,
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  logotipoListo,
  personalizarDelCarrito,
  tocarPunto,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v113 · LA PRENDA Y SU PERSONALIZACIÓN SE ELIGEN DENTRO DEL ESTUDIO (Diego,
 * 2026-12-14: «una lista desplegable para poder seleccionar alguna prenda y
 * poder ir personalizando específicamente esa, con la personalización 1 o 2 o
 * 3 o 4… para que al final no tengan que estar personalizando hasta la hoja
 * del pedido»).
 *
 * 2 prendas en el pedido → estudio → la primera recibe el logotipo A
 * (Personalización 1) → en «Prenda: … ▾» se elige la segunda → «Lleva: … ▾» →
 * «Su propia personalización» → se le sube el logotipo B (Personalización 2) →
 * se vuelve a la primera y conserva la suya. Después, la segunda se pasa a
 * «Igual que la Personalización 1» y deja de existir la 2.
 *
 * Corrida contra la compilación de pruebas el 2026-12-14. El punto verde se
 * toca con `tocarPunto` (el pecho pregunta «¿En cuál posición exacta?»). */

test.use({ viewport: { width: 1536, height: 730 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const SKU_1 = "CACSML0A2203C";
const SKU_2 = "CACSMC0A2979C";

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
  /* [Usar] y, desde hoy, el paso de hilos que le sigue. */
  await aceptarLogotipo(page);
}

const prendaActual = (page: Page) => page.getByTestId("prenda-del-estudio-actual");
const llevaActual = (page: Page) => page.getByTestId("personalizacion-de-la-prenda-actual");
const opcionDePrenda = (page: Page, sku: string) =>
  page.locator(`[data-testid="prenda-del-estudio-opcion"][data-modelo="${sku}"]`);

/* 2026-12-28 (C5/C12): «Prenda» y «Lleva» viven en la hoja «Personalizar piezas». */
async function abrirHoja(page: Page) {
  const hoja = page.getByTestId("personalizar-piezas");
  if (!(await hoja.isVisible())) await page.getByTestId("personalizar-piezas-abrir").click();
  await expect(hoja).toBeVisible();
}
async function cerrarHoja(page: Page) {
  const hoja = page.getByTestId("personalizar-piezas");
  if (await hoja.isVisible()) await page.getByTestId("personalizar-piezas-cerrar").click();
  await expect(hoja).toBeHidden();
}

/** Elegir otra prenda cierra la hoja; se vuelve a abrir para leer «Prenda/Lleva». */
async function elegirPrenda(page: Page, sku: string) {
  await abrirHoja(page);
  await page.getByTestId("prenda-del-estudio-abrir").click();
  await expect(opcionDePrenda(page, sku)).toBeVisible();
  const partida = (await opcionDePrenda(page, sku).getAttribute("data-partida")) ?? "";
  await opcionDePrenda(page, sku).click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-partida", partida);
  await expect(page.getByTestId("personalizar-piezas")).toBeHidden();
  await abrirHoja(page);
}

const captura = (page: Page, nombre: string) =>
  page.screenshot({ path: test.info().outputPath(nombre) });

/** Las dos listas caben en UN renglón, sin cortarse ni empujar la página. */
async function cabenEnSuRenglon(page: Page) {
  const m = await page.evaluate(() => {
    const caja = (t: string) =>
      document.querySelector(`[data-testid="${t}"]`)!.getBoundingClientRect();
    const a = caja("prenda-del-estudio-abrir");
    const b = caja("personalizacion-de-la-prenda-abrir");
    const recortado = (t: string) => {
      const e = document.querySelector(`[data-testid="${t}"]`)!;
      return e.scrollWidth > e.clientWidth + 1;
    };
    return {
      mismoRenglon: Math.abs(a.top - b.top) < 2,
      derecha: Math.round(b.right),
      ancho: window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
      llevaRecortado: recortado("personalizacion-de-la-prenda-actual"),
    };
  });
  expect(m.mismoRenglon, "«Prenda» y «Lleva» en el mismo renglón").toBe(true);
  expect(m.derecha).toBeLessThanOrEqual(m.ancho);
  expect(m.desborde, "la página no se ensancha").toBeLessThanOrEqual(0);
  expect(m.llevaRecortado, "«Lleva: …» se lee completo").toBe(false);
}

/** Lo puesto en la prenda que se ve: la posición ocupada (`data-puesta` es la
 *  clave de la posición, no del logotipo) y el ARTE pintado sobre la previa. */
const puestos = (page: Page) =>
  page.evaluate(() => {
    const puntos = [...document.querySelectorAll("[data-punto-parte][data-puesta]")];
    const claves = puntos.map((x) => x.getAttribute("data-puesta") ?? "").sort();
    /* El arte: el de las fichas de la bandeja que SÍ van en esta prenda. */
    /* Cuál logotipo va en esta prenda, por su COLOR (uno es rojo y otro azul). Ni la dirección
     * de la imagen (se regenera al pintar los hilos) ni su lugar en la bandeja (se reordena por
     * prenda) son estables. */
    const artes = [...document.querySelectorAll('[data-testid="logotipo-para-asignar"]')]
      .filter((f) => !/De otra prenda|Sin posición/.test(f.textContent ?? ""))
      .map((f) => {
        const img = f.querySelector("img");
        if (!img || !img.naturalWidth) return "sin-imagen";
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext("2d")!;
        g.drawImage(img, 0, 0);
        let r = 0;
        let b = 0;
        const d = g.getImageData(0, 0, c.width, c.height).data;
        for (let k = 0; k < d.length; k += 4) {
          if (d[k + 3]! < 128) continue;
          r += d[k]!;
          b += d[k + 2]!;
        }
        return r > b ? "rojo" : "azul";
      })
      .sort();
    return claves.length ? `${claves.join("|")}@${artes.join("|")}` : "";
  });

test("la segunda prenda toma su propia personalización sin salir del estudio", async ({ page }) => {
  test.setTimeout(480_000);
  await clienteNuevo(page, "CLIENTE DOS PRENDAS");
  await alCarrito(page, SKU_1);
  await alCarrito(page, SKU_2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();

  /* En «1 Logotipo» la lista no se enseña (DEFINIDO 2026-10-28). */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await expect(page.getByTestId("prenda-del-estudio")).toHaveCount(0);

  /* Prenda 1 · logotipo A en el pecho izquierdo = Personalización 1. */
  await subir(page, "#c0392b", "logo-a.png");
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await abrirHoja(page);
  await expect(page.getByTestId("prenda-del-estudio")).toBeVisible();
  const primera = (await prendaActual(page).textContent()) ?? "";
  await expect(llevaActual(page)).toHaveText("Personalización 1");
  const juegoA = await puestos(page);
  expect(juegoA).toBeTruthy();
  await cabenEnSuRenglon(page);
  await captura(page, "1-renglon-con-las-dos-listas.png");

  /* La lista enseña las dos prendas, con piezas y lo que lleva cada una. */
  await page.getByTestId("prenda-del-estudio-abrir").click();
  await expect(page.getByTestId("prenda-del-estudio-opcion")).toHaveCount(2);
  await expect(opcionDePrenda(page, SKU_1)).toContainText("Personalización 1");
  await expect(opcionDePrenda(page, SKU_1)).toHaveAttribute("aria-selected", "true");
  await expect(opcionDePrenda(page, SKU_2)).toContainText("Sin personalización");
  await expect(opcionDePrenda(page, SKU_2)).toContainText(/\d+ piezas?/);
  await captura(page, "2-lista-de-prendas-abierta.png");
  await page.keyboard.press("Escape");

  /* Se elige la segunda: la previa cambia de prenda y no pregunta nada. */
  await elegirPrenda(page, SKU_2);
  await expect(page.getByTestId("reiniciar-asignacion")).toHaveCount(0);
  await expect(prendaActual(page)).not.toHaveText(primera);
  await expect(llevaActual(page)).toHaveText("Sin personalización");

  /* «Su propia personalización»: se ofrece como la 2, junto a «Igual que la 1». */
  await page.getByTestId("personalizacion-de-la-prenda-abrir").click();
  await expect(page.getByTestId("personalizacion-igual-1")).toBeVisible();
  await expect(page.getByTestId("personalizacion-propia")).toContainText("Personalización 2");
  await captura(page, "3-lista-lleva-abierta.png");
  await page.getByTestId("personalizacion-propia").click();
  await cerrarHoja(page);

  /* Se le sube OTRO logotipo y se pone en su pecho. */
  const nuevo = page.getByTestId("subir-nuevo-bordado");
  await expect(nuevo).toBeVisible();
  await nuevo.click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await subir(page, "#1f4fbf", "logo-b.png");
  const nuevoB = page
    .locator('[data-testid="logotipo-para-asignar"][data-sin-posicion="si"]')
    .first();
  await expect(nuevoB).toBeVisible({ timeout: 30_000 });
  if ((await nuevoB.getAttribute("data-seleccionado")) !== "si") await nuevoB.click();
  await tocarPunto(page, "Pecho izquierdo");
  await expect(
    page.locator('[data-testid="posicion-ocupada-en-la-prenda"][data-puesta]').first(),
  ).toBeVisible();
  await abrirHoja(page);
  await expect(llevaActual(page)).toHaveText("Personalización 2");
  const juegoB = await puestos(page);
  expect(juegoB).toBeTruthy();
  expect(juegoB).not.toBe(juegoA);
  await cabenEnSuRenglon(page);
  await captura(page, "4-segunda-prenda-con-la-suya.png");

  /* De vuelta en la primera: conserva la suya, intacta. */
  await elegirPrenda(page, SKU_1);
  await expect(page.getByTestId("reiniciar-asignacion")).toHaveCount(0);
  await expect(prendaActual(page)).toHaveText(primera);
  await expect(llevaActual(page)).toHaveText("Personalización 1");
  expect(await puestos(page)).toBe(juegoA);
  await abrirHoja(page);
  await page.getByTestId("prenda-del-estudio-abrir").click();
  await expect(opcionDePrenda(page, SKU_2)).toContainText("Personalización 2");
  await page.keyboard.press("Escape");

  /* Y la segunda puede volver a «igual que las demás»: como su juego no vive en
   * ninguna otra prenda, se pregunta antes de quitarlo. */
  await elegirPrenda(page, SKU_2);
  expect(await puestos(page)).toBe(juegoB);
  await page.getByTestId("personalizacion-de-la-prenda-abrir").click();
  await page.getByTestId("personalizacion-igual-1").click();
  await expect(page.getByTestId("sustituir-personalizacion")).toBeVisible();
  await page.getByTestId("sustituir-personalizacion-confirmar").click();
  await expect(llevaActual(page)).toHaveText("Igual que la Personalización 1");
  expect(await puestos(page)).toBe(juegoA);
});

/* «TAMAÑO E HILOS ▾» DEL CARRITO (Diego, 2026-12-14): cada prenda con bordado
 * abre el estudio en ESA prenda, directo en el tamaño o en los hilos. */
test("el carrito abre el estudio en esa prenda: tamaño o hilos", async ({ page }) => {
  test.setTimeout(480_000);
  await clienteNuevo(page, "CLIENTE TAMANO E HILOS");
  await alCarrito(page, SKU_1);
  await alCarrito(page, SKU_2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await subir(page, "#c0392b", "logo-a.png");
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  /* La segunda, igual que la 1: las dos llevan bordado. */
  await abrirHoja(page);
  await page.getByTestId("prenda-del-estudio-abrir").click();
  const id1 = (await opcionDePrenda(page, SKU_1).getAttribute("data-partida")) ?? "";
  const id2 = (await opcionDePrenda(page, SKU_2).getAttribute("data-partida")) ?? "";
  await page.keyboard.press("Escape");
  await elegirPrenda(page, SKU_2);
  await page.getByTestId("personalizacion-de-la-prenda-abrir").click();
  await page.getByTestId("personalizacion-igual-1").click();
  await expect(llevaActual(page)).toHaveText("Igual que la Personalización 1");
  await cerrarHoja(page);

  const fila = (id: string) =>
    carrito(page).locator(`[data-testid="carrito-partida"][data-partida="${id}"]`);
  const abrirMenu = async (id: string) => {
    if (!(await carrito(page).isVisible())) await page.getByTestId("abrir-pedido").click();
    await expect(fila(id)).toBeVisible();
    await fila(id).getByTestId("carrito-editar-bordado").click();
    await expect(fila(id).getByTestId("carrito-menu-bordado")).toBeVisible();
  };

  /* Tamaño de la PRIMERA (el estudio quedó en la segunda). */
  await abrirMenu(id1);
  await captura(page, "5-carrito-tamano-e-hilos.png");
  await fila(id1).getByTestId("carrito-cambiar-tamano").click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-partida", id1);
  await captura(page, "6-desde-el-carrito-al-tamano.png");
  await expect
    .soft(page.getByTestId("continuar-posiciones"), "abre en «Tamaño y ajustes»")
    .toHaveAttribute("aria-selected", "true", { timeout: 5000 });
  await expect
    .soft(page.getByRole("button", { name: /GENERAR MI BORDADO/i }))
    .toBeVisible({ timeout: 2000 });

  /* Hilos de la SEGUNDA. */
  await abrirMenu(id2);
  await fila(id2).getByTestId("carrito-cambiar-hilos").click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-partida", id2);
  await page.waitForTimeout(2500);
  await captura(page, "7-desde-el-carrito-a-los-hilos.png");
  await expect(page.getByTestId("hilos-escenario")).toBeVisible({ timeout: 15_000 });
});
