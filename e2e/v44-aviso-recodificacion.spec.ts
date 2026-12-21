import { expect, test, type Page } from "@playwright/test";
import { abrirAltaClasica, abrirTalla, clienteNuevo, elegirCamino, entrar } from "./entrar";

/* v44 · AVISO DE RECODIFICACIÓN Y CONTRASTE (lote 5).
 *
 * H02: el aviso que ve el cliente no trae jerga del NT ni del ERP en el texto
 * visible: título, cargo y restricción en una línea; el estado «sin confirmar
 * en el ERP» sigue a la vista en una línea (placeholder honesto) y el detalle
 * técnico (contorno del NT, quién autoriza) va plegado. El botón «Usar y
 * recodificar» queda en el viewport sin desplazar.
 *
 * R4 (+T-H10): axe no marca `color-contrast` en `.tela-etiqueta__pendientes`
 * (alta) ni en `.armazon-modal__perder` (aviso). `.boton-logotipo-nuevo` queda
 * fuera: su color lo fijó Diego (DEFINIDO 2026-10-16, «azure con 15 % de
 * blanco, contraste ≥ 3:1»). */

const AXE = "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js";

/* La CSP de la app no deja cargar scripts de cdnjs; axe se inyecta solo en la
 * prueba, así que aquí se omite la CSP (la app no cambia). */
test.use({ bypassCSP: true });

async function contrasteMalo(page: Page, selectores: string[]): Promise<string[]> {
  if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ url: AXE });
  return page.evaluate(async (sel) => {
    const w = window as unknown as {
      axe: {
        run: (
          ctx: Document,
          o: object,
        ) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }>;
      };
    };
    const r = await w.axe.run(document, { runOnly: ["color-contrast"] });
    return r.violations
      .flatMap((v) => v.nodes.map((n) => n.target.join(" ")))
      .filter((t) => sel.some((s) => t.includes(s)));
  }, selectores);
}

async function abrirAviso(page: Page) {
  await clienteNuevo(page, "CLIENTE AVISO V44");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* SÓLO LOS DE LA SUCURSAL POR OMISIÓN (Diego, 2026-12-14): los de otra
   * sucursal salen con el interruptor «Todas las sucursales» encendido. */
  {
    const todas = page.getByTestId("todas-las-sucursales");
    await expect(todas).toBeVisible();
    if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
    await expect(todas).toHaveAttribute("aria-checked", "true");
  }
  const vivo = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const estatico = page.getByTestId("etiqueta-otra-sucursal");
  await expect(vivo.first().or(estatico.first())).toBeVisible({ timeout: 20_000 });
  const primero =
    (await vivo.count()) > 0
      ? vivo.first()
      : /* El primer renglón del índice puede ser de esta sucursal (no recodifica):
         * se toca el que lleva la etiqueta «otra sucursal». */
        page.locator('[data-testid="de-donde-sale"] ul button').filter({ has: estatico }).first();
  await primero.click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  const aviso = page.getByTestId("aviso-recodificacion");
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  /* Que termine de leer el contorno (con o sin NT). */
  await page.waitForTimeout(1500);
  return aviso;
}

test("H02 · el aviso de recodificación va sin jerga y con el botón a la vista", async ({
  page,
}) => {
  test.slow();
  const aviso = await abrirAviso(page);
  const visible = await aviso.innerText();
  expect(visible).not.toMatch(/contorno/i);
  expect(visible).not.toMatch(/El ERP decide/i);
  await expect(aviso).toContainText(/RECODIFICACIÓN/);
  /* Recodificaciones gratis siempre (DEFINIDO 2026-11-24): el aviso nombra el
   * artículo del ERP, pero dice «sin costo» y $0.00, nunca «se cobrará». */
  await expect(aviso).toContainText(/sin costo/);
  await expect(aviso).toContainText(/LG01[23]A \$0\.00/);
  await expect(aviso).not.toContainText(/se cobrar/);
  await expect(aviso).toContainText(/color/i);
  /* El placeholder honesto sale sólo cuando la ficha del ERP no confirmó la
   * sucursal: sin ERP, a la vista; con el ERP en vivo, no se inventa la duda. */
  const erpEnVivo = (await page.getByText(/ERP en vivo/).count()) > 0;
  await expect(page.getByTestId("recod-sin-confirmar")).toHaveCount(erpEnVivo ? 0 : 1);
  await expect(page.getByTestId("recod-observacion")).toBeVisible();
  await expect(page.getByTestId("recod-usar")).toBeInViewport({ ratio: 1 });
  /* El detalle técnico sigue en la página, plegado. */
  await expect(page.getByTestId("recod-detalles")).toHaveCount(1);
});

test("R4 · el botón rojo del aviso pasa el contraste de axe", async ({ page }) => {
  test.slow();
  await abrirAviso(page);
  expect(await contrasteMalo(page, [".armazon-modal__perder"])).toEqual([]);
});

test("R4 · «N pendientes» del alta pasa el contraste de axe", async ({ page }) => {
  test.slow();
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const campoNombre = page.getByPlaceholder(/nombre, empresa/i);
  await campoNombre.fill("CLIENTE CONTRASTE");
  await campoNombre.press("Enter");
  await expect(page.getByPlaceholder("833 123 4567")).toBeVisible();
  /* Desde el lote 4 (H08) el alta sin prendas ya no pinta «1 pendiente» en
   * Prendas. Si en esta pantalla no hay ninguna etiqueta con pendientes, se
   * pone una en la etiqueta de Prendas con el mismo marcado que usa
   * HiloDelPedido.tsx: lo que se mide es el color de la clase sobre su fondo
   * real, no el estado del pedido. */
  await page.evaluate(() => {
    if (document.querySelector(".tela-etiqueta__pendientes")) return;
    const e = document.querySelector(".tela-etiqueta[data-paso='prendas'], .tela-etiqueta");
    const s = document.createElement("span");
    s.className = "tela-etiqueta__pendientes";
    s.textContent = "1 pendiente";
    e?.appendChild(s);
  });
  await expect(page.locator(".tela-etiqueta__pendientes").first()).toBeVisible();
  expect(await contrasteMalo(page, [".tela-etiqueta__pendientes"])).toEqual([]);
});
