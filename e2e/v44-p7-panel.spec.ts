import { expect, test } from "@playwright/test";

/* v44 P7 · PANEL DE CARACTERÍSTICAS DE PRENDA, de punta a punta.
 *
 * En el iPad: entrar con la clave del panel, buscar un modelo, elegir la
 * espalda, dibujar un polígono de CUATRO puntos con toques (Pointer Events de
 * tipo touch), arrastrar uno, elegir «doblez», ver la vista previa del
 * mensaje, publicar y leerlo de vuelta por la API pública
 * `GET /api/caracteristicas-de-prenda`.
 *
 *   PANEL_INTERNO_CLAVE=prueba-e2e CARACTERISTICAS_DIR=<tmp> npm run dev
 *   PANEL_INTERNO_CLAVE=prueba-e2e npx playwright test -c e2e/v44-p7.config.ts */

const CLAVE = process.env["PANEL_INTERNO_CLAVE"] ?? "prueba-e2e";

type Publicada = {
  id: string;
  modelo: string;
  tipo: string;
  vista: string;
  estado: string;
  poligono: [number, number][];
  version: number;
  publicadoPor: string;
  publicadoEn: string;
  parte?: string;
};

test("dibuja un polígono de 4 puntos, lo publica y la API lo devuelve", async ({
  page,
  request,
}) => {
  /* El panel sólo abre en un servidor levantado con PANEL_INTERNO_CLAVE y su
   * propia carpeta (e2e/v44-p7.config.ts). Contra el servidor común no hay
   * clave definida y la prueba no puede entrar: se salta diciéndolo. */
  test.skip(
    !process.env["PANEL_INTERNO_CLAVE"],
    "Requiere un servidor con PANEL_INTERNO_CLAVE: correr con -c e2e/v44-p7.config.ts (2026-12-15)",
  );
  await page.goto("/interno/caracteristicas");
  await page.locator("html[data-hidratado]").waitFor();

  /* Clave equivocada: no entra. */
  await page.getByTestId("clave-panel").fill("no-es-la-clave");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText(/Clave incorrecta|no está definida/);

  await page.getByTestId("clave-panel").fill(CLAVE);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByTestId("panel-caracteristicas")).toBeVisible();

  const marca = `e2e-${Date.now().toString(36)}`;
  await page.getByTestId("publicado-por").fill("Prueba automática");

  await page.getByTestId("buscar-modelo").fill("CAMISA");
  const primero = page.getByTestId("resultado-modelo").first();
  await expect(primero).toBeVisible();
  const sku = (await primero.getAttribute("data-sku"))!;
  await primero.click();
  await expect(page.getByTestId("modelo-elegido")).toContainText(sku);

  await page.getByTestId("vista-Espalda").click();
  const lienzo = page.getByTestId("lienzo-caracteristica");
  await expect(lienzo).toBeVisible();
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  const en = (u: number, v: number) => ({
    x: caja.x + u * caja.width,
    y: caja.y + v * caja.height,
  });

  /* Cuatro toques: un rectángulo a lo ancho de la espalda. Los toques van a
   * más de un asa (44 px) de distancia: el ajuste táctil del navegador manda
   * a un asa vecina el toque que cae junto a ella (en el iPad igual). */
  for (const [u, v] of [
    [0.25, 0.3],
    [0.75, 0.3],
    [0.75, 0.42],
    [0.25, 0.42],
  ] as const) {
    const p = en(u, v);
    await page.touchscreen.tap(p.x, p.y);
  }
  await expect(page.getByTestId("asa-punto")).toHaveCount(4);
  await expect(page.getByTestId("poligono-en-edicion")).toBeVisible();

  /* Las asas son de 44 px (dedo). */
  const asa = (await page.getByTestId("asa-punto").first().boundingBox())!;
  expect(Math.round(asa.width)).toBeGreaterThanOrEqual(44);

  /* Arrastrar el punto 3 un poco hacia abajo (captura del puntero). */
  const p3 = en(0.75, 0.42);
  await page.mouse.move(p3.x, p3.y);
  await page.mouse.down();
  await page.mouse.move(p3.x, p3.y + caja.height * 0.02, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("asa-punto")).toHaveCount(4);

  await page.getByTestId("tipo-caracteristica").selectOption("doblez");
  await expect(page.getByTestId("severidad")).toHaveValue("importante");
  await page.getByPlaceholder("la espalda, el canesú…").fill(marca);
  /* PROPUESTO (por omisión): la vista previa es la plantilla «sin validar». */
  await expect(page.getByTestId("vista-previa")).toContainText(
    `Sin validar: parece que el bordado toca el doblez de ${marca}`,
  );

  await page.getByTestId("publicar").click();
  await expect(page.getByTestId("aviso-panel")).toContainText(
    /Publicada: versión \d+ · Prueba automática/,
  );

  /* De vuelta por la API pública. */
  const r = await request.get(`/api/caracteristicas-de-prenda?modelo=${sku}`);
  expect(r.status()).toBe(200);
  const cuerpo = (await r.json()) as { ok: boolean; version: number; publicadas: Publicada[] };
  const mia = cuerpo.publicadas.find((c) => c.parte === marca);
  expect(mia, JSON.stringify(cuerpo).slice(0, 400)).toBeTruthy();
  expect(mia!.modelo).toBe(sku);
  expect(mia!.tipo).toBe("doblez");
  expect(mia!.vista).toBe("Espalda");
  expect(mia!.estado).toBe("PROPUESTO");
  expect(mia!.poligono).toHaveLength(4);
  for (const [u, v] of mia!.poligono) {
    expect(u).toBeGreaterThanOrEqual(0);
    expect(u).toBeLessThanOrEqual(1);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  }
  /* El primer toque cayó donde se tocó (±2 % por el redondeo de píxel). */
  expect(Math.abs(mia!.poligono[0]![0] - 0.25)).toBeLessThan(0.02);
  expect(Math.abs(mia!.poligono[0]![1] - 0.3)).toBeLessThan(0.02);
  /* El arrastre movió el punto 3 hacia abajo. */
  expect(mia!.poligono[2]![1]).toBeGreaterThan(0.425);
  expect(mia!.version).toBe(cuerpo.version);
  expect(mia!.publicadoPor).toBe("Prueba automática");

  /* La lista del modelo ya la muestra, con su versión. */
  await expect(page.getByTestId("vigentes-del-modelo")).toContainText(`v${mia!.version}`);
});
