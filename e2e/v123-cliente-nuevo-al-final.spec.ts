import { MENSAJE_ALTA_SIN_PERMISO } from "../bridge/requisitos-del-alta";
import { CABECERA_ESTADO_DEL_PUENTE } from "../src/lib/erp/puente-remoto";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  elegirCamino,
  encabezadoDelCierre,
  entrar,
  firmarYLevantar,
  TITULO_DEL_COMPROBANTE,
} from "./entrar";

/* v123 · CLIENTE NUEVO: NOMBRE AL FINAL Y PEDIDO QUE SÍ SE LEVANTA
 * (comentario 14 de la retroalimentación de sucursal, 2026-12-21).
 * Contra un build en modo directo con el bridge simulado, como v111:
 * (el servidor del build, con `AUTH_MODO=pruebas`, como en regresion-rapida):
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v123-cliente REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * Cliente ficticio con la FORMA del contrato: se mide la pantalla, no el ERP.
 * Escrita el 2026-12-21 y NUNCA corrida hasta el 2026-12-30: por eso nadie vio
 * que el camino no salía. Correrla en cada entrega. */
const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
/** Las cabeceras que ponen de verdad el bridge (CORS) y la puerta de Vercel. */
const CABECERAS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "*",
  [CABECERA_ESTADO_DEL_PUENTE]: "ok",
};
const sobre = (datos: unknown) =>
  JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() });
const EXISTENTE = {
  clave: "ZZC14ALFA",
  nombre: "ZZ CATORCE ALFA",
  rfc: null,
  prioridad: null,
  listaPreferida: null,
  tipo: "Menudeo",
};
const SKU = process.env["V123_SKU"] ?? "CACSML0A2238C";

type Mandado = { clienteNuevo?: { idcliente?: string; nombre?: string; tel1?: string } };

/** El camino de la colaboradora: «Ver pedido y continuar» → «Pagar ahora». */
async function aCerrar(page: Page) {
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByTestId("pagar-ahora").click();
}

async function conBridge(page: Page, mandados: Mandado[]) {
  /* Como en sucursal: el envío sale solo al levantar. Todo lo que escribe va
   * al bridge simulado de abajo; nada llega al ERP. */
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
  });
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    const p = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string, status = 200) =>
      r.fulfill({ status, contentType: "application/json", headers: CABECERAS, body: b });
    if (r.request().method() === "OPTIONS" || p === "/erp/ping") return json("{}");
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
      return json(sobre(EXISTENTE.nombre.startsWith(q.trim()) ? [EXISTENTE] : []));
    }
    if (p === "/erp/pedido-pv/revisar") return json(JSON.stringify({ ok: true, revisado: true }));
    if (p === "/erp/pedido-pv") {
      const cuerpo = r.request().postDataJSON() as Mandado;
      mandados.push(cuerpo);
      /* El bridge resuelve la clave libre y la devuelve: aquí, base + «-2». */
      return json(
        JSON.stringify({
          ok: true,
          repetido: false,
          serie: "PB",
          folio: 12345,
          folioLargo: "000000000012345",
          logos: [],
          ...(cuerpo.clienteNuevo
            ? { cliente: { clave: `${cuerpo.clienteNuevo.idcliente}-2`, alta: "real" } }
            : {}),
        }),
      );
    }
    return r.abort("connectionrefused");
  });
}

test.skip(!process.env["E2E_BRIDGE_SIMULADO"], "app en modo directo contra 127.0.0.1:8799");

test("cliente nuevo: catálogo directo, «¿A nombre de quién?» antes del resumen y el pedido se levanta", async ({
  page,
}) => {
  const mandados: Mandado[] = [];
  await conBridge(page, mandados);
  await entrar(page);
  await elegirCamino(page, "nuevo");

  /* 1 · Directo al catálogo: no se pide ningún dato antes. */
  await expect(page.getByTestId("cliente-nombre")).toHaveCount(0);
  await expect(page.getByTestId("a-nombre-de-quien")).toHaveCount(0);
  await alCarrito(page, SKU, 2);

  /* 2 · Al ir a cerrar, primero «¿A nombre de quién?», no el resumen. */
  await aCerrar(page);
  const pantalla = page.getByTestId("a-nombre-de-quien");
  await expect(pantalla).toBeVisible({ timeout: 20_000 });
  await expect(encabezadoDelCierre(page)).toHaveCount(0);
  await expect(pantalla.getByText(/clave/i)).toHaveCount(0);
  await expect(pantalla.getByText(/va el código postal de la sucursal/i)).toBeVisible();
  await expect(page.getByTestId("anq-comprobante")).toContainText(/venta de mostrador/i);

  /* Sin datos no pasa y dice qué falta. */
  await page.getByTestId("anq-seguir").click();
  await expect(page.getByTestId("anq-faltas")).toBeVisible();

  /* Objetivos táctiles ≥ 44 px. */
  for (const id of ["anq-nombre", "anq-telefono", "anq-seguir", "anq-con-factura"]) {
    const caja = await page.getByTestId(id).boundingBox();
    expect(caja?.height ?? 0, id).toBeGreaterThanOrEqual(44);
  }

  await page.getByTestId("anq-nombre").fill("Cliente Nuevo de la Catorce");
  await page.getByTestId("anq-telefono").fill("8331234567");
  await page.getByTestId("anq-seguir").click();

  /* 3 · El resumen, y el pedido se levanta con su alta. */
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  await firmarYLevantar(page);
  await expect(page.getByText(TITULO_DEL_COMPROBANTE).first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => mandados.length).toBeGreaterThan(0);
  const alta = mandados[0]?.clienteNuevo;
  expect(alta?.nombre).toBe("CLIENTE NUEVO DE LA CATORCE");
  expect(alta?.tel1).toBe("8331234567");
  expect(alta?.idcliente).toMatch(/^[A-Z0-9_-]{1,15}$/);
});

test("un nombre que ya existe en el ERP ofrece usar al cliente registrado", async ({ page }) => {
  const mandados: Mandado[] = [];
  await conBridge(page, mandados);
  await entrar(page);
  await elegirCamino(page, "nuevo");
  await alCarrito(page, SKU, 2);
  await aCerrar(page);
  await expect(page.getByTestId("a-nombre-de-quien")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("anq-nombre").fill("zz catorce alfa");
  const usar = page.getByTestId("anq-usar-registrado");
  await expect(usar).toContainText(EXISTENTE.nombre, { timeout: 15_000 });
  await usar.click();

  /* El pedido pasa a ese cliente y conserva las prendas: se ve el resumen. */
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(EXISTENTE.nombre).first()).toBeVisible();
  await firmarYLevantar(page);
  await expect.poll(() => mandados.length).toBeGreaterThan(0);
  expect(mandados[0]?.clienteNuevo).toBeUndefined();
});

/* 2026-12-30 · «haga lo que haga, no sirve»: el ERP no dejaba dar de alta (faltaba
 * permiso en SEGURIDAD..pvClienteSAT) y se sabía DESPUÉS de cobrar y firmar. */
test("si el ERP no puede dar de alta clientes, se dice antes de cobrar y no se manda nada", async ({
  page,
}) => {
  const mandados: Mandado[] = [];
  const revisados: Mandado[] = [];
  await conBridge(page, mandados);
  /* Por el PUENTE (Vercel fuera de la PC del ERP): ahí la revisión se saltaba. */
  await page.route(
    (u) => u.port === "8799",
    (r) => r.abort("connectionrefused"),
  );
  await page.route(
    (u) => BRIDGE(u) && u.pathname.endsWith("/erp/pedido-pv/revisar"),
    async (r) => {
      const cuerpo = r.request().postDataJSON() as Mandado;
      if (cuerpo.clienteNuevo) revisados.push(cuerpo);
      const error = {
        tipo: "cliente",
        mensaje: MENSAJE_ALTA_SIN_PERMISO,
        detalles: [
          "Para Sistemas: al usuario del bridge le falta DELETE en SEGURIDAD.dbo.pvClienteSAT",
        ],
      };
      await r.fulfill({
        status: cuerpo.clienteNuevo ? 503 : 200,
        contentType: "application/json",
        headers: CABECERAS,
        body: JSON.stringify(
          cuerpo.clienteNuevo ? { ok: false, error } : { ok: true, revisado: true },
        ),
      });
    },
  );
  await entrar(page);
  await elegirCamino(page, "nuevo");
  await alCarrito(page, SKU, 2);
  await aCerrar(page);
  await page.getByTestId("anq-nombre").fill("Cliente Nuevo de la Catorce");
  await page.getByTestId("anq-telefono").fill("8331234567");
  await page.getByTestId("anq-seguir").click();

  const aviso = page.getByTestId("revision-erp-rechazo").first();
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(aviso).toContainText("búscalo en «Ya es cliente»");
  await expect(aviso).toContainText("No cobres todavía");
  await expect(aviso).toContainText("SEGURIDAD.dbo.pvClienteSAT");
  await expect(aviso).not.toContainText(/quita o cambia/i);
  expect(revisados.length).toBeGreaterThan(0);
  expect(mandados).toHaveLength(0);
  await page.screenshot({ path: process.env["CAPTURA"] ?? "test-results/alta-sin-permiso.png" });
});
