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
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v123-cliente REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * Cliente ficticio con la FORMA del contrato: se mide la pantalla, no el ERP.
 * ESCRITA SIN CORRER el 2026-12-21 (había una regresión en curso): la primera
 * corrida puede pedir ajustar selectores del catálogo o del cobro. */
const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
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
const SKU = process.env["V123_SKU"] ?? "CACSML0A2238C34";

type Mandado = { clienteNuevo?: { idcliente?: string; nombre?: string; tel1?: string } };

async function conBridge(page: Page, mandados: Mandado[]) {
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    const p = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string, status = 200) =>
      r.fulfill({ status, contentType: "application/json", body: b });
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
  await page
    .getByRole("button", { name: /pagar ahora|revisar y cerrar/i })
    .first()
    .click();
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
  await page
    .getByRole("button", { name: /pagar ahora|revisar y cerrar/i })
    .first()
    .click();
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
