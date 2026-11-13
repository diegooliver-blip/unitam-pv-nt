import { expect, test, type Page } from "@playwright/test";
import {
  cruzarElMarcado,
  entrar,
  altaRapida,
  cobrarLoDeHoy,
  confirmarTelaDeMuestra,
  abrirTalla,
  cruzarUmbral,
  irAlCierre,
  alTamanoEnLaPrenda,
  aceptarConsentimiento,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* EL CONSENTIMIENTO ES DE UN CLIENTE, NO DE LA TABLET.
 *
 * EL DEFECTO (A1). `reiniciar()` limpiaba la firma, pero no el consentimiento:
 * el efecto que tira la evidencia al caerse el trazo deja el consentimiento a
 * propósito —dentro de un pedido, lo aceptado se aceptó—. Entre dos clientes
 * eso es falso. Tras «Siguiente cliente», el que llegaba encontraba la casilla
 * ya marcada por el anterior y el botón de firmar habilitado: el tap 1 de la
 * cadena de evidencia, dado por otra persona.
 *
 * Esta prueba levanta dos pedidos con bordado en la misma tablet, sin recargar,
 * que es exactamente como se trabaja en mostrador.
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

test.beforeEach(() => {
  /* Dos pedidos completos con el compilador de vectores en medio: es lento de
   * verdad, no un defecto de la pantalla. */
  test.slow();
});

test("el siguiente cliente no hereda el consentimiento del anterior", async ({ page }) => {
  await entrar(page);

  /* ── Cliente 1: acepta, firma y se levanta ─────────────────────────────── */
  await hastaElCierreConBordado(page, "CLIENTE UNO");
  /* Logotipo nuevo: sin «CONFIRMAR TELA DE MUESTRA» no se levanta (D5). Antes
   * de firmar, como en `firmarYLevantar`. */
  await confirmarTelaDeMuestra(page);

  await irAlCierre(page, "firma");
  await aceptarConsentimiento(page);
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
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  /* ── Siguiente cliente: vuelve a la portada con todo nuevo (2026-10-28) ── */
  await page.getByRole("button", { name: /siguiente cliente/i }).click();
  /* En el navegador de pruebas el pedido no sale solo al punto de venta
   * (navigator.webdriver): sin folio PB, «Siguiente cliente» pregunta antes de
   * tirarlo (auditoría, 2026-11-12). Aquí se confirma la salida. */
  await page.getByTestId("siguiente-cliente-salir").click();
  await expect(page.locator("#burbuja-registrado")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("ticket-del-pedido")).not.toContainText(/CLIENTE/);
  await cruzarUmbral(page);
  await hastaElCierreConBordado(page, "CLIENTE DOS");

  /* LO QUE SE AFIRMA: el tap 1 está por dar. La casilla sin marcar y la firma
   * sin poderse pedir hasta que ESTE cliente la marque. */
  await irAlCierre(page, "firma");
  await expect(page.getByTestId("consentimiento-casilla")).toBeVisible();
  await expect(page.getByTestId("consentimiento-casilla")).not.toBeChecked();
  await expect(page.getByTestId("firmar-el-pedido")).toBeDisabled();
});
