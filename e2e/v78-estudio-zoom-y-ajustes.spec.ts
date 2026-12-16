import { expect, test, type Page } from "@playwright/test";
import {
  altaRapida,
  abrirTalla,
  cruzarElMarcado,
  entrar,
  tocarPunto,
  aceptarLogotipo,
  logotipoListo,
} from "./entrar";

/* ESTUDIO DE BORDADO · 24-nov noche (Diego):
 * (A) «Tamaño y ajustes» abierto por omisión al colocar, y se respeta cerrarlo.
 * (B) La instrucción de los puntos: chica, 2 renglones, junto a las pestañas.
 * (C) «hice zoom en el estudio y se quedó la imagen de la prenda como
 *     bugueada». Reproducido: el pellizco a 100 % lo tomaba el NAVEGADOR
 *     (visualViewport.scale = 4) y la página se quedaba agrandada y recortada.
 *     Ahora el pellizco es de la cámara y la página no se acerca nunca. Se
 *     recorren todas las vías: rueda, botones, doble toque y pellizco. */

test.beforeEach(({ page }) => cruzarElMarcado(page));
const DIR = process.env["CAPS"];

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
    return c.toDataURL("image/png");
  });
}

const estado = (page: Page) =>
  page.evaluate(() => {
    const v = document.querySelector<HTMLElement>('[data-testid="camara-vista"]');
    /* Relativa al plato: lo que cuenta es que la foto regrese a su caja (un
     * desplazamiento de la página al tocar un botón no es del zoom). */
    const c = document.querySelector('[data-testid="prenda-activa"]')!.getBoundingClientRect();
    const f = document.querySelector(".prenda-foto")?.getBoundingClientRect();
    const b = f && { x: f.x - c.x, y: f.y - c.y, width: f.width, height: f.height };
    return {
      escala: Number(v?.dataset["escala"] ?? "0"),
      foto: b ? [b.x, b.y, b.width, b.height].map(Math.round).join(",") : "",
      pagina: window.visualViewport?.scale ?? 1,
    };
  });

async function foto(page: Page, nombre: string, info: { project: { name: string } }) {
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-${nombre}.png` });
}

test("v78: ajustes abiertos, pista chica y el zoom siempre regresa", async ({ page }, info) => {
  test.slow();
  await entrar(page);
  await altaRapida(page, "CLIENTE ZOOM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await aceptarLogotipo(page);

  /* (B) La pista: visible, letra chica, a lo más 2 renglones. */
  const pista = page.getByTestId("ayuda-puntos");
  await expect(pista).toBeVisible();
  const p = await pista.evaluate((el) => {
    const cs = getComputedStyle(el.querySelector("span")!);
    const lineas = [...el.querySelectorAll("span")].reduce(
      (n, s) => n + Math.round(s.getBoundingClientRect().height / parseFloat(cs.lineHeight)),
      0,
    );
    return { px: parseFloat(cs.fontSize), lineas };
  });
  expect(p.px).toBeLessThanOrEqual(13);
  expect(p.lineas).toBeLessThanOrEqual(2);
  await foto(page, "00-entrada", info);

  /* (A) Al colocar, «Tamaño y ajustes» se abre solo. */
  await tocarPunto(page, "Pecho izquierdo");
  const ajustes = page.getByTestId("continuar-posiciones");
  await expect(ajustes).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("paso-4")).toBeVisible();
  await foto(page, "01-ajustes-abiertos", info);
  /* «Cerrarlo se respeta» ya no aplica: el botón «Posición» junto a «Tamaño y
   * ajustes» se quitó del estudio (Diego, 2026-12-02; `estudio-v47.css`). La
   * posición se cambia tocando o arrastrando a un punto verde. */
  await expect(page.getByTestId("pestana-posicion")).toBeHidden();
  await expect(ajustes).toHaveAttribute("aria-selected", "true");

  /* Colocar acerca la prenda 1.6 s (DEFINIDO 2026-10-30): el reposo se mide
   * con la cámara ya de regreso en la prenda completa. */
  await expect(page.locator('.prenda-lente[data-acercada="si"]')).toHaveCount(0, {
    timeout: 5_000,
  });
  await page.waitForTimeout(700);
  const quieta = await estado(page);
  expect(quieta.escala).toBe(1);
  const vista = page.getByTestId("camara-vista");
  const b = (await vista.boundingBox())!;
  const regresa = async (via: string) => {
    await page.getByTestId("camara-restablecer").click();
    await page.waitForTimeout(800);
    const e = await estado(page);
    expect(e, via).toEqual(quieta);
  };

  /* Ctrl+rueda (DEFINIDO 2026-12-01: la rueda sola baja la página). */
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.35);
  await page.keyboard.down("Control");
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await page.waitForTimeout(800);
  expect((await estado(page)).escala).toBeGreaterThan(1.5);
  await foto(page, "02-rueda", info);
  await regresa("rueda");
  /* Botones: un solo «Zoom» (v44 · P6) despliega − % +. */
  const abrirZoom = page.getByTestId("camara-abrir");
  if (await abrirZoom.isVisible()) await abrirZoom.click();
  for (let i = 0; i < 3; i++) await page.getByTestId("camara-acercar").click();
  await page.waitForTimeout(800);
  expect((await estado(page)).escala).toBeGreaterThan(1.5);
  await regresa("botones");
  /* Doble toque (y otro doble toque regresa). */
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height * 0.5);
  await page.waitForTimeout(800);
  expect((await estado(page)).escala).toBeGreaterThan(1.5);
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height * 0.5);
  await page.waitForTimeout(800);
  expect(await estado(page)).toEqual(quieta);

  /* Pellizco táctil real (CDP): la cámara se acerca, la PÁGINA no. */
  const cdp = await page.context().newCDPSession(page);
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const dedos = (d: number) => [
    { x: cx - d, y: cy, id: 1 },
    { x: cx + d, y: cy, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: dedos(30) });
  for (let d = 30; d <= 150; d += 15)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: dedos(d) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(800);
  const pellizco = await estado(page);
  await foto(page, "03-pellizco", info);
  expect(pellizco.pagina, "el navegador no debe acercar la página").toBe(1);
  expect(pellizco.escala, "el pellizco acerca la cámara").toBeGreaterThan(1.5);
  await regresa("pellizco");
  await foto(page, "04-de-vuelta", info);
});
