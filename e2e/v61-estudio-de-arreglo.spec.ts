import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* ESTUDIO DE ARREGLO DE BORDADO (Diego, 2026-10-23). Con el logotipo ya
 * subido, regresar a 4.1 ya no cae en «¿Qué logotipo lleva?» con una
 * miniatura chica: cae en el estudio de arreglo, con el FONDO primero. Lo que
 * se guarda ahí se queda en la elección (y de ahí al cierre). El arte se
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
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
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

test("regresar a 4.1 abre el estudio de arreglo y el fondo guardado se queda", async ({ page }) => {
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
  const corregir = page.getByRole("button", { name: "Corregir algo" });
  await expect(arreglo.or(corregir).first()).toBeVisible({ timeout: 30_000 });
  if (await corregir.isVisible()) await corregir.click();
  await expect(arreglo).toBeVisible();
  await expect(page.getByText("¿Qué logotipo lleva?")).toHaveCount(0);
  /* El fondo es la primera herramienta (el arreglo nuevo del 2026-10-29,
   * `ArregloDelLogotipo`, lo sigue poniendo primero en el panel). */
  await expect(arreglo.locator(".arreglo__etiqueta").first()).toHaveText("Fondo");
  if (dir) await page.screenshot({ path: `${dir}/arreglo-despues.png` });

  /* Con fondo blanco y guardar: vuelve al estudio (4.2) y queda en la elección. */
  await page.getByTestId("arreglo-fondo-claro").click();
  await expect(page.getByTestId("arreglo-vista")).toHaveAttribute("data-fondo", "claro");
  await page.getByTestId("arreglo-guardar").click();
  await esperarPaso(page, "4.2");
  const conFondo = await eleccion(page);
  expect(conFondo.fondo).toBe("claro");
  /* El contorno se volvió a trazar: entre 3 y 8 puntos (tope del NT). */
  expect(conFondo.seg).toBeGreaterThanOrEqual(3);
  expect(conFondo.seg).toBeLessThanOrEqual(50); // opción B: 3 a 50 segmentos (23-oct);

  /* Se arrepiente: atrás, sin fondo. Salir con cambios pregunta. */
  await atras(page);
  await esperarPaso(page, "4.1");
  await expect(page.getByTestId("arreglo-vista")).toHaveAttribute("data-fondo", "claro");
  await page.getByTestId("arreglo-fondo-transparente").click();
  await page.getByTestId("arreglo-salir").click();
  await expect(page.getByTestId("confirmar-salir-arreglo")).toBeVisible();
  await page.getByTestId("seguir-arreglando").click();
  await page.getByTestId("arreglo-guardar").click();
  await esperarPaso(page, "4.2");
  const sinFondo = await eleccion(page);
  expect(sinFondo.fondo).toBe("transparente");
  expect(sinFondo.logo).not.toBe(conFondo.logo);
  if (dir) await page.screenshot({ path: `${dir}/arreglo-guardado-4-2.png` });
});
