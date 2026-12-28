import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  pasarTuLogo,
  ubicarElTexto,
} from "./entrar";

/* v141 · SIN INTERNET EL PEDIDO NO SE PIERDE (Diego, 2026-12-28, comentario 9:
 * «Si se llega a ir el internet, se apaga la computadora o algo pasa, el pedido
 * NO SE GUARDA; debería irse guardando todo de manera automática»).
 *
 * Arma un pedido con logotipo y texto, corta la red (`context.setOffline`),
 * comprueba el indicador «Sin conexión: se guarda en este equipo», CIERRA la
 * página (como apagar: la pestaña nueva no trae sessionStorage ni el lugar) y
 * abre otra en el mismo equipo. Se debe ofrecer «Tienes un pedido sin terminar
 * de CLIENTE DE PRUEBA…», y «Retomar» deja cliente, prendas, logotipo y texto
 * como estaban. Lógica de la decisión: `src/lib/retomar-borrador.ts`
 * (`evals/datos/reglas-retomar-borrador.ts`). */

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const LOGO = readFileSync("evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg");
const TEXTO = "TALLER LOPEZ";

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

/** Lo que el borrador del disco dice del pedido, para comparar antes/después. */
async function huellaDelBorrador(page: Page) {
  return page.evaluate(() => {
    const crudo = localStorage.getItem("unitam:borrador");
    if (!crudo) return null;
    const b = JSON.parse(crudo) as {
      encabezado: { cliente: string };
      partidas: { sku?: string; renglones: unknown[] }[];
      fuera?: string[];
    };
    const texto = JSON.stringify(b.partidas);
    return {
      cliente: b.encabezado.cliente,
      partidas: b.partidas.length,
      skus: b.partidas.map((p) => p.sku ?? "").sort(),
      imagenes: (b.fuera ?? []).length,
      conTexto: texto.includes("TALLER LOPEZ"),
    };
  });
}

test("cortar internet y cerrar la página: al abrir otra se retoma TODO", async ({
  page,
  context,
}) => {
  /* 1 · Pedido con logotipo y texto. */
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, { name: "escudo.jpeg", mimeType: "image/jpeg", buffer: LOGO });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(1, { timeout: 15_000 });

  const mas = page.getByTestId("agregar-texto");
  if (await mas.isVisible().catch(() => false)) {
    await mas.click();
    const clave = page.locator('[data-testid^="clave-texto-"]').first();
    if (await clave.isVisible().catch(() => false)) await clave.click();
    await ubicarElTexto(page);
    await page.getByTestId("texto-renglon-1").fill(TEXTO);
    await page.getByTestId("hilo-renglon-1").locator('[role="radio"]:enabled').first().click();
  }

  /* 2 · Se guarda solo y lo dice. */
  await expect(page.getByTestId("indicador-guardado")).toContainText("Guardado ✓", {
    timeout: 15_000,
  });

  /* 3 · Se va el internet. */
  await context.setOffline(true);
  await expect(page.getByTestId("indicador-guardado")).toHaveText(
    "Sin conexión: se guarda en este equipo",
  );
  await page.waitForTimeout(1_500);
  const antes = await huellaDelBorrador(page);
  expect(antes, "hay borrador en el disco").not.toBeNull();
  expect(antes!.cliente).toBe("CLIENTE DE PRUEBA");
  expect(antes!.partidas).toBeGreaterThan(0);
  expect(antes!.imagenes, "el logotipo va en el borrador").toBeGreaterThan(0);

  /* 4 · «Se apaga la computadora»: se cierra la página sin más. */
  await page.close({ runBeforeUnload: true });

  /* 5 · Vuelve el internet y se abre otra página en el mismo equipo. */
  await context.setOffline(false);
  const otra = await context.newPage();
  await otra.goto("/");
  const ofrecido = otra.getByTestId("borrador-ofrecido");
  await expect(ofrecido).toBeVisible({ timeout: 30_000 });
  await expect(ofrecido).toContainText("Tienes un pedido sin terminar de CLIENTE DE PRUEBA");
  await expect(otra.getByTestId("borrador-retomar")).toBeVisible();
  await expect(otra.getByTestId("borrador-empezar-otro")).toBeVisible();

  /* 6 · Retomar deja todo como estaba. */
  await otra.getByTestId("borrador-retomar").click();
  await expect(otra.getByTestId("bienvenida")).toHaveCount(0);
  await otra.waitForTimeout(2_000);
  const despues = await huellaDelBorrador(otra);
  expect(despues, "el borrador sigue tras retomar").not.toBeNull();
  expect(despues!.cliente).toBe(antes!.cliente);
  expect(despues!.partidas).toBe(antes!.partidas);
  expect(despues!.skus).toEqual(antes!.skus);
  expect(despues!.imagenes).toBe(antes!.imagenes);
  expect(despues!.conTexto).toBe(antes!.conTexto);
  await expect(otra.getByText(/Se perdió la imagen/i)).toHaveCount(0);
});
