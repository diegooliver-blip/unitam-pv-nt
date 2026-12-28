import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  cruzarElMarcado,
  entrar,
  altaRapida,
  abrirTalla,
  alTamanoEnLaPrenda,
  aceptarConsentimiento,
  aceptarLogotipo,
  logotipoListo,
} from "./entrar";

/* v44 · OLA 1 · LOTE 1 — el cierre se recorre sin desplazar a mano: «Continuar»,
 * la casilla del consentimiento y «Levantar el pedido» quedan en la pantalla
 * después de cada paso (R1). Y de paso, los acabados de la firma: sin jerga
 * (H04), sin «Falta … Falta» (H05), alarmas de 44 px (T-H1), observaciones sin
 * foco automático (V44-M01) y la evidencia armada una sola vez (V44-M02). */

test.beforeEach(({ page }) => cruzarElMarcado(page));
test.beforeEach(() => test.slow());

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

async function hastaElCierreConBordado(page: Page) {
  await altaRapida(page, "CLIENTE V44");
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
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(page.getByTestId("cierre-subpaso")).toHaveAttribute("data-paso", "pedido");
}

/** Dentro de la pantalla, sin que nadie desplace: la caja completa entre 0 y el
 *  alto del viewport (y por debajo del pie fijo del armazón, si lo hay). */
async function enLaPantalla(page: Page, l: Locator, que: string) {
  await expect
    .poll(
      async () => {
        const b = await l.boundingBox();
        if (!b) return `${que}: sin caja`;
        const limite = await page.evaluate(
          () => document.querySelector(".armazon__pie")?.getBoundingClientRect().top ?? innerHeight,
        );
        return b.y >= 0 && b.y + b.height <= limite + 1
          ? "a la vista"
          : `${que}: y=${Math.round(b.y)} alto=${Math.round(b.height)} límite=${Math.round(limite)}`;
      },
      { timeout: 4000 },
    )
    .toBe("a la vista");
}

test("v44 R1: el cierre se recorre sin desplazar a mano y la firma se lee limpia", async ({
  page,
}) => {
  await entrar(page);
  await hastaElCierreConBordado(page);

  /* Resumen y firma en UNA pantalla (2026-11-24): sin «Sí, así va»; la
   * firma está bajo la hoja, en la misma pantalla. */
  await expect(page.getByTestId("cierre-continuar")).toHaveCount(0);
  await expect(page.getByTestId("cierre-subpaso")).toHaveAttribute("data-pasos", "pedido firma");
  /* Se trae a la vista la casilla, que es el primer toque de la firma (la
   * sección entera, con el aviso debajo desde C44, ya no cabe y centrarla
   * dejaba la casilla arriba del borde). */
  const casilla = page.getByTestId("consentimiento-casilla");
  /* Arriba, como queda al leer de arriba abajo: de ahí en adelante la firma y
   * «Levantar» se recorren sin desplazar a mano. */
  await page
    .locator("label")
    .filter({ has: casilla })
    .evaluate((n) => n.scrollIntoView({ block: "start", behavior: "auto" }));
  await enLaPantalla(page, page.locator("label").filter({ has: casilla }), "casilla");

  /* H04 · sin jerga del equipo. */
  await expect(page.getByText(/toque propio/i)).toHaveCount(0);
  await expect(page.getByText("Primero el cliente marca la casilla de arriba.")).toBeVisible();

  /* H05 · «Falta en Firma:» sin repetir «Falta». */
  const alarmas = page.getByTestId("alarmas-de-la-firma");
  await expect(alarmas).toBeVisible();
  expect(await alarmas.innerText()).not.toMatch(/Falta.*Falta/s);

  /* T-H1 · cada alarma tocable mide ≥ 44 px de alto. */
  for (const a of await page.getByTestId("alarma-del-cierre").all()) {
    if (!(await a.isVisible())) continue;
    expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  await aceptarConsentimiento(page);

  /* V44-M02 · dos toques al botón arman la evidencia una sola vez. */
  await page.getByTestId("firmar-el-pedido").dblclick();
  const lienzo = page.locator("canvas.touch-none").first();
  await expect(lienzo).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("firma-columna")).toHaveAttribute("data-evidencias-armadas", "1");

  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  const corridoAlFirmar = () =>
    page.evaluate(() => document.querySelector(".armazon__momento")?.scrollTop ?? scrollY);
  const antesDeListo = await corridoAlFirmar();
  await page.getByTestId("firma-lista").click();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
  /* C44 (TANDA 2, gana): firmar NO desplaza la pantalla. */
  expect(Math.abs((await corridoAlFirmar()) - antesDeListo)).toBeLessThanOrEqual(1);

  /* Firmado: «Levantar el pedido» a la vista o, en la pantalla baja del iPad
   * (casilla + firma + Levantar no caben juntos en 810 px y firmar ya no
   * desplaza), a un solo desplazamiento. */
  const levantar = page.getByRole("button", { name: "Levantar el pedido", exact: true });
  await levantar.scrollIntoViewIfNeeded();
  await enLaPantalla(page, levantar, "levantar");

  /* V44-M01 · las observaciones no se llevan el foco ni tapan «Levantar». */
  /* C44 (TANDA 2, gana sobre V44-M01): abrir las observaciones NO mueve la
   * pantalla; tampoco se lleva el foco. «Levantar» queda a un desplazamiento. */
  const corrido = () =>
    page.evaluate(() => document.querySelector(".armazon__momento")?.scrollTop ?? scrollY);
  const antes = await corrido();
  await page.getByRole("button", { name: /ver observaciones y aviso legal/i }).click();
  const obs = page.getByLabel("Observaciones del pedido");
  await expect(obs).toBeVisible();
  await expect(obs).not.toBeFocused();
  expect(Math.abs((await corrido()) - antes)).toBeLessThanOrEqual(1);
  await levantar.scrollIntoViewIfNeeded();
  await enLaPantalla(page, levantar, "levantar tras observaciones");
});

test("v44 T-H9: el cierre no desplaza con 'smooth' literal ni duraciones sueltas", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = "src/components/flujo/cierre";
  for (const f of readdirSync(dir)) {
    const txt = readFileSync(`${dir}/${f}`, "utf8");
    expect(txt, f).not.toMatch(/behavior:\s*"smooth"/);
  }
  const css = readFileSync(`${dir}/cierre-tela.css`, "utf8");
  expect(css.match(/\b\d+ms\b/g) ?? []).toEqual([]);
});
