import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { entrar } from "./entrar";

/* ═══════════════════════════════════════════════════════════════════════════
 * EL CAMINO CORTO GANA UNA PARADA: LA DEL FONDO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * El camino corto —subir el arte y confirmar los hilos— nunca ve el portal, así
 * que por esa vía el recorte, el fondo y el vector los decidía el sistema solo.
 * De las tres, la que no puede seguir decidiéndose sola es EL FONDO: un cuadro
 * azul detrás de unas letras puede ser la cartulina sobre la que estaba pegado
 * el logotipo o puede ser el emblema entero, y desde los píxeles no se
 * distingue. Quitarle el fondo a un escudo lo destruye; dejárselo a un logotipo
 * sobre papel lo convierte en un rectángulo bordado de 8 cm.
 *
 * El recorte y el vector siguen automáticos por aquí a propósito: no son la
 * parte discutida, y quien quiera revisarlo todo entra al estudio, que ya tiene
 * sus tres paradas.
 *
 * LO QUE ESTA PRUEBA MIDE, Y NO DA POR SUPUESTO:
 *   1. Que son TRES toques, contados uno por uno, y no dos ni cuatro.
 *   2. Que el tap del fondo es PROPIO: no viene marcado y no se fusiona con
 *      «sí, son esos hilos», que se queda apagado hasta que alguien contesta.
 *   3. Que la decisión llega A DONDE LLEGA LA DEL ESTUDIO. Dos vías que
 *      producen fichas distintas del mismo trabajo son peor que no preguntar.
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

test("el camino corto son tres toques y el del fondo es propio", async ({ page }, info) => {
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

  const panel = page.getByTestId("recibimos-tu-logo");
  await expect(panel).toBeVisible({ timeout: 30_000 });
  /* El sistema llega con el trabajo hecho: los colores salen solos, como antes.
   * La parada nueva no le quita eso a nadie. */
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });

  /* ── LA PARADA ────────────────────────────────────────────────────────── */
  const fondo = page.getByTestId("fondo-en-la-recepcion");
  await expect(fondo).toBeVisible({ timeout: 30_000 });
  /* LA RAZÓN, ESCRITA Y A LA VISTA: quien atiende está de pie frente a un
   * cliente y tiene que poder leerla en voz alta. */
  await expect(page.getByTestId("razon-del-fondo")).toBeVisible();
  /* LAS DOS VERSIONES, LADO A LADO. No se le pide a nadie que imagine la que
   * falta. */
  await expect(page.getByTestId("version-conservado")).toBeVisible();
  await expect(page.getByTestId("version-quitado")).toBeVisible();

  /* NADA PRESELECCIONADO. Si una de las dos viniera marcada, la ficha diría que
   * una persona decidió algo que nadie le preguntó. */
  await expect(page.getByTestId("elegir-fondo-quitado")).toHaveAttribute("data-elegida", "no");
  await expect(page.getByTestId("elegir-fondo-conservado")).toHaveAttribute("data-elegida", "no");
  await expect(panel).toHaveAttribute("data-fondo", "");

  /* Y NO SE FUSIONA CON «SÍ, SON ESOS HILOS»: mientras el fondo no se conteste,
   * confirmar los hilos no cierra nada, y la pantalla dice qué falta. */
  const confirmar = page.getByTestId("confirmar-hilos-recepcion");
  await expect(confirmar).toBeDisabled();
  await expect(page.getByTestId("falta-decidir-el-fondo")).toBeVisible();
  await capturar(page, info, "1-la-parada-del-fondo-sin-contestar");

  /* ── TOQUE 2 · DECIDIR EL FONDO ───────────────────────────────────────── */
  await toques.toque(page.getByTestId("elegir-fondo-quitado"));
  await expect(panel).toHaveAttribute("data-fondo", "quitado");
  await expect(confirmar).toBeEnabled();
  await capturar(page, info, "2-fondo-decidido");

  /* ── TOQUE 3 · SÍ, SON ESOS HILOS ─────────────────────────────────────── */
  await toques.toque(confirmar);
  await expect(panel).toHaveCount(0);

  /* TRES. Ni dos —que era decidir el fondo por el cliente— ni las tres paradas
   * del estudio metidas en una pantalla que no es el estudio. */
  expect(toques.total).toBe(3);

  /* Y SE DICE SIN ABRIR NADA, en el renglón del logotipo. */
  await expect(page.getByTestId("estado-logo")).toContainText(/fondo quitado/i);
  await capturar(page, info, "3-tres-toques-y-el-pedido-sigue");
});

test("la decisión del camino corto llega a donde llega la del estudio", async ({ page }, info) => {
  await hastaElArte(page);

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible({
    timeout: 30_000,
  });

  /* SE DECIDE CONTRA LA PROPUESTA, a propósito: es el caso que la ficha tiene
   * que saber contar. El sistema propone quitar el fondo de una hoja blanca;
   * quien atiende sabe que ese marco es parte del emblema y lo conserva. */
  await expect(page.getByTestId("fondo-en-la-recepcion")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("elegir-fondo-conservado").click();
  await expect(page.getByTestId("recibimos-tu-logo")).toHaveAttribute("data-fondo", "conservado");

  await page.getByTestId("confirmar-hilos-recepcion").click();
  await expect(page.getByTestId("recibimos-tu-logo")).toHaveCount(0);

  /* LA MISMA FICHA QUE LA DEL ESTUDIO. El estudio imprime lo que decidió una
   * persona sobre el fondo en el acto 3; por el camino corto imprime lo mismo,
   * en el mismo sitio y con las mismas palabras. Si sólo se imprimiera la del
   * portal, quedarían dos vías con dos fichas del mismo trabajo. */
  await page.getByTestId("paso-3").click();
  await page.getByTestId("abrir-hilos").click();
  await expect(page.getByTestId("estudio-de-bordado")).toBeVisible();
  await page.getByTestId("portal-del-logotipo").waitFor({ timeout: 30_000 });
  await page.getByTestId("confirmar-recorte").click();
  /* EL FONDO NO SE PIDE DOS VECES. El portal toma la decisión de la recepción
   * como hecha y sólo la enseña; corregirla es un «Cambiar» explícito. */
  await expect(page.getByTestId("fondo-ya-decidido")).toHaveAttribute(
    "data-decision",
    "conservado",
  );
  await page.getByTestId("cambiar-fondo").click();
  await page.getByTestId("elegir-fondo-quitado").click();
  await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 45_000 });
  await page.getByTestId("confirmar-vector").click();

  /* Y CUANDO EL PORTAL SÍ CORRE, MANDA ÉL: es la decisión más reciente sobre el
   * mismo arte, tomada con el vector delante. Un solo campo, dos vías. */
  await page.getByTestId("pestana-resumen").click();
  await expect(page.getByTestId("arte-del-portal")).toContainText(/fondo/i);
  await expect(page.getByTestId("arte-del-portal")).toContainText(/quitado/i);
  await capturar(page, info, "4-la-ficha-del-arte-en-el-estudio");
});
