import { expect, test, type Page } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* v44 · P1 «LO QUE SUELE COMPRAR» (Diego, 2026-11-30: «mostrar de manera
 * automática, en el catálogo, las prendas que ESE cliente en específico suele
 * comprar»).
 *
 * Bridge SIMULADO con `page.route` (como v74/v91): `/erp/clientes`,
 * `/erp/cliente/:clave`, `/erp/cliente/:clave/prendas` y `/pedidos`. El
 * cliente se elige por el camino real «Ya es cliente» → buscar → tocarlo →
 * «Sí, son sus datos». Datos ficticios: clientes ZZHAB0000A/B/C, folios PB 7xxxx.
 * Necesita la app en modo `directo` contra 127.0.0.1:8799 (dev o build):
 *   VITE_ERP_BRIDGE_URL=http://127.0.0.1:8799 VITE_ERP_MODO=directo
 * y E2E_BRIDGE_SIMULADO=1; sin eso se salta. */

const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
const POLO = "PLCSTPCJ6310C"; // polo azul marino (con foto y precio en MENUDEO)
const CAMISA = "CACSMC0A2203C";

type Cliente = { clave: string; nombre: string };
const A: Cliente = { clave: "ZZHAB0000A", nombre: "ZZ HABITUAL ALFA" };
const B: Cliente = { clave: "ZZHAB0000B", nombre: "ZZ HABITUAL BETA" };
const C: Cliente = { clave: "ZZHAB0000C", nombre: "ZZ HABITUAL NUEVO" };

const dias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const renglon = (modelo: string, talla: string, compras: [string, number, number][]) => ({
  modelo,
  talla,
  piezas: compras.reduce((a, c) => a + c[2], 0),
  pedidos: compras.length,
  ultimaFecha: dias(Math.min(...compras.map((c) => c[1]))),
  compras: compras.map(([pedido, d, piezas]) => ({ pedido, fecha: dias(d), piezas })),
});
/* A: la MISMA polo en 3 pedidos; una camisa en 1 pedido de muchas piezas. */
const PRENDAS: Record<string, unknown[]> = {
  [A.clave]: [
    renglon(POLO, "0M", [
      ["PB70001", 20, 2],
      ["PB70002", 60, 2],
      ["PB70003", 95, 2],
    ]),
    renglon(POLO, "XL", [["PB70001", 20, 1]]),
    renglon(CAMISA, "0M", [["PB70004", 10, 40]]),
  ],
  /* B: sólo la camisa. */
  [B.clave]: [renglon(CAMISA, "0L", [["PB71001", 30, 3]])],
  /* C: cliente nuevo, sin compras. */
  [C.clave]: [],
};

const sobre = (datos: unknown) =>
  JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() });
const filaCliente = (c: Cliente) => ({
  clave: c.clave,
  nombre: c.nombre,
  rfc: null,
  prioridad: null,
  listaPreferida: null,
  tipo: "Menudeo",
});
const ficha = (c: Cliente) => ({
  ...filaCliente(c),
  distribuidor: false,
  mayoreo: false,
  distribuidorED: null,
  regimen: null,
  usoCfdi: null,
  contacto: null,
  plazo: null,
  agente: null,
  hold: false,
  sucursal: null,
  correo: null,
  telefono: null,
  direccion: null,
});

async function bridgeSimulado(page: Page, retrasoMs: Record<string, number> = {}) {
  const pedidas: string[] = [];
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    u.pathname = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string) =>
      r.fulfill({ status: 200, contentType: "application/json", body: b });
    const p = u.pathname;
    if (p === "/erp/health")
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
    if (p === "/erp/clientes") {
      const q = (u.searchParams.get("q") ?? "").toUpperCase();
      return json(sobre([A, B, C].filter((c) => q && c.nombre.includes(q)).map(filaCliente)));
    }
    const m = /^\/erp\/cliente\/([^/]+)(\/[a-z]+)?$/.exec(p);
    const cli = m && [A, B, C].find((c) => c.clave === decodeURIComponent(m[1]!));
    if (cli && !m![2]) return json(sobre(ficha(cli)));
    if (cli && m![2] === "/pedidos") return json(sobre([]));
    if (cli && m![2] === "/prendas") {
      pedidas.push(cli.clave);
      const espera = retrasoMs[cli.clave] ?? 0;
      if (espera) await new Promise((ok) => setTimeout(ok, espera));
      return json(sobre(PRENDAS[cli.clave] ?? []));
    }
    return r.abort("connectionrefused");
  });
  return pedidas;
}

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/** Paso 1 por el camino real: busca, toca al cliente y entra al catálogo. */
async function elegirCliente(page: Page, c: Cliente) {
  const campo = page.getByPlaceholder("Nombre, empresa o escuela");
  await campo.fill(c.nombre);
  await page.getByRole("button", { name: new RegExp(c.nombre.split(" ").pop()!, "i") }).click();
  const seguir = page.getByRole("button", { name: /Sí, son sus datos/i });
  await expect(seguir).toBeEnabled({ timeout: 15_000 });
  await seguir.click();
  await expect(buscador(page)).toBeVisible({ timeout: 20_000 });
}

test.beforeEach(() => test.slow());
test.skip(
  !process.env["E2E_BRIDGE_SIMULADO"],
  "app en modo directo contra 127.0.0.1:8799: E2E_BRIDGE_SIMULADO=1",
);

test("cliente con 3 pedidos de la misma polo: sale PRIMERO, con su razón y su color", async ({
  page,
}) => {
  await bridgeSimulado(page);
  await entrar(page);
  await elegirCamino(page, "registrado");
  await elegirCliente(page, A);

  const seccion = page.getByTestId("habituales");
  await expect(seccion).toBeVisible({ timeout: 15_000 });
  const tarjetas = page.getByTestId("tarjeta-habitual");
  await expect(tarjetas.first()).toHaveAttribute("data-sku", POLO);
  await expect(tarjetas.first().getByTestId("marca-lo-compra")).toHaveText("Lo compra seguido");
  await expect(tarjetas.first().getByTestId("razon-habitual")).toContainText("3 pedidos");
  await expect(tarjetas.first().getByTestId("razon-habitual")).toContainText("0M a XL");
  await expect(tarjetas.nth(1)).toHaveAttribute("data-sku", CAMISA);
  await expect(tarjetas.nth(1).getByTestId("marca-lo-compra")).toHaveText("Compró la última vez");
  const dir = process.env["V44_CAPTURAS"];
  const w = page.viewportSize()!.width;
  if (dir) await page.screenshot({ path: `${dir}/v44-${w}-1-seccion.png` });

  /* Tocar abre la ficha con el color habitual PROPUESTO y editable; sin cantidades. */
  await tarjetas.first().click();
  const colores = page.getByTestId("ficha-colores");
  await expect(colores).toBeVisible();
  if (dir) await page.screenshot({ path: `${dir}/v44-${w}-2-ficha.png` });
  await expect(colores.locator(`[data-sku="${POLO}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/Cantidad exacta talla/i)).toHaveCount(0);
  const otro = colores.getByTestId("ficha-color").nth(1);
  const skuOtro = await otro.getAttribute("data-sku");
  await otro.click();
  await expect(colores.locator(`[data-sku="${skuOtro}"]`)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Cerrar" }).first().click();

  /* Al buscar: la sección se oculta y la habitual lleva «Lo compra». */
  await buscador(page).fill("polo");
  await expect(page.getByTestId("habituales")).toHaveCount(0);
  const enRejilla = page.locator(`[data-testid="tarjeta-prenda"][data-sku="${POLO}"]`);
  await expect(enRejilla.getByTestId("marca-lo-compra")).toHaveText("Lo compra");
});

test("cliente nuevo (sin compras): la sección no existe", async ({ page }) => {
  const pedidas = await bridgeSimulado(page);
  await entrar(page);
  await elegirCamino(page, "registrado");
  await elegirCliente(page, C);
  await expect.poll(() => pedidas.includes(C.clave), { timeout: 15_000 }).toBe(true);
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible({ timeout: 15_000 });
  for (const id of ["habituales", "habituales-esqueleto", "habituales-chip"])
    await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(page.getByText("Lo que suele comprar")).toHaveCount(0);
});

test("cliente A y luego B: de A no queda nada", async ({ page }) => {
  const pedidas = await bridgeSimulado(page, { [B.clave]: 1500 });
  await entrar(page);
  await elegirCamino(page, "registrado");
  await elegirCliente(page, A);
  await expect(page.getByTestId("tarjeta-habitual").first()).toHaveAttribute("data-sku", POLO, {
    timeout: 15_000,
  });

  /* Vuelve al paso 1, suelta a A y elige a B (B tarda 1.5 s en contestar). */
  await page.getByRole("button", { name: /^Atrás$/ }).click();
  await page.getByRole("button", { name: "Borrar y buscar otro cliente" }).click();
  await elegirCliente(page, B);

  /* Mientras B carga: ni una tarjeta de A. */
  await expect(page.locator(`[data-testid="tarjeta-habitual"][data-sku="${POLO}"]`)).toHaveCount(0);
  /* Cuando B contesta: lo de B y nada de A. */
  await expect
    .poll(() => pedidas.filter((c) => c === B.clave).length, { timeout: 15_000 })
    .toBeGreaterThan(0);
  const tarjetas = page.getByTestId("tarjeta-habitual");
  await expect(tarjetas.first()).toHaveAttribute("data-sku", CAMISA, { timeout: 15_000 });
  await expect(tarjetas).toHaveCount(1);
  await expect(page.locator(`[data-sku="${POLO}"][data-testid="tarjeta-habitual"]`)).toHaveCount(0);
});
