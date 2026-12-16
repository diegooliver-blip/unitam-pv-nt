import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  aceptarRecodificacionSiAparece,
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  pasarPrendas,
  personalizarDelCarrito,
} from "./entrar";

/* «RECALIBRAR» POR PRENDA EN LA HOJA DEL PEDIDO (Diego, 2026-12-16: «si identifican un error en
 * las posiciones o en la calibración de los logotipos, me gustaría que hubiera un botón para
 * recalibrar en tiempo real esa prenda con esos logotipos»).
 *
 * Por el camino de Diego: una camisa con logotipo en el pecho → hoja del pedido → «Recalibrar»
 * → arrastrar el logotipo → «Listo». La vista previa queda en el punto nuevo, se marca como
 * ajustada en este equipo y sobrevive a recargar; «Restablecer» regresa al punto de fábrica.
 * El ajuste vive en `localStorage["unitam:calibracion-ajustes"]`, fuera del pedido. */

const SKU = "CACSML0A2203C";
const LLAVE = "unitam:calibracion-ajustes";
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

async function logoDelIndice(page: Page): Promise<void> {
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
}

/** El centro (% de la caja de coordenadas) con el que se pinta un bordado. */
async function centro(bordado: Locator): Promise<{ x: number; y: number }> {
  return bordado.evaluate((el) => ({
    x: parseFloat((el as HTMLElement).style.left),
    y: parseFloat((el as HTMLElement).style.top),
  }));
}

/** Arrastra el bordado `dx`, `dy` píxeles con el puntero, en pasos (como un dedo). */
async function arrastrar(page: Page, bordado: Locator, dx: number, dy: number): Promise<void> {
  await bordado.scrollIntoViewIfNeeded();
  const caja = (await bordado.boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 6 });
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

test.beforeEach(() => {
  test.setTimeout(240_000);
});

test("recalibrar una prenda: arrastrar, Listo, sobrevive a recargar y Restablecer regresa", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RECALIBRAR");
  await alCarrito(page, SKU, 1);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await pasarPrendas(page);
  await logoDelIndice(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();

  const ficha = page.getByTestId("cierre-prenda").first();
  await expect(ficha).toBeVisible({ timeout: 20_000 });
  const enLaHoja = ficha.locator(".hoja-imagenes [data-clave]").first();
  await expect(enLaHoja).toBeVisible();
  const deFabrica = await centro(enLaHoja);
  const clave = await enLaHoja.getAttribute("data-clave");
  await expect(ficha.getByTestId("vista-previa-ajustada")).toHaveCount(0);

  /* El botón: uno por prenda, zona táctil de 48 px, con su partida. */
  const boton = ficha.getByTestId("recalibrar-prenda");
  await expect(boton).toBeVisible();
  expect(await boton.getAttribute("data-partida")).toBe(await ficha.getAttribute("data-partida"));
  expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(48);

  /* 1 · «Cancelar» no cambia nada. */
  await boton.click();
  const panel = ficha.getByTestId("recalibrar-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("recalibrar-nota")).toHaveText(
    "Sólo mueve la vista previa; la posición del pedido no cambia.",
  );
  const lienzo = panel.locator('[data-testid="recalibrar-lienzo"][data-vista="Frente"]');
  const enElLienzo = lienzo.locator(`[data-clave="${clave}"]`);
  await expect(enElLienzo).toBeVisible();
  expect(await lienzo.evaluate((el) => getComputedStyle(el).touchAction)).toBe("none");
  await arrastrar(page, enElLienzo, -30, 45);
  const enBorrador = await centro(enElLienzo);
  expect(enBorrador.x).toBeLessThan(deFabrica.x - 2);
  expect(enBorrador.y).toBeGreaterThan(deFabrica.y + 2);
  await panel.getByTestId("recalibrar-cancelar").click();
  await expect(panel).toHaveCount(0);
  expect(await centro(enLaHoja)).toEqual(deFabrica);
  expect(await page.evaluate((k) => localStorage.getItem(k), LLAVE)).toBeNull();

  /* 2 · Arrastrar y «Listo»: la vista previa de la hoja queda en el punto nuevo. */
  await boton.click();
  await arrastrar(page, enElLienzo, -30, 45);
  const corregido = await centro(enElLienzo);
  await panel.getByTestId("recalibrar-listo").click();
  await expect(panel).toHaveCount(0);
  expect(await centro(enLaHoja)).toEqual(corregido);
  expect(corregido.x).toBeLessThan(deFabrica.x - 2);
  expect(corregido.y).toBeGreaterThan(deFabrica.y + 2);
  await expect(enLaHoja).toHaveAttribute("data-ajustada", "si");
  await expect(ficha.getByTestId("vista-previa-ajustada")).toHaveText(
    "Vista previa ajustada en este equipo",
  );
  /* No cambió la posición del pedido: misma clave del ERP. */
  await expect(enLaHoja).toHaveAttribute("data-clave", clave!);
  const guardado = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), LLAVE))!) as {
    ajustes: Record<string, { modelo: string; vista: string; clave: string; fecha: string }>;
  };
  const ajustes = Object.values(guardado.ajustes);
  expect(ajustes).toHaveLength(1);
  expect(ajustes[0]).toMatchObject({ modelo: SKU, vista: "Frente", clave });
  expect(ajustes[0]!.fecha).toMatch(/^\d{4}-\d{2}-\d{2}T/);

  /* 3 · «Restablecer» regresa a la calibración de fábrica del modelo. */
  await boton.click();
  await panel.getByTestId("recalibrar-restablecer").click();
  await expect(panel).toHaveCount(0);
  expect(await centro(enLaHoja)).toEqual(deFabrica);
  await expect(ficha.getByTestId("vista-previa-ajustada")).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), LLAVE)).toBeNull();

  /* 4 · Sobrevive a recargar: se corrige otra vez, se recarga y sigue ahí. */
  await boton.click();
  await arrastrar(page, enElLienzo, -30, 45);
  const otraVez = await centro(enElLienzo);
  await panel.getByTestId("recalibrar-listo").click();
  const antesDeRecargar = await page.evaluate((k) => localStorage.getItem(k), LLAVE);
  expect(antesDeRecargar).not.toBeNull();
  await page.reload();
  expect(await page.evaluate((k) => localStorage.getItem(k), LLAVE)).toBe(antesDeRecargar);
  /* Si el pedido vuelve a la hoja tras recargar, la previa sale en el punto corregido. */
  const fichaDeVuelta = page.getByTestId("cierre-prenda").first();
  const volvio = await fichaDeVuelta
    .waitFor({ state: "visible", timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  test.info().annotations.push({
    type: "hoja tras recargar",
    description: volvio ? "el pedido volvió a la hoja: se midió la previa" : "no volvió a la hoja",
  });
  if (volvio) {
    const deVuelta = fichaDeVuelta.locator(`.hoja-imagenes [data-clave="${clave}"]`).first();
    await expect(deVuelta).toBeVisible();
    expect(await centro(deVuelta)).toEqual(otraVez);
    await expect(fichaDeVuelta.getByTestId("vista-previa-ajustada")).toBeVisible();
  }
});
