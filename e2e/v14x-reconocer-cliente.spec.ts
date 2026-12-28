import { expect, test, type Page } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* Como v123: la búsqueda sólo llama al bridge en la compilación con bridge simulado.
 *   E2E_BRIDGE_SIMULADO=1 npm run build ; vite preview --port 8094
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v14x REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts */
test.skip(!process.env["E2E_BRIDGE_SIMULADO"], "necesita la compilación con bridge simulado");

/* RECONOCER AL CLIENTE (Diego, 2026-12-28): «quiero que se agregue dónde fue
 * registrado el cliente, el nombre de la sucursal; también, al encontrar al
 * cliente, que jale más información: información fiscal tipo código postal,
 * direcciones registradas, etc.».
 *
 * El bridge se simula con datos OBVIAMENTE ficticios: ningún cliente real. Se
 * revisa en las dos pantallas de la vara (tablet 1080×810 y PC 1536×730) que
 * el chip de la sucursal salga en el resultado, que la tarjeta traiga sucursal,
 * RFC, C.P. fiscal, régimen y direcciones, que lo que falta se diga, y que
 * «Sí, son sus datos» quede a la vista sin desplazar. */

const al = new Date().toISOString();
const CLIENTE = {
  clave: "FICTICIO01",
  nombre: "CLIENTE DE EJEMPLO SA DE CV",
  rfc: null,
  prioridad: null,
  listaPreferida: null,
  tipo: "Menudeo",
  sucursalAlta: { clave: "SUCEJEMPLO", nombre: "SUCURSAL DE EJEMPLO" },
};
const SIN_SUCURSAL = {
  ...CLIENTE,
  clave: "FICTICIO02",
  nombre: "CLIENTE DE EJEMPLO DOS",
  sucursalAlta: null,
};
const FICHA = {
  ...CLIENTE,
  rfc: "XAXX010101000",
  distribuidor: false,
  mayoreo: false,
  distribuidorED: false,
  regimen: "601",
  usoCfdi: "G03",
  contacto: null,
  plazo: "CONTADO",
  agente: null,
  hold: false,
  sucursal: null,
  correo: "ejemplo@ejemplo.invalid",
  telefono: null,
  direccion: null,
  fechaAlta: "2019-03-07",
  codigoPostalFiscal: "00000",
  domicilios: [
    {
      alias: "PRINCIPAL",
      calle: "CALLE FICTICIA 123",
      colonia: "CENTRO",
      municipio: "",
      ciudad: "CIUDAD DE EJEMPLO",
      estado: "ESTADO DE EJEMPLO",
      codigoPostal: "00000",
      sucursal: "SUCEJEMPLO",
      sucursalNombre: "SUCURSAL DE EJEMPLO",
    },
    {
      alias: "BODEGA",
      calle: "AVENIDA FICTICIA 456",
      colonia: "INDUSTRIAL",
      municipio: "",
      ciudad: "CIUDAD DE EJEMPLO",
      estado: "ESTADO DE EJEMPLO",
      codigoPostal: "00001",
      sucursal: null,
      sucursalNombre: null,
    },
  ],
  masDomicilios: false,
};

/* El bridge de las pruebas (puerto 8799 o el proxy /api/puente), como v123:
 * sin `/erp/health` sana la tablet da al ERP por caído y busca en la copia. */
const BRIDGE = (u: URL) => u.port === "8799" || u.pathname.startsWith("/api/puente/");
async function simularBridge(page: Page) {
  await page.route(BRIDGE, async (r) => {
    const p = new URL(r.request().url()).pathname.replace(/^\/api\/puente/, "");
    if (p === "/erp/health")
      return r.fulfill({
        json: {
          datos: {
            ok: true,
            sql: true,
            version: null,
            latenciaMs: 5,
            desdeSnapshot: false,
            revisado: al,
            aviso: null,
          },
          origen: "vivo",
          al,
        },
      });
    if (p === "/erp/clientes")
      return r.fulfill({ json: { datos: [CLIENTE, SIN_SUCURSAL], origen: "vivo", al } });
    if (p.startsWith("/erp/cliente/FICTICIO01"))
      return r.fulfill({ json: { datos: FICHA, origen: "vivo", al } });
    return r.fulfill({ status: 404, json: { error: "sin simular" } });
  });
}

for (const vista of [
  { width: 1080, height: 810 },
  { width: 1536, height: 730 },
]) {
  test(`reconocer al cliente a ${vista.width}×${vista.height}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize(vista);
    await simularBridge(page);
    await entrar(page);
    await elegirCamino(page, "registrado");
    await page.getByPlaceholder(/nombre, empresa/i).fill("ejemplo");

    /* El resultado dice dónde se registró; el que no la trae, lo dice. */
    const primero = page.getByRole("button", { name: /cliente de ejemplo sa/i });
    await expect(primero.locator('[data-tipo="sucursal"]')).toHaveText(
      /registrado en sucursal de ejemplo/i,
    );
    await expect(
      page
        .getByRole("button", { name: /cliente de ejemplo dos/i })
        .locator('[data-tipo="sucursal"]'),
    ).toHaveText(/sin dato en el erp/i);

    await primero.click();
    const reconoce = page.getByTestId("reconocer-cliente");
    await expect(reconoce).toContainText(/sucursal de ejemplo · desde 7 mar 2019/i);
    await expect(reconoce).toContainText("XAXX010101000");
    await expect(reconoce).toContainText("00000");
    await expect(reconoce).toContainText(/601 · general de ley personas morales/i);
    const domicilios = page.getByTestId("domicilios-del-cliente");
    await expect(domicilios).toContainText(/calle ficticia 123/i);
    await expect(domicilios).not.toContainText(/avenida ficticia/i);
    await domicilios.getByText(/ver la otra dirección/i).click();
    await expect(domicilios).toContainText(/avenida ficticia 456/i);

    /* El botón de seguir, a la vista sin desplazar. */
    const seguir = page.getByRole("button", { name: /sí, son sus datos/i });
    await domicilios.getByText(/ver la otra dirección/i).click(); // se vuelve a cerrar
    await page.evaluate(() => window.scrollTo(0, 0));
    const caja = await seguir.boundingBox();
    expect(caja && caja.y + caja.height <= vista.height).toBeTruthy();
    await page.screenshot({
      path: `test-results/v14x-reconocer-cliente-${vista.width}.png`,
    });
  });
}
