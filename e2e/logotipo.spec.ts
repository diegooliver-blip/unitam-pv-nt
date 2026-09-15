import { expect, test, type Page } from "@playwright/test";

/* El compilador de logotipos, en el navegador de verdad.
 *
 * Lo que se demuestra: una imagen con mucho margen vacío entra, y sale un JPG
 * recortado al logotipo, medido en centímetros y clasificado en un tamaño del
 * catálogo — sin que nadie abra Paint ni marque un solo punto.
 */

/** Un PNG dibujado al vuelo: un cuadro de color en medio de mucho vacío.
 *  Se genera en el navegador para no meter binarios al repo. */
async function pngDePrueba(
  page: Page,
  o: { ancho: number; alto: number; x: number; y: number; w: number; h: number; color: string },
) {
  return page.evaluate((v) => {
    const c = document.createElement("canvas");
    c.width = v.ancho;
    c.height = v.alto;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, v.ancho, v.alto);
    ctx.fillStyle = v.color;
    ctx.fillRect(v.x, v.y, v.w, v.h);
    return c.toDataURL("image/png");
  }, o);
}

/** Espera a que la pantalla este viva antes de tocarla.
 *
 * El codigo QR solo aparece cuando corrio el efecto del cliente, asi que verlo
 * es la senal de que React ya escucha. Sin esto, el archivo entra al DOM antes
 * de que exista el manejador y la subida se pierde en silencio. */
async function lista(page: Page) {
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
}

async function subir(page: Page, dataUrl: string, nombre = "logo.png") {
  const base64 = dataUrl.split(",")[1]!;
  await page.setInputFiles('input[type="file"]', {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  });
}

test("un logo con margen sale recortado, medido y clasificado", async ({ page }) => {
  await page.goto("/logotipo");
  await expect(page.getByRole("heading", { name: /logotipo del cliente/i })).toBeVisible();

  // 600x600 de lienzo con un cuadro de 200x150 al centro: puro margen alrededor.
  const png = await pngDePrueba(page, {
    ancho: 600,
    alto: 600,
    x: 200,
    y: 225,
    w: 200,
    h: 150,
    color: "#c81414",
  });
  await lista(page);
  await subir(page, png);
  await expect(page.getByText(/logo recibido correctamente/i)).toBeVisible();

  // El ERP no da de alta un logotipo sin nombre: es como se vuelve a encontrar.
  await page.getByLabel("Nombre del logotipo").fill("MANTENIMIENTO Y MONTAJE");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  /* La medida sale del LOGOTIPO, no del lienzo de 600x600: la caja de un cuadro
   * de 200x150 mide 199x149 porque el recorrido pasa POR los pixeles del borde.
   * El aro se elige solo —el mas chico donde quepa SIN pasarse del que admite
   * la posicion elegida— y de el sale la escala. */
  await expect(page.getByText(/^\d+(\.\d)? × \d+(\.\d)? cm$/)).toBeVisible();
  await expect(
    page.getByText(/el mas chico donde el logotipo cabe en esta posicion/i),
  ).toBeVisible();
  // 4 cm es Chico en bordado (tope 13).
  await expect(page.getByText("Chico", { exact: true })).toBeVisible();
  // Y el archivo sale en JPG, que es lo único que el sistema consume.
  await expect(page.getByText(/JPG \d+ × \d+/)).toBeVisible();

  // La original sigue intacta al lado del resultado.
  await expect(page.getByRole("img", { name: "Original" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Resultado" })).toBeVisible();

  await page.getByRole("button", { name: /usar logotipo/i }).click();
  await expect(page.getByText(/ya se puede usar en el pedido/i)).toBeVisible();
});

test("el tamaño cambia con la técnica, como en el sistema", async ({ page }) => {
  await page.goto("/logotipo");

  // 1100 px de ancho con aro 28 (holgura 17) = 64.7 cm. Pasa de todo.
  const png = await pngDePrueba(page, {
    ancho: 1200,
    alto: 400,
    x: 50,
    y: 100,
    w: 1100,
    h: 200,
    color: "#1414c8",
  });
  await lista(page);
  await subir(page, png);
  await page.getByLabel("Aro").selectOption("28");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado|hace falta revisarlo/i)).toBeVisible({
    timeout: 15000,
  });

  /* El bordado NO tiene Extra Grande: por enorme que sea el arte, el tamano se
   * queda en Grande como mucho. Y la medida ya no depende de los pixeles del
   * archivo —el arte se lleva al lienzo de trabajo del sistema antes de medir—
   * asi que lo que se comprueba es que el tamano salga del catalogo, no un
   * numero concreto que cambiaria con la camara del cliente. */
  const tamano = await page
    .getByText(/^(Chico|Mediano|Grande|Extra Grande)$/)
    .first()
    .innerText();
  expect(["Chico", "Mediano", "Grande"]).toContain(tamano);
  expect(tamano).not.toBe("Extra Grande");
});

test("una imagen sin logotipo se frena y se ofrece hacerlo a mano", async ({ page }) => {
  await page.goto("/logotipo");

  // Todo blanco: no hay nada que trazar.
  const png = await pngDePrueba(page, {
    ancho: 300,
    alto: 300,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    color: "#ffffff",
  });
  await lista(page);
  await subir(page, png);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();

  await expect(page.getByText(/hace falta revisarlo/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/no se encontró la silueta/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /ajustar a mano/i })).toBeVisible();
  // Y nunca se ofrece usar algo que no se pudo resolver.
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toHaveCount(0);
});

test("el catálogo de hilos vacío se declara, no se inventa un color", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 400,
    alto: 400,
    x: 100,
    y: 100,
    w: 200,
    h: 200,
    color: "#14c814",
  });
  await lista(page);
  await subir(page, png);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  await expect(page.getByText(/todavía no tenemos el catálogo de colores de hilo/i)).toBeVisible();
});

test("las observaciones se clasifican y se atienden una por una", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 500,
    alto: 400,
    x: 150,
    y: 120,
    w: 200,
    h: 160,
    color: "#7c3aed",
  });
  await lista(page);
  await subir(page, png);

  // Tres encargos de un tirón, como los escribiría una persona.
  await page.getByLabel("Observaciones").fill("quítale el fondo y recórtalo, súbele el contraste");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado|hace falta revisarlo/i)).toBeVisible({
    timeout: 15000,
  });

  // Cada observación aparece con lo que se hizo con ella.
  await expect(page.getByText(/tus observaciones/i)).toBeVisible();
  await expect(page.getByText(/«quítale el fondo»/)).toBeVisible();
  await expect(page.getByText(/«recórtalo»/)).toBeVisible();
  await expect(page.getByText(/«súbele el contraste»/)).toBeVisible();
  // Y queda dicho en la bitácora, junto a los demás pasos.
  await expect(page.getByText(/se atendieron las 3 observaciones/i)).toBeVisible();
});

test("lo que no se puede hacer se dice, no se finge", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 400,
    alto: 400,
    x: 100,
    y: 100,
    w: 200,
    h: 200,
    color: "#0369a1",
  });
  await lista(page);
  await subir(page, png);

  await page.getByLabel("Observaciones").fill("recórtalo y hazme un logotipo nuevo desde cero");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/tus observaciones/i)).toBeVisible({ timeout: 15000 });

  // Lo que sí se entiende se hace; lo que no, se declara.
  await expect(page.getByText(/se atendieron \d de \d observaciones/i)).toBeVisible();
  await expect(page.getByText(/no entendí eso/i)).toBeVisible();
});

test("sin nombre no se puede usar, aunque el ajuste haya salido bien", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 500,
    alto: 400,
    x: 150,
    y: 120,
    w: 200,
    h: 160,
    color: "#0f766e",
  });
  await lista(page);
  await subir(page, png);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  // El ajuste salio bien, pero el logotipo todavia no tiene nombre.
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toBeDisabled();
  await expect(page.getByText(/ponle nombre arriba para poder usarlo/i)).toBeVisible();

  await page.getByLabel("Nombre del logotipo").fill("FERRETERIA JIMENEZ");
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toBeEnabled();
});

test("el QR está listo para que el cliente suba desde su celular", async ({ page }) => {
  await page.goto("/logotipo");

  // El codigo se dibuja y apunta a una sesion de un solo uso.
  const qr = page.getByRole("img", { name: /código para subir el logotipo/i });
  await expect(qr).toBeVisible();
  await expect(page.getByText(/que lo escanee y suba su logotipo/i)).toBeVisible();
});

test("la pagina del celular acepta el logotipo", async ({ page }) => {
  // La ruta que abre el QR. La sesion es aleatoria y de un solo uso.
  await page.goto("/subir/abc123def456");
  await expect(page.locator('input[type="file"]')).toHaveCount(1);
});

test("una PALABRA no se recorta a su primera letra", async ({ page }) => {
  await page.goto("/logotipo");
  await lista(page);

  /* El caso que reporto mostrador: se subio un logotipo de texto y el sistema
   * se quedo con la primera letra. Aqui se dibuja una palabra de letras que no
   * se tocan, ancha y baja, y la medida tiene que salir de TODA la palabra. */
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 800, 400);
    x.fillStyle = "#e50914";
    x.font = "bold 120px sans-serif";
    x.textBaseline = "middle";
    x.fillText("NETFLIX", 60, 200);
    return c.toDataURL("image/png");
  });
  await subir(page, png, "netflix.png");
  await page.getByLabel("Nombre del logotipo").fill("NETFLIX");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado|hace falta revisarlo/i)).toBeVisible({
    timeout: 20000,
  });

  // Se reconocieron varias piezas, no una.
  await expect(page.getByText(/se encontraron \d+ piezas sueltas/i)).toBeVisible();

  /* Y la prueba de fondo: la palabra es MUCHO mas ancha que alta. Si el sistema
   * se hubiera quedado con una letra, ancho y alto serian parecidos. */
  const medida = await page.getByText(/^\d+(\.\d)? × \d+(\.\d)? cm$/).innerText();
  const [ancho, alto] = medida
    .replace(/ cm/, "")
    .split("×")
    .map((v) => Number(v.trim()));
  expect(ancho).toBeGreaterThan(alto! * 2.5);
});
