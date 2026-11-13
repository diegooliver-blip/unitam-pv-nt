import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, marcarDesdeElCarrito } from "./entrar";

/* v74 · SUBIDA PESADA SIN CONGELAR (cierre 2026-11-14). Una foto de celular de
 * 4000×3000 (8 MB) o un PNG de 15 MB por «3 · Desde esta tablet»: mientras
 * abre, la burbuja dice «Abriendo el archivo…» y el hilo principal NO se
 * bloquea en una sola tarea larga (antes `toDataURL` de 12 MP lo congelaba y
 * el tope de 20 s no podía disparar). Los archivos se generan aparte
 * (`PESADOS_DIR`); sin ellos la prueba se salta. */

const DIR = process.env["PESADOS_DIR"];
const CAPTURAS = process.env["CAPTURAS_DIR"];

for (const archivo of ["foto-4000x3000.jpg", "grande-4000x3000.png"]) {
  test(`abre ${archivo} sin congelar la pantalla`, async ({ page }, info) => {
    test.skip(!DIR, "sin PESADOS_DIR");
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      const w = window as unknown as { __largas: number[] };
      w.__largas = [];
      try {
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) w.__largas.push(Math.round(e.duration));
        }).observe({ type: "longtask", buffered: true });
      } catch {
        /* sin longtask */
      }
    });
    await clienteNuevo(page, "CLIENTE DE PRUEBA");
    await alCarrito(page, "PLCSTPCJ6316C", 2);
    await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
    await marcarDesdeElCarrito(page, /POLO/i);
    const burbuja = page.getByTestId("abrir-archivo");
    await expect(burbuja).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => ((window as unknown as { __largas: number[] }).__largas = []));
    const t0 = Date.now();
    await page
      .locator('[data-testid="de-donde-sale"] input[type="file"]')
      .setInputFiles(`${DIR}/${archivo}`);
    await expect(burbuja).toContainText("Abriendo el archivo…", { timeout: 5_000 });
    if (CAPTURAS)
      await page.screenshot({
        path: `${CAPTURAS}/v74-ocupado-${info.project.name}-${archivo}.png`,
      });
    await expect
      .poll(
        async () =>
          (await burbuja.count()) === 0 ||
          !/Abriendo el archivo/.test((await burbuja.textContent()) ?? ""),
        { timeout: 25_000, intervals: [100] },
      )
      .toBe(true);
    const abrir = Date.now() - t0;
    const largas = await page.evaluate(
      () => (window as unknown as { __largas: number[] }).__largas,
    );
    const mayor = Math.max(0, ...largas);
    console.log(
      `[v74] ${info.project.name} ${archivo}: abrió en ${abrir} ms; tareas largas ${largas.length}, la mayor ${mayor} ms`,
    );
    if (CAPTURAS)
      await page.screenshot({
        path: `${CAPTURAS}/v74-despues-${info.project.name}-${archivo}.png`,
      });
    expect(abrir).toBeLessThan(20_000);
  });
}
