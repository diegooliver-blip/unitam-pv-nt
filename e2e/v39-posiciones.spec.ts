import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  claveDelTextoSiFalta,
  abrirTalla,
  clienteNuevo,
  letraYColorDelTexto,
  aceptarRecodificacionSiAparece,
} from "./entrar";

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
 *  (4.2) llega tras elegir qué se borda. Un texto basta para llegar. */
async function alDondeVa(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Un texto" }).click();
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();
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

test("cada posición, de las de siempre y de las del catálogo, se aplica y se ve", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE POSICIONES");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await alDondeVa(page);

  /* Sin la pregunta «¿en cuál vas a bordar?»: directo a dónde va. */
  await expect(page.getByText("¿Qué prendas van a llevar bordado?")).toHaveCount(0);
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");
  /* Desde 2026-10-13 bolsa, bajo la bolsa, inferior y puño viven en el
   * «+posiciones» de su pecho o su manga: puede no quedar «Más partes». */
  if (await page.getByTestId("mas-partes").count()) await page.getByTestId("mas-partes").click();

  const interruptores = page.getByTestId("paso-2").getByRole("switch");
  const nombres = (await interruptores.allInnerTexts()).map((t) => t.split("\n")[0]!.trim());
  /* Las cinco de siempre y, del catálogo del polo, los dos lados del cuello. */
  for (const n of [
    "Pecho izquierdo",
    "Espalda",
    "Manga derecha",
    "Manga izquierda",
    "Cuello izquierdo",
    "Cuello derecho",
  ]) {
    expect(nombres).toContain(n);
  }

  const aplicadas: string[] = [];
  for (const nombre of nombres) {
    const sw = page.getByTestId(`parte-${nombre.replace(/\s+/g, "-")}`);
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    aplicadas.push(nombre);

    /* La prenda la enseña: la marca enfocada es ESA posición… */
    const marca = page.getByTestId("posicion-enfocada-en-la-prenda");
    await expect(marca).toHaveAttribute("data-posicion", nombre);
    await expect(marca).toBeVisible();
    /* …y la etiqueta de la vista la nombra (cambió sola a su vista). */
    await expect(page.getByTestId("etiqueta-de-la-vista")).toContainText(nombre);

    /* El pedido la guardó, junto con todas las anteriores. */
    await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length);
  }

  /* «Espalda» es UNA sola fila (Diego, 2026-10-07): cuello, alta y baja de
   * atrás viven en su «+posiciones», no hay filas sueltas. Apagarla baja del
   * pedido TODAS sus posiciones de atrás y la marca de la prenda. */
  expect(nombres).not.toContain("Cuello espalda");
  expect(nombres).not.toContain("Espalda baja");
  const espalda = page.getByTestId("parte-Espalda");
  await espalda.click();
  await expect(espalda).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length - 1);
  await expect(page.locator('[data-posicion="Espalda"].prenda-marca')).toHaveCount(0);

  /* Apagar otra la quita del pedido y de la prenda. */
  const manga = page.getByTestId("parte-Manga-derecha");
  await manga.click();
  await expect(manga).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length - 2);
  await expect(page.locator('[data-posicion="Manga derecha"].prenda-marca')).toHaveCount(0);
});

test("el cuello acerca la prenda y señala dónde va el bordado", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CUELLO");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await alDondeVa(page);

  const lente = page.locator(".prenda-lente");
  await expect(lente).not.toHaveAttribute("data-acercada", "si");
  await page.getByTestId("parte-Cuello-izquierdo").click();
  await expect(lente).toHaveAttribute("data-acercada", "si");
  /* LOGOTIPO PRIMERO (2026-10-15): la posición ya no llega vacía —el pin
   * «Logo aquí» solo se pinta en una posición sin nada—: lo que la señala
   * ahora es el bordado mismo, dibujado en el cuello acercado. */
  await expect(
    page.getByRole("button", { name: /^Cuello izquierdo: Texto: .UNITAM./ }),
  ).toBeVisible();

  /* Al apagarlo, la prenda vuelve a la vista entera. */
  await page.getByTestId("parte-Cuello-izquierdo").click();
  await expect(lente).not.toHaveAttribute("data-acercada", "si");
});

test("«Dónde va» enseña, por parte, sus posiciones exactas más usadas del ERP y se elige una", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE POSICION EXACTA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  /* LOGOTIPO PRIMERO (Diego, 2026-10-15): 4.1 Logotipo, luego 4.2 «Dónde va».
   * Un LOGOTIPO de la base, no un texto: con texto cada parte sólo enseña sus
   * posiciones de TEXTO y no hay top-5 que comparar. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();

  /* Lo que el ERP dice de esta prenda (`mapa-de-posiciones.ts`, que sale de
   * `pvuPosicionPrenda` y su `num_usos`): las claves de cada parte y sus usos. */
  const sku = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { sku: string }[] }[];
    } | null;
    return b?.partidas[0]?.renglones[0]?.sku ?? "";
  });
  const lista = await posicionesDelErp(sku, "Pecho izquierdo");
  expect(lista.length, `el ERP no trae «Pecho izquierdo» para ${sku}`).toBeGreaterThan(5);
  const delErp = new Map<string, { usos: number; descripcion: string }>();
  for (const x of lista)
    delErp.set(x.clave, { usos: x.reciente ?? x.usos ?? 0, descripcion: x.descripcion });

  /* «Más posiciones» DEL PECHO IZQUIERDO (Diego, 2026-10-21): plegado; abre
   * sus 3 más usadas y su «Más sub posiciones» el resto. Todas del ERP, de
   * logotipo (sin «TEXTO»), por uso. */
  const mas = page.getByTestId("mas-posiciones-Pecho-izquierdo");
  await expect(mas).toHaveAttribute("aria-expanded", "false");
  await mas.click();
  await expect(mas).toHaveAttribute("aria-expanded", "true");
  const top = page.locator('[data-testid="posicion-top"][data-fila="Pecho izquierdo"]');
  const clavesTop = await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  expect(clavesTop.length).toBeLessThanOrEqual(3);
  for (const k of clavesTop) {
    expect(delErp.has(k), `${k} no es posición del ERP para el pecho izquierdo`).toBe(true);
    expect(delErp.get(k)!.descripcion.toUpperCase()).not.toContain("TEXTO");
  }
  /* El orden es el uso de 6 meses; mientras falte, num_usos del catálogo. */
  const uso = (k: string) => delErp.get(k)!.usos;
  const usosTop = clavesTop.map(uso);
  expect(usosTop).toEqual([...usosTop].sort((a, b) => b - a));
  await page.locator('[data-testid="mas-sub-posiciones"][data-fila="Pecho izquierdo"]').click();

  /* Abajo, las demás del pecho izquierdo bajo su principal: todas del ERP, y
   * ninguna se usa más que la última del top. */
  const todas = page
    .locator('[data-testid="sub-posiciones-de"][data-fila="Pecho izquierdo"]')
    .getByTestId("posicion-especifica");
  await expect(todas.first()).toBeVisible();
  const clavesTodas = await todas.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  for (const k of clavesTop) expect(clavesTodas).not.toContain(k);
  const minTop = usosTop.length > 0 ? Math.min(...usosTop) : Infinity;
  for (const k of clavesTodas) {
    expect(delErp.has(k), `${k} no es posición del ERP para el pecho izquierdo`).toBe(true);
    expect(uso(k)).toBeLessThanOrEqual(minTop);
  }

  /* Elegir una de las demás la deja asignada con su clave real del ERP, y
   * sólo ésa; el desplegable se cierra. */
  const elegida = clavesTodas[0]!;
  const opcion = todas.and(page.locator(`[data-clave="${elegida}"]`));
  await opcion.click();
  await expect(mas).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("parte-Pecho-izquierdo")).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => clavesEnElPedido(page)).toEqual([elegida]);
  await expect(page.getByTestId("continuar-posiciones")).toBeEnabled();
});
