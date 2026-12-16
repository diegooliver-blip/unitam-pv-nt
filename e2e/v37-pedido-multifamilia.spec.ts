import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  letraYColorDelTexto,
  asignarPosicion,
  personalizarDelCarrito,
} from "./entrar";

/* ═══════════════════════════════════════════════════════════════════════════
 * EL PEDIDO DE TRES FAMILIAS · el que «truena y no continúa»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * EL CASO, tal como se reportó desde mostrador: una camisa de vestir, tres
 * batas de hospital y tres pantalones, personalizando el logotipo de cada una.
 * Tres clases de prenda distintas —PT_CAMISA, PT_HOSPITA, PT_PANTALN— en el
 * mismo pedido.
 *
 * POR QUÉ ESTE CASO Y NO OTRO. Las tres devuelven `origen: "sin-datos"` en
 * `posicionesDeLaPrenda`: el volcado de posiciones del ERP solo cubre Polo
 * Caballero, 18 de las 512 prendas. En todo el catálogo, 494 prendas entran a
 * bordarse sin una sola posición propia. Si algo aguas abajo da por hecho que
 * siempre hay al menos una, este es el pedido que lo destapa.
 *
 * LA CONSOLA ES LA PRUEBA. Un error de React durante el render no tumba la
 * suite —Playwright ve una pantalla en blanco y falla más tarde, hablando de
 * otra cosa—, así que aquí se escucha `pageerror` y `console.error` desde el
 * primer instante y se afirma al final. Sin esto, el diagnóstico sale mal.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Las tres prendas del reporte, con su cantidad. SKUs reales del catálogo
 *  oficial, los tres cotizables. */
const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, que: "camisa de vestir" },
  { sku: "BAHSMCCC4202D", piezas: 3, que: "bata de hospital" },
  /* El pantalón del reporte (PAISCR0A19, PT_PANTALN) ya no se ofrece desde el
   * 2026-10-13: los modelos sin foto no salen en el catálogo (`seOfrece`,
   * DEFINIDO-POR-DIEGO). La gorra es la tercera familia y, como el pantalón,
   * cae en `origen: "sin-datos"`: lo que el caso prueba sigue intacto. */
  { sku: "GOCSTP0A2801U", piezas: 3, que: "gorra" },
] as const;

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/multifamilia", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Todo lo que el navegador gritó. Se engancha ANTES del primer `goto`. */
function escucharLaConsola(page: Page) {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(`pageerror · ${e.message}\n${e.stack ?? ""}`));
  page.on("console", (m) => {
    if (m.type() === "error") errores.push(`console.error · ${m.text()}`);
  });
  return errores;
}

/** Cliente nuevo, sin tocar la base real: el pedido es lo que se está probando. */

/** Lleva el estudio a una prenda del pedido y le pone un texto bordado en el
 *  pecho izquierdo. Es el recorrido que se reportó roto. */
/** LA PRENDA SE ELIGE EN EL ESTUDIO (lista «Prenda», 2026-12-14): el carrito
 *  ya no trae un botón por renglón (retirado el 2026-11-30). Si el estudio ya
 *  está en ella no se toca nada; lo que se exige es que quede ACTIVA esa. */
async function aLaPrenda(page: Page, sku: string, nombre: RegExp) {
  /* La lista vive en el estudio de la prenda: en el paso «Logotipo» de la
   * PRIMERA (recién abierta desde el carrito) todavía no se pinta, y que es
   * ella se comprueba al llegar a «Dónde va» (`bordarLaPrenda`). */
  const abrir = page.getByTestId("prenda-del-estudio-abrir");
  if (!(await abrir.isVisible())) return;
  await abrir.click();
  await page.locator(`[data-testid="prenda-del-estudio-opcion"][data-modelo="${sku}"]`).click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-descripcion", nombre);
}

async function bordarLaPrenda(page: Page, sku: string, nombre: RegExp, texto: string) {
  /* SIN PASO 1 (v39). Antes se elegía la prenda en «¿Qué prendas van a llevar
   * bordado?»; ahora se marca «Lleva bordado» en su renglón del carrito y el
   * estudio abre en ella. Lo que se reportó —un callejón antes de «¿en qué
   * parte va?»— se sigue afirmando: el estudio tiene que llegar a
   * «¿Dónde va el bordado?» abierto, en ESA prenda. */
  await aLaPrenda(page, sku, nombre);
  await pasarPrendas(page);

  /* LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio abre en 4.1; primero
   * el texto y luego «Dónde va» (4.2). */
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill(texto);
  await letraYColorDelTexto(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();

  /* LAS TRES TIENEN POSICIONES EN EL ERP desde el primer volcado real
   * (7f0a555: 5 782 posiciones de pvuPosicionPrenda). Antes ninguna las tenía y
   * se exigía el aviso; ahora se exige lo contrario: sin falsa alarma. El aviso
   * de una prenda que de verdad no tiene posiciones lo fija recepcion-logo. */
  await expect(page.getByTestId("prenda-sin-posiciones")).toHaveCount(0);

  await asignarPosicion(page, "Pecho izquierdo");
  /* El estudio está en ESA prenda, no en otra del pedido. */
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-descripcion", nombre);
  /* Sin botonera (2026-11-24): el punto LIBRE es un botón; ya puesto, deja de
   * serlo (la fila del menú de abajo confirma que quedó en el pecho). */
  await expect(page.locator('button[data-punto-parte="Pecho izquierdo"]')).toHaveCount(0);
  /* MENÚ ÚNICO DE 4.3 (2026-10-15): el pecho izquierdo es una fila del menú y
   * se edita en el inspector de la fila seleccionada (un texto no trae las
   * acciones del archivo de logotipo; su ajuste es el tamaño). */
  const menu = page.getByTestId("panel-del-tamano");
  const fila = menu.locator('[data-testid="fila-del-menu"][data-posicion="Pecho izquierdo"]');
  await expect(fila).toBeVisible();
  await fila.click();
  await expect(fila).toHaveAttribute("aria-selected", "true");
  /* La fila ya dice qué y dónde (v44 · P6): la cabeza del inspector es la
   * acción («Cambiar o quitar»), y el inspector de un texto es el del texto,
   * con su renglón y «Editar» (sin botones de tamaño desde el 2026-11-25). */
  await expect(fila).toContainText("Pecho izquierdo");
  await expect(menu.getByTestId("posicion-del-inspector")).toBeVisible();
  const inspector = menu.getByTestId("inspector-del-texto");
  await expect(inspector).toContainText(new RegExp(texto, "i"));
  await expect(inspector.getByTestId("editar-texto")).toBeEnabled();
}

test.beforeEach(() => {
  test.slow();
});

test("un pedido de tres familias llega al bordado y lo termina", async ({ page }, info) => {
  const errores = escucharLaConsola(page);

  await clienteNuevo(page, "CLIENTE MULTIFAMILIA");

  for (const p of PEDIDO) {
    await alCarrito(page, p.sku, p.piezas);
  }

  /* LAS TRES ESTÁN EN EL PEDIDO antes de bordar nada: si el catálogo ya se
   * hubiera caído, el diagnóstico sería de otro sitio. */
  await capturar(page, info, "1-las-tres-prendas-en-el-carrito");

  /* ── AL BORDADO ────────────────────────────────────────────────────────── */
  /* El avance del catálogo es el carrito; desde ahí se abre el estudio. Sin
   * prendas marcadas, abre en la primera del pedido. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await /* UN solo botón (Diego, 2026-10-15): sin marcadas no hay «Personalizar el
   * bordado»; marcar «Lleva bordado» en la PRIMERA abre el estudio en ella. */
  personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await capturar(page, info, "2-el-estudio-abierto-con-tres-prendas");

  /* CON TRES PRENDAS YA NO PREGUNTA CUÁL SE BORDA (v39): abre directo en
   * «¿Dónde va el bordado?». */
  await pasarPrendas(page);

  /* ── SE BORDA CADA UNA, que es lo que se reportó ───────────────────────── */
  await bordarLaPrenda(page, PEDIDO[0].sku, /CAMISA DE VESTIR/i, "UNITAM");
  await capturar(page, info, "3-primera-prenda-bordada");

  await bordarLaPrenda(page, PEDIDO[1].sku, /BATA CORTA/i, "UNITAM");
  await bordarLaPrenda(page, PEDIDO[2].sku, /GORRA TIPO POLO/i, "UNITAM");
  await capturar(page, info, "4-las-tres-bordadas");

  /* ── Y EL PEDIDO TERMINA ───────────────────────────────────────────────── */
  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».
  if (await page.getByTestId("siguiente-al-tamano").isVisible())
    await page.getByTestId("siguiente-al-tamano").click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();
  await capturar(page, info, "5-el-cierre-con-las-tres");

  expect(errores, `la consola del navegador gritó:\n${errores.join("\n---\n")}`).toEqual([]);
});
