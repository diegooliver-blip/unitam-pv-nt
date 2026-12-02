import { expect, test, type Page } from "@playwright/test";
import carta from "../datos-reales/negocio/colores-hilo.json" with { type: "json" };
import {
  abrirLetraDelRenglon,
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  sinCompuertaPorOmision,
  personalizarDelCarrito,
} from "./entrar";

/* v95 · TEXTO NUEVO DINÁMICO (Diego, 24-nov vuelta 5). Prenda con TRES
 * logotipos (datos ficticios en el borrador) → «+ Texto»: (1) pregunta «¿Dónde
 * va el texto?» y no deja capturar sin elegir; (2) elegido, la previa enseña
 * SÓLO ese lugar; (3) zoom (botones y rueda) y desplazamiento; (4) cambiar la
 * letra cambia el tamaño en la previa; (5) los colores son los del estudio de
 * hilos, en español. Corre en ipad, 1920 y 1536×730 (la PC de Diego). */

/* Las capturas finales viven fuera del outputDir (que cada corrida borra). */
const FINAL =
  process.env.CAPTURAS_V95 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad/texto5-final";
/** Contenedores con scroll vertical real (Diego: «no debe haber doble scroll»). */
const conScroll = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((e) => {
        const s = getComputedStyle(e);
        return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2;
      })
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`),
  );

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const logo = (cve: string) => ({
  modo: "imagen",
  logo: cve,
  logoNombre: `LOGO ${cve}`,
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
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: cve,
    impreso: false,
    observacion: `Recodificación de ${cve}`,
    deCompra: { serie: "PB", folio: "90001" },
  },
});

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

for (const vista of ["propia", "1536x730"] as const)
  test(`texto nuevo: dónde, sólo lo elegido, zoom y colores (${vista})`, async ({ page }, info) => {
    if (vista === "1536x730") {
      test.skip(info.project.name === "ipad", "1536×730 es la PC");
      await page.setViewportSize({ width: 1536, height: 730 });
    }
    await clienteNuevo(page, "CLIENTE TEXTO V95");
    await sinCompuertaPorOmision(page);
    await alCarrito(page, "CACSML0A2203C");
    await page.evaluate(
      (ls) => {
        const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
        for (const r of b.partidas[0].renglones)
          r.elecciones = { "0803O0": ls[0], "0803Q6": ls[1], "0803Q7": ls[2] };
        b.partidas[0].llevaBordado = true;
        localStorage.setItem("unitam:borrador", JSON.stringify(b));
      },
      [logo("LN00001"), logo("LN00002"), logo("LN00003")],
    );
    await page.reload();
    await page.getByTestId("ver-pedido-y-continuar").click();
    await personalizarDelCarrito(carrito(page)).click();
    await page.waitForTimeout(1200);
    /* «+ Texto en el pecho» vive en el estudio (v44 · P6): ya no se regresa a «Logotipo». */
    await page.getByTestId("agregar-texto").click();
    const lg = page.getByTestId("clave-texto-LG007A");
    if (await lg.isVisible()) await lg.click();

    /* 1 · Pregunta dónde; sin elegir no se captura. */
    const prenda = page.getByTestId("prenda-del-texto");
    await expect(page.getByTestId("texto-donde-va")).toHaveText("¿Dónde va el texto?");
    await expect(prenda).toHaveAttribute("data-elegido", "no");
    await expect(page.getByTestId("texto-renglon-1")).toBeHidden();
    const opciones = page.locator('[data-testid="donde-opcion"]:enabled');
    expect(await opciones.count()).toBeGreaterThan(1);
    expect(await page.getByTestId("zona-del-texto").count()).toBeGreaterThan(1);
    const tag = `${info.project.name}-${vista}`;
    await page.screenshot({ path: `${FINAL}/${tag}-1-donde-va.png` });
    await page.locator('[data-testid="donde-opcion"][data-lado-del-logo="abajo"]').first().click();

    /* 2 · Elegido: sólo esa posición, ninguna otra zona pintada. */
    await expect(prenda).toHaveAttribute("data-elegido", "si");
    await expect(page.getByTestId("zona-del-texto")).toHaveCount(0);
    await expect(page.getByTestId("texto-lugar-elegido")).toContainText("abajo del logotipo");
    await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
    await page.getByTestId("texto-renglon-2").fill("VENTAS");
    await expect(page.getByTestId("texto-colocado")).toBeVisible();
    /* UN solo scroll como máximo en la pantalla del texto. */
    const scrolls = await conScroll(page);
    console.log("SCROLLS", tag, JSON.stringify(scrolls));
    expect(scrolls.length, scrolls.join(" | ")).toBeLessThanOrEqual(1);

    /* 3 · Zoom con botones y rueda; desplazar la vista. */
    const lienzo = page.getByTestId("texto-lienzo");
    await page.getByTestId("texto-zoom-mas").click();
    await expect(page.getByTestId("texto-zoom-pct")).toHaveText("140%");
    await page.screenshot({ path: `${FINAL}/${tag}-2-zoom.png` });
    const marco = page.getByTestId("texto-previa");
    const b = (await marco.boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.2);
    /* Ctrl+rueda acerca; la rueda sola baja la página (DEFINIDO 2026-12-01). */
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");
    await expect
      .poll(async () => Number(await prenda.getAttribute("data-zoom")))
      .toBeGreaterThan(1.4);
    const antes = await lienzo.evaluate((e) => getComputedStyle(e).transform);
    await page.mouse.move(b.x + 20, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 140, b.y + b.height / 2 + 30, { steps: 6 });
    await page.mouse.up();
    expect(await lienzo.evaluate((e) => getComputedStyle(e).transform)).not.toBe(antes);
    /* El pellizco no agranda la página: el marco no deja gestos al navegador. */
    expect(await marco.evaluate((e) => getComputedStyle(e).touchAction)).toBe("none");
    const menos = page.getByTestId("texto-zoom-menos");
    while (await menos.isEnabled()) await menos.click();
    await expect(page.getByTestId("texto-zoom-pct")).toHaveText("100%");

    /* 4 · Cambiar la letra (= el tamaño) se refleja en la previa. */
    const alto = () =>
      page.getByTestId("texto-colocado").evaluate((e) => (e as HTMLElement).style.height);
    const h0 = await alto();
    await abrirLetraDelRenglon(page, 1);
    const grande = page.locator('[data-testid^="fuente-1-"]').last();
    await grande.click();
    await expect.poll(alto).not.toBe(h0);

    /* 5 · Colores = estudio de hilos, en español, mismo orden. */
    const hilos = page.getByTestId("hilo-renglon-1").locator("[data-clave]");
    const nombres = await hilos.evaluateAll((xs) =>
      xs.map((x) => `${x.getAttribute("data-clave")}|${x.getAttribute("data-nombre")}`),
    );
    /* Oráculo independiente: la carta (colores-hilo.json) con renglón activo
     * en pvcatcolor, en el orden del buscador del estudio (nombre de la carta,
     * luego clave) y con el nombre en español del ERP. */
    type Fila = { clave: string; nombre: string; erp?: { nombre: string; activo: boolean } };
    const esperados = (carta.colores as Fila[])
      .filter(
        (f) => f.clave.trim() !== "" && !f.clave.includes("?") && f.erp && f.erp.activo !== false,
      )
      .sort(
        (a, b) => a.nombre.localeCompare(b.nombre, "es") || a.clave.localeCompare(b.clave, "es"),
      )
      .map((f) => `${f.clave}|${f.erp!.nombre}`);
    expect(nombres).toEqual(esperados);
    await hilos.nth(3).click();
    await expect(page.getByTestId("hilo-nombre-1")).toContainText(esperados[3]!.split("|")[1]!);
    await page.getByTestId("hilo-renglon-1").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${FINAL}/${tag}-3-colores.png` });
    expect((await conScroll(page)).length).toBeLessThanOrEqual(1);
  });
