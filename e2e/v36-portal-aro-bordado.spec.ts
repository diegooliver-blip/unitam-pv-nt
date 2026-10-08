import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* EL ARO ENSEÑA CÓMO QUEDA BORDADO (`portal/BastidorClaro.tsx`, 2026-10-02).
 *
 * Por el camino real de /logotipo: se sube un logotipo con fondo blanco, el
 * sistema lo prepara solo, y la previa del aro tiene que enseñar el recorte
 * SIN fondo, a su medida final,
 * con el diámetro del aro, el renglón de agrandó/achicó y la etiqueta de que
 * es la imagen elegida, tal cual viaja al sistema.
 *
 * Desde el 2026-10-07 (Diego) el aro enseña la IMAGEN ELEGIDA tal cual, sin
 * pintarle puntada encima: con «Así lo dejamos» —la elegida por omisión— el
 * logotipo va limpio (`data-bordado="no"`). La puntada sólo se ve si la elegida
 * es «Así se va a bordar» (`v36-portal-eleccion-de-imagen.spec.ts`).
 */

const CAPTURAS = process.env["ARO_CAPTURAS"] ?? null;

test("el aro enseña el logotipo recortado, la imagen elegida sin puntada encima, a su medida final", async ({
  page,
}) => {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 600;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 900, 600);
    x.fillStyle = "rgb(28,58,122)";
    x.beginPath();
    x.arc(300, 300, 170, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(420, 200, 300, 200);
    x.fillStyle = "rgb(246,200,42)";
    x.beginPath();
    x.arc(300, 300, 80, 0, Math.PI * 2);
    x.fill();
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  /* La mesa de trabajo —tamaño y bastidor— es el sub-paso que sigue a
   * «¿Así está bien?»: un toque. */
  await page.getByRole("button", { name: /Listo, seguir/ }).click({ timeout: 45_000 });
  // «Listo, seguir» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  const previa = page.locator('[data-testid="previa-del-aro"]:visible').first();
  await expect(previa).toBeVisible({ timeout: 20_000 });
  await expect(previa.getByTestId("logo-en-el-aro")).toHaveAttribute("data-bordado", "no", {
    timeout: 20_000,
  });
  await expect(previa.getByTestId("es-una-vista")).toContainText(
    /imagen que elegiste, tal cual se manda al sistema/i,
  );
  await expect(previa.getByTestId("medida-final")).toHaveText(/^Queda de \d+\.\d × \d+\.\d cm$/);
  await expect(previa.getByTestId("aro-de-la-posicion")).toContainText(/cm de diámetro|no admite/);

  await previa.scrollIntoViewIfNeeded();
  if (CAPTURAS) await previa.screenshot({ path: `${CAPTURAS}/aro-bordado-logotipo.png` });
});
