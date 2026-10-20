import { expect, test } from "@playwright/test";
import {
  cruzarElMarcado,
  clienteNuevo,
  abrirTalla,
  asignarPosicion,
  abrirAccionesDelLogotipo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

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
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  /* La cantidad por talla ya no son burbujas: es un campo por talla. */
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  /* «Bordar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  /* SE ELIGE EL LUGAR ANTES DE SUBIR EL ARTE. La posición ya no viene puesta
   * —decisión de producto, con su razón escrita en `Paso3Bordado.tsx`— y sin
   * posición no hay `Eleccion`, así que la pregunta «¿qué va?» no se pinta y no
   * existe el campo de archivo. */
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

  /* SUBIR EL ARTE ABRE LA ESTACIÓN Y, AL TERMINAR, EL RESULTADO, en línea. Se
   * sigue con «Listo, seguir» y la entrevista avanza; para volver al logotipo
   * se toca su renglón ya contestado. Se espera el resultado porque el mapa de
   * hilos que el estudio abre en el acto 2 es el que el camino automático leyó. */
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });

  /* UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07): con el resultado a la vista
   * sólo está «Listo, seguir»; en Hilos sólo su «Siguiente: tamaño…». */
  const avanzar = page.locator(
    '[data-testid="siguiente-al-tamano"]:visible, [data-testid="resultado-seguir"]:visible, [data-testid="hilos-continuar"]:visible',
  );
  await expect(avanzar).toHaveCount(1);
  await expect(page.getByTestId("siguiente-al-tamano")).toHaveCount(0);
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("hilos-continuar")).toHaveText(/Siguiente: dónde va/);
  await expect(avanzar).toHaveCount(1);
  // Hilos lleva directo al sub-paso «Tamaño en la prenda».
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  // Orden del 15-oct: Hilos lleva a «Dónde va» (4.2) y de ahí al tamaño.
  await asignarPosicion(page, "Pecho izquierdo");
  await expect(page.locator(".estudio-editor")).toHaveAttribute("data-subpaso", "tamano");

  /* En 4.3 ya no hay bloque «paso-3»: el logotipo vive en la lista y el
   * inspector del menú de tamaño (Diego, 2026-10-15, «Tamaño en un solo menú»).
   * Se vuelve al logotipo por su acción «Editar» del inspector. */
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await page.getByTestId("abrir-hilos").first().click();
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
  /* El fondo ya viene decidido por omisión desde el camino automático. */
  await expect(page.getByTestId("fondo-ya-decidido")).toBeVisible();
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
  /* Desde 2026-10-07 el acto «hilos» monta la sección de hilos: la imagen
   * (gotero) y el buscador tampoco se pueden encimar. */
  await page.getByTestId("pestana-hilos").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await page.getByTestId("hilos-buscar").fill("rojo");
  const areas = (await page.getByTestId("hilos-gotero").boundingBox())!;
  const res = (await page.getByTestId("hilos-buscador").boundingBox())!;
  expect(areas.width).toBeGreaterThan(200);
  expect(res.width).toBeGreaterThan(200);
  const seEnciman =
    !(res.x >= areas.x + areas.width || areas.x >= res.x + res.width) &&
    !(res.y >= areas.y + areas.height || areas.y >= res.y + res.height);
  expect(seEnciman).toBe(false);
});
