import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado, cruzarLosHilos, pasarTuLogo } from "./entrar";

/* EL LOGO DEL QR SE CONFIRMA ANTES DEL ESTUDIO (Diego, 2026-10-23).
 *
 * «Cuando subo un logotipo desde el código QR, automáticamente ya me pasa al
 * estudio de bordado; debería preguntarme si está bien así o si gusto subir
 * otro». Al llegar el logo por el relevo sale «¿Así está bien?» con el logo en
 * grande: «Subir otro logotipo» vuelve al código y «Sí, continuar al estudio»
 * sigue. No es un toque de la cadena legal. Una sola máquina: la tablet y el
 * «celular» son dos pestañas contra el mismo servidor. */

const CAPTURAS = process.env.CAPTURAS;

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function hastaElCodigo(page: Page) {
  await clienteNuevo(page, "CLIENTE QR");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.getByRole("button", { name: /Con QR desde su celular/i }).click();
  await expect(page.getByTestId("llega-del-celular")).toBeVisible();
}

/** Sube un PNG desde «el celular» (otra pestaña) a la sesión del QR que se ve. */
async function subirDesdeElCelular(
  page: Page,
  color: string,
  tratamiento: "automatico" | "tal-cual" = "automatico",
) {
  const codigo = page.getByRole("img", { name: /código para subir el logotipo/i });
  await expect(codigo).toBeVisible();
  const alt = (await codigo.getAttribute("alt"))!;
  const ruta = new URL(alt.slice(alt.indexOf("http"))).pathname;
  const png = await page.evaluate((c) => {
    const k = document.createElement("canvas");
    k.width = 300;
    k.height = 150;
    const x = k.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 300, 150);
    x.fillStyle = c;
    x.font = "bold 90px sans-serif";
    x.fillText("UNI", 40, 110);
    return k.toDataURL("image/png");
  }, color);
  const cel = await page.context().newPage();
  await cel.goto(ruta);
  await expect(cel.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();
  await cel.locator("input[type=file]").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  /* EL CELULAR SÓLO ELIGE LA FOTO (Diego, 2026-12-04): sin ventanita. La
   * pregunta «¿Cómo usamos esta imagen?» sale en la TABLET al llegar. */
  await expect(cel.getByTestId("ventanita-de-tratamiento")).toHaveCount(0);
  await expect(cel.getByRole("heading", { name: /enviamos tu logotipo a la tablet/i })).toBeVisible(
    {
      timeout: 60_000,
    },
  );
  await cel.close();
  const pregunta = page.getByTestId("como-usamos-la-imagen");
  await expect(pregunta).toBeVisible({ timeout: 30_000 });
  await pregunta.getByTestId(`tratamiento-${tratamiento}`).click();
}

/* v46 · UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche) sustituye el
 * «¿Así está bien?» del 2026-10-23: lo que llega del QR entra solo al camino
 * automático y su única pregunta es la tarjeta «Así quedó» ([Usar]/[Corregir]). */
test("el logo del QR llega directo a la tarjeta «Así quedó», sin «¿Así está bien?»", async ({
  page,
}, info) => {
  await hastaElCodigo(page);
  await subirDesdeElCelular(page, "#c41e2a");

  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("confirmar-logo-del-celular")).toHaveCount(0);
  await expect(page.getByTestId("llega-del-celular")).toHaveCount(0);
  if (CAPTURAS)
    await page.screenshot({ path: `${CAPTURAS}/v63-qr-tarjeta-${info.project.name}.png` });
  /* [Usar] vive en la barra única de abajo (DEFINIDO 2026-12-01 noche). */
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await expect(tarjeta).toHaveCount(0);
  await cruzarLosHilos(page);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado", { timeout: 15_000 });
});

/* «USARLA ASÍ, COMO LA SUBÍ» (Diego, 2026-11-06): la tablet lo avisa en
 * «¿Así está bien?» y, tras el estudio (que sí corre), el arte es la imagen
 * del cliente tal como llegó (300 × 150), no el recorte. */
test("el logo «tal cual» llega a la tarjeta con la imagen del cliente", async ({ page }, info) => {
  await hastaElCodigo(page);
  await subirDesdeElCelular(page, "#c41e2a", "tal-cual");

  /* v46 · sin «¿Así está bien?»: la tarjeta enseña el arte del pedido, que
   * con «tal cual» es la imagen del cliente tal como llegó. */
  const resultado = page.getByTestId("tarjeta-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  const arte = resultado.getByTestId("tarjeta-del-logotipo-imagen");
  await expect
    .poll(
      () =>
        arte.evaluate((i: HTMLImageElement) =>
          i.complete ? `${i.naturalWidth}x${i.naturalHeight}` : "",
        ),
      { timeout: 30_000 },
    )
    .toBe("300x150");
  if (CAPTURAS)
    await page.screenshot({
      path: `${CAPTURAS}/v63-qr-tal-cual-resultado-${info.project.name}.png`,
    });
});
