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

/* ESTUDIO DE BORDADO · 24-nov noche 2 (Diego):
 * (B) «un mini botón para activar y apagar la LUPA, escondido en clic derecho»:
 *     el clic derecho (o presión larga) sobre la prenda, un punto o un bordado
 *     trae «Lupa: encendida/apagada»; el estado se recuerda.
 * (C) «el menú de Tamaño y ajustes hazlo un poco más ALTO para que no tenga que
 *     scrollear doble»: nunca hay dos desplazamientos a la vez (página + panel).
 *     AJUSTADO POR DIEGO EL 2026-12-01 (v46, docs/DEFINIDO-POR-DIEGO.md:
 *     «"Tamaño y ajustes" con scroll propio. El panel cabe siempre entre su tope
 *     y la barra de abajo; si su contenido es más alto, se desplaza adentro.
 *     Excepción explícita a 2026-11-24 (noche 2) "nunca hay doble scroll", sólo
 *     para este panel»; estudio-ola24.css §19 y, en el iPad, la regla del
 *     2026-11-30 de estudio-de-bordado.css). Lo que se cuida desde entonces:
 *     la HOJA del panel (`paso-4`) es la única caja que puede desplazarse por
 *     dentro, termina arriba de la barra de «Generar», la rueda no se escapa a
 *     la página, y fuera de ella sigue habiendo a lo más UN desplazamiento. */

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
    const hoja = document.querySelector<HTMLElement>('[data-testid="paso-4"]')!;
    const barra = document.querySelector<HTMLElement>(".estudio-acciones");
    const doc = document.scrollingElement!;
    const pagina = doc.scrollHeight - window.innerHeight;
    return {
      altoPanel: Math.round(r.height),
      arribaPanel: Math.round(r.top),
      pagina: Math.max(0, Math.round(pagina)),
      pieHoja: Math.round(hoja.getBoundingClientRect().bottom),
      topeBarra: barra ? Math.round(barra.getBoundingClientRect().top) : null,
      ruedaHoja: getComputedStyle(hoja).overscrollBehaviorY,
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
      /* En el iPad (< 1200 px de ancho) el techo de la hoja sale del alto del
       * escenario (estudio-de-bordado.css, 2026-11-30), no de una medida contra
       * la barra: el pie de la hoja se alcanza con el desplazamiento de la
       * página, así que se mide con la página corrida hasta abajo. En la PC
       * (≥ 1200 px) se mide tal cual: ahí la hoja nunca queda bajo la barra. */
      if (tam.viewport === null) {
        await page.evaluate(() => {
          const pag = document.querySelector<HTMLElement>(".armazon__momento");
          if (pag) pag.scrollTop = pag.scrollHeight;
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
        await page.waitForTimeout(300);
      }
      const m = await desplazamientos(page);
      console.log(`[v79] ${tam.nombre} ${info.project.name}`, JSON.stringify(m));
      await foto(page, `v79-${tam.nombre}-ajustes`, info);
      /* La hoja del panel es la excepción definida el 2026-12-01: su scroll
       * propio no cuenta. Fuera de ella, a lo más UN desplazamiento. */
      const esLaHoja = (c: { quien: string }) => c.quien.startsWith("arriba:tela-escena__paso");
      const otras = m.cajas.filter((c) => !esLaHoja(c));
      const n = (m.pagina > 1 ? 1 : 0) + otras.length;
      expect(n, JSON.stringify(m)).toBeLessThanOrEqual(1);
      /* Nada se desplaza DENTRO de la hoja (sería un tercer desplazamiento). */
      expect(
        m.cajas.filter((c) => c.quien.startsWith("dentro")),
        JSON.stringify(m),
      ).toEqual([]);
      /* La hoja termina arriba de la barra y su rueda no mueve la página. */
      expect(m.topeBarra, "la barra de «Generar» está en pantalla").not.toBeNull();
      expect(m.pieHoja, JSON.stringify(m)).toBeLessThanOrEqual(m.topeBarra! + 1);
      if (m.cajas.some(esLaHoja)) expect(m.ruedaHoja).toBe("contain");
    });
  });
}

test("v79: la lupa nace apagada, se enciende con su botón, se apaga y enciende desde el clic derecho, y se recuerda", async ({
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
  /* 2026-12-28 (C7): por omisión APAGADA; el botón «Lupa» bajo las vistas la
   * enciende (touch no tiene clic derecho). La lupa sólo vive con la cámara en
   * reposo: si la prenda sigue acercada tras colocar (regresa sola en 1.6 s,
   * DEFINIDO 30-oct), se espera a que regrese. */
  const verLupa = () =>
    expect(async () => {
      await pasar();
      await expect(lupa).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 12_000 });
  await pasar();
  await expect(lupa).toHaveCount(0);
  const botonLupa = page.getByTestId("boton-lupa");
  await expect(botonLupa).toHaveAttribute("aria-pressed", "false");
  await botonLupa.click();
  await expect(botonLupa).toHaveAttribute("aria-pressed", "true");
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
