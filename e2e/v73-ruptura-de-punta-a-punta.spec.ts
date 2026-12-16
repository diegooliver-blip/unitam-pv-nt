import { expect, test, type Page } from "@playwright/test";
import {
  TITULO_DEL_COMPROBANTE,
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alCarrito,
  alTamanoEnLaPrenda,
  altaRapida,
  clienteNuevo,
  esperarHidratado,
  encabezadoDelCierre,
  entrar,
  irAlCierre,
} from "./entrar";

/* v73 · DÓNDE SE ROMPE EL MOSTRADOR (Diego, 2026-11-09: «unas 10 pruebas
 * exhaustivas donde la plataforma se pudiera romper … se va a usar MUCHO todo
 * el día todos los días»).
 *
 * Diez ataques al camino real: recargar a media captura, doble toque en
 * «Levantar», el servidor caído o sin red al levantar, nombres raros, volver
 * atrás con el logotipo puesto, soltar el arrastre fuera, cambiar cantidades
 * después de bordar y un pedido grande. El ERP va simulado (build sin bridge):
 * nada de esto levanta un pedido real. */

test.beforeEach(({ page }) => {
  test.slow();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  (page as unknown as { __errores: string[] }).__errores = errores;
});
test.afterEach(({ page }) => {
  const errores = (page as unknown as { __errores: string[] }).__errores ?? [];
  expect(errores, "errores de JavaScript en la página").toEqual([]);
});

const SKUS = ["CAVSML0F4301C", "BAHSMCCC4202D", "GOCSTP0A2801U"] as const;

/** «Regresar un paso» y, si sale la confirmación de salir del estudio, la acepta. */
async function regresarUnPaso(page: Page): Promise<boolean> {
  const atras = page.getByTitle("Regresar un paso").first();
  if ((await atras.count()) === 0 || !(await atras.isEnabled().catch(() => false))) return false;
  await atras.click();
  const salir = page.getByRole("button", { name: /Salir del estudio/i });
  if (await salir.isVisible({ timeout: 1500 }).catch(() => false)) await salir.click();
  await page.waitForTimeout(400);
  return true;
}

type Borrador = {
  encabezado: { cliente: string };
  partidas: { renglones: { sku: string; talla: string; elecciones: Record<string, unknown> }[] }[];
};
const borrador = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as Borrador | null,
  );
const clavesDelLogo = async (page: Page) =>
  Object.keys((await borrador(page))?.partidas[0]?.renglones[0]?.elecciones ?? {});

const PECHO_IZQ = ["Pecho izquierdo", "0803A0"];

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

/** Del catálogo con carrito al cierre por «Pagar ahora» (sin bordado). */
async function alCierreSinBordado(page: Page) {
  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page)
    .getByRole("button", { name: /Pagar ahora/i })
    .click();
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
}

const total = async (page: Page) => {
  const t = page.getByTestId("total-del-cierre").first();
  await expect(t).toBeVisible();
  /* Sólo el monto («$1,808.02»): la cinta trae más texto alrededor. */
  const monto = ((await t.textContent()) ?? "").match(/\$\s*([\d,]+\.\d{2})/)?.[1] ?? "";
  return Number(monto.replace(/,/g, ""));
};

const levantar = (page: Page) =>
  page.getByRole("button", { name: "Levantar el pedido", exact: true });
const levantado = (page: Page) => page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE });

/** Al estudio con el logotipo del índice (IMSS) puesto en el pecho izquierdo. */
async function alEstudioConLogo(page: Page) {
  await clienteNuevo(page, "CLIENTE RUPTURA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* Las elecciones se guardan por clave del ERP: 0803A0 = pecho izquierdo del Polo. */
  await expect
    .poll(async () => (await clavesDelLogo(page)).some((c) => PECHO_IZQ.includes(c)))
    .toBe(true);
}

/** Recarga: la app retoma SOLA el paso donde iba (no pasa por la bienvenida). */
async function recargar(page: Page) {
  await page.reload();
  await esperarHidratado(page);
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0);
}

test("1 · doble toque en «Levantar el pedido» levanta UNO solo", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DOBLE TOQUE");
  await alCarrito(page, SKUS[0], 2);
  await alCierreSinBordado(page);
  await irAlCierre(page, "levantar");
  const llamadas: string[] = [];
  page.on("request", (r) => {
    /* Sólo la función de LEVANTAR: es la única cuyo cuerpo lleva la llave de
     * idempotencia (`SolicitudLevantarPedido`, contrato.ts). Las demás
     * (existencias, plan al punto de venta) pueden repetirse sin levantar nada. */
    if (
      r.method() === "POST" &&
      /_serverFn/.test(r.url()) &&
      (r.postData() ?? "").includes("llaveIdempotencia")
    )
      llamadas.push(r.url());
  });
  await levantar(page).dblclick();
  await levantar(page)
    .click({ timeout: 500, force: true })
    .catch(() => {});
  await expect(levantado(page)).toBeVisible({ timeout: 20_000 });
  /* La función de levantar salió UNA vez: ni cero (el filtro dejó de verla) ni dos. */
  expect(llamadas, llamadas.join("\n")).toHaveLength(1);
  await expect(levantado(page)).toHaveCount(1);
});

test("2 · el servidor contesta 500 al levantar: avisa, no pierde nada y reintenta", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE SERVIDOR CAIDO");
  await alCarrito(page, SKUS[0], 3);
  await alCierreSinBordado(page);
  const antes = await total(page);
  await irAlCierre(page, "levantar");
  await page.route(/_serverFn/, (r) =>
    r.request().method() === "POST" ? r.fulfill({ status: 500, body: "caido" }) : r.continue(),
  );
  await levantar(page).click();
  await expect(page.getByTestId("error-al-levantar")).toBeVisible({ timeout: 20_000 });
  await expect(levantado(page)).toHaveCount(0);
  expect((await borrador(page))?.partidas.length).toBe(1);
  await page.unroute(/_serverFn/);
  await expect(levantar(page)).toBeEnabled();
  await levantar(page).click();
  await expect(levantado(page)).toBeVisible({ timeout: 20_000 });
  expect(antes).toBeGreaterThan(0);
});

test("3 · sin red al levantar (conexión rechazada): avisa y el pedido sigue", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE SIN RED");
  await alCarrito(page, SKUS[1], 2);
  await alCierreSinBordado(page);
  await irAlCierre(page, "levantar");
  await page.route(/_serverFn/, (r) =>
    r.request().method() === "POST" ? r.abort("connectionrefused") : r.continue(),
  );
  await levantar(page).click();
  await expect(page.getByTestId("error-al-levantar")).toBeVisible({ timeout: 20_000 });
  await expect(levantar(page)).toBeEnabled();
  await page.unroute(/_serverFn/);
  await levantar(page).click();
  await expect(levantado(page)).toBeVisible({ timeout: 20_000 });
});

test("4 · recargar en el catálogo con carrito: se retoma cliente y partidas", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE RECARGA");
  await alCarrito(page, SKUS[0], 2);
  await alCarrito(page, SKUS[1], 1);
  await expect.poll(async () => (await borrador(page))?.partidas.length).toBe(2);
  await recargar(page);
  await expect(
    page.getByRole("heading", { name: /qué prendas lleva CLIENTE RECARGA/i }),
  ).toBeVisible();
  await expect(page.getByTestId("ticket-del-pedido")).toContainText("2 modelos · 3 pzas");
  await page.getByTestId("ver-pedido-y-continuar").click({ timeout: 20_000 });
  await expect(carrito(page)).toBeVisible();
  /* Un renglón por partida retomada. «personalizar-bordado-partida» ya no vive en
   * el carrito: un solo «Personalizar logotipo» (DEFINIDO 2026-11-30). */
  await expect(carrito(page).getByTestId("carrito-partida")).toHaveCount(2);
});

test("5 · recargar en el cierre: el total retomado es el mismo", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE RECARGA CIERRE");
  await alCarrito(page, SKUS[0], 4);
  await alCierreSinBordado(page);
  const antes = await total(page);
  await recargar(page);
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  expect(await total(page)).toBe(antes);
  await irAlCierre(page, "levantar");
  await levantar(page).click();
  await expect(levantado(page)).toBeVisible({ timeout: 20_000 });
});

test("6 · nombre raro (acentos, ñ, emoji, espacios, apóstrofo) no rompe el alta ni el pedido", async ({
  page,
}) => {
  await entrar(page);
  await altaRapida(page, "  José Ñúñez 😀  O'Brien-Pérez  ", "8331234567", "jose.ñu@ejemplo.com");
  await alCarrito(page, SKUS[2], 1);
  const b = await borrador(page);
  expect(b?.encabezado.cliente ?? "").toMatch(/JOS[EÉ]|José/i);
  /* Los espacios de los lados se recortan en el contrato del servidor
   * (`server/pedidos/contrato.ts`, EsquemaCliente.nombre). */
  await alCierreSinBordado(page);
  await irAlCierre(page, "levantar");
  await levantar(page).click();
  await expect(levantado(page).or(page.getByTestId("error-al-levantar"))).toBeVisible({
    timeout: 20_000,
  });
  await expect(levantado(page)).toBeVisible();
});

test("7 · con el logotipo puesto: recargar en el estudio y atrás/adelante no lo pierden", async ({
  page,
}) => {
  await alEstudioConLogo(page);
  const antes = await clavesDelLogo(page);
  await recargar(page);
  /* En el borrador la posición puede quedar por nombre o por su clave del ERP:
   * 0803A0 es «BORDAR LOGOTIPO LADO IZQUIERDO» del Polo (erp-posiciones-por-prenda). */
  await expect
    .poll(async () => (await clavesDelLogo(page)).some((c) => PECHO_IZQ.includes(c)), {
      message: `antes ${antes.join(",")}`,
    })
    .toBe(true);
  /* Atrás hasta el catálogo y vuelta por el carrito. */
  for (let i = 0; i < 4; i++) {
    if ((await page.getByPlaceholder(/Buscar: playera, polo/i).count()) > 0) break;
    if (!(await regresarUnPaso(page))) break;
  }
  expect((await clavesDelLogo(page)).some((c) => PECHO_IZQ.includes(c))).toBe(true);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  expect((await clavesDelLogo(page)).some((c) => PECHO_IZQ.includes(c))).toBe(true);
});

test("8 · arrastre soltado fuera, cancelado con Escape y ráfaga: no pone ni quita nada", async ({
  page,
}) => {
  await alEstudioConLogo(page);
  const antes = (await clavesDelLogo(page)).sort();
  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toBeVisible();
  const a = (await logo.boundingBox())!;
  const vp = page.viewportSize()!;
  /* Soltar fuera: esquina superior izquierda de la pantalla. */
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y - 40, { steps: 3 });
  await page.mouse.move(4, 4, { steps: 3 });
  await page.mouse.up();
  /* Cancelar con Escape a medio gesto. */
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(vp.width / 2, vp.height / 2, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect((await clavesDelLogo(page)).sort(), "Escape no pone nada").toEqual(antes);
  /* Ráfaga: diez toques-arrastres sin pasos intermedios. */
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 3, a.y + a.height / 2 + 3);
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  const despues = (await clavesDelLogo(page)).sort();
  /* Lo que ya estaba sigue: un arrastre fallido nunca borra un logotipo. */
  for (const c of antes) expect(despues).toContain(c);
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
});

test("9 · cambiar la cantidad después de bordar recalcula el total", async ({ page }) => {
  await alEstudioConLogo(page);
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(encabezadoDelCierre(page)).toBeVisible();
  const antes = await total(page);
  /* Más piezas de la misma prenda por el catálogo. */
  for (let i = 0; i < 5; i++) {
    if ((await page.getByPlaceholder(/Buscar: playera, polo/i).count()) > 0) break;
    if (!(await regresarUnPaso(page))) break;
  }
  await alCarrito(page, "CAVSML0F4301C", 5);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  const pagar = carrito(page).getByRole("button", { name: /Pagar ahora/i });
  if ((await pagar.count()) > 0) await pagar.click();
  else await carrito(page).getByRole("radio", { name: "Sin bordado" }).last().click();
  if ((await pagar.count()) > 0) await pagar.click();
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  expect(await total(page)).toBeGreaterThan(antes);
  expect((await clavesDelLogo(page)).some((c) => PECHO_IZQ.includes(c))).toBe(true);
});

test("10 · pedido grande (3 familias × 4 tallas) llega al folio en tiempo razonable", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE PEDIDO GRANDE");
  const t0 = Date.now();
  for (const sku of SKUS) {
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill(sku);
    await page.waitForTimeout(900);
    /* Buscar el SKU exacto puede abrir la ficha sola (la gorra no trae chips de talla). */
    const fichaAbierta = page.getByTestId("agregar-al-pedido");
    if (!(await fichaAbierta.isVisible({ timeout: 2000 }).catch(() => false)))
      await page.getByTestId("tarjeta-prenda").first().click();
    const chips = page.getByTestId("chip-talla");
    await expect(
      chips
        .first()
        .or(page.getByLabel(/Cantidad exacta talla/i).first())
        .first(),
    ).toBeVisible();
    const n = Math.min(4, await chips.count());
    if (n === 0)
      await page
        .getByLabel(/Cantidad exacta talla/i)
        .first()
        .fill("12");
    /* v49 (Diego 2026-12-02): cada talla trae su campo a la vista; ya no se
     * despliega el renglón de la última talla tocada. */
    for (let i = 0; i < n; i++) {
      await chips.nth(i).click();
      await page
        .getByLabel(/Cantidad exacta talla/i)
        .nth(i)
        .fill(String(10 + i));
    }
    await page.getByTestId("agregar-al-pedido").click();
    await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  }
  await alCierreSinBordado(page);
  const t = await total(page);
  expect(t).toBeGreaterThan(0);
  await irAlCierre(page, "levantar");
  await levantar(page).click();
  await expect(levantado(page)).toBeVisible({ timeout: 30_000 });
  expect(Date.now() - t0, "del catálogo al folio").toBeLessThan(90_000);
});
