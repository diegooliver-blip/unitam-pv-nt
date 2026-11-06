import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado } from "./entrar";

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
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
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
  /* La ventanita del celular (Diego, 2026-11-06): se contesta por imagen. */
  await cel.getByTestId(`tratamiento-${tratamiento}`).click();
  await expect(
    cel.getByRole("heading", { name: /enviamos tu logotipo a la tablet/i }),
  ).toBeVisible();
  await cel.close();
}

test("el logo del QR pregunta «¿Así está bien?»; «Subir otro» vuelve al código", async ({
  page,
}, info) => {
  await hastaElCodigo(page);
  await subirDesdeElCelular(page, "#c41e2a");

  const confirmar = page.getByTestId("confirmar-logo-del-celular");
  await expect(confirmar).toBeVisible({ timeout: 30_000 });
  await expect(confirmar.getByRole("heading", { name: "¿Así está bien?" })).toBeVisible();
  await expect(confirmar.getByTestId("logo-del-celular")).toBeVisible();
  /* No se fue solo al estudio. El código sigue montado, oculto, escuchando
   * (Diego, 2026-10-26): no se ve, pero existe. */
  await expect(page.getByTestId("llega-del-celular")).toBeHidden();
  if (CAPTURAS)
    await page.screenshot({ path: `${CAPTURAS}/v63-qr-confirmar-${info.project.name}.png` });

  await confirmar.getByRole("button", { name: "Subir otro logotipo" }).click();
  await expect(page.getByTestId("llega-del-celular")).toBeVisible();
  await expect(confirmar).toHaveCount(0);

  await subirDesdeElCelular(page, "#1c3a7a");
  await expect(confirmar).toBeVisible({ timeout: 30_000 });
  await confirmar.getByRole("button", { name: "Sí, continuar al estudio" }).click();
  await expect(confirmar).toHaveCount(0);
  await expect(page.getByTestId("llega-del-celular")).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  if (CAPTURAS)
    await page.screenshot({ path: `${CAPTURAS}/v63-qr-continuar-${info.project.name}.png` });
});

/* «USARLA ASÍ, COMO LA SUBÍ» (Diego, 2026-11-06): la tablet lo avisa en
 * «¿Así está bien?» y, tras el estudio (que sí corre), el arte es la imagen
 * del cliente tal como llegó (300 × 150), no el recorte. */
test("el logo «tal cual» lo avisa y el resultado usa la imagen del cliente", async ({
  page,
}, info) => {
  await hastaElCodigo(page);
  await subirDesdeElCelular(page, "#c41e2a", "tal-cual");

  const confirmar = page.getByTestId("confirmar-logo-del-celular");
  await expect(confirmar).toBeVisible({ timeout: 30_000 });
  await expect(confirmar.getByTestId("aviso-tal-cual")).toContainText(
    "El cliente pidió usarla tal cual",
  );
  await expect(confirmar.getByTestId("limpiar-de-todos-modos")).toBeVisible();
  if (CAPTURAS)
    await page.screenshot({ path: `${CAPTURAS}/v63-qr-tal-cual-${info.project.name}.png` });
  await confirmar.getByRole("button", { name: "Sí, continuar al estudio" }).click();

  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  const arte = resultado.getByRole("img", { name: "Tu logotipo" });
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
