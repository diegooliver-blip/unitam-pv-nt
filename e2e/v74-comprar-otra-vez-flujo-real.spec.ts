import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* v74 · «COMPRAR OTRA VEZ» POR EL FLUJO REAL (Diego, 2026-11-13).
 *
 * «Cuando se selecciona comprar otra vez y jala la información de los
 * logotipos, esos se deshabilitan para el tamaño y dimensiones, pero necesito
 * que sí se pueda editar la prenda y quitar y agregar logos.»
 *
 * v73 sembraba el borrador a mano; aquí la copia sale de la lista de compras
 * del cliente, tocando el botón, con el bridge SIMULADO por `page.route`
 * (`/erp/cliente/:clave/pedidos` y `/erp/pedido/:serie/:folio`). Datos
 * ficticios: cliente ZZPRUEBA01, folio PB 90001, logotipos LN00001/LN00002.
 *
 * Necesita un build en modo `directo` contra un bridge que no existe
 * (VITE_ERP_BRIDGE_URL=http://127.0.0.1:8799): sin esa variable se salta. */

/* El bridge local (127.0.0.1:8799) y el puente del mismo origen (/api/puente):
 * la tablet elige uno por sesión (ruta-al-bridge.ts); se simulan los dos. */
const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
const CLAVE = "ZZPRUEBA01";

const compra = {
  serie: "PB",
  folio: "90001",
  sucursal: "PRUEBAS",
  fecha: "2026-10-01T10:00:00.000Z",
  total: 1000,
  status: "1",
  estatus: "Surtido",
  piezas: 2,
  modelos: ["CACSML0A2238C"],
};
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
const pedido = {
  ...compra,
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
};
const sobre = (datos: unknown) =>
  JSON.stringify({ datos, origen: "vivo", al: new Date().toISOString() });

async function bridgeSimulado(page: Page) {
  page.on("console", (m) => {
    if (m.text().includes("[erp]")) console.log("consola:", m.text());
  });
  page.on("request", (q) => {
    if (/8799|api\/puente/.test(q.url())) console.log("pide:", q.url());
  });
  await page.route(BRIDGE, async (r) => {
    const u = new URL(r.request().url());
    u.pathname = u.pathname.replace(/^\/api\/puente/, "");
    const json = (b: string, status = 200) =>
      r.fulfill({ status, contentType: "application/json", body: b });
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
    if (u.pathname === `/erp/cliente/${CLAVE}/pedidos`) return json(sobre([compra]));
    if (u.pathname === "/erp/pedido/PB/90001") return json(sobre(pedido));
    return r.abort("connectionrefused");
  });
}

const partidas = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}").partidas as {
        renglones: {
          cantidad: number;
          elecciones: Record<string, { recodificar?: { deCompra?: unknown }; generado?: boolean }>;
        }[];
      }[],
  );
const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");

test.beforeEach(() => test.slow());
test.skip(
  !process.env["E2E_BRIDGE_SIMULADO"],
  "build en modo directo contra 127.0.0.1:8799: E2E_BRIDGE_SIMULADO=1 con pw-…-erp.config",
);

test("comprar otra vez por el botón: el copiado se quita, el que queda conserva su tamaño bloqueado en pantalla", async ({
  page,
}) => {
  await bridgeSimulado(page);
  await clienteNuevo(page, "CLIENTE COMPRA OTRA VEZ");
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
  const dir = process.env["CAPTURAS_DIR"];

  /* 1 · La compra sale del HISTORIAL DE PEDIDOS (24-nov: las cajas «último
   * pedido / últimos pedidos» del catálogo se quitaron; el botón flotante
   * despliega la lista total y cada pedido trae «Comprar otra vez»). */
  await page.getByTestId("historial-abrir").click();
  const fila = page.getByTestId("historial-pedido").first();
  await expect(fila).toBeVisible({ timeout: 20_000 });
  await fila.locator("button").first().click();
  await page.getByTestId("historial-comprar-otra-vez").click();
  /* Carrito vacío: «Copiar N prenda(s)»; con carrito, «Agregar» (repetir-agregar). */
  await page
    .getByRole("button", { name: /^Copiar \d+ prendas?$/ })
    .or(page.getByTestId("repetir-agregar"))
    .first()
    .click();
  await expect.poll(async () => (await partidas(page)).length, { timeout: 10_000 }).toBe(1);
  const copia = (await partidas(page))[0]!.renglones[0]!;
  expect(Object.keys(copia.elecciones).length).toBe(2);
  for (const e of Object.values(copia.elecciones)) {
    expect(e.recodificar?.deCompra).toBeTruthy();
    expect(e.generado).toBe(false);
  }
  if (dir) await page.screenshot({ path: `${dir}/v74-copiado.png` });

  /* 2 · Al estudio (el panel del historial se cierra si sigue abierto). */
  const cerrarHistorial = page.getByTestId("historial-cerrar");
  if (await cerrarHistorial.isVisible()) await cerrarHistorial.click();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  /* Con bordado copiado, «Continuar» abre el estudio (4.x), no el cierre. */
  await expect.poll(() => paso(page), { timeout: 20_000 }).toMatch(/^(4\.\d|5\.\d)$/);
  for (let i = 0; i < 4 && !/^4\.1$/.test(await paso(page)); i++) {
    await page.getByTitle("Regresar un paso").click();
    await page.waitForTimeout(400);
  }

  /* 3 · Se quita uno de los copiados de su posición. */
  await page.getByTestId("quitar-de-la-posicion").click();
  await expect
    .poll(async () => Object.keys((await partidas(page))[0]!.renglones[0]!.elecciones).length, {
      timeout: 10_000,
    })
    .toBe(1);
  if (dir) await page.screenshot({ path: `${dir}/v74-quitado.png` });

  /* 4 · El que queda sigue de compra y sin generar. */
  const resto = Object.values((await partidas(page))[0]!.renglones[0]!.elecciones);
  expect(resto[0]!.recodificar?.deCompra).toBeTruthy();
  expect(resto[0]!.generado).toBe(false);

  /* 5 · EN PANTALLA, en «Tamaño y ajustes»: medida fija y tamaño bloqueado. */
  const siguiente = page.getByTestId("siguiente-al-tamano");
  if (await siguiente.isVisible()) await siguiente.click();
  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("chip-medida-fija").first()).toBeVisible({ timeout: 10_000 });
  const segmentos = page.getByTestId("tamano-segmento");
  expect(await segmentos.count()).toBeGreaterThan(0);
  for (const s of await segmentos.all()) await expect(s).toBeDisabled();
  if (dir) await page.screenshot({ path: `${dir}/v74-tamano-bloqueado.png` });

  /* PENDIENTE (2026-11-13): quitar desde el menú del logotipo sobre la prenda
   * (clic derecho → «Quitar de…») dejó 1 elección en el borrador; falta ver si
   * `posicion-enfocada-en-la-prenda` es la del copiado. Agregar un logo nuevo,
   * cambiar talla/cantidad y quitar la partida tampoco están aquí aún. */
});
