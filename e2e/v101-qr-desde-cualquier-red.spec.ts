import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  cruzarElMarcado,
  cruzarLosHilos,
  entrar,
  esperarHidratado, pasarTuLogo } from "./entrar";

/* v101 · EL QR DESDE CUALQUIER RED, DE PUNTA A PUNTA (Diego, 2026-12-04).
 *
 * Sólo corre a propósito (`QR_PUBLICO=1`), contra la carpeta del servidor
 * levantada detrás del simulador de IIS:
 *
 *   QR_PUBLICO=1 SOLO=v101 REPRO_URL=http://127.0.0.1:50897 \
 *     npx playwright test -c e2e/v100.config.ts
 *
 * La «tablet» abre el sitio del servidor (red interna). El «celular» es OTRO
 * navegador, sin nada en común con la tablet, que entra por internet a la
 * dirección que trae el código. Lo que sube tiene que aparecer en la tablet, y
 * la pregunta «¿cómo usamos esta imagen?» tiene que salir en la tablet, no en
 * el celular. Manda una imagen de prueba (dos rectángulos) al sitio público. */
test.skip(process.env.QR_PUBLICO !== "1", "sólo con QR_PUBLICO=1 (usa el sitio público)");

test("el celular entra por internet, la imagen llega a la tablet y ahí se pregunta", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  await cruzarElMarcado(page);
  await entrar(page);
  await altaRapida(page, "CLIENTE QR PUBLICO");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.getByTestId("abrir-qr").click();
  const codigo = page.getByRole("img", { name: /código para subir el logotipo/i });
  await expect(codigo).toBeVisible({ timeout: 20_000 });
  const alt = (await codigo.getAttribute("alt"))!;
  const url = alt.slice(alt.indexOf("http")).trim();
  console.log("EL CODIGO LLEVA A", url.replace(/[a-z0-9]{16,32}$/, "<sesion>"));
  /* Ni la IP interna ni localhost: una dirección https pública. */
  expect(url).toMatch(/^https:\/\/[a-z0-9.-]+\/subir\/[a-z0-9]{16,32}$/);
  expect(url).not.toMatch(/172\.16\.|127\.0\.0\.1|localhost|192\.168\./);
  /* Y la pantalla ya no advierte que «sólo funciona en la misma red». */
  const alcance = page.getByTestId("alcance-del-codigo");
  console.log("ALCANCE", (await alcance.count()) ? await alcance.innerText() : "(sin aviso)");

  /* El celular: otro navegador, sin cookies ni almacenamiento de la tablet. */
  const celular = await (
    await browser.newContext({ viewport: { width: 390, height: 844 } })
  ).newPage();
  await celular.goto(url);
  await expect(celular.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible({
    timeout: 30_000,
  });
  /* Por internet la página tarda más en activarse que en local. */
  await esperarHidratado(celular);
  const png = await celular.evaluate(() => {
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
    return c.toDataURL("image/png");
  });
  await celular.locator("input[type=file]").setInputFiles({
    name: "logo-de-prueba.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(
    celular.getByRole("heading", { name: /enviamos tu logotipo a la tablet/i }),
  ).toBeVisible({ timeout: 60_000 });
  /* El celular no pregunta nada. */
  await expect(celular.getByTestId("ventanita-de-tratamiento")).toHaveCount(0);
  await expect(celular.getByRole("button", { name: /limpie y recorte/i })).toHaveCount(0);
  await celular.screenshot({ path: "test-results/v100/7-celular-enviado.png" });

  /* La tablet lo recibe (su servidor lo recoge del sitio público) y PREGUNTA. */
  const inicio = Date.now();
  const pregunta = page.getByTestId("como-usamos-la-imagen");
  await expect(pregunta).toBeVisible({ timeout: 60_000 });
  console.log("LLEGO A LA TABLET EN", Date.now() - inicio, "ms");
  await page.waitForTimeout(700);
  await page.screenshot({ path: "test-results/v100/7-tablet-pregunta.png" });
  await pregunta.getByTestId("tratamiento-automatico").click();
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.screenshot({ path: "test-results/v100/7-tablet-tarjeta.png" });

  /* Y el ERP va en vivo por el mismo sitio (el paquete no perdió «/.»). */
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await page.waitForTimeout(2500);
  const puntos = await page.getByTestId("posicion-libre-en-la-prenda").count();
  const pie = await page.locator("footer, [role=contentinfo]").first().innerText();
  console.log("PUNTOS VERDES", puntos, "· PIE:", pie.replace(/\s+/g, " ").slice(0, 120));
  expect(puntos).toBeGreaterThan(5);
  await page.screenshot({ path: "test-results/v100/7-tablet-estudio.png" });
});
