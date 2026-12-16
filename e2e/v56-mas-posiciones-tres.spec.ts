import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
  botonUsarLogotipo,
} from "./entrar";

/* v56 · «MÁS POSICIONES» DENTRO DE CADA POSICIÓN PRINCIPAL (Diego, 2026-10-21;
 * corrige el botón único de la prenda con el top-3 global de esa mañana).
 * Como el clic derecho del punto de venta:
 *
 * 1) Las principales de la prenda en su orden (espalda, pechos, mangas,
 *    cuellos…), cada una con su interruptor.
 * 2) Debajo de CADA principal, su propio «Más posiciones»: SÓLO las
 *    sub-posiciones más usadas DE ESA principal (6 en espalda, 3 en las
 *    demás; 6 meses, o num_usos del catálogo mientras falte, y lo dice).
 * 3) Ahí mismo, «Más sub posiciones» abre todas las demás DE ESA principal.
 *
 * 23-oct (Diego, reemplaza el 6/3): en TODAS, sólo las 2 más usadas DE ESTA
 * prenda (uso-por-prenda-6m.json) y un tercer renglón «Más subposiciones» que
 * abre TODAS, en orden de popularidad. Y cada fila dice en rojo la medida
 * máxima de la posición para este modelo y talla, o el hueco. */

test.beforeEach(() => {
  test.slow();
});

async function alDondeVa(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6341C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();
}

/** Las claves de posición que el borrador guardó en la primera partida. */
async function clavesEnElPedido(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(b?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });
}

/* OLA 24-NOV (Diego, orden 9): la botonera de posiciones se fue. Lo que antes
 * vivía en «Más posiciones» de cada principal ahora es el CLIC DERECHO sobre su
 * punto verde: a lo más las 6 más usadas DE ESA región y «Ver todas (N)» con
 * todas, sin mezclar regiones. Elegir una deja esa clave en el pedido. */
test("cada punto verde trae su menú: 6 más usadas de su región y «Ver todas (N)»", async ({
  page,
}, info) => {
  await alDondeVa(page);
  await page.getByTestId("logotipo-para-asignar").first().click();
  await expect(page.locator('[data-testid^="mas-posiciones-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="parte-"][role="switch"]')).toHaveCount(0);

  const menu = page.getByTestId("menu-del-punto");
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  const punto = page.locator('button[data-punto-parte="Pecho derecho"]');
  await expect(punto).toBeVisible({ timeout: 15_000 });
  await punto.click({ button: "right" });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("data-parte", "Pecho derecho");
  const n6 = await renglones.count();
  expect(n6).toBeGreaterThan(0);
  expect(n6).toBeLessThanOrEqual(6);
  await expect(renglones.first()).toHaveAttribute("data-mas-usada", "si");
  const top = await renglones.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));

  const todas = menu.getByTestId("menu-del-punto-ver-todas");
  if (await todas.count()) {
    const n = Number((await todas.innerText()).match(/\((\d+)\)/)?.[1]);
    expect(n).toBeGreaterThan(n6);
    await todas.click();
    await expect(renglones).toHaveCount(n);
    const claves = await renglones.evaluateAll((bs) =>
      bs.map((b) => b.getAttribute("data-clave")!),
    );
    /* Todas, sin repetir, y las del top siguen ahí. */
    expect(new Set(claves).size).toBe(claves.length);
    for (const k of top) expect(claves).toContain(k);
    await expect(todas).toHaveCount(0);
  }
  await page.screenshot({ path: info.outputPath("menu-del-punto-pecho-derecho.png") });

  /* Elegir la última del menú la asigna con SU clave. */
  const elegida = renglones.last();
  const clave = (await elegida.getAttribute("data-clave"))!;
  await elegida.click();
  /* Posición poco usada (2026-12-09): pide confirmar antes de cerrar. */
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toBeHidden();
  await expect.poll(() => clavesEnElPedido(page)).toContain(clave);
  await expect(
    page.locator('[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte="Pecho derecho"]'),
  ).toHaveCount(1);
  /* La leyenda roja por fila se QUITÓ (Diego, 2026-10-23 tarde: no se leía). */
  await expect(page.getByTestId("medida-maxima-de-la-posicion")).toHaveCount(0);
});
