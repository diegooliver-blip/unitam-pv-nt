import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, altaRapida, cruzarElMarcado, entrar, firmarElBordado } from "./entrar";

/* v75 · LA VISTA BORDADA HD (Diego, 2026-11-13: «que todos los logotipos se
 * vean como el render Wilcom del IMSS BIENESTAR»).
 *
 * Un logotipo del cliente (la foto 01 de entrenamiento) en el pecho de una
 * polo. Al generar:
 *  - la prenda enseña la capa HD (`img[data-bordado-hd="si"]`);
 *  - la hoja del pedido y sus 4 vistas, también;
 *  - firmar y DESPUÉS dejar que la capa HD se pinte otra vez (abrir las 4
 *    vistas) no invalida la firma: la huella sale del arte y sus parámetros,
 *    no del bitmap HD que llega tarde (`src/lib/bordado/vista-bordada.ts`).
 * Capturas en VISTA_HD_SALIDA (o `scripts/vista-fiel/salida-hd/`, fuera de git).
 * La foto vive fuera de git: sin ella, se salta y lo dice. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

const RELATIVA = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg";
const FOTO = [resolve(RELATIVA), resolve("../../..", RELATIVA)].find((p) => existsSync(p));
const SALIDA = resolve(process.env["VISTA_HD_SALIDA"] ?? "scripts/vista-fiel/salida-hd");
const HD = 'img[data-bordado-hd="si"]';

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
}

test("el logotipo del cliente se ve bordado HD en la prenda, la hoja y las 4 vistas, y la firma no se cae sola", async ({
  page,
}, info) => {
  test.skip(!FOTO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  mkdirSync(SALIDA, { recursive: true });
  const base = `${SALIDA}/${info.project.name}`;
  await entrar(page);
  await altaRapida(page, "CLIENTE VISTA HD");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("PLCSMLCJ6302C");
  await page.locator("img[src*='/prendas/PLCSMLCJ6302C']").first().click();
  await (await abrirTalla(page, "CH")).fill("2");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();

  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.jpeg",
    mimeType: "image/jpeg",
    buffer: readFileSync(FOTO!),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await alDondeVa(page);

  const logo = page.getByTestId("logotipo-para-asignar").first();
  if ((await logo.getAttribute("data-seleccionado")) !== "si") await logo.click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await expect(page.getByTestId("parte-Pecho-izquierdo")).toHaveAttribute("data-puesta", "si");
  /* PENDIENTE: el estudio (marcas sobre la foto del Editor) todavía no pinta
   * con BordadoCompuesto, así que aquí no hay capa HD; sólo se captura. */
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${base}-1-estudio.png` });

  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const prenda = page.getByTestId("render-de-prenda").first();
  await expect(prenda.locator(HD).first()).toBeVisible({ timeout: 60_000 });
  const res = Number(await prenda.locator(HD).first().getAttribute("data-res"));
  expect(res, "la capa HD se pide a ≥ 2× la pantalla").toBeGreaterThanOrEqual(512);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${base}-2-revisar.png` });

  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  const hoja = page.getByTestId("cierre-prenda").first();
  await expect(hoja).toBeVisible({ timeout: 20_000 });
  await expect(hoja.locator(HD).first()).toBeVisible({ timeout: 30_000 });
  await hoja.screenshot({ path: `${base}-3-hoja.png` });

  await firmarElBordado(page);
  const firmado = page.getByText(/bordado firmado por el cliente/i);

  /* Después de firmar, la capa HD se vuelve a montar (4 vistas) y se espera:
   * la firma tiene que seguir. */
  await hoja.getByTestId("abrir-cuatro-vistas").click();
  const cuatro = page.getByTestId("cuatro-vistas");
  await expect(cuatro.locator(HD).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await cuatro.screenshot({ path: `${base}-4-cuatro-vistas.png` });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(2_000);
  await expect(firmado).toBeVisible();
});
