import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  altaRapida,
  cruzarElMarcado,
  entrar,
  firmarElBordado,
  botonUsarLogotipo,
  logotipoListo,
  elegirAlSoltar,
} from "./entrar";

/* v75 · LA VISTA BORDADA HD (Diego, 2026-11-13: «que todos los logotipos se
 * vean como el render Wilcom del IMSS BIENESTAR»).
 *
 * Dos orígenes del arte, el mismo recorrido estudio → revisar → firmar →
 * 4 vistas → hoja:
 *  - un logotipo del CLIENTE (`evals/logos-de-prueba/01-recorte.png`, en git);
 *  - un logotipo «del NT» SIMULADO: el blob de logotipos del NT se sirve con
 *    `page.route` desde ese mismo PNG (sin red ni datos de clientes).
 * En cada paso se fija `img[data-bordado-hd="si"]`: en el ESTUDIO (las marcas
 * del Editor sobre la foto), en revisar, en la hoja y en las 4 vistas. Y que
 * la firma NO se invalida sola: la huella sale del arte y sus parámetros, no
 * del bitmap HD que llega tarde (`src/lib/bordado/vista-bordada.ts`).
 * Capturas en VISTA_HD_SALIDA (o `scripts/vista-fiel/salida-hd/`, fuera de git). */

test.beforeEach(({ page }) => cruzarElMarcado(page));

const PNG = readFileSync(resolve("evals/logos-de-prueba/01-recorte.png"));
const SALIDA = resolve(process.env["VISTA_HD_SALIDA"] ?? "scripts/vista-fiel/salida-hd");
const HD = 'img[data-bordado-hd="si"]';
const MARCAS =
  '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]';

/** El arte de los logotipos del NT, simulado con el PNG de prueba. */
async function simularArteDelNT(page: Page) {
  const servir = (r: Route) =>
    r.fulfill({
      status: 200,
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*" },
      body: PNG,
    });
  await page.route("**/unitamblobcontaineraz/**", servir);
  await page.route("**/erp/logotipos/*/imagen*", servir);
}

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 30_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
  if (await seguir.isVisible()) {
    await seguir.click();
    const hayHilos = await hilos
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hayHilos) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    }
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
}

async function hastaElEstudio(page: Page, origen: "cliente" | "nt", nombre: string) {
  await simularArteDelNT(page);
  await entrar(page);
  await altaRapida(page, nombre);
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("PLCSMLCJ6302C");
  await page.locator("img[src*='/prendas/PLCSMLCJ6302C']").first().click();
  await (await abrirTalla(page, "CH")).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  if (origen === "cliente") {
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
      name: "logo.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  } else {
    await page.getByTestId("ver-indice").click();
    await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
    await page
      .locator('[data-testid="de-donde-sale"] ul button')
      .first()
      .click({ timeout: 15_000 });
    await aceptarRecodificacionSiAparece(page);
  }
  await alDondeVa(page);
  const logo = page.getByTestId("logotipo-para-asignar").first();
  if (await logo.isVisible().catch(() => false)) {
    if ((await logo.getAttribute("data-seleccionado")) !== "si") await logo.click();
    const parte = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
    if ((await parte.getAttribute("data-puesta")) == null) {
      await parte.click();
      /* Tocar el punto pregunta la posición exacta (2026-12-04): la más usada. */
      await elegirAlSoltar(page, null);
    }
    await expect(parte).toHaveAttribute("data-puesta", /.+/);
  }
}

for (const origen of ["cliente", "nt"] as const)
  test(`logotipo del ${origen}: HD en estudio, revisar, 4 vistas y hoja; la firma no se cae sola`, async ({
    page,
  }, info) => {
    test.setTimeout(300_000);
    mkdirSync(SALIDA, { recursive: true });
    const base = `${SALIDA}/${info.project.name}-${origen}`;
    await hastaElEstudio(page, origen, `CLIENTE VISTA HD ${origen.toUpperCase()}`);

    /* EL ESTUDIO: la marca sobre la foto de la prenda ya es HD. */
    const marcaHD = page.locator(MARCAS).locator(HD).first();
    await expect(marcaHD).toBeAttached({ timeout: 60_000 });
    expect(Number(await marcaHD.getAttribute("data-res"))).toBeGreaterThanOrEqual(512);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${base}-1-estudio.png` });

    await page.getByTestId("continuar-posiciones").click();
    await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
    const prenda = page.getByTestId("render-de-prenda").first();
    await expect(prenda.locator(HD).first()).toBeVisible({ timeout: 60_000 });
    const res = Number(await prenda.locator(HD).first().getAttribute("data-res"));
    expect(res, "la capa HD se pide a ≥ 2× la pantalla").toBeGreaterThanOrEqual(512);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${base}-2-revisar.png` });

    await page.getByRole("button", { name: /Revisar y firmar/i }).click();
    const hoja = page.getByTestId("cierre-prenda").first();
    await expect(hoja).toBeVisible({ timeout: 20_000 });
    await expect(hoja.locator(HD).first()).toBeVisible({ timeout: 30_000 });

    /* LAS 4 VISTAS, en la hoja (su botón vive ahí, no en la firma). */
    await page.getByTestId("abrir-cuatro-vistas").first().click();
    const cuatro = page.getByTestId("cuatro-vistas");
    await expect(cuatro.locator(HD).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
    await cuatro.screenshot({ path: `${base}-3-cuatro-vistas.png` });
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(cuatro).toHaveCount(0);

    /* LA FIRMA NO SE CAE SOLA: firmada, la capa HD sigue pintando y se espera. */
    await firmarElBordado(page);
    const firmado = page.getByText(/bordado firmado por el cliente/i);
    await expect(firmado).toBeVisible();
    await page.waitForTimeout(3_000);
    await expect(firmado).toBeVisible();
    await expect(page.getByText(/firma registrada/i)).toBeVisible();
    await page.screenshot({ path: `${base}-4-firmado.png` });
  });

/* LA CAPTURA PARA JUZGAR CON LOS OJOS (densidad 2): el estudio y la lente con
 * el logotipo del NT simulado. Sólo en el proyecto de 1920. */
test.describe("captura a densidad 2", () => {
  test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  test("estudio y lente en HD", async ({ page }, info) => {
    test.skip(info.project.name !== "horizontal-1920x1080", "sólo una vez");
    test.setTimeout(300_000);
    mkdirSync(SALIDA, { recursive: true });
    const base = `${SALIDA}/dpr2`;
    await hastaElEstudio(page, "nt", "CLIENTE VISTA HD DPR2");
    const marcaHD = page.locator(MARCAS).locator(HD).first();
    await expect(marcaHD).toBeAttached({ timeout: 60_000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${base}-estudio.png` });
    const bb = (await marcaHD.boundingBox())!;
    const m = 0.3 * Math.max(bb.width, bb.height);
    await page.screenshot({
      path: `${base}-estudio-cerca.png`,
      clip: { x: bb.x - m, y: bb.y - m, width: bb.width + 2 * m, height: bb.height + 2 * m },
    });
    console.log(
      `estudio: HD ${await marcaHD.getAttribute("data-res")} px, ${await marcaHD.getAttribute("data-camino")}`,
    );

    await page.getByTestId("continuar-posiciones").click();
    await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
    const prenda = page.getByTestId("render-de-prenda").first();
    await expect(prenda.locator(HD).first()).toBeVisible({ timeout: 60_000 });
    /* El primer botón de la tarjeta es ahora «Eliminar … del pedido»: se toca
     * el que abre las 4 vistas, por su nombre (2026-12-15). */
    await prenda.getByRole("button", { name: /en 4 vistas/i }).click();
    const visor = page.getByTestId("visor-de-vistas");
    const enVisor = visor.locator(`.visor-vistas__capa ${HD}`).first();
    await expect(enVisor).toBeVisible({ timeout: 30_000 });
    const b0 = (await enVisor.boundingBox())!;
    await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2, { steps: 4 });
    const lupa = visor.getByTestId("lupa-del-visor");
    await expect(lupa).toBeVisible();
    await expect(lupa.locator(HD).first()).toBeAttached({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await lupa.screenshot({ path: `${base}-lente.png` });
    console.log(`lente: HD ${await lupa.locator(HD).first().getAttribute("data-res")} px`);
  });
});
