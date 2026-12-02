import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  abrirAccionesDelLogotipo,
  menuDelBordado,
  clienteNuevo,
  abrirTalla,
  alTamanoEnLaPrenda,
  aceptarRecodificacionSiAparece,
  elegirAlSoltar,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

/* MEJORAS-2026-10-14 §2 · Editar logotipos, tamaños y listas.
 *
 * 1. El precio de la posición se recalcula en local: del toque a un tamaño al
 *    texto nuevo de `precio-de-la-posicion` pasan menos de 300 ms (medido en el
 *    navegador, sin el viaje de ida y vuelta de Playwright).
 * 2. «Eliminar» pregunta nombrando el logotipo, la posición y la prenda; «No»
 *    no quita nada y «Sí, quitar» ofrece «Deshacer». */

test.beforeEach(() => {
  test.slow();
});

async function alTamanoConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

/* LOGOTIPO SUBIDO, NO DEL ÍNDICE. El primero del índice para «IMSS» es de otra
 * sucursal, y desde el 2026-10-23 (DEFINIDO «Recodificación de otra sucursal:
 * sin tamaño ni hilos») sus tamaños se ven pero deshabilitados: tocar otro no
 * cambia el precio. Para medir el recálculo hace falta un logotipo propio. */
async function alTamanoConLogoSubido(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo-unitam.png",
    mimeType: "image/png",
    buffer: readFileSync("public/logo-unitam.png"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  /* [Usar] lleva DIRECTO al estudio (DEFINIDO 2026-12-01 noche, «Una sola
   * tarjeta por logotipo»): ya no hay paso de hilos en medio. */
  await botonUsarLogotipo(page).click();
  await expect(page.getByTestId("hilos-continuar")).toHaveCount(0);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

test("cambiar el tamaño recalcula el precio en < 300 ms", async ({ page }) => {
  /* SIN BOTONES CHICO / MEDIANO / GRANDE (DEFINIDO 2026-11-25 noche 2, «El
   * tamaño lo define la posición»): el tamaño cambia escribiendo la medida, y
   * el escalón que se cobra es el del NT (≤13 Chico, ≤20 Mediano, más Grande).
   * En el pecho todo cabe en Chico; en la espalda (Grande hasta 28) bajar el
   * ancho de escalón cambia el escalón y con él el precio de la posición. */
  await alTamanoConLogoSubido(page);
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  const punto = page
    .locator('[data-testid="posicion-libre-en-la-prenda"][data-punto-parte^="Espalda#"]')
    .first();
  await expect(punto).toBeVisible();
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  const b = (await punto.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await elegirAlSoltar(page, null);
  const fila = page.locator('[data-testid="fila-del-menu"][data-posicion^="Espalda"]').first();
  await expect(fila).toBeVisible();
  if ((await fila.getAttribute("aria-selected")) !== "true") await fila.click();
  const clase = page.getByTestId("medida-libre-clase");
  await expect(clase).toHaveText(/Entra en (Chico|Mediano|Grande)/);
  /* El logotipo llega con la medida que traía del pecho (medida congelada al
   * pasar a la espalda, v73): de Chico se sube a 18 cm (Mediano); si no, se
   * baja a 8 (Chico). Las dos caben en la espalda. */
  const eraChico = /Chico/.test((await clase.textContent()) ?? "");
  const nuevo = eraChico ? "18" : "8";
  const ancho = page.getByTestId("medida-libre-ancho");
  await expect(ancho).toBeEnabled();
  const ms = await ancho.evaluate(
    (campo, v) =>
      new Promise<number>((resolver, fallar) => {
        const precio = document.querySelector('[data-testid="precio-de-la-posicion"]');
        if (!precio) return fallar(new Error("sin precio-de-la-posicion"));
        const antes = precio.textContent;
        const t0 = performance.now();
        const obs = new MutationObserver(() => {
          if (precio.textContent !== antes) {
            obs.disconnect();
            resolver(performance.now() - t0);
          }
        });
        obs.observe(precio, { childList: true, subtree: true, characterData: true });
        /* Lo mismo que teclear: el valor nativo y el evento `input` de React. */
        const valor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        valor.call(campo, v);
        campo.dispatchEvent(new Event("input", { bubbles: true }));
        setTimeout(() => fallar(new Error("el precio no cambió en 2 s")), 2000);
      }),
    nuevo,
  );
  await expect(clase).toHaveText(eraChico ? /Entra en Mediano/ : /Entra en Chico/);
  console.log(`[mejoras-2] precio recalculado en ${ms.toFixed(1)} ms`);
  test.info().annotations.push({ type: "medida", description: `${ms.toFixed(1)} ms` });
  expect(ms).toBeLessThan(300);
});

test("el clic derecho quita el bordado de la prenda y Deshacer lo devuelve", async ({ page }) => {
  /* «ELIMINAR» SALIÓ DEL INSPECTOR (Diego, 2026-10-20): vive en el clic derecho
   * sobre el bordado. Las demás acciones siguen en «Posición» (plegada). */
  await alTamanoConLogoDelIndice(page);
  const acciones = await abrirAccionesDelLogotipo(page);
  for (const id of ["editar-logotipo", "reemplazar-archivo-logotipo", "cambiar-posicion-logotipo"])
    await expect(acciones.getByTestId(id)).toBeVisible();
  await expect(acciones.getByTestId("eliminar-logotipo")).toHaveCount(0);

  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);
  const menu = await menuDelBordado(page);
  await menu.getByTestId("quitar-en-la-prenda").click();
  await expect(puestos).toHaveCount(0);
  await expect(page.getByTestId("deshacer-posicion")).toBeVisible();
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(puestos).toHaveCount(1);
});
