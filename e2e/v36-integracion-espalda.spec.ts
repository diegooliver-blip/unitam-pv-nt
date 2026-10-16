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

  await page.getByTestId("parte-Espalda").click();
  await expect(page.getByTestId("parte-Espalda")).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: info.outputPath("espalda-antes.png") });

  await page.getByTestId("mas-posiciones-Espalda").click();
  const panel = page.getByTestId("espalda-por-region");
  await expect(panel).toBeVisible();
  /* Plegado con top-5 (Diego, 2026-10-15): arriba las 5 más usadas, abajo
   * las demás por región del ERP (sólo las regiones a las que les quedan). */
  const regiones = await panel.getByTestId("region-de-espalda").allInnerTexts();
  for (const r of regiones) expect(["Cuello espalda", "Espalda alta", "Espalda baja"]).toContain(r);
  const opciones = panel.getByTestId("posicion-especifica");
  const enElTop = page.getByTestId("top-posiciones-Espalda").getByTestId("posicion-top");
  expect((await opciones.count()) + (await enElTop.count())).toBeGreaterThan(5);
  await page.screenshot({ path: info.outputPath("espalda-despues.png") });

  /* Elegir una de «Espalda baja» (o, si todas están en el top, una de las
   * demás) la guarda con su clave del NT, cierra el desplegable y la fila
   * sigue encendida. */
  const enBaja = panel
    .getByRole("group", { name: "Espalda baja" })
    .getByTestId("posicion-especifica");
  const baja = (await enBaja.count()) > 0 ? enBaja : opciones;
  const clave = (await baja.first().getAttribute("data-clave"))!;
  await baja.first().click();
  await expect(panel).toBeHidden();
  await expect.poll(() => clavesEnElPedido(page)).toEqual([clave]);
  await expect(page.getByTestId("parte-Espalda")).toHaveAttribute("aria-checked", "true");

  /* «Espalda» es UNA sola fila (Diego, 2026-10-07): ni «Cuello espalda» ni
   * «Espalda baja» aparecen sueltas en «Más partes», y apagar «Espalda» baja
   * del pedido la posición de atrás que se eligió. */
  /* Desde 2026-10-13 bolsa, bajo la bolsa, inferior y puño viven en el
   * «+posiciones» de su pecho o su manga: puede no quedar «Más partes». */
  if (await page.getByTestId("mas-partes").count()) await page.getByTestId("mas-partes").click();
  await expect(page.getByTestId("parte-Cuello-espalda")).toHaveCount(0);
  await expect(page.getByTestId("parte-Espalda-baja")).toHaveCount(0);
  await page.getByTestId("parte-Espalda").click();
  await expect(page.getByTestId("parte-Espalda")).toHaveAttribute("aria-checked", "false");
  /* LOGOTIPO PRIMERO (2026-10-15): el logotipo sigue en el pedido, de vuelta
   * «sin posición» (su clave de trabajo); lo que se comprueba es que la
   * posición de atrás que se eligió ya no está. */
  await expect.poll(() => clavesEnElPedido(page)).not.toContain(clave);
  expect(await clavesEnElPedido(page)).toHaveLength(1);
});
