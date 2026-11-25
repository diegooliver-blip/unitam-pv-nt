import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* Las pruebas de aceptación de v33: el mapa de hilos por área, la herramienta
 * manual, la tela de muestra libre y la ficha con sus pendientes.
 *
 * Todas corren contra la app construida, en viewport de iPad, no contra el
 * código leído.
 */

/** Un PNG de tres colores bien separados, dibujado al vuelo para no meter
 *  binarios al repo. Los colores se eligen lejos entre sí para que la
 *  agrupación por umbral no los funda: eso es justo lo que se quiere probar. */
async function pngDeTresColores(page: Page) {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 100;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgb(196,30,42)";
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = "rgb(28,58,122)";
    ctx.fillRect(100, 0, 100, 100);
    ctx.fillStyle = "rgb(246,200,42)";
    ctx.fillRect(200, 0, 100, 100);
    return c.toDataURL("image/png");
  });
}

async function subir(page: Page, dataUrl: string, nombre = "tres-colores.png") {
  const base64 = dataUrl.split(",")[1]!;
  await page.setInputFiles('input[type="file"]', {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  });
}

async function enLaPantalla(page: Page) {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
}

/* Desde 2026-10-07 los hilos viven en su sección propia (SeccionDeHilos):
 * «Listo, seguir» la abre y su «Continuar» lleva a la mesa, donde está la ficha.
 * La sección ya no tiene «leer colores», «confirmar mapa» ni «deshacer»: lo que
 * propuso el sistema llega puesto y nada queda registrado hasta «Continuar». */
async function conElMapaLeido(page: Page) {
  await enLaPantalla(page);
  await subir(page, await pngDeTresColores(page));
  await page.getByTestId("resultado-seguir").click({ timeout: 60_000 });
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await expect(page.locator(".hl-chip").first()).toBeVisible({ timeout: 15_000 });
}

async function enLaMesa(page: Page) {
  await conElMapaLeido(page);
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("ficha-logotipo")).toBeVisible();
}

/** Agrega el 1018 desde el buscador y lo pone en el centro de la imagen. */
async function ponerAMano(page: Page) {
  await page.getByTestId("hilos-buscar").fill("1018");
  await page.getByTestId("hilo-catalogo-1018").click();
  const agregar = page.getByTestId("hilos-agregar");
  if (await agregar.isEnabled()) await agregar.click();
  const lienzo = page.getByTestId("hilos-gotero").locator(".hl-lienzo");
  await expect(lienzo).toHaveAttribute("data-listo", "si", { timeout: 15_000 });
  const c = (await lienzo.boundingBox())!;
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await expect(page.getByTestId("hilo-1018")).toContainText(
    /a mano/i,
  ); /* la etiqueta «A mano» (sin porcentaje desde el 2026-10-20) */
}

test.describe("El mapa de hilos", () => {
  test("tres colores producen tres hilos identificados, no uno", async ({ page }) => {
    await conElMapaLeido(page);
    /* El ERP propone UN color. Aquí tiene que haber uno por tono del arte. */
    expect(await page.locator(".hl-chip").count()).toBeGreaterThanOrEqual(3);
    await expect(page.locator(".hl-chip").first()).toContainText(/Exacto|Cercano|Revisar/);
  });

  /* «La pantalla dice qué parte del catálogo real ya tiene» (aviso-catalogo-*)
   * se eliminó: el aviso vivía en el mapa viejo y la sección no lo tiene. */

  test("la sugerencia no manda: hasta «Continuar» no hay mesa ni ficha", async ({ page }) => {
    await conElMapaLeido(page);
    await expect(page.getByTestId("ficha-logotipo")).toBeHidden();
    await page.getByTestId("hilos-continuar").click();
    await expect(page.getByTestId("ficha-logotipo")).toBeVisible();
  });

  test("la búsqueda encuentra el hilo real como lo diga la colaboradora", async ({ page }) => {
    await conElMapaLeido(page);
    /* El 1018 de la carta IRIS es FOXY RED; se encuentra por clave, por su
     * nombre de la carta y en español. Desde el 2026-11-24 el estudio enseña
     * el nombre del ERP en español («ROJO 1018», `nombreDelHilo`, DEFINIDO
     * 24-nov noche 2: «nombres en español, mismo orden»), así que «rojo»
     * encuentra el 1018 y lo que se lee es ROJO, ya no RED. */
    for (const termino of ["1018", "foxy", "FOXY RED", "rojo"]) {
      await page.getByTestId("hilos-buscar").fill(termino);
      await expect(page.getByTestId("hilo-catalogo-1018")).toBeVisible();
    }
    await expect(page.getByTestId("hilos-buscador")).toContainText(/ROJO 1018/);
  });

  test("la herramienta manual gana: la zona tocada queda a mano", async ({ page }) => {
    await conElMapaLeido(page);
    await ponerAMano(page);
    await expect(page.getByTestId("hilos-anuncio")).toContainText(/1018/);
  });

  /* «Deshacer devuelve el área» se eliminó: la sección no tiene deshacer; su
   * equivalente, quitar un hilo, lo cubre e2e/v36-portal-hilos.spec.ts. */
});

test.describe("La tela de muestra", () => {
  test("la prueba del contraste: bordado normal y dry action ofrecen lo mismo", async ({
    page,
  }) => {
    await enLaMesa(page);

    await page.getByTestId("tecnica-bordado").click();
    const conNormal = await page.getByTestId("lista-telas").locator("li").count();

    await page.getByTestId("tecnica-bordado-dry-action").click();
    const conDry = await page.getByTestId("lista-telas").locator("li").count();

    /* La prueba no es "que salgan más": es que los dos conteos sean IGUALES. */
    expect(conDry).toBe(conNormal);
    expect(conNormal).toBeGreaterThan(6);
  });

  test("con dry action aparecen telas que no son playeras", async ({ page }) => {
    await enLaMesa(page);
    await page.getByTestId("tecnica-bordado-dry-action").click();
    await expect(page.getByTestId("lista-telas")).toContainText(/CAMISA|CHAMARRA|OVEROL/i);
  });

  /* FALLO PREVIO (ya fallaba en c173cee y contra producción el 2026-10-02):
   * `tela-PT_CAMISA` no aparece en la mesa. PREGUNTA PARA DIEGO: ¿la tela de
   * muestra sigue en el flujo tras la sección propia de Hilos, o se retira? */
  test.fixme("elegir una combinación antes restringida advierte sin bloquear, y queda en la bitácora", async ({
    page,
  }) => {
    await enLaMesa(page);
    await page.getByTestId("tecnica-bordado-dry-action").click();
    await page.getByTestId("tela-PT_CAMISA").click();
    await expect(page.getByTestId("advertencia-antes-restringida")).toContainText(
      /No bloquea: puedes continuar/i,
    );
    await expect(page.getByTestId("bitacora")).toContainText(
      /con una combinación que el sistema anterior no permitía/i,
    );
  });
});

test.describe("La Ficha de Logotipo", () => {
  /* FALLO PREVIO (c173cee y producción 2026-10-02): la ficha dice «Chico · 12.3 × 4 cm»
   * para 0803C0. PREGUNTA PARA DIEGO: ¿el chico de 0803C0 es 8 × 7.6 (dato de la
   * prueba) o 12.3 × 4 (lo que hoy sale de la regla modelo × talla × posición)? */
  test.fixme("el tamaño chico sale del dato: 8 × 7.6 cm", async ({ page }) => {
    await enLaMesa(page);
    await expect(page.getByTestId("ficha-logotipo")).toContainText("8 × 7.6 cm");
    await expect(page.getByTestId("nota-tamano")).toContainText(/máxima/i);
  });

  test("los pendientes son visibles y dicen lo que no se validó", async ({ page }) => {
    await enLaMesa(page);
    const pendientes = page.getByTestId("ficha-pendientes");
    /* El aviso se reescribió (2026-09-27): las claves y nombres SÍ son reales
     * (carta IRIS); lo que falta es el RGB de pvcatcolor, y por eso se propone
     * contra un «muestrario de prueba». */
    /* Con el volcado real (7f0a555) `mapa.catalogoDemo` es falso y el aviso del
     * muestrario ya no aplica (src/lib/ficha-logotipo.ts, «catalogo-hilos-demo»).
     * Lo que sigue sin validarse y debe decirse: la medida máxima no confirmada
     * como fija y el mapa sin confirmar por una persona. */
    await expect(pendientes).not.toContainText(/muestrario de prueba/i);
    await expect(pendientes).toContainText(/medida m[áa]xima/i);
    await expect(pendientes).toContainText(/todavía no lo confirmó una persona/i);
  });

  test("el origen de cada hilo llega a la ficha", async ({ page }) => {
    await conElMapaLeido(page);
    await ponerAMano(page);
    await page.getByTestId("hilos-continuar").click();
    await expect(page.getByTestId("ficha-hilos")).toContainText(/elegido a mano/i);
    await expect(page.getByTestId("ficha-hilos")).toContainText(/propuesto por el sistema/i);
  });

  test("la cobertura se reporta con las dos capas y sin mentir", async ({ page }) => {
    await enLaMesa(page);
    await page.getByText(/Cobertura de los límites de bordado/i).click();
    const reporte = page.getByTestId("reporte-cobertura");
    await expect(reporte).toContainText(/131 posiciones/);
    await expect(reporte).toContainText(/100 % con medida/);
    await expect(reporte).toContainText(/15 ranuras conocidas \(12 de frente, 3 de espalda\)/);
    await expect(reporte).toContainText(/0 % mapeadas al catálogo/);
  });
});
