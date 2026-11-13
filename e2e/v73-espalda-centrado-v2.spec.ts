import { expect, test, type Page } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
} from "./entrar";

/* v73 · ESPALDA = «LOGOTIPO ESPALDA CENTRADO», v2 (Diego, 2026-11-14).
 *
 * Con las prendas reales del caso de producción (camisa CACSML0A2414C, polo
 * PLCSTPCJ6301C): soltar desde la tira en CADA punto del cuerpo de atrás (no el
 * cuello) deja el logotipo en la centrada (0803R2 / 080198). Tras asignar, el
 * punto de esa posición y los encimados con él ya no se ven como libres; los
 * demás vacíos siguen (un punto libre agrega, regla del 23-oct). Un logotipo de
 * otra sucursal no cambia de medida al pasar a la espalda.
 *
 * Si `ESPALDA_ERP_CAMISA` apunta a la captura de producción de /erp/posiciones,
 * se sirve con `page.route` (las respuestas del bridge del ERP vivo). */

test.beforeEach(() => test.slow());

const CASOS = [
  { prenda: "CACSML0A2414C", centrada: "0803R2" },
  { prenda: "PLCSTPCJ6301C", centrada: "080198" },
] as const;

type Borrador = {
  partidas: {
    renglones: {
      sku: string;
      elecciones: Record<
        string,
        {
          tamano?: string;
          recodificar?: unknown;
          arte?: { anchoCm?: number; altoCm?: number };
        }
      >;
    }[];
  }[];
};
const borrador = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as Borrador | null;
  });
const elecciones = async (page: Page) =>
  (await borrador(page))?.partidas[0]?.renglones[0]?.elecciones ?? {};

async function servirErpReal(page: Page) {
  const f = process.env["ESPALDA_ERP_CAMISA"];
  if (!f || !existsSync(f)) return;
  const resp = (JSON.parse(readFileSync(f, "utf8")) as { resp: { url: string; body: unknown }[] })
    .resp;
  await page.route(/\/erp\/posiciones/, (route) => {
    const u = new URL(route.request().url());
    const r = resp.find((x) => {
      const v = new URL(x.url);
      return (
        v.pathname.endsWith(u.pathname.replace(/^.*\/erp\//, "/erp/")) &&
        v.searchParams.get("vista") === u.searchParams.get("vista") &&
        v.searchParams.get("clase") === u.searchParams.get("clase")
      );
    });
    return r ? route.fulfill({ json: r.body }) : route.continue();
  });
}

async function alEstudio(page: Page, prenda: string) {
  await servirErpReal(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill(prenda);
  await page.waitForTimeout(900);
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
}

/** Los puntos del cuerpo de atrás (no el cuello), libres. */
const delCuerpo = (page: Page) =>
  page.locator('[data-testid="posicion-libre-en-la-prenda"][data-punto-parte^="Espalda#"]');

async function arrastrar(page: Page, destino: { x: number; y: number }) {
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(destino.x, destino.y, { steps: 14 });
  await page.mouse.up();
}

for (const caso of CASOS) {
  test(`${caso.prenda}: cada punto del cuerpo de atrás cae en ${caso.centrada}`, async ({
    page,
  }, info) => {
    await alEstudio(page, caso.prenda);
    const puntos = delCuerpo(page);
    await expect(puntos.first()).toBeVisible();
    const partes = (await puntos.evaluateAll((ns) =>
      ns
        .filter((n) => !/cuello/i.test((n as HTMLElement).dataset["posicion"] ?? ""))
        .map((n) => (n as HTMLElement).dataset["puntoParte"]!),
    )) as string[];
    expect(partes.length).toBeGreaterThan(0);
    info.annotations.push({ type: "puntos-del-cuerpo", description: partes.join(", ") });

    /* (4) La lista de subposiciones del punto: dónde queda la centrada. */
    const primero = page.locator(`[data-punto-parte="${partes[0]}"]`);
    await primero.click({ button: "right" });
    const renglones = page.locator('[data-testid="menu-del-punto-renglon"]');
    if (
      await renglones
        .first()
        .isVisible({ timeout: 3000 })
        .catch(() => false)
    ) {
      const lista = await renglones.evaluateAll((ns) =>
        ns.map((n) => `${(n as HTMLElement).dataset["clave"]} ${n.textContent?.trim()}`),
      );
      info.annotations.push({ type: "lista-de-subposiciones", description: lista.join(" | ") });
      await page.screenshot({ path: info.outputPath(`lista-${caso.prenda}.png`) });
      await page.keyboard.press("Escape");
      await page.mouse.click(5, 5);
    }

    const pecho0 = Object.values(await elecciones(page))[0];
    for (let i = 0; i < partes.length; i++) {
      if (i > 0) {
        /* Estado limpio por punto: de nuevo desde cero. */
        await page.goto("about:blank");
        await page.goto("/");
        await page.evaluate(() => localStorage.clear());
        await alEstudio(page, caso.prenda);
      }
      const p = page.locator(`[data-punto-parte="${partes[i]}"]`);
      const r = (await p.boundingBox())!;
      await arrastrar(page, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      await expect.poll(async () => Object.keys(await elecciones(page))).toContain(caso.centrada);
      await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
      /* El punto de la centrada (y sus encimados) ya no se ve libre; los demás vacíos sí. */
      await expect(
        page.locator(
          `[data-testid="posicion-libre-en-la-prenda"][data-punto-parte="Espalda#${caso.centrada}"]`,
        ),
      ).toHaveCount(0);
      await expect(
        page.locator(
          `[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte="Espalda#${caso.centrada}"]`,
        ),
      ).toBeHidden();
      const libresDespues = (await page
        .locator('[data-testid="posicion-libre-en-la-prenda"][data-punto-parte^="Espalda#"]')
        .evaluateAll((ns) => ns.map((n) => (n as HTMLElement).dataset["puntoParte"]!))) as string[];
      for (const otra of partes.filter((x) => x !== `Espalda#${caso.centrada}`))
        expect(libresDespues, `${otra} sigue libre`).toContain(otra);
      /* (6) Medida congelada: el mismo logotipo, la misma medida y escalón. */
      const el = await elecciones(page);
      const pecho = Object.entries(el).find(([k]) => k !== caso.centrada)?.[1] ?? pecho0;
      const atras = el[caso.centrada]!;
      if (pecho?.recodificar && pecho.arte?.anchoCm) {
        await page.waitForTimeout(800);
        const atras2 = (await elecciones(page))[caso.centrada]!;
        expect(atras2.arte?.anchoCm).toBe(pecho.arte.anchoCm);
        expect(atras2.arte?.altoCm).toBe(pecho.arte.altoCm);
        expect(atras2.tamano).toBe(pecho.tamano);
      }
      void atras;
      await page.waitForTimeout(600);
      await page.screenshot({
        path: info.outputPath(`espalda-${caso.prenda}-${i}.png`),
      });
    }
  });
}
