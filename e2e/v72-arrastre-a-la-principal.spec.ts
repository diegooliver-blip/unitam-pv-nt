import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  arrastrarAlPunto,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  elegirAlSoltar,
} from "./entrar";

/* v72 · ARRASTRAR CAE EN LA POSICIÓN PRINCIPAL DE LA ZONA (prompt v44, Diego
 * 2026-11-09: «soltar el logo en el lado derecho del pecho → Pecho derecho, la
 * 1», nunca una subposición con restricciones que bloquean editarlo).
 *
 * Por el camino de Diego: catálogo → bordado → estudio, y arrastre REAL con el
 * puntero desde la tira de logotipos hasta cada punto de la prenda, al centro
 * y a 4 puntos más dentro de su imán. Lo esperado sale de la MISMA función
 * pura (`posicionPrincipal`) con los datos reales. */

test.beforeEach(() => test.slow());

type Esperadas = {
  frente: Record<string, string | null>;
  clavesDeFila: Record<string, string[]>;
  zona: Record<string, string[]>;
  espalda: (string | null)[];
};
/** Lo esperado, de la MISMA función pura, con los datos reales (ver
 *  `e2e/principal-esperada.ts`: Playwright no carga los JSON de `src/`). */
const esperadasDe = (sku: string, talla: string): Esperadas =>
  JSON.parse(
    execFileSync(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "e2e/principal-esperada.ts", sku, talla],
      { encoding: "utf8" },
    ),
  ) as Esperadas;

async function alEstudio(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

type Borrador = {
  partidas: { renglones: { sku: string; talla: string; elecciones: Record<string, unknown> }[] }[];
};
const borrador = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide")); // guarda ya lo pendiente (400 ms)
    return JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as Borrador | null;
  });
const claves = async (page: Page) =>
  Object.keys((await borrador(page))?.partidas[0]?.renglones[0]?.elecciones ?? {});

/** Arrastre real: de la tira al punto (dx, dy) del centro del destino. */
async function arrastrar(page: Page, destino: { x: number; y: number }) {
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(destino.x, destino.y, { steps: 14 });
  await page.mouse.up();
}

/** «LOGOTIPO ESPALDA CENTRADO» exacta de la polo (erp-posiciones-por-prenda.json). */
const CENTRADA_POLO = "0803B8";

const DESPLAZAMIENTOS: [number, number][] = [
  [0, 0],
  [22, 0],
  [-22, 0],
  [0, 22],
  [0, -22],
];

test("frente: cada zona, al centro y en 4 puntos más, cae en su posición principal", async ({
  page,
}, info) => {
  await alEstudio(page);
  const b = (await borrador(page))!;
  const { sku, talla } = b.partidas[0]!.renglones[0]!;
  const esp = esperadasDe(sku, talla);
  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  await expect(libres.first()).toBeVisible();
  const zonas = (await libres.evaluateAll((ns) =>
    ns.map((n) => (n as HTMLElement).dataset["posicion"] ?? ""),
  )) as string[];
  expect(zonas.length).toBeGreaterThan(2);
  const tabla: string[] = [];
  for (const zona of zonas) {
    const esperada = esp.frente[zona];
    if (!esperada) continue;
    for (const [dx, dy] of DESPLAZAMIENTOS) {
      /* La zona ya puesta se ve OCUPADA; se mide sobre su punto, libre u ocupado. */
      const punto = page
        .locator(
          `[data-testid="posicion-libre-en-la-prenda"][data-posicion="${zona}"], [data-testid="posicion-ocupada-en-la-prenda"][data-posicion="${zona}"]`,
        )
        .first();
      /* Poner manga o cuello gira la prenda a su vista: se regresa al frente,
       * donde se midieron las zonas. */
      await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Frente"]').click();
      /* Soltar en el punto pregunta la posición exacta (Diego, 30-nov): el menú
       * es el de ESA zona y trae su principal, que es la que se elige. */
      await arrastrarAlPunto(page, punto, dx, dy);
      await elegirAlSoltar(page, zona, esperada);
      await expect.poll(() => claves(page)).toContain(esperada);
      tabla.push(`${zona} (${dx},${dy}) → ${esperada}`);
    }
    /* Ninguna subposición de la zona quedó puesta sin pedirla. */
    const puestas = (await claves(page)).filter((c) => esp.clavesDeFila[zona]!.includes(c));
    expect(puestas, `${zona}: sólo la principal`).toEqual([esperada]);
  }
  await page.screenshot({ path: info.outputPath("frente.png") });
  await info.attach("barrido-frente", { body: tabla.join("\n"), contentType: "text/plain" });
});

test("espalda: cada región de atrás cae en SU principal", async ({ page }, info) => {
  await alEstudio(page);
  const b = (await borrador(page))!;
  const { sku, talla } = b.partidas[0]!.renglones[0]!;
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  const puntos = page.getByTestId("posicion-libre-en-la-prenda").and(page.locator("[data-clave]"));
  await expect(puntos.first()).toBeVisible();
  const principales = new Set(esperadasDe(sku, talla).espalda);
  const n = await puntos.count();
  for (let i = 0; i < n; i++) {
    const clave = (await puntos.nth(i).getAttribute("data-clave"))!;
    expect(principales.has(clave), `${clave} es la principal de su región`).toBe(true);
  }
  for (let i = 0; i < n; i++) {
    const p = page
      .getByTestId("posicion-libre-en-la-prenda")
      .and(page.locator("[data-clave]"))
      .first();
    if (!(await p.count())) break;
    const clave = (await p.getAttribute("data-clave"))!;
    const zona = (await p.getAttribute("data-posicion")) ?? "";
    /* Decisión 2026-11-14: mientras «LOGOTIPO ESPALDA CENTRADO» (0803B8 en la
     * polo) esté libre, cualquier punto del cuerpo de atrás cae en ella; ya
     * puesta, un punto libre agrega en su propia posición. */
    const destino =
      !/cuello/i.test(zona) && !(await claves(page)).includes(CENTRADA_POLO)
        ? CENTRADA_POLO
        : clave;
    const r = (await p.boundingBox())!;
    await arrastrar(page, { x: r.x + r.width / 2 + 10, y: r.y + r.height / 2 - 10 });
    /* Soltar en el punto pregunta la posición exacta (Diego, 30-nov): se
     * elige la que le toca a ese punto. */
    await elegirAlSoltar(page, null, destino);
    /* La alarma de «posición poco usada» (2026-12-09) a veces tarda más que la
     * espera del ayudante común: se confirma en cuanto sale. */
    await expect
      .poll(async () => {
        const si = page.getByTestId("alarma-posicion-confirmar");
        if (await si.isVisible()) await si.click();
        return claves(page);
      })
      .toContain(destino);
  }
  await page.screenshot({ path: info.outputPath("espalda.png") });
});

test("soltar fuera de la prenda no cambia nada; el nombre de la zona va arriba del dedo", async ({
  page,
}) => {
  await alEstudio(page);
  const antes = await claves(page);
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y - 20, { steps: 4 });
  /* Sobre el pecho derecho: la etiqueta dice la zona y va ARRIBA del dedo. */
  const punto = page
    .getByTestId("posicion-libre-en-la-prenda")
    .and(page.locator('[data-posicion="Pecho derecho"]'));
  const r = (await punto.boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 10 });
  const etiqueta = page.getByTestId("zona-bajo-el-dedo");
  await expect(etiqueta).toHaveText("Pecho derecho");
  const e = (await etiqueta.boundingBox())!;
  expect(e.y + e.height).toBeLessThan(r.y + r.height / 2);
  /* …y se suelta en una esquina vacía de la pantalla. */
  await page.mouse.move(5, 1075, { steps: 10 });
  await expect(etiqueta).toHaveCount(0);
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await claves(page)).toEqual(antes);
});

test("una subposición escogida a propósito sigue; «Pasar a Pecho derecho 1» la regresa a la principal", async ({
  page,
}, info) => {
  await alEstudio(page);
  const b = (await borrador(page))!;
  const { sku, talla } = b.partidas[0]!.renglones[0]!;
  const esp = esperadasDe(sku, talla);
  const esperada = esp.frente["Pecho derecho"]!;
  const deLaZona = esp.zona["Pecho derecho"]!.filter((c) => c !== esperada);
  const punto = page
    .getByTestId("posicion-libre-en-la-prenda")
    .and(page.locator('[data-posicion="Pecho derecho"]'));
  await punto.click({ button: "right" });
  const renglones = page.locator('[data-testid="menu-del-punto-renglon"]');
  await expect(renglones.first()).toBeVisible();
  /* Una subposición de la MISMA región (no la principal de otra región). */
  const sub = await renglones.evaluateAll(
    (ns, zona) =>
      ns.map((n) => (n as HTMLElement).dataset["clave"]!).find((c) => zona.includes(c)) ?? null,
    deLaZona,
  );
  test.skip(!sub, "Pecho derecho sin subposiciones en esta prenda");
  await page.locator(`[data-testid="menu-del-punto-renglon"][data-clave="${sub}"]`).first().click();
  /* Posición poco usada (2026-12-09): pide confirmar. */
  await confirmarPosicionPocoUsada(page);
  await expect.poll(() => claves(page)).toContain(sub!);
  /* R6: en el inspector del tamaño, el aviso dice que es subposición y
   * ofrece pasarla a la principal en un toque. */
  const seguir = page.getByTestId("continuar-posiciones");
  if (await seguir.isVisible().catch(() => false)) await seguir.click();
  const aviso = page.getByTestId("aviso-subposicion");
  await expect(aviso).toBeVisible();
  await expect(aviso).toHaveAttribute("data-principal", esperada);
  await expect(page.getByTestId("pasar-a-la-principal")).toHaveText("Pasar a Pecho derecho 1");
  await page.screenshot({ path: info.outputPath("subposicion.png") });
  await page.getByTestId("pasar-a-la-principal").click();
  await expect.poll(() => claves(page)).toContain(esperada);
  expect(await claves(page)).not.toContain(sub!);
  await expect(aviso).toHaveCount(0);
});
