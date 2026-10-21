import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, abrirAccionesDelLogotipo } from "./entrar";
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
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  /* «Bordar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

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

/* LA PARADA OBLIGATORIA DEL ARTE.
 *
 * Este archivo afirmaba que AJUSTAR LOGOTIPO abría directo en el acto 1, con
 * el bastidor ya dibujado. Ese comportamiento quedó superado: el recorte y el
 * fondo son decisiones sobre el arte de un cliente y ninguna es del código, así
 * que antes del acto 1 se pasa por el portal y se confirman a mano. Son tres
 * toques, ninguno preseleccionado, y hasta que se dan no hay medida que cobrar.
 *
 * Lo que las pruebas de aquí siguen midiendo —la rueda, los botones del dial,
 * el encuadre, el retoque, los cierres de cada acto— no cambió ni una coma:
 * sólo cambió cómo se llega.
 */
async function pasarPorElPortal(page: Page) {
  const portal = page.getByTestId("portal-del-logotipo");
  await expect(portal).toBeVisible({ timeout: 30_000 });

  await expect(page.getByTestId("caja-del-recorte")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("confirmar-recorte").click();

  /* EL FONDO YA VIENE DECIDIDO: el camino automático aplicó la propuesta del
   * sistema y la anotó «por omisión». El portal la enseña con su «Cambiar»;
   * si por algo no llegó, se contesta aquí como antes. */
  const yaDecidido = page.getByTestId("fondo-ya-decidido");
  const quitar = page.getByTestId("elegir-fondo-quitado");
  await expect(yaDecidido.or(quitar).first()).toBeVisible();
  if (!(await yaDecidido.isVisible())) await quitar.click();

  /* El trazo sale o no sale, y las dos salidas son legítimas: si sale se
   * confirma el vector; si no, se sigue con el recorte plano marcado
   * `sin-vectorizar`, que es la ruta de escape que el portal ya trae. Las dos
   * cuestan un toque y las dos cierran la parada. */
  const confirmar = page.getByTestId("confirmar-vector");
  const seguir = page.getByTestId("seguir-sin-vectorizar");
  await expect(confirmar.or(seguir).first()).toBeVisible({ timeout: 45_000 });
  await confirmar.or(seguir).first().click();

  await expect(portal).toHaveCount(0);
}

/* EL CAMINO AUTOMÁTICO · la foto se trabaja sola y el resultado queda a la
 * vista. Seguir es un toque; corregir abre el ajuste de siempre. */
async function esperarResultado(page: Page) {
  const r = page.getByTestId("resultado-del-logotipo");
  await expect(r).toBeVisible({ timeout: 60_000 });
  return r;
}
async function seguirDesdeElResultado(page: Page) {
  await esperarResultado(page);
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
}
async function abrirDesdeElResultado(page: Page) {
  await esperarResultado(page);
  await page.getByTestId("resultado-corregir").click();
  await expect(page.getByTestId("hilos-pantalla-completa")).toBeVisible();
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
  /* Diego, 2026-10-20: una sola imagen y sus tres fondos (antes, tres imágenes). */
  await expect(r.locator(".br-una__marco img")).toHaveCount(1);
  await expect(
    r.getByRole("radiogroup", { name: "Fondo del logotipo" }).getByRole("radio"),
  ).toHaveCount(3);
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

test("corregir algo abre el estudio con el mapa ya puesto", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await abrirDesdeElResultado(page);

  /* ABRE EN EL PORTAL, NO EN EL ACTO 1 — y los tres actos se ven pero no se
   * pueden tocar: si se pudiera saltar a «De qué color», la parada no sería
   * parada y lo automático volvería a ser el camino por omisión. */
  await expect(page.getByTestId("estudio-de-bordado")).toHaveAttribute("data-portal", "abierto");
  await expect(page.getByTestId("pestana-hilos")).toBeDisabled();
  /* Y EL BASTIDOR NO ESTORBA MIENTRAS TANTO: el comparador del portal y el del
   * aro son el mismo bloque, y dos a la vez son dos respuestas a la pregunta
   * «¿se le movió algo al logotipo?». */
  await expect(page.getByTestId("previa-del-aro")).toBeHidden();

  await pasarPorElPortal(page);

  /* Y PASADA LA PARADA, el acto 1 de siempre: la respuesta de mostrador y el
   * bastidor a escala. */
  await expect(page.getByTestId("respuesta")).toBeVisible();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
  await expect(page.getByTestId("aro-elegido")).toContainText(/Bastidor de|Sin bastidor/);

  /* Y la pestaña de hilos NO arranca vacía: llega con lo que ya se leyó. Nadie
   * vuelve a tocar "leer los colores" para ver lo mismo. */
  await page.getByTestId("pestana-hilos").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await expect(page.locator(".hl-chip").first()).toBeVisible();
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
  /* Desde el 2026-10-20 la técnica va plegada: su cabeza dice la elegida. */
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
  await page.getByTestId("resultado-corregir").click();
  await page.getByTestId("portal-del-logotipo").waitFor({ timeout: 30_000 });
  await page.getByTestId("confirmar-recorte").click();
  await expect(page.getByTestId("fondo-ya-decidido")).toBeVisible();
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
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await expect(page.getByTestId("estado-logo-detalle")).toContainText(/hilos/);
  await expect(page.getByTestId("estado-logo-detalle")).toContainText(/digitalización \$/);
});

test("el bastidor enseña el arte real adentro, no un rectángulo", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await abrirDesdeElResultado(page);
  await pasarPorElPortal(page);
  /* Un aro de 13 cm y un logotipo de 8 × 4 son dos números que no dicen nada
   * hasta que se ve uno dentro del otro. */
  await expect(page.getByTestId("logo-en-el-aro")).toBeVisible();
});

test("elegir el lugar no avanza solo: se pasa a los colores con un toque", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  /* DESDE EL 2026-10-15 EL LUGAR SE DECIDE EN 4.2 «DÓNDE VA», y el logotipo
   * del 4.1 llega sin posición. Por el camino de Diego: 4.1 → 4.2 (Pecho
   * izquierdo) → 4.3, y desde el inspector, «Editar» → abrir el estudio. */
  await seguirDesdeElResultado(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await page.getByTestId("abrir-hilos").first().click();
  await expect(page.getByTestId("hilos-pantalla-completa")).toBeVisible();
  await pasarPorElPortal(page);
  await expect(page.getByTestId("pestana-donde")).toHaveAttribute("aria-current", "step");

  /* EL LUGAR SE MUDÓ DETRÁS DE «¿HAY QUE CORREGIR…?», Y ES A PROPÓSITO.
   *
   * El lugar y la talla se contestan en pasos anteriores del pedido; cuando
   * este acto abre, el sistema YA resolvió el ajuste con esas respuestas.
   * Volver a ponerlas delante era cobrar dos veces la misma decisión, así que
   * ahora el acto abre con lo que el sistema HIZO —el recorte, la previa en la
   * prenda, la cadena en imágenes— y las tres preguntas quedan a un toque.
   *
   * Elegir el lugar YA NO termina el acto (lo pidió Diego: la pantalla se le
   * iba sola). Se queda en «dónde» y se pasa a los colores con el botón. */
  await page.getByTestId("corregir-el-ajuste").click();
  await page.getByTestId("lugar-Pecho-derecho").click();
  await expect(page.getByTestId("pestana-donde")).toHaveAttribute("aria-current", "step");
  await page.getByTestId("continuar-donde").click();
  await expect(page.getByTestId("pestana-hilos")).toHaveAttribute("aria-current", "step");
});

/* Limpieza del 2026-10-15: «Bordados del pedido» ya no va bajo el estudio; el
 * desglose por prenda vive sólo en el cierre. */
test("el estudio ya no repite el detalle de los bordados del pedido", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await seguirDesdeElResultado(page);
  await expect(page.getByTestId("detalle-bordados")).toHaveCount(0);
});

/** La medida que el bastidor dice tener, en centímetros de ancho. */
async function anchoDibujado(page: Page): Promise<number> {
  const t = await page.getByTestId("previa-del-aro").innerText();
  const m = /Queda de\s+([\d.]+)\s*×/.exec(t);
  if (!m) throw new Error(`No se pudo leer la medida de: ${t}`);
  return Number(m[1]);
}

/* LA VÍA HD CORRE EN PARALELO (`src/lib/logo-hd.ts`) y, si se acepta, cambia
 * el PNG del logotipo cuando termina. Una prueba que compara el `src` del aro
 * contra el de la llegada tiene que esperar a que la HD se asiente: si no, bajo
 * carga captura el recorte rápido y luego la HD lo sustituye. Termina en uno de
 * tres estados visibles: aceptada (sello), para revisar, o sin HD. */
async function esperarQueLaHdSeAsiente(page: Page) {
  const r = await esperarResultado(page);
  /* El aviso de la HD ya no se pinta (Diego, 2026-10-16): el estado viaja en
   * atributos del resultado. */
  await expect(r).toHaveAttribute("data-hd", /aceptada|revisar|sin-hd/, { timeout: 60_000 });
}

async function abrirElEstudio(page: Page, { conHdAsentada = false } = {}) {
  await hastaElPaso3(page);
  await subirArte(page);
  if (conHdAsentada) await esperarQueLaHdSeAsiente(page);
  await abrirDesdeElResultado(page);
  /* EL ESTUDIO ABRE EN EL PORTAL. Nada de lo que estas pruebas miden ocurre
   * antes de la parada, así que se recorre aquí, una sola vez, y cada prueba
   * empieza donde empezaba: en el acto 1, con el bastidor dibujado. */
  await pasarPorElPortal(page);
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
}

test("la rueda del mouse sobre el logotipo cambia su tamaño real", async ({ page }) => {
  await abrirElEstudio(page);
  const antes = await anchoDibujado(page);

  /* Hacia abajo achica. Se mide aquí porque achicar siempre se puede: crecer
   * topa en el máximo de la posición, que es justo lo que debe topar. */
  await page.getByTestId("lienzo-del-aro").hover();
  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => anchoDibujado(page), { message: "la rueda no achicó el logotipo" })
    .toBeLessThan(antes);

  const chico = await anchoDibujado(page);
  await page.mouse.wheel(0, -120);
  await expect
    .poll(() => anchoDibujado(page), { message: "la rueda no agrandó el logotipo" })
    .toBeGreaterThan(chico);

  /* No es un zoom: lo que cambió es la medida con la que se va a bordar, y por
   * eso la respuesta de mostrador cambió con ella. */
  await expect(page.getByTestId("respuesta")).toContainText(/cm/);
});

test("los botones hacen lo mismo que la rueda, para la tablet", async ({ page }) => {
  await abrirElEstudio(page);
  const antes = await anchoDibujado(page);
  await page.getByTestId("achicar-logo").click();
  await expect.poll(() => anchoDibujado(page)).toBeLessThan(antes);
  const chico = await anchoDibujado(page);
  await page.getByTestId("agrandar-logo").click();
  await expect.poll(() => anchoDibujado(page)).toBeGreaterThan(chico);
});

test("el arte se recorta solo, sin que nadie lo pida", async ({ page }) => {
  await abrirElEstudio(page);

  /* Lo que se monta en el bastidor es SIEMPRE el arte preparado —recortado a
   * sus límites y convertido al PNG del sistema—, no el archivo como salió del
   * celular. Por eso el antes y el después existen desde el primer momento:
   * no hacen falta botones ni retoques para que el recorte ocurra. */
  /* SE DISTINGUE POR `data-version`, NO POR EL TIPO DE ARCHIVO.
   *
   * Antes esta prueba separaba el «después» del «antes» mirando si la data URL
   * empezaba en jpeg o en png: el arte preparado salía aplanado a JPG y el
   * original venía como PNG del celular. Ese truco dejó de servir cuando el
   * arte preparado pasó a ser PNG con alfa —que es como está el arte real ya
   * digitalizado del ERP, medido sobre 210 muestras—, y menos mal: era un
   * discriminante prestado. Los dos son PNG ahora, y lo que de verdad dice cuál
   * se está viendo es el atributo que `PreviaDelAro` ya pone. */
  const enElAro = page.getByTestId("logo-en-el-aro");
  await expect(enElAro).toHaveAttribute("data-version", "despues");
  await expect(enElAro).toHaveAttribute("src", /^data:image\/png/);
  await expect(page.getByTestId("antes-y-despues")).toBeVisible();

  await page.getByTestId("ver-antes").click();
  await expect(enElAro).toHaveAttribute("data-version", "antes");

  /* Y SE ENSEÑA QUÉ SE LE HIZO, PERO YA NO SE LEE: SE VE.
   *
   * Esto comprobaba una lista de seis renglones de texto —«Recortado a 299 ×
   * 99 px», «los límites se marcaron con 4 puntos de contorno»—. Era cierto y
   * era ilegible de pie frente a un cliente, así que la misma cadena se cuenta
   * ahora con las miniaturas de cada paso que el compilador ya producía:
   * recibida, sin fondo, recortada, con puntada.
   *
   * La bitácora en palabras no se perdió —sigue en `Resultado.bitacora` y la
   * consume la ficha impresa, que es papel y ahí sí se lee—; lo que cambió es
   * que dejó de ser lo que se le enseña al cliente en pantalla. */
  const proceso = page.getByTestId("proceso-en-imagenes");
  await expect(proceso).toBeVisible();
  await expect(page.getByTestId("paso-recibida")).toBeVisible();
  await expect(page.getByTestId("paso-recortada")).toBeVisible();

  /* Y el recorte se enseña enfrentado al original, arriba del todo: es lo
   * primero que ve quien atiende y lo primero que ve el cliente. */
  await expect(page.getByTestId("recorte-antes")).toBeVisible();
  await expect(page.getByTestId("recorte-despues")).toBeVisible();
});

test("el logotipo arranca a la medida del vector y llena el bastidor", async ({ page }) => {
  await abrirElEstudio(page);

  /* ESTA PRUEBA CAMBIÓ DE INTENCIÓN, Y HAY QUE DECIRLO.
   *
   * Afirmaba que el arte arrancaba «escalado al máximo del bastidor»: el
   * encuadre lo hacía el sistema solo, midiendo la DIAGONAL contra el aro sobre
   * la proporción de los píxeles del archivo. Desde que el portal es parada
   * obligatoria, la medida de arranque ya no se deriva de píxeles: sale del
   * VECTOR, en milímetros, contra el lienzo de la posición, y la confirma una
   * persona. Eso es lo que se pidió y esta prueba ya no puede afirmar lo otro.
   *
   * LO QUE SÍ SIGUE VALIENDO es lo que motivaba aquella afirmación —un logotipo
   * chico en medio de un bastidor de 13 cm es una prenda que se ve mal y una
   * partida que se cobra de menos— y se comprueba con la regla del propio ERP:
   * el LADO MAYOR contra el diámetro (`ValidaExcedeMedidas`), que es con la que
   * el sistema acepta o reduce. La diagonal es la otra regla, la geométrica, y
   * cuál manda es un hueco declarado en `ajuste-logo.ts`: la pantalla lo dice
   * en la franja («no cabe entero en el bastidor») en vez de elegir a escondidas. */
  const aro = await page.getByTestId("aro-elegido").innerText();
  const cmAro = Number(/([\d.]+)\s*cm/.exec(aro)![1]);
  const texto = await page.getByTestId("previa-del-aro").innerText();
  const [, ancho, alto] = /Queda de\s+([\d.]+)\s*×\s*([\d.]+)/.exec(texto)!;
  const ladoMayor = Math.max(Number(ancho), Number(alto));

  expect(ladoMayor).toBeLessThanOrEqual(cmAro + 0.05);
  /* «Al máximo» quiere decir que toca: a menos del 95 % ya no está encuadrado. */
  expect(ladoMayor).toBeGreaterThan(cmAro * 0.95);

  /* Y EL SISTEMA DICE DE DÓNDE SALIÓ ESA MEDIDA, que es el fondo de la
   * afirmación vieja: no se escala ni se mide en silencio. */
  await expect(page.getByTestId("revisar-el-arte")).toContainText(/la medida sale del vector/i);
});

test("el máximo cambia con la talla, y el logotipo lo sigue", async ({ page }) => {
  await abrirElEstudio(page);
  const medida = async () => {
    const t = await page.getByTestId("previa-del-aro").innerText();
    return /Queda de\s+([\d.]+)/.exec(t)![1];
  };
  const enGrande = await medida();

  /* El máximo está tabulado talla por talla: cambiar de talla puede cambiar el
   * tamaño del logotipo, y el encuadre tiene que recalcularse con el de ESA
   * talla y no heredar el de la anterior. */
  /* La talla también se plegó: ver la nota de «elegir el lugar pasa solo a los
   * colores». Se abre y se toca; lo que se mide después es idéntico. */
  await page.getByTestId("corregir-el-ajuste").click();
  const tallas = page.getByTestId("tallas").locator("button");
  await tallas.first().click();
  await expect(page.getByTestId("respuesta")).toBeVisible();
  const enChica = await medida();

  /* Igual o más chico, nunca mayor que el de la talla grande. */
  expect(Number(enChica)).toBeLessThanOrEqual(Number(enGrande));
  const aro = await page.getByTestId("aro-elegido").innerText();
  const cmAro = Number(/([\d.]+)\s*cm/.exec(aro)![1]);
  expect(Number(enChica)).toBeLessThanOrEqual(cmAro);
});

test("una vez preparado el arte, el bastidor enseña el antes y el después", async ({ page }) => {
  /* «Ajustar logotipo» vuelve a preparar la foto con la posición elegida
   * (otros parámetros: el caché de una sola pasada no la ahorra) y espera a
   * que termine; con la regresión repartida en workers no cabe en 45 s.
   * El reloj se triplica; ninguna afirmación cambia. */
  test.slow();
  await abrirElEstudio(page);
  await page.getByTestId("retocar-arte").click();
  const compilador = page.getByTestId("compilador-en-linea");
  /* El nombre ya no se pide; si el campo sigue, es opcional. */
  const nombre = compilador.getByPlaceholder(/Mantenimiento/i);
  if (await nombre.count()) await nombre.fill("PRUEBA");
  await compilador.getByRole("button", { name: /^Ajustar logotipo$/i }).click();
  /* Con una imagen que llena el cuadro el recorte sale dudoso, que es el caso
   * de todos los dias: el arte preparado se usa igual, con el aviso puesto. */
  const usar = compilador.getByTestId("usar-aunque-dudoso");
  const limpio = compilador.getByRole("button", { name: /USAR LOGOTIPO/i });
  await expect(usar.or(limpio).first()).toBeVisible({ timeout: 60_000 });
  await usar.or(limpio).first().click();

  /* Lo que se borda es el arte preparado, y eso es lo que se dibuja adentro. */
  await expect(page.getByTestId("antes-y-despues")).toBeVisible();
  await expect(page.getByTestId("logo-en-el-aro")).toHaveAttribute("data-version", "despues");
  await page.getByTestId("ver-antes").click();
  await expect(page.getByTestId("logo-en-el-aro")).toHaveAttribute("data-version", "antes");

  /* Y el retoque NO es arte nuevo del cliente: no vuelve a saludar encima del
   * estudio ni tira la medida que el propio retoque acaba de fijar. */
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
});

test("al generar el ajuste, el bastidor lo enseña sin tener que aceptarlo", async ({ page }) => {
  /* El mismo «Ajustar logotipo» que la prueba de arriba: vuelve a preparar la
   * foto, y con la regresión repartida en workers no cabe en 45 s. */
  test.slow();
  /* `alLlegar` se compara al final: se lee con la HD ya asentada. */
  await abrirElEstudio(page, { conHdAsentada: true });
  const enElAro = page.getByTestId("logo-en-el-aro");
  /* Arranca con el arte ya preparado por el recorte automático. */
  await expect(enElAro).toHaveAttribute("data-version", "despues");
  const alLlegar = await enElAro.getAttribute("src");

  await page.getByTestId("retocar-arte").click();
  const compilador = page.getByTestId("compilador-en-linea");
  /* El nombre ya no se pide; si el campo sigue, es opcional. */
  const nombre = compilador.getByPlaceholder(/Mantenimiento/i);
  if (await nombre.count()) await nombre.fill("PRUEBA");
  await compilador.getByRole("button", { name: /^Ajustar logotipo$/i }).click();

  /* Ver el resultado dentro del aro ANTES de aceptarlo es el punto: el paso
   * existe para no tener que decidir a ciegas.
   *
   * SE ESPERA A QUE EL AJUSTE TERMINE, no a un atributo que ya era cierto.
   * `data-version="despues"` ya estaba puesto ANTES del clic (el recorte
   * automático), así que no esperaba nada, y el `src` se comprobaba con los
   * 10 s por omisión mientras la preparación tarda más bajo carga. El aviso
   * «previa sin aplicar» sólo existe cuando hay previa: esa es la señal. */
  await expect(page.getByTestId("previa-sin-aplicar")).toBeVisible({ timeout: 60_000 });
  await expect(enElAro).toHaveAttribute("data-version", "despues");
  await expect(enElAro).toHaveAttribute("src", /^data:image\/png/);
  await expect(page.getByTestId("antes-y-despues")).toBeVisible();

  /* Y se dice que es una vista, no una decisión. */
  await expect(page.getByTestId("previa-sin-aplicar")).toContainText(/Todavía no se aplica/i);

  /* Cerrar el retoque sin aceptar no deja el fantasma puesto: el aro vuelve al
   * arte que de verdad tiene el pedido. */
  await page.getByTestId("retocar-arte").click();
  await expect(page.getByTestId("previa-sin-aplicar")).toHaveCount(0);
  await expect(enElAro).toHaveAttribute("src", alLlegar!);
});

test("cada paso del estudio se cierra con su propio botón", async ({ page }) => {
  await abrirElEstudio(page);
  await expect(page.getByTestId("pestana-donde")).toHaveAttribute("aria-current", "step");

  /* El lugar de todos los días ya viene puesto, así que nadie lo toca y el
   * avance automático no se dispara: sin este botón el paso no tenía salida
   * hacia adelante y había que subir a la pestaña de al lado. */
  await page.getByTestId("continuar-donde").click();
  await expect(page.getByTestId("pestana-hilos")).toHaveAttribute("aria-current", "step");

  await page.getByTestId("continuar-hilos").click();
  await expect(page.getByTestId("pestana-resumen")).toHaveAttribute("aria-current", "step");

  /* Y el último paso termina el bordado y devuelve al pedido. */
  await page.getByTestId("finalizar-bordado").click();
  await expect(page.getByTestId("hilos-pantalla-completa")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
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
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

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
   * topa en silencio (`medida-topada`): sale en ROJO y no deja generar. */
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
  /* Pecho izquierdo topa en 13 cm: lo que se escriba de más se dice. */
  await alto.fill("8");
  await ancho.fill("16");
  await expect(error).toBeVisible();
  await expect(error).toContainText(/el máximo en .+ talla .+ es /);
  const color = await error.evaluate((el) => getComputedStyle(el).color);
  const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  expect(r).toBeGreaterThan(150);
  expect(g).toBeLessThan(110);
  expect(b).toBeLessThan(110);
  /* Desde el 16-oct (Diego) fuera de límite avisa y deja continuar. */
  await expect(error).toContainText(/Puedes continuar/);
  await expect(page.getByTestId("generar-bordado")).toBeEnabled();
  await cajas.screenshot({ path: info.outputPath("cajas-topada.png") });
  /* Dentro del máximo: 8 cm es Chico y ya no hay aviso. */
  await alto.fill("4");
  await ancho.fill("8");
  await expect(tamano).toHaveText(/Entra en Chico/);
  await expect(error).toHaveCount(0);
});
