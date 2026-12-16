import { expect, test } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
  botonUsarLogotipo,
} from "./entrar";

/* v42 · ESTUDIO: LOGOTIPO → DÓNDE VA → TAMAÑO → REVISAR (Diego, 2026-10-15).
 *
 * Por el camino de Diego (catálogo → carrito → «Personalizar bordado»), en la
 * pantalla horizontal de 1920×1080:
 *   · el estudio abre en 4.1 Logotipo, con los tres orígenes en su orden:
 *     QR del celular, los que ya existen en la base, subir de esta tablet;
 *   · en 4.2 el logotipo elegido flota «sin posición»; se toca y se toca la
 *     posición; cada parte enseña ≤5 posiciones + «Más posiciones…»;
 *   · atrás regresa UN sub-paso, no sale del estudio. */

test.use({ viewport: { width: 1920, height: 1080 } });

test.beforeEach(() => {
  test.slow();
});

test("logotipo primero, logos flotando, top-5 y atrás exacto", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 Logotipo. */
  const tira = page.getByTestId("subpasos-del-estudio");
  await expect(tira.locator('[aria-current="step"]')).toContainText("Logotipo");
  await expect(page.getByTestId("barra-de-tallas")).toHaveCount(0);
  await expect(page.getByText(/Este bordado va en las \d+ tallas/)).toHaveCount(0);
  const origenes = page.locator(
    '[data-testid="de-donde-sale"] :is([data-testid="abrir-qr"], [data-testid="ver-indice"], [data-testid="abrir-archivo"])',
  );
  await expect(origenes).toHaveCount(3);
  const orden = await origenes.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(orden).toEqual(["abrir-qr", "ver-indice", "abrir-archivo"]);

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

  /* 4.2 Dónde va: el logo flota sin posición. */
  /* «Dónde va» es la pestaña «Posición» del Estudio de bordado (2026-10-20). */
  await expect(tira.locator('[aria-current="step"]')).toContainText("Estudio de bordado");
  await expect(page.getByTestId("pestana-posicion")).toHaveAttribute("aria-selected", "true");
  const logos = page.getByTestId("logotipo-para-asignar");
  await expect(logos).toHaveCount(1);
  await expect(logos.first()).toContainText("Sin posición");
  const listo = page.getByTestId("continuar-posiciones");
  /* Desde el 2026-10-23 la restricción no detiene: «Tamaño» no se apaga (v61). */
  await expect(listo).toBeEnabled();

  /* SIN BOTONERA (Diego, 2026-11-24, orden 9): ni «Más posiciones» ni top a la
   * vista; la posición se elige con clic derecho sobre el punto verde, que
   * despliega a lo más las 6 más usadas (más «Ver todas»). */
  await expect(page.locator('[data-testid^="mas-posiciones-"]')).toHaveCount(0);
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  await logos.first().click();
  await page.locator("button[data-punto-parte]").first().click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  expect(await renglones.count()).toBeGreaterThan(0);
  expect(await renglones.count()).toBeLessThanOrEqual(6);
  await renglones.first().click();
  /* Posición poco usada (2026-12-09): pide confirmar antes de cerrar. */
  await confirmarPosicionPocoUsada(page);
  /* Elegir cierra el menú. */
  await expect(menu).toBeHidden();
  await expect(logos.first()).not.toContainText("Sin posición");
  await expect(listo).toBeEnabled();
  await listo.click();

  /* La pestaña «Tamaño y ajustes» del mismo Estudio de bordado (2026-10-20);
   * «Atrás» desde el estudio regresa al logotipo (4.1). */
  await expect(listo).toHaveAttribute("aria-selected", "true");
  await expect(tira.locator('[aria-current="step"]')).toContainText("Estudio de bordado");
  await page.goBack();
  await expect(tira.locator('[aria-current="step"]')).toContainText("Logotipo");
});
