import { expect, test, type Page, type Route } from "@playwright/test";
import { alCarrito, clienteNuevo, encabezadoDelCierre, irAlCierre } from "./entrar";

/* v122 · AL LEVANTAR NO SALE NINGUNA «PANTALLA DE ERROR» (sucursal, 21-dic-2026).
 *
 * Del toque de «Levantar el pedido» al folio hay UNA pantalla: la de envío con
 * el reno. Nunca se ven la caja técnica («Mandar al punto de venta», la lista
 * de pendientes) ni un aviso de alerta. Al llegar el folio REAL, la misma
 * pantalla felicita y lo enseña.
 *
 * OJO · ESTA PRUEBA APAGA `navigator.webdriver`: el envío automático SÍ sale.
 * Por eso TODO lo que escribe va interceptado ANTES de navegar: el bridge
 * (`/erp/pedido-pv`) y el buzón (cualquier POST que lleve `idempotencia`). Si
 * una petición de escritura se escapa, la prueba falla en vez de levantar un
 * pedido real. No se corre contra el bridge vivo sin revisar esto. */

const FOLIO = { serie: "PB", folio: 987654 };
const FOLIO_EN_PANTALLA = "PB 987654";

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const levantar = (page: Page) =>
  page.getByRole("button", { name: "Levantar el pedido", exact: true });
const pantalla = (page: Page) => page.getByTestId("pantalla-de-envio");

type Nt = { retrasoMs?: number; estado?: number };

/** Intercepta el punto de venta y devuelve cuántas veces se le escribió. */
async function simularNt(page: Page, nt: () => Nt): Promise<{ escrituras: () => number }> {
  let escrituras = 0;
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
  });
  /* Existencias, entrega y demás lecturas del ERP: lentas, para que la espera
   * del envío automático (hasta 6 s) se note. */
  await page.route(/\/erp\/(?!pedido-pv)/, async (r: Route) => {
    await new Promise((ok) => setTimeout(ok, 1_500));
    await r.fallback();
  });
  await page.route(/\/erp\/pedido-pv(\?|$)/, async (r: Route) => {
    if (r.request().method() !== "POST") return r.fallback();
    escrituras += 1;
    const { retrasoMs = 300, estado = 200 } = nt();
    await new Promise((ok) => setTimeout(ok, retrasoMs));
    if (estado !== 200) return r.fulfill({ status: estado, body: "" });
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ ok: true, ...FOLIO, logos: [] }),
    });
  });
  /* EL BUZÓN, QUE ES EL CAMINO DE ESTE BUILD. La suite construye sin
   * `VITE_ERP_BRIDGE_URL` (modo servidor), así que el pedido NO va directo al
   * bridge: se encola (`encolarPedidoPv`, POST con `idempotencia`) y la tablet
   * pregunta su estado (`estadoPedidoPv`, GET con la llave) hasta el folio.
   * Ningún pedido se encola de verdad: el NT simulado contesta las dos. Una
   * respuesta JSON SIN `x-tss-serialized` el cliente de la función del servidor
   * la lee como el sobre `{ result, error }` de su middleware y devuelve
   * `result` (`createServerFn.js`): por eso lo simulado va dentro de `result`. */
  const encolados = new Set<string>();
  await page.route(/_serverFn|\/api\/buzon-pv/, async (r: Route) => {
    const req = r.request();
    const cuerpo = req.postData() ?? "";
    if (req.method() === "POST" && /idempotencia/.test(cuerpo)) {
      escrituras += 1;
      /* El cuerpo va serializado (seroval): la llave no se lee con un JSON plano. */
      const { retrasoMs = 300, estado = 200 } = nt();
      await new Promise((ok) => setTimeout(ok, retrasoMs));
      if (estado !== 200) return r.fulfill({ status: estado, body: "" });
      encolados.add("si");
      return r.fulfill({ json: { result: { ok: true, id: "e2e", estado: "en-cola" } } });
    }
    if (req.method() === "GET" && encolados.size) {
      /* `estadoPedidoPv({ id })`: el único GET cuyo payload trae la llave «id». */
      const url = decodeURIComponent(req.url());
      const llave = /\["id"\][^\]]*?"s":"([^"]+)"/.exec(url)?.[1];
      if (llave)
        return r.fulfill({
          json: {
            result: {
              id: llave,
              estado: "enviado",
              resultado: { ok: true, ...FOLIO, logos: [] },
            },
          },
        });
    }
    return r.fallback();
  });
  return { escrituras: () => escrituras };
}

async function alLevantar(page: Page, cliente: string) {
  await clienteNuevo(page, cliente);
  await alCarrito(page, "CAVSML0F4301C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page)
    .getByRole("button", { name: /Pagar ahora/i })
    .click();
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  await irAlCierre(page, "levantar");
}

/** Vigila, cuadro a cuadro, que nada «de error» se pinte hasta que se le diga. */
async function vigilar(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const vistos = new Set<string>();
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none";
    };
    const mirar = () => {
      for (const sel of [
        '[data-testid="mandar-al-punto-de-venta"]',
        '[data-testid="envio-pv-faltan"]',
        '[data-testid="almacen-no-durable"]',
        '[role="alert"]',
      ])
        for (const el of document.querySelectorAll(sel)) if (visible(el)) vistos.add(sel);
      if (!(window as unknown as { __alto?: boolean }).__alto) requestAnimationFrame(mirar);
    };
    (window as unknown as { __vistos: Set<string> }).__vistos = vistos;
    requestAnimationFrame(mirar);
  });
  return () =>
    page.evaluate(() => {
      (window as unknown as { __alto?: boolean }).__alto = true;
      return [...(window as unknown as { __vistos: Set<string> }).__vistos];
    });
}

test.beforeEach(() => test.slow());

test("del toque al folio: sólo la pantalla de envío, y el folio es el del punto de venta", async ({
  page,
}) => {
  const nt = await simularNt(page, () => ({ retrasoMs: 600 }));
  await alLevantar(page, "CLIENTE ENVIO V122");
  const loVisto = await vigilar(page);
  await levantar(page).click();
  await expect(pantalla(page)).toBeVisible();
  await expect(pantalla(page)).toHaveAttribute("data-estado", "enviando");
  await expect(page.getByTestId("pantalla-envio-mensaje")).toContainText(
    "Estamos mandando tu pedido al punto de venta",
  );
  await expect(pantalla(page)).toHaveAttribute("data-estado", "listo", { timeout: 30_000 });
  expect(await loVisto(), "nada de error entre el toque y el folio").toEqual([]);
  await expect(page.getByTestId("pantalla-envio-listo")).toContainText("¡Felicidades!");
  await expect(page.getByTestId("pantalla-envio-listo")).toContainText(
    "Tu pedido ya está en el punto de venta con el folio",
  );
  await expect(page.getByTestId("pantalla-envio-folio")).toHaveText(FOLIO_EN_PANTALLA);
  await expect(page.getByTestId("siguiente-cliente")).toHaveCount(1);
  expect(nt.escrituras()).toBe(1);
});

test("NT lento: «Sigue en camino, no cierres esta pantalla», sin botón de envío", async ({
  page,
}) => {
  await simularNt(page, () => ({ retrasoMs: 14_000 }));
  await alLevantar(page, "CLIENTE LENTO V122");
  const loVisto = await vigilar(page);
  await levantar(page).click();
  await expect(pantalla(page)).toHaveAttribute("data-largo", "si", { timeout: 15_000 });
  await expect(page.getByTestId("pantalla-envio-mensaje")).toHaveText(
    "Sigue en camino, no cierres esta pantalla",
  );
  await expect(page.getByTestId("reintentar-envio")).toHaveCount(0);
  await expect(pantalla(page)).toHaveAttribute("data-estado", "listo", { timeout: 40_000 });
  expect(await loVisto()).toEqual([]);
  await expect(page.getByTestId("pantalla-envio-folio")).toHaveText(FOLIO_EN_PANTALLA);
});

test("NT caído: mensaje de mostrador, «Reintentar» y el pedido sigue", async ({ page }) => {
  let caido = true;
  const nt = await simularNt(page, () => (caido ? { estado: 500 } : {}));
  await alLevantar(page, "CLIENTE CAIDO V122");
  await levantar(page).click();
  const fallo = page.getByTestId("pantalla-envio-fallo");
  await expect(fallo).toBeVisible({ timeout: 30_000 });
  await expect(fallo).toContainText("No pudimos mandar tu pedido al punto de venta");
  await expect(fallo).toContainText("sigue guardado en esta tablet");
  await expect(fallo).not.toContainText(/sql|bridge|json|http|erp/i);
  /* El pedido se conserva: sigue en el disco de la tablet con su llave. */
  const guardado = await page.evaluate(() =>
    Object.keys(localStorage).some((k) => /levantad|por-enviar/i.test(k)),
  );
  expect(guardado, "el pedido por enviar sigue en la tablet").toBe(true);
  caido = false;
  await page.getByTestId("reintentar-envio").click();
  await expect(pantalla(page)).toHaveAttribute("data-estado", "listo", { timeout: 30_000 });
  await expect(page.getByTestId("pantalla-envio-folio")).toHaveText(FOLIO_EN_PANTALLA);
  expect(nt.escrituras()).toBe(2);
});

test("doble toque en «Levantar»: una sola petición al punto de venta", async ({ page }) => {
  const nt = await simularNt(page, () => ({ retrasoMs: 2_000 }));
  await alLevantar(page, "CLIENTE DOBLE V122");
  await levantar(page)
    .dblclick({ delay: 40 })
    .catch(() => undefined);
  await expect(pantalla(page)).toHaveAttribute("data-estado", "listo", { timeout: 40_000 });
  expect(nt.escrituras()).toBe(1);
});
