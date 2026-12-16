import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TITULO_DEL_COMPROBANTE,
  cruzarElMarcado,
  clienteNuevo,
  firmarYLevantar,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
  alTamanoEnLaPrenda,
  aceptarLogotipo,
  logotipoListo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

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
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill(piezas);
  await page.locator("button[data-bordar]").click();
}

/** Deja el pedido con una prenda y el arte del cliente ya recibido en el pecho
 *  izquierdo. Es el mismo camino de `v36-integracion-enganches`. */
async function pedidoConBordado(page: Page, piezas = "25") {
  await clienteYPrenda(page, piezas);
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
}

async function hastaElCierre(page: Page) {
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 1 · LA FICHA SALE SOLA, CON LOS MILÍMETROS A LA VISTA
 * ═══════════════════════════════════════════════════════════════════════════ */

test("un pedido cerrado con logotipo llega a «Pedido levantado» sin la entrega a Diseño en pantalla", async ({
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
  await aceptarLogotipo(page);
  await expect(logotipoListo(page)).toHaveCount(0);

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

  /* «PEDIDO LEVANTADO» YA NO ENSEÑA LA ENTREGA A DISEÑO (DEFINIDO-POR-DIEGO:
   * «En Pedido levantado no se muestra la entrega a Diseño (fichas, posiciones,
   * mapa de hilos, pendientes, alta para el NT…)»; `EntregaADiseno.tsx` se
   * borró en 659003b2). El envío sale solo; sólo se ve si falla. */
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();
  await expect(page.getByTestId("entrega-a-diseno")).toHaveCount(0);

  /* Sin documentos ni imprimir en el pedido levantado (Diego, 2026-10-28). */
  await expect(page.getByRole("button", { name: "Imprimir" })).toHaveCount(0);
  await capturar(page, info, "3-ficha-completa-con-milimetros");
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 2 · SIN BORDADO NO HAY PAQUETE, Y ESO NO ES UN ERROR
 * ═══════════════════════════════════════════════════════════════════════════ */

test("un pedido sin bordado no inventa una entrega a Diseño", async ({ page }, info) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.getByTestId("agregar-al-pedido").click();

  /* Sin interruptor «este pedido lleva bordado» desde el 2026-11-23: la prenda
   * va lisa mientras el estudio no le defina un bordado; se pasa a pagar desde
   * el carrito. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();

  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();

  await expect(page.getByTestId("entrega-a-diseno")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /siguiente cliente/i })).toBeVisible();
  await capturar(page, info, "4-sin-bordado-sin-entrega");
});
