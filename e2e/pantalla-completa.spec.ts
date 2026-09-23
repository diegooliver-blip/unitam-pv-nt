import { expect, test } from "@playwright/test";
import { entrar } from "./entrar";

/* NADA DEL BORDADO SE ABRE ENCIMA DEL PEDIDO.
 *
 * ESTE ARCHIVO AFIRMABA LO CONTRARIO, y era su razón de ser: «el panel de hilos
 * ocupa la PANTALLA, no la tarjeta». Existía por un defecto real —la utilidad
 * `stagger` deja pegado un `transform`, y un ancestro transformado se vuelve el
 * bloque contenedor de todo `position: fixed`, así que el panel abría de
 * 410 × 430 px dentro de la tarjeta—. Se arregló sacándolo al `<body>` con un
 * portal, y esta prueba cuidaba que nadie lo volviera a meter al árbol.
 *
 * LA DECISIÓN CAMBIÓ, y la pidió mostrador: «no me gusta que todo se haga en
 * una ventana completamente externa al proceso del bordado, ¿por qué no puedo
 * hacer todo en el mismo formulario pero presentado poco a poco?». Una pantalla
 * completa encima tapa el cliente, las prendas y el total justo en el momento
 * en que hay que enseñárselos al cliente que está enfrente.
 *
 * Así que ya no hay portal ni `fixed` que cuidar: hay que cuidar lo inverso.
 * Lo que esta prueba mide ahora es que el ajuste del bordado ocurre DENTRO del
 * formulario y que la ficha del pedido nunca se pierde de vista.
 */

test("el ajuste del bordado pasa dentro del formulario, sin tapar el pedido", async ({ page }) => {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  /* El alta pide más de una letra: `nombreOk = nombre.length > 1`. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  await page.locator("img[src*='/prendas/']").first().click();
  /* La cantidad por talla ya no son burbujas: es un campo por talla. */
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Al carrito" }).click();
  /* Al carrito y ya está en el estudio: en v35 el lienzo se transforma solo
   * —el bloque abierto lo decide el primer hueco del pedido, y con prendas
   * dentro ese hueco es el bordado—, así que el botón intermedio que antes
   * había que oprimir aquí ya no existe. */
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  /* SE ELIGE EL LUGAR ANTES DE SUBIR EL ARTE. La posición ya no viene puesta
   * —decisión de producto, con su razón escrita en `Paso3Bordado.tsx`— y sin
   * posición no hay `Eleccion`, así que la pregunta «¿qué va?» no se pinta y no
   * existe el campo de archivo. */
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 100;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(0, 0, 100, 100);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(100, 0, 100, 100);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(200, 0, 100, 100);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  /* SUBIR EL ARTE ABRE «¡RECIBIMOS TU LOGO!», en línea. Se cierra con su propia
   * X, y al cerrarla la entrevista avanza; para volver al logotipo se toca su
   * renglón ya contestado, que es un toque. Eso es lo que hace falta para
   * llegar a AJUSTAR LOGOTIPO, que es lo que esta prueba mide.
   *
  /* SE ESPERA A QUE ACABE DE LEER LOS COLORES ANTES DE CERRAR. No es cortesía
   * con la prueba: el mapa de hilos que el estudio abre en el acto 2 es el que
   * esta pantalla leyó. Cerrar la recepción a los dos segundos de subir el arte
   * deja el mapa sin leer, y entonces el acto 2 pide leerlo a mano —que es lo
   * correcto, pero no es lo que esta prueba mide—. */
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();

  await page.getByTestId("recibimos-tu-logo").getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByTestId("recibimos-tu-logo")).toHaveCount(0);

  await page.getByTestId("paso-3").click();
  await page.getByTestId("abrir-hilos").click();
  const panel = page.getByTestId("hilos-pantalla-completa");
  await expect(panel).toBeVisible();

  /* LA MEDIDA ES LA PRUEBA, y ahora prueba lo contrario: el ajuste es un
   * apartado del formulario, no una capa sobre él. */
  await expect(panel).toHaveAttribute("data-en-linea", "true");
  const vp = page.viewportSize()!;
  const caja = (await panel.boundingBox())!;
  expect(caja.width).toBeLessThan(vp.width);
  expect(caja.x).toBeGreaterThan(0);

  /* Y el pedido nunca se pierde de vista mientras se ajusta: es lo que se le
   * está enseñando al cliente que está enfrente. */
  await expect(page.getByTestId("ticket-del-pedido")).toBeVisible();

  /* EL ESTUDIO ABRE EN EL PORTAL, y hasta que el arte no está revisado los tres
   * actos no se pueden tocar: el recorte y el fondo son decisiones de una
   * persona sobre el arte de un cliente, no del código. La medida del panel de
   * arriba se toma igual porque vale para las dos pantallas —el portal también
   * vive DENTRO del formulario, que es lo que esta prueba defiende—. */
  await expect(page.getByTestId("portal-del-logotipo")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("caja-del-recorte")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("confirmar-recorte").click();
  await expect(page.getByTestId("razon-del-fondo")).toBeVisible();
  await page.getByTestId("elegir-fondo-quitado").click();
  const confirmar = page.getByTestId("confirmar-vector");
  const seguir = page.getByTestId("seguir-sin-vectorizar");
  await expect(confirmar.or(seguir).first()).toBeVisible({ timeout: 45_000 });
  await confirmar.or(seguir).first().click();
  await expect(page.getByTestId("portal-del-logotipo")).toHaveCount(0);

  /* Y LAS COLUMNAS DEL MAPA DE HILOS CABEN SIN COLAPSAR NI ENCIMARSE. Esto era
   * lo que esta prueba llevaba semanas diciendo en rojo y nadie leyó: el mapa
   * pedía tres columnas —300 + 1fr + 340 px— con una media consulta de
   * VIEWPORT, y el viewport de la tablet mide 1 080 px aunque la hoja del
   * pedido dé 515. La columna del medio, «Las áreas», quedaba en 0 px y el
   * buscador se le montaba encima: no había forma de tocar un área. En línea
   * son dos columnas y el buscador debajo; el ancho se decide por el que hay. */
  await page.getByTestId("pestana-hilos").click();
  await expect(page.getByTestId("areas").locator("li").first()).toBeVisible();
  await page.getByTestId("buscar-hilo").fill("rojo");
  const areas = (await page.getByTestId("areas").boundingBox())!;
  const res = (await page.getByTestId("resultados-hilo").boundingBox())!;
  expect(areas.width).toBeGreaterThan(200);
  expect(res.width).toBeGreaterThan(200);
  const seEnciman =
    !(res.x >= areas.x + areas.width || areas.x >= res.x + res.width) &&
    !(res.y >= areas.y + areas.height || areas.y >= res.y + res.height);
  expect(seEnciman).toBe(false);
});
