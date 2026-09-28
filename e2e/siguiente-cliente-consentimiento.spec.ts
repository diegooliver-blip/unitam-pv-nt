import { expect, test, type Page } from "@playwright/test";
import { cruzarUmbral, entrar, cobrarLoDeHoy } from "./entrar";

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
  /* El toque se reintenta: entra mientras React hidrata y se pierde en
   * silencio. Se comprueba el efecto, no una señal. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill(cliente);
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("25");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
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
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);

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
  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();

  const casilla = page.getByTestId("consentimiento-casilla");
  await casilla.check();
  await expect(casilla).toBeChecked();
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

  /* ── Siguiente cliente, en la misma tablet y sin recargar ──────────────── */
  await page.getByRole("button", { name: /siguiente cliente/i }).click();
  await cruzarUmbral(page);
  await hastaElCierreConBordado(page, "CLIENTE DOS");

  /* LO QUE SE AFIRMA: el tap 1 está por dar. La casilla sin marcar y la firma
   * sin poderse pedir hasta que ESTE cliente la marque. */
  await expect(page.getByTestId("consentimiento-casilla")).toBeVisible();
  await expect(page.getByTestId("consentimiento-casilla")).not.toBeChecked();
  await expect(page.getByTestId("firmar-el-pedido")).toBeDisabled();
});
