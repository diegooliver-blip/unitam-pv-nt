import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v42 · EL LOGOTIPO SIN POSICIÓN SOBREVIVE A SALIR DEL ESTUDIO (2026-10-15).
 *
 * El 4.1 guarda el logotipo en la primera posición del ERP marcada como
 * «sin posición» (`Eleccion.sinPosicion`, `src/lib/logo-sin-posicion.ts`).
 * Antes la marca vivía en el estado del Editor: salir del estudio la perdía y
 * el logotipo quedaba en una posición que nadie eligió (e2e v36: «U4»).
 * Aquí: elegir logo en 4.1 → salir del estudio → volver por «Personalizar
 * bordado» → el logo sigue «Sin posición» en 4.2, y el cierre dice que falta. */

test.beforeEach(() => {
  test.slow();
});

const tira = (page: Page) => page.getByTestId("subpasos-del-estudio");
const subpaso = (page: Page) => tira(page).locator('[aria-current="step"]');

/** Del 4.1 con el logotipo elegido, a 4.2 «Dónde va». */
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
  await expect(subpaso(page)).toContainText("Estudio de bordado");
}

test("el logotipo elegido en 4.1 sigue sin posición al volver al estudio", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1: un logotipo de la base. */
  await expect(subpaso(page)).toContainText("Logotipo");
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alDondeVa(page);
  const logos = page.getByTestId("logotipo-para-asignar");
  await expect(logos.first()).toContainText("Sin posición");

  /* Fuera del estudio, sin tocar dónde va: atrás hasta salir. */
  for (let i = 0; i < 4 && (await tira(page).count()) > 0; i++) {
    await page.goBack();
    await page.waitForTimeout(400);
    /* Salir del estudio pregunta (Diego, 2026-10-23); aquí se confirma. */
    const salir = page.getByTestId("alarma-salir-confirmar");
    if (await salir.isVisible()) await salir.click();
  }
  await expect(tira(page)).toHaveCount(0);

  /* De vuelta por «Personalizar bordado». */
  await marcarDesdeElCarrito(page, /POLO/i);
  if (!/Dónde va/.test((await subpaso(page).textContent()) ?? "")) await alDondeVa(page);
  await expect(logos).toHaveCount(1);
  await expect(logos.first()).toContainText("Sin posición");
  /* Desde el 2026-10-23 la restricción no detiene (Diego): «Continuar» no se
   * apaga; al tocarlo el logotipo que espera se coloca solo (v61). */
  await expect(page.getByTestId("continuar-posiciones")).toBeEnabled();

  /* El cierre dice que falta, con el paso que lo arregla. */
  for (let i = 0; i < 4 && (await tira(page).count()) > 0; i++) {
    await page.goBack();
    await page.waitForTimeout(400);
    /* Salir del estudio pregunta (Diego, 2026-10-23); aquí se confirma. */
    const salir = page.getByTestId("alarma-salir-confirmar");
    if (await salir.isVisible()) await salir.click();
  }
  const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
  if (!(await hoja.isVisible())) await page.getByTitle("Ver lo que llevas en el carrito").click();
  /* Pagar no llega al cierre: regresa al estudio, porque el bordado sigue
   * pendiente. El bloqueo del cierre («Falta elegir dónde va el logotipo…,
   * 4.2 Dónde va») lo prueba evals/datos/reglas-logo-sin-posicion.ts. */
  /* UN solo botón (2026-10-15): con el bordado pendiente es «Personalizar el
   * bordado», y si el pendiente no cuenta como «falta definir», «Pagar ahora». */
  await hoja
    .getByTestId("personalizar-el-bordado")
    .or(hoja.getByRole("button", { name: "Pagar ahora" }))
    .first()
    .click();
  await expect(tira(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toHaveCount(0);
});
