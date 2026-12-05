import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  TITULO_DEL_COMPROBANTE,
  abrirTalla,
  clienteNuevo,
  cobrarLoDeHoy,
  elegirCamino,
  entrar,
  irAlCierre,
} from "./entrar";

/* Un cliente que existe en el NT: el SP sólo acepta pedidos con cve_cte. */
const CLIENTE_DEL_NT = process.env["BUZON_E2E_CLIENTE"] ?? "PUBLICO EN GENERAL";

async function clienteRegistrado(page: Page) {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await page.getByRole("textbox", { name: /a nombre de qui/i }).fill(CLIENTE_DEL_NT);
  await page.locator("form").getByText(new RegExp(CLIENTE_DEL_NT, "i")).last().click();
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
}

async function levantarYMandar(page: Page) {
  page.on("response", async (r) => {
    if (r.url().includes("/erp/pedido-pv") && r.status() >= 400)
      console.log("RESPUESTA DEL BRIDGE:", r.status(), await r.text().catch(() => ""));
  });
  /* Del catálogo, no de «Compras anteriores» (el cliente ya tiene pedidos). */
  await page.locator("ul.grid img[src*='/prendas/']").first().click();
  /* Datos vivos: la talla 30 de la primera camisa está descontinuada y sin
   * precio en MENUDEO; se bloquea al llegar la existencia del ERP. Se espera a
   * que llegue y se usa la 32. */
  const t30 = page.getByRole("button", { name: /^Talla 30/ });
  if (await t30.count()) await expect(t30).toBeDisabled({ timeout: 30_000 });
  await (await abrirTalla(page, "32")).fill("2");
  await page.locator("button[data-bordar]").click();
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();
  const envio = page.getByTestId("envio-al-punto-de-venta");
  await expect(envio).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("mandar-al-punto-de-venta").click();
  await expect(page.getByTestId("envio-pv-listo")).toBeVisible({ timeout: 120_000 });
  console.log("RESULTADO:", (await envio.innerText()).replace(/\s+/g, " "));
  if (process.env["FOTO"]) await page.screenshot({ path: process.env["FOTO"] });
}

test.describe.configure({ mode: "serial" });

/* EL PEDIDO LLEGA AL NT DESDE UNA MÁQUINA SIN BRIDGE (2026-10-25).
 *
 * Simula la laptop de Diego: el fetch directo a 127.0.0.1:8787 falla, la
 * tablet cae al buzón y el bridge de la PC de Sistemas lo recoge por
 * /api/buzon-pv. Escribe un pedido REAL en la cuenta PRUEBAS, así que sólo
 * corre a propósito: `BUZON_E2E=1` y contra producción con el bridge vivo. */

test.skip(!process.env["BUZON_E2E"], "levanta un pedido real en PRUEBAS: sólo con BUZON_E2E=1");

test("en la PC del bridge, el pedido va directo y vuelve con folio PB", async ({ page }) => {
  test.setTimeout(240_000);
  await clienteRegistrado(page);
  await levantarYMandar(page);
});

test("sin bridge directo, el pedido viaja por el buzón y vuelve con folio PB", async ({ page }) => {
  test.setTimeout(240_000);
  /* Como la laptop sin bridge: el buscador de clientes tampoco alcanza el
   * ERP, así que el bloqueo empieza DESPUÉS de elegir al cliente. */
  await clienteRegistrado(page);
  await page.route(/127\.0\.0\.1:8787|localhost:8787/, (r) => r.abort("connectionrefused"));
  await levantarYMandar(page);
});

/* CLIENTE NUEVO (2026-10-25): el bridge lo da de alta en el NT (spu_GuardaCliente)
 * y luego manda el pedido. Crea un cliente REAL en el catálogo compartido: sólo
 * con BUZON_E2E_CLIENTE_NUEVO=<nombre> (Diego autorizó altas de prueba en PRUEBAS hasta la presentación del 26-oct). */
test("cliente nuevo: se da de alta en el NT y el pedido vuelve con folio PB", async ({ page }) => {
  const nombre = process.env["BUZON_E2E_CLIENTE_NUEVO"];
  test.skip(!nombre, "da de alta un cliente real: sólo con BUZON_E2E_CLIENTE_NUEVO");
  test.setTimeout(240_000);
  await clienteNuevo(page, nombre!);
  await levantarYMandar(page);
});

/* RECARGA A MEDIA ENTREGA (2026-11-02): el pedido levantado se retoma tras
 * recargar, se manda una sola vez y, ya con folio PB, recargar otra vez no lo
 * reenvía (pedido-levantado.ts, misma llave de idempotencia). */
test("recargar antes y después de mandar: se retoma y no se duplica", async ({ page }) => {
  test.setTimeout(300_000);
  await clienteRegistrado(page);
  await page.locator("ul.grid img[src*='/prendas/']").first().click();
  const t30 = page.getByRole("button", { name: /^Talla 30/ });
  if (await t30.count()) await expect(t30).toBeDisabled({ timeout: 30_000 });
  await (await abrirTalla(page, "32")).fill("1");
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();
  const envio = page.getByTestId("envio-al-punto-de-venta");
  await expect(envio).toBeVisible({ timeout: 20_000 });

  await page.reload();
  await expect(page.getByTestId("envio-pv-recuperado")).toContainText(/faltaba mandarlo/i, {
    timeout: 30_000,
  });
  const mandar = page.getByTestId("mandar-al-punto-de-venta");
  if (await mandar.isVisible().catch(() => false)) await mandar.click();
  const listo = page.getByTestId("envio-pv-listo");
  await expect(listo).toBeVisible({ timeout: 120_000 });
  const folio = ((await listo.innerText()).match(/PB\s*-?\s*0*(\d+)/i) ?? [])[1];
  console.log("FOLIO:", folio, "|", (await listo.innerText()).replace(/\s+/g, " "));
  expect(folio).toBeTruthy();

  await page.reload();
  await expect(page.getByTestId("envio-pv-recuperado")).toContainText(
    /ya estaba en el punto de venta/i,
    {
      timeout: 30_000,
    },
  );
  await expect(page.getByTestId("envio-pv-listo")).toContainText(folio!);
});
