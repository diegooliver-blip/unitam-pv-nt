import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { entrar, abrirTalla } from "./entrar";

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
  { sku: "PAISCR0A19", piezas: 3, que: "pantalón" },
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
async function clienteNuevo(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE MULTIFAMILIA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  /* EL TOQUE DEL COMPROBANTE SE REINTENTA CONTRA SU DESTINO, no contra el
   * botón. Con la suite en tres workers, el clic entra mientras React todavía
   * hidrata: el chip se encuentra y se oprime, pero aún no tiene manejador y el
   * clic se pierde EN SILENCIO. Es el mismo remedio que documenta `entrar.ts`,
   * y lo que se afirma es el destino —el catálogo abierto—, no el gesto. */
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(mostrador).toBeVisible();
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
}

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/** Mete una prenda al carrito por su SKU real, desde el catálogo. */
async function alCarrito(page: Page, sku: string, piezas: number) {
  /* Si venimos del bordado, el catálogo está detrás del «Atrás» del estudio. */
  if ((await buscador(page).count()) === 0) {
    await page.getByRole("button", { name: "Atrás", exact: true }).first().click();
  }
  await expect(buscador(page)).toBeVisible();
  await buscador(page).fill(sku);
  /* CON UN SOLO RESULTADO, EL CATÁLOGO ABRE LA PRENDA SOLO —es la regla de la
   * búsqueda rápida del ERP (`busqueda-rapida.ts`)—, así que aquí no se toca
   * la tarjeta: se espera la ficha abierta. Si algún día hay más de un
   * resultado para el SKU, se toca la primera. */
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await abrirTalla(page);
  await expect(talla).toBeVisible();
  await talla.fill(String(piezas));
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

/** Elige una prenda del pedido en el paso 1 de la entrevista y le pone un
 *  texto bordado en el pecho izquierdo. Es el recorrido que se reportó roto. */
async function bordarLaPrenda(page: Page, nombre: RegExp, texto: string) {
  const paso1 = page.getByTestId("paso-1");
  if ((await paso1.getAttribute("data-estado")) === "hecho") await paso1.click();

  /* «¿QUÉ PRENDAS VAN A LLEVAR BORDADO?» es de selección múltiple: tocar la
   * prenda la MARCA; la primera marcada es la que se ve, y «Bordar esta» cambia
   * a otra marcada. Cualquiera de los dos caminos contesta el paso 1. */
  const tarjeta = page.getByTestId("prenda-a-bordar").filter({ hasText: nombre });
  const conmutar = tarjeta.getByRole("button").first();
  /* El paso reabierto se pinta después del toque: se espera a la tarjeta
   * antes de leer su estado, o se lee la pantalla de antes. */
  await expect(conmutar).toBeVisible();
  if ((await conmutar.getAttribute("aria-pressed")) !== "true") {
    await conmutar.click();
    await expect(conmutar).toHaveAttribute("aria-pressed", "true");
  }
  const bordarEsta = tarjeta.getByRole("button", { name: "Bordar esta" });
  const activa = /viéndola/.test(await tarjeta.innerText());
  if (!activa) await bordarEsta.click();
  if ((await paso1.getAttribute("data-estado")) !== "hecho")
    await page.getByRole("button", { name: "Seguir", exact: true }).click();

  /* ELEGIR LA PRENDA CONTESTA EL PASO 1. Si la entrevista se queda aquí, no hay
   * manera de llegar a «¿en qué parte va?»: el paso 2 pendiente es un renglón
   * de adorno, no un botón. Ese es el callejón que se reportó. */
  await expect(paso1).toHaveAttribute("data-estado", "hecho");
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");

  /* NINGUNA DE LAS TRES TIENE POSICIONES EN EL ERP, y la pantalla lo declara
   * en vez de callarlo o de medir contra un polo. */
  await expect(page.getByTestId("prenda-sin-posiciones")).toBeVisible();

  await page.getByTestId("parte-Pecho-izquierdo").click();

  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill(texto);
}

test.beforeEach(() => {
  test.slow();
});

test("un pedido de tres familias llega al bordado y lo termina", async ({ page }, info) => {
  const errores = escucharLaConsola(page);

  await clienteNuevo(page);

  for (const p of PEDIDO) {
    await alCarrito(page, p.sku, p.piezas);
  }

  /* LAS TRES ESTÁN EN EL PEDIDO antes de bordar nada: si el catálogo ya se
   * hubiera caído, el diagnóstico sería de otro sitio. */
  await capturar(page, info, "1-las-tres-prendas-en-el-carrito");

  /* ── AL BORDADO ────────────────────────────────────────────────────────── */
  /* El avance del catálogo es el carrito; desde ahí se abre el estudio. Sin
   * prendas marcadas, el estudio pregunta cuál se borda. */
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: /Personalizar el bordado/i })
    .click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await capturar(page, info, "2-el-estudio-abierto-con-tres-prendas");

  /* CON TRES PRENDAS, LA ENTREVISTA ABRE PREGUNTANDO CUÁL SE BORDA. */
  await expect(page.getByTestId("paso-1")).toHaveAttribute("data-estado", "abierto");

  /* ── SE BORDA CADA UNA, que es lo que se reportó ───────────────────────── */
  await bordarLaPrenda(page, /CAMISA DE VESTIR/i, "UNITAM");
  await capturar(page, info, "3-primera-prenda-bordada");

  await bordarLaPrenda(page, /BATA CORTA/i, "UNITAM");
  await bordarLaPrenda(page, /PANT C.RECTO/i, "UNITAM");
  await capturar(page, info, "4-las-tres-bordadas");

  /* ── Y EL PEDIDO TERMINA ───────────────────────────────────────────────── */
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await capturar(page, info, "5-el-cierre-con-las-tres");

  expect(errores, `la consola del navegador gritó:\n${errores.join("\n---\n")}`).toEqual([]);
});
