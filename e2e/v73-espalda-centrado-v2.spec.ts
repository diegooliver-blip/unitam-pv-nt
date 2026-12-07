import { expect, test, type Page } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  sembrarSesion,
} from "./entrar";

/* v73 · ESPALDA = «LOGOTIPO ESPALDA CENTRADO», v2 (Diego, 2026-11-14).
 *
 * Con las prendas reales del caso de producción (camisa CACSML0A2414C, polo
 * PLCSTPCJ6301C): soltar desde la tira en CADA punto del cuerpo de atrás (no el
 * cuello) deja el logotipo en la centrada (0803R2 / 0803B8: la descripción EXACTA «LOGOTIPO ESPALDA CENTRADO»). Tras asignar, el
 * punto de esa posición y los encimados con él ya no se ven como libres; los
 * demás vacíos siguen (un punto libre agrega, regla del 23-oct). Un logotipo de
 * otra sucursal no cambia de medida al pasar a la espalda.
 *
 * Si `ESPALDA_ERP_CAMISA` apunta a la captura de producción de /erp/posiciones,
 * se sirve con `page.route` (las respuestas del bridge del ERP vivo). */

test.beforeEach(() => test.slow());

const CASOS = [
  { prenda: "CACSML0A2414C", centrada: "0803R2" },
  { prenda: "PLCSTPCJ6301C", centrada: "0803B8" },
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
  await page.locator("button[data-bordar]").click();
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

type Caja = { parte: string; x: number; y: number; w: number };
/** Puntos libres de atrás que de verdad se ven (caja, visibilidad y opacidad). */
const cajas = (page: Page) =>
  page
    .locator('[data-testid="posicion-libre-en-la-prenda"][data-punto-parte^="Espalda#"]')
    .evaluateAll((ns) =>
      ns
        .map((n) => {
          const e = n as HTMLElement;
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          const visible =
            r.width > 0 && cs.visibility !== "hidden" && cs.display !== "none" && +cs.opacity > 0;
          return {
            parte: e.dataset["puntoParte"]!,
            x: r.x + r.width / 2,
            y: r.y + r.height / 2,
            w: r.width,
            visible,
          };
        })
        .filter((c) => c.visible)
        .map(({ visible: _v, ...c }) => c),
    ) as Promise<Caja[]>;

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
        await sembrarSesion(page);
        await page.goto("/");
        await page.evaluate(() => localStorage.clear());
        await alEstudio(page, caso.prenda);
      }
      const p = page.locator(`[data-punto-parte="${partes[i]}"]`);
      const r = (await p.boundingBox())!;
      const posAntes = await cajas(page);
      await arrastrar(page, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      await expect.poll(async () => Object.keys(await elecciones(page))).toContain(caso.centrada);
      await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
      /* El punto de la centrada (y sus encimados) ya no se ve libre; los demás vacíos sí. */
      await expect(
        page.locator(
          `[data-testid="posicion-libre-en-la-prenda"][data-punto-parte="Espalda#${caso.centrada}"]`,
        ),
      ).toHaveCount(0);
      /* Ningún punto LIBRE visible queda en el sitio de la centrada ni encimado
       * con ella (el marcador ocupado es invisible pero «visible» para
       * Playwright: por eso se mide la geometría, no `toBeHidden`). */
      const libresDespues = await cajas(page);
      /* El sitio de la centrada se mide DESPUÉS (la vista cambia de encuadre al
       * asignar): es la caja de su marcador ocupado. */
      const oc = (await page
        .locator(
          `[data-testid="posicion-ocupada-en-la-prenda"][data-punto-parte="Espalda#${caso.centrada}"]`,
        )
        .first()
        .boundingBox())!;
      expect(oc, "la centrada tiene su marcador ocupado").toBeTruthy();
      /* «ENCIMADO» ES PUNTO SOBRE PUNTO (DEFINIDO 2026-11-14, v73 v2: «el punto
       * de esa posición y los encimados con él»; en la app, `encimadas` = el
       * mismo lugar). La caja de cada punto es su blanco táctil de 44 px, más
       * grande que el punto verde que se ve: en la polo, «Espalda#080198» queda
       * a 33 px de la centrada —se ven como dos puntos distintos— y sus blancos
       * se tocan. Esa es otra posición legítima que AGREGA un segundo logotipo
       * (regla del 23-oct) y v63-puntos-siempre-y-mover la exige libre. Un
       * punto está encimado con otro si su centro cae dentro del radio del
       * otro; la misma regla para «antes» y «después». */
      const centro: Caja = {
        parte: caso.centrada,
        x: oc.x + oc.width / 2,
        y: oc.y + oc.height / 2,
        w: oc.width,
      };
      const encimadas = (p: Caja, q: Caja) =>
        Math.hypot(p.x - q.x, p.y - q.y) < Math.min(p.w, q.w) / 2;
      const encima = (c: Caja) => encimadas(c, centro);
      const encimados = libresDespues.filter(encima).map((c) => c.parte);
      expect(encimados, "libres encima de la centrada").toEqual([]);
      /* Los demás vacíos (no encimados con la centrada) siguen libres. */
      for (const otra of partes.filter((x) => x !== `Espalda#${caso.centrada}`)) {
        /* Encimada ANTES (mismo encuadre que el punto de la centrada): se apaga con ella. */
        const b = posAntes.find((c) => c.parte === otra);
        const ca = posAntes.find((c) => c.parte === `Espalda#${caso.centrada}`);
        if (b && ca && encimadas(b, ca)) continue;
        expect(
          libresDespues.map((c) => c.parte),
          `${otra} sigue libre`,
        ).toContain(otra);
      }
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
