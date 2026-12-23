import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  cruzarElMarcado,
  elegirTexto,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
  tocarPunto,
  botonUsarLogotipo,
  logotipoListo,
  pasarTuLogo,
  cruzarLosHilos,
} from "./entrar";

/* v44 · P6 · ESTUDIO LIMPIO · MÉTRICAS (Diego, 30-nov-2026: «Que se recorte la
 * cantidad de botones, opciones, leyendas, dentro del estudio de bordado para
 * "limpiar" la interfaz y hacerlo mucho más fácil de navegar»).
 *
 * Tres tareas guionadas, en cada pantalla de la config (`e2e/v44-estudio.config.ts`):
 *   1 · logotipo existente (índice) en UNA posición;
 *   2 · logotipo nuevo (archivo) en DOS posiciones;
 *   3 · texto bordado.
 * En cada estado del estudio se cuentan los ELEMENTOS INTERACTIVOS VISIBLES y
 * los CARACTERES DE TEXTO VISIBLES (fuera del encabezado, que no es del
 * estudio), y por tarea los TOQUES (pointerdown reales) y el tiempo. Con
 * METRICAS_SALIDA=<ruta.json> escribe la tabla; METRICAS_FOTOS=<carpeta> guarda
 * una foto por estado. La misma prueba mide la línea base y el después: sólo
 * cambia el build levantado (REPRO_URL). */

type Medida = { tarea: string; estado: string; interactivos: number; caracteres: number };
type Tarea = { tarea: string; toques: number; ms: number };
const MEDIDAS: Medida[] = [];
const TAREAS: Tarea[] = [];

test.beforeEach(async ({ page }) => {
  test.slow();
  await cruzarElMarcado(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __toques: number };
    w.__toques = 0;
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.isTrusted) w.__toques++;
      },
      true,
    );
  });
});

test.afterAll(({ browserName }, info) => {
  void browserName;
  const salida = process.env["METRICAS_SALIDA"];
  if (!salida) return;
  const archivo = salida.replace(/\.json$/, `-${info.project.name}.json`);
  writeFileSync(archivo, JSON.stringify({ medidas: MEDIDAS, tareas: TAREAS }, null, 2));
});

const toques = (page: Page) =>
  page.evaluate(() => (window as unknown as { __toques: number }).__toques);

/** Lo que se ve fuera del encabezado: interactivos y caracteres. */
async function medir(page: Page, tarea: string, estado: string) {
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const seVe = (el: Element) => {
      if (el.closest("header.encabezado-app, footer.armazon__pie")) return false;
      /* Lo de un <details> cerrado (content-visibility) no se pinta. */
      if (
        !el.checkVisibility({
          contentVisibilityAuto: true,
          opacityProperty: true,
          visibilityProperty: true,
        })
      )
        return false;
      if (el.closest('[aria-hidden="true"]') && !el.matches("button,input,select,textarea,a"))
        return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return false;
      /* Lo recortado por un contenedor con desplazamiento (el panel del
       * tamaño, la tira de vistas) no se ve: se intersecta con cada uno. */
      let [x0, y0, x1, y1] = [r.left, r.top, r.right, r.bottom];
      let n: Element | null = el;
      while (n) {
        const s = getComputedStyle(n);
        if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0)
          return false;
        if (n !== el && /(hidden|auto|scroll|clip)/.test(s.overflowX + s.overflowY)) {
          const c = n.getBoundingClientRect();
          [x0, y0, x1, y1] = [
            Math.max(x0, c.left),
            Math.max(y0, c.top),
            Math.min(x1, c.right),
            Math.min(y1, c.bottom),
          ];
          if (x1 - x0 < 2 || y1 - y0 < 2) return false;
        }
        n = n.parentElement;
      }
      return true;
    };
    const SEL =
      'summary, button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="radio"], [role="tab"], [role="checkbox"], [role="switch"], [role="slider"], [role="menuitem"], [role="option"]';
    const inter = [...document.querySelectorAll(SEL)].filter((el) => {
      if ((el as HTMLButtonElement).disabled && el.matches("input")) return false;
      /* Un control dentro de otro control cuenta una vez. */
      if (el.parentElement?.closest(SEL)) return false;
      return seVe(el);
    });
    let caracteres = 0;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const txt = (t.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!txt) continue;
      const p = t.parentElement;
      if (!p || p.closest("script,style,noscript,svg title,.sr-only")) continue;
      if (!seVe(p)) continue;
      caracteres += txt.length;
    }
    const lista = inter.map(
      (el) =>
        `${el.tagName.toLowerCase()}${el.getAttribute("data-testid") ? "#" + el.getAttribute("data-testid") : ""}:${(el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30)}`,
    );
    return { interactivos: inter.length, caracteres, lista };
  });
  MEDIDAS.push({ tarea, estado, interactivos: m.interactivos, caracteres: m.caracteres });
  if (process.env["METRICAS_LISTA"]) console.log(`[P6] ${tarea}·${estado}`, m.lista.join(" | "));
  const fotos = process.env["METRICAS_FOTOS"];
  if (fotos)
    await page.screenshot({
      path: `${fotos}/${test.info().project.name}-${tarea}-${estado}.png`,
    });
  console.log(`[P6] ${tarea} · ${estado}: ${m.interactivos} interactivos · ${m.caracteres} car.`);
}

async function alEstudio(page: Page, nombre: string) {
  await clienteNuevo(page, nombre);
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
}

/** Del logotipo ya elegido a la prenda, sin generar. Igual que `alTamanoEnLaPrenda`,
 *  pero tolera que el estudio limpio ya no tenga algún paso intermedio. */
async function alaPrenda(page: Page) {
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const libre = page.locator("button[data-punto-parte]").first();
  await expect(seguir.or(hilos).or(siguiente).or(libre).first()).toBeVisible({ timeout: 60_000 });
  if (await seguir.isVisible()) {
    await medir(page, "?", "resultado");
    await seguir.click();
  }
  if (await hilos.isVisible().catch(() => false)) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else if (await siguiente.isVisible().catch(() => false)) {
    await siguiente.click();
  }
}

async function artePng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    return c.toDataURL("image/png");
  });
  return Buffer.from(url.split(",")[1]!, "base64");
}

const generar = (page: Page) => page.getByRole("button", { name: /GENERAR MI BORDADO/i });

test("tarea 1 · logotipo existente en una posición", async ({ page }) => {
  await alEstudio(page, "CLIENTE METRICAS UNO");
  const t0 = Date.now();
  const k0 = await toques(page);
  await medir(page, "t1", "1-origen");
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alaPrenda(page);
  await medir(page, "t1", "2-posicion");
  await tocarPunto(page, "Pecho izquierdo");
  await medir(page, "t1", "3-colocado");
  const tam = page.getByTestId("continuar-posiciones");
  if (await tam.isVisible().catch(() => false))
    if ((await tam.getAttribute("aria-selected")) !== "true") await tam.click();
  await expect(generar(page)).toBeVisible();
  await medir(page, "t1", "4-medida");
  TAREAS.push({ tarea: "t1", toques: (await toques(page)) - k0, ms: Date.now() - t0 });
});

test("tarea 2 · logotipo nuevo en dos posiciones", async ({ page }) => {
  await alEstudio(page, "CLIENTE METRICAS DOS");
  const t0 = Date.now();
  const k0 = await toques(page);
  await medir(page, "t2", "1-origen");
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: await artePng(page),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await medir(page, "t2", "2-resultado");
  await botonUsarLogotipo(page).click();
  /* V12 · tras [Usar] van «Tu logo» (C22) y el estudio de hilos encadenado,
   * que se cruza con «Elegir después»; el camino viejo («hilos-continuar»)
   * sigue aceptado. */
  await pasarTuLogo(page);
  const despues = page.getByTestId("hilos-despues");
  const hilos = page.getByTestId("hilos-continuar");
  await despues
    .or(hilos)
    .first()
    .waitFor({ state: "visible", timeout: 8000 })
    .catch(() => {});
  if (await despues.isVisible().catch(() => false)) {
    await medir(page, "t2", "3-hilos");
    await cruzarLosHilos(page);
  } else if (await hilos.isVisible().catch(() => false)) {
    await medir(page, "t2", "3-hilos");
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  }
  await expect(page.locator("button[data-punto-parte]").first()).toBeVisible({ timeout: 20_000 });
  await medir(page, "t2", "4-posicion");
  await tocarPunto(page, "Pecho izquierdo");
  await medir(page, "t2", "5-una-puesta");
  /* La segunda posición: el mismo logotipo, otro punto libre. */
  await tocarPunto(page, "Pecho derecho");
  await medir(page, "t2", "6-dos-puestas");
  const tam = page.getByTestId("continuar-posiciones");
  if (await tam.isVisible().catch(() => false))
    if ((await tam.getAttribute("aria-selected")) !== "true") await tam.click();
  await expect(generar(page)).toBeVisible();
  await medir(page, "t2", "7-medida");
  const puestas = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}");
    const el = b.partidas?.[0]?.renglones?.[0]?.elecciones ?? {};
    return Object.values(el as Record<string, { sinPosicion?: boolean; logo?: string }>).filter(
      (e) => e && !e.sinPosicion,
    ).length;
  });
  console.log("[P6] t2 posiciones puestas", puestas);
  TAREAS.push({ tarea: "t2", toques: (await toques(page)) - k0, ms: Date.now() - t0 });
});

test("tarea 3 · texto bordado", async ({ page }) => {
  await sinCompuertaPorOmision(page);
  await alEstudio(page, "CLIENTE METRICAS TRES");
  const t0 = Date.now();
  const k0 = await toques(page);
  await medir(page, "t3", "1-compuerta");
  await elegirTexto(page, "LG006A");
  await medir(page, "t3", "2-editor");
  const donde = page.locator('[data-testid="donde-opcion"]:enabled').first();
  if (await donde.isVisible().catch(() => false)) await donde.click();
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await letraYColorDelTexto(page);
  await medir(page, "t3", "3-escrito");
  const listo = page.getByTestId("ventana-reemplazar-archivo").getByRole("button").last();
  if (await listo.isVisible().catch(() => false)) await listo.click();
  await page.waitForTimeout(800);
  await medir(page, "t3", "4-en-la-prenda");
  TAREAS.push({ tarea: "t3", toques: (await toques(page)) - k0, ms: Date.now() - t0 });
});
