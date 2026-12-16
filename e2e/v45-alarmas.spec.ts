import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  elegirCamino,
  entrar,
  personalizarDelCarrito,
  firmarElBordado,
  irAlCierre,
  sinCompuertaPorOmision,
  tocarPunto,
} from "./entrar";

/* v45 · EL SISTEMA DE ALARMAS (Diego, 2026-11-30: «cuando el sistema
 * identifique una restricción, que me dé el tip para resolverlo, que me diga
 * qué está pasando y que me deje dar click en la alarma para que me mande
 * hacia el lugar específico donde se arregla»).
 *
 * Cada restricción que se puede provocar sin ERP: se provoca, se lee qué pasa
 * y el tip, se toca «Ir a arreglarlo», se comprueba que llega al CONTROL
 * exacto (enfocado, `data-alarma-llego`), se resuelve y la alarma se va sola.
 * Inventario: docs/alarmas-inventario.md. */

test.beforeEach(() => test.slow());

const campana = (page: Page) => page.getByTestId("campana-de-alertas");
const panel = (page: Page) => page.getByTestId("panel-de-alertas");

/** La tarjeta dice qué pasa, da el tip y su «Ir a arreglarlo» mide ≥ 44 px. */
async function tarjetaCompleta(tarjeta: Locator, quePasa: RegExp, tip: RegExp) {
  await expect(tarjeta.getByTestId("alarma-que-pasa")).toContainText(quePasa);
  await expect(tarjeta.getByTestId("alarma-tip")).toContainText(tip);
  const ir = tarjeta.getByTestId("ir-a-arreglarlo");
  await expect(ir).toHaveText(/Ir a arreglarlo/);
  expect((await ir.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

/** Llegó al control: marcado, visible y con el foco adentro. */
async function llegoA(page: Page, testid: string) {
  /* Varios testid separados por «|»: llega al primero que esté a la vista. */
  const control = page
    .locator(
      testid
        .split("|")
        .map((t) => `[data-testid="${t}"][data-alarma-llego="si"]`)
        .join(", "),
    )
    .first();
  await expect(control).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(() =>
      control.evaluate(
        (el) => el === document.activeElement || el.contains(document.activeElement),
      ),
    )
    .toBe(true);
}

async function alertaDeLaCampana(page: Page, etiqueta: RegExp): Promise<Locator> {
  await campana(page).click();
  await expect(panel(page)).toBeVisible();
  const a = panel(page).getByTestId("alerta").filter({ hasText: etiqueta }).first();
  await expect(a).toBeVisible();
  return a;
}

async function sinAlertaEnLaCampana(page: Page, etiqueta: RegExp) {
  if ((await panel(page).count()) === 0) await campana(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByTestId("alerta").filter({ hasText: etiqueta })).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar alertas" }).click();
}

/* ── El borrador sembrado: una playera con un logotipo del catálogo ─────── */
const SKU = "PLCSTPCJ6301C";
const logo = (sinPosicion: boolean) => ({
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
  sinPosicion,
  arte: {
    anchoCm: 8,
    altoCm: 6,
    medidaFijada: true,
    medidaSugerida: false,
    posicionAjuste: "0803Q6",
  },
});

async function conLogoSembrado(page: Page, cliente: string, sinPosicion: boolean) {
  await cruzarElMarcado(page);
  await clienteNuevo(page, cliente);
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU);
  await page.evaluate((l) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803Q6": l };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, logo(sinPosicion));
  await page.reload();
}

test("CLIENTE sin nombre: qué pasa + tip, lleva al campo del nombre y se va al escribirlo", async ({
  page,
}) => {
  await entrar(page);
  await elegirCamino(page, "nuevo");
  const a = await alertaDeLaCampana(page, /Cliente/);
  await tarjetaCompleta(a, /Falta capturar a quién/, /Escribe el nombre del cliente/);
  await a.getByTestId("ir-a-arreglarlo").click();
  await llegoA(page, "cliente-nombre");
  await expect(page.getByTestId("cliente-nombre")).toBeFocused();
  await page.getByTestId("cliente-nombre").fill("CLIENTE ALARMAS");
  await sinAlertaEnLaCampana(page, /^Cliente/);
});

test("PEDIDO VACÍO: lleva al buscador del catálogo y se va al agregar una prenda", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE VACIO");
  await sinCompuertaPorOmision(page);
  const a = await alertaDeLaCampana(page, /Prendas/);
  await tarjetaCompleta(a, /vacío/, /Agrega al menos una prenda/);
  await a.getByTestId("ir-a-arreglarlo").click();
  await llegoA(page, "buscador-de-prendas");
  await alCarrito(page, SKU);
  await expect(campana(page)).toBeVisible();
  await campana(page).click();
  await expect(
    panel(page)
      .getByTestId("alerta")
      .filter({ hasText: /El pedido está vacío/ }),
  ).toHaveCount(0);
});

test("LOGOTIPO SIN POSICIÓN: la campana lleva al estudio de ESA prenda y se va al colocarlo", async ({
  page,
}) => {
  await conLogoSembrado(page, "CLIENTE SIN POSICION", true);
  const a = await alertaDeLaCampana(page, /Dónde va el logotipo/);
  await tarjetaCompleta(a, /Falta elegir dónde va el logotipo/, /Elige dónde va el logotipo/);
  await a.getByTestId("ir-a-arreglarlo").click();
  /* Dentro de «Tamaño y ajustes» la tira no se pinta: llega a la fila visible. */
  await llegoA(page, "subpasos-del-estudio|pestanas-del-estudio");
  const siguiente = page.getByRole("button", { name: /Siguiente: dónde va/i });
  if (await siguiente.isVisible()) await siguiente.click();
  await tocarPunto(page, "Pecho izquierdo");
  await sinAlertaEnLaCampana(page, /Dónde va el logotipo/);
});

test("FIRMA pendiente en el cierre: «Ir a arreglarlo» enfoca la casilla y se va al firmar", async ({
  page,
}) => {
  await conLogoSembrado(page, "CLIENTE FIRMA", false);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await irAlCierre(page, "firma");
  const tarjeta = page
    .getByTestId("alarmas-de-la-firma")
    .getByTestId("alarma-del-cierre")
    .filter({ hasText: /firma de aprobación/ });
  await expect(tarjeta).toBeVisible();
  await tarjetaCompleta(tarjeta, /firma de aprobación/, /marque la casilla y firme/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await tarjeta.click();
  await llegoA(page, "consentimiento-casilla");
  await firmarElBordado(page);
  await expect(page.getByTestId("alarmas-de-la-firma")).toHaveCount(0);
});

test("RESTRICCIÓN que aplicó el sistema: dice qué ajustó, da tip y lleva a la prenda", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RESTRICCION");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU);
  const id = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    return b.partidas[0].id as string;
  });
  await page.evaluate((partidaId) => {
    const w = window as unknown as { __unitamNotificar: (n: unknown) => boolean };
    w.__unitamNotificar({
      tipo: "restriccion",
      texto: "Ajusté el logotipo a 8.5 × 2.6 cm para que quepa en el bastidor.",
      destino: { pantalla: "carrito", partidaId, control: "carrito-partida" },
    });
  }, id);
  await campana(page).click();
  const r = panel(page).getByTestId("restriccion").first();
  await tarjetaCompleta(r, /Ajusté el logotipo/, /Revisa el ajuste/);
  await r.getByTestId("ir-a-arreglarlo").click();
  await llegoA(page, "carrito-partida");
  await expect(
    page.locator(`[data-testid="carrito-partida"][data-alarma-llego="si"]`),
  ).toHaveAttribute("data-partida", id);
});

/* ── La zona de avisos del estudio (v44 P7): característica inyectada ───── */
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
            id: "prueba-v45",
            modelo: SKU,
            vista: "Frente",
            poligono: [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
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

async function alEstudioConLogoEnElPecho(page: Page) {
  await conLogoSembrado(page, "CLIENTE AVISOS", true);
  await page.getByTestId("ver-pedido-y-continuar").click();
  /* Sin botón por prenda desde el 30-nov (noche): el único del Pedido. */
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
  await tocarPunto(page, "Pecho izquierdo");
}

test("ZONA DE AVISOS importante: tip «díselo al cliente», lleva al botón y se va al confirmar", async ({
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
  const zona = page.getByTestId("zona-de-avisos");
  await expect(zona).toBeVisible();
  await expect(zona.getByTestId("aviso-mensaje")).toContainText(/doblez/);
  await expect(zona.getByTestId("alarma-tip")).toContainText(/Díselo al cliente/);
  await zona.getByTestId("ir-a-arreglarlo").click();
  await llegoA(page, "aviso-ya-se-lo-dije");
  await page.getByTestId("aviso-ya-se-lo-dije").click();
  await expect(page.getByTestId("zona-de-avisos")).toHaveCount(0, { timeout: 5000 });
});

test("ZONA DE AVISOS impide: tip «muévelo», lleva a las alternativas y se va al mover", async ({
  page,
}) => {
  await publicar(page, {
    tipo: "cierre",
    estado: "REAL",
    severidad: "impide",
    mensaje: { colaboradora: "Ahí va el cierre: no se puede bordar.", cliente: null },
  });
  await alEstudioConLogoEnElPecho(page);
  const zona = page.getByTestId("zona-de-avisos");
  await expect(zona).toHaveAttribute("data-bloquea", "si");
  await expect(zona.getByTestId("alarma-tip")).toContainText(/Muévelo a otra posición/);
  await zona.getByTestId("ir-a-arreglarlo").click();
  await llegoA(page, "aviso-alternativas");
  await page.getByTestId("aviso-alternativa-posicion").first().click();
  await expect(page.getByTestId("zona-de-avisos")).toHaveCount(0, { timeout: 5000 });
});
