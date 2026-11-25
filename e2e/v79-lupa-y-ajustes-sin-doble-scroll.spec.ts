import { expect, test, type Page } from "@playwright/test";
import { altaRapida, abrirTalla, cruzarElMarcado, entrar, tocarPunto } from "./entrar";

/* ESTUDIO DE BORDADO · 24-nov noche 2 (Diego):
 * (B) «un mini botón para activar y apagar la LUPA, escondido en clic derecho»:
 *     el clic derecho (o presión larga) sobre la prenda, un punto o un bordado
 *     trae «Lupa: encendida/apagada»; el estado se recuerda.
 * (C) «el menú de Tamaño y ajustes hazlo un poco más ALTO para que no tenga que
 *     scrollear doble»: nunca hay dos desplazamientos a la vez (página + panel);
 *     en 1920×1080 y en el iPad el panel cabe sin desplazar por dentro. */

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

/** Cada caja que hoy se desplaza (contenido > alto visible y overflow auto o
 *  scroll), desde el panel hasta la página. */
const desplazamientos = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-testid="panel-del-tamano"]')!;
    const r = panel.getBoundingClientRect();
    const cajas: { quien: string; sobra: number }[] = [];
    const revisar = (el: Element, quien: string) => {
      const s = getComputedStyle(el);
      const sobra = el.scrollHeight - el.clientHeight;
      if (sobra > 1 && /(auto|scroll)/.test(s.overflowY)) cajas.push({ quien, sobra });
    };
    panel.querySelectorAll("*").forEach((el) => {
      /* La lista de un menú desplegable o un campo de texto no cuentan. */
      if (el.closest("textarea, select, [role=menu]")) return;
      revisar(el, `dentro:${el.className}`);
    });
    for (let el = panel as Element | null; el; el = el.parentElement)
      if (el !== document.documentElement && el !== document.body)
        revisar(el, `arriba:${el.className}`);
    const doc = document.scrollingElement!;
    const pagina = doc.scrollHeight - window.innerHeight;
    return {
      altoPanel: Math.round(r.height),
      arribaPanel: Math.round(r.top),
      pagina: Math.max(0, Math.round(pagina)),
      cajas,
    };
  });

async function foto(page: Page, nombre: string, info: { project: { name: string } }) {
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-${nombre}.png` });
}

async function alEstudio(page: Page) {
  await entrar(page);
  await altaRapida(page, "CLIENTE LUPA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await tocarPunto(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
  await page.waitForTimeout(700);
}

for (const tam of [
  { nombre: "1536x730", viewport: { width: 1536, height: 730 } },
  { nombre: "1920x1080", viewport: { width: 1920, height: 1080 } },
  { nombre: "ipad", viewport: null },
]) {
  test.describe(`v79 en ${tam.nombre}`, () => {
    if (tam.viewport) test.use({ viewport: tam.viewport });
    test(`ajustes sin doble desplazamiento (${tam.nombre})`, async ({ page }, info) => {
      test.slow();
      test.skip(
        (tam.viewport === null) !== (info.project.name === "ipad"),
        "el iPad se mide en su proyecto; la PC fuera de él",
      );
      await alEstudio(page);
      /* El peor caso: todo lo plegable del panel desplegado (posición con sus
       * acciones, técnica con sus chips). */
      await page
        .getByTestId("panel-del-tamano")
        .evaluate((p) => p.querySelectorAll("details").forEach((d) => (d.open = true)));
      await page.waitForTimeout(300);
      const m = await desplazamientos(page);
      console.log(`[v79] ${tam.nombre} ${info.project.name}`, JSON.stringify(m));
      await foto(page, `v79-${tam.nombre}-ajustes`, info);
      /* NUNCA doble: a lo más un desplazamiento entre la página y el panel. */
      const n = (m.pagina > 1 ? 1 : 0) + m.cajas.length;
      expect(n, JSON.stringify(m)).toBeLessThanOrEqual(1);
      /* En pantallas holgadas, sin desplazar por dentro del panel. */
      if (tam.nombre !== "1536x730")
        expect(
          m.cajas.filter((c) => c.quien.startsWith("dentro")),
          JSON.stringify(m),
        ).toEqual([]);
    });
  });
}

test("v79: la lupa se apaga y se enciende desde el clic derecho, y se recuerda", async ({
  page,
}, info) => {
  test.slow();
  await alEstudio(page);
  const plato = page.getByTestId("prenda-activa");
  const b = (await plato.boundingBox())!;
  const lupa = page.locator(".lupa-sigue__circulo");
  const pasar = async () => {
    await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.75);
    await page.mouse.move(b.x + b.width * 0.32, b.y + b.height * 0.76);
  };
  /* Por omisión, encendida (como siempre). La lupa sólo vive con la cámara en
   * reposo: si la prenda sigue acercada tras colocar (regresa sola en 1.6 s,
   * DEFINIDO 30-oct), se espera a que regrese. */
  const verLupa = () =>
    expect(async () => {
      await pasar();
      await expect(lupa).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 12_000 });
  await verLupa();

  /* Clic derecho sobre la prenda (fuera de puntos y bordados). */
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.75, { button: "right" });
  const boton = page.getByTestId("ctx-lupa");
  await expect(boton).toBeVisible();
  await expect(boton).toHaveAttribute("aria-checked", "true");
  await foto(page, "v79-menu-lupa", info);
  await boton.click();
  await expect(boton).toBeHidden();
  await pasar();
  await expect(lupa).toHaveCount(0);

  /* Se recuerda al recargar la vista (localStorage). */
  expect(await page.evaluate(() => localStorage.getItem("unitam.estudio.lupa"))).toBe("apagada");

  /* Desde el menú del punto verde también se vuelve a encender. */
  const punto = page.locator("button[data-punto-parte]").first();
  await punto.click({ button: "right" });
  await expect(page.getByTestId("menu-del-punto")).toBeVisible();
  const enMenu = page.getByTestId("menu-del-punto").getByTestId("ctx-lupa");
  await expect(enMenu).toHaveAttribute("aria-checked", "false");
  await enMenu.click();
  await verLupa();
});
