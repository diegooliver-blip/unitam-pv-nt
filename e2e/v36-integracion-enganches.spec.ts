import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cruzarElMarcado,
  clienteNuevo,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
  alTamanoEnLaPrenda,
  asignarPosicion,
  aceptarConsentimiento,
  confirmarTelaDeMuestra,
  abrirAccionesDelLogotipo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* ═══════════════════════════════════════════════════════════════════════════
 * LOS CUATRO ENGANCHES, EN LA PANTALLA DE VERDAD
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Las cuatro piezas —el portal del logotipo, el consentimiento, la evidencia
 * de la firma y la descarga del PDF— ya estaban construidas y probadas cada
 * una por su lado. Lo que NO estaba probado es lo único que importa en
 * mostrador: que enganchadas al pedido real sigan haciendo lo que prometen y
 * que nada de lo que ya funcionaba se haya movido de sitio.
 *
 * Por eso esta prueba no monta ningún banco: levanta un pedido de verdad —
 * cliente, prenda, bordado, arte del cliente— y recorre las pantallas como las
 * recorre una colaboradora. Las capturas quedan en disco porque la evidencia
 * de estas pantallas es visual.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/integracion", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Un logotipo dibujado, no de archivo: el arte de un cliente no entra al repo.
 *  Tres bloques de color macizos, que es lo que el trazo sabe resolver, sobre
 *  una hoja blanca con margen para que la detección del recorte tenga trabajo. */
async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(360, 110, 120, 180);
    return c.toDataURL("image/png");
  });
}

/** Deja el pedido con una prenda, un bordado en el pecho izquierdo y el arte
 *  del cliente ya recibido. Es el camino que ya usaba `pantalla-completa`. */
async function pedidoConBordado(page: Page, piezas = "25") {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill(piezas);
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  /* Orden del 15-oct: «Dónde va» llega después del logotipo. */
  await asignarPosicion(page, "Pecho izquierdo");
}

/** Del bordado ya puesto hasta la pantalla del cierre, que es donde viven el
 *  consentimiento, la firma y el folio. Con bordado NO hay un botón «Revisar y
 *  cerrar»: primero se genera la previsualización que el cliente mira, y de ahí
 *  se pasa al desglose. Los toques de la cadena no se saltan. */
async function hastaElCierre(page: Page) {
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

/* ESTAS TRES SON LENTAS DE VERDAD, Y SE DECLARA.
 *
 * Cada una levanta un pedido completo —cliente, prenda, arte, bordado, firma,
 * PDF— y de paso corre el compilador de vectores, que es síncrono y caro y vive
 * en el hilo de la página. Con la regresión entera repartida en tres workers,
 * los 45 segundos del reloj por omisión se agotan esperando que un botón se
 * quede quieto: no es un defecto de la pantalla, es la máquina. `test.slow()`
 * triplica el reloj y no toca ni una afirmación; sueltas, las tres pasan en
 * menos de 30 s cada una.
 */
test.beforeEach(() => {
  test.slow();
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 1 · EL PORTAL, ANTES DEL ACTO 1
 * ═══════════════════════════════════════════════════════════════════════════ */

test("el ajuste del bordado abre en el portal y no en el acto 1", async ({ page }, info) => {
  await pedidoConBordado(page, "1");

  /* «TAMAÑO EN UN SOLO MENÚ» (Diego, 2026-10-15): ya no hay `paso-3`; desde
   * 4.3 se vuelve al logotipo con el «Editar» del inspector y de ahí se abre
   * el estudio, igual que en recepcion-logo. */
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await page.getByTestId("abrir-hilos").first().click();

  /* PARADA OBLIGATORIA, NO PUERTA. Esto fue una tarjeta que decía «el recorte y
   * el fondo se aplicaron solos, toca aquí para revisar», y no alcanzaba: con
   * una puerta lo automático sigue siendo el camino por omisión y el único que
   * no cuesta un toque. Lo que se pidió es que la PERSONA decida si el fondo se
   * quita o se deja. Así que el estudio ABRE en el portal, sin tocar nada. */
  const estudio = page.getByTestId("estudio-de-bordado");
  await expect(estudio).toBeVisible();
  await expect(estudio).toHaveAttribute("data-portal", "abierto");
  await expect(page.getByTestId("portal-del-logotipo")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("parada-del-arte")).toContainText(/antes de medir/i);

  /* Y NO HAY ATAJO: los tres actos se ven —hace falta saber que vienen— pero
   * ninguno responde hasta que el arte esté revisado. Si «De qué color» se
   * pudiera tocar, la parada sería otra vez una puerta. */
  await expect(page.getByTestId("pestana-hilos")).toBeDisabled();
  await expect(page.getByTestId("pestana-resumen")).toBeDisabled();

  /* Y MIENTRAS EL PORTAL DECIDE, EL BASTIDOR NO ESTORBA: dos comparadores a la
   * vez son dos respuestas a la misma pregunta. */
  await expect(page.getByTestId("previa-del-aro")).toBeHidden();
  await capturar(page, info, "1-portal-antes-del-acto-1");

  const portal = page.getByTestId("portal-del-logotipo");
  const toques = async () => Number(await portal.getAttribute("data-taps"));

  /* NADA PRESELECCIONADO: se entra con cero toques dados. */
  await expect(page.getByTestId("caja-del-recorte")).toBeVisible({ timeout: 30_000 });
  expect(await toques()).toBe(0);

  await page.getByTestId("confirmar-recorte").click();
  expect(await toques()).toBe(1);

  /* EL FONDO YA VIENE DECIDIDO: el camino automático aplicó la propuesta y
   * la anotó por omisión. El portal la enseña con su «Cambiar» y NO la cuenta
   * como un toque de la persona, porque no lo fue. */
  await expect(page.getByTestId("fondo-ya-decidido")).toHaveAttribute("data-decision", "quitado");
  expect(await toques()).toBe(1);

  await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 45_000 });
  expect(await toques()).toBe(1);

  /* TOQUE 3 · y este cierra el portal, así que el contador se va con él: lo
   * que queda en pantalla ya no es el portal, es su resultado. */
  await page.getByTestId("confirmar-vector").click();

  /* CONFIRMADO EL ARTE, APARECEN LOS TRES ACTOS DE SIEMPRE. */
  await expect(estudio).toHaveAttribute("data-portal", "confirmado");
  await expect(page.getByTestId("pestana-hilos")).toBeEnabled();
  /* Y LA PARADA DEJA CONSTANCIA de lo que decidió una persona, con la puerta de
   * vuelta: el cliente cambia de opinión sobre el fondo más de lo que parece. */
  await expect(page.getByTestId("revisar-el-arte")).toContainText(/el arte, revisado/i);
  await expect(page.getByTestId("abrir-portal")).toBeVisible();
  await expect(page.getByTestId("en-la-prenda")).toBeVisible();
  await capturar(page, info, "2-actos-con-el-arte-del-portal");

  /* «ASÍ SE VE EN TU PRENDA» ES LA QUE YA EXISTÍA, y lo que dibuja ahora es el
   * VECTOR del portal, no el PNG con puntada. Si se hubiera construido una
   * segunda parada, esta afirmación seguiría pasando sobre la vieja: por eso
   * se comprueba la fuente de la imagen y no sólo que la parada esté. */
  const arte = page.getByTestId("logo-en-la-prenda");
  await expect(arte).toBeVisible();
  /* Desde el 2026-10-04 (Diego: «el vector no es el producto») el portal entrega
   * el RECORTE LIMPIO en PNG; el vector sólo es borrador si pasa fidelidad. */
  expect(await arte.getAttribute("src")).toMatch(/^data:image\/(png|svg\+xml)/);

  /* Y LA MEDIDA SALE DEL VECTOR, EN MILÍMETROS, NO DE PÍXELES. El acto 3 la
   * imprime con la marca del portal al lado: si el trazo no hubiera salido,
   * ahí diría `sin-vectorizar` en vez de una medida. */
  await page.getByTestId("pestana-resumen").click();
  const delPortal = page.getByTestId("arte-del-portal");
  await expect(delPortal).toBeVisible();
  await expect(delPortal).toContainText(/\d+\.\d\s×\s\d+\.\d\scm/);
  await expect(delPortal).toHaveAttribute("data-marca", "");
  await capturar(page, info, "3-acto-3-con-la-medida-del-vector");
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 2 · EL CONSENTIMIENTO Y LA EVIDENCIA DE LA FIRMA
 * ═══════════════════════════════════════════════════════════════════════════ */

test("el consentimiento es un tap propio y sin él no se firma", async ({ page }, info) => {
  await pedidoConBordado(page);

  await hastaElCierre(page);

  /* EL TAP QUE FALTABA, Y ESTÁ ARRIBA DEL BOTÓN. */
  await irAlCierre(page, "firma");
  const casilla = page.getByTestId("consentimiento-casilla");
  await expect(casilla).toBeVisible();
  /* NO VIENE PRESELECCIONADO. Si se marcara solo, la evidencia diría que el
   * cliente aceptó algo que nadie le enseñó. */
  await expect(casilla).not.toBeChecked();

  const firmar = page.getByTestId("firmar-el-pedido");
  await expect(firmar).toBeVisible();
  await expect(firmar).toBeDisabled();
  await capturar(page, info, "3-consentimiento-sin-aceptar");

  /* EL CONSENTIMIENTO VA ANTES QUE LA FIRMA, en la pantalla y en el orden. */
  const cajaCasilla = (await casilla.boundingBox())!;
  const cajaBoton = (await firmar.boundingBox())!;
  expect(cajaCasilla.y).toBeLessThan(cajaBoton.y);

  await aceptarConsentimiento(page);
  await expect(firmar).toBeEnabled();

  await firmar.click();

  /* LA EVIDENCIA SE ARMA ANTES DEL TRAZO: al aparecer el recuadro de firma, la
   * huella de lo que se está firmando ya está calculada y escrita junto al
   * consentimiento, para poder cotejarla contra el papel. */
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });

  /* LA FIRMA NO SE ESCONDE. Si lo nuevo la hubiera empujado fuera de la
   * pantalla, la composición habría fallado: se reduce lo nuevo, no se esconde
   * la firma.
   *
   * Y SE COMPRUEBA ANTES DE LA CAPTURA, que es lo que cambió. Al firmar, la
   * pantalla lleva el recuadro a la vista con un desplazamiento SUAVE
   * (`Paso4Cerrar`, `scrollIntoView({ behavior: "smooth" })`). Una captura de
   * página completa recorre la página entera y después la devuelve a donde
   * estaba: hecha a media animación, la dejaba en el punto de partida y la
   * afirmación caía con «viewport ratio 0» —una prueba roja que no lo estaba,
   * y de las caras, porque enseña a desconfiar de la única regla que protege
   * la firma—. La captura no puede ser parte de lo que se mide. */
  const lienzo = page.locator("canvas.touch-none").first();
  await expect(lienzo).toBeInViewport();
  await capturar(page, info, "4-firma-con-huella");
});

/* ═══════════════════════════════════════════════════════════════════════════
 * 3 · LA DESCARGA DEL PDF
 * ═══════════════════════════════════════════════════════════════════════════ */

test("el pedido levantado ya no ofrece documentos, imprimir ni enviar", async ({
  page,
}, info) => {
  await pedidoConBordado(page);

  await hastaElCierre(page);

  await irAlCierre(page, "firma");
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });

  /* El trazo, dibujado a mano sobre el recuadro: es lo que hace un cliente. */
  /* EL LIENZO DE LA FIRMA, no cualquier `canvas`: la pantalla tiene otros
   * —el orbe, las previas— y el primero del DOM no es éste. */
  const lienzo = page.locator("canvas.touch-none").first();
  await expect(lienzo).toBeVisible();
  /* SE ENCUADRA ANTES DE MEDIR: la pantalla del cierre es larga y un recuadro
   * medido antes de que la página deje de moverse da coordenadas de otro
   * sitio; el trazo entonces cae fuera del lienzo y no lo recoge nadie. */
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();

  /* LAS DOS HUELLAS QUEDAN ESCRITAS: la de la imagen que el cliente tenía
   * enfrente y la del pedido con el que se firmó. */
  await expect(page.getByTestId("huellas-de-la-firma")).toBeVisible();
  await capturar(page, info, "5-firmado-con-evidencia");

  /* La tela de muestra frena «Levantar» con un logotipo nuevo (D5, limpieza
   * del flujo del 15-oct): se confirma como lo haría quien atiende. */
  await confirmarTelaDeMuestra(page);
  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  /* SIN «LOS DOCUMENTOS DEL PEDIDO», IMPRIMIR NI ENVIAR (Diego, 2026-10-28):
   * sólo «Siguiente cliente». */
  await expect(page.getByRole("button", { name: "Imprimir" })).toHaveCount(0);
  await expect(page.getByTestId("descargar-pdf")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /siguiente cliente/i })).toBeVisible();
  await capturar(page, info, "6-solo-siguiente-cliente");
});
