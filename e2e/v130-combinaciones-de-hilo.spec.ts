import { expect, test } from "@playwright/test";
import { alCarrito, elegirCamino, entrar } from "./entrar";

/* v130 · COMBINACIONES DE HILO (comentario 8 de la retroalimentación de
 * sucursal, 2026-12-21): el mismo logotipo con otro juego de hilos en algunas
 * piezas. En «Editar esta prenda» de la hoja: la Base se ve sin abrir nada,
 * «Nueva combinación» avisa que no tiene costo, se reparte por talla en ≤ 5
 * toques, la tabla pieza por pieza llena hacia abajo, y «Deshacer» lo regresa.
 *   SOLO=v130-combinaciones REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * ESCRITA SIN CORRER el 2026-12-21: la primera corrida puede pedir ajustar el
 * camino hasta la hoja del pedido (cliente, logotipo con hilos identificados
 * en el paso 3 y «Editar esta prenda») y los SKU de las dos tallas. */
const SKU_1 = process.env["V130_SKU_1"] ?? "BAISTCBA6830U40";
const SKU_2 = process.env["V130_SKU_2"] ?? "BAISTCBA6830U44";
const TALLA_2 = process.env["V130_TALLA_2"] ?? "44";
const HILO = process.env["V130_HILO"] ?? "1002";

test("dos combinaciones repartidas por talla, tabla y Deshacer", async ({ page }) => {
  await entrar(page);
  await elegirCamino(page, "nuevo");
  await alCarrito(page, SKU_1, 60);
  await alCarrito(page, SKU_2, 40);
  /* Hasta «Editar esta prenda» con un logotipo y sus hilos: el camino exacto
   * lo fija la primera corrida. */
  const panel = page.getByTestId("combinaciones-de-hilo").first();
  await expect(panel).toBeVisible({ timeout: 30_000 });

  /* La combinación asignada se VE sin abrir nada: nombre, muestras y piezas. */
  const base = panel.getByTestId("combinacion-base");
  await expect(base).toContainText("Base");
  await expect(base.getByTestId("combinacion-piezas")).toHaveText("100 pzas");
  /* Con una sola combinación no hay nada que aplicar. */
  await expect(panel.getByTestId("combinacion-aplicar")).toHaveCount(0);

  /* Nueva combinación: parte de la base, se cambia un hilo, se nombra. */
  const nueva = panel.getByTestId("combinacion-nueva");
  expect((await nueva.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await nueva.click();
  const editor = panel.getByTestId("combinacion-editor");
  await expect(editor.getByTestId("combinacion-cobro")).toContainText("no tiene costo");
  await editor.getByTestId("combinacion-nombre").fill("Marino");
  await editor.getByTestId("combinacion-cambiar-hilo").first().click();
  await editor.getByTestId("combinacion-buscar-hilo").fill(HILO);
  await editor.getByTestId(`combinacion-opcion-${HILO}`).click();
  await editor.getByTestId("combinacion-guardar").click();
  await expect(panel.getByTestId("combinacion-c1")).toContainText("Marino");

  /* Repartir por talla: la combinación queda elegida al crearla y «Por talla»
   * es el modo de entrada → talla + Aplicar = 2 toques (≤ 5). */
  let toques = 0;
  const tocar = async (id: string) => {
    toques += 1;
    await panel.getByTestId(id).click();
  };
  const t0 = Date.now();
  await tocar(`combinacion-talla-${TALLA_2}`);
  await tocar("combinacion-aplicar-ya");
  await expect(panel.getByTestId("combinacion-hecho")).toContainText("40 piezas");
  expect(Date.now() - t0).toBeLessThan(600);
  expect(toques).toBeLessThanOrEqual(5);
  await expect(panel.getByTestId("combinacion-c1").getByTestId("combinacion-piezas")).toHaveText(
    "40 pzas",
  );
  await expect(base.getByTestId("combinacion-piezas")).toHaveText("60 pzas");
  await expect(panel.getByTestId("combinacion-aviso")).toHaveCount(0);

  /* Deshacer regresa las 100 a la base. */
  await panel.getByTestId("combinacion-deshacer").click();
  await expect(base.getByTestId("combinacion-piezas")).toHaveText("100 pzas");

  /* La tabla pieza por pieza: 100 renglones, sólo se pinta lo visible. */
  await panel.getByTestId("combinacion-modo-tabla").click();
  const tabla = panel.getByTestId("combinacion-tabla");
  await expect(tabla).toHaveAttribute("data-filas", "100");
  expect(await tabla.getByTestId("combinacion-renglon").count()).toBeLessThan(40);
  await tabla.getByTestId("combinacion-celda").first().selectOption({ label: "Marino" });
  const t1 = Date.now();
  await tabla.getByTestId("combinacion-llenar").first().click();
  await expect(panel.getByTestId("combinacion-aplicar-ya")).toHaveText("Aplicar 100 cambios");
  expect(Date.now() - t1).toBeLessThan(300);
  await panel.getByTestId("combinacion-aplicar-ya").click();
  await expect(panel.getByTestId("combinacion-c1").getByTestId("combinacion-piezas")).toHaveText(
    "100 pzas",
  );

  /* Cambiar la BASE cuando hay otra combinación se pregunta, con sus piezas. */
  await panel.getByTestId("combinacion-deshacer").click();
  /* La talla sigue marcada de antes: modo, combinación y aplicar. */
  await panel.getByTestId("combinacion-modo-talla").click();
  await panel.getByTestId("combinacion-c1").click();
  await panel.getByTestId("combinacion-aplicar-ya").click();
  await base.click();
  await panel.getByTestId("combinacion-cambiar-hilos").click();
  await editor.getByTestId("combinacion-cambiar-hilo").first().click();
  await editor.getByTestId("combinacion-buscar-hilo").fill("1174");
  await editor.getByTestId("combinacion-opcion-1174").click();
  await editor.getByTestId("combinacion-guardar").click();
  await expect(page.getByTestId("combinacion-confirmar-base")).toContainText("60 piezas");
});
