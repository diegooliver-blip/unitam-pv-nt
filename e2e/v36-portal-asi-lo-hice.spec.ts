import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* «ASÍ LO HICE» (v38 · T2). Por el camino real de /logotipo: se sube un
 * logotipo sintético, el sistema lo prepara, y en «¿Así está bien?» el
 * recorrido paso a paso enseña la corrida de ESA foto. Se recorre a mano
 * (tocar un paso, adelante, atrás) y se comprueba que el recorte por puntos
 * pinta los vértices reales del trazo. (Pedida como v38-asi-lo-hice; vive con
 * prefijo v36-portal- porque es el dominio del portal.) */

const CAPTURAS = process.env["ASI_CAPTURAS"] ?? null;

test("así lo hice: la corrida real, paso por paso, con el recorte por puntos", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 600;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 900, 600);
    x.fillStyle = "rgb(28,58,122)";
    x.beginPath();
    x.arc(300, 300, 170, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(420, 200, 300, 200);
    x.fillStyle = "rgb(246,200,42)";
    x.beginPath();
    x.arc(300, 300, 80, 0, Math.PI * 2);
    x.fill();
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  const asi = page.getByTestId("asi-lo-hice");
  await expect(asi).toBeVisible({ timeout: 45_000 });
  await asi.scrollIntoViewIfNeeded();

  /* Cada paso tiene su botón de 44 px y su línea de mostrador. */
  const pasos = asi.locator('[data-testid^="asi-paso-"]');
  const n = await pasos.count();
  expect(n).toBeGreaterThanOrEqual(8);
  for (let k = 0; k < n; k++) {
    const caja = await pasos.nth(k).boundingBox();
    expect(caja!.height).toBeGreaterThanOrEqual(44);
  }

  const capturar = async (nombre: string) => {
    if (CAPTURAS) await asi.screenshot({ path: `${CAPTURAS}/asi-${nombre}.png` });
  };

  /* La detección: la caja sobre la foto, con su seguridad. */
  await asi.getByTestId("asi-paso-encontrar").click();
  await expect(asi).toHaveAttribute("data-reproduciendo", "no");
  await expect(asi.getByTestId("asi-linea")).toContainText(/Encontr|recortada/);
  await page.waitForTimeout(800);
  await capturar("1-deteccion");

  /* Adelante y atrás. */
  await asi.getByTestId("asi-adelante").click();
  await expect(asi).toHaveAttribute("data-paso", "enderezar");
  await asi.getByTestId("asi-atras").click();
  await expect(asi).toHaveAttribute("data-paso", "encontrar");

  /* Un paso sin imagen lo dice. */
  await asi.getByTestId("asi-paso-bordes").click();
  await expect(asi.getByTestId("asi-sin-imagen")).toContainText("Sin imagen todavía");
  await capturar("2-orillas-sin-imagen");

  await asi.getByTestId("asi-paso-contorno").click();
  await expect(asi.getByTestId("asi-contorno").locator("path").first()).toBeAttached();
  await page.waitForTimeout(1200);
  await capturar("3-contorno");

  /* EL RECORTE POR PUNTOS: los vértices aparecen y la curva se cierra. */
  await asi.getByTestId("asi-paso-puntos").click();
  const puntos = asi.getByTestId("asi-puntos");
  await expect(asi.getByTestId("asi-linea")).toHaveText(/Lo recorté con [\d,]+ puntos\./);
  await page.waitForTimeout(1500);
  await capturar("4-puntos-a-medias");
  const total = Number(await puntos.getAttribute("data-puntos-total"));
  expect(total).toBeGreaterThan(3);
  await expect(puntos).toHaveAttribute("data-puntos-pintados", String(total), { timeout: 8_000 });
  expect(await puntos.locator("circle").count()).toBe(total);
  /* T2 · el contorno es la CURVA REAL del SVG, no rectas entre vértices. */
  const cerrados = puntos.locator('path[data-contorno-cerrado="si"]');
  expect(await cerrados.count()).toBeGreaterThan(0);
  expect(await puntos.locator("polyline, polygon").count()).toBe(0);
  if (Number(await puntos.getAttribute("data-tramos-curvos")) > 0) {
    const ds = await cerrados.evaluateAll((ps) => ps.map((p) => p.getAttribute("d") ?? ""));
    expect(ds.some((d) => /[CQA]/.test(d))).toBe(true);
  }
  await capturar("5-puntos-cerrado");

  await asi.getByTestId("asi-paso-colores").click();
  await expect(asi.getByTestId("asi-linea")).toHaveText(/Encontré \d+ colou?res?\./);
  await capturar("6-colores");

  /* El final: el comparador con deslizador. */
  await asi.getByTestId("asi-paso-comparar").click();
  await expect(asi.getByTestId("tirador-comparador")).toBeEnabled();
  await asi.getByTestId("tirador-comparador").fill("30");
  await capturar("7-comparador");

  /* Reproducción automática: avanza sola desde el principio. */
  await asi.getByTestId("asi-reproducir").click();
  await expect(asi).toHaveAttribute("data-paso", "llego");
  await expect(asi).toHaveAttribute("data-paso", "encontrar", { timeout: 6_000 });
});
