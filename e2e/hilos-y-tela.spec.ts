import { expect, test, type Page } from "@playwright/test";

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

async function conElMapaLeido(page: Page) {
  await enLaPantalla(page);
  await subir(page, await pngDeTresColores(page));
  // Rediseño: la lectura de colores vive en la mesa de trabajo, tras «Listo, seguir».
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("leer-colores").click();
  await expect(page.getByTestId("areas").locator("li")).not.toHaveCount(0);
}

test.describe("El mapa de hilos", () => {
  test("tres colores producen tres sugerencias, no una, cada una con clave y confianza", async ({
    page,
  }) => {
    await conElMapaLeido(page);
    const areas = page.getByTestId("areas").locator("li");
    /* El ERP propone UN color. Aquí tiene que haber uno por tono del arte. */
    expect(await areas.count()).toBeGreaterThanOrEqual(3);
    await expect(areas.first()).toContainText(/confianza (alta|media|baja)/);
    await expect(page.getByTestId("mapa-de-hilos")).toContainText(/1018|1026|1071/);
  });

  test("la pantalla dice qué parte del catálogo real ya tiene y cuál no", async ({ page }) => {
    await enLaPantalla(page);
    /* Desde que entró la carta IRIS hay dos verdades distintas y la pantalla
     * tiene que separarlas: buscar y asignar a mano corre sobre los 298 hilos
     * reales; emparejar solo el arte necesita el color, que la carta no trae. */
    await expect(page.getByTestId("aviso-catalogo-real")).toContainText(/Catálogo real de UNITAM/i);
    await expect(page.getByTestId("aviso-catalogo-real")).toContainText(/IRIS/);
    /* Desde el volcado real del ERP (7f0a555) ya no hay muestrario de prueba:
     * la sugerencia corre sobre los hilos con RGB real de pvcatcolor. Lo que la
     * pantalla debe separar ahora es CUÁNTOS traen color y cuántos no. Las
     * cifras salen de src/lib/catalogo-hilos.ts (CUANTOS_CON_COLOR = 103,
     * CUANTOS_DISPONIBLES = 294, sobre datos-reales/negocio/colores-hilo.json). */
    await expect(page.getByTestId("aviso-catalogo-demo")).toContainText(/valor de color/i);
    await expect(page.getByTestId("aviso-catalogo-demo")).toContainText(
      /compara contra 103 de 294 hilos/i,
    );
    await expect(page.getByTestId("aviso-catalogo-demo")).toContainText(
      /se buscan por clave o nombre/i,
    );
  });

  test("la sugerencia no manda: hace falta el tap de confirmación", async ({ page }) => {
    await conElMapaLeido(page);
    /* Antes: nada confirmado aunque todas las áreas traigan hilo propuesto. */
    await expect(page.getByTestId("mapa-confirmado")).toHaveCount(0);
    await page.getByTestId("confirmar-mapa").click();
    /* Después: confirmado, y con UN solo tap para todo el conjunto. */
    await expect(page.getByTestId("mapa-confirmado")).toBeVisible();
  });

  test("la búsqueda encuentra el hilo real como lo diga la colaboradora", async ({ page }) => {
    await conElMapaLeido(page);
    /* El 1018 de la carta IRIS es FOXY RED. La clave y el nombre impreso lo
     * encuentran directo; "rojo" lo encuentra por el puente de idioma, porque
     * la carta está en inglés y en mostrador se dice el color en español. */
    for (const termino of ["1018", "foxy", "FOXY RED"]) {
      await page.getByTestId("buscar-hilo").fill(termino);
      await expect(page.getByTestId("hilo-1018")).toBeVisible();
    }
    await page.getByTestId("buscar-hilo").fill("rojo");
    await expect(page.getByTestId("resultados-hilo")).toContainText(/RED/);
  });

  test("la herramienta manual gana: dos áreas quedan en manual y el resto sigue sugerido", async ({
    page,
  }) => {
    await conElMapaLeido(page);
    await page.getByTestId("buscar-hilo").fill("1018");
    await page.getByTestId("hilo-1018").click();

    const areas = page.getByTestId("areas").locator("li button");
    await areas.nth(0).click();
    await areas.nth(1).click();

    await expect(areas.nth(0)).toHaveAttribute("data-origen", "manual");
    await expect(areas.nth(1)).toHaveAttribute("data-origen", "manual");
    await expect(areas.nth(0)).toContainText(/Elegido a mano/i);
    const total = await areas.count();
    if (total > 2) {
      await expect(areas.nth(2)).toHaveAttribute("data-origen", "sugerido");
    }
  });

  test("deshacer devuelve el área a lo que era", async ({ page }) => {
    await conElMapaLeido(page);
    const areas = page.getByTestId("areas").locator("li button");
    await page.getByTestId("buscar-hilo").fill("1026");
    await page.getByTestId("hilo-1026").click();
    await areas.nth(0).click();
    await expect(areas.nth(0)).toHaveAttribute("data-origen", "manual");
    await page.getByTestId("deshacer").click();
    await expect(areas.nth(0)).toHaveAttribute("data-origen", "sugerido");
  });
});

test.describe("La tela de muestra", () => {
  test("la prueba del contraste: bordado normal y dry action ofrecen lo mismo", async ({
    page,
  }) => {
    await enLaPantalla(page);

    await page.getByTestId("tecnica-bordado").click();
    const conNormal = await page.getByTestId("lista-telas").locator("li").count();

    await page.getByTestId("tecnica-bordado-dry-action").click();
    const conDry = await page.getByTestId("lista-telas").locator("li").count();

    /* La prueba no es "que salgan más": es que los dos conteos sean IGUALES. */
    expect(conDry).toBe(conNormal);
    expect(conNormal).toBeGreaterThan(6);
  });

  test("con dry action aparecen telas que no son playeras", async ({ page }) => {
    await enLaPantalla(page);
    await page.getByTestId("tecnica-bordado-dry-action").click();
    await expect(page.getByTestId("lista-telas")).toContainText(/CAMISA|CHAMARRA|OVEROL/i);
  });

  test("elegir una combinación antes restringida advierte sin bloquear, y queda en la bitácora", async ({
    page,
  }) => {
    await enLaPantalla(page);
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
  test("el tamaño chico sale del dato: 8 × 7.6 cm", async ({ page }) => {
    await enLaPantalla(page);
    await expect(page.getByTestId("ficha-logotipo")).toContainText("8 × 7.6 cm");
    await expect(page.getByTestId("nota-tamano")).toContainText(/máxima/i);
  });

  test("los pendientes son visibles y dicen lo que no se validó", async ({ page }) => {
    await conElMapaLeido(page);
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
    await page.getByTestId("buscar-hilo").fill("1018");
    await page.getByTestId("hilo-1018").click();
    await page.getByTestId("areas").locator("li button").nth(0).click();
    await expect(page.getByTestId("ficha-hilos")).toContainText(/elegido a mano/i);
    await expect(page.getByTestId("ficha-hilos")).toContainText(/propuesto por el sistema/i);
  });

  test("la cobertura se reporta con las dos capas y sin mentir", async ({ page }) => {
    await enLaPantalla(page);
    await page.getByText(/Cobertura de los límites de bordado/i).click();
    const reporte = page.getByTestId("reporte-cobertura");
    await expect(reporte).toContainText(/131 posiciones/);
    await expect(reporte).toContainText(/100 % con medida/);
    await expect(reporte).toContainText(/15 ranuras conocidas \(12 de frente, 3 de espalda\)/);
    await expect(reporte).toContainText(/0 % mapeadas al catálogo/);
  });
});
