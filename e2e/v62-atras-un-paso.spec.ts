import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, elegirCamino, entrar, irAlCierre } from "./entrar";

/* ATRÁS = UN PASO, ESTÉ DONDE ESTÉ (Diego, 2026-10-23): «si le doy ATRÁS, que
 * me regrese inmediatamente al paso anterior, no 5 pasos atrás». Se recorre el
 * flujo de ida y se regresa con el atrás del NAVEGADOR paso por paso,
 * comprobando `data-paso-del-flujo` en cada uno; las capas encima (hoja de la
 * prenda, carrito, resultado del logotipo, alarma de salida) se cierran con un
 * solo atrás y dejan la pantalla de abajo donde estaba. El bordado se inyecta
 * al borrador como en v60 para no recorrer el pipeline del arte. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string) =>
  expect.poll(() => paso(page), { timeout: 15_000 }).toBe(p);
const atras = (page: Page) => page.evaluate(() => window.history.back());
const titulo = (page: Page, t: RegExp) => expect(page.getByRole("heading", { name: t })).toBeVisible();

async function hasta53(page: Page, nombre: string) {
  await clienteNuevo(page, nombre);
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 120;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.fillRect(10, 10, 100, 100);
    const arte = c.toDataURL("image/png");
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
      generado: true,
      descripcion: "LOGO PRUEBA",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones)
      r.elecciones = { "0803O0": e, "0801WJ": e, "0803R2": e };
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
  await irAlCierre(page, "firma");
  await esperarPaso(page, "5.2");
  await irAlCierre(page, "levantar");
  await esperarPaso(page, "5.3");
}

test("cliente registrado: 3 → 2 → 1 → bienvenida, y las capas se cierran de una", async ({
  page,
}) => {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await esperarPaso(page, "1");
  await page.getByPlaceholder(/nombre, empresa/i).fill("cartagena");
  await page.getByRole("button", { name: /DIEGO CARTAGENA/i }).first().click();
  await esperarPaso(page, "2");
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await esperarPaso(page, "3");

  /* Hoja de la prenda: un atrás la cierra; sigue en 3. */
  await page.locator("img[src*='/prendas/']").first().click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  await atras(page);
  await expect(page.getByTestId("ficha-de-la-prenda")).toHaveCount(0);
  await esperarPaso(page, "3");

  /* Carrito: un atrás lo cierra; sigue en 3. */
  await alCarrito(page, "CAVSML0F4301C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
  await expect(hoja).toBeVisible();
  await atras(page);
  await expect(hoja).toHaveCount(0);
  await esperarPaso(page, "3");

  await atras(page);
  await esperarPaso(page, "2");
  await titulo(page, /¿Son sus datos\?/);
  await atras(page);
  await esperarPaso(page, "1");
  await titulo(page, /¿A nombre de quién\?/);
  await atras(page);
  await titulo(page, /¿Ya es cliente o es la primera vez\?/);
});

test("con bordado: 5.3 → 5.2 → 5.1 → 4.3 → 4.2 → 4.1 → alarma → 3 → turnos del alta", async ({
  page,
}) => {
  await hasta53(page, "CLIENTE UN PASO");

  /* El cierre, sub-paso por sub-paso; luego el estudio, sub-paso por sub-paso. */
  for (const p of ["5.2", "5.1", "4.3", "4.2", "4.1"]) {
    await atras(page);
    await esperarPaso(page, p);
  }

  /* En 4.1 el estudio de arreglo (resultado del logotipo) puede quedar encima:
   * un atrás lo cierra y se queda en 4.1. */
  const encima = page.getByTestId("camino-automatico");
  if ((await encima.count()) > 0) {
    await atras(page);
    await expect(encima).toHaveCount(0);
    await esperarPaso(page, "4.1");
  }

  /* Salir del estudio pregunta. Atrás con la pregunta abierta la cierra (antes
   * la volvía a abrir: atrás mudo); se queda en 4.1. */
  const alarma = page.getByTestId("alarma-salir-del-estudio");
  await atras(page);
  await expect(alarma).toBeVisible();
  await atras(page);
  await expect(alarma).toHaveCount(0);
  await esperarPaso(page, "4.1");
  await atras(page);
  await expect(alarma).toBeVisible();
  await page.getByTestId("alarma-salir-confirmar").click();
  await esperarPaso(page, "3");

  /* Del catálogo al alta, turno por turno, y de ahí a la bienvenida. */
  await atras(page);
  await esperarPaso(page, "2");
  await titulo(page, /¿Lleva factura\?/);
  await atras(page);
  await titulo(page, /¿A qué WhatsApp le avisamos\?/);
  await atras(page);
  await esperarPaso(page, "1");
  await titulo(page, /¿A nombre de quién va el pedido\?/);
  await atras(page);
  await titulo(page, /¿Ya es cliente o es la primera vez\?/);
});

/* LA FLECHA DEL ENCABEZADO Y EL «ATRÁS» DE LA PANTALLA (lo que usa Diego): el
 * mismo un paso que el navegador. Incluye «Generar mi bordado» (4.2 → 4.3 →
 * atrás → 4.2) y abrir y cerrar varias hojas de prenda sin que el historial
 * crezca ni el atrás se consuma de más. */
test("flecha y botón Atrás: un paso en cada pantalla, también tras generar", async ({ page }) => {
  const flecha = () => page.getByTitle("Regresar un paso").click();
  const boton = () => page.getByRole("button", { name: "Atrás", exact: true }).first().click();
  await hasta53(page, "CLIENTE FLECHA");

  await boton();
  await esperarPaso(page, "5.2");
  await boton();
  await esperarPaso(page, "5.1");
  await flecha();
  await esperarPaso(page, "4.3");
  await flecha();
  await esperarPaso(page, "4.2");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).first().click();
  await esperarPaso(page, "4.3");
  await flecha();
  await esperarPaso(page, "4.2");
  await boton();
  await esperarPaso(page, "4.1");
  const encima = page.getByTestId("camino-automatico");
  if ((await encima.count()) > 0) {
    await flecha();
    await expect(encima).toHaveCount(0);
    await esperarPaso(page, "4.1");
  }
  const alarma = page.getByTestId("alarma-salir-del-estudio");
  await flecha();
  await expect(alarma).toBeVisible();
  await page.getByTestId("alarma-salir-seguir").click();
  await esperarPaso(page, "4.1");
  await boton();
  await expect(alarma).toBeVisible();
  await page.getByTestId("alarma-salir-confirmar").click();
  await esperarPaso(page, "3");

  /* Tres hojas de prenda abiertas y cerradas: el historial no crece y el
   * siguiente atrás sigue siendo un paso (al alta, no a la bienvenida). */
  const largo = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) {
    await page.locator("img[src*='/prendas/']").nth(i).click();
    await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
    await flecha();
    await expect(page.getByTestId("ficha-de-la-prenda")).toHaveCount(0);
  }
  expect(await page.evaluate(() => history.length)).toBe(largo);
  await esperarPaso(page, "3");
  await boton();
  await esperarPaso(page, "2");
  await titulo(page, /¿Lleva factura\?/);
  await flecha();
  await titulo(page, /¿A qué WhatsApp le avisamos\?/);
  await flecha();
  await esperarPaso(page, "1");
});
