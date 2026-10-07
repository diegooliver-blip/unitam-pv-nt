import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";

/* «MARCA TU LOGOTIPO» (Diego, 2026-10-07): la imagen sube, se ve completa con
 * un recuadro ajustable y NADA corre hasta «Procesar este logotipo» o «Usar
 * toda la imagen». El pipeline procesa SIEMPRE la foto completa (bitácora
 * I12/I13): el recuadro sólo avisa si corta el logotipo. */

test.use({ viewport: { width: 1180, height: 820 } });

const archivo = (nombre: string, dataUrl: string) => ({
  name: nombre,
  mimeType: "image/png",
  buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
});

async function logo(page: Page, color = "#1438c8") {
  return pngDeLogo(page, { ancho: 600, alto: 600, x: 150, y: 200, w: 300, h: 200, color });
}

test("sube → se marca → «Procesar» → escáner y resultado", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("button", { name: "Subir el logotipo" })).toBeVisible();
  await page.setInputFiles('input[type="file"]', archivo("logo.png", await logo(page)));

  const etapa = page.getByRole("region", { name: "Marca tu logotipo" });
  await expect(etapa).toBeVisible();
  await expect(etapa.getByRole("img", { name: /imagen completa/i })).toBeVisible();
  const caja = page.getByTestId("recorte-caja");
  await expect(caja).toBeVisible();
  // Nada arranca sin marcar.
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  // La sugerencia del detector llega y achica el recuadro.
  await expect(caja).not.toHaveAttribute("data-caja", "0,0,600,600", { timeout: 20_000 });
  const asa = page.getByTestId("recorte-asa-se");
  const b = (await asa.boundingBox())!;
  expect(b.width).toBeGreaterThanOrEqual(44);
  const antes = await caja.getAttribute("data-caja");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 20, b.y + b.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  await expect(caja).not.toHaveAttribute("data-caja", antes!);
  await page.screenshot({ path: "test-results/recorte/1-marca-tu-logotipo.png" });

  await page.getByTestId("recorte-procesar").click();
  await expect(etapa).toHaveCount(0);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  // El recuadro sugerido abarca el logotipo: no hay aviso.
  await expect(page.getByTestId("aviso-del-recuadro")).toHaveCount(0);
  await page.screenshot({ path: "test-results/recorte/2-resultado.png" });

  // «Volver a marcar» reabre la etapa con la caja guardada.
  const guardada = await page.getByTestId("recorte-caja").count();
  expect(guardada).toBe(0);
  await page.getByTestId("resultado-volver-a-marcar").first().click();
  await expect(page.getByRole("region", { name: "Marca tu logotipo" })).toBeVisible();
});

test("«Usar toda la imagen» también corre", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("button", { name: "Subir el logotipo" })).toBeVisible();
  await page.setInputFiles('input[type="file"]', archivo("logo.png", await logo(page)));
  await page.getByTestId("recorte-toda").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
});

test("con 2 imágenes, cada una pide su recorte", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("button", { name: "Subir el logotipo" })).toBeVisible();
  await page.setInputFiles('input[type="file"]', [
    archivo("uno.png", await logo(page)),
    archivo("dos.png", await logo(page, "#c81438")),
  ]);
  const etapa = page.getByRole("region", { name: "Marca tu logotipo" });
  await expect(etapa).toContainText("uno.png");
  await page.getByTestId("recorte-procesar").click();
  await expect(etapa).toContainText("dos.png");
  await page.screenshot({ path: "test-results/recorte/3-segunda-imagen.png" });
  await page.getByTestId("recorte-procesar").click();
  await expect(etapa).toHaveCount(0);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 90_000 });
});

test("un recuadro chico no recorta la entrada: se procesa la foto completa y se avisa", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("button", { name: "Subir el logotipo" })).toBeVisible();
  await page.setInputFiles('input[type="file"]', archivo("logo.png", await logo(page)));
  const caja = page.getByTestId("recorte-caja");
  await expect(caja).not.toHaveAttribute("data-caja", "0,0,600,600", { timeout: 20_000 });
  // Se encoge el recuadro desde la esquina inferior derecha hasta dejar
  // fuera más de la mitad del logotipo.
  const k = (await caja.boundingBox())!;
  const asa = (await page.getByTestId("recorte-asa-se").boundingBox())!;
  await page.mouse.move(asa.x + asa.width / 2, asa.y + asa.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    asa.x + asa.width / 2 - k.width * 0.6,
    asa.y + asa.height / 2 - k.height * 0.6,
    {
      steps: 6,
    },
  );
  await page.mouse.up();
  const chica = (await caja.getAttribute("data-caja"))!.split(",").map(Number);
  expect(chica[2]!).toBeLessThan(250);
  await page.getByTestId("recorte-procesar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  // El pipeline encontró el logotipo entero (más grande que el recuadro): sólo
  // pudo verlo si recibió la foto completa.
  const aviso = page.getByTestId("aviso-del-recuadro");
  await expect(aviso).toHaveAttribute("data-aviso", "corta");
  await expect(aviso).toContainText("Tu recuadro corta el logotipo; se usó el logotipo completo");
  await page.screenshot({ path: "test-results/recorte/4-aviso-recuadro-corto.png" });
});
