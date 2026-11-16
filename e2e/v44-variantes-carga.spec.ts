import { expect, test } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";

/* v44 · R7 · EL MODELO DEL DETECTOR SE PIDE UNA SOLA VEZ.
 *
 * Antes, en /logotipo la pantalla arrancaba su propio worker del detector y el
 * worker del pipeline arrancaba otro: `detector-logotipo.onnx` salía dos veces
 * (una con ERR_CACHE_WRITE_FAILURE) y el wasm de onnxruntime una con
 * ERR_ABORTED. Y cada carga preguntaba por WebGPU aunque la tablet no tuviera
 * adaptador («No available adapters.»). Ahora la pantalla sólo precalienta el
 * worker del pipeline y la falta de adaptador se recuerda en el equipo. */

test("en /logotipo el detector se baja una vez y la segunda carga no vuelve a pedir WebGPU", async ({
  page,
}) => {
  test.slow();
  const modelo: string[] = [];
  const fallidas: string[] = [];
  const avisos: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("detector-logotipo.onnx")) modelo.push(r.url());
  });
  page.on("requestfailed", (r) => {
    if (/detector-logotipo\.onnx|ort-wasm/.test(r.url()))
      fallidas.push(`${r.url()} · ${r.failure()?.errorText ?? ""}`);
  });
  page.on("console", (m) => {
    if (/No available adapters/i.test(m.text())) avisos.push(m.text());
  });

  await page.goto("/logotipo");
  await expect(page.getByRole("heading", { name: /logotipo del cliente/i })).toBeVisible();
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 200,
    y: 225,
    w: 200,
    h: 150,
    color: "#c81414",
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);

  expect(modelo, "detector-logotipo.onnx se pidió más de una vez").toHaveLength(1);
  expect(fallidas, "descargas del motor abortadas o duplicadas").toEqual([]);
  expect(avisos.length, "WebGPU se preguntó más de una vez").toBeLessThanOrEqual(1);

  /* Segunda carga del mismo equipo: la falta de adaptador ya se sabe. */
  const antes = avisos.length;
  await page.reload();
  await expect(page.getByRole("heading", { name: /logotipo del cliente/i })).toBeVisible();
  await page.waitForTimeout(2000);
  expect(avisos.length, "«No available adapters.» otra vez en la segunda carga").toBe(antes);
});
