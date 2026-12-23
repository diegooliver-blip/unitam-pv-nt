import { expect, test, type Page } from "@playwright/test";
import {
  sinAtajoTuLogo,
  asignarPosicion,
  aceptarLogotipo,
  alCarrito,
  clienteNuevo,
  cruzarLosHilos,
  entrar,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* Esta prueba ES de «Tu logo»: sin el atajo que lo cruza solo (e2e/entrar.ts). */
test.beforeEach(async ({ page }) => {
  await sinAtajoTuLogo(page);
});

/* v125 · EL CAMINO DEL LOGOTIPO NUEVO SIN PÉRDIDAS (comentario 16 de la
 * retroalimentación de sucursal, 2026-12-21).
 *
 *   SOLO=v125-logo REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 *
 * ESCRITA SIN CORRER el 2026-12-21 (había una regresión en curso): la primera
 * corrida puede pedir ajustar selectores del catálogo, la entrada del archivo
 * o lo que tarda la estación del logotipo. */
const SKU = process.env["V125_SKU"] ?? "CACSML0A2238C";
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const BORRADOR = "unitam:borrador";

const pasoActual = (page: Page) =>
  page.getByTestId("pasos-del-logo").getAttribute("data-paso-actual");
const guardado = (page: Page) =>
  expect(page.getByTestId("guardar-cambios").first()).toHaveAttribute(
    "data-guardar-cambios",
    "guardado",
    { timeout: 15_000 },
  );
/** Huella del borrador en el disco (sin la hora en que se escribió). */
const huella = (page: Page) =>
  page.evaluate(async (llave) => {
    const crudo = localStorage.getItem(llave) ?? "";
    const sinHora = crudo.replace(/"(guardadoEn|en|al)":\s*("[^"]*"|\d+)/g, '"$1":0');
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sinHora));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }, BORRADOR);
/** Recargar: el estudio frena la salida con la caja del navegador; se acepta. */
async function recargar(page: Page) {
  page.once("dialog", (d) => void d.accept());
  await page.reload();
  /* Con arte del cliente la barra del logotipo (C16) sustituye a la tira del
   * estudio en «Bordado»: cualquiera de las dos dice que el estudio volvió. */
  await expect(
    page.getByTestId("pasos-del-logo").or(page.getByTestId("subpasos-del-estudio")).first(),
  ).toBeVisible({ timeout: 30_000 });
}

/** C22: «Recortar» vive dentro de «Tu logo»: se toca el paso y luego su recorte. */
async function abrirRecorte(page: Page) {
  await page.getByTestId("paso-del-logo-tu-logo").click();
  await page.getByTestId("tu-logo-recortar").click();
}

async function alEstudioConLogo(page: Page) {
  await entrar(page);
  await clienteNuevo(page, "CLIENTE DIECISEIS");
  await alCarrito(page, SKU, 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  /* Sin logotipo todavía: la barra está y va en «Subir». */
  await expect(page.getByTestId("pasos-del-logo")).toBeVisible();
  expect(await pasoActual(page)).toBe("subir");
  const arte = await pngDeLogo(page, {
    ancho: 900,
    alto: 600,
    x: 150,
    y: 180,
    w: 600,
    h: 300,
    color: "#1f4fbf",
  });
  await page.setInputFiles(ENTRADA, {
    name: "logo-c16.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await cruzarLosHilos(page);
}

test("la barra de pasos acompaña el logotipo nuevo de punta a punta", async ({ page }) => {
  await alEstudioConLogo(page);
  const barra = page.getByTestId("pasos-del-logo");
  await expect(barra).toBeVisible();
  await expect(page.getByTestId("paso-del-logo-subir")).toHaveAttribute("data-estado", "hecho");
  for (const p of ["subir", "tu-logo", "hilos", "bordado", "listo"]) {
    const caja = await page.getByTestId(`paso-del-logo-${p}`).boundingBox();
    expect(caja!.height, `«${p}» mide al menos 44 px`).toBeGreaterThanOrEqual(44);
    expect(caja!.width).toBeGreaterThanOrEqual(44);
  }
  /* Cada paso se toca y la barra dice dónde quedó. */
  await abrirRecorte(page);
  await expect(page.getByTestId("recorte-aplicar")).toBeVisible();
  expect(await pasoActual(page)).toBe("tu-logo");
  await page.getByTestId("paso-del-logo-hilos").click();
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible();
  expect(await pasoActual(page)).toBe("hilos");
  /* «Continuar» guarda y pasa al siguiente: de los hilos al bordado. */
  await page.getByTestId("pasos-del-logo-continuar").click();
  await expect.poll(() => pasoActual(page)).toBe("bordado");
  await guardado(page);
  /* «Generar» sólo se ofrece con el logotipo en su lugar: se pone en una
   * posición (el estudio lo pide: «Elige en qué lugar de la prenda va»). */
  await asignarPosicion(page);
  /* «Listo» lleva a donde está «Generar»: no lo presiona. */
  await page.getByTestId("paso-del-logo-listo").click();
  await expect(page.getByTestId("generar-bordado")).toBeVisible();
  await expect(page.getByTestId("alarma-salir-del-estudio")).toHaveCount(0);
});

test("recargar a la mitad del recorte, los hilos y el bordado retoma ahí", async ({ page }) => {
  await alEstudioConLogo(page);
  /* RECORTE: se mueve un asa (queda un rectángulo sin aplicar) y se recarga. */
  await abrirRecorte(page);
  const medida = page.getByTestId("recorte-medida");
  await expect(medida).not.toHaveText("…");
  const antes = await medida.textContent();
  const asa = page.locator(".recorte__asa").first();
  const c = (await asa.boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2 + 40, c.y + c.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  await expect(medida).not.toHaveText(antes!);
  const aMedias = await medida.textContent();
  await page.getByTestId("guardar-cambios").first().getByRole("button").click();
  await guardado(page);
  await recargar(page);
  await expect(page.getByTestId("recorte-aplicar")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("recorte-medida")).toHaveText(aMedias!);
  expect(await pasoActual(page)).toBe("tu-logo");
  await page.getByTestId("recorte-cancelar").click();

  /* HILOS. */
  await page.getByTestId("paso-del-logo-hilos").click();
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible();
  await guardado(page);
  await recargar(page);
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible({ timeout: 30_000 });
  expect(await pasoActual(page)).toBe("hilos");

  /* BORDADO (el estudio: dónde va / tamaño). */
  await page.getByTestId("paso-del-logo-bordado").click();
  await expect.poll(() => pasoActual(page)).toBe("bordado");
  await guardado(page);
  await recargar(page);
  await expect.poll(() => pasoActual(page), { timeout: 30_000 }).toBe("bordado");
});

test("ir y venir entre estudios 10 veces deja el borrador idéntico", async ({ page }) => {
  await alEstudioConLogo(page);
  await page.getByTestId("paso-del-logo-hilos").click();
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible();
  await page.getByTestId("guardar-cambios").first().getByRole("button").click();
  await guardado(page);
  const h0 = await huella(page);
  for (let i = 0; i < 10; i++) {
    await abrirRecorte(page);
    await expect(page.getByTestId("recorte-aplicar")).toBeVisible();
    await page.getByTestId("paso-del-logo-bordado").click();
    await expect.poll(() => pasoActual(page)).toBe("bordado");
    await page.getByTestId("paso-del-logo-hilos").click();
    await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible();
  }
  await page.getByTestId("guardar-cambios").first().getByRole("button").click();
  await guardado(page);
  expect(await huella(page), "el borrador no cambió en 10 idas y vueltas").toBe(h0);
});

test("salir con cambios sin guardar pregunta; con todo guardado, no", async ({ page }) => {
  await alEstudioConLogo(page);
  /* Se deja un recorte sin aplicar. */
  await abrirRecorte(page);
  const medida = page.getByTestId("recorte-medida");
  await expect(medida).not.toHaveText("…");
  const asa = page.locator(".recorte__asa").first();
  const c = (await asa.boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2 + 40, c.y + c.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  /* Hay un recorte sin aplicar: salir pregunta Guardar / Descartar / Seguir aquí. */
  await page.goBack();
  const hoja = page.getByTestId("alarma-salir-del-estudio");
  await expect(hoja).toBeVisible();
  await expect(page.getByTestId("alarma-salir-guardar")).toBeVisible();
  await expect(page.getByTestId("alarma-salir-confirmar")).toHaveText(/Descartar/);
  await page.getByTestId("alarma-salir-seguir").click();
  await expect(hoja).toHaveCount(0);
  await expect(page.getByTestId("recorte-aplicar")).toBeVisible();
  /* Sin nada a medias pregunta la de siempre («¿Seguro que quieres salir del
   * estudio?», definido por Diego el 23-oct): sin «Guardar» ni «Descartar». */
  await page.getByTestId("recorte-cancelar").click();
  await page.goBack();
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText("¿Seguro que quieres salir del estudio?");
  await expect(page.getByTestId("alarma-salir-guardar")).toHaveCount(0);
  await page.getByTestId("alarma-salir-seguir").click();
  await expect(hoja).toHaveCount(0);
});
