import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  clienteNuevo,
  elegirLogotipo,
  entrar,
  sinCompuertaPorOmision,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

/* v46 · ARMAZÓN ADAPTATIVO. Recorre inicio → cliente nuevo → catálogo → hoja
 * de la prenda → paso 1 del bordado con el QR abierto en las 7 pantallas de
 * prueba y afirma lo que el armazón promete: nunca scroll horizontal y el
 * contenido nunca queda detrás de las barras de abajo. */
const LOGO = "evals/logos-de-prueba/escudo-flama-rociador.jpeg";
const SALIDA = process.env.SALIDA_ARMAZON ?? "test-results/v46-armazon";
const PANTALLAS = [
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1366, 650],
  [1536, 730],
  [1536, 698],
  [1920, 950],
  [2560, 1440],
] as const;

async function sinScrollHorizontal(page: Page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(1);
}

/* Nada tapado: con el momento hasta abajo (lo peor para las barras fijas),
 * todo botón, campo o encabezado visible dentro del momento recibe el dedo en
 * su centro; si lo recibe otra cosa (una barra, la banda), está tapado. */
async function tapado(page: Page, donde: string) {
  const tapados = await page.evaluate(() => {
    const m = document.querySelector<HTMLElement>(".armazon__momento");
    if (!m) return [];
    m.scrollTop = m.scrollHeight;
    const caja = m.getBoundingClientRect();
    const out: string[] = [];
    for (const el of m.querySelectorAll<HTMLElement>(
      "button, a, input, textarea, select, h1, h2, h3",
    )) {
      if (el.closest("[data-barra-abajo], .estudio-acciones, [role=dialog]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (y < caja.top || y > caja.bottom || x < caja.left || x > caja.right) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      /* Lo recortado por un contenedor propio (un panel plegado a 0 px, la
       * lista de resultados con su scroll) no se ve con o sin barra: no está
       * «tapado». Diagnóstico 2-dic: el buscador plegado del paso 1 y los
       * resultados bajo el borde de su lista daban falso positivo. */
      let recortado = false;
      for (let p = el.parentElement; p && p !== m; p = p.parentElement) {
        if (getComputedStyle(p).overflowY === "visible") continue;
        const c = p.getBoundingClientRect();
        if (y < c.top || y > c.bottom || x < c.left || x > c.right) {
          recortado = true;
          break;
        }
      }
      if (recortado) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || el.contains(hit) || hit.contains(el)) continue;
      /* La barra única del bordado (`.estudio-acciones`) también tapa. */
      const barras = "[data-barra-abajo], .estudio-acciones, .armazon-cabeza, .armazon__pie";
      if (!hit.closest(barras)) continue;
      const que = (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40);
      const quien = (hit.closest(barras) as HTMLElement).className.slice(0, 40);
      out.push(`${que} ← ${quien}`);
    }
    m.scrollTop = 0;
    return out;
  });
  expect.soft(tapados, `tapado en ${donde}`).toEqual([]);
}

for (const [ancho, alto] of PANTALLAS) {
  test(`armazón a ${ancho}×${alto}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: ancho, height: alto });
    const foto = async (n: string) => {
      await page.waitForTimeout(700);
      await sinScrollHorizontal(page);
      await tapado(page, `${ancho}x${alto}-${n}`);
      await page.screenshot({ path: `${SALIDA}/${ancho}x${alto}-${n}.png` });
    };
    await entrar(page);
    await foto("1-inicio");
    await clienteNuevo(page, "CLIENTE ARMAZON");
    await foto("3-catalogo");
    await sinCompuertaPorOmision(page);
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill("CACSML0A2203C");
    await page.waitForTimeout(1200);
    const tarjeta = page.locator("ul.grid > li button").first();
    if ((await page.getByTestId("agregar-al-pedido").count()) === 0) await tarjeta.click();
    await expect(page.getByTestId("agregar-al-pedido")).toBeVisible();
    await foto("4-hoja-prenda");
    await abrirTalla(page);
    await page
      .getByLabel(/Cantidad exacta talla/i)
      .first()
      .fill("2");
    await foto("4b-hoja-con-talla");
    /* «Personalizar logotipo» de la hoja: agrega y abre el bordado (en el
     * celular el panel del pedido es otro camino). */
    await page.locator("button[data-bordar]").click();
    await page.waitForTimeout(1200);
    await foto("5a-que-lleva");
    await elegirLogotipo(page);
    await expect(page.getByTestId("de-donde-sale")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await foto("5-bordado-paso1");
    const qr = page.getByTestId("abrir-qr");
    if (await qr.isVisible().catch(() => false)) {
      await qr.click();
      await page.waitForTimeout(1500);
      await foto("6-bordado-qr");
      await page.getByText("Cancelar", { exact: true }).first().click();
      await page.waitForTimeout(500);
    }
    /* La búsqueda de logotipos con resultados (índice de la casa). */
    await page.getByTestId("ver-indice").click();
    await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/i).fill("IMSS");
    await page.waitForTimeout(2500);
    await foto("7-busqueda-logotipos");
    /* «¿Así está bien?» de un logotipo subido. */
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', LOGO);
    await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
    await page.waitForTimeout(800);
    await foto("8-asi-esta-bien");
    /* El estudio (DEFINIDO 2026-12-01 noche, una sola barra): el principal
     * vive en la barra y nada queda debajo. */
    const seguir = botonUsarLogotipo(page);
    if (await seguir.isVisible().catch(() => false)) await seguir.click();
    const hilos = page.getByTestId("hilos-continuar");
    if (await hilos.isVisible({ timeout: 5000 }).catch(() => false)) await hilos.click();
    await foto("9-estudio");
    const fuera = await page.evaluate(
      () =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-testid="siguiente-al-tamano"], [data-testid="generar-bordado"]',
          ),
        ].filter((e) => e.offsetParent && !e.closest(".estudio-acciones")).length,
    );
    expect.soft(fuera, "el principal del paso vive en la barra única").toBe(0);
  });
}
