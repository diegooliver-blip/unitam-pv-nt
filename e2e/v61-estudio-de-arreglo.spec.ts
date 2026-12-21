import { expect, test, type Page } from "@playwright/test";
import { abrirZoomYFondo, alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* ESTUDIO DE ARREGLO DE BORDADO (Diego, 2026-10-23). Con el logotipo ya
 * subido, regresar a 4.1 ya no cae en «¿Qué logotipo lleva?» con una
 * miniatura chica: cae en el estudio de arreglo. Desde el 2026-11-13 el FONDO
 * se elige en el estudio de los hilos («Hilos y fondo»), no en el arreglo. Lo
 * que se guarda se queda en la elección (y de ahí al cierre). El arte se
 * inyecta al borrador como en v60 para no recorrer el pipeline. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string) =>
  expect.poll(() => paso(page), { timeout: 15_000 }).toBe(p);
const atras = (page: Page) => page.evaluate(() => window.history.back());
const eleccion = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide")); // guarda ya lo pendiente (400 ms)
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = Object.values(b.partidas[0].renglones[0].elecciones)[0] as {
      logoNombre: string;
      arte?: { fondoFinal?: string; segmentos?: unknown[] };
    };
    return {
      fondo: e.arte?.fondoFinal ?? "transparente",
      logo: e.logoNombre,
      seg: e.arte?.segmentos?.length ?? 0,
    };
  });

async function a41(page: Page) {
  await clienteNuevo(page, "CLIENTE ARREGLO");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 160;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.beginPath();
    g.arc(80, 80, 60, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c8102e";
    g.fillRect(55, 55, 50, 50);
    const arte = c.toDataURL("image/png");
    window.dispatchEvent(new Event("pagehide")); // guarda ya lo pendiente (400 ms)
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = {
      modo: "imagen",
      logo: "arte-prueba-1",
      logoNombre: arte,
      arteDelCliente: true,
      tamano: "chico",
      tipo: "Bordado dry action",
      texto: {
        texto: "",
        fuente: "Normal",
        colorHex: "#081d3e",
        altoLetraCm: 1,
        hiloClave: null,
        tipoLetra: null,
      },
      generado: false,
      descripcion: "LOGO ARREGLO",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  });
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page
    .getByTestId("panel-del-pedido")
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  await irAlCierre(page, "pedido").catch(() => {});
  await esperarPaso(page, "5.1");
  await page.getByTitle("Regresar un paso").click();
  await esperarPaso(page, "4.3");
  await atras(page);
  await esperarPaso(page, "4.2");
  await atras(page);
  await esperarPaso(page, "4.1");
}

test("regresar a 4.1 abre el arreglo; el fondo se elige en los hilos y se queda", async ({
  page,
}) => {
  const dir = process.env["CAPTURAS_DIR"];
  await a41(page);
  if (process.env["SOLO_ANTES"]) {
    await page.waitForTimeout(1500);
    if (dir) await page.screenshot({ path: `${dir}/arreglo-antes.png` });
    return;
  }
  const arreglo = page.getByTestId("estudio-de-arreglo");
  /* El arte inyectado no se «saludó» en esta tablet: sale su resultado
   * encima. Su «Corregir algo» lleva al mismo estudio de arreglo. */
  /* v46 (2026-12-01 noche): o [Corregir] de la tarjeta «Así quedó». */
  const corregir = page
    .getByRole("button", { name: "Corregir algo" })
    .or(page.getByTestId("tarjeta-corregir"))
    .first();
  await expect(arreglo.or(corregir).first()).toBeVisible({ timeout: 30_000 });
  /* «Atrás» desde el estudio vuelve a la tarjeta «Así quedó tu logotipo»
   * (Diego, 2026-12-04) y el arreglo se abre con su [Corregir]. Al volver, el
   * arreglo se pinta un instante antes de que la tarjeta lo tape
   * (`Logo.tsx`, `deRegreso` se enciende en un efecto): se afirma el
   * destino, no el primer cuadro (2026-12-15). */
  const abrirElArreglo = () =>
    expect(async () => {
      if (await corregir.isVisible()) await corregir.click({ timeout: 2000 });
      await expect(page.getByTestId("tarjeta-de-regreso")).toHaveCount(0, { timeout: 1500 });
      await expect(arreglo).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 20_000 });
  await abrirElArreglo();
  await expect(page.getByText("¿Qué logotipo lleva?")).toHaveCount(0);
  /* SIN FONDOS NI EDITOR EN VIVO (Diego, 2026-11-13): el fondo se elige en el
   * estudio de los hilos; «Hilos y fondo» lo abre desde aquí. */
  await expect(arreglo.locator('[data-testid^="arreglo-fondo-"]')).toHaveCount(0);
  await expect(arreglo.getByTestId("editor-en-vivo")).toHaveCount(0);
  await expect(arreglo.locator(".arreglo__etiqueta").first()).not.toHaveText("Fondo");
  if (dir) await page.screenshot({ path: `${dir}/arreglo-despues.png` });

  /* Fondo blanco en los hilos y «Siguiente»: 4.2, y queda en la elección. */
  await arreglo.getByTestId("arreglo-hilos-y-fondo").click();
  const hilos = page.getByTestId("seccion-de-hilos-paso3");
  await expect(hilos).toBeVisible();
  await abrirZoomYFondo(page);
  await hilos.getByTestId("hilos-fondo-claro").click();
  await expect(hilos.getByTestId("hilos-fondos")).toHaveAttribute("data-fondo-final", "claro");
  await expect(hilos.getByTestId("hilos-fondo-claro")).toHaveAttribute("aria-pressed", "true");
  await hilos.getByTestId("hilos-continuar").click();
  await esperarPaso(page, "4.2");
  const conFondo = await eleccion(page);
  expect(conFondo.fondo).toBe("claro");

  /* De regreso, el arreglo enseña el fondo guardado. Cambiar la medida y
   * salir pregunta; guardar vuelve a trazar el contorno y no toca el fondo. */
  await atras(page);
  await esperarPaso(page, "4.1");
  await abrirElArreglo();
  await expect(page.getByTestId("arreglo-vista")).toHaveAttribute("data-fondo", "claro");
  await page.getByTestId("arreglo-ancho").fill("9");
  await expect(page.getByTestId("arreglo-hilos-y-fondo")).toBeDisabled();
  await page.getByTestId("arreglo-salir").click();
  await expect(page.getByTestId("confirmar-salir-arreglo")).toBeVisible();
  await page.getByTestId("seguir-arreglando").click();
  await page.getByTestId("arreglo-continuar").click();
  await esperarPaso(page, "4.2");
  const guardado = await eleccion(page);
  expect(guardado.fondo).toBe("claro");
  /* El contorno se volvió a trazar: entre 3 y 50 segmentos (opción B, 23-oct). */
  expect(guardado.seg).toBeGreaterThanOrEqual(3);
  expect(guardado.seg).toBeLessThanOrEqual(50);

  /* Se arrepiente: otra vez a los hilos, sin fondo. */
  await atras(page);
  await esperarPaso(page, "4.1");
  await abrirElArreglo();
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  await abrirZoomYFondo(page);
  await hilos.getByTestId("hilos-fondo-cuadros").click();
  await expect(hilos.getByTestId("hilos-fondos")).toHaveAttribute(
    "data-fondo-final",
    "transparente",
  );
  await hilos.getByTestId("hilos-continuar").click();
  await esperarPaso(page, "4.2");
  const sinFondo = await eleccion(page);
  expect(sinFondo.fondo).toBe("transparente");
  expect(sinFondo.logo).not.toBe(conFondo.logo);
  if (dir) await page.screenshot({ path: `${dir}/arreglo-guardado-4-2.png` });
});
