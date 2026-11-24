import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v44 · OLA 1 · LOTE 3 · El estudio de bordado en vertical y el 4.1.
 *  - R2: en 810×1080 la tira, el punto «Espalda» y «Tamaño y ajustes» se ven
 *    sin desplazar.
 *  - CAP-01: ningún paso de la tira sale cortado.
 *  - CAP-03: «Subir nuevo bordado» en un renglón y fuera de la prenda.
 *  - T-H6: la barra «Siguiente: dónde va» no tapa las tarjetas de origen.
 *  - H15: en 4.1 no se pinta la pastilla de la posición.
 *  - R3: «Listo, seguir» queda a la vista al terminar de procesar. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function alLogotipo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

async function enVista(page: Page, l: Locator): Promise<boolean> {
  const b = await l.boundingBox();
  const v = page.viewportSize()!;
  return !!b && b.y >= 0 && b.y + b.height <= v.height && b.x >= 0 && b.x + b.width <= v.width;
}

async function pasosCortados(page: Page) {
  return page.locator(".estudio-subpasos__paso").evaluateAll((ns) =>
    ns
      .filter(
        (n) =>
          n.scrollWidth > n.clientWidth + 1 ||
          [...n.querySelectorAll(".estudio-subpasos__titulo")].some(
            (t) =>
              /* En el iPad los pasos que no son el actual enseñan sólo su
               * número (ola 24-nov, `estudio-ola24.css`): el título queda
               * oculto a propósito para el lector de pantalla, no cortado. */
              (t as HTMLElement).clientWidth > 1 &&
              (t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1,
          ),
      )
      .map((n) => (n.textContent ?? "").trim()),
  );
}

test("4.1: sin pastilla de posición, tira entera y la barra no tapa las tarjetas", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await alLogotipo(page);
  await page.waitForTimeout(600);

  /* H15: la posición se decide en 4.2. */
  await expect(page.getByTestId("tira-de-posiciones")).toBeHidden();
  /* CAP-01 */
  expect(await pasosCortados(page)).toEqual([]);

  /* T-H6: en horizontal de iPad la barra queda por debajo de las tarjetas. */
  if (info.project.name === "ipad-h-1080x810") {
    const barra = (await page.getByTestId("siguiente-al-tamano").boundingBox())!;
    const tarjetas = page.locator('[data-testid="de-donde-sale"] .tela-burbujas > *');
    const n = await tarjetas.count();
    expect(n).toBeGreaterThanOrEqual(3);
    const tops: number[] = [];
    for (let i = 0; i < n; i++) {
      await tarjetas.nth(i).scrollIntoViewIfNeeded();
      const t = (await tarjetas.nth(i).boundingBox())!;
      const b = (await page.getByTestId("siguiente-al-tamano").boundingBox())!;
      tops.push(Math.round(t.y));
      expect(t.y + t.height, `tarjeta ${i} sobre la barra`).toBeLessThanOrEqual(b.y);
    }
    expect(new Set(tops).size, "tarjetas alineadas arriba").toBe(1);
    expect(barra.height).toBeGreaterThan(0);
  }
});

test("4.1: «Listo, seguir» a la vista al terminar de procesar", async ({ page }) => {
  test.setTimeout(240_000);
  await alLogotipo(page);
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  const seguir = page.getByTestId("resultado-seguir");
  await expect(seguir).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(800);
  expect(await enVista(page, seguir), "«Listo, seguir» en el viewport").toBe(true);
});

test("estudio: tira, Espalda, Tamaño y «Subir nuevo bordado» sin desplazar", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await alLogotipo(page);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);

  expect(await pasosCortados(page), "tira sin truncar").toEqual([]);

  const subir = page.getByTestId("subir-nuevo-bordado");
  if (await subir.count()) {
    const s = (await subir.boundingBox())!;
    const p = (await page.getByTestId("prenda-activa").first().boundingBox())!;
    const cruza =
      s.x < p.x + p.width && s.x + s.width > p.x && s.y < p.y + p.height && s.y + s.height > p.y;
    expect(cruza, "«Subir nuevo bordado» fuera de la prenda").toBe(false);
    const linea = await subir.evaluate((b) => parseFloat(getComputedStyle(b).lineHeight) || 20);
    expect(s.height, "un solo renglón").toBeLessThanOrEqual(Math.max(64, linea * 1.6 + 16));
  }

  if (info.project.name === "ipad-v-810x1080") {
    expect(await enVista(page, page.locator(".estudio-subpasos").first()), "tira").toBe(true);
    expect(
      await enVista(
        page,
        page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]'),
      ),
      "punto Espalda",
    ).toBe(true);
    expect(
      await enVista(page, page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" })),
      "pestaña Tamaño y ajustes",
    ).toBe(true);
  }
});
