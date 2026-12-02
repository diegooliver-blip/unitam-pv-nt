import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

/* v64 · BANCO DE LOGOTIPOS Y TIRA DE PRENDAS DEL ESTUDIO (Diego, 2026-10-23).
 * «Edito mi primera prenda pero NO quiero aplicar los mismos logotipos a otras
 * prendas.» Se suben 4 logotipos (el tope ya es 10 por pedido), se elige la
 * prenda 2 en la tira de arriba del estudio, se le pone un logotipo distinto
 * al de la prenda 1 y, al volver a la prenda 1, ésta no cambió. */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const SCRATCH = process.env.CAPTURAS_V64;
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, color: string, nombre: string) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
}

async function terminarElLogo(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
  if (await seguir.isVisible()) {
    await seguir.click();
    const hayHilos = await hilos
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hayHilos) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    }
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
}

/** Los logotipos PUESTOS (con posición) de cada prenda, leídos del borrador. */
const puestos = (page: Page) =>
  page.evaluate(() => {
    type E = { modo?: string; logo?: unknown; logoNombre?: unknown; sinPosicion?: boolean };
    window.dispatchEvent(new Event("pagehide")); // guarda ya lo pendiente (400 ms)
    const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, E | null> }[] }[];
    } | null;
    return (g?.partidas ?? []).map((p) =>
      [
        ...new Set(
          p.renglones.flatMap((r) =>
            Object.entries(r.elecciones).flatMap(([k, e]) =>
              e && e.modo === "imagen" && e.logo && !e.sinPosicion
                ? [`${k}:${JSON.stringify([e.logoNombre, e.logo]).slice(0, 200)}`]
                : [],
            ),
          ),
        ),
      ].sort(),
    );
  });

/* PENDIENTE (Diego, 2026-12-02): el selector «Prenda 1 de N» se quitó del
 * estudio; cambiar de prenda se hará desde el carrito («Personalizar logotipo»
 * de esa prenda). Falta reescribir el paso 2 de esta prueba por ese camino. */
test.fixme("4 logotipos en el banco; la prenda 2 lleva otro y la prenda 1 no cambia", async ({
  page,
}, info) => {
  test.setTimeout(600_000);
  const ruta = (n: string) => (SCRATCH ? `${SCRATCH}\\${n}` : info.outputPath(n));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6341C", 2);
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* La tira de prendas sólo vive dentro del estudio (Diego, 2026-10-28):
   * en 4.1 Logotipo no aparece. */
  await expect(page.getByTestId("selector-de-prenda")).toHaveCount(0);

  /* 1. El banco: 4 logotipos (el primero en 4.1, los otros desde el estudio). */
  await subir(page, "#c0392b", "logo-1.png");
  await terminarElLogo(page);
  const logos = page.getByTestId("logotipo-para-asignar");
  await expect(logos).toHaveCount(1);
  for (const [i, color] of ["#1f4fbf", "#1e8449", "#7d3c98"].entries()) {
    await page.getByTestId("subir-nuevo-bordado").click();
    await subir(page, color, `logo-${i + 2}.png`);
    await terminarElLogo(page);
    await expect(page.getByTestId("ventana-reemplazar-archivo")).toHaveCount(0);
    await expect(logos).toHaveCount(i + 2);
  }

  /* El logotipo 1 va al pecho izquierdo de la prenda 1. */
  await logos.first().click();
  const pechoIzq = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
  await pechoIzq.click();
  await expect(pechoIzq).toHaveAttribute("data-puesta", /.+/);
  const antes = await puestos(page);
  expect(antes[0]!.length).toBeGreaterThan(0);

  /* 2. La tira enseña todas las prendas del carrito (2026-10-28); la prenda 2
   * se ve en el carrito (sin «Lleva / Sin bordado» desde el 2026-11-23). */
  await marcarDesdeElCarrito(page, /CAMISA/i, { irAlEstudio: false });
  await page.keyboard.press("Escape");
  const hoja = page.getByTestId("panel-del-pedido");
  if (await hoja.isVisible())
    await hoja
      .getByRole("button", { name: /Cerrar/i })
      .first()
      .click();
  /* v47 (DEFINIDO 2026-12-02): la tira con fotos es un selector «Prenda 1 de 2». */
  const lista = page.getByTestId("selector-de-prenda-lista");
  await expect(lista).toBeVisible();
  const prendas = lista.locator("option");
  await expect(prendas).toHaveCount(2);
  const valorDe = async (i: number) => (await prendas.nth(i).getAttribute("value"))!;
  await expect(lista).toHaveValue(await valorDe(0));
  await page.waitForTimeout(600);
  await page.screenshot({ path: ruta("v64-prenda-1.png") });

  /* 3. Prenda 2: la bandeja trae los 4 del pedido; se pone el logotipo 3. */
  await lista.selectOption({ index: 1 });
  await expect(lista).toHaveValue(await valorDe(1));
  await expect(logos).toHaveCount(4);
  await logos.nth(2).click();
  const pecho2 = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
  await pecho2.click();
  await expect(pecho2).toHaveAttribute("data-puesta", /.+/);
  await expect(prendas.nth(1)).toHaveText(/1 logotipo/);
  await page.waitForTimeout(600);
  await page.screenshot({ path: ruta("v64-prenda-2.png") });

  const despues = await puestos(page);
  expect(despues[1]!.length).toBe(1);
  const nombreDe = (s: string) => s.split(":").slice(1).join(":");
  expect(despues[0]!.map(nombreDe)).not.toContain(nombreDe(despues[1]![0]!));

  /* 4. De vuelta a la prenda 1: ya lleva logotipo, así que pregunta
   * (Diego, 2026-10-28); «Conservar lo asignado» la deja como estaba. */
  await lista.selectOption({ index: 0 });
  await page.getByTestId("reiniciar-asignacion-conservar").click();
  await expect(lista).toHaveValue(await valorDe(0));
  /* Abre en el estudio con sus puntos, no en 4.1 pidiendo el logotipo otra
   * vez (Diego, 2026-10-28: «se está regresando mucho»). */
  await expect(page.locator('[data-punto-parte="Pecho izquierdo"]').first()).toBeVisible();
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
  expect((await puestos(page))[0]).toEqual(antes[0]);
  await page.waitForTimeout(600);
  await page.screenshot({ path: ruta("v64-de-vuelta-prenda-1.png") });

  /* 5. A la prenda 2 reiniciando: su logotipo regresa a la bandeja, los 4
   * siguen en el banco y la prenda 1 no se toca. */
  await lista.selectOption({ index: 1 });
  await page.getByTestId("reiniciar-asignacion-confirmar").click();
  await expect(lista).toHaveValue(await valorDe(1));
  await expect(prendas.nth(1)).toHaveText(/Sin logotipo/);
  await expect(logos).toHaveCount(4);
  expect((await puestos(page))[1]).toEqual([]);
  expect((await puestos(page))[0]).toEqual(antes[0]);
  await page.waitForTimeout(600);
  await page.screenshot({ path: ruta("v64-prenda-2-reiniciada.png") });
});
