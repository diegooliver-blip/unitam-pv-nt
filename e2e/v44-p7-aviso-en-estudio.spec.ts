import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  sinCompuertaPorOmision,
  tocarPunto,
  personalizarDelCarrito,
} from "./entrar";

/* v44 · P7 · AVISOS POR PRENDA EN EL ESTUDIO.
 *
 * La característica de prueba se INYECTA por la API (page.route sobre
 * `GET /api/caracteristicas-de-prenda`), nunca en el JSON del repo: un detalle
 * REAL que cubre todo el frente de la playera PLCSTPCJ6341C (escala medida).
 *  1 · importante + REAL → «AVISO», zona resaltada, «Ya se lo dije al cliente»
 *      guarda quién y cuándo en el borrador del pedido.
 *  2 · impide + REAL → no deja seguir («Generar» apagado), sin confirmar, con
 *      alternativas; mover a una alternativa quita el aviso.
 *  3 · PROPUESTO → aviso ligero «sin validar», sin bloqueo ni confirmación.
 * Corre con `npx playwright test -c e2e/v44-estudio.config.ts v44-p7`. */

const SKU = "PLCSTPCJ6341C";
const TODO_EL_FRENTE = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

function publicar(page: Page, c: Record<string, unknown>) {
  return page.route("**/api/caracteristicas-de-prenda**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        version: 7,
        almacen: "prueba",
        publicadas: [
          {
            id: "prueba-v44-p7",
            modelo: SKU,
            vista: "Frente",
            poligono: TODO_EL_FRENTE,
            quien: "PRUEBA E2E",
            cuando: "2026-11-30",
            version: 7,
            publicadoPor: "prueba e2e",
            publicadoEn: "2026-11-30T12:00:00.000Z",
            ...c,
          },
        ],
      }),
    }),
  );
}

const logo = {
  modo: "imagen",
  logo: "LN00001",
  logoNombre: "LOGO LN00001",
  arteDelCliente: false,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: {
    texto: "",
    fuente: "Normal",
    colorHex: "#081D3E",
    altoLetraCm: 1.2,
    hiloClave: null,
    tipoLetra: null,
  },
  generado: false,
  sinPosicion: true,
  arte: {
    anchoCm: 8,
    altoCm: 6,
    medidaFijada: true,
    medidaSugerida: false,
    posicionAjuste: "0803Q6",
  },
};

async function alEstudioConLogoEnElPecho(page: Page) {
  await cruzarElMarcado(page);
  await clienteNuevo(page, "CLIENTE AVISOS");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU);
  await page.evaluate((l) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803Q6": l };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, logo);
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  /* Un solo «Personalizar logotipo» en la hoja del pedido (1-dic). */
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
  await tocarPunto(page, "Pecho izquierdo");
}

const zona = (page: Page) => page.getByTestId("zona-de-avisos");

test.beforeEach(() => test.slow());

test("importante y REAL: AVISO, zona resaltada y «Ya se lo dije al cliente» queda en el pedido", async ({
  page,
}) => {
  await publicar(page, {
    tipo: "doblez",
    estado: "REAL",
    severidad: "importante",
    mensaje: {
      colaboradora: "El bordado queda sobre un doblez.",
      cliente: "El bordado queda sobre un doblez de la tela.",
    },
  });
  await alEstudioConLogoEnElPecho(page);
  await expect(zona(page)).toBeVisible();
  await expect(zona(page)).toContainText("AVISO");
  await expect(zona(page)).toHaveAttribute("data-severidad", "importante");
  await expect(page.getByTestId("aviso-zona-resaltada")).toHaveCount(1);
  await page.getByTestId("aviso-ya-se-lo-dije").click();
  const leer = () =>
    page.evaluate(() => {
      const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}");
      return (b.avisosConfirmados ?? []) as {
        confirmacion: { quien: string; cuando: string };
      }[];
    });
  /* El borrador se guarda un momento después del toque. */
  await expect.poll(async () => (await leer()).length).toBe(1);
  const conf = await leer();
  console.log("[P7] confirmados", JSON.stringify(conf));
  expect(conf.length).toBe(1);
  expect(conf[0].confirmacion.quien).toMatch(/\S/);
  expect(conf[0].confirmacion.cuando).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  await expect(page.getByTestId("aviso-ya-se-lo-dije")).toHaveCount(0);
});

test("impide y REAL: no deja seguir y ofrece alternativas", async ({ page }) => {
  await publicar(page, {
    tipo: "cierre",
    estado: "REAL",
    severidad: "impide",
    mensaje: { colaboradora: "Ahí va el cierre: no se puede bordar.", cliente: null },
  });
  await alEstudioConLogoEnElPecho(page);
  await expect(zona(page)).toHaveAttribute("data-bloquea", "si");
  await expect(page.getByTestId("aviso-ya-se-lo-dije")).toHaveCount(0);
  await expect(page.getByTestId("generar-bordado")).toBeDisabled();
  const alt = page.getByTestId("aviso-alternativa-posicion");
  expect(await alt.count()).toBeGreaterThan(0);
  await alt.first().click();
  await expect(zona(page)).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByTestId("generar-bordado")).toBeEnabled();
});

test("PROPUESTO: aviso ligero «sin validar», sin bloqueo", async ({ page }) => {
  await publicar(page, { tipo: "cierre", estado: "PROPUESTO", severidad: "impide" });
  await alEstudioConLogoEnElPecho(page);
  await expect(zona(page)).toBeVisible();
  await expect(zona(page)).toHaveAttribute("data-propuesto", "si");
  await expect(zona(page)).toContainText("sin validar");
  await expect(zona(page)).not.toHaveAttribute("data-bloquea", "si");
  await expect(page.getByTestId("aviso-ya-se-lo-dije")).toHaveCount(0);
  await expect(page.getByTestId("generar-bordado")).toBeEnabled();
});
