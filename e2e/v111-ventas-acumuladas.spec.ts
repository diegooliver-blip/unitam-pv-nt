import { expect, test, type Page, type Route } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* v111 · «Ventas acumuladas» (Diego, 2026-12-09) a 1536×730 contra un build ya
 * levantado en modo directo contra 127.0.0.1:8799 (bridge simulado, como v44):
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v111-ventas REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * Cliente y cifras ficticios con la FORMA del contrato: se mide la pantalla,
 * no el ERP. */
const DIR = process.env["V111_DIR"] ?? "test-results/v111";
const MESES = [
  [2026, 12, 8872.41, 5, false],
  [2026, 11, 14623.41, 27, false],
  [2026, 10, 4947.43, 32, false],
  [2026, 9, 3416.51, 38, false],
  [2026, 8, 5378.67, 30, false],
  [2026, 7, 1111.95, 19, false],
  [2026, 6, 1053.38, 12, true],
] as const;

const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
const CLI = { clave: "ZZVTA0000A", nombre: "ZZ VENTAS ALFA" };
const sobre = (datos: unknown) =>
  JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() });
const fila = { ...CLI, rfc: null, prioridad: null, listaPreferida: null, tipo: "Menudeo" };
const ficha = {
  ...fila,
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
};

/** Bridge simulado (como v44); `ventas` contesta el recurso nuevo. */
async function identificar(page: Page, ventas: (r: Route) => Promise<void>) {
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    const p = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string) =>
      r.fulfill({ status: 200, contentType: "application/json", body: b });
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
    if (p === "/erp/clientes") return json(sobre([fila]));
    if (p.endsWith("/ventas-acumuladas")) return ventas(r);
    if (p === `/erp/cliente/${CLI.clave}`) return json(sobre(ficha));
    if (p.startsWith(`/erp/cliente/${CLI.clave}/`)) return json(sobre([]));
    return r.abort("connectionrefused");
  });
  await entrar(page);
  await elegirCamino(page, "registrado");
  await page.getByPlaceholder("Nombre, empresa o escuela").fill(CLI.nombre);
  await page.getByRole("button", { name: /ALFA/i }).click();
  await expect(page.getByTestId("ventas-acumuladas")).toBeVisible({ timeout: 20_000 });
}

test.skip(!process.env["E2E_BRIDGE_SIMULADO"], "app en modo directo contra 127.0.0.1:8799");

test("el botón abre la hoja con los 6 meses y cabe sin scroll", async ({ page }) => {
  let acumulado = 0;
  const meses = [...MESES]
    .reverse()
    .map(([anio, mes, monto, ventas, parcial]) => {
      acumulado = Math.round((acumulado + monto) * 100) / 100;
      return { anio, mes, monto, ventas, acumulado, parcial };
    })
    .reverse();
  await identificar(page, (r) =>
    r.fulfill({
      contentType: "application/json",
      body: sobre({
        alcance: "rfc",
        meses,
        total: acumulado,
        desde: "2026-06-09",
        al: "2026-12-09",
      }),
    }),
  );
  await page.screenshot({ path: `${DIR}/1-boton.png` });
  await page.getByTestId("ventas-acumuladas").click();
  const hoja = page.getByTestId("hoja-ventas-acumuladas");
  await expect(hoja.getByTestId("ventas-acumuladas-tabla")).toBeVisible();
  await expect(hoja.getByTestId("ventas-acumuladas-tabla").locator("tbody tr")).toHaveCount(7);
  await expect(hoja.getByTestId("ventas-acumuladas-referencia")).toBeVisible();
  await page.screenshot({ path: `${DIR}/2-hoja.png` });
  const caja = await hoja.boundingBox();
  expect(caja!.y).toBeGreaterThanOrEqual(0);
  expect(caja!.y + caja!.height).toBeLessThanOrEqual(730);
  const conScroll = await hoja.evaluate((n) =>
    [n, ...n.querySelectorAll("*")].some(
      (e) => e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY !== "visible",
    ),
  );
  expect(conScroll).toBe(false);
  await page.getByTestId("cerrar-ventas-acumuladas").click();
  await expect(hoja).toHaveCount(0);
});

test("si el ERP no contesta lo dice y deja reintentar", async ({ page }) => {
  await identificar(page, (r) =>
    r.fulfill({ status: 404, contentType: "application/json", body: "{}" }),
  );
  await page.getByTestId("ventas-acumuladas").click();
  await expect(page.getByTestId("ventas-acumuladas-falla")).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${DIR}/3-falla.png` });
});
