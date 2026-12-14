import { expect, test } from "@playwright/test";
import {
  cruzarElMarcado,
  clienteNuevo,
  abrirTalla,
  asignarPosicion,
  abrirAccionesDelLogotipo,
  botonUsarLogotipo,
  cruzarLosHilos,
  logotipoListo,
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
  await page.locator("button[data-bordar]").click();
  /* «Bordar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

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
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });

  /* UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07): con el resultado a la vista
   * sólo está «Listo, seguir»; en Hilos sólo su «Siguiente: tamaño…». */
  const avanzar = page.locator(
    '[data-testid="siguiente-al-tamano"]:visible, [data-testid="resultado-seguir"]:visible, [data-testid="tarjeta-usar"]:visible, [data-testid="hilos-continuar"]:visible',
  );
  await expect(avanzar).toHaveCount(1);
  await expect(page.getByTestId("siguiente-al-tamano")).toHaveCount(0);
  /* UNA SOLA TARJETA (Diego, 2026-12-01 noche): [Usar] lleva directo al
   * estudio, sin el «Estudio de hilos» de en medio. */
  await botonUsarLogotipo(page).click();
  await expect(logotipoListo(page)).toHaveCount(0);
  /* 2026-12-14: [Usar] encadena los hilos; «Elegir después» los cruza. */
  await cruzarLosHilos(page);
  await expect(page.getByTestId("hilos-continuar")).toHaveCount(0);
  // Orden del 15-oct: Hilos lleva a «Dónde va» (4.2) y de ahí al tamaño.
  await asignarPosicion(page, "Pecho izquierdo");
  await expect(page.locator(".estudio-editor")).toHaveAttribute("data-subpaso", "tamano");

  /* En 4.3 el logotipo vive en la lista y el inspector del menú de tamaño. Se
   * vuelve a él por «Editar», y desde el 2026-10-23 (orden de Diego) eso abre
   * el ESTUDIO DE ARREGLO —fondo, recorte, medida e hilos en una sola vista—
   * en lugar del enlace «Corregir algo» (`abrir-hilos`) que abría el panel de
   * hilos; para el arte del cliente ese enlace ya no existe. Lo que esta prueba
   * defiende no cambia: el ajuste pasa DENTRO del formulario y no tapa el
   * pedido. (Hasta 7b2e971 pasaba por `abrir-hilos`.) */
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  const panel = page.getByTestId("estudio-de-arreglo");
  await expect(panel).toBeVisible();

  /* LA MEDIDA ES LA PRUEBA: el arreglo es un apartado del formulario, no una
   * capa sobre él. */
  const vp = page.viewportSize()!;
  const caja = (await panel.boundingBox())!;
  expect(caja.width).toBeLessThan(vp.width);
  expect(caja.x).toBeGreaterThan(0);

  /* Y el pedido nunca se pierde de vista mientras se ajusta: es lo que se le
   * está enseñando al cliente que está enfrente. */
  await expect(page.getByTestId("ticket-del-pedido")).toBeVisible();

  /* Los hilos leídos están en el mismo arreglo, sin encimarse con la vista. */
  const hilos = (await page.getByTestId("arreglo-hilos").boundingBox())!;
  const vista = (await page.getByTestId("arreglo-vista").boundingBox())!;
  expect(hilos.width).toBeGreaterThan(200);
  const seEnciman =
    !(hilos.x >= vista.x + vista.width || vista.x >= hilos.x + hilos.width) &&
    !(hilos.y >= vista.y + vista.height || vista.y >= hilos.y + hilos.height);
  expect(seEnciman).toBe(false);
});
