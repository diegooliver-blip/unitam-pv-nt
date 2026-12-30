import { CABECERA_ESTADO_DEL_PUENTE } from "../src/lib/erp/puente-remoto";
import { expect, test, type Page } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* v140 · TIENDA O ALMACÉN (Diego, 2026-12-30): la ficha pregunta de dónde sale
 * cada talla y la hoja del pedido lo enseña y lo deja cambiar. ERP simulado:
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v140 REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts */
const SKU = "CACSML0A2238C";
const CABECERAS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "*",
  [CABECERA_ESTADO_DEL_PUENTE]: "ok",
};
const TALLAS = ["32", "34", "36", "38", "40", "42", "44", "46", "48", "50", "52"];
/** 34 → 4 en tienda, 36 → 0, las demás 10. */
const enTienda = (t: string) => (t === "34" ? 4 : t === "36" ? 0 : 10);

async function conErp(page: Page, tienda: (t: string) => number) {
  await page.route(
    (u) => u.port === "8799" || u.pathname.startsWith("/api/puente/"),
    (r) => {
      const p = new URL(r.request().url()).pathname.replace(/^\/api\/puente/, "");
      const json = (datos: unknown) =>
        r.fulfill({
          status: 200,
          contentType: "application/json",
          headers: CABECERAS,
          body: JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() }),
        });
      if (r.request().method() === "OPTIONS" || p === "/erp/ping") return json({});
      if (p === `/erp/articulo/${SKU}`)
        return json({
          sku: SKU,
          sucursal: "PRUEBAS",
          consultado: new Date().toISOString(),
          tallas: TALLAS.map((t) => ({
            sku: `${SKU}${t}`,
            talla: t,
            tienda: tienda(t),
            almacen: 200,
            precios: { MENUDEO: 335.34 },
            descontinuada: false,
          })),
        });
      return r.abort("connectionrefused");
    },
  );
}

async function ficha(page: Page) {
  await entrar(page);
  await elegirCamino(page, "nuevo");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill(SKU);
  const campo = page.getByLabel("Cantidad exacta talla 32");
  await page.waitForTimeout(1500);
  if (!(await campo.count())) await page.locator("ul.grid > li button").first().click();
  await expect(campo).toBeVisible();
}
const poner = (page: Page, t: string, n: number) =>
  page.getByLabel(`Cantidad exacta talla ${t}`).fill(String(n));

test.skip(!process.env["E2E_BRIDGE_SIMULADO"], "app en modo directo contra 127.0.0.1:8799");

for (const v of [
  { width: 1536, height: 730 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 810 },
])
  test(`se decide en la ficha y se ve en el resumen · ${v.width}`, async ({ page }, info) => {
    await page.setViewportSize(v);
    await conErp(page, enTienda);
    await ficha(page);
    const hoja = page.getByTestId("ficha-de-la-prenda");
    await expect(hoja).not.toContainText("Actualizar precios");
    const ex = (await page.getByTestId("boton-existencias").boundingBox())!;
    expect(ex.height).toBeLessThanOrEqual(24);

    await poner(page, "32", 3);
    await poner(page, "34", 50);
    await poner(page, "36", 3);
    await expect(page.getByTestId("surtido-ficha")).toHaveText("7 de tienda · 49 de almacén");
    await page.screenshot({ path: info.outputPath("1-cuantas.png") });

    /* El primer toque pregunta; no agrega. */
    await page.getByTestId("agregar-al-pedido").click();
    await expect(page.getByTestId("rejilla-surtido")).toBeVisible();
    const tienda = (t: string) => page.getByLabel(`Piezas de tienda, talla ${t}`);
    await expect(tienda("34")).toHaveValue("4");
    await expect(tienda("36")).toBeDisabled();
    await tienda("34").fill("30");
    await expect(tienda("34")).toHaveValue("4");
    await page.getByRole("button", { name: "Una menos de tienda, talla 34" }).click();
    await expect(page.getByTestId("surtido-almacen").nth(1)).toHaveText("47");
    await page.screenshot({ path: info.outputPath("2-de-donde.png") });
    await page.getByTestId("agregar-al-pedido").click();
    await expect(hoja).toHaveCount(0);

    await page.getByTestId("ver-pedido-y-continuar").click();
    await page.getByTestId("panel-del-pedido").getByTestId("pagar-ahora").click();
    await page.getByTestId("anq-nombre").fill("Cliente V140");
    await page.getByTestId("anq-telefono").fill("8331234567");
    await page.getByTestId("anq-seguir").click();
    const tabla = page.getByTestId("hoja-tallas");
    await expect(tabla).toBeVisible({ timeout: 20_000 });
    await expect(tabla.locator("tfoot")).toHaveText(/56\s*6\s*50/);
    await tabla.getByRole("button", { name: "Una menos de tienda, talla 34" }).click();
    await expect(tabla.locator("tfoot")).toHaveText(/56\s*5\s*51/);
    await tabla.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("3-resumen.png") });
    /* Nada se encima: lo de cada celda cabe en su celda. */
    const fuera = await tabla.evaluate(
      (e) =>
        [...e.querySelectorAll("td, th")].filter((c) => c.scrollWidth > c.clientWidth + 1).length,
    );
    expect(fuera).toBe(0);
  });

test("9 tallas caben sin desplazar en las dos caras", async ({ page }, info) => {
  await conErp(page, enTienda);
  await ficha(page);
  for (const t of TALLAS.slice(0, 9)) await poner(page, t, 12);
  const mide = () =>
    page.getByTestId("ficha-de-la-prenda").evaluate((e) => e.scrollHeight - e.clientHeight);
  expect(await mide()).toBeLessThanOrEqual(0);
  await page.getByTestId("agregar-al-pedido").click();
  expect(await mide()).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("nueve.png") });
  await page.getByRole("button", { name: "Todo de almacén" }).click();
  await expect(page.getByTestId("surtido-ficha")).toHaveText("0 de tienda · 108 de almacén");
  await page.getByTestId("surtido-volver").click();
  await expect(page.getByLabel("Cantidad exacta talla 32")).toHaveValue("12");
});

test("si la tienda no tiene, no hay nada que preguntar: un toque y lo dice", async ({ page }) => {
  await conErp(page, () => 0);
  await ficha(page);
  await poner(page, "32", 3);
  await expect(page.getByTestId("surtido-ficha")).toContainText("la tienda no tiene");
  await page.getByTestId("agregar-al-pedido").click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toHaveCount(0);
});
