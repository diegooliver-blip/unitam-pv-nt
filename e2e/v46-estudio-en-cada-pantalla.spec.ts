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

/* UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche): «Atrás» a la izquierda y el
 * único principal a la derecha DENTRO de la barra; sin bandeja «Siguiente»
 * aparte; ningún botón, QR, tarjeta del logotipo ni previa del texto debajo. */
async function unaSolaBarra(page: Page, nombre: string) {
  const r = await page.evaluate(() => {
    const barra = document.querySelector<HTMLElement>(".estudio-acciones");
    if (!barra || !barra.offsetParent) return null;
    const b = barra.getBoundingClientRect();
    const vis = (e: Element) => (e as HTMLElement).offsetParent !== null;
    const principales = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="siguiente-al-tamano"], [data-testid="generar-bordado"]',
      ),
    ].filter(vis);
    const fuera = principales.filter((e) => !barra.contains(e)).map((e) => e.dataset["testid"]);
    const atras = barra.querySelector<HTMLElement>('[aria-label="Atrás"]')?.getBoundingClientRect();
    const prin = principales[0]?.getBoundingClientRect();
    /* Lo que no puede quedar (ni en parte) detrás de la barra. */
    const sel = [
      '[data-testid="de-donde-sale"] button',
      '[data-testid="de-donde-sale"] canvas',
      '[data-testid="de-donde-sale"] svg[role="img"]',
      '[data-testid="resultado-del-logotipo"]',
      '[data-testid="tarjeta-del-logotipo"]',
      '[data-testid="prenda-del-texto"]',
      '[data-testid="agregar-otro-logotipo"]',
      ".estudio-subpasos__acciones button",
    ].join(", ");
    const tapados = [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((e) => vis(e) && !barra.contains(e))
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r: x }) => x.height > 2 && x.top < b.top - 2 && x.bottom > b.top + 2)
      .map(({ e, r: x }) => `${e.dataset["testid"] ?? e.tagName}:${Math.round(x.bottom - b.top)}`);
    return {
      alto: Math.round(b.height),
      fuera,
      atrasIzq: atras && prin ? atras.left < prin.left : true,
      bandeja: !!document.querySelector(
        '.estudio-subpasos__acciones [data-testid="siguiente-al-tamano"]',
      ),
      tapados,
      angosto: innerWidth < 640,
    };
  });
  console.log(nombre, "BARRA", JSON.stringify(r));
  if (!r) return;
  expect(r.fuera, `${nombre}: el principal vive en la barra`).toEqual([]);
  expect(r.bandeja, `${nombre}: sin bandeja «Siguiente» aparte`).toBe(false);
  expect(r.atrasIzq, `${nombre}: Atrás a la izquierda`).toBe(true);
  if (!r.angosto) expect(r.alto, `${nombre}: barra de un renglón`).toBeLessThanOrEqual(76);
  expect(r.tapados, `${nombre}: nada queda bajo la barra`).toEqual([]);
}

test("v46: «Tamaño y ajustes» en esta pantalla", async ({ page }, info) => {
  test.slow();
  await entrar(page);
  await altaRapida(page, "CLIENTE ESTUDIO");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-paso1-tira.png` });
  await unaSolaBarra(page, `${info.project.name} paso1`);
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(500);
  await unaSolaBarra(page, `${info.project.name} tarjeta`);
  await aceptarLogotipo(page);
  await page.waitForTimeout(800);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-00-estudio.png` });
  await unaSolaBarra(page, `${info.project.name} estudio`);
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
  /* SCROLL PROPIO (DEFINIDO 2026-12-01): en dos columnas el panel cabe ENTERO
   * entre su tope y la barra, sin bajar la página; lo extra se desplaza dentro. */
  if (m.barraTop && m.panel && m.innerW >= 1200) {
    expect(m.panel.bottom, "el panel termina sobre la barra").toBeLessThanOrEqual(m.barraTop + 2);
    if (m.panelScroll && m.panelScroll[0]! > m.panelScroll[1]! + 2)
      expect(m.panelScroll[2], "lo extra se desplaza dentro").toMatch(/auto|scroll/);
  }
  /* «Atrás» no se encima con el «Zoom» de la prenda (hallazgo 14). */
  const choque = await page.evaluate(() => {
    const z = document
      .querySelector('[data-testid="camara-de-la-prenda"]')
      ?.getBoundingClientRect();
    const bs = [...document.querySelectorAll<HTMLElement>(".estudio-acciones button")].filter(
      (b) => b.offsetParent,
    );
    let max = 0;
    for (const b of bs) {
      const r = b.getBoundingClientRect();
      if (!z) break;
      const dx = Math.min(r.right, z.right) - Math.max(r.left, z.left);
      const dy = Math.min(r.bottom, z.bottom) - Math.max(r.top, z.top);
      if (dx > 0 && dy > 0) max = Math.max(max, Math.min(dx, dy));
    }
    return Math.round(max);
  });
  console.log(info.project.name, "CHOQUE zoom/atrás", choque);
  expect(choque, "«Atrás» no tapa «Zoom»").toBeLessThanOrEqual(1);
  /* RUEDA (DEFINIDO 2026-12-01): sola baja la página y no acerca; Ctrl+rueda acerca. */
  if (!info.project.use.hasTouch) {
    const sobre = await page.evaluate(() => {
      const r = document.querySelector('[data-testid="camara-vista"]')!.getBoundingClientRect();
      /* La tela, lejos del logotipo (pecho) y de las miniaturas de vistas. */
      return { x: Math.round(r.left + r.width * 0.5), y: Math.round(r.top + r.height * 0.72) };
    });
    const pos = () =>
      page.evaluate(() => {
        let s: HTMLElement | null = document.querySelector(".estudio-editor");
        while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
        return {
          y: (s?.scrollTop ?? 0) + window.scrollY,
          puede: s ? s.scrollHeight - s.clientHeight : 0,
        };
      });
    await page.mouse.move(sobre.x, sobre.y);
    const antes = await pos();
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(400);
    const despues = await pos();
    console.log(info.project.name, "RUEDA", JSON.stringify({ antes, despues }));
    if (antes.puede > 4) expect(despues.y, "la rueda sola baja la página").toBeGreaterThan(antes.y);
    await expect(page.getByTestId("camara-abrir"), "la rueda sola no acerca").toBeVisible();
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(300);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await page.waitForTimeout(400);
    await expect(page.getByTestId("camara-restablecer"), "Ctrl+rueda acerca").toBeVisible();
    expect(
      parseInt((await page.getByTestId("camara-restablecer").innerText()).replace(/\D/g, ""), 10),
    ).toBeGreaterThan(100);
    await page.getByTestId("camara-restablecer").click();
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => {
    let s: HTMLElement | null = document.querySelector(".estudio-editor");
    while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
    s?.scrollTo(0, s.scrollHeight);
  });
  await page.waitForTimeout(400);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-02b-abajo.png` });
  /* La pestaña «Posición» ya no se pinta dentro del estudio (Diego, 2026-12-02,
   * `estudio-v47.css`) y con un bordado puesto no hay toque que la abra: la
   * captura «03-posicion» se retiró (antes se mandaba el clic al botón oculto).
   * Lo que sigue es sólo bitácora del estado en que queda el estudio (2026-12-15). */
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
