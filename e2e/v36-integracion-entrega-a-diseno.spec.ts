import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { entrar, cobrarLoDeHoy } from "./entrar";

/* ═══════════════════════════════════════════════════════════════════════════
 * LA ENTREGA A DISEÑO, EN LA PANTALLA DE VERDAD
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ SE PRUEBA. Que un pedido cerrado en el mostrador deja, sin que nadie
 * haga nada extra, la Ficha de Logotipo completa: código, técnica, tamaño,
 * posiciones con su medida EN MILÍMETROS —que es como la pide Diseño—, el
 * fondo y los pendientes. Hasta aquí esa ficha existía y estaba probada, pero
 * nadie la armaba desde un pedido: el cierre mandaba `ficha: null` al PDF.
 *
 * Y QUE UN PEDIDO SIN BORDADO NO LA INVENTA. No hay arte que entregar, así que
 * no hay sección: eso no es un fallo, es un pedido de prendas lisas.
 *
 * El camino es el mismo que recorre una colaboradora, sin bancos ni atajos, y
 * las capturas quedan en disco porque lo que se entrega aquí es visual.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/entrega-a-diseno", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Un logotipo dibujado: el arte de un cliente no entra al repo. */
async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(360, 110, 120, 180);
    return c.toDataURL("image/png");
  });
}

async function clienteYPrenda(page: Page, piezas: string) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill(piezas);
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
}

/** Deja el pedido con una prenda y el arte del cliente ya recibido en el pecho
 *  izquierdo. Es el mismo camino de `v36-integracion-enganches`. */
async function pedidoConBordado(page: Page, piezas = "25") {
  await clienteYPrenda(page, piezas);
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await page.getByTestId("parte-Pecho-izquierdo").click();

  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
}

async function hastaElCierre(page: Page) {
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

/** Consentimiento, firma y folio. La cadena de evidencia no se salta. */
async function firmarYLevantar(page: Page) {
  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();

  await page.getByTestId("consentimiento-casilla").check();
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });

  const lienzo = page.locator("canvas.touch-none").first();
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();

  await cobrarLoDeHoy(page);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 1 · LA FICHA SALE SOLA, CON LOS MILÍMETROS A LA VISTA
 * ═══════════════════════════════════════════════════════════════════════════ */

test("un pedido cerrado con logotipo deja la ficha para Diseño, en milímetros", async ({
  page,
}, info) => {
  await pedidoConBordado(page, "25");

  /* EL FONDO SE DECIDE EN EL MOMENTO DE ARMAR Y SE IMPRIME EN EL DE CERRAR, y
   * entre los dos el paso del bordado se desmonta: hasta aquí esa decisión se
   * perdía por el camino y la ficha salía diciendo «nadie pasó por la
   * pregunta» aunque alguien hubiera pasado. Se contesta aquí y se comprueba
   * abajo, en la confirmación del folio. */
  /* Ya no hay parada del fondo en el camino: el sistema aplicó su propuesta
   * y la anotó «por omisión». Lo que se comprueba abajo es que esa decisión
   * llega a la ficha en vez de salir «nadie pasó por la pregunta». */
  await expect(page.getByTestId("fondo-en-la-recepcion")).toHaveCount(0);

  /* La recepción del arte se cierra por su botón: lo que sigue es el pedido. */
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);

  await hastaElCierre(page);
  /* LA MUESTRA EN TELA: el logotipo bordado sobre un retazo del color de la
   * prenda, en el resumen de la prenda (`MuestraEnTela`). */
  const muestra = page.getByTestId("muestras-en-tela").first();
  await expect(muestra).toBeVisible();
  await muestra.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(RAIZ, "test-results/entrega-a-diseno/0-muestra-en-tela.png"),
  });
  await capturar(page, info, "1-antes-de-firmar");
  await firmarYLevantar(page);

  /* La confirmación completa, antes de mirarle nada: es la captura con la que
   * se compara contra la de antes de este cambio. */
  await capturar(page, info, "2-confirmacion-con-la-entrega-a-diseno");

  /* LA SECCIÓN EXISTE SIN QUE NADIE LA PIDA: el pedido llevaba logotipo. */
  const entrega = page.getByTestId("entrega-a-diseno");
  await expect(entrega).toBeVisible();
  await expect(entrega).toHaveAttribute("data-fichas", "1");

  /* LA FICHA, ARMADA DESDE EL PEDIDO. Técnica y tamaño salen de lo que se
   * eligió en el bordado, no de un ejemplo. */
  const ficha = page.getByTestId("ficha-para-diseno");
  await expect(ficha).toBeVisible();
  await expect(ficha).toContainText(/técnica/i);
  await expect(ficha).toContainText(/bordado/i);

  /* LA DECISIÓN DEL FONDO LLEGÓ DESDE EL OTRO MOMENTO, con su razón escrita.
   * Si se hubiera perdido por el camino, aquí diría «SIN DECIDIR». */
  await expect(ficha).toContainText(/fondo/i);
  await expect(ficha).toContainText(/quitado/i);
  await expect(ficha).not.toContainText(/SIN DECIDIR/);

  /* LAS MEDIDAS EN MILÍMETROS, SIEMPRE VISIBLES. Es el requisito explícito de
   * Diseño: el centímetro es la unidad del ERP, el milímetro es la del
   * bastidor y la del archivo de bordado. */
  await expect(page.getByTestId("tamano-mm")).toContainText(
    /\d+([.,]\d+)?\s?×\s?\d+([.,]\d+)?\s?mm/,
  );
  const medidas = page.getByTestId("medida-mm");
  expect(await medidas.count()).toBeGreaterThan(0);
  await expect(medidas.first()).toContainText(/mm|PENDIENTE/);

  /* LA POSICIÓN REAL DEL PEDIDO, con la talla de la prenda que se pidió. */
  await expect(page.getByTestId("posiciones-para-diseno")).toContainText(/talla/i);

  /* Y LO QUE NO SE SABE SE IMPRIME. Sin la tela de muestra —en mostrador no se
   * pregunta— la ficha sale con pendientes, y los enseña. */
  await expect(page.getByTestId("pendientes-para-diseno")).toBeVisible();

  /* LA CARPETA PARA WILCOM NO SE FINGE: con el vector que el camino
   * automático dejó (pasó la compuerta) se ofrece; sin él no se arma, y la
   * pantalla dice por qué en vez de ofrecer un zip vacío. */
  await expect(
    page.getByTestId("descargar-paquete").or(page.getByTestId("sin-paquete")).first(),
  ).toBeVisible();

  /* EL ALTA PARA EL NT SALE DEL CIERRE, con su JPG ya hecho: opaco, image/jpeg
   * y con el lado mayor en 350 px como tope (nunca se amplía). Los catálogos
   * que el NT no nos ha dado van como pendientes, no rellenos. */
  const nt = page.getByTestId("listo-para-el-nt");
  await expect(nt).toHaveAttribute("data-imagen", /^image\/jpeg \d+x\d+$/, { timeout: 30_000 });
  const [w, h] = ((await nt.getAttribute("data-imagen")) ?? "")
    .split(" ")[1]!
    .split("x")
    .map(Number);
  expect(Math.max(w!, h!)).toBeLessThanOrEqual(350);
  await expect(nt).not.toContainText(/JPG mide|no son JPG|transparencia/);
  await expect(page.getByTestId("pendientes-del-alta")).toContainText(/cve_tipotela/);

  /* Y LO QUE YA ESTABA SIGUE EN SU SITIO: imprimir y el PDF del cliente. */
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
  await expect(page.getByTestId("descargar-pdf")).toBeVisible();
  await capturar(page, info, "3-ficha-completa-con-milimetros");
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 2 · SIN BORDADO NO HAY PAQUETE, Y ESO NO ES UN ERROR
 * ═══════════════════════════════════════════════════════════════════════════ */

test("un pedido sin bordado no inventa una entrega a Diseño", async ({ page }, info) => {
  await clienteYPrenda(page, "25");

  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();

  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();
  await cobrarLoDeHoy(page);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  await expect(page.getByTestId("entrega-a-diseno")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
  await capturar(page, info, "4-sin-bordado-sin-entrega");
});
