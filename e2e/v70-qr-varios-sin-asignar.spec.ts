import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
} from "./entrar";

/* v70 · VARIOS LOGOTIPOS POR EL MISMO QR, Y SUBIR NO ES ASIGNAR
 * (Diego, 2026-10-26).
 *
 * «Cuando subo un nuevo logotipo, SOLO SE SUBE, no se le asigna ninguna
 * posición automática.» «Si le pico "agregar otro logotipo", NO me pida leer
 * otra vez el código QR; que solo me indique que el código QR sigue
 * escuchando.»
 *
 * El «celular» es otra pestaña contra el mismo servidor (como v63): elige TRES
 * imágenes de un jalón. La tablet las recibe todas por la misma sesión; cada
 * una pasa por su «¿Así está bien?» y entra a la bandeja «Sin posición». */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function mandarDesdeElCelular(page: Page, colores: string[]) {
  const codigo = page.getByRole("img", { name: /código para subir el logotipo/i });
  await expect(codigo).toBeVisible();
  const alt = (await codigo.getAttribute("alt"))!;
  const ruta = new URL(alt.slice(alt.indexOf("http"))).pathname;
  const archivos = [];
  for (const [i, color] of colores.entries()) {
    const d = await pngDeLogo(page, {
      ancho: 600,
      alto: 600,
      x: 180,
      y: 200,
      w: 240,
      h: 180,
      color,
    });
    archivos.push({
      name: `logo-${i + 1}.png`,
      mimeType: "image/png",
      buffer: Buffer.from(d.split(",")[1]!, "base64"),
    });
  }
  const cel = await page.context().newPage();
  await cel.goto(ruta);
  await expect(cel.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();
  await cel.locator("input[type=file]").setInputFiles(archivos);
  /* EL CELULAR SÓLO ELIGE LA FOTO (Diego, 2026-12-04): sin ventanita. La
   * pregunta sale en la tablet, una vez, con la primera que llega. */
  await expect(cel.getByTestId("ventanita-de-tratamiento")).toHaveCount(0);
  await expect(
    cel.locator('[data-testid="logotipo-del-cliente"][data-estado="enviado"]'),
  ).toHaveCount(colores.length, { timeout: 60_000 });
  await expect(cel.getByTestId("ventanita-de-tratamiento")).toHaveCount(0);
  await cel.close();
  const pregunta = page.getByTestId("como-usamos-la-imagen");
  await expect(pregunta).toBeVisible({ timeout: 30_000 });
  await pregunta.getByTestId("tratamiento-automatico").click();
  return ruta;
}

async function continuarAlEstudio(page: Page) {
  /* v46 · una tarjeta por logotipo (Diego, 2026-12-01 noche): sin «¿Así está
   * bien?»; lo que llega entra solo y su única pregunta es la tarjeta. */
  await expect(page.getByTestId("confirmar-logo-del-celular")).toHaveCount(0);
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

test("tres logotipos por un QR llegan a la bandeja sin posición; «agregar otro» no pide QR", async ({
  page,
}) => {
  test.setTimeout(480_000);
  await clienteNuevo(page, "CLIENTE QR VARIOS");
  await alCarrito(page, "polo", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.getByRole("button", { name: /Con QR desde su celular/i }).click();
  await expect(page.getByTestId("llega-del-celular")).toBeVisible();
  /* El marco azul abraza sólo al código: no baja a la marca. */
  const marco = (await page.getByTestId("marco-del-qr").boundingBox())!;
  const qr = (await page.getByRole("img", { name: /código para subir/i }).boundingBox())!;
  expect(marco.y + marco.height).toBeLessThan(qr.y + qr.height + 60);

  await mandarDesdeElCelular(page, ["#c0392b", "#1f4fbf", "#1e8449"]);

  /* LOGOTIPOS EN LOTE (DEFINIDO 2026-12-01 noche): las tres llegan juntas a
   * UNA rejilla con un solo [Usar todos] (en la barra única) y [Corregir] por
   * tarjeta; ya no se revisan de una en una con «agregar otro». */
  await expect(page.getByTestId("confirmar-logo-del-celular")).toHaveCount(0);
  const lote = page.getByTestId("lote-de-logotipos");
  await expect(lote).toBeVisible({ timeout: 120_000 });
  await expect(lote.getByTestId("tarjeta-del-lote")).toHaveCount(3, { timeout: 60_000 });
  await expect(lote.getByTestId("lote-corregir")).toHaveCount(3);
  await page.getByTestId("lote-usar-todos").click();
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(3, { timeout: 180_000 });

  /* «Agregar otro» sin nada en la cola: el MISMO código, escuchando. */
  /* v46 (DEFINIDO 2026-12-01 noche): [Usar todos] lleva al estudio con todos en la
   * tira; ahí «agregar otro» es «Subir nuevo bordado» (el mismo
   * `agregarOtroLogotipo`, en un solo lugar). */
  await page.getByTestId("subir-nuevo-bordado").click();
  await expect(page.getByTestId("qr-sigue-escuchando")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  /* Cerrar sin mandar nada: el cajón vacío de «agregar otro» se quita y se
   * regresa al resultado del 3.º, sin una 4.ª pestaña que bloquee. */
  /* Desde el 2026-11-25 «Otra forma de subirlo» vuelve a las tres formas con
   * el código escuchando; apagarlo sin mandar nada es «Cancelar». */
  await page.getByTestId("qr-cancelar").click();
  await expect(page.getByTestId("llega-del-celular")).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  await expect(page.getByText("Todavía sin logotipo")).toHaveCount(0);

  /* A la bandeja: las tres, y NINGUNA con posición. */
  /* v46 · una tarjeta por logotipo: [Usar] lleva directo al estudio. */
  const seguir = botonUsarLogotipo(page).or(page.getByTestId("tarjeta-usar"));
  const hilos = page.getByTestId("hilos-continuar");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const logos = page.getByTestId("logotipo-para-asignar");
  for (let i = 0; i < 4 && !(await logos.first().isVisible()); i++) {
    await expect(siguiente.or(seguir).or(hilos).or(logos.first()).first()).toBeVisible({
      timeout: 15_000,
    });
    if (await seguir.isVisible()) {
      await seguir.click();
      await cruzarLosHilos(page);
    } else if (await hilos.isVisible()) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    } else if (await siguiente.isVisible()) await siguiente.click();
  }
  await expect(logos).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(logos.nth(i)).toHaveAttribute("data-sin-posicion", "si");
});
