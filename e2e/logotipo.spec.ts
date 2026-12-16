import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, logotipoListo } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* EL CAMINO AUTOMÁTICO VA PRIMERO. Al subir la foto el sistema la prepara
 * solo (estación → resultado); el compilador manual que prueban estos casos
 * se abre con «Corregir algo». */
async function abrirCorreccion(page: Page) {
  await expect(logotipoListo(page)).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Corregir algo" }).click();
}

/* NOTA · Las dos pruebas de OBSERVACIONES se retiraron el 2026-09-15.
 *
 * No se rompieron: el campo de observaciones se quitó de la pantalla a pedido
 * de Diego, para que ajustar un logotipo sea un solo camino y no un formulario.
 * La capacidad sigue viva en `src/lib/logo-observaciones.ts` y sus reglas se
 * siguen probando en `evals/datos/reglas-logo-observaciones.ts`; lo que ya no
 * existe es la caja de texto. Probar una caja que no está sería probar el
 * pasado. */

/* El compilador de logotipos, en el navegador de verdad.
 *
 * Lo que se demuestra: una imagen con mucho margen vacío entra, y sale un PNG
 * recortado al logotipo, medido en centímetros y clasificado en un tamaño del
 * catálogo — sin que nadie abra Paint ni marque un solo punto.
 */

/* El logotipo de prueba es `pngDeLogo` (`./logo-de-prueba.ts`): la placa del
 * color pedido con figura calada adentro. Un rectángulo liso lo rechaza, con
 * razón, la compuerta «¿hay logo?». */
const pngDePrueba = pngDeLogo;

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
  await expect(page.getByText(/logo(tipo)? recibido correctamente/i)).toBeVisible();

  // El nombre ya no se pide, pero si alguien lo escribe viaja en el alta.
  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("MANTENIMIENTO Y MONTAJE");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  /* La medida sale del LOGOTIPO, no del lienzo de 600x600: la caja de un cuadro
   * de 200x150 mide 199x149 porque el recorrido pasa POR los pixeles del borde.
   * El aro se elige solo —el mas grande que admite la posicion elegida— y de
   * el sale la escala. */
  await expect(
    page.getByTestId("compilador-manual").getByText(/^\d+(\.\d)? × \d+(\.\d)? cm$/),
  ).toBeVisible();
  // Desde el 2026-12-14 el aro es el de la POSICIÓN del ERP (tipo × clave × talla);
  // el alta suelta de /logotipo no tiene esa fila y monta «el más chico donde
  // cabe». Lo que se defiende sigue igual: el aro se elige solo y SE DICE cuál.
  await expect(
    page
      .getByTestId("compilador-manual")
      .getByText(/Se monta en el aro de [\d.]+ cm, el mas chico donde cabe/i),
  ).toBeVisible();
  // Llevado al máximo de su aro, el lado mayor queda <= 13: Chico en bordado.
  await expect(
    page.getByTestId("compilador-manual").getByText("Chico", { exact: true }),
  ).toBeVisible();
  /* Y el archivo sale en PNG con canal alfa, que es el formato del arte YA
   * DIGITALIZADO que el ERP tiene en produccion: se midieron 210 muestras del
   * blob y las 210 son PNG colorType 6. Antes esta prueba exigia JPG, y era
   * correcta para OTRO archivo -el crudo que sube mostrador, que alla si se
   * guarda aplanado y reescalado a 350 px-. Ver
   * conocimiento/logotipo/07-formato-del-arte.md. */
  await expect(page.getByTestId("compilador-manual").getByText(/PNG \d+ × \d+/)).toBeVisible();

  // La original sigue intacta al lado del resultado.
  await expect(page.getByRole("img", { name: "Original" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Resultado" })).toBeVisible();

  await page.getByRole("button", { name: /usar logotipo/i }).click();
  // Usar el corregido abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByText(/ya se puede usar en el pedido/i)).toBeVisible();
});

test("un arte que llena el encuadre se encaja solo, no se rechaza", async ({ page }) => {
  /* EL CASO QUE ROMPIO EN PRODUCCION, Y NO ERA UN LOGO RARO.
   *
   * Diego subio un logotipo dificil a proposito y el sistema le contesto "El
   * logotipo no cabe en el aro de 13 cm. Hay que montarlo en uno mas grande o
   * achicarlo". La cuenta detras: el arte se lleva a un lienzo de 350 px de
   * lado, la medida sale de dividir la caja entre la holgura del aro, y el aro
   * de 13 tiene holgura 32 px/cm. Un arte que llena el lienzo da 10.9 x 10.9 cm
   * -diagonal 15.4 cm- contra un aro de 13.
   *
   * O sea que no fallaba con los logotipos dificiles: fallaba con TODOS los que
   * llenaran el encuadre, que es como llega la mayoria por WhatsApp. Y pedirle
   * a quien atiende que "lo achique" es pedirle justo el trabajo que este
   * producto existe para hacer.
   *
   * Esta prueba fija las dos mitades del arreglo: que el arte se encaja solo, y
   * que el rechazo desaparecio. Si alguien vuelve a quitar el encaje, aqui se
   * entera. */
  await page.goto("/logotipo");
  await expect(page.getByRole("heading", { name: /logotipo del cliente/i })).toBeVisible();

  /* Un arte que llena el encuadre: 780 de 800 px, con diez de margen apenas.
   * Lleva un anillo claro adentro a proposito —un logotipo de verdad tiene algo
   * dibujado dentro— y ese claro NO se puede perforar: es el mismo blanco que
   * el margen de afuera, y el criterio viejo de "todo lo que se parezca al
   * color de las esquinas" se lo habria comido. */
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 800;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 800, 800);
    ctx.fillStyle = "#1a3a6b";
    ctx.fillRect(10, 10, 780, 780);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 40;
    ctx.beginPath();
    ctx.arc(400, 400, 220, 0, Math.PI * 2);
    ctx.stroke();
    return c.toDataURL("image/png");
  });
  await lista(page);
  await subir(page, png);
  await expect(page.getByText(/logo(tipo)? recibido correctamente/i)).toBeVisible();

  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("ARTE QUE LLENA EL ENCUADRE");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();

  /* Sale una medida real, no un rechazo. Se espera POR LA MEDIDA y no por el
   * rotulo de la seccion: un arte que llena el encuadre puede dejar dudas
   * honestas -y las deja-, asi que el encabezado puede decir "hace falta
   * revisarlo" con toda razon. Lo que esta prueba defiende no es que el
   * resultado sea impecable: es que HAY resultado. */
  await expect(
    page.getByTestId("compilador-manual").getByText(/^\d+(\.\d)? × \d+(\.\d)? cm$/),
  ).toBeVisible({ timeout: 15000 });

  /* El encogimiento se DICE. Un ajuste que pasa en silencio es el que nadie
   * puede revisar: la vendedora tiene que poder contarle al cliente que su
   * logotipo se va a bordar mas chico de lo que lo mando, y cuanto. */
  /* Desde el 2026-12-14 (el aro es el de la posición) el alta suelta monta el
   * aro más chico donde cabe, así que el ajuste puede ser hacia arriba o hacia
   * abajo; lo que se sigue exigiendo es que se diga CUÁNTO y en qué medida queda. */
  await expect(
    page
      .getByTestId("compilador-manual")
      .getByText(/Se (redujo|agrandó) al \d+ ?% .*queda en \d+(\.\d)? × \d+(\.\d)? cm/i),
  ).toBeVisible();

  /* Y el rechazo que motivo todo esto ya no aparece. Se busca la frase del
   * reparo, no el rotulo de la seccion: la seccion puede cambiar de nombre, el
   * motivo del bloqueo no. */
  await expect(page.getByText(/no cabe en el aro/i)).toHaveCount(0);

  /* Ni su version disfrazada: el aviso que se calculaba ANTES del encaje y
   * seguia pidiendo "bajarle el tamano" justo debajo del renglon que dice que
   * ya se le bajo. Dos renglones que se desmienten en la misma pantalla le
   * ensenan a quien atiende que al sistema no hay que creerle. */
  await expect(
    page.getByText(/hay que bajarle el tama[nñ]o o cambiar de posici[oó]n/i),
  ).toHaveCount(0);

  /* El claro de adentro del logotipo no se perforo: si se hubiera ido junto con
   * el margen blanco de afuera, el contorno habria salido partido en pedazos y
   * la bitacora lo diria. */
  await expect(
    page.getByTestId("compilador-manual").getByText(/sin tocar los claros de adentro/i),
  ).toBeVisible();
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
  await abrirCorreccion(page);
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
  await abrirCorreccion(page);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();

  await expect(page.getByText(/hace falta revisarlo/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/no se encontró la silueta/i)).toBeVisible();
  /* «Ajustar a mano» abría el pop-up «Estudio de logotipos», que se retiró por
   * orden de Diego (2026-10-29, DEFINIDO-POR-DIEGO.md:2008, commit 2b1dc896).
   * La salida que queda es la marcada como dudosa, en tono de aviso. */
  await expect(page.getByRole("button", { name: /ajustar a mano/i })).toHaveCount(0);
  await expect(page.getByTestId("usar-aunque-dudoso")).toBeVisible();
  await expect(page.getByTestId("usar-aunque-dudoso")).toHaveText(/ya lo revisé/i);
  // Y nunca se ofrece usar algo que no se pudo resolver como si estuviera limpio.
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toHaveCount(0);
  /* Sin silueta no hay logotipo que evaluar: el panel no puede decir a la vez
   * «No se pudo preparar» y «El logotipo pasa limpio». Que los reparos del ERP
   * salgan vacíos no es un visto bueno cuando no hubo arte que revisar. */
  await expect(page.getByText(/no se pudo preparar/i)).toBeVisible();
  await expect(page.getByText(/pasa limpio/i)).toHaveCount(0);
  await expect(page.getByTestId("sin-logotipo-que-revisar")).toBeVisible();
});

/* LA COMPUERTA «¿HAY LOGO?» (`porQueNoEsLogo`, `localizar-logotipo.ts`; §3.3 de
 * `conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md`). Un rectángulo
 * liso de un solo color —el «logotipo» que usaban antes estos specs— es
 * indistinguible de una tarjeta o una hoja: se rechaza, se dice por qué, y
 * nunca sale como «logotipo ajustado». */
async function rectanguloLiso(page: Page) {
  await page.goto("/logotipo");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 600;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 600, 600);
    ctx.fillStyle = "#c81414";
    ctx.fillRect(200, 225, 200, 150);
    return c.toDataURL("image/png");
  });
  await lista(page);
  await subir(page, png);

  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 45_000 });
  return resultado;
}

test("un rectángulo liso de un color no se toma por logotipo", async ({ page }) => {
  const resultado = await rectanguloLiso(page);
  await expect(resultado).toHaveAttribute("data-estado", "volver-a-tomar");
  await expect(resultado).toContainText(/Necesitamos otra foto/);
  await expect(page.getByText(/logotipo ajustado/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toHaveCount(0);
});

/* El motivo de la compuerta llega a la pantalla (§3.3: «se dice en el
 * mostrador»). Hasta el 2026-10-02 `ResultadoDelLogotipo.tsx` sólo pintaba el
 * consejo genérico (`volverATomar`) y esta prueba vivía marcada `test.fail`;
 * ahora el porqué sale de `porQueNoAlcanzo` (`desde-el-pipeline.ts`). */
test("el rectángulo liso dice en pantalla «No encontré un logotipo en esta foto» y su motivo", async ({
  page,
}) => {
  const resultado = await rectanguloLiso(page);
  await expect(resultado).toContainText(/No encontré un logotipo en esta foto/, { timeout: 5_000 });
  await expect(resultado).toContainText(/superficie lisa, sin figura adentro/, { timeout: 5_000 });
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
  await abrirCorreccion(page);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  await expect(page.getByText(/todavía no tenemos el catálogo de colores de hilo/i)).toBeVisible();
});

/* ESTO AFIRMABA LO CONTRARIO: que sin nombre no se podía usar. Diego lo
 * quitó: el cliente sólo sube su logo, y no se le pide nombre. */
test("sin nombre también se puede usar", async ({ page }) => {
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
  await abrirCorreccion(page);
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  // El ajuste salio bien y el logotipo no tiene nombre: se usa igual.
  await expect(page.getByText(/ponle nombre arriba para poder usarlo/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /usar logotipo/i })).toBeEnabled();
  await page.getByRole("button", { name: /usar logotipo/i }).click();
  // Usar el corregido abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByText(/ya se puede usar en el pedido/i)).toBeVisible();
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
  await page.goto("/subir/abc123def456ghi789");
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
  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("NETFLIX");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado|hace falta revisarlo/i)).toBeVisible({
    timeout: 20000,
  });

  // Se reconocieron varias piezas, no una.
  await expect(page.getByText(/se encontraron \d+ piezas sueltas/i)).toBeVisible();

  /* Y la prueba de fondo: la palabra es MUCHO mas ancha que alta. Si el sistema
   * se hubiera quedado con una letra, ancho y alto serian parecidos. */
  const medida = await page
    .getByTestId("compilador-manual")
    .getByText(/^\d+(\.\d)? × \d+(\.\d)? cm$/)
    .innerText();
  const [ancho, alto] = medida
    .replace(/ cm/, "")
    .split("×")
    .map((v) => Number(v.trim()));
  expect(ancho).toBeGreaterThan(alto! * 2.5);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
