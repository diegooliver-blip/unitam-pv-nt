import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
} from "./entrar";

/* v72 · FLUIDEZ DEL ARRASTRE (prompt v44, bloque 8). Medición, no regresión:
 * corre sólo con FLUIDEZ=1 y en Chromium (CDP).
 *
 *   FLUIDEZ=1 npx playwright test e2e/v72-fluidez-del-arrastre.spec.ts --project=horizontal-1920x1080
 *
 * CPU limitada ×4, arrastre de 3 s desde la tira por encima de la prenda
 * (pasa por varios puntos), y se cuentan: tareas largas (> 50 ms, Long Tasks
 * API), cuadros por segundo (requestAnimationFrame) y layouts forzados
 * (eventos «Layout» de la traza con pila de JavaScript = lectura síncrona). */

test.skip(!process.env["FLUIDEZ"], "Medición: sólo con FLUIDEZ=1");

async function alEstudio(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

test("arrastre de 3 s con la CPU ×4: tareas largas, cuadros por segundo y layouts forzados", async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName !== "chromium", "CDP sólo en Chromium");
  test.setTimeout(180_000);
  await alEstudio(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toBeVisible();
  const puntos = await page.getByTestId("posicion-libre-en-la-prenda").evaluateAll((ns) =>
    ns.map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  expect(puntos.length).toBeGreaterThan(2);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(() => {
    const w = window as unknown as { __largas: number[]; __cuadros: number[]; __midiendo: boolean };
    w.__largas = [];
    w.__cuadros = [];
    w.__midiendo = false;
    new PerformanceObserver((l) => {
      if (w.__midiendo) for (const e of l.getEntries()) w.__largas.push(e.duration);
    }).observe({ type: "longtask", buffered: false });
    const cuadro = (t: number) => {
      if (w.__midiendo) w.__cuadros.push(t);
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  });

  const eventos: { name: string; ph: string; args?: { beginData?: { stackTrace?: unknown } } }[] =
    [];
  cdp.on("Tracing.dataCollected", (d: { value: typeof eventos }) => eventos.push(...d.value));
  const fin = new Promise<void>((r) => cdp.once("Tracing.tracingComplete", () => r()));

  /* Referencia: los cuadros por segundo de la página QUIETA, mismas condiciones. */
  const reposo = await page.evaluate(
    () =>
      new Promise<number>((r) => {
        const ts: number[] = [];
        const f = (t: number) => {
          ts.push(t);
          if (t - ts[0]! < 1500) requestAnimationFrame(f);
          else r(((ts.length - 1) * 1000) / (t - ts[0]!));
        };
        requestAnimationFrame(f);
      }),
  );
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 - 12);
  await cdp.send("Tracing.start", {
    categories: "devtools.timeline,disabled-by-default-devtools.timeline",
    transferMode: "ReportEvents",
  });
  await page.evaluate(() => {
    (window as unknown as { __midiendo: boolean }).__midiendo = true;
  });
  /* 3 s a ~60 movimientos por segundo, de punto en punto. */
  const ruta = [...puntos, ...puntos.slice().reverse()];
  const MOVIMIENTOS = 180;
  const t0 = Date.now();
  let movimientos = 0;
  for (let i = 0; i < MOVIMIENTOS; i++) {
    const k = (i / MOVIMIENTOS) * (ruta.length - 1);
    const p = ruta[Math.floor(k)]!;
    const q = ruta[Math.min(ruta.length - 1, Math.floor(k) + 1)]!;
    const f = k - Math.floor(k);
    await page.mouse.move(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f);
    movimientos++;
    const espera = t0 + ((i + 1) * 3000) / MOVIMIENTOS - Date.now();
    if (espera > 0) await page.waitForTimeout(espera);
  }
  const duracion = Date.now() - t0;
  const medido = await page.evaluate(() => {
    const w = window as unknown as { __largas: number[]; __cuadros: number[]; __midiendo: boolean };
    w.__midiendo = false;
    return { largas: w.__largas, cuadros: w.__cuadros };
  });
  await cdp.send("Tracing.end");
  await fin;
  await page.mouse.move(5, 1075, { steps: 3 });
  await page.mouse.up();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  const c = medido.cuadros;
  const fps = c.length > 1 ? ((c.length - 1) * 1000) / (c[c.length - 1]! - c[0]!) : 0;
  const layouts = eventos.filter((e) => e.name === "Layout" && e.ph !== "E");
  const forzados = layouts.filter((e) => e.args?.beginData?.stackTrace);
  const resultado = {
    duracionMs: duracion,
    movimientos,
    tareasLargas: medido.largas.length,
    tareaMasLargaMs: Math.round(Math.max(0, ...medido.largas)),
    fps: Math.round(fps * 10) / 10,
    fpsEnReposo: Math.round(reposo * 10) / 10,
    layouts: layouts.length,
    layoutsForzados: forzados.length,
    layoutsForzadosPorMovimiento: Math.round((forzados.length / movimientos) * 100) / 100,
  };
  console.log("FLUIDEZ", JSON.stringify(resultado));
  await info.attach("fluidez", {
    body: JSON.stringify(resultado, null, 2),
    contentType: "application/json",
  });
});
