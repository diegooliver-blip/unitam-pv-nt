import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* Carrito → «Pagar ahora» → la hoja del pedido (el camino de v58). */
async function hastaLaHoja(page: Page, piezas: number) {
  await clienteNuevo(page, "CLIENTE V132");
  await alCarrito(page, SKU, piezas);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
}

/* v132 · AGREGAR EN EL RESUMEN (comentario 6 de la retroalimentación de
 * sucursal, 2026-12-21): desde la hoja del pedido se agrega otra prenda con el
 * buscador único y la ficha del catálogo, sin salir del resumen; la franja dice
 * qué cambió y «Deshacer» lo regresa exacto.
 *   SOLO=v132-agregar REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * ESCRITA SIN CORRER el 2026-12-21: la primera corrida puede pedir ajustar el
 * camino hasta la hoja del pedido y los SKU (necesitan tallas vivas en el ERP). */
const SKU = process.env["V132_SKU"] ?? "BAISTCBA6840U";
const OTRA = process.env["V132_OTRA"] ?? "BAISTCBA6830U";

test("agregar una prenda desde el resumen, con Deshacer", async ({ page }) => {
  await hastaLaHoja(page, 4);

  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible({ timeout: 30_000 });
  const prendas = hoja.getByTestId("cierre-prenda");
  await expect(prendas).toHaveCount(1);
  const totalAntes = await hoja.getByTestId("hoja-total").innerText();
  const primeraAntes = await prendas.first().getByTestId("hoja-tallas").innerText();

  /* El botón, a la vista y de 44 px o más en pantalla (la hoja va al 80 %). */
  const boton = hoja.getByTestId("hoja-agregar");
  await expect(boton).toBeVisible();
  expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await boton.click();

  /* La ventana: dos filtros y el buscador único. */
  const ventana = page.getByTestId("resumen-agregar");
  await expect(ventana).toBeVisible();
  await expect(ventana.getByTestId("resumen-agregar-filtro-prendas")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(ventana.getByTestId("resumen-agregar-filtro-digitalizacion")).toBeVisible();
  await ventana.getByTestId("resumen-agregar-campo").fill(OTRA);
  await ventana.getByTestId("resumen-agregar-opcion").first().click();

  /* La MISMA ficha del catálogo: foto o «Foto real pendiente», aviso de color,
   * tallas con su campo; una talla agotada no se puede escoger. */
  await expect(ventana.getByTestId("aviso-colores-pueden-variar")).toBeVisible();
  const campo = ventana.locator("input[inputmode='numeric']:not([disabled])").first();
  await campo.fill("3");
  await expect(ventana.getByTestId("subtotal-ficha")).not.toHaveText(/\$0\.00/);
  await ventana.getByTestId("agregar-al-pedido").click();

  /* Se agregó sin salir del resumen y lo de antes quedó igual. */
  await expect(ventana).toBeHidden();
  await expect(hoja).toBeVisible();
  await expect(prendas).toHaveCount(2);
  expect(await prendas.first().getByTestId("hoja-tallas").innerText()).toBe(primeraAntes);
  const franja = hoja.getByTestId("hoja-agregado");
  await expect(franja.getByTestId("hoja-agregado-texto")).toContainText("Se agregó");
  await expect(franja.getByTestId("hoja-agregado-texto")).toContainText("3 pzas");
  await expect(franja.getByTestId("hoja-agregado-texto")).toContainText("el total pasó de");
  await expect(franja.getByTestId("hoja-agregado-abrir-estudio")).toBeVisible();
  expect(await hoja.getByTestId("hoja-total").innerText()).not.toBe(totalAntes);

  /* Deshacer: el pedido exacto de antes. */
  await franja.getByTestId("hoja-agregado-deshacer").click();
  await expect(prendas).toHaveCount(1);
  await expect(hoja.getByTestId("hoja-total")).toHaveText(totalAntes);
  expect(await prendas.first().getByTestId("hoja-tallas").innerText()).toBe(primeraAntes);
  await expect(franja).toBeHidden();
});

test("el filtro «Digitalización» abre el servicio dentro del pedido", async ({ page }) => {
  await hastaLaHoja(page, 2);
  const hoja = page.getByTestId("hoja-del-pedido");
  await hoja.getByTestId("hoja-agregar").click();
  const ventana = page.getByTestId("resumen-agregar");
  await ventana.getByTestId("resumen-agregar-filtro-digitalizacion").click();
  await expect(ventana.getByTestId("resumen-agregar-digitalizacion")).toBeVisible();
  /* Cerrar sin agregar no deja franja ni cambia el pedido. */
  await ventana.getByTestId("resumen-agregar-cerrar").click();
  await expect(ventana).toBeHidden();
  await expect(hoja.getByTestId("hoja-agregado")).toBeHidden();
  await expect(hoja.getByTestId("cierre-prenda")).toHaveCount(1);
});
