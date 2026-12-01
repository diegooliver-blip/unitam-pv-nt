import { expect, test, type Page } from "@playwright/test";
import { altaRapida, abrirTalla, cruzarElMarcado, entrar, tocarPunto } from "./entrar";

/* v46 · «Tamaño y ajustes» desfasado (diagnóstico 1-dic, hallazgos 13 y 14):
 * en cada pantalla el panel no se mete debajo de las barras fijas de abajo,
 * el aviso no se monta sobre los renglones y no hay scroll horizontal. */
const DIR = process.env["CAPS"];
test.beforeEach(({ page }) => cruzarElMarcado(page));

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

/** Hijos directos del panel que se enciman entre sí (px de traslape). */
const medir = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-testid="paso-4"]');
    const p = panel?.getBoundingClientRect();
    const hijos = panel
      ? [...panel.querySelectorAll<HTMLElement>(":scope > *, :scope > * > *")]
      : [];
    const cajas = hijos
      .filter((e) => getComputedStyle(e).position !== "absolute")
      .map((e) => ({ e, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.height > 2 && b.width > 2);
    let encimado = 0;
    for (let i = 0; i < cajas.length; i++)
      for (let j = i + 1; j < cajas.length; j++) {
        const a = cajas[i]!;
        const c = cajas[j]!;
        if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
        const dx = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left);
        const dy = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
        if (dx > 4 && dy > 4) encimado = Math.max(encimado, Math.min(dx, dy));
      }
    const barra = document.querySelector(".estudio-acciones")?.getBoundingClientRect();
    const ed = document.querySelector<HTMLElement>(".estudio-editor");
    const cs = ed ? getComputedStyle(ed) : null;
    const v = (n: string) => cs?.getPropertyValue(n).trim();
    let s: HTMLElement | null = ed;
    while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
    return {
      /* Lo que la página aún puede bajar: lo de la hoja bajo la barra se alcanza así. */
      falta: s ? s.scrollHeight - s.clientHeight - s.scrollTop : 0,
      barraTop: barra && Math.round(barra.top),
      scrollH: document.documentElement.scrollHeight,
      panelScroll: panel
        ? [panel.scrollHeight, panel.clientHeight, getComputedStyle(panel).overflowY]
        : null,
      vars: [
        v("--alto-estudio"),
        v("--bajo-la-barra"),
        v("--alto-caja-prenda"),
        v("--tope-prenda"),
      ],
      panel: p && {
        top: Math.round(p.top),
        bottom: Math.round(p.bottom),
        left: Math.round(p.left),
        right: Math.round(p.right),
      },
      encimado: Math.round(encimado),
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
    };
  });

test("v46: «Tamaño y ajustes» en esta pantalla", async ({ page }, info) => {
  test.slow();
  await entrar(page);
  await altaRapida(page, "CLIENTE ESTUDIO");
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
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await page.waitForTimeout(800);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-00-estudio.png` });
  await tocarPunto(page, "Pecho izquierdo");
  await expect(page.getByTestId("paso-4")).toBeVisible();
  await page.waitForTimeout(900);
  const m = await medir(page);
  console.log(info.project.name, JSON.stringify(m));
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-01-ajustes.png` });
  if (DIR)
    await page.screenshot({ path: `${DIR}/${info.project.name}-02-completo.png`, fullPage: true });
  /* Todo lo de la hoja se alcanza con el único desplazamiento (el de la
   * página, DEFINIDO 24-nov noche 2): bajando, termina sobre la barra. */
  if (m.barraTop && m.panel)
    expect(m.panel.bottom - m.falta, "la hoja se alcanza entera").toBeLessThanOrEqual(
      m.barraTop + 2,
    );
  await page.evaluate(() => {
    let s: HTMLElement | null = document.querySelector(".estudio-editor");
    while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
    s?.scrollTo(0, s.scrollHeight);
  });
  await page.waitForTimeout(400);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-02b-abajo.png` });
  await page.getByTestId("pestana-posicion").click();
  await page.waitForTimeout(700);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-03-posicion.png` });
  console.log(
    info.project.name,
    "POS",
    await page.evaluate(() => {
      const p2 = document.querySelector<HTMLElement>('[data-testid="paso-2"]');
      let s: HTMLElement | null = document.querySelector<HTMLElement>(".estudio-editor");
      while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
      return {
        p2: p2 && [
          Math.round(p2.getBoundingClientRect().height),
          p2.innerText.trim().slice(0, 80),
          p2.outerHTML.slice(0, 400),
        ],
        scroller: s && [s.className.slice(0, 50), s.scrollHeight, s.clientHeight],
      };
    }),
  );
  expect(m.scrollW, "sin scroll horizontal").toBeLessThanOrEqual(m.innerW + 1);
  expect(m.encimado, "nada encimado dentro del panel").toBeLessThanOrEqual(4);
});
