import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  alCarrito,
  altaRapida,
  cerrarFicha,
  clienteNuevo,
  cruzarElMarcado,
  entrar,
  logotipoListo,
  ubicarElTexto,
} from "./entrar";

/* v102 · LA BITÁCORA DE LOS INGENIEROS (4-dic-2026), en pantalla, a 1536×730.
 * Corre contra un sitio ya levantado con el ERP en vivo:
 *
 *   SOLO=v102 REPRO_URL=http://127.0.0.1:50897 npx playwright test -c e2e/v100.config.ts
 *
 *  PRE-01 · una tarjeta por artículo (13), sin tarjeta de modelo; un solo precio
 *  REV-4  · «blusa casual poly rosa» encuentra BLCSMLPK1687D
 *  NV-5   · flechas en la barra de familias
 *  NV-7/8 · «1 prenda · 3 pzas»; vaciar pregunta antes
 *  NV-9…12· textos: sin «/50», muestra rotulada, nombre de la letra, descripción
 *  CIE-02 · el ERP revisa antes de cobrar; rechazo → se frena y se ofrece corregir
 *  REV-3/6· PB10 y PB326 por el bridge: medida y técnica reales
 * No levanta ningún pedido. */
const CAP = process.env.CAPTURAS_V102 ?? "test-results/v102";
const buscador = (page: Page) => page.getByTestId("buscador-de-prendas");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("PRE-01 · BAISTCBA68: sólo artículos de 13, un solo precio en tarjeta y ficha", async ({
  page,
}) => {
  /* Sin ERP el catálogo sale «sin verificar» y enseña también el artículo no
   * vigente (2 tarjetas): la ficha directa sólo existe con el ERP en vivo. */
  test.skip(!process.env.REPRO_URL, "necesita el ERP en vivo (REPRO_URL)");
  await clienteNuevo(page, "CLIENTE V102");
  await buscador(page).fill("BAISTCBA68");
  await page.waitForTimeout(1500);
  /* Un solo artículo vigente (40U): el catálogo abre su ficha directo. La
   * tarjeta de modelo BAISTCBA68 «Foto pendiente · desde $321.55» ya no existe. */
  const ficha = page.getByTestId("ficha-de-la-prenda");
  await expect(ficha).toBeVisible();
  await expect(ficha).toContainText("BAISTCBA6840U");
  await expect(page.getByText("Foto pendiente")).toHaveCount(0);
  await expect(page.getByText("$321.55")).toHaveCount(0);
  await expect(ficha).toContainText("$344.83");
  await (await abrirTalla(page, "34")).fill("1");
  await expect(page.getByTestId("subtotal-ficha")).toContainText("344.83");
  await page.screenshot({ path: `${CAP}/1-ficha-40u.png` });
});

test("REV-4 y NV-5 · buscar por color y por SKU; flechas de familias", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE V102 BUSCA");
  const sig = page.getByTestId("familias-siguiente");
  await expect(sig).toBeVisible();
  await page.screenshot({ path: `${CAP}/2-familias.png` });
  await sig.click();
  await expect(page.getByTestId("familias-anterior")).toBeVisible();
  await buscador(page).fill("blusa casual poly rosa");
  await expect(page.getByText(/BLCSMLPK1687D/).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${CAP}/2-poly-rosa.png` });
  await cerrarFicha(page);
  await buscador(page).fill("blcsmlpk1687d");
  await expect(page.getByText(/BLCSMLPK1687D/).first()).toBeVisible({ timeout: 15_000 });
});

test("NV-7 y NV-8 · «1 prenda · 3 pzas»; vaciar pregunta antes", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE V102 CARRITO");
  await alCarrito(page, "CACSML0A2203C", 3);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const carrito = page.getByTestId("panel-del-pedido");
  await expect(carrito).toContainText(/1 prenda · 3 pzas/);
  await carrito.getByTestId("vaciar-carrito").click();
  await expect(page.getByTestId("confirmar-vaciar-pedido")).toBeVisible();
  await page.screenshot({ path: `${CAP}/3-confirmar-vaciar.png` });
  await page.getByTestId("vaciar-pedido-cancelar").click();
  await expect(carrito).toContainText(/1 prenda · 3 pzas/);
  await carrito.getByTestId("vaciar-carrito").click();
  await page.getByTestId("vaciar-pedido-confirmar").click();
  await expect(carrito.getByTestId("carrito-vaciado")).toBeVisible();
  await carrito.getByTestId("deshacer-vaciar").click();
  await expect(carrito).toContainText(/1 prenda · 3 pzas/);
});

for (const [ancho, alto] of [
  [1536, 730],
  [1366, 650],
] as const)
  test(`NV-9 a NV-12 · menú de textos (${ancho}×${alto})`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await entrar(page);
    await altaRapida(page, "CLIENTE V102 TEXTO");
    await page.locator("img[src*='/prendas/']").first().click();
    await (await abrirTalla(page)).fill("3");
    await page.locator("button[data-bordar]").click();
    await expect(page.getByTestId("de-donde-sale")).toBeVisible();
    const png = await page.evaluate(() => {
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
      return c.toDataURL("image/png");
    });
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
      name: "arte.png",
      mimeType: "image/png",
      buffer: Buffer.from(png.split(",")[1]!, "base64"),
    });
    await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });
    await page.getByTestId("agregar-texto").first().click();
    const lg = page.getByTestId("clave-texto-LG006A");
    if (await lg.isVisible().catch(() => false)) await lg.click();
    /* NV-10 · los botones rápidos de posición llevan su descripción. */
    const descripciones = page.getByTestId("donde-opcion-descripcion");
    const hayRapidos = await page
      .locator('[data-testid="donde-opcion"]:enabled')
      .first()
      .isVisible()
      .catch(() => false);
    if (hayRapidos) {
      console.log("DESCRIPCIONES DE POSICION", await descripciones.count());
      expect(await descripciones.count()).toBeGreaterThan(0);
      await page.screenshot({ path: `${CAP}/4-${ancho}x${alto}-posiciones.png` });
      await page.locator('[data-testid="donde-opcion"]:enabled').first().click();
    } else await ubicarElTexto(page); /* 2026-12-09: en el estudio se pregunta en el panel. */
    const campo = page.getByTestId("texto-renglon-1");
    await expect(campo).toBeVisible();
    await campo.fill("sistemas5689d");
    /* NV-11 · sin contador «/50»; la guía del ERP sale si hay fila para esa letra. */
    await expect(page.getByTestId("contador-1")).toHaveCount(0);
    await expect(page.getByText(/\d+\/50/)).toHaveCount(0);
    /* NV-9 · la muestra va rotulada. */
    await expect(page.getByTestId("muestra-rotulo-1")).toBeVisible();
    /* NV-12 · cada letra dice su nombre. */
    await page.getByText("Más opciones").first().click();
    const nombres = page.locator('[data-testid^="fuente-nombre-1-"]');
    expect(await nombres.count()).toBeGreaterThan(3);
    console.log(
      "LETRAS",
      (await nombres.allInnerTexts()).slice(0, 5).join(" | "),
      "· GUIA",
      (await page.getByTestId("limite-letra-1").count())
        ? (await page.getByTestId("limite-letra-1").first().innerText()).replace(/\s+/g, " ")
        : "(sin fila del ERP)",
    );
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(desborda).toBe(false);
    await page.screenshot({ path: `${CAP}/4-${ancho}x${alto}-texto.png` });
  });

async function hastaElCierre(page: Page) {
  await clienteNuevo(page, "CLIENTE V102 CIERRE");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
}

test("CIE-02 · un rechazo cierto del ERP frena ANTES de cobrar y ofrece corregir", async ({
  page,
}) => {
  /* Sin el enlace del ERP la tablet no llega a pedir la revisión («no alcanza
   * el enlace del ERP»): no hay respuesta que sustituir. */
  test.skip(!process.env.REPRO_URL, "necesita el enlace del ERP (REPRO_URL)");
  await page.route("**/erp/pedido-pv/revisar", (r) =>
    r.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({
        ok: false,
        error: {
          tipo: "montos",
          mensaje:
            "Los montos del pedido no cuadran con las listas de precios del ERP; no se mandó nada.",
          detalles: ["CACSML0A2203C0M no tiene precio en MENUDEO"],
        },
      }),
    }),
  );
  await hastaElCierre(page);
  const rechazo = page.getByTestId("revision-erp-rechazo");
  await expect(rechazo).toBeVisible({ timeout: 30_000 });
  await expect(rechazo).toContainText(/no cuadran/);
  await rechazo.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAP}/5-rechazo-antes-de-cobrar.png` });
  await expect(page.getByTestId("revision-erp-rechazo-corregir")).toBeVisible();
  /* «Levantar» no se puede tocar. */
  const levantar = page.getByRole("button", { name: /levantar/i }).first();
  if (await levantar.count()) await expect(levantar).toBeDisabled();
  await page.getByTestId("revision-erp-rechazo-corregir").click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${CAP}/5-tras-corregir.png` });
  /* Regresa a donde se corrige el pedido, con la prenda intacta. */
  await expect(
    page.getByTestId("buscador-de-prendas").or(page.getByTestId("panel-del-pedido")).first(),
  ).toBeVisible();
});

test("CIE-02 · con el ERP en vivo, un pedido bueno pasa la revisión", async ({ page }) => {
  /* Sólo con el ERP en vivo (`-c e2e/v100.config.ts` con REPRO_URL): sin él no
   * hay revisión ni bridge que contesten. */
  test.skip(!process.env.REPRO_URL, "necesita el ERP en vivo (REPRO_URL)");
  const respuestas: number[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/erp/pedido-pv/revisar")) respuestas.push(r.status());
  });
  await hastaElCierre(page);
  await expect.poll(() => respuestas.length, { timeout: 30_000 }).toBeGreaterThan(0);
  console.log("REVISION DEL ERP", respuestas.join(","));
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("revision-erp-rechazo")).toHaveCount(0);
  await page.screenshot({ path: `${CAP}/6-cierre-aprobado.png`, fullPage: true });
});

test("REV-3 y REV-6 · el bridge da la medida y la técnica reales del logotipo", async ({
  request,
}) => {
  /* Sólo con el ERP en vivo (`-c e2e/v100.config.ts` con REPRO_URL): sin él no
   * hay revisión ni bridge que contesten. */
  test.skip(!process.env.REPRO_URL, "necesita el ERP en vivo (REPRO_URL)");
  const ficha = async (cve: string) =>
    (await (await request.get(`/erp/logotipos/${cve}/recodificacion?sucursal=PRUEBAS`)).json())
      .datos as { anchoCm: number; altoCm: number; tipoLogo: string; origenDeLaMedida: string };
  const pb326 = await ficha("PB326");
  console.log("PB326", JSON.stringify(pb326));
  expect([pb326.anchoCm, pb326.altoCm]).toEqual([8, 4.5]);
  expect(pb326.tipoLogo).toBe("Bordado");
  const pb10 = await ficha("PB10");
  console.log("PB10", JSON.stringify(pb10));
  expect(pb10.anchoCm).toBeGreaterThan(0);
});
