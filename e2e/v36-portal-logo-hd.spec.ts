import { expect, test } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { logotipoListo } from "./entrar";

/* LA VÍA HD (Diego, 2026-10-07, `src/lib/logo-hd.ts`). Con el servidor en
 * `LOGO_HD_PROVEEDOR=apagado` la nube responde `delegar-local`; sin WebGPU
 * (Chromium headless) la cascada cae a sharp: «Usando la versión rápida».
 * Nunca bloquea: el resultado del pipeline se ve y sigue funcionando. */

test.use({ viewport: { width: 1180, height: 820 } });

test("la HD corre en paralelo, avisa y no bloquea el resultado", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("button", { name: "Subir el logotipo" })).toBeVisible();
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await page.getByTestId("recorte-procesar").click();
  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 60_000 });
  /* El aviso ya no se pinta (Diego, 2026-10-16: fuera «Usando la versión
   * rápida»); qué vía se usó viaja en `data-hd-aviso` del resultado. */
  await expect(resultado).toHaveAttribute(
    "data-hd-aviso",
    /Usando la versión rápida|Optimizando detalles con IA…|Sin versión HD/,
    { timeout: 60_000 },
  );
  await expect(resultado.getByTestId("aviso-hd")).toHaveCount(0);
  const aviso = await resultado.getAttribute("data-hd-aviso");
  await page.screenshot({ path: "test-results/logo-hd/1-resultado.png" });
  /* Con la versión rápida, la HD se asienta (aceptada o para revisar). */
  if (aviso?.includes("versión rápida")) {
    await expect(resultado).toHaveAttribute("data-hd", /aceptada|revisar/, { timeout: 30_000 });
  }
  /* El resultado sigue funcionando: la elección y «Volver a marcar». */
  await expect(resultado.getByText("Así lo dejamos").first()).toBeVisible();
  await page.getByTestId("resultado-volver-a-marcar").first().click();
  await expect(page.getByRole("region", { name: "Marca tu logotipo" })).toBeVisible();
});
