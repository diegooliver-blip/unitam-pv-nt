import { expect, test } from "@playwright/test";
import { abrirTalla, alCarrito, alTamanoEnLaPrenda, clienteNuevo, irAlCierre } from "./entrar";

const pasoDelFlujo = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");

/* v61 · LAS RESTRICCIONES LAS AJUSTA EL SISTEMA, NO DETIENEN (Diego, 2026-10-23:
 * «me bloquea hasta la opción TAMAÑO Y AJUSTES … y no me explica por qué»).
 * Con un logotipo de OTRA sucursal que todavía espera posición, la pestaña
 * «Tamaño y ajustes» abre (el sistema lo coloca solo y lo dice en una línea),
 * el tamaño se ve fijo con su motivo y «Generar» avanza a 4.3. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("logo de otra sucursal sin posición: Tamaño y ajustes abre y Generar avanza", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RESTRICCIONES");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* SÓLO LOS DE LA SUCURSAL POR OMISIÓN (Diego, 2026-12-14): los de otra
   * sucursal salen con el interruptor «Todas las sucursales» encendido. */
  {
    const todas = page.getByTestId("todas-las-sucursales");
    await expect(todas).toBeVisible();
    if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
    await expect(todas).toHaveAttribute("aria-checked", "true");
  }
  const vivo = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const estatico = page.getByTestId("etiqueta-otra-sucursal");
  await expect(vivo.first().or(estatico.first())).toBeVisible({ timeout: 20_000 });
  const primero =
    (await vivo.count()) > 0
      ? vivo.first()
      : page.locator('[data-testid="de-donde-sale"] ul button').first();
  await primero.click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  await page.getByTestId("recod-usar").click();

  /* Sin tocar ninguna posición: la pestaña ya no se apaga. */
  await alTamanoEnLaPrenda(page);
  const pestana = page.getByTestId("continuar-posiciones");
  await expect(pestana).toBeEnabled();
  await expect(pestana).toHaveAttribute("aria-selected", "true");

  const generar = page.getByTestId("generar-bordado");
  await expect(generar).toBeEnabled();
  await generar.click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? ""), {
      timeout: 15_000,
    })
    .toBe("4.3");
});

test("logo que rebasa la máxima de la posición: se ajusta solo y Generar avanza", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE MAXIMA");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 200;
    c.height = 100;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.fillRect(10, 10, 180, 80);
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = {
      modo: "imagen",
      logo: "arte-prueba-max",
      logoNombre: c.toDataURL("image/png"),
      arteDelCliente: true,
      tamano: "grande",
      tipo: "Bordado dry action",
      /* El arte con TODOS los campos que el producto escribe siempre
       * (`ARTE_SIN_CONTORNO`, camino-automatico.ts): sin `segmentos` el cierre
       * truena al armar el alta (`alta-nt/armar.ts:342`), 2026-12-15. */
      arte: {
        aro: null,
        anchoCm: 60,
        altoCm: 30,
        vertices: [],
        segmentos: [],
        claveTamano: "",
        confianza: 0,
        anchoPx: 0,
        altoPx: 0,
        medidaFijada: true,
      },
      texto: {
        texto: "",
        fuente: "Normal",
        colorHex: "#081d3e",
        altoLetraCm: 1,
        hiloClave: null,
        tipoLetra: null,
      },
      descripcion: "LOGO GIGANTE",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  });
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page
    .getByTestId("panel-del-pedido")
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  await irAlCierre(page, "pedido").catch(() => {});
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("5.1");
  await page.getByTitle("Regresar un paso").click();
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("4.3");
  await page.evaluate(() => window.history.back());
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("4.2");
  const pestana = page.getByTestId("continuar-posiciones");
  await expect(pestana).toBeEnabled();
  await pestana.click();
  /* Se ajusta solo en TODO el pedido en cuanto carga (DEFINIDO 2026-11-25
   * tarde, `AjusteAlBastidor`): la medida ya bajó al máximo del bastidor con la
   * misma proporción y la campana dice qué cambió. */
  const arte = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    return b.partidas[0].renglones[0].elecciones["0803O0"].arte as {
      anchoCm: number;
      altoCm: number;
    };
  });
  expect(arte.anchoCm).toBeLessThan(60);
  expect(arte.anchoCm / arte.altoCm).toBeCloseTo(2, 1);
  await page.getByTestId("campana-de-alertas").click();
  await expect(
    page
      .getByTestId("restricciones-de-la-campana")
      .getByTestId("restriccion")
      .filter({
        hasText: /Ajusté el logotipo de .+ de 60(?:\.0)? × 30(?:\.0)?(?: cm)? a [\d.]+ × [\d.]+ cm/,
      }),
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
  const generar = page.getByTestId("generar-bordado");
  await expect(generar).toBeEnabled();
  await generar.click();
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("4.3");
});
