import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* v45 · EL BUSCADOR ENTIENDE CÓMO SE HABLA EN MOSTRADOR.
 *
 * «uniforme de cocina» no trae ninguna palabra del ERP (FILIPINA, MANDIL,
 * GORRO CHEF): la búsqueda de texto de hoy no encontraba nada. Con el modelo
 * de embeddings del servidor, arriba quedan las prendas de cocina. Y un error
 * de dedo («plaera») se corrige y se dice en pantalla.
 *
 * Requiere el servidor Node (`node .output/server/index.mjs`) con
 * `modelos/embeddings`; en Vercel la búsqueda semántica está apagada. */

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const tarjetas = (page: Page) => page.getByTestId("tarjeta-prenda");

test.beforeEach(() => {
  test.slow();
});

test("«uniforme de cocina» trae filipinas y mandiles arriba", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE BUSQUEDA");
  await buscador(page).fill("uniforme de cocina");
  /* El modelo puede estar terminando de cargar en la primera consulta: se
   * vuelve a teclear hasta que conteste (lo que pasa en mostrador al escribir). */
  await expect(async () => {
    await buscador(page).fill("uniforme de cocin");
    await buscador(page).fill("uniforme de cocina");
    await expect(page.getByTestId("busqueda-entendida")).toContainText(/parecidas/i, {
      timeout: 2000,
    });
  }).toPass({ timeout: 30_000 });
  const primeras = await tarjetas(page).evaluateAll((ts) =>
    ts.slice(0, 5).map((t) => (t as HTMLElement).innerText.replace(/\s+/g, " ")),
  );
  expect(primeras).toHaveLength(5);
  for (const t of primeras) expect(t).toMatch(/FILIPINA|MANDIL|CHEF|CASACA|TURBANTE/i);
});

test("un error de dedo se corrige y se dice: «plaera» busca playera", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE BUSQUEDA");
  await buscador(page).fill("plaera");
  await expect(page.getByTestId("busqueda-entendida")).toContainText(/Buscando\s+playera/i);
  await expect(tarjetas(page).first()).toBeVisible();
  const primera = await tarjetas(page).first().innerText();
  expect(primera).toMatch(/PLAY|Playeras/i);
});
