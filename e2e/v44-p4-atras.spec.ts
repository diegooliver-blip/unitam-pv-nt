import { expect, test, type Page } from "@playwright/test";
import {
  abrirAltaClasica,
  cerrarAltaDeMostrador,
  TITULO_DEL_COMPROBANTE,
  personalizarDelCarrito,
  alCarrito,
  clienteNuevo,
  elegirCamino,
  entrar,
  sinCompuertaPorOmision,
} from "./entrar";

/* v44 · P4 · ATRÁS AL PASO INMEDIATO ANTERIOR (Diego, 2026-11-30).
 *
 * «Revisar el funcionamiento completo de los botones de ATRAS, para no
 * confundir y que me regrese al paso inmediato de atrás.»
 *
 * Matriz nodo × forma de regresar. Cada fila llega a un nodo del kiosko, lo
 * regresa por UNA forma —el «Atrás» de la pantalla, la flecha del encabezado o
 * el atrás del navegador (`page.goBack()`, lo mismo que dispara el gesto de
 * deslizar de Safari en iPad)— y comprueba que aterrizó en el nodo inmediato
 * anterior sin perder lo capturado. Las filas son `expect.soft`: una corrida
 * imprime la matriz completa (esperado vs real) aunque falle alguna.
 *
 * El nodo vivo se lee de `<html data-paso-del-flujo>` (`useMarcarPaso`). */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const SKU = "CAVSML0F4301C";
const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const flecha = (page: Page) => page.getByTitle("Regresar un paso");
const pantalla = (page: Page) => page.getByRole("button", { name: "Atrás", exact: true }).first();
const pregunta = (page: Page, texto: RegExp) => page.getByRole("heading", { name: texto });
const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const hojaCarrito = (page: Page) => page.getByTestId("panel-del-pedido");
const partidas = (page: Page) =>
  page.evaluate(() => {
    const b = localStorage.getItem("unitam:borrador");
    return b ? (JSON.parse(b) as { partidas: unknown[] }).partidas.length : 0;
  });

type Forma = "pantalla" | "flecha" | "navegador";
const MATRIZ: { nodo: string; forma: string; esperado: string; real: string; ok: boolean }[] = [];

async function regresar(page: Page, forma: Forma) {
  if (forma === "pantalla") await pantalla(page).click();
  else if (forma === "flecha") await flecha(page).click();
  else await page.goBack();
}

/** Anota la fila y la afirma (suave). `real` se mide con `medir` tras esperar. */
async function fila(
  nodo: string,
  forma: string,
  esperado: string,
  medir: () => Promise<string>,
  page: Page,
) {
  let real = "";
  await expect
    .poll(
      async () => {
        real = await medir();
        return real;
      },
      { timeout: 6_000 },
    )
    .toBe(esperado)
    .catch(() => undefined);
  const ok = real === esperado;
  MATRIZ.push({ nodo, forma, esperado, real, ok });
  expect.soft(real, `${nodo} · ${forma}`).toBe(esperado);
  await page.waitForTimeout(150);
}

/** Qué se ve: el turno del alta, el paso, la capa abierta o la bienvenida. */
async function dondeEstoy(page: Page): Promise<string> {
  if ((await page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE }).count()) > 0)
    return "comprobante";
  if ((await page.getByRole("alertdialog").count()) > 0) return "pregunta";
  if ((await hojaCarrito(page).count()) > 0) return "carrito";
  if ((await page.getByTestId("ficha-de-la-prenda").count()) > 0) return "hoja-prenda";
  if ((await page.getByRole("button", { name: /es la primera vez/i }).count()) > 0)
    return "bienvenida";
  if ((await pregunta(page, /a nombre de quién/i).count()) > 0) return "alta:nombre";
  if ((await pregunta(page, /whatsapp/i).count()) > 0) return "alta:whatsapp";
  if ((await pregunta(page, /cuál es su correo/i).count()) > 0) return "alta:correo";
  if ((await pregunta(page, /lleva factura/i).count()) > 0) return "alta:factura";
  const p = await paso(page);
  return p ? `paso:${p}` : "?";
}

test.afterAll(() => {
  if (MATRIZ.length === 0) return;
  const filas = MATRIZ.map(
    (f) => `| ${f.nodo} | ${f.forma} | ${f.esperado} | ${f.real} | ${f.ok ? "OK" : "FALLA"} |`,
  );
  console.log(
    ["| nodo | forma | esperado | real | |", "|---|---|---|---|---|", ...filas].join("\n"),
  );
});

test("bienvenida: no hay Atrás y el navegador no sale de la app", async ({ page }) => {
  await entrar(page);
  await expect(flecha(page)).toBeDisabled();
  await page.goBack();
  await fila("bienvenida", "navegador", "bienvenida", () => dondeEstoy(page), page);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("alta: cada turno regresa al inmediato anterior con las tres formas", async ({ page }) => {
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.fill("CLIENTE P4");
  await nombre.press("Enter");
  await expect(page.getByPlaceholder("833 123 4567")).toBeVisible();

  for (const forma of ["flecha", "navegador"] as const) {
    await regresar(page, forma);
    await fila("alta:whatsapp", forma, "alta:nombre", () => dondeEstoy(page), page);
    expect.soft(await nombre.inputValue()).toBe("CLIENTE P4");
    await nombre.press("Enter");
    await expect(page.getByPlaceholder("833 123 4567")).toBeVisible();
  }
  await regresar(page, "flecha");
  await fila("alta:whatsapp", "flecha (2a vez)", "alta:nombre", () => dondeEstoy(page), page);
  /* Del primer turno, al nodo de antes: la bienvenida, sin borrar el nombre. */
  await regresar(page, "flecha");
  await fila("alta:nombre", "flecha", "bienvenida", () => dondeEstoy(page), page);
});

test("doble toque rápido: un paso por toque, sin saltos", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DOBLE");
  await alCarrito(page, SKU, 1);
  /* Catálogo → (doble toque) → debe quedar en factura, no en correo. */
  await flecha(page).dblclick();
  await fila("catálogo", "flecha ×2 rápido", "alta:factura", () => dondeEstoy(page), page);
  expect.soft(await partidas(page)).toBe(1);
});

test("catálogo, hoja, carrito: las capas se cierran primero", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CAPAS");
  await alCarrito(page, SKU, 1);

  for (const forma of ["pantalla", "flecha", "navegador"] as const) {
    await regresar(page, forma);
    await fila("catálogo", forma, "alta:factura", () => dondeEstoy(page), page);
    expect.soft(await partidas(page)).toBe(1);
    await cerrarAltaDeMostrador(page);
    await expect(buscador(page)).toBeVisible();
  }

  await buscador(page).fill("");
  for (const forma of ["pantalla", "flecha", "navegador"] as const) {
    await page.locator("img[src*='/prendas/']").first().click();
    await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
    /* Con la hoja abierta, su «Cerrar» es el regresar de la pantalla. */
    if (forma === "pantalla")
      await page
        .locator("section.prendas-hoja")
        .getByRole("button", { name: "Cerrar", exact: true })
        .click();
    else await regresar(page, forma);
    await fila("hoja-prenda", forma, "paso:3", () => dondeEstoy(page), page);
  }

  /* El carrito es modal: tapa la flecha. Su «Cerrar» es el regresar de la
   * pantalla, y el navegador (el gesto del iPad) también lo cierra. */
  for (const forma of ["pantalla", "navegador"] as const) {
    await page.getByTestId("ver-pedido-y-continuar").click();
    await expect(hojaCarrito(page)).toBeVisible();
    if (forma === "pantalla") await page.getByTestId("cerrar-pedido").click();
    else await regresar(page, forma);
    await fila("carrito", forma, "paso:3", () => dondeEstoy(page), page);
  }
});

test("estudio y cierre: regresan al paso anterior; la pregunta se cancela con atrás", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE ESTUDIO");
  /* Con la compuerta «Logotipo · Texto» contestada, el primer «Atrás» la
   * vuelve a abrir (v48); aquí se deja sin contestar: es el primer sub-paso. */
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU, 1);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(hojaCarrito(page)).click();
  await expect.poll(() => paso(page)).toMatch(/^4/);
  const enEstudio = await paso(page);

  /* Atrás desde el primer sub-paso del estudio pregunta antes de salir
   * (DEFINIDO 2026-10-23); el navegador con la pregunta abierta la cancela. */
  await regresar(page, "flecha");
  await fila(`estudio ${enEstudio}`, "flecha", "pregunta", () => dondeEstoy(page), page);
  await page.goBack();
  await fila("pregunta abierta", "navegador", `paso:${enEstudio}`, () => dondeEstoy(page), page);
  await regresar(page, "navegador");
  await fila(`estudio ${enEstudio}`, "navegador", "pregunta", () => dondeEstoy(page), page);
  await page.getByTestId("alarma-salir-confirmar").click();
  await fila("pregunta (salir)", "confirmar", "paso:3", () => dondeEstoy(page), page);

  /* Cierre sin bordado: las tres formas regresan al catálogo. */
  for (const forma of ["pantalla", "flecha", "navegador"] as const) {
    await page.getByTestId("ver-pedido-y-continuar").click();
    await hojaCarrito(page).getByRole("button", { name: "Pagar ahora" }).click();
    await expect.poll(() => paso(page)).toMatch(/^5/);
    await regresar(page, forma);
    await fila("cierre 5.1", forma, "paso:3", () => dondeEstoy(page), page);
    expect.soft(await partidas(page)).toBe(1);
  }
});

test("la recarga a media captura rehidrata y atrás sigue un paso", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE RECARGA P4");
  await alCarrito(page, SKU, 1);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(buscador(page)).toBeVisible({ timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-hidratado"));
  await page.goBack();
  await fila("catálogo tras recarga", "navegador", "alta:factura", () => dondeEstoy(page), page);
  expect.soft(await partidas(page)).toBe(1);
});

test("tras el folio, atrás no regresa al pedido enviado: pedido nuevo", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE FOLIO P4");
  await alCarrito(page, SKU, 1);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await hojaCarrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect.poll(() => paso(page)).toMatch(/^5/);
  const levantar = page.getByRole("button", { name: "Levantar el pedido", exact: true });
  await levantar.scrollIntoViewIfNeeded();
  await levantar.click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible({
    timeout: 30_000,
  });
  await page.goBack();
  /* Sin ERP en la prueba el pedido queda «por enviar», y desde el 2026-12-15 el
   * atrás NO borra un pedido cobrado que todavía no llega al ERP: se queda en el
   * comprobante (de ahí se sale con sus botones). Con el envío ya hecho, el
   * atrás sigue abriendo un pedido nuevo. En ningún caso regresa al pedido. */
  const pendiente = await page.evaluate(() =>
    Object.keys(localStorage).some((k) => {
      try {
        const v = JSON.parse(localStorage.getItem(k) ?? "null") as {
          envio?: { estado?: string };
        } | null;
        return v?.envio?.estado === "pendiente";
      } catch {
        return false;
      }
    }),
  );
  await fila(
    "comprobante",
    "navegador",
    pendiente ? "comprobante" : "bienvenida",
    () => dondeEstoy(page),
    page,
  );
  if (!pendiente) expect.soft(await partidas(page)).toBe(0);
});

test("«Atrás · destino» y RENO: el destino se lee y navegar entra a la pila", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DESTINO");
  await alCarrito(page, SKU, 1);
  /* En el catálogo, el «Atrás» de la pantalla dice a dónde lleva. */
  await expect(pantalla(page)).toHaveAttribute("data-destino", "Datos del cliente");
  await expect(pantalla(page)).toContainText("Atrás · Datos del cliente");

  /* RENO «navegar → cerrar» (src/lib/reno/navegar.ts) pasa por el servicio. */
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("unitam:navegar-a", { detail: "cerrar" })),
  );
  await expect.poll(() => paso(page)).toMatch(/^5/);
  await expect(pantalla(page)).toHaveAttribute("data-destino", "Prendas");
  await page.goBack();
  await fila("cierre (llegó por RENO)", "navegador", "paso:3", () => dondeEstoy(page), page);
  expect.soft(await partidas(page)).toBe(1);
});
