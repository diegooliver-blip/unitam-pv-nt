import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { entrar } from "./entrar";

/* ═══════════════════════════════════════════════════════════════════════════
 * EL CAMINO CORTO ES UN SOLO TOQUE: SUBIR EL LOGO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Esta prueba afirmaba que el camino corto eran TRES toques —subir, decidir el
 * fondo, «sí, son esos hilos»— con la parada del fondo sin preseleccionar. La
 * decisión de producto cambió (lo pidió Diego): el cliente sólo sube su logo y
 * el sistema hace todo. El fondo ya no se pregunta en el camino: se aplica la
 * propuesta del sistema y se ANOTA como «propuesta aceptada por omisión», que
 * es lo que la ficha imprime. Una persona lo cambia con «Corregir algo».
 *
 * LO QUE ESTA PRUEBA MIDE, Y NO DA POR SUPUESTO:
 *   1. Que es UN toque, contado a mano: la foto. Ni fondo ni hilos piden nada.
 *   2. Que la decisión del fondo llega A DONDE LLEGA LA DEL ESTUDIO: el portal
 *      la enseña como ya decidida y el renglón del logotipo la dice.
 *   3. Que corregirla sigue siendo posible, y entonces manda la persona.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/camino-corto", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** EL CONTADOR DE TOQUES, A MANO Y EN LA PRUEBA.
 *
 * No se lee de un atributo de la pantalla: un contador que la propia pantalla
 * publica se puede equivocar en la misma dirección que el código que mide. Aquí
 * cada acción de la persona pasa por este contador, y la cuenta final es la que
 * se afirma. */
function contador() {
  let n = 0;
  return {
    get total() {
      return n;
    },
    async toque(que: Locator) {
      n += 1;
      await que.click();
    },
    unoAMano() {
      n += 1;
    },
  };
}

/** Un logotipo dibujado, no de archivo: el arte de un cliente no entra al repo.
 *  Bloques macizos sobre hoja blanca con margen — el caso de todos los días y
 *  el que hace que la propuesta sea «quitarlo». */
async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(360, 110, 120, 180);
    return c.toDataURL("image/png");
  });
}

/** Hasta la pregunta 3 con el bordado puesto y la caja del arte abierta, sin
 *  haber subido nada todavía: el conteo empieza en el arte. */
async function hastaElArte(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await page.getByTestId("parte-Pecho-izquierdo").click();

  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

test("el camino corto es un toque y el fondo se decide por omisión", async ({ page }, info) => {
  await hastaElArte(page);
  const toques = contador();

  /* ── TOQUE 1 · SUBIR EL ARTE ──────────────────────────────────────────── */
  const png = await artePng(page);
  toques.unoAMano();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  await expect(page.getByTestId("estacion-de-bordado")).toBeVisible({ timeout: 10_000 });
  await capturar(page, info, "1-la-estacion-trabajando");
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 60_000 });

  /* NINGUNA PARADA: ni la del fondo ni la de los hilos. */
  await expect(page.getByTestId("fondo-en-la-recepcion")).toHaveCount(0);
  await expect(page.getByTestId("confirmar-hilos-recepcion")).toHaveCount(0);

  /* UNO. El resultado se queda a la vista; seguir no es una confirmación. */
  expect(toques.total).toBe(1);

  /* Y SE DICE SIN ABRIR NADA, en el renglón del logotipo, también después de
   * seguir con el pedido. */
  await expect(page.getByTestId("estado-logo-detalle")).toContainText(/fondo quitado/i);
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("estado-logo")).toContainText(/fondo quitado/i);
  await capturar(page, info, "2-un-toque-y-el-resultado");
});

test("la decisión por omisión llega a donde llega la del estudio", async ({ page }, info) => {
  await hastaElArte(page);

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });

  /* «CORREGIR ALGO» ABRE EL ESTUDIO DE SIEMPRE, y el portal toma la decisión
   * del camino automático como hecha: la enseña, no la vuelve a pedir. */
  await page.getByTestId("resultado-corregir").click();
  await expect(page.getByTestId("estudio-de-bordado")).toBeVisible();
  await page.getByTestId("portal-del-logotipo").waitFor({ timeout: 30_000 });
  await page.getByTestId("confirmar-recorte").click();
  await expect(page.getByTestId("fondo-ya-decidido")).toHaveAttribute("data-decision", "quitado");

  /* Y CORREGIRLA ES UN «CAMBIAR» EXPLÍCITO: cuando el portal corre, manda la
   * persona, en el mismo campo. */
  await page.getByTestId("cambiar-fondo").click();
  await page.getByTestId("elegir-fondo-quitado").click();
  await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 45_000 });
  const confirmar = page.getByTestId("confirmar-vector");
  const seguir = page.getByTestId("seguir-sin-vectorizar");
  await confirmar.or(seguir).first().click();

  await page.getByTestId("pestana-resumen").click();
  await expect(page.getByTestId("arte-del-portal")).toContainText(/fondo/i);
  await expect(page.getByTestId("arte-del-portal")).toContainText(/quitado/i);
  await capturar(page, info, "3-la-ficha-del-arte-en-el-estudio");
});
