import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { expect, test, type Page } from "@playwright/test";
import {
  cruzarElMarcado,
  entrar,
  altaRapida,
  abrirTalla,
  irAlCierre,
  alTamanoEnLaPrenda,
  aceptarConsentimiento,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* 5.2 EN UNA COLUMNA (Diego, 21-oct): la casilla, debajo la firma y al final
 * «Continuar». El botón «Descargar PDF del pedido» de arriba salió el
 * 2026-10-23 (Diego). Al firmar, nada se mueve.
 */

/** Un logotipo dibujado, no de archivo: el arte de un cliente no entra al repo. */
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

/** Desde la bienvenida hasta el cierre de un pedido con bordado generado. */
async function hastaElCierreConBordado(page: Page, cliente: string) {
  await altaRapida(page, cliente);

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);

  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».

  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

test.beforeEach(() => test.slow());

test("5.2: sin PDF que descargar; casilla → firma → continuar en ese orden", async ({ page }) => {
  await entrar(page);
  await hastaElCierreConBordado(page, "CLIENTE PDF");
  await irAlCierre(page, "firma");

  const casilla = page.getByTestId("consentimiento-casilla");
  const firmar = page.getByTestId("firmar-el-pedido");
  const continuar = page.getByTestId("cierre-continuar");
  /* El PDF del pedido ya no se descarga desde la pantalla (Diego, 2026-10-23). */
  await expect(page.getByTestId("descargar-hoja-resumida")).toHaveCount(0);
  await expect(page.getByText(/descargar pdf del pedido/i)).toHaveCount(0);

  /* El orden en la página: casilla, firma, continuar (de arriba abajo;
   * el pie de «Continuar» es fijo, por eso se compara el orden del documento). */
  const orden = await page.evaluate(() => {
    const ids = ["consentimiento-casilla", "firmar-el-pedido"];
    const els = ids.map((i) => document.querySelector(`[data-testid="${i}"]`)!);
    const pie = [...document.querySelectorAll('[data-testid="cierre-continuar"]')].at(-1)!;
    els.push(pie);
    return els.every(
      (el, i) =>
        i === 0 ||
        (els[i - 1]!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
  });
  expect(orden).toBe(true);
  await expect(continuar.last()).toBeVisible();

  /* COMPACTA (Diego, 21-oct): a 1920×1080 el lienzo de la firma y «Continuar»
   * caben enteros en la pantalla, sin scroll de la página ni de la lista. */
  const vp = page.viewportSize()!;
  if (vp.width === 1920 && vp.height === 1080) {
    /* Nada desplazado: ni la página ni ningún contenedor con scroll. */
    const desplazado = await page.evaluate(() =>
      [document.scrollingElement!, ...document.querySelectorAll<HTMLElement>("*")].some(
        (el) => el.scrollTop > 0,
      ),
    );
    expect(desplazado).toBe(false);
    /* Lo que queda arriba del pie del armazón (IVA, sucursal…) es lo visible. */
    const limite = await page.evaluate(
      () => document.querySelector(".armazon__pie")?.getBoundingClientRect().top ?? innerHeight,
    );
    const recuadro = page.locator('[data-orden="firma"] .h-56').first();
    for (const el of [casilla, recuadro, continuar.last()]) {
      const c = (await el.boundingBox())!;
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y + c.height).toBeLessThanOrEqual(Math.min(limite, vp.height) + 1);
    }
    /* Y no lo tapa nada: el punto central de «Continuar» es «Continuar». */
    const cc = (await continuar.last().boundingBox())!;
    const encima = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x!, y!)?.closest('[data-testid="cierre-continuar"]') != null,
      [cc.x + cc.width / 2, cc.y + cc.height / 2],
    );
    expect(encima).toBe(true);
  }

  if (process.env["CAPTURA_5_2"]) await page.screenshot({ path: process.env["CAPTURA_5_2"] });

  /* Nada viene marcado: la casilla y la firma son toques propios. */
  await expect(casilla).not.toBeChecked();
  await expect(firmar).toBeDisabled();

  await aceptarConsentimiento(page);
  const seccion = page.locator('[data-orden="firma"]');
  const altoAntes = (await seccion.boundingBox())!.height;
  await firmar.click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });
  const lienzo = page.locator("canvas.touch-none").first();
  /* En el iPad la página puede recorrerse: el lienzo se trae a la vista y se
   * mide ya quieto. */
  await lienzo.scrollIntoViewIfNeeded();
  await expect
    .poll(async () => {
      const a = (await lienzo.boundingBox())!.y;
      await page.waitForTimeout(150);
      return Math.abs((await lienzo.boundingBox())!.y - a);
    })
    .toBeLessThan(1);
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
  /* Nada se mueve al firmar: el bloque de la firma no cambia de alto. */
  expect(Math.abs((await seccion.boundingBox())!.height - altoAntes)).toBeLessThan(4);
});
