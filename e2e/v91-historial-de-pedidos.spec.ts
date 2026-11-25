import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* v91 · HISTORIAL DE PEDIDOS (Diego, 2026-11-24).
 *
 * «Quitar las cajas de último pedido del catálogo; botón flotante a la
 * derecha, azul oscuro, HISTORIAL DE PEDIDOS, que despliega la lista TOTAL de
 * pedidos del cliente con los datos importantes; dentro, VER HOJA DE PEDIDO,
 * vista previa del PDF de la hoja.»
 *
 * Bridge SIMULADO con `page.route` (como v74): `/erp/cliente/:clave/pedidos`
 * (?n=5 y ?todos=1) y `/erp/pedido/:serie/:folio`. Datos ficticios: cliente
 * ZZPRUEBA01, folios PB 90001–90003, logotipos LN00001/LN00002.
 * Necesita el build en modo `directo` contra 127.0.0.1:8799. */

const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
const CLAVE = "ZZPRUEBA01";

const compra = (folio: string, fecha: string, total: number) => ({
  serie: "PB",
  folio,
  sucursal: "PRUEBAS",
  fecha,
  total,
  status: "1",
  estatus: "Surtido",
  piezas: 2,
  modelos: ["CACSML0A2238C"],
});
const compras = [
  compra("90003", "2026-11-10T10:00:00.000Z", 1840.5),
  compra("90002", "2026-10-21T10:00:00.000Z", 960),
  compra("90001", "2026-10-01T10:00:00.000Z", 1000),
];
const logo = (clave: string, linea: string, sublinea: string, posicion: string) => ({
  logo: clave,
  descripcion: `LOGO ${clave}`,
  posicion,
  linea,
  sublinea,
  descripcionPosicion: "",
  claveTamano: "LG001A",
  cantidad: 2,
  conNombre: false,
});
const pedido = (c: (typeof compras)[number]) => ({
  ...c,
  partidas: [
    {
      numPart: "1",
      clave: "CACSML0A2238C",
      descripcion: "PRENDA FICTICIA",
      talla: "34",
      cantidad: 2,
      lista: "MENUDEO",
      clase: "PT_CAMISA",
      logos: [logo("LN00001", "08", "03", "O0"), logo("LN00002", "08", "01", "WJ")],
      textos: [],
    },
  ],
  paquete: null,
  observaciones: null,
});
const sobre = (datos: unknown) =>
  JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() });

async function bridgeSimulado(page: Page) {
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    u.pathname = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string) =>
      r.fulfill({ status: 200, contentType: "application/json", body: b });
    if (u.pathname === "/erp/health")
      return json(
        sobre({
          ok: true,
          sql: true,
          version: null,
          latenciaMs: 5,
          desdeSnapshot: false,
          revisado: new Date().toISOString(),
          aviso: null,
        }),
      );
    if (u.pathname === `/erp/cliente/${CLAVE}/pedidos`) return json(sobre(compras));
    const m = /^\/erp\/pedido\/PB\/(\d+)$/.exec(u.pathname);
    const c = m && compras.find((x) => x.folio === m[1]);
    if (c) return json(sobre(pedido(c)));
    return r.abort("connectionrefused");
  });
}

test.beforeEach(() => test.slow());
test.skip(
  !process.env["E2E_BRIDGE_SIMULADO"],
  "build en modo directo contra 127.0.0.1:8799: E2E_BRIDGE_SIMULADO=1",
);

test("historial: botón flotante, lista total, detalle y hoja del pedido", async ({ page }) => {
  await bridgeSimulado(page);
  await clienteNuevo(page, "CLIENTE HISTORIAL");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("unitam:borrador") !== null), {
      timeout: 10_000,
    })
    .toBe(true);
  await page.evaluate((clave) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    b.encabezado.registrado = true;
    b.encabezado.clienteClave = clave;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, CLAVE);
  await page.reload();
  const dir = process.env["HIST24_DIR"];
  const w = page.viewportSize()!.width;

  /* Las cajas del catálogo ya no están. */
  await expect(page.getByTestId("compra-anterior")).toHaveCount(0);

  /* 1 · El botón flotante, con la cuenta de pedidos. */
  const abrir = page.getByTestId("historial-abrir");
  await expect(abrir).toBeVisible({ timeout: 20_000 });
  await expect(abrir).toContainText("3");
  if (dir) await page.screenshot({ path: `${dir}/hist24-${w}-1-boton.png` });

  /* 2 · El panel con la lista TOTAL. */
  await abrir.click();
  const filas = page.getByTestId("historial-pedido");
  await expect(filas).toHaveCount(3);
  if (dir) await page.screenshot({ path: `${dir}/hist24-${w}-2-panel.png` });

  /* 3 · El detalle de un pedido: prendas, Fast, logotipos. */
  await filas.first().locator("button").first().click();
  await expect(page.getByTestId("historial-ver-hoja")).toBeVisible({ timeout: 15_000 });
  await expect(filas.first()).toContainText("LN00001");
  if (dir) await page.screenshot({ path: `${dir}/hist24-${w}-3-detalle.png` });

  /* 4 · «Ver hoja de pedido»: la vista previa del PDF. */
  await page.getByTestId("historial-ver-hoja").click();
  const pdf = page.getByTestId("historial-hoja-pdf");
  await expect(pdf).toBeVisible({ timeout: 30_000 });
  /* 2026-11-25 (noche) · Se pinta en pantalla (lienzos de pdf.js), sin
   * depender del visor nativo de PDF. Cada página dibujada y no en blanco. */
  const paginas = page.getByTestId("historial-hoja-pagina");
  await expect(paginas.first()).toHaveAttribute("data-lista", "true", { timeout: 30_000 });
  const pintada = await paginas.first().evaluate((c) => {
    const l = c as HTMLCanvasElement;
    const d = l.getContext("2d")!.getImageData(0, 0, l.width, l.height).data;
    let oscuros = 0;
    for (let i = 0; i < d.length; i += 4 * 97) if (d[i]! < 128) oscuros++;
    return { ancho: l.getBoundingClientRect().width, oscuros };
  });
  expect(pintada.oscuros).toBeGreaterThan(50);
  expect(pintada.ancho).toBeLessThanOrEqual(w);
  /* Zoom: «+» la hace más ancha. */
  await page.getByTestId("historial-hoja-acercar").click();
  await expect
    .poll(() => paginas.first().evaluate((c) => c.getBoundingClientRect().width))
    .toBeGreaterThan(pintada.ancho);
  await page.getByRole("button", { name: "Ajustar al ancho" }).click();
  if (dir) await page.screenshot({ path: `${dir}/hist24-${w}-4-hoja.png` });
  await page.getByTestId("historial-hoja-cerrar").click();
  await expect(pdf).toHaveCount(0);
});
