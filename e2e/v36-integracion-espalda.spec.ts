import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo } from "./entrar";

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

  await page.getByTestId("parte-Espalda").click();
  await expect(page.getByTestId("parte-Espalda")).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: info.outputPath("espalda-antes.png") });

  await page.getByTestId("mas-posiciones-Espalda").click();
  const panel = page.getByTestId("espalda-por-region");
  await expect(panel).toBeVisible();
  const regiones = panel.getByTestId("region-de-espalda");
  await expect(regiones).toHaveText(["Cuello espalda", "Espalda alta", "Espalda baja"]);
  const opciones = panel.getByTestId("posicion-especifica");
  expect(await opciones.count()).toBeGreaterThan(5);
  await page.screenshot({ path: info.outputPath("espalda-despues.png") });

  /* Elegir la de «Espalda baja» la guarda con su clave del NT, y la fila
   * sigue encendida. */
  const baja = panel
    .getByRole("group", { name: "Espalda baja" })
    .getByTestId("posicion-especifica");
  const clave = (await baja.first().getAttribute("data-clave"))!;
  await baja.first().click();
  await expect(baja.first()).toHaveAttribute("aria-checked", "true");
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
  await expect.poll(() => clavesEnElPedido(page)).toEqual([]);
});
