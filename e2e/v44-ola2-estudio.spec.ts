import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
} from "./entrar";

/* v44 · OLA 2 · LOTE B · Estudio de bordado.
 *  - S-H11: en 810×1080 las tres tarjetas de origen (4.1) van a la misma
 *    anchura que el selector «Logotipo · Texto»; antes eran una columna
 *    angosta al centro. La posición elegida en la tira, en tono bajo (borde
 *    navy, sin relleno navy).
 *  - R9: abrir «Tamaño y ajustes» responde rápido (event timing, umbral 16 ms,
 *    sin throttling). Meta < 120 ms; el tope del spec es holgado (150 ms). */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function alLogotipo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

test.describe("810×1080", () => {
  test.use({ viewport: { width: 810, height: 1080 }, hasTouch: true });

  test("4.1: las tarjetas de origen miden lo que el selector Logotipo/Texto", async ({ page }) => {
    test.setTimeout(240_000);
    await alLogotipo(page);
    await page.waitForTimeout(900);

    const selector = (await page.getByTestId("que-va-en-la-posicion").boundingBox())!;
    const tarjetas = await page
      .locator('[data-testid="de-donde-sale"] .tela-burbujas > *')
      .evaluateAll((ns) =>
        ns.map((n) => {
          const r = n.getBoundingClientRect();
          return { izq: r.left, der: r.right, arriba: r.top };
        }),
      );
    expect(tarjetas.length).toBeGreaterThanOrEqual(3);
    const izq = Math.min(...tarjetas.map((t) => t.izq));
    const der = Math.max(...tarjetas.map((t) => t.der));
    expect(Math.abs(der - izq - selector.width), "ancho de las tarjetas = selector").toBeLessThan(
      4.01,
    );
    expect(Math.abs(izq - selector.x), "mismo borde izquierdo").toBeLessThan(4.01);
    /* Un solo renglón: ninguna baja a una columna. */
    expect(new Set(tarjetas.map((t) => Math.round(t.arriba))).size).toBe(1);
  });

  test("tira de posiciones: la elegida sin relleno navy", async ({ page }) => {
    test.setTimeout(240_000);
    await alLogotipo(page);
    await page.getByTestId("ver-indice").click();
    await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
    await page
      .locator('[data-testid="de-donde-sale"] ul button')
      .first()
      .click({ timeout: 15_000 });
    await aceptarRecodificacionSiAparece(page);
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    const chip = page.locator('[data-testid="tira-de-posiciones"] button[aria-pressed="true"]');
    /* La tira sólo se pinta fuera de 4.3; si no está, no hay nada que medir. */
    test.skip((await chip.count()) === 0, "la tira no se pinta en este sub-paso");
    const { fondo, navy } = await chip.first().evaluate((b) => {
      const prueba = document.createElement("span");
      prueba.style.color = "var(--tela-navy)";
      document.body.append(prueba);
      const navy = getComputedStyle(prueba).color;
      prueba.remove();
      return { fondo: getComputedStyle(b).backgroundColor, navy };
    });
    expect(fondo).not.toBe(navy);
  });
});

test.describe("1920×1080", () => {
  test.use({ viewport: { width: 1920, height: 1080 }, hasTouch: false });

  test("abrir «Tamaño y ajustes» responde en menos de 150 ms (meta 120)", async ({ page }) => {
    /* El toque que mide ya no existe para quien atiende: la pestaña «Posición»
     * está oculta dentro del estudio (Diego, 2026-12-02, `estudio-v47.css`) y
     * con un bordado puesto «Tamaño y ajustes» se abre solo (`abrirAjustesSolo`,
     * `Editor.tsx`); sólo `aPosiciones` —el botón oculto— lo deja cerrado. La
     * prueba pasaba mandando el clic al botón oculto. */
    test.fixme(
      true,
      "«Tamaño y ajustes» cerrado con un bordado puesto sólo se alcanza con la pestaña «Posición», oculta desde el 2-dic: no hay toque real que medir, 2026-12-15",
    );
    test.setTimeout(240_000);
    await alLogotipo(page);
    await page.getByTestId("ver-indice").click();
    await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
    await page
      .locator('[data-testid="de-donde-sale"] ul button')
      .first()
      .click({ timeout: 15_000 });
    await aceptarRecodificacionSiAparece(page);
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");

    /* Se regresa a «Posición» y se mide sólo el toque que vuelve a abrir
     * «Tamaño y ajustes». Tres tomas; cuenta la peor. */
    const peores: number[] = [];
    for (let i = 0; i < 3; i++) {
      /* La pestaña «Posición» ya no se pinta dentro del estudio (Diego,
       * 2026-12-02, `estudio-v47.css`) y poner otra posición vuelve sola a
       * «Tamaño y ajustes»: el botón sigue en el DOM, así que se le manda el
       * clic para cerrar los ajustes y medir el toque REAL que los abre. */
      await page.getByTestId("pestana-posicion").dispatchEvent("click");
      await expect(page.getByTestId("pestana-posicion")).toHaveAttribute("aria-selected", "true");
      await page.waitForTimeout(700);
      await page.evaluate(() => {
        const w = window as unknown as { __eventos: number[]; __obs?: PerformanceObserver };
        w.__obs?.disconnect();
        w.__eventos = [];
        const obs = new PerformanceObserver((lista) => {
          for (const e of lista.getEntries())
            if (["pointerdown", "pointerup", "mousedown", "mouseup", "click"].includes(e.name))
              w.__eventos.push(e.duration);
        });
        obs.observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
        w.__obs = obs;
      });
      const tamano = page.getByTestId("continuar-posiciones");
      await tamano.click();
      await expect(tamano).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
      await page.waitForTimeout(1000);
      const durs = await page.evaluate(
        () => (window as unknown as { __eventos: number[] }).__eventos,
      );
      peores.push(durs.length ? Math.max(...durs) : 0);
    }
    const peor = Math.max(...peores);
    test.info().annotations.push({
      type: "INP «Tamaño y ajustes»",
      description: `${peores.join(" · ")} ms (peor ${peor} ms; meta < 120 ms)`,
    });
    console.log(`[R9] abrir «Tamaño y ajustes»: ${peores.join(" · ")} ms`);
    expect(peor, "duración del toque (event timing)").toBeLessThan(150);
  });
});
