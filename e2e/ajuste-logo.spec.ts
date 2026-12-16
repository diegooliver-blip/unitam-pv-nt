import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, logotipoListo } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* DOS PASADAS DEL PIPELINE POR PRUEBA, Y SE DECLARA. El camino automático
 * prepara la foto (placa de 1600×1200) y «AJUSTAR LOGOTIPO» del compilador
 * manual la vuelve a preparar con la posición elegida —otros parámetros, así
 * que el caché de «una sola pasada» (preparar-logotipo.ts) no la ahorra— y la
 * pantalla dice «logotipo ajustado» sólo cuando terminan las dos. Con la
 * regresión repartida en workers, 45 s no alcanzan; ya fallaba así en 1ee56f3.
 * `test.slow()` triplica el reloj y no toca ni una afirmación. */
test.beforeEach(() => {
  test.slow();
});

/* EL CAMINO AUTOMÁTICO VA PRIMERO. Al subir la foto el sistema la prepara
 * solo (estación → resultado); el compilador manual que prueban estos casos
 * se abre con «Corregir algo». */
async function abrirCorreccion(page: Page) {
  await expect(logotipoListo(page)).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Corregir algo" }).click();
}

/* El ajuste del logotipo contra las reglas del ERP, en el navegador.
 *
 * Lo que se demuestra: el mismo arte del mismo cliente NO queda igual ni cuesta
 * igual según dónde se ponga. Y el sistema dice, renglón por renglón, qué le
 * hizo y qué regla lo obligó.
 */

async function pngDePrueba(page: Page) {
  /* Grande a propósito: tiene que salir un arte de más de 11 cm para que la
   * posición de manga —aro de 11— se vea obligada a reducirlo. Con un logo
   * chico cabe en todas partes y no habría nada que demostrar. Misma placa de
   * 1400×1000 que antes, ahora con figura adentro (`logo-de-prueba.ts`): el
   * rectángulo liso lo rechaza la compuerta «¿hay logo?». */
  return pngDeLogo(page, {
    ancho: 1600,
    alto: 1200,
    x: 100,
    y: 100,
    w: 1400,
    h: 1000,
    color: "#c81414",
  });
}

/** Deja el logotipo ajustado y usado, que es cuando existe su medida en cm. */
async function conLogotipoMedido(page: Page) {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
  const d = await pngDePrueba(page);
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(d.split(",")[1]!, "base64"),
  });
  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("PRUEBA DE AJUSTE");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /usar logotipo/i }).click();
  // Usar el corregido abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("ajuste-medidas")).toBeVisible();
}

/** LA MEDIDA FINAL DEL RESUMEN. En la pantalla hay DOS `medida-final` a
 *  propósito y no es un bastidor repetido: la cifra del resumen oscuro
 *  (`ajuste-medidas`, AjusteDelLogotipo.tsx) y el pie «Queda de …» del único
 *  BastidorClaro (`previa-del-aro`), que también usa v36-portal-aro-bordado.
 *  Dicen el mismo número; la prueba lee el del resumen. */
const medidaFinal = (page: Page) => page.getByTestId("ajuste-medidas").getByTestId("medida-final");

test("sin medida no se promete nada", async ({ page }) => {
  await page.goto("/logotipo");
  await expect(page.getByTestId("ajuste-sin-medida")).toContainText(
    /sin medida en centímetros no hay nada que comparar/i,
  );
});

test("el ajuste dice el máximo de la posición, la medida final, el tamaño y el precio", async ({
  page,
}) => {
  await conLogotipoMedido(page);
  await expect(page.getByTestId("maximo-aplicado")).not.toBeEmpty();
  await expect(medidaFinal(page)).toContainText(/cm/);
  await expect(page.getByTestId("tamano-resuelto")).toContainText(/Chico|Mediano|Grande/);
  await expect(page.getByTestId("precio-resuelto")).toContainText(/\$/);
});

test("el sistema explica cada cosa que le hizo al logotipo, con su regla", async ({ page }) => {
  await conLogotipoMedido(page);
  const cambios = page.getByTestId("cambios-del-ajuste").locator("li");
  expect(await cambios.count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("cambios-del-ajuste")).toContainText(
    /Quedó (Chico|Mediano|Grande)/,
  );
  await expect(page.getByTestId("cambios-del-ajuste")).toContainText(/Se cobra \$/);
  /* La instrucción literal que recibe producción viaja con el ajuste. */
  await expect(page.getByTestId("especificacion-posicion")).not.toBeEmpty();
});

test("cambiar de POSICIÓN cambia lo que se le hace al mismo arte", async ({ page }) => {
  await conLogotipoMedido(page);

  /* El pico del cuello admite 2 cm; la espalda centrada, 27. El mismo arte del
   * mismo cliente no puede quedar igual en los dos sitios.
   *
   * La diferencia de PRECIO no se comprueba aquí y sí en
   * `evals/datos/reglas-v33-ajuste.ts`: el compilador entrega el arte ya
   * escalado a la medida del ERP —alrededor de 9 cm—, y a esa medida las dos
   * posiciones caen en el mismo tamaño de catálogo. La prueba del precio
   * necesita recorrer las 547 combinaciones, no una pantalla. */
  await page.getByTestId("elegir-posicion").selectOption("08032U"); // pico del cuello, 2 cm
  const enElCuello = await medidaFinal(page).innerText();
  await expect(page.getByTestId("maximo-aplicado")).toContainText("2.0");
  await expect(page.getByTestId("cambio-reducido-para-caber")).toBeVisible();

  await page.getByTestId("elegir-posicion").selectOption("080198"); // espalda, 27 cm
  const enLaEspalda = await medidaFinal(page).innerText();
  await expect(page.getByTestId("maximo-aplicado")).toContainText("27.0");
  /* Desde el aro de la posición (2026-12-15) el arte se lleva a la medida más
   * grande que cabe: en la espalda ya no «cabía tal cual», se ajusta al máximo
   * de 27 cm. Lo que se afirma sigue igual: el máximo aplicado es el de ESTA
   * posición y el resultado no es el del cuello. */
  await expect(page.getByTestId("cambio-reducido-para-caber")).toContainText("27.0");
  await expect(page.getByTestId("cambio-reducido-para-caber")).not.toContainText("Alto 2.0 cm");

  expect(enElCuello).not.toBe(enLaEspalda);
});

test("cambiar de TALLA cambia el ajuste donde el ERP lo tabula distinto", async ({ page }) => {
  await conLogotipoMedido(page);
  /* 0803CV es la única posición del catálogo cuyo aro cambia con la talla:
   * 11 cm en todas menos 3L, que usa 13. */
  await page.getByTestId("elegir-posicion").selectOption("0803CV");
  await page.getByTestId("elegir-talla").selectOption("0L");
  await expect(page.getByTestId("maximo-aplicado")).toContainText("11.0");
  await page.getByTestId("elegir-talla").selectOption("3L");
  await expect(page.getByTestId("maximo-aplicado")).toContainText("13.0");
  await expect(page.getByTestId("cambios-del-ajuste")).toContainText(
    /máximo que se aplicó es el de la talla 3L/i,
  );
});

test("la comparación enseña el mismo arte en varias posiciones, con su precio", async ({
  page,
}) => {
  await conLogotipoMedido(page);
  const filas = page.getByTestId("comparacion-posiciones").locator("tbody tr");
  expect(await filas.count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("comparacion-08014C")).toContainText("$");
  await expect(page.getByTestId("comparacion-080198")).toContainText("$");
});

test("lo que se ajustó llega a la ficha y se imprime con su máximo y su aro", async ({ page }) => {
  await conLogotipoMedido(page);
  await page.getByTestId("elegir-posicion").selectOption("08014C");
  const ficha = page.getByTestId("ficha-logotipo");
  await expect(ficha).toContainText(/Diámetro 11.0 cm \(aro\)/);
  await expect(ficha).toContainText(/talla 0L/);
  await expect(ficha).toContainText("LG001A");
});

test("la cobertura de la matriz se declara: 5897 posiciones de 114 tipos de prenda", async ({
  page,
}) => {
  /* Antes «131 posiciones / 868 combinaciones / un solo tipo de prenda» (el
   * catálogo de muestra). Desde el primer volcado real del ERP (7f0a555) la
   * cifra sale de datos-reales/derivados/matriz-posiciones.json → cobertura:
   * 5782 posiciones, 53466 combinaciones posición × talla, 113 tipos de prenda.
   * Desde la calibración por clave (4e1a30e1, 18-nov) el volcado trae 5830
   * posiciones y 53862 combinaciones; con las medidas al día del aro del NT
   * (5579d9b5, 15-dic), 5897 posiciones y 56175 combinaciones.
   * La intención no cambia: la pantalla declara cuánto cubre y que hay pendientes. */
  await page.goto("/logotipo");
  await expect(page.getByTestId("cobertura-matriz")).toContainText(/5897 posiciones/);
  await expect(page.getByTestId("cobertura-matriz")).toContainText(/56175 combinaciones/);
  await expect(page.getByTestId("cobertura-matriz")).toContainText(/siguen pendientes/);
});
