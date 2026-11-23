import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  elegirLogotipo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
} from "./entrar";

/* v73 · TEXTO CON CLAVE Y LOGOTIPO + TEXTO EN EL MISMO PECHO (Diego, 2026-11-23).
 * El camino de Diego: logotipo en el pecho izquierdo → «+ Texto» → la CLAVE
 * primero (LG007A, nada preseleccionado) → 2 renglones → «arriba del logotipo»
 * en el pecho izquierdo, sin quitar el logotipo → otro texto LG006A en el pecho
 * derecho (LG007A ya no cabe) → el 4.º renglón queda bloqueado → el cobro dice
 * LG007A «12» + LG006A «3». */

const CAPTURAS =
  process.env.CAPTURAS_V73 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad";
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function arteDePrueba(page: Page) {
  const d = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  return {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(d.split(",")[1]!, "base64"),
  };
}

test("logotipo + texto LG007A arriba del logo + LG006A en el pecho derecho, tope de 3", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE TEXTO CON LOGO V73");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByTestId("que-va-en-la-posicion")).toBeVisible({ timeout: 15_000 });
  await elegirLogotipo(page);
  await page.setInputFiles(
    '[data-testid="de-donde-sale"] input[type="file"]',
    await arteDePrueba(page),
  );
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* De regreso al logotipo: ahí vive «+ Texto en el pecho». */
  await page.getByTestId("subpaso-ir-logotipo").click();

  /* 1 · «+ Texto» y la CLAVE primero, sin preseleccionar. */
  const mas = page.getByTestId("agregar-texto");
  await expect(mas).toBeEnabled({ timeout: 15_000 });
  await mas.click();
  const clave = page.getByTestId("clave-del-texto");
  await expect(clave).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("clave-texto-LG006A")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("clave-texto-LG007A")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("clave-texto-LG006A")).toContainText("1 renglón · LG006A");
  await expect(page.getByTestId("clave-texto-LG007A")).toContainText("2 renglones · LG007A");
  await expect(page.getByTestId("texto-completo")).toHaveCount(0);
  await clave.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/pantalla-clave.png` });

  /* 2 · LG007A → exactamente 2 renglones, Texto 1 y Texto 2. */
  await page.getByTestId("clave-texto-LG007A").click();
  await expect(page.getByTestId("renglon-1")).toContainText("Texto 1");
  await expect(page.getByTestId("renglon-2")).toContainText("Texto 2");
  await expect(page.getByTestId("renglon-3")).toHaveCount(0);
  await expect(page.getByTestId("agregar-renglon")).toHaveCount(0);
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await letraYColorDelTexto(page);

  /* 3 · Posición: sólo del pecho, «Pecho izquierdo · arriba del logotipo». */
  const posiciones = page.getByTestId("posicion-del-texto");
  await expect(posiciones.first()).toBeVisible();
  for (const lado of await posiciones.evaluateAll((xs) =>
    xs.map((x) => x.getAttribute("data-lado")),
  ))
    expect(["izquierdo", "derecho"]).toContain(lado);
  const arriba = page.locator(
    '[data-testid="posicion-del-texto"][data-lado="izquierdo"][data-relacion="arriba"]:enabled',
  );
  await arriba.first().click();
  await expect(
    page.locator('[data-testid="posicion-del-texto"][aria-pressed="true"]'),
  ).toContainText("arriba del logotipo");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-ruta", "12");
  await expect(page.getByTestId("renglones-de-la-prenda")).toContainText("2 de 3 renglones");
  /* El logotipo sigue puesto en el pecho izquierdo. */
  await expect(page.getByText("Arte del cliente").first()).toBeVisible();
  await page.getByTestId("donde-va-el-texto").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/pantalla-logo-y-texto.png` });

  /* 4 · Otro texto: LG007A ya no cabe (2 de 3) → LG006A en el pecho derecho. */
  await page.getByTestId("agregar-texto").click();
  await expect(page.getByTestId("clave-del-texto")).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("clave-texto-LG007A")).toBeDisabled();
  await expect(page.getByTestId("clave-texto-LG007A-motivo")).toContainText(
    "Ya van 2 de 3 renglones en esta prenda: sólo cabe 1 renglón más",
  );
  await page.getByTestId("clave-texto-LG006A").click();
  await page.getByTestId("texto-renglon-1").fill("GERENTE");
  await letraYColorDelTexto(page);
  await page
    .locator('[data-testid="posicion-del-texto"][data-lado="derecho"]:enabled')
    .first()
    .click();
  await expect(page.getByTestId("renglon-1")).toContainText("Texto 3");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-clave", "LG006A");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-ruta", "3");

  /* 5 · Tope: 3 de 3, el 4.º renglón no se puede pedir. */
  await expect(page.getByTestId("renglones-de-la-prenda")).toContainText("3 de 3 renglones");
  await expect(page.getByTestId("agregar-texto")).toBeDisabled();
  await expect(page.getByTestId("tope-de-renglones")).toContainText("no cabe otro texto");
  await page.getByTestId("tope-de-renglones").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/pantalla-tope.png` });
});
