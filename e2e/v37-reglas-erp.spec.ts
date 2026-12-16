import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { confirmarBorrado as confirmarCaja } from "./entrar";

/* DOS REGLAS DEL ERP, EN UN NAVEGADOR DE VERDAD.
 *
 * QUÉ DEMUESTRAN ESTAS PRUEBAS.
 *
 *   · Que el aviso del express enseña DOS luces separadas —«aplica» y «se puede
 *     prometer»—, y que la segunda, hoy siempre apagada, se pinta como HUECO
 *     DECLARADO y no como un «no»: falta la exportación de `pvTopeSF` y la de
 *     las sucursales con express.
 *   · Que «Quitar» sólo aparece en las causas que señalan piezas, que manda el
 *     ÍNDICE —y por eso distingue dos partidas que se llaman igual— y que las
 *     causas del pedido entero se explican y ya.
 *   · Que la hora de corte va aparte y no tumba el veredicto, igual que en el NT.
 *   · Que la línea de oro tiene SU PROPIO TOQUE sobre el texto literal del ERP,
 *     y que sin ese toque el botón de cortar no se puede usar.
 *   · Que la revisión de bordados corre ANTES de activar el corte.
 *   · Que en ninguna de las dos pantallas aparece un cargo: el corte de manga no
 *     se le cobra al cliente en el ERP, y aquí no se inventa.
 *
 * POR QUÉ MONTA LOS COMPONENTES EN LUGAR DE NAVEGAR A UNA RUTA. El enganche
 * dentro del flujo del pedido es de otro agente y todavía no existe. Así que la
 * prueba abre el SITIO YA CONSTRUIDO —con sus tokens, su CSS y sus tipos de
 * letra reales— y monta el componente encima con el banco de
 * `erp/reglas/Demostracion.tsx`, empaquetado al vuelo con esbuild. Lo que se
 * prueba es el código del repo, no una copia escrita aquí.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function banco(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/components/erp/reglas/Demostracion.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "BANCO",
    target: "es2022",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.join(RAIZ, "src") },
    loader: { ".json": "json" },
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

/** El texto del consentimiento, leído del MÓDULO, no copiado aquí. Si alguien
 *  lo reescribe «para que se entienda mejor», esta prueba se cae: es un
 *  consentimiento del ERP y se conserva palabra por palabra. */
function textoLineaDeOroDelModulo(): string {
  const fuente = readFileSync(path.join(RAIZ, "src/lib/erp/corte-de-manga.ts"), "utf8");
  const bloque = /export const TEXTO_LINEA_DE_ORO =([\s\S]*?);\n/.exec(fuente);
  if (!bloque) throw new Error("no se encontró TEXTO_LINEA_DE_ORO");
  return [...bloque[1]!.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join("");
}

type OpcionesExpress = { caso?: string; ancho?: number; conAccion?: boolean };
type OpcionesCorte = { caso?: string; cortado?: boolean; ancho?: number };

type Banco = {
  montarExpress: (o: OpcionesExpress) => void;
  montarCorte: (o: OpcionesCorte) => void;
};

type Acciones = {
  quitadas: number[];
  activado: number;
  corteQuitado: number;
  movidos: number[];
  bordadosQuitados: number[];
};

async function montar(page: Page, cual: "express" | "corte", opciones: object = {}) {
  const guion = await banco();
  /* LA APLICACIÓN DE ABAJO SIGUE HIDRATÁNDOSE cuando `goto` regresa, y a veces
   * navega sola un instante después. Inyectar el banco en ese instante muere
   * con «execution context was destroyed» —pasó una de once corridas—, así que
   * se espera a que la página se calme y, si aun así se cae, se reintenta. No
   * es tolerar un defecto del banco: es que el sitio real tarda. */
  /* `networkidle` CON TOPE: /logotipo sondea el relevo del QR cada 1.5 s y
   * precarga el detector, así que la red nunca se queda quieta; sin tope, la
   * espera se comía los 45 s de la prueba y moría en `addScriptTag`. */
  await page.goto("/logotipo", { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
  try {
    await page.addScriptTag({ content: guion });
  } catch {
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    await page.addScriptTag({ content: guion });
  }
  await page.evaluate(
    ([c, o]) => {
      const b = (window as unknown as { BANCO: Banco }).BANCO;
      if (c === "express") b.montarExpress(o as OpcionesExpress);
      else b.montarCorte(o as OpcionesCorte);
    },
    [cual, opciones] as const,
  );
  const raiz = page.getByTestId(cual === "express" ? "aviso-del-express" : "corte-de-manga");
  await expect(raiz).toBeVisible();
  return raiz;
}

const acciones = (page: Page) =>
  page.evaluate(() => (window as unknown as { ACCIONES: Acciones }).ACCIONES);

const taps = async (raiz: Locator) => Number(await raiz.getAttribute("data-taps"));

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(RAIZ, "test-results/reglas", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Ningún blanco de toque por debajo de 44 px. Es un iPad de mostrador. */
async function blancosDeToque(raiz: Locator) {
  const botones = raiz.locator("button");
  const n = await botones.count();
  for (let i = 0; i < n; i++) {
    const caja = await botones.nth(i).boundingBox();
    expect(caja, `botón ${i} sin caja`).not.toBeNull();
    expect(caja!.height, `alto del botón ${i}`).toBeGreaterThanOrEqual(44);
    expect(caja!.width, `ancho del botón ${i}`).toBeGreaterThanOrEqual(44);
  }
  return n;
}

test.describe("El aviso del express", () => {
  test("aplica, pero prometer es un hueco declarado y no un no", async ({ page }, info) => {
    const raiz = await montar(page, "express", { caso: "limpio" });

    await expect(raiz).toHaveAttribute("data-aplica", "si");
    await expect(page.getByTestId("luz-aplica")).toHaveAttribute("data-estado", "si");

    /* LA SEGUNDA LUZ NO DICE «NO». Dice que falta un dato, y dice cuál. */
    await expect(page.getByTestId("luz-prometer")).toHaveAttribute("data-estado", "hueco");
    await expect(page.getByTestId("luz-prometer")).toContainText(/falta un dato/i);
    const hueco = page.getByTestId("hueco-sucursal-sin-super-fast");
    await expect(hueco).toBeVisible();
    await expect(hueco).toHaveAttribute("data-hueco", "declarado");
    await expect(hueco).toContainText(/No es un rechazo/i);

    /* Nada tocado todavía, y nada que quitar: el pedido está limpio. */
    expect(await taps(raiz)).toBe(0);
    await expect(page.getByTestId(/^quitar-pieza-/)).toHaveCount(0);
    await blancosDeToque(raiz);
    await capturar(page, info, "1-express-limpio-hueco-declarado");
  });

  test("lo que lo tumbó se quita por índice, y se dice si eso lo regresa", async ({
    page,
  }, info) => {
    const raiz = await montar(page, "express", { caso: "corte-de-manga" });

    await expect(raiz).toHaveAttribute("data-aplica", "no");
    await expect(page.getByTestId("luz-aplica")).toHaveAttribute("data-estado", "no");
    await expect(page.getByTestId("causa-corte-de-manga")).toBeVisible();

    /* LA PIEZA SEÑALADA ES LA SEGUNDA DEL PEDIDO, y el botón lleva su índice.
     * La etiqueta se enseña; el índice es lo que actúa. */
    const senalada = page.getByTestId("pieza-senalada-1");
    await expect(senalada).toBeVisible();
    await expect(senalada).toHaveAttribute("data-sku", "BLUSALO07");
    await expect(page.getByTestId(/^quitar-pieza-/)).toHaveCount(1);

    /* Y se dice, tras simularlo, que quitarla SÍ lo regresa al express. */
    await expect(page.getByTestId("que-quitar")).toContainText(/vuelve a ser Fast/i);

    /* Lo que diría el NT, reconstruido, para poder cotejarlo. */
    await expect(page.getByTestId("mensaje-del-erp")).toContainText("Contiene Manga Corta");

    await blancosDeToque(raiz);
    await capturar(page, info, "2-express-tumbado-por-corte-de-manga");

    expect(await taps(raiz)).toBe(0);
    await page.getByTestId("quitar-pieza-1").click();
    /* Quitar pregunta antes (2026-10-16): el toque cuenta al confirmar. */
    await confirmarCaja(page);
    expect(await taps(raiz)).toBe(1);
    expect((await acciones(page)).quitadas).toEqual([1]);
  });

  test("dos partidas que se llaman igual no se confunden", async ({ page }, info) => {
    const raiz = await montar(page, "express", { caso: "dos-iguales" });

    /* Las dos se llaman «Filipina». Si la pantalla casara por texto, el toque
     * de una quitaría la otra. */
    const uno = page.getByTestId("pieza-senalada-1");
    const dos = page.getByTestId("pieza-senalada-2");
    await expect(uno).toContainText("Filipina");
    await expect(dos).toContainText("Filipina");
    await expect(uno).toHaveAttribute("data-sku", "FILIPAZ02");
    await expect(dos).toHaveAttribute("data-sku", "FILIPRJ03");

    await page.getByTestId("quitar-pieza-2").click();
    /* Quitar pregunta antes (2026-10-16): el toque cuenta al confirmar. */
    await confirmarCaja(page);
    expect((await acciones(page)).quitadas).toEqual([2]);
    expect(await taps(raiz)).toBe(1);
    await capturar(page, info, "3-express-dos-partidas-iguales");
  });

  test("una causa del pedido entero no ofrece botón de pieza", async ({ page }, info) => {
    const raiz = await montar(page, "express", { caso: "danadas" });

    await expect(raiz).toHaveAttribute("data-bloquea-guardado", "si");
    await expect(page.getByTestId("bloquea-guardado")).toBeVisible();
    await expect(page.getByTestId("causa-prendas-danadas")).toBeVisible();
    await expect(page.getByTestId("sin-pieza-que-quitar-prendas-danadas")).toBeVisible();
    await expect(page.getByTestId(/^quitar-pieza-/)).toHaveCount(0);
    await expect(page.getByTestId("que-quitar")).toContainText(
      /no se arregla quitando una prenda/i,
    );
    await capturar(page, info, "4-express-causa-del-pedido-entero");
  });

  test("la hora de corte va aparte y no tumba el veredicto", async ({ page }, info) => {
    const raiz = await montar(page, "express", { caso: "fuera-de-hora" });

    await expect(raiz).toHaveAttribute("data-aplica", "si");
    const aviso = page.getByTestId("aviso-hora-de-corte");
    await expect(aviso).toBeVisible();
    /* El texto de hoy: «Esto no tumba el Super Fast: el NT tampoco lo tumba.» */
    await expect(aviso).toContainText(/no tumba el Super Fast/i);
    /* No está entre las causas que lo tumban. */
    await expect(page.getByTestId("causa-paso-la-hora-de-corte")).toHaveCount(0);
    await capturar(page, info, "5-express-fuera-de-hora");
  });

  test("sin acción de quitar, las causas se explican y ya", async ({ page }) => {
    await montar(page, "express", { caso: "corte-de-manga", conAccion: false });
    await expect(page.getByTestId("causa-corte-de-manga")).toBeVisible();
    await expect(page.getByTestId(/^quitar-pieza-/)).toHaveCount(0);
  });
});

test.describe("El corte de manga", () => {
  test("permitido: un toque, sin cargo y sin sorpresas", async ({ page }, info) => {
    const raiz = await montar(page, "corte", { caso: "permitido" });

    await expect(raiz).toHaveAttribute("data-caso", "permitido");
    await expect(raiz).toHaveAttribute("data-conflictos", "0");
    await expect(page.getByTestId("sin-cargo")).toContainText(/No se le cobra al cliente/i);
    /* NINGÚN PRECIO EN PANTALLA. El corte no se cobra en el ERP. */
    expect(await raiz.innerText()).not.toMatch(/\$|MXN|precio|cargo extra/i);

    const boton = page.getByTestId("activar-corte");
    await expect(boton).toBeEnabled();
    await expect(boton).toHaveText(/Cortar la manga/);
    expect(await taps(raiz)).toBe(0);
    await blancosDeToque(raiz);
    await capturar(page, info, "6-corte-permitido");

    await boton.click();
    expect((await acciones(page)).activado).toBe(1);
    expect(await taps(raiz)).toBe(1);
  });

  test("línea de oro: el consentimiento es literal y tiene su propio toque", async ({
    page,
  }, info) => {
    const raiz = await montar(page, "corte", { caso: "linea-de-oro" });

    await expect(raiz).toHaveAttribute("data-caso", "linea-de-oro");
    await expect(raiz).toHaveAttribute("data-permite", "2");

    /* PALABRA POR PALABRA, contra el módulo. */
    const literal = textoLineaDeOroDelModulo();
    expect(literal.length).toBeGreaterThan(80);
    await expect(page.getByTestId("texto-linea-de-oro")).toHaveText(literal);

    /* SIN FIRMAR, NO SE PUEDE CORTAR. */
    await expect(page.getByTestId("activar-corte")).toBeDisabled();
    await expect(page.getByTestId("falta-firmar")).toBeVisible();
    await capturar(page, info, "7-corte-linea-de-oro");

    /* TOQUE 1 · el consentimiento. */
    await page.getByTestId("aceptar-linea-de-oro").click();
    await expect(raiz).toHaveAttribute("data-firmado", "si");
    await expect(page.getByTestId("linea-de-oro-aceptada")).toBeVisible();
    expect(await taps(raiz)).toBe(1);
    expect((await acciones(page)).activado).toBe(0);

    /* TOQUE 2 · cortar. Son dos y no se fusionan. */
    await page.getByTestId("activar-corte").click();
    expect((await acciones(page)).activado).toBe(1);
    expect(await taps(raiz)).toBe(2);
    await capturar(page, info, "8-corte-linea-de-oro-firmada");
  });

  test("no elegible: sin botón de cortar, y con su «¿por qué no?»", async ({ page }, info) => {
    const raiz = await montar(page, "corte", { caso: "no-elegible" });

    await expect(raiz).toHaveAttribute("data-caso", "no-elegible");
    await expect(raiz).toHaveAttribute("data-permite", "0");
    await expect(page.getByTestId("activar-corte")).toHaveCount(0);
    await expect(page.getByTestId("explicacion-por-que-no")).toHaveCount(0);

    await page.getByTestId("por-que-no").click();
    const explicacion = page.getByTestId("explicacion-por-que-no");
    await expect(explicacion).toBeVisible();
    await expect(explicacion).toContainText("PT_PLAYERA");
    await expect(explicacion).toContainText("spu_Productos_Pedidos_Grd.sql");
    await capturar(page, info, "9-corte-no-elegible");
  });

  test("se revisa el bordado ANTES de cortar, no después", async ({ page }, info) => {
    const raiz = await montar(page, "corte", { caso: "con-bordado-en-la-manga" });

    await expect(raiz).toHaveAttribute("data-conflictos", "1");
    const conflicto = page.getByTestId("conflicto-1");
    await expect(conflicto).toBeVisible();
    await expect(conflicto).toContainText(/se pierde o queda partido/i);
    await expect(page.getByTestId("bordados-a-salvo")).toContainText(/PECHO IZQUIERDO/i);

    /* El botón cambia de palabra: cortar con un bordado adentro es una decisión
     * distinta, y se lee distinto. */
    await expect(page.getByTestId("activar-corte")).toHaveText(/Cortar de todos modos/);
    await blancosDeToque(raiz);
    await capturar(page, info, "10-corte-con-bordado-en-la-manga");

    await page.getByTestId("mover-bordado-1").click();
    expect((await acciones(page)).movidos).toEqual([1]);
    await page.getByTestId("quitar-bordado-1").click();
    /* Quitar pregunta antes (2026-10-16): el toque cuenta al confirmar. */
    await confirmarCaja(page);
    expect((await acciones(page)).bordadosQuitados).toEqual([1]);
    expect(await taps(raiz)).toBe(2);
  });

  test("lo que no se sabe se dice: el tipo de prenda no está exportado", async ({ page }, info) => {
    const raiz = await montar(page, "corte", { caso: "incierto" });
    await expect(raiz).toHaveAttribute("data-incierto", "si");
    const hueco = page.getByTestId("hueco-tipo-de-prenda");
    await expect(hueco).toBeVisible();
    await expect(hueco).toHaveAttribute("data-hueco", "declarado");
    await expect(hueco).toContainText("pvuTiposPrendaDetalle");
    await capturar(page, info, "11-corte-tipo-de-prenda-sin-confirmar");
  });
});
