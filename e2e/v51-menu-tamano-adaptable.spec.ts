import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarLogotipo,
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  cruzarElMarcado,
  elegirAlSoltar,
  logotipoListo,
  tocarPunto,
} from "./entrar";

/* v51 · «TAMAÑO Y AJUSTES» ADAPTABLE (Diego, 2026-12-02: «cuando le doy click a
 * MÁS OPCIONES el menú se desfasa todo… el menú blanco de versiones anteriores
 * sigue ahí… ARREGLA COMPLETAMENTE LA ADAPTABILIDAD DE ESTE MENÚ»).
 * En cada estado del panel (cerrado, «Cambiar o quitar», «Más opciones» con la
 * técnica, todo abierto) y en cada pantalla: ningún fondo claro dentro del
 * vidrio oscuro, ningún texto oscuro, nada se sale a lo ancho, y «Más opciones»
 * no mueve la columna del tamaño. */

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

async function alPolo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

async function conLogoSubido(page: Page) {
  await alPolo(page);
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await aceptarLogotipo(page);
  await tocarPunto(page, "Pecho izquierdo");
  await elegirAlSoltar(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

async function conRecodificado(page: Page) {
  await alPolo(page);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
  await page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" }).click();
  await page.waitForTimeout(400);
  const a = (await page.getByTestId("logotipo-para-asignar").first().boundingBox())!;
  const b = (await page.locator('[data-punto-parte="Pecho izquierdo"]').first().boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 });
  await page.mouse.up();
  await elegirAlSoltar(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

/** Lo que está mal dentro del panel: fondos claros, letra oscura, desbordes. */
const auditar = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-testid="paso-4"]')!;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const rgba = (c: string) => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "rgba(0,0,0,0)";
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
      return { l: (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255, a: a! / 255 };
    };
    const quien = (el: Element) =>
      `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")}[${el.getAttribute("data-testid") ?? ""}]`;
    const pr = panel.getBoundingClientRect();
    const claros: string[] = [];
    const oscuros: string[] = [];
    const desbordes: string[] = [];
    panel.querySelectorAll<HTMLElement>("*").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (el.closest("details:not([open]) > :not(summary)")) return;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden") return;
      const bg = rgba(s.backgroundColor);
      /* El aro del switch encendido y los chips azure son de marca, no blancos. */
      if (bg.a > 0.35 && bg.l > 0.62) claros.push(`${quien(el)} ${s.backgroundColor}`);
      const tieneTexto = [...el.childNodes].some(
        (n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0,
      );
      if (tieneTexto) {
        const t = rgba(s.color);
        if (t.l < 0.4 && bg.a < 0.35) oscuros.push(`${quien(el)} ${s.color}`);
      }
      if (r.right > pr.right + 1 || r.left < pr.left - 1)
        desbordes.push(`${quien(el)} ${Math.round(r.left)}-${Math.round(r.right)}`);
      if (
        el.scrollWidth > el.clientWidth + 1 &&
        !/(auto|scroll)/.test(s.overflowX) &&
        s.overflowX !== "hidden" &&
        el.tagName !== "TEXTAREA"
      )
        desbordes.push(`${quien(el)} sw${el.scrollWidth}>cw${el.clientWidth}`);
    });
    const izq = document.querySelector(".menu-tam__inspector-izq")?.getBoundingClientRect();
    const alto = document.querySelector<HTMLInputElement>('[data-testid="medida-libre-alto"]');
    return {
      claros,
      oscuros,
      desbordes,
      izq: izq ? { x: Math.round(izq.x), w: Math.round(izq.width), y: Math.round(izq.y) } : null,
      panel: { w: Math.round(pr.width), h: Math.round(pr.height) },
      sobraDentro: panel.scrollHeight - panel.clientHeight,
      alto: alto
        ? { visible: alto.getBoundingClientRect().height >= 40, deshabilitado: alto.disabled }
        : null,
    };
  });

const PANTALLAS = [
  { nombre: "1536x730", viewport: { width: 1536, height: 730 } },
  { nombre: "1920x950", viewport: { width: 1920, height: 950 } },
  { nombre: "ipad1080x810", viewport: { width: 1080, height: 810 } },
  { nombre: "movil390", viewport: { width: 390, height: 844 } },
];

for (const caso of ["subido", "recodificado"] as const) {
  for (const p of PANTALLAS) {
    test(`v51 menú de tamaño · ${caso} · ${p.nombre}`, async ({ page }, info) => {
      test.slow();
      test.skip(info.project.name !== "ipad", "una sola corrida; el tamaño lo pone la prueba");
      /* En el teléfono el logotipo de la base se arrastra desde otra bandeja. */
      test.skip(caso === "recodificado" && p.viewport.width < 768, "arrastre de escritorio");
      await page.setViewportSize(p.viewport);
      if (caso === "subido") await conLogoSubido(page);
      else await conRecodificado(page);
      await page.waitForTimeout(700);
      const panel = page.getByTestId("paso-4");
      const estados: [string, () => Promise<void>][] = [
        ["cerrado", async () => {}],
        [
          "cambiar-o-quitar",
          async () => {
            await page.getByTestId("posicion-del-inspector").click();
          },
        ],
        [
          "mas-opciones",
          async () => {
            await page.getByTestId("posicion-del-inspector").click();
            await page.getByTestId("mas-opciones-tamano-abrir").click();
            const tec = page.getByTestId("plegable-tecnica");
            if (await tec.count()) await tec.locator("summary").click();
          },
        ],
        [
          "todo-abierto",
          async () => {
            await panel.evaluate((n) =>
              n.querySelectorAll("details").forEach((d) => (d.open = true)),
            );
          },
        ],
      ];
      let izqCerrado: { x: number; w: number; y: number } | null = null;
      for (const [nombre, abrir] of estados) {
        await abrir();
        await page.waitForTimeout(450);
        await panel.scrollIntoViewIfNeeded();
        const a = await auditar(page);

        console.log(`[v51] ${caso} ${p.nombre} ${nombre}`, JSON.stringify(a));
        if (DIR) await panel.screenshot({ path: `${DIR}/v51-${caso}-${p.nombre}-${nombre}.png` });
        expect.soft(a.claros, `fondos claros ${nombre}`).toEqual([]);
        expect.soft(a.oscuros, `letra oscura ${nombre}`).toEqual([]);
        expect.soft(a.desbordes, `desbordes ${nombre}`).toEqual([]);
        if (caso === "subido" && a.alto) expect(a.alto.visible).toBe(true);
        if (nombre === "cerrado") izqCerrado = a.izq;
        /* «Más opciones» se abre en su columna: la del tamaño no se mueve. */
        if (nombre === "mas-opciones" && izqCerrado && a.izq && p.viewport.width >= 1200) {
          expect(Math.abs(a.izq.x - izqCerrado.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(a.izq.w - izqCerrado.w)).toBeLessThanOrEqual(1);
        }
        /* Con logotipo subido cabe cerrado; el recodificado suma su aviso y
         * desplaza por dentro, que es para lo que el panel tiene su scroll. */
        if (nombre === "cerrado" && p.nombre === "1536x730" && caso === "subido")
          expect(a.sobraDentro, "cerrado cabe sin desplazar").toBeLessThanOrEqual(1);
      }
    });
  }
}
