/* SIN «AJUSTE DEL BORDADO» (Diego, 2026-11-13): se retiró la pantalla
 * («Ajustar logotipo» y su ajuste de las primeras versiones). Las pruebas que
 * la recorrían se quitaron: «corregir algo abre el estudio con el mapa ya puesto»; «el bastidor enseña el arte real adentro, no un rectángulo»; «elegir el lugar no avanza solo: se pasa a los colores con un toque»; «el arte se recorta solo, sin que nadie lo pida»; «el logotipo arranca a la medida del vector y llena el bastidor»; «el máximo cambia con la talla, y el logotipo lo sigue»; «una vez preparado el arte, el bastidor enseña el antes y el después»; «al generar el ajuste, el bastidor lo enseña sin tener que aceptarlo»; «la rueda del mouse sobre el logotipo cambia su tamaño real»; «los botones hacen lo mismo que la rueda, para la tablet»; «cada paso del estudio se cierra con su propio botón». */
import { expect, test, type Page } from "@playwright/test";
import {
  abrirMasOpcionesTamano,
  cruzarElMarcado,
  abrirAccionesDelLogotipo,
  aceptarLogotipo,
  logotipoListo,
  botonCorregirLogotipo,
} from "./entrar";
import { clienteNuevo, abrirTalla, alTamanoEnLaPrenda } from "./entrar";

/* Lo que pasa cuando el cliente sube su logotipo.
 *
 * El sistema tiene que llegar con el trabajo hecho: recibir el arte, leer sus
 * colores solo, y pedir lo único que es de la persona — que confirme. El
 * estudio de hilos existe para corregir, no para empezar.
 */

/* El camino automático corre el pipeline completo en el hilo de la página:
 * bajo tres workers, los 45 s por omisión no alcanzan. */
test.beforeEach(() => {
  test.slow();
});

async function hastaElPaso3(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* SE ELIGE UN POLO A PROPOSITO, Y ESO ES NUEVO.
   *
   * Antes daba igual cual: el estudio del bordado montaba `modelo` con un Polo
   * Caballero ESCRITO A MANO, asi que cualquier prenda se media contra el
   * mismo. Ahora usa el SKU real de la partida, y el catalogo de posiciones del
   * ERP solo cubre Polo Caballero: 13 de las 261 prendas con foto.
   *
   * La primera del catalogo es una BATA, que no tiene ni una posicion. Estas
   * pruebas comprueban el AJUSTE, asi que necesitan una prenda con posiciones
   * reales. Que las otras 248 no las tengan es el hueco declarado (§8 #1), y lo
   * cubre la prueba «una prenda sin posiciones lo dice antes de firmar». */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  /* La cantidad por talla ya no son burbujas: es un campo por talla. Talla CH
   * y no la primera (XS): desde el volcado real del ERP, pecho izquierdo del
   * Polo no tiene medida capturada en XS y el estudio no da respuesta. */
  await (await abrirTalla(page, "CH")).fill("1");
  await page.locator("button[data-bordar]").click();
  /* «Bordar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  /* SE ELIGE EL LUGAR ANTES DE SUBIR EL ARTE, y hace falta decirlo aquí porque
   * durante un tiempo no hizo falta.
   *
   * La posición ya no viene puesta: es una decisión de producto con su razón
   * escrita en `Paso3Bordado.tsx` —«LA POSICIÓN YA NO SE PONE SOLA, y eso es el
   * rediseño, no un descuido»—. Mientras no hay posición no hay `Eleccion`, y
   * sin `Eleccion` la pregunta «¿qué va?» no se pinta: no existe el panel del
   * logotipo ni su campo de archivo. Este archivo se escribió antes de ese
   * cambio y seguía subiendo el arte a una pantalla que ya no estaba ahí, que
   * es por lo que los dieciséis casos caían en el primer paso. */
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

/* EL CAMINO AUTOMÁTICO · la foto se trabaja sola y el resultado queda a la
 * vista. Seguir es un toque; corregir abre el ajuste de siempre. */
async function esperarResultado(page: Page) {
  const r = logotipoListo(page);
  await expect(r).toBeVisible({ timeout: 60_000 });
  return r;
}
async function seguirDesdeElResultado(page: Page) {
  await esperarResultado(page);
  await aceptarLogotipo(page);
  await expect(logotipoListo(page)).toHaveCount(0);
}
async function subirArte(page: Page) {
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
}

test("al subir el arte, el sistema trabaja solo y deja el resultado a la vista", async ({
  page,
}) => {
  await hastaElPaso3(page);
  await subirArte(page);

  /* LA ESTACIÓN, enseguida: nadie tocó nada después de subir. */
  await expect(page.getByTestId("estacion-de-bordado")).toBeVisible({ timeout: 10_000 });

  /* Y AL TERMINAR, EL RESULTADO POR DEFAULT: así llegó, así lo dejamos, así se
   * va a bordar. Los colores salen SOLOS y ya confirmados: nadie tocó «leer
   * los colores» ni «sí, son esos hilos». */
  const r = await esperarResultado(page);
  /* Diego, 2026-10-20: una sola imagen (antes, tres imágenes). Sus tres
   * fondos se mudaron al estudio de hilos el 2026-11-13: el resultado ya no
   * trae el selector «Fondo del logotipo». */
  /* v46 (2026-12-01 noche): la tarjeta «Así quedó» también enseña UNA imagen. */
  await expect(
    r.locator('.br-una__marco img, [data-testid="tarjeta-del-logotipo-imagen"]'),
  ).toHaveCount(1);
  await expect(r.getByRole("radiogroup", { name: "Fondo del logotipo" })).toHaveCount(0);
  /* Los hilos ya no salen en el resultado: tienen su sección, que abre
   * «Continuar» (Diego, 2026-10-07; e2e/v36-portal-hilos.spec.ts). */
  await expect(r.locator(".br-muestra")).toHaveCount(0);
  /* Diego, 2026-10-16: «Qué hizo el sistema» ya no está en el resultado. */
  await expect(r.getByText("Qué hizo el sistema")).toHaveCount(0);

  /* ── Y NO TAPA EL PEDIDO ──────────────────────────────────────────────
   *
   * La recepción es un paso DENTRO del formulario —lo pidió mostrador: «¿por
   * qué no puedo hacer todo en el mismo formulario pero presentado poco a
   * poco?»—, y la ficha del pedido sigue a la vista mientras tanto. */
  const vp = page.viewportSize()!;
  const caja = (await r.boundingBox())!;
  expect(caja.width).toBeLessThan(vp.width);
  await expect(page.getByTestId("ticket-del-pedido")).toBeVisible();
});

test("la técnica que viene puesta es bordado dry action", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await seguirDesdeElResultado(page);
  /* Sub-pasos (af102ae): «Más opciones» vive en «Tamaño en la prenda». */
  await alTamanoEnLaPrenda(page);
  /* 7 de cada 10 pedidos la usan; traer otra obliga a cambiarla siempre.
   *
   * LO QUE SE COMPRUEBA ES QUE ESTÁ ELEGIDA, no de qué color se pinta, y esto
   * decía navy. Dejó de ser cierto con LA REGLA DE LA SOLA OSCURIDAD que está
   * escrita en `Paso3Bordado.tsx`: dentro de una hoja hay UNA superficie oscura
   * como máximo —la pastilla del paso en el que vas— y todo lo demás que está
   * seleccionado pasa al lavado de marca con borde primario. Llegaron a competir
   * siete manchas navy en la misma pantalla.
   *
   * `aria-pressed` es lo que de verdad hay que afirmar: es el estado, no su
   * pintura, y no se rompe la próxima vez que cambie la paleta.
   *
   * Desde la reestructura del 2026-10-14 la técnica está siempre a la vista
   * en el panel del tamaño: ya no hay plegado que abrir. */
  /* Desde el 2026-10-20 la técnica va plegada: su cabeza dice la elegida. Desde
   * v44 · P6 vive en «Más opciones». */
  await abrirMasOpcionesTamano(page);
  await page.getByTestId("plegable-tecnica").locator("summary").click();
  const elegida = page.getByRole("button", { name: "Bordado dry action", exact: true });
  await expect(elegida).toHaveAttribute("aria-pressed", "true");
});

test("el fondo y los hilos quedan decididos por omisión, y así se dice", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await esperarResultado(page);

  /* NI LA PARADA DEL FONDO NI «SÍ, SON ESOS HILOS»: el sistema aplicó su
   * propuesta. El renglón del logotipo lo dice sin abrir nada, y el portal lo
   * enseña como ya decidido, con su «Cambiar». */
  await expect(page.getByTestId("elegir-fondo-quitado")).toHaveCount(0);
  await expect(page.getByTestId("estado-logo-detalle")).toContainText(/fondo/);
  /* EL PORTAL YA NO SE ABRE DESDE EL FLUJO: «Corregir algo» abre el ARREGLO
   * DEL LOGOTIPO (Diego, 2026-10-23; `onCorregir` en paso3/Logo.tsx), y el
   * fondo ya no se elige ahí: vive en el estudio de los hilos, que abre «Hilos
   * y fondo» (Diego, 2026-11-13). Ahí es donde tiene que verse decidido: el
   * fondo final ya trae valor y uno de los tres fondos está elegido, y los
   * hilos dejan seguir sin una parada de «sí, son esos hilos». */
  await botonCorregirLogotipo(page).click();
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  /* Estudio limpio (v44 · P6): el fondo va en «Zoom y fondo». */
  const zoomYFondo = page.getByTestId("mas-opciones-hilos-vista-abrir");
  if (await zoomYFondo.isVisible()) await zoomYFondo.click();
  const fondos = page.getByRole("group", { name: "Fondo del logotipo" });
  await expect(fondos).toHaveAttribute("data-fondo-final", /^(transparente|claro|oscuro)$/);
  await expect(fondos.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByTestId("hilos-continuar")).toBeEnabled();
});

test("el paso 3 dice en qué va el logotipo sin abrir nada", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await seguirDesdeElResultado(page);
  /* Cuántos hilos y cuánto cuesta la digitalización, en el renglón del
   * logotipo: antes había que entrar al estudio solo para enterarse.
   * Sub-pasos (af102ae): mientras el logotipo sigue abierto lo dice su
   * tarjeta; al pasar al tamaño lo dice el renglón contestado. */
  /* Desde el 2026-10-07 el botón de Hilos lleva directo a Tamaño (Diego): la
   * tarjeta del logotipo ya no queda abierta; lo dice el renglón contestado. */
  await alTamanoEnLaPrenda(page);
  /* «TAMAÑO EN UN SOLO MENÚ» (Diego, 2026-10-15): en 4.3 ya no se pinta el
   * renglón contestado `estado-logo`; el logotipo vive en el inspector y su
   * «Editar» devuelve a la tarjeta del logotipo, que dice lo mismo. */
  await expect(page.getByTestId("posicion-del-inspector")).toBeVisible();
  /* EL ARREGLO DEL LOGOTIPO (Diego, 2026-10-23) sustituye, para el arte del
   * cliente, a la tarjeta que traía `estado-logo-detalle` (igual que en
   * v36-integracion-camino-corto). Lo que se protege sigue: sin abrir nada, el
   * inspector de 4.3 dice cuánto cuesta la digitalización, y «Editar» lleva al
   * arreglo, que dice cuántos hilos trae. */
  await expect(page.getByTestId("aviso-digitalizacion")).toContainText(/digitalización/i);
  await expect(page.getByTestId("aviso-digitalizacion")).toContainText(/\$\d/);
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible();
  await expect(page.getByTestId("arreglo-hilos")).toContainText(/Hilos\s*\d+/);
});

/* Limpieza del 2026-10-15: «Bordados del pedido» ya no va bajo el estudio; el
 * desglose por prenda vive sólo en el cierre. */
test("el estudio ya no repite el detalle de los bordados del pedido", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await seguirDesdeElResultado(page);
  await expect(page.getByTestId("detalle-bordados")).toHaveCount(0);
});

test("una prenda sin posiciones en el catálogo lo dice antes de que nadie firme", async ({
  page,
}) => {
  /* EL DEFECTO QUE ESTA PRUEBA FIJA, y era de los caros.
   *
   * El estudio del bordado montaba `modelo="PLCGCCFJ62"` escrito a mano: un
   * Polo Caballero. Daba igual que el cliente hubiera pedido una bata clínica
   * —la medida máxima, el aro, la clave de tamaño y EL PRECIO salían de las
   * posiciones de ese polo, y nada en pantalla lo decía—.
   *
   * El catálogo de posiciones del ERP cubre un tipo de prenda de ocho: alcanza
   * para 18 de las 512 del catálogo. Con el SKU real, las otras 494 se quedan
   * sin posiciones propias, y eso NO es una regresión: es el hueco que estaba
   * tapado. Lo que esta prueba exige es que se vea. */
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  /* UNA PRENDA QUE EL ERP DE VERDAD DEJA SIN POSICIONES. Hasta el primer
   * volcado real del ERP (7f0a555) era una BATA; desde entonces la bata tiene
   * posiciones propias (5 782 de pvuPosicionPrenda) y el aviso, con razón, ya no
   * sale para ella. De las 512 quedan 14 sin posiciones: 7 de calzado, 6
   * hospitalarias JQCS y 1 blusa, y solo el calzado es cotizable (las otras 7
   * no tienen precio en la lista OFICIAL y no llegan al carrito). Esta bota es
   * una de esas 7: `posicionesDeLaPrenda("ZA238B0CRU").medidaSinVerificar`.
   * El calzado no tiene foto (campo vacío), así que se abre por su tarjeta. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("ZA238B0CRU");
  await page.waitForTimeout(900);
  /* Un SKU exacto abre la ficha solo (igual que `alCarrito`). */
  const abierta =
    (await page.getByLabel(/Cantidad exacta talla/i).count()) > 0 ||
    (await page.getByTestId("chip-talla").count()) > 0;
  /* DESDE EL 2026-10-13 EL CALZADO NO SE OFRECE (sin foto: `seOfrece` /
   * `ESCONDER_SIN_FOTO` en catalogo-oficial.ts), y las 7 cotizables sin
   * posiciones son justo esas botas: hoy ninguna prenda que se puede pedir
   * cae en este aviso (las otras 10 sin posiciones no tienen precio y no
   * llegan al carrito). Si la búsqueda no la encuentra, el caso no tiene
   * camino en mostrador: se declara y se salta, y vuelve solo el día que una
   * prenda así se ofrezca otra vez. */
  test.skip(
    !abierta && (await page.locator("ul.grid > li button").count()) === 0,
    "ZA238B0CRU no se ofrece desde el 13-oct (sin foto) y ninguna prenda ofrecida y cotizable queda sin posiciones",
  );
  if (!abierta) await page.locator("ul.grid > li button").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  /* DESDE LOS SUB-PASOS DEL ESTUDIO (2026-10-20) «¿Dónde va el bordado?» vive
   * en «2 Estudio de bordado», que no abre sin un logotipo o texto (1
   * Logotipo: «Elige al menos un logotipo o escribe un texto para
   * continuar»). Se sube el arte y se sigue hasta la pestaña «Posición». Y
   * desde el 2026-11-06 lo sin foto se ofrece otra vez (`ESCONDER_SIN_FOTO =
   * false`), así que esta bota vuelve a tener camino en mostrador. */
  await subirArte(page);
  await seguirDesdeElResultado(page);
  await expect(page.getByTestId("paso-2")).toBeVisible();

  /* SE COMPRUEBA ANTES DE ELEGIR LA PARTE, y no después, por dos razones: al
   * elegirla el bloque se contrae —el aviso sigue en el DOM pero deja de
   * verse—, y sobre todo porque es AL ELEGIR DÓNDE VA cuando importa saber que
   * el máximo con el que se va a medir no sale de esta prenda. Después ya es
   * tarde: la medida ya se calculó.
   *
   * Y SE DICE con la prenda por su nombre. No «faltan datos»: qué prenda es,
   * qué está cargado, y que esa medida no está verificada. */
  const aviso = page.getByTestId("prenda-sin-posiciones");
  await expect(aviso).toBeVisible();
  /* Ya no se mide contra un Polo Caballero escrito a mano: se nombra la
   * prenda del pedido y se cita el volcado del ERP. */
  await expect(aviso).toContainText(/BOTA PETROLERA|ZA238B0CRU/);
  await expect(aviso).toContainText(/pvuPosicionPrenda/);
  await expect(aviso).toContainText(/no está verificada|NO está verificada/);
  await expect(aviso).toContainText(/confírmala antes de cerrar/);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));

/* CAJAS INTELIGENTES (Diego, 2026-10-13): ancho y alto libres y el tamaño del
 * ERP en que entra, al momento (derivarTamano: bordado ≤13 Chico, ≤20 Mediano). */
test("escribir ancho y alto dice solo en qué tamaño entra el logotipo", async ({ page }, info) => {
  /* «MEDIDA LIBRE DEL LOGOTIPO» (Diego, 2026-10-15): las cajas de ancho y alto
   * viven ahora en el inspector de 4.3, y lo que rebasa la posición ya no se
   * topa en silencio (`medida-topada`). Desde el 2026-11-06 se ajusta al aro
   * y lo dice (ver abajo). */
  await hastaElPaso3(page);
  await subirArte(page);
  await seguirDesdeElResultado(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  const cajas = page.getByTestId("medida-libre");
  await expect(cajas).toBeVisible();
  const tamano = page.getByTestId("medida-libre-clase");
  const alto = page.getByTestId("medida-libre-alto");
  const ancho = page.getByTestId("medida-libre-ancho");
  const error = page.getByTestId("medida-libre-error");
  /* NO CABE → SE AJUSTA SOLO Y LO EXPLICA (DEFINIDO 2026-11-24 tarde, «Lo que
   * el ERP no acepta se ajusta solo, con explicación»; sustituye el «bloquear
   * sin ajustar» de la mañana, orden 11). MIENTRAS se escribe, lo que no cabe
   * sale en ROJO y «Generar» se apaga; al pausar, salir del campo o Enter se
   * baja a lo más cercano que cabe conservando la proporción y la mini ventana
   * dice «Pediste → Quedó» con «Aceptar». Pecho izquierdo talla CH topa en
   * 13 cm. Se escribe un solo lado: el otro sale de la proporción del arte. */
  const cm = async (l: typeof alto) => Number((await l.inputValue()).replace(",", "."));
  /* DESDE EL 2026-11-25 (tarde) NADA SE QUEDA EN ROJO (DEFINIDO «Lo que no cabe
   * en el bastidor lo resuelve el sistema», `AjusteAlBastidor`): la medida que
   * no cabe baja al máximo del bastidor en cuanto llega al pedido, así que el
   * rojo de «mientras se escribe» (24-nov, vuelta 3) ya no llega a pintarse y
   * «Generar» no se queda apagado por la medida. Lo que sigue igual: la mini
   * ventana «Pediste → Quedó». */
  /* C46 (2026-12-21): tras la pausa NO se ajusta solo: sale el aviso con
   * opciones y la medida escrita se queda en el campo. Mientras no cabe,
   * «Generar» no se ofrece habilitado (`fueraDelBastidor`); al ajustar, sí. */
  await ancho.fill("16");
  const ajuste = page.getByTestId("medida-no-cabe-opciones");
  await expect(ajuste).toBeVisible();
  await expect(ajuste).toContainText("16.0 ×");
  expect(await cm(ancho)).toBe(16);
  await cajas.screenshot({ path: info.outputPath("cajas-ajustada.png") });
  /* «Ajustar a…» sí la baja, porque la persona lo escogió. */
  await page.getByTestId("medida-opcion-ajustar").click();
  await expect(ajuste).toHaveCount(0);
  await expect.poll(() => cm(ancho)).toBeLessThanOrEqual(13);
  expect(await cm(ancho)).toBeGreaterThan(10);
  await expect(page.getByTestId("generar-bordado")).toBeEnabled();
  /* Con Enter, sin esperar la pausa, igual sale el aviso; «Dejarla» no la toca. */
  for (let k = 0; k < 3; k++) {
    await ancho.fill("16");
    await ancho.press("Enter");
    await expect(ajuste).toBeVisible();
    await page.getByTestId("medida-opcion-dejar").click();
    await expect(ajuste).toHaveCount(0);
    expect(await cm(ancho)).toBe(16);
  }
  await ancho.fill("8");
  await ancho.press("Enter");
  /* Dentro del máximo: 8 cm es Chico, la proporción se respeta y no hay aviso. */
  await ancho.fill("8");
  await expect.poll(async () => 8 / (await cm(alto))).toBeCloseTo(3, 0);
  await expect(tamano).toHaveText(/Entra en Chico/);
  await expect(error).toHaveCount(0);
});
