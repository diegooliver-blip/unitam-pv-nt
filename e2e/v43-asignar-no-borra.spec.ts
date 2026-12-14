import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
  tocarPunto,
  botonUsarLogotipo,
  cruzarLosHilos,
} from "./entrar";

/* v43 · ASIGNAR NUNCA BORRA UN LOGOTIPO YA COLOCADO (Diego, 2026-10-15 tarde).
 *
 * Reporte de producción: «me eliminó un logotipo que ya había escogido… al
 * escoger las otras posiciones y seleccionar el logotipo con el que iba a
 * querer asignar, me lo borró». En 4.2 tocar un logotipo y luego una parte es
 * «tal logotipo, en tal posición»; si la parte ya estaba encendida, el toque
 * caía en el interruptor y la APAGABA (`desactivar`): el logotipo se iba.
 * Asignar sólo agrega. Desde la ola 24-nov no hay interruptor: se prueba que
 * tocar la posición ocupada con el logotipo tomado no la borra. */

test.beforeEach(() => {
  test.slow();
});

const tira = (page: Page) => page.getByTestId("subpasos-del-estudio");
const subpaso = (page: Page) => tira(page).locator('[aria-current="step"]');

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  /* v46 · una tarjeta por logotipo: [Usar] lleva directo al estudio. */
  const seguir = botonUsarLogotipo(page).or(page.getByTestId("tarjeta-usar"));
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) {
    await seguir.click();
    await cruzarLosHilos(page);
  }
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(subpaso(page)).toContainText("Estudio de bordado");
}

test("tocar el logotipo y una parte que ya lo lleva no la apaga", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);

  await expect(subpaso(page)).toContainText("Logotipo");
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* Desde el 2026-12-14 el buscador nace en «sólo esta sucursal»: sin ERP (compilación de
   * pruebas) el índice guardado se ve al encender «Todas las sucursales». */
  await page.getByTestId("todas-las-sucursales").click();
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alDondeVa(page);

  /* ola 24-nov: sin interruptores de parte. La posición se asigna tocando el
   * punto verde; el punto ocupado es `posicion-ocupada-en-la-prenda`. */
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const ocupada = (parte: string) =>
    page.locator(`[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte="${parte}"]`);
  const puestas = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
        partidas: { renglones: { elecciones: Record<string, { sinPosicion?: boolean }> }[] }[];
      } | null;
      const el = b?.partidas[0]?.renglones[0]?.elecciones ?? {};
      return Object.values(el).filter((e) => e && !e.sinPosicion).length;
    });
  await expect(logo).toContainText("Sin posición");
  /* Desde el 2026-10-19 el logotipo se queda tomado tras ponerlo y tocarlo otra
   * vez lo suelta: «tomar» sólo toca si no está tomado. */
  const tomar = async () => {
    if ((await logo.getAttribute("data-seleccionado")) !== "si") await logo.click();
  };

  /* Logotipo → punto de Pecho izquierdo: se coloca. */
  await tomar();
  await tocarPunto(page, "Pecho izquierdo");
  await expect(ocupada("Pecho izquierdo")).toHaveCount(1);
  await expect(logo).toContainText(/Pecho izquierdo/i);

  /* Otro punto con el mismo logotipo: se copia. */
  await tomar();
  await tocarPunto(page, "Pecho derecho");
  await expect(ocupada("Pecho derecho")).toHaveCount(1);
  await expect(ocupada("Pecho izquierdo")).toHaveCount(1);
  await expect.poll(puestas).toBe(2);

  /* Volver a tocar el logotipo y la posición que YA lo lleva: no se borra. */
  await tomar();
  await ocupada("Pecho izquierdo").click({ force: true });
  await page.waitForTimeout(400);
  await expect(ocupada("Pecho izquierdo")).toHaveCount(1);
  await expect(ocupada("Pecho derecho")).toHaveCount(1);
  await expect.poll(puestas).toBe(2);
  /* Y el punto libre ya no existe para esa parte: no hay con qué «apagarla». */
  await expect(page.locator('button[data-punto-parte="Pecho izquierdo"]')).toHaveCount(0);
});
