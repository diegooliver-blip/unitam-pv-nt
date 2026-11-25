import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* LA SECCIÓN DE HILOS (Diego, 2026-10-07).
 *
 * Por el camino real de /logotipo: subir → resultado → «Listo, seguir» abre la
 * sección. Ahí: el gotero enseña la lupa al pasar, un toque pone el hilo activo
 * en la zona, el buscador agrega «rojo», quitar quita y el 13.º hilo no entra
 * (tope de 12 del ERP, `reglas-hilos.ts`). Se cuentan los toques. */

async function subir(page: Page, dataUrl: string) {
  /* No depende del QR (sesión de relevo): basta el campo de archivo. */
  await expect(page.locator('input[type="file"]').first()).toBeAttached();
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
}

/* La tablet de mostrador: 1180×820 (iPad Air horizontal). */
test.use({ viewport: { width: 1180, height: 820 } });

const cuenta = async (page: Page) =>
  Number(((await page.getByTestId("hilos-contador").textContent()) ?? "0/").split("/")[0]);

test("la sección de hilos: lupa, toque, buscar, quitar y tope de 12", async ({ page }) => {
  test.setTimeout(150_000);
  let toques = 0;
  await page.goto("/logotipo");
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await subir(page, png);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  // El resultado ya no enseña hilos.
  await expect(page.getByTestId("aviso-hilos")).toHaveCount(0);

  await page.getByTestId("resultado-seguir").click();
  toques += 1;
  const s = page.getByTestId("seccion-hilos");
  await expect(s).toBeVisible();
  const lienzo = page.getByTestId("hilos-gotero").locator(".hl-lienzo");
  await expect(lienzo).toHaveAttribute("data-listo", "si", { timeout: 15_000 });
  await page.screenshot({ path: "test-results/hilos/1-al-entrar.png" });

  // 1 · Pasar el cursor enseña la lupa; se busca un punto que caiga en una zona.
  const caja = (await lienzo.boundingBox())!;
  const lupa = page.getByTestId("hilos-lupa");
  let punto: { x: number; y: number } | null = null;
  /* El punto se guarda en fracciones del lienzo: al agregar un hilo la ficha
   * crece (avisos, meta) y el lienzo se mueve. */
  let frac: { fx: number; fy: number } | null = null;
  for (let fy = 0.3; fy <= 0.7 && !punto; fy += 0.05) {
    for (let fx = 0.3; fx <= 0.7 && !punto; fx += 0.05) {
      const p = { x: caja.x + caja.width * fx, y: caja.y + caja.height * fy };
      await page.mouse.move(p.x, p.y);
      await expect(lupa).toHaveAttribute("data-visible", "si");
      if (/^Zona/.test((await lupa.locator(".hl-lupa__zona").textContent()) ?? "")) {
        punto = p;
        frac = { fx, fy };
      }
    }
  }
  expect(punto, "algún punto del logotipo cae en una zona").not.toBeNull();
  await page.screenshot({ path: "test-results/hilos/2-lupa.png" });

  // 2 · Buscar «rojo» y agregarlo: queda activo.
  const antes = await cuenta(page);
  await page.getByTestId("hilos-buscar").fill("rojo");
  const primera = page.getByTestId("hilos-buscador").getByRole("option").first();
  await expect(primera).toBeVisible();
  const clave = (await primera.getAttribute("data-testid"))!.replace("hilo-catalogo-", "");
  await primera.click();
  toques += 1;
  await page.getByTestId("hilos-agregar").click();
  toques += 1;
  await expect(page.getByTestId(`hilo-${clave}`)).toBeVisible();
  expect(await cuenta(page)).toBe(antes + 1);
  await expect(page.getByTestId("hilos-activo")).toContainText(clave);

  // 3 · Un toque en la zona le pone el hilo activo.
  await lienzo.scrollIntoViewIfNeeded();
  const ahora = (await lienzo.boundingBox())!;
  await page.mouse.click(ahora.x + ahora.width * frac!.fx, ahora.y + ahora.height * frac!.fy);
  toques += 1;
  await expect(page.getByTestId("hilos-anuncio")).toContainText(`Zona puesta con ${clave}`);
  /* La ficha ya no dice «N % del logotipo»: el estudio de hilos sencillo y
   * formal (DEFINIDO 2026-10-20, tercera vuelta) quitó «los porcentajes por
   * hilo»; queda muestra, clave, nombre y nivel. La zona tocada queda A mano. */
  await expect(page.getByTestId(`hilo-${clave}`)).toHaveAttribute("data-nivel", "mano");
  await expect(page.getByTestId(`hilo-${clave}`)).toContainText("A mano");
  await page.screenshot({ path: "test-results/hilos/3-asignado.png" });

  // 4 · Quitar quita (la zona queda sin hilo, a la vista).
  const conRojo = await cuenta(page);
  await page.getByTestId(`quitar-${clave}`).click();
  /* Quitar un hilo pregunta antes (c318b91, «Confirmar antes de borrar»). */
  await page.getByRole("button", { name: "Quitar el hilo" }).click();
  toques += 1;
  await expect(page.getByTestId(`hilo-${clave}`)).toHaveCount(0);
  expect(await cuenta(page)).toBe(conRojo - 1);
  await expect(page.getByTestId("hilos-huerfanas")).toBeVisible();

  // 5 · Llenar hasta 12 y el 13.º no entra.
  await page.getByTestId("hilos-buscar").fill("");
  const opciones = page.getByTestId("hilos-buscador").getByRole("option");
  let i = 0;
  while ((await cuenta(page)) < 12 && i < 48) {
    await opciones.nth(i).click();
    const agregar = page.getByTestId("hilos-agregar");
    if (await agregar.isEnabled()) await agregar.click();
    i += 1;
  }
  expect(await cuenta(page)).toBe(12);
  await expect(page.getByTestId("hilos-contador")).toHaveAttribute("data-lleno", "si");
  // El siguiente que no está en el mapa: agregar deshabilitado con el motivo.
  for (; i < 48; i += 1) {
    const o = opciones.nth(i);
    if (/Ya está/.test((await o.textContent()) ?? "")) continue;
    await o.click();
    break;
  }
  await expect(page.getByTestId("hilos-agregar")).toBeDisabled();
  await expect(page.getByTestId("hilos-motivo")).toBeVisible();
  expect(await cuenta(page)).toBe(12);
  await page.screenshot({ path: "test-results/hilos/4-tope-12.png" });

  // Blancos de toque.
  const q = await page.locator(".hl-chip__quitar").first().boundingBox();
  expect(q!.width).toBeGreaterThanOrEqual(44);
  expect(q!.height).toBeGreaterThanOrEqual(44);
  console.log(`Toques del camino lupa→agregar→asignar→quitar: ${toques}`);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
