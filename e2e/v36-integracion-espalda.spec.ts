import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, aceptarRecodificacionSiAparece } from "./entrar";

/* LA ESPALDA DE LA PRENDA, TODA (Diego, 2026-10-07).
 *
 * «+posiciones» de la fila «Espalda» despliega TODAS las regiones de espalda
 * que el ERP tiene para el tipo de prenda (Polo Caballero, tipo 7: «Cuello
 * espalda», «Espalda alta», «Espalda baja»), cada una con todas sus posiciones
 * exactas (sin el tope de 5). Sin medida en la talla NO bloquea (como el NT):
 * va con nota. Fuente: `erp-posiciones-por-prenda.json` vía
 * `src/lib/erp/posiciones-por-prenda.ts`.
 *
 * Contra dev: `E2E_BASE=http://localhost:8080 npx playwright test e2e/v36-integracion-espalda.spec.ts` */

/* Contra producción con E2E_BASE; si no, el baseURL de la configuración. */
if (process.env["E2E_BASE"]) test.use({ baseURL: process.env["E2E_BASE"] });
test.beforeEach(() => {
  test.slow();
});

async function clavesEnElPedido(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    const r = b?.partidas[0]?.renglones[0];
    return r ? Object.keys(r.elecciones) : [];
  });
}

test("polo: «+posiciones» de la espalda enseña sus regiones del ERP y se elige una", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE ESPALDA POR PRENDA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  /* LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio abre en 4.1 Logotipo y
   * «Dónde va» (4.2) llega tras elegir qué se borda. Un LOGOTIPO de la base,
   * no un texto: con texto la espalda sólo enseña sus posiciones de texto (2) y
   * no hay «Más posiciones…» que desplegar. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();

  /* ola 24-nov: sin botonera. Atrás se ve con la vista «Espalda» y sus
   * posiciones salen del menú del punto verde (clic derecho → top-6 →
   * «Ver todas»), las de todas sus regiones del ERP. */
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  const punto = page.locator('button[data-punto-parte^="Espalda"]').first();
  await expect(punto).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath("espalda-antes.png") });
  await punto.click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  const todas = page.getByTestId("menu-del-punto-ver-todas");
  if (await todas.isVisible()) await todas.click();
  const opciones = menu.getByTestId("menu-del-punto-renglon");
  expect(await opciones.count()).toBeGreaterThan(5);
  await page.screenshot({ path: info.outputPath("espalda-despues.png") });

  /* Elegir una de «Espalda baja» (o la primera) la guarda con su clave del NT
   * y cierra el menú. */
  const enBaja = opciones.filter({ hasText: /BAJ/i });
  const baja = (await enBaja.count()) > 0 ? enBaja : opciones;
  const clave = (await baja.first().getAttribute("data-clave"))!;
  await baja.first().click();
  await expect(menu).toBeHidden();
  await expect.poll(() => clavesEnElPedido(page)).toContain(clave);
  expect(await clavesEnElPedido(page)).toHaveLength(1);
});
