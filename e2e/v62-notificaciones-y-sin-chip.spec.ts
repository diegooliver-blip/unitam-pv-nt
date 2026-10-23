import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

const pasoDelFlujo = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");

/* v62 · NOTIFICACIONES DE RESTRICCIONES Y SIN NÚMEROS DE PASO (Diego, 2026-10-23).
 * 1. El chip «4.1 · Logotipo» junto al logo ya no existe en ninguna pantalla;
 *    el paso vivo sigue en <html data-paso-del-flujo>.
 * 2. Cuando el sistema ajusta solo (logo que rebasa la máxima), sale el aviso
 *    breve «Restricción identificada · …», se va solo en ~2 s y queda en la
 *    lista de la campana, una sola vez (`lib/notificaciones.ts`). */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("sin chip de paso; el ajuste a la máxima avisa y queda en la campana", async ({ page }) => {
  /* El aviso dura 1.8 s: se registra cada vez que aparece, sin carreras. */
  await page.addInitScript(() => {
    const vistos: string[] = [];
    (window as unknown as { __avisos: string[] }).__avisos = vistos;
    new MutationObserver(() => {
      const el = document.querySelector('[data-testid="aviso-restriccion"]');
      const t = el?.textContent ?? "";
      if (t && vistos[vistos.length - 1] !== t) vistos.push(t);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await clienteNuevo(page, "CLIENTE CAMPANA");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 200;
    c.height = 100;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.fillRect(10, 10, 180, 80);
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = {
      modo: "imagen",
      logo: "arte-prueba-max",
      logoNombre: c.toDataURL("image/png"),
      arteDelCliente: true,
      tamano: "grande",
      tipo: "Bordado dry action",
      arte: { anchoCm: 60, altoCm: 30, medidaFijada: true },
      texto: {
        texto: "",
        fuente: "Normal",
        colorHex: "#081d3e",
        altoLetraCm: 1,
        hiloClave: null,
        tipoLetra: null,
      },
      descripcion: "LOGO GIGANTE",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  });
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  await irAlCierre(page, "pedido").catch(() => {});
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("5.1");
  await page.getByTitle("Regresar un paso").click();
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("4.3");
  await page.evaluate(() => window.history.back());
  await expect.poll(() => pasoDelFlujo(page), { timeout: 15_000 }).toBe("4.2");
  /* Ningún paso pinta el chip. */
  await expect(page.getByTestId("paso-actual")).toHaveCount(0);
  await expect(page.getByText(/^\s*4\.2 · Estudio de bordado\s*$/)).toHaveCount(0);

  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("ajustado-a-la-maxima")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __avisos: string[] }).__avisos))
    .toContainEqual(
      expect.stringMatching(
        /Restricción identificada.*Ajustado a [\d.]+ × [\d.]+ cm, la máxima de/,
      ),
    );
  /* Se va solo. */
  await expect(page.getByTestId("aviso-restriccion")).toHaveCount(0, { timeout: 4000 });
  await page.screenshot({ path: process.env["CAPTURA_V62"] ?? "test-results/v62-sin-chip.png" });

  await page.getByTestId("campana-de-alertas").click();
  const lista = page.getByTestId("restricciones-de-la-campana").getByTestId("restriccion");
  await expect(lista.filter({ hasText: /Ajustado a .* la máxima de/ })).toHaveCount(1);
  await page.screenshot({
    path: process.env["CAPTURA_V62_CAMPANA"] ?? "test-results/v62-campana.png",
  });
});
