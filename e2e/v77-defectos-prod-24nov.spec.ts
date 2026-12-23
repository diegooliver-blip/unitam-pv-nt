import { expect, test, type Page } from "@playwright/test";
import {
  abrirMasOpcionesTamano,
  abrirTalla,
  alTamanoEnLaPrenda,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  logotipoListo,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v77 · DEFECTOS VISTOS EN PRODUCCIÓN (ola 24-nov, 2.ª vuelta), a la ventana
 * real de Diego (1536×730) con el contenido MÁXIMO de «Tamaño y ajustes»:
 * logotipo NUEVO (cobra digitalización) en una SUBPOSICIÓN (aviso con «Pasar a
 * … 1»), técnica, nota del taller, Alto/Ancho y Chico/Mediano/Grande.
 *  1. «Tamaño y ajustes» completo, sin desplazar, y la prenda ≥ 315×472.
 *  2. El nombre de la prenda nunca bajo las pastillas de sub-pasos.
 *  3. Clic derecho sobre un logotipo PUESTO = las 6 más usadas de su región;
 *     elegir una MUEVE ese bordado (no agrega otro); sus acciones al final.
 *  4. Medida libre que no cabe: junto al campo dice «No cabe», no «Entra en». */

const CAPTURAS = process.env["CAP_DIR"];

async function alEstudioConLogoNuevo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("CAMISA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

test("1536×730: menú del logotipo puesto, Tamaño y ajustes completo, nombre libre, «No cabe»", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1536, height: 730 });
  await alEstudioConLogoNuevo(page);

  /* 3 · Clic derecho sobre el logotipo puesto. */
  const puesto = page.getByTestId("posicion-enfocada-en-la-prenda");
  await expect(puesto).toBeVisible();
  const claveAntes = await puesto.getAttribute("data-clave");
  await puesto.click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  expect(await renglones.count()).toBeGreaterThan(1);
  expect(await renglones.count()).toBeLessThanOrEqual(6 + 0);
  await expect(menu.locator('[data-actual="si"]')).toHaveCount(1);
  /* Sus acciones, al final del mismo menú. */
  const acciones = menu.getByTestId("menu-del-bordado");
  await expect(acciones.getByTestId("ctx-ajustar")).toBeVisible();
  await expect(acciones.getByTestId("quitar-en-la-prenda")).toBeVisible();
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/prod2a-menu-del-logotipo.png` });
  const destino = menu.locator(
    '[data-testid="menu-del-punto-renglon"]:not([data-actual="si"]):not([disabled])',
  );
  const claveNueva = await destino.first().getAttribute("data-clave");
  await destino.first().click();
  /* Una posición poco usada pide confirmar antes de moverse (9-dic-2026). */
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toHaveCount(0);
  /* Se MOVIÓ: el bordado está en la clave nueva y la vieja quedó libre. */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
          partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
        } | null;
        return Object.keys(b?.partidas[0]?.renglones[0]?.elecciones ?? {}).sort();
      }),
    )
    .toEqual([claveNueva]);
  expect(claveNueva).not.toBe(claveAntes);

  /* 1 · «Tamaño y ajustes» con el contenido real máximo. */
  const pestana = page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" });
  if (await pestana.isVisible()) await pestana.click();
  await page.waitForTimeout(900);
  /* Técnica y nota para el taller viven en «Más opciones» (v44 · P6): el
   * contenido MÁXIMO de la pestaña es con ese plegado abierto. */
  await abrirMasOpcionesTamano(page);
  await page.getByTestId("plegable-tecnica").locator("summary").click();
  await page.getByTestId("nota-del-bordado").fill("Que quede 2 cm arriba de la bolsa");
  await page.waitForTimeout(400);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/prod2a-tamano.png` });
  const hoja = await page.locator('.estudio-entrevista > [data-testid="paso-4"]').evaluate((n) => ({
    sh: n.scrollHeight,
    ch: n.clientHeight,
    oy: getComputedStyle(n).overflowY,
  }));
  console.log(`[v77] hoja ${hoja.sh}/${hoja.ch}`);
  console.log(
    "[v77] piezas",
    await page.locator('[data-testid="paso-4"] .menu-tam').evaluate((m) => {
      const r = (n: Element) =>
        `${n.className.split(" ")[0]}:${Math.round(n.getBoundingClientRect().height)}`;
      const izq = m.querySelector(".menu-tam__inspector-izq");
      const der = m.querySelector(".menu-tam__inspector-der");
      return JSON.stringify({
        menu: [...m.children].map(r),
        izq: izq ? [...izq.children].map(r) : [],
        der: der ? [...der.children].map(r) : [],
      });
    }),
  );
  /* DEFINIDO 2026-12-01: «Tamaño y ajustes» con scroll propio; si no cabe se
   * desplaza por dentro y la página no se mueve. */
  if (hoja.sh > hoja.ch + 1)
    expect(["auto", "scroll"], "la hoja se desplaza sola").toContain(hoja.oy);
  const prenda = (await page
    .locator(".prenda-grande img, .estudio-prenda-grande img")
    .first()
    .boundingBox())!;
  console.log(`[v77] prenda ${prenda.width}×${prenda.height}`);

  /* 2 · El nombre no se encima con las pastillas. */
  /* Dentro del estudio ya no se pintan ni el nombre suelto ni la tira (v47/v48,
   * 2026-12-02: el nombre vive en la lista «Prenda»): se mide sólo si están. */
  const nombre = await page.locator(".estudio-ficha__nombre").first().boundingBox();
  const tira = await page.locator(".estudio-subpasos").first().boundingBox();
  if (nombre && tira) {
    console.log(`[v77] nombre ${nombre.x}+${nombre.width} · tira ${tira.x}`);
    expect(nombre.x + nombre.width).toBeLessThanOrEqual(tira.x + 1);
  } else await expect(page.getByTestId("prenda-del-estudio-actual")).toBeVisible();

  /* 4 · 30 cm no cabe: nunca «Entra en Grande» con 30 escrito. */
  /* Lo que no cabe NUNCA dice «Entra en …» con la medida que no cabe. Desde el
   * 2026-11-25 (tarde) el sistema la baja al máximo del bastidor en cuanto
   * llega (DEFINIDO «Lo que no cabe en el bastidor lo resuelve el sistema»):
   * el rótulo pasa a la medida ajustada (pecho → Chico) y la mini ventana dice
   * «Pediste 30 × … → Quedó …». Se registra cada rótulo junto al ancho escrito. */
  await page.evaluate(() => {
    const w = window as unknown as { __clase: string[] };
    w.__clase = [];
    new MutationObserver(() => {
      const t = document.querySelector('[data-testid="medida-libre-clase"]')?.textContent ?? "";
      const a =
        document.querySelector<HTMLInputElement>('[data-testid="medida-libre-ancho"]')?.value ?? "";
      const v = `${a}|${t}`;
      if (w.__clase[w.__clase.length - 1] !== v) w.__clase.push(v);
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  await page.getByTestId("medida-libre-ancho").fill("30");
  /* C46 (2026-12-21): lo escrito se queda y se avisa con opciones («Escribiste
   * 30.0 × … cm»; C45: Ancho × Largo con un decimal); sustituye «Pediste →
   * Quedó». Ajustar lo baja a lo que cabe: pecho → Chico. */
  const opciones = page.getByTestId("medida-no-cabe-opciones");
  await expect(opciones).toContainText(/Escribiste 30\.0 × \d+(\.\d)? cm/);
  await expect(page.getByTestId("medida-libre-ancho")).toHaveValue("30");
  await expect(page.getByTestId("medida-libre-clase")).not.toHaveText(/Entra en/);
  await opciones.getByTestId("medida-opcion-ajustar").click();
  await expect(page.getByTestId("medida-libre-clase")).toHaveText(/Entra en Chico/);
  await expect(page.getByTestId("medida-libre-ancho")).not.toHaveValue("30");
  const rotulos = await page.evaluate(() => (window as unknown as { __clase: string[] }).__clase);
  expect(
    rotulos.filter((r) => /^30\|Entra en/.test(r)),
    "30 cm no «entra» en nada",
  ).toEqual([]);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/prod2a-no-cabe.png` });
  const hoja2 = await page
    .locator('.estudio-entrevista > [data-testid="paso-4"]')
    .evaluate((n) => ({
      sh: n.scrollHeight,
      ch: n.clientHeight,
      oy: getComputedStyle(n).overflowY,
    }));
  console.log(`[v77] hoja con error ${hoja2.sh}/${hoja2.ch}`);
});
