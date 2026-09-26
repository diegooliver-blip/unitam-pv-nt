import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* Lo que pasa cuando el cliente sube su logotipo.
 *
 * El sistema tiene que llegar con el trabajo hecho: recibir el arte, leer sus
 * colores solo, y pedir lo único que es de la persona — que confirme. El
 * estudio de hilos existe para corregir, no para empezar.
 */

async function hastaElPaso3(page: Page) {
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
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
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
  /* La cantidad por talla ya no son burbujas: es un campo por talla. */
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
  /* «Personalizar» agrega la prenda y abre el estudio con ella. «Al carrito»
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
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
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

  await expect(page.getByTestId("razon-del-fondo")).toBeVisible();
  await page.getByTestId("elegir-fondo-quitado").click();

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

test("al subir el arte, el sistema saluda y ya trae los colores leídos", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);

  const panel = page.getByTestId("recibimos-tu-logo");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("¡Recibimos tu logo!");
  /* Se ve cómo lo subió, sin haberle pedido nada a nadie. */
  await expect(page.getByTestId("previa-recibida")).toBeVisible();

  /* Y los colores salen SOLOS: nadie tocó "leer los colores". */
  await expect(page.getByTestId("cuantos-hilos")).toContainText(/encontró/i);
  const detectados = page.getByTestId("hilos-detectados").locator("li");
  expect(await detectados.count()).toBeGreaterThanOrEqual(3);
  await expect(detectados.first()).toContainText(/confianza (alta|media|baja)/);

  /* ── Y NO TAPA EL PEDIDO ──────────────────────────────────────────────
   *
   * ESTO AFIRMABA LO CONTRARIO: que el panel medía exactamente la pantalla. Era
   * cierto y era la decisión de entonces —«ocupa la pantalla, no una tarjeta»—.
   *
   * La decisión cambió, y la pidió mostrador con estas palabras: «no me gusta
   * que todo se haga en una ventana completamente externa al proceso del
   * bordado, ¿por qué no puedo hacer todo en el mismo formulario pero
   * presentado poco a poco?». Una pantalla completa encima tapa el cliente, las
   * prendas y el total justo cuando hay que enseñárselos al cliente que está
   * enfrente.
   *
   * Lo que se comprueba ahora es lo inverso: la recepción es un paso DENTRO del
   * formulario, y la ficha del pedido sigue a la vista mientras se contesta. */
  await expect(panel).toHaveAttribute("data-en-linea", "true");

  const vp = page.viewportSize()!;
  const caja = (await panel.boundingBox())!;
  expect(caja.width).toBeLessThan(vp.width);
  await expect(page.getByTestId("ticket-del-pedido")).toBeVisible();
});

test("confirmar cierra; ajustar abre el estudio con el mapa ya puesto", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });

  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("hilos-pantalla-completa")).toBeVisible();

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
  await expect(page.getByTestId("areas").locator("li").first()).toBeVisible();
});

test("la técnica que viene puesta es bordado dry action", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();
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
   * pintura, y no se rompe la próxima vez que cambie la paleta. */
  const elegida = page.getByRole("button", { name: "Bordado dry action", exact: true });
  await expect(elegida).toHaveAttribute("aria-pressed", "true");
});

test("el hilo se cambia ahí mismo, sin ir a otra pantalla", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  const renglon = page.getByTestId("detectado-area-1");
  await expect(renglon).toBeVisible({ timeout: 30_000 });
  await expect(renglon).toHaveAttribute("data-origen", "sugerido");

  /* Corregir el hilo es la acción más común y era la más cara: había que
   * cerrar, abrir el estudio y buscar. Ahora son dos toques y un término. */
  await page.getByTestId("cambiar-area-1").click();
  await page.getByTestId("buscar-area-1").fill("1147");
  await page.getByTestId("elegir-1147").click();

  await expect(renglon).toHaveAttribute("data-origen", "manual");
  await expect(renglon).toContainText("1147");
  await expect(renglon).toContainText(/elegido a mano/i);
});

test("el paso 3 dice en qué va el logotipo sin abrir nada", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();
  /* Cuántos hilos y cuánto cuesta la digitalización, en el renglón del
   * logotipo: antes había que entrar al estudio solo para enterarse. */
  await expect(page.getByTestId("estado-logo")).toContainText(/hilos/);
  await expect(page.getByTestId("estado-logo")).toContainText(/digitalización \$/);
});

test("el bastidor enseña el arte real adentro, no un rectángulo", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await pasarPorElPortal(page);
  /* Un aro de 13 cm y un logotipo de 8 × 4 son dos números que no dicen nada
   * hasta que se ve uno dentro del otro. */
  await expect(page.getByTestId("logo-en-el-aro")).toBeVisible();
});

test("elegir el lugar no avanza solo: se pasa a los colores con un toque", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTestId("ir-a-ajustar-hilos").click();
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

test("el detalle de los bordados vive al lado de RENO, con el pedido completo", async ({
  page,
}) => {
  await hastaElPaso3(page);
  const detalle = page.getByTestId("detalle-bordados");
  await expect(detalle).toBeVisible();
  await expect(detalle).toContainText(/Todavía no hay ningún bordado/i);

  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();

  await expect(detalle).toContainText(/Bordados del pedido/i);
  await expect(detalle).toContainText(/talla/i);
  /* El centinela interno no se enseña: es el nombre de una variable. */
  await expect(detalle).not.toContainText("ARTE-CLIENTE");
  await expect(detalle).toContainText(/Arte del cliente/i);
});

/** La medida que el bastidor dice tener, en centímetros de ancho. */
async function anchoDibujado(page: Page): Promise<number> {
  const t = await page.getByTestId("previa-del-aro").innerText();
  const m = /Logotipo\s+([\d.]+)\s*×/.exec(t);
  if (!m) throw new Error(`No se pudo leer la medida de: ${t}`);
  return Number(m[1]);
}

async function abrirElEstudio(page: Page) {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTestId("ir-a-ajustar-hilos").click();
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
  const [, ancho, alto] = /Logotipo\s+([\d.]+)\s*×\s*([\d.]+)/.exec(texto)!;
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
    return /Logotipo\s+([\d.]+)/.exec(t)![1];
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
  await abrirElEstudio(page);
  await page.getByTestId("retocar-arte").click();
  const compilador = page.getByTestId("compilador-en-linea");
  await compilador.getByPlaceholder(/Mantenimiento/i).fill("PRUEBA");
  await compilador.getByRole("button", { name: /^Ajustar logotipo$/i }).click();
  /* Con una imagen que llena el cuadro el recorte sale dudoso, que es el caso
   * de todos los dias: el arte preparado se usa igual, con el aviso puesto. */
  const usar = compilador.getByTestId("usar-aunque-dudoso");
  const limpio = compilador.getByRole("button", { name: /USAR LOGOTIPO/i });
  await expect(usar.or(limpio).first()).toBeVisible();
  await usar.or(limpio).first().click();

  /* Lo que se borda es el arte preparado, y eso es lo que se dibuja adentro. */
  await expect(page.getByTestId("antes-y-despues")).toBeVisible();
  await expect(page.getByTestId("logo-en-el-aro")).toHaveAttribute("data-version", "despues");
  await page.getByTestId("ver-antes").click();
  await expect(page.getByTestId("logo-en-el-aro")).toHaveAttribute("data-version", "antes");

  /* Y el retoque NO es arte nuevo del cliente: no vuelve a saludar encima del
   * estudio ni tira la medida que el propio retoque acaba de fijar. */
  await expect(page.getByTestId("recibimos-tu-logo")).toHaveCount(0);
});

test("al generar el ajuste, el bastidor lo enseña sin tener que aceptarlo", async ({ page }) => {
  await abrirElEstudio(page);
  const enElAro = page.getByTestId("logo-en-el-aro");
  /* Arranca con el arte ya preparado por el recorte automático. */
  await expect(enElAro).toHaveAttribute("data-version", "despues");
  const alLlegar = await enElAro.getAttribute("src");

  await page.getByTestId("retocar-arte").click();
  const compilador = page.getByTestId("compilador-en-linea");
  await compilador.getByPlaceholder(/Mantenimiento/i).fill("PRUEBA");
  await compilador.getByRole("button", { name: /^Ajustar logotipo$/i }).click();

  /* Ver el resultado dentro del aro ANTES de aceptarlo es el punto: el paso
   * existe para no tener que decidir a ciegas. */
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
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  /* Una BATA: el catálogo del ERP no tiene ni una posición para ella. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("BATA");
  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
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
  await expect(aviso).toContainText(/Polo Caballero/);
  await expect(aviso).toContainText(/no está verificada|NO está verificada/);
  await expect(aviso).toContainText(/confírmala antes de cerrar/);
});
