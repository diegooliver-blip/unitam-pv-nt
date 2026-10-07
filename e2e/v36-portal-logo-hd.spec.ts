import { expect, test } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";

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
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 60_000 });
  /* El aviso discreto dice qué vía se usó (o que no hubo HD). */
  await expect(resultado.getByTestId("aviso-hd")).toHaveText(
    /Usando la versión rápida|Optimizando detalles con IA…|Sin versión HD/,
    { timeout: 60_000 },
  );
  const aviso = await resultado.getByTestId("aviso-hd").textContent();
  await page.screenshot({ path: "test-results/logo-hd/1-resultado.png" });
  /* Con la versión rápida aceptada, «Así lo dejamos» lleva su sello. */
  if (aviso?.includes("versión rápida")) {
    await expect(
      resultado.getByTestId("sello-hd").or(resultado.getByTestId("version-hd-revisar")),
    ).toBeVisible({
      timeout: 30_000,
    });
  }
  /* El resultado sigue funcionando: la elección y «Volver a marcar». */
  await expect(resultado.getByText("Así lo dejamos").first()).toBeVisible();
  await page.getByTestId("resultado-volver-a-marcar").first().click();
  await expect(page.getByRole("region", { name: "Marca tu logotipo" })).toBeVisible();
});
