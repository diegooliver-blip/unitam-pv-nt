import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  abrirTalla,
  clienteNuevo,
  elegirAlSoltar,
  confirmarPosicionPocoUsada,
  aceptarRecodificacionSiAparece,
  botonUsarLogotipo,
} from "./entrar";
import { vigilarAcercamiento } from "./vigilar-acercamiento";

/* v39 · CADA POSICIÓN SE APLICA, Y SE VE.
 *
 * La regresión que esto vigila (H5/H6): las partes del catálogo del ERP
 * —cuello, parte baja, costado, puño— se guardaban en el pedido pero ninguna
 * pieza que dibuja las sabía resolver, así que la prenda caía al pecho y el
 * cuello «no se aplicaba». Ahora todo pasa por `mapa-de-posiciones.ts`.
 *
 * Aquí se enciende CADA parte que ofrece un polo (el que el catálogo de
 * posiciones del ERP cubre), y de cada una se afirma:
 *   · su interruptor queda encendido,
 *   · la prenda la enseña: cambia a la vista que le toca y la marca está ahí,
 *   · el pedido la guardó (el borrador lleva su clave en las elecciones).
 * Y al final, apagar una la quita del pedido y de la prenda. */

/** Las posiciones del ERP de una parte de la prenda, de `mapa-de-posiciones.ts`
 *  (que sale de `pvuPosicionPrenda` y su `num_usos`). Se empaqueta con esbuild
 *  como en `v36-integracion-ajuste-en-el-pedido`: la cadena arrastra los JSON de
 *  `datos-reales/` y el cargador de Playwright pide atributos para JSON. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type DelErp = {
  clave: string;
  descripcion: string;
  usos: number | null;
  /** Uso de 6 meses (`uso-reciente.ts`); `null` mientras esté pendiente. */
  reciente: number | null;
};
async function posicionesDelErp(sku: string, parte: string): Promise<DelErp[]> {
  const b = await build({
    stdin: {
      contents: `
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { modeloBase } from "@/lib/edicion-pedido";
import { usosRecientesDePosicion } from "@/lib/erp/uso-reciente";
export function de(sku, parte) {
  const m = posicionesDelMapa(sku).length ? posicionesDelMapa(sku) : posicionesDelMapa(modeloBase(sku));
  const f = m.find((x) => x.nombre === parte);
  const xs = f ? [...f.especificas, ...(f.grupos ?? []).flatMap((g) => g.especificas)] : [];
  return xs.map((x) => ({ ...x, reciente: usosRecientesDePosicion(x.clave) }));
}`,
      resolveDir: RAIZ,
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "MAPA",
    platform: "node",
    target: "es2022",
    alias: { "@": path.join(RAIZ, "src") },
    logLevel: "silent",
  });
  const mod = new Function(`${b.outputFiles[0]!.text}; return MAPA;`)() as {
    de: (s: string, p: string) => DelErp[];
  };
  return mod.de(sku, parte);
}

test.beforeEach(() => {
  test.slow();
});

/** LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio abre en 4.1; «Dónde va»
 *  llega tras elegir qué se borda. Un LOGOTIPO de la base: con texto sólo se
 *  dibujan los puntos con posiciones de texto (ola 24-nov). */
async function alDondeVa(page: Page): Promise<void> {
  await clienteNuevo(page, "CLIENTE POSICIONES");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();
  await page.getByTestId("logotipo-para-asignar").first().click();
}

/** Las claves de posición que el borrador guardó en la primera partida. */
async function clavesEnElPedido(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    const r = b?.partidas[0]?.renglones[0];
    return r ? Object.keys(r.elecciones) : [];
  });
}

const ocupada = (page: Page, parte: string) =>
  page.locator(`[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte="${parte}"]`);
const vista = (page: Page, titulo: string) =>
  page.locator(`[data-testid="vistas-de-la-prenda"] button[title="${titulo}"]`);

/* OLA 24-NOV (Diego, orden 9): sin botonera de posiciones. Cada punto verde de
 * cada vista se toca y el logotipo queda ahí (la más usada de esa región): el
 * punto pasa a ocupado y el pedido guarda una clave más. Quitar uno con el
 * menú del bordado lo baja del pedido y de la prenda. */
test("cada punto verde, en cada vista, se aplica y se ve", async ({ page }) => {
  await alDondeVa(page);
  const titulos = await page
    .locator('[data-testid="vistas-de-la-prenda"] button')
    .evaluateAll((bs) => bs.map((b) => b.getAttribute("title") ?? ""));
  expect(titulos.length).toBeGreaterThan(1);
  const aplicadas: string[] = [];
  for (const t of titulos) {
    await vista(page, t).click();
    for (let guarda = 0; guarda < 12; guarda++) {
      const libres = await page
        .locator("button[data-punto-parte]")
        .evaluateAll((bs) => bs.map((b) => b.getAttribute("data-punto-parte")!));
      const siguiente = libres.find((p) => !aplicadas.includes(p));
      if (!siguiente) break;
      await page.locator(`button[data-punto-parte="${siguiente}"]`).first().click();
      /* Tocar pregunta la posición exacta (2026-12-04): se elige la más usada. */
      await elegirAlSoltar(page, null);
      aplicadas.push(siguiente);
      /* El logotipo TOMADO va al punto tocado (si ya estaba puesto, se muda):
       * el punto queda ocupado y el pedido lo guarda. Un punto de espalda lleva
       * a su DESTINO (la centrada), así que el ocupado puede ser otro de atrás. */
      if (siguiente.startsWith("Espalda")) {
        await vista(page, t).click();
        await expect(
          page.locator(
            '[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte^="Espalda"]',
          ),
        ).not.toHaveCount(0);
      } else await expect(ocupada(page, siguiente)).toHaveCount(1);
      await expect.poll(async () => (await clavesEnElPedido(page)).length).toBeGreaterThan(0);
      /* La lente puede acercarse sola: se regresa a la vista para el siguiente. */
      await vista(page, t).click();
    }
  }
  /* Del polo: pecho, mangas, los dos lados del cuello y la espalda. */
  for (const n of [
    "Pecho izquierdo",
    "Manga derecha",
    "Manga izquierda",
    "Cuello izquierdo",
    "Cuello derecho",
  ])
    expect(aplicadas).toContain(n);
  expect(aplicadas.some((p) => p.startsWith("Espalda"))).toBe(true);

  /* Quitar una con el menú del bordado la baja del pedido y de la prenda. */
  const total = (await clavesEnElPedido(page)).length;
  await vista(page, titulos[0]!).click();
  await page
    .getByRole("button", { name: /^Pecho izquierdo:/ })
    .first()
    .click({ button: "right" });
  await page.getByTestId("quitar-en-la-prenda").click();
  await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(total - 1);
  await expect(ocupada(page, "Pecho izquierdo")).toHaveCount(0);
});

test("el cuello acerca la prenda y señala dónde va el bordado", async ({ page }) => {
  await alDondeVa(page);
  const lente = page.locator(".prenda-lente").first();
  await expect(lente).not.toHaveAttribute("data-acercada", "si");
  const seAcerco = await vigilarAcercamiento(page);
  await page.locator('button[data-punto-parte="Cuello izquierdo"]').click();
  /* Tocar pregunta la posición exacta (2026-12-04): se elige la más usada. */
  await elegirAlSoltar(page, null);
  /* Dura 1.6 s y regresa solo: se pregunta si OCURRIÓ, no si sigue. */
  await expect.poll(seAcerco, { timeout: 10_000 }).toBe(true);
  await expect(ocupada(page, "Cuello izquierdo")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Cuello izquierdo:/ }).first()).toBeVisible();
});

test("el menú del punto enseña sus posiciones exactas más usadas del ERP y se elige una", async ({
  page,
}) => {
  await alDondeVa(page);
  const sku = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { sku: string }[] }[];
    } | null;
    return b?.partidas[0]?.renglones[0]?.sku ?? "";
  });
  const lista = await posicionesDelErp(sku, "Pecho izquierdo");
  expect(lista.length, `el ERP no trae «Pecho izquierdo» para ${sku}`).toBeGreaterThan(5);
  const delErp = new Map(lista.map((x) => [x.clave, x.descripcion]));

  /* Clic derecho al punto: a lo más 6, todas del ERP para ese pecho y de
   * logotipo (sin «TEXTO»). */
  await page.locator('button[data-punto-parte="Pecho izquierdo"]').click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  const top = await renglones.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  expect(top.length).toBeGreaterThan(0);
  expect(top.length).toBeLessThanOrEqual(6);
  for (const k of top) {
    expect(delErp.has(k), `${k} no es posición del ERP para el pecho izquierdo`).toBe(true);
    expect(delErp.get(k)!.toUpperCase()).not.toContain("TEXTO");
  }
  /* «Ver todas (N)»: las demás, también del ERP. */
  await menu.getByTestId("menu-del-punto-ver-todas").click();
  await expect.poll(() => renglones.count()).toBeGreaterThan(top.length);
  const todas = await renglones.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  for (const k of todas) expect(delErp.has(k), `${k} no es del pecho izquierdo`).toBe(true);

  /* Elegir una de las demás la deja asignada con su clave real, y sólo ésa. */
  const elegida = todas.find((k) => !top.includes(k))!;
  await menu.locator(`[data-clave="${elegida}"]`).click();
  /* Posición poco usada (2026-12-09): pide confirmar antes de cerrar. */
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toBeHidden();
  await expect.poll(() => clavesEnElPedido(page)).toEqual([elegida]);
  await expect(ocupada(page, "Pecho izquierdo")).toHaveCount(1);
  await expect(page.getByTestId("continuar-posiciones")).toBeEnabled();
});
