import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  ubicarElTexto,
} from "./entrar";

/* v51 · LOGOTIPO O TEXTO, SIEMPRE (Diego, 2026-12-02).
 *
 * 1. «Elegí un logo recodificado y subí otro desde la laptop y ya no me dio
 *    opción de agregar un TEXTO u otro logo: me mandó directo al estudio.»
 *    Con el logotipo listo el paso sigue ofreciendo «+ Agregar otro logotipo»
 *    y «+ Texto»; sólo «Usar» / «Siguiente» pasan al estudio.
 * 2. «Subir nuevo bordado» del estudio abría sólo las 3 maneras del logotipo:
 *    ahora la ventana empieza en «¿Qué lleva?» (Logotipo · Texto) y el texto
 *    se escribe en el panel del estudio. */

const DIR = process.env["V51_DIR"];
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

const VP = /^(\d+)x(\d+)$/.exec(process.env["V51_VP"] ?? "");
test.beforeEach(async ({ page }) => {
  test.slow();
  if (VP) await page.setViewportSize({ width: Number(VP[1]), height: Number(VP[2]) });
  await cruzarElMarcado(page);
});

async function subirPng(page: Page, color: string) {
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
    name: "logo-laptop.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

/** IMSS del índice: el primero; si es de otra sucursal, «Usar y recodificar». */
async function imssDelIndice(page: Page) {
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* SÓLO LOS DE LA SUCURSAL POR OMISIÓN (Diego, 2026-12-14): los de otra
   * sucursal salen con el interruptor «Todas las sucursales» encendido. */
  {
    const todas = page.getByTestId("todas-las-sucursales");
    await expect(todas).toBeVisible();
    if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
    await expect(todas).toHaveAttribute("aria-checked", "true");
  }
  const vivo = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const estatico = page
    .locator('[data-testid="de-donde-sale"] ul button')
    .filter({ has: page.getByTestId("etiqueta-otra-sucursal") });
  const renglon = vivo.or(estatico).first();
  await expect(renglon).toBeVisible({ timeout: 30_000 });
  await renglon.click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  await expect(page.getByTestId("aviso-recodificacion")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("recod-usar").click();
  await expect(page.getByTestId("aviso-recodificacion")).toHaveCount(0);
}

async function aLaCamisa(page: Page) {
  await clienteNuevo(page, "CLIENTE LOGO O TEXTO");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);
}

const enElEstudio = (page: Page) =>
  expect(page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]')).toContainText(
    "Estudio de bordado",
  );

test("recodificado + subido: todavía se puede agregar un texto antes del estudio", async ({
  page,
}, info) => {
  test.setTimeout(420_000);
  await aLaCamisa(page);
  await imssDelIndice(page);
  /* Con el recodificado listo: otro logotipo. */
  const otro = page.getByTestId("agregar-otro-logotipo").first();
  await expect(otro).toBeVisible({ timeout: 30_000 });
  await otro.click();
  await subirPng(page, "#1f4fbf");
  if (DIR)
    await page.screenshot({
      path: `${DIR}/${info.project.name}-${VP?.[0] ?? "ipad"}-1-tarjeta-con-texto.png`,
    });
  /* La tarjeta del segundo: «+ Texto» y «+ Agregar otro logotipo». */
  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta.getByTestId("agregar-otro-logotipo")).toBeVisible();
  const texto = page.getByTestId("agregar-texto").first();
  await expect(texto).toBeVisible();
  await expect(texto).toBeEnabled();
  await texto.click();
  await page.getByTestId("clave-texto-LG006A").click();
  /* 2026-12-09: «+ Texto en el pecho» también pregunta dónde va. */
  await ubicarElTexto(page);
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  if (DIR)
    await page.screenshot({
      path: `${DIR}/${info.project.name}-${VP?.[0] ?? "ipad"}-2-texto-escrito.png`,
    });
  await expect(page.locator("body")).toContainText("JUAN PEREZ");
});

test("estudio: «Subir nuevo bordado» pregunta Logotipo o Texto; el texto cae en la prenda", async ({
  page,
}, info) => {
  test.setTimeout(420_000);
  await aLaCamisa(page);
  await imssDelIndice(page);
  /* Al estudio con el IMSS. */
  const usar = page
    .getByTestId("siguiente-al-tamano")
    .or(page.getByTestId("tarjeta-usar"))
    .or(page.getByTestId("hilos-continuar"))
    .first();
  await expect(usar).toBeVisible({ timeout: 30_000 });
  await usar.click();
  await cruzarLosHilos(page);
  await enElEstudio(page);

  await page.removeLocatorHandler(
    page.locator('[data-testid="que-va-en-la-posicion"][data-pendiente="si"]'),
  );
  await page.getByTestId("subir-nuevo-bordado").click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  const que = page.getByTestId("que-va-en-la-posicion");
  await expect(que).toBeVisible();
  await expect(que).toHaveAttribute("data-plegada", "no");
  await page.waitForTimeout(700);
  if (DIR)
    await page.screenshot({
      path: `${DIR}/${info.project.name}-${VP?.[0] ?? "ipad"}-3-ventana-que-lleva.png`,
    });
  /* Logotipo → las 3 maneras; «Atrás» regresa a la pregunta. */
  await page.getByTestId("que-va-logotipo").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await expect(que).toHaveAttribute("data-plegada", "si");
  await page.goBack();
  await expect(que).toHaveAttribute("data-plegada", "no");
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  /* Texto → el panel del estudio. */
  await page.getByTestId("que-va-texto").click();
  await expect(page.getByTestId("ventana-reemplazar-archivo")).toHaveCount(0);
  await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
  await page.getByTestId("clave-texto-LG006A").click();
  /* 2026-12-09 (Diego): tras la clave se PREGUNTA dónde va; hasta contestar no
   * hay campo para escribir. Con logotipo en ese pecho, arriba o abajo. */
  const lugar = page.locator('[data-testid="ubicar-texto-lugar"]:enabled').first();
  await expect(lugar).toBeVisible();
  await expect(page.getByTestId("texto-renglon-1")).toHaveCount(0);
  await lugar.click();
  const lado = page.locator('[data-testid="ubicar-texto-abajo"]:enabled').first();
  if (await lado.isVisible().catch(() => false)) await lado.click();
  await expect(page.getByTestId("ubicar-texto")).toHaveAttribute("data-estado", "puesto");
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("hilo-renglon-1").locator('[role="radio"]:enabled').nth(1).click();
  await page.getByTestId("texto-listo").click();
  await enElEstudio(page);
  /* El texto se dibuja en la prenda del estudio, en una posición del pecho. */
  await expect(
    page.locator('[data-testid$="en-la-prenda"][data-texto="si"][data-posicion^="Pecho"]').first(),
  ).toBeVisible();
  if (DIR)
    await page.screenshot({
      path: `${DIR}/${info.project.name}-${VP?.[0] ?? "ipad"}-4-texto-en-la-prenda.png`,
    });
});
