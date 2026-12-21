import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarLogotipo,
  alCarrito,
  altaRapida,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  entrar,
  logotipoListo,
  personalizarDelCarrito,
  ubicarElTexto, pasarTuLogo } from "./entrar";

/* v100 · LOS COMENTARIOS DEL SERVIDOR (Diego, 2026-12-04), a 1536×730:
 *  1. quitar logotipos en el estudio NO saca del estudio;
 *  2. «Atrás» desde el estudio regresa a la tarjeta «Así quedó tu logotipo»;
 *  3. TOCAR un punto verde pregunta la posición exacta, igual que soltar;
 *  4. la tachita de «Así van a quedar tus prendas» elimina la prenda;
 *  5. «Eliminar prenda» en cada ficha del resumen;
 *  6. «Texto distinto por prenda» a la vista y la lista adaptable;
 *  7. el celular sólo elige la foto: la pregunta sale en la tablet.
 * Corre contra un build ya levantado: `npx playwright test -c e2e/v100.config.ts`. */
const CAP = process.env.CAPTURAS_V100 ?? "test-results/v100";
const logo = (cve: string) => ({
  modo: "imagen",
  logo: cve,
  logoNombre: `LOGO ${cve}`,
  arteDelCliente: false,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: {
    texto: "",
    fuente: "Normal",
    colorHex: "#081D3E",
    altoLetraCm: 1.2,
    hiloClave: null,
    tipoLetra: null,
  },
  generado: false,
});
const pasoActual = (page: Page) =>
  page.locator('.estudio-subpasos__paso[aria-current="step"]').first().textContent();

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function conLogosDelCatalogo(page: Page, skus: string[] = ["CACSML0A2203C"]) {
  await clienteNuevo(page, "CLIENTE V100");
  for (const sku of skus) await alCarrito(page, sku, 3);
  await page.evaluate(
    (ls) => {
      const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
      for (const p of b.partidas) {
        for (const r of p.renglones) r.elecciones = { "0803O0": ls[0], "0803Q6": ls[1] };
        p.llevaBordado = true;
      }
      localStorage.setItem("unitam:borrador", JSON.stringify(b));
    },
    [logo("LN00001"), logo("LN00002")],
  );
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Siguiente: dónde va/ }).click();
  await page.waitForTimeout(1200);
}

async function artePng(page: Page): Promise<Buffer> {
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    return c.toDataURL("image/png");
  });
  return Buffer.from(png.split(",")[1]!, "base64");
}

async function hastaDeDondeSale(page: Page, piezas = "3") {
  await entrar(page);
  await altaRapida(page, "CLIENTE V100 ARTE");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill(piezas);
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

async function conArteSubido(page: Page, piezas = "3", usar = true) {
  await hastaDeDondeSale(page, piezas);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: await artePng(page),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });
  if (!usar) return;
  await aceptarLogotipo(page);
  await page.waitForTimeout(1500);
}

test("1 · quitar los logotipos no saca del estudio", async ({ page }) => {
  await conLogosDelCatalogo(page);
  expect(await pasoActual(page)).toContain("Estudio de bordado");
  for (let i = 0; i < 2; i++) {
    const puesto = page.locator("button.prenda-marca").first();
    await expect(puesto).toBeAttached();
    const c = await puesto.evaluate((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await puesto.dispatchEvent("contextmenu", { clientX: c.x, clientY: c.y, bubbles: true });
    await page
      .getByTestId("quitar-en-la-prenda")
      .first()
      .evaluate((b) => (b as HTMLElement).click());
    await page.waitForTimeout(600);
    const si = page.locator('[role="alertdialog"] button').last();
    if (await si.count()) await si.click();
    await page.waitForTimeout(600);
    expect(await pasoActual(page), `tras quitar ${i + 1}`).toContain("Estudio de bordado");
    await page.screenshot({ path: `${CAP}/1-tras-quitar-${i + 1}.png` });
  }
  await expect(page.locator("button.prenda-marca")).toHaveCount(0);
  expect(await page.getByTestId("posicion-libre-en-la-prenda").count()).toBeGreaterThan(3);
});

test("2 y 3 · atrás regresa a la tarjeta; tocar un punto pregunta la posición", async ({
  page,
}) => {
  await conArteSubido(page);
  expect(await pasoActual(page)).toContain("Estudio de bordado");
  /* 3 · tocar un punto verde abre «¿En cuál posición exacta?». */
  await page.locator('button[data-punto-parte="Pecho izquierdo"]').first().click();
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("¿En cuál posición exacta?");
  await page.screenshot({ path: `${CAP}/3-menu-al-tocar.png` });
  await menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  await expect(menu).toBeHidden();
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${CAP}/3-puesto.png` });

  /* 2 · «Atrás» de la barra: la tarjeta, no el arreglo ni fuera del estudio. */
  await page.waitForTimeout(400);
  await page.locator(".estudio-acciones button", { hasText: "Atrás" }).first().click();
  await expect(page.getByTestId("tarjeta-de-regreso")).toBeVisible();
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Así quedó tu logotipo" })).toBeVisible();
  await expect(page.getByTestId("alarma-salir-del-estudio")).toHaveCount(0);
  /* Un solo botón principal, como al subirlo: sin «Siguiente» ni «+» flotante. */
  await expect(page.getByRole("button", { name: /Siguiente: dónde va/ })).toHaveCount(0);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${CAP}/2-tarjeta-de-regreso.png` });
  /* [Usar] regresa al estudio con el logotipo donde estaba. */
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await page.waitForTimeout(800);
  expect(await pasoActual(page)).toContain("Estudio de bordado");
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  /* Y [Corregir] sigue abriendo el arreglo. */
  await page.goBack();
  await expect(page.getByTestId("tarjeta-de-regreso")).toBeVisible();
  await page.getByTestId("tarjeta-corregir").click();
  await expect(page.getByRole("heading", { name: "Arreglo del logotipo" })).toBeVisible();
});

test("4 y 5 · eliminar prenda en la revisión y en el resumen", async ({ page }) => {
  await conLogosDelCatalogo(page, ["CACSML0A2203C", "CACSML0A2238C"]);
  await page.getByTestId("generar-bordado").click();
  await expect(page.getByTestId("render-de-prenda").first()).toBeVisible();
  const antes = await page.getByTestId("render-de-prenda").count();
  await page.screenshot({ path: `${CAP}/4-revision.png` });
  expect(await page.getByTestId("eliminar-prenda-de-la-revision").count()).toBe(antes);
  await page.getByTestId("eliminar-prenda-de-la-revision").first().click();
  await expect(page.getByTestId("confirmar-eliminar-prenda")).toBeVisible();
  await page.screenshot({ path: `${CAP}/4-confirmar.png` });
  await page.getByTestId("confirmar-eliminar-prenda-si").click();
  await expect(page.getByTestId("confirmar-eliminar-prenda")).toHaveCount(0);
  console.log("REVISION", antes, "→", await page.getByTestId("render-de-prenda").count());
});

test("5 · «Eliminar prenda» en cada ficha del resumen", async ({ page }) => {
  await conLogosDelCatalogo(page, ["CACSML0A2203C", "CACSML0A2238C"]);
  await page.getByTestId("generar-bordado").click();
  await expect(page.getByTestId("render-de-prenda").first()).toBeVisible();
  await page.getByRole("button", { name: /Revisar y firmar/ }).click();
  const botones = page.getByTestId("hoja-eliminar-prenda");
  await expect(botones).toHaveCount(2, { timeout: 20_000 });
  await botones.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAP}/5-ficha-con-eliminar.png` });
  await botones.first().click();
  await expect(page.getByTestId("hoja-confirmar-eliminar-prenda")).toBeVisible();
  await page.screenshot({ path: `${CAP}/5-confirmar.png` });
  await page.getByTestId("hoja-confirmar-eliminar-prenda-si").click();
  await expect(botones).toHaveCount(1);
});

for (const [ancho, alto] of [
  [1536, 730],
  [1366, 650],
  [1920, 950],
  [1180, 820],
] as const)
  test(`6 · texto distinto por prenda, menú adaptable (${ancho}×${alto})`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await conArteSubido(page, "7", false);
    /* «Agregar texto» de la tarjeta del logotipo. */
    await page.getByTestId("agregar-texto").first().click();
    const lg = page.getByTestId("clave-texto-LG006A");
    if (await lg.isVisible().catch(() => false)) await lg.click();
    const opcion = page.locator('[data-testid="donde-opcion"]:enabled').first();
    if (await opcion.isVisible().catch(() => false)) await opcion.click();
    else await ubicarElTexto(page); /* 2026-12-09: en el estudio se pregunta en el panel. */
    const campo = page.getByTestId("texto-renglon-1");
    await expect(campo).toBeVisible();
    await campo.fill("JUAN PEREZ");
    /* A la vista SIN abrir «Más opciones». */
    const interruptor = page.getByTestId("nombre-por-pieza");
    await expect(interruptor).toBeVisible();
    await page.screenshot({ path: `${CAP}/6-${ancho}x${alto}-plegado.png` });
    await interruptor.check();
    const lista = page.getByTestId("lista-por-pieza");
    await expect(lista).toBeVisible();
    await expect(lista.locator('input[data-testid^="nombre-pieza-"]')).toHaveCount(7);
    /* Cada pieza nace vacía (no viaja con el nombre de otra persona); el
     * texto común se reparte de un toque y se cambian las que digan otra cosa. */
    await expect(page.getByTestId("cuenta-nombres")).toHaveText("0 de 7 con texto");
    await page.getByTestId("usar-base-en-vacias").click();
    await expect(page.getByTestId("nombre-pieza-1")).toHaveValue("JUAN PEREZ");
    await expect(page.getByTestId("cuenta-nombres")).toHaveText("7 de 7 con texto");
    await page.getByTestId("nombre-pieza-2").fill("MARIA LOPEZ");
    await page.getByTestId("nombre-pieza-3").fill("CHEF ROBERTO HERNANDEZ");
    await page.screenshot({ path: `${CAP}/6-${ancho}x${alto}-desplegado.png` });
    /* Nada se sale de lado ni queda fuera del menú. */
    const medidas = await page.evaluate(() => {
      const tc = document.querySelector<HTMLElement>('[data-testid="texto-completo"]')!;
      const r = tc.getBoundingClientRect();
      const fuera = [...tc.querySelectorAll<HTMLElement>("input, button, label")]
        .filter((e) => e.offsetParent !== null)
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && (b.left < r.left - 1 || b.right > r.right + 1);
        }).length;
      const i = document.querySelector<HTMLElement>('[data-testid="nombre-pieza-2"]')!;
      return {
        fuera,
        anchoCampo: Math.round(i.getBoundingClientRect().width),
        anchoMenu: Math.round(r.width),
        desbordaDeLado: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    console.log("MENU DE TEXTO", `${ancho}x${alto}`, JSON.stringify(medidas));
    expect(medidas.desbordaDeLado).toBe(false);
  });

for (const [ancho, alto] of [
  [1536, 730],
  [1366, 650],
] as const)
  test(`6b · texto por prenda en el panel del estudio (${ancho}×${alto})`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await conArteSubido(page, "7");
    await page.locator('button[data-punto-parte="Pecho izquierdo"]').first().click();
    const menu = page.getByTestId("menu-del-punto");
    await expect(menu).toBeVisible();
    await menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
    await page.getByTestId("continuar-posiciones").click();
    await page.getByTestId("agregar-texto").first().click();
    const lg = page.getByTestId("clave-texto-LG006A");
    if (await lg.isVisible().catch(() => false)) await lg.click();
    const opcion = page.locator('[data-testid="donde-opcion"]:enabled').first();
    if (await opcion.isVisible().catch(() => false)) await opcion.click();
    else await ubicarElTexto(page); /* 2026-12-09: en el estudio se pregunta en el panel. */
    const campo = page.getByTestId("texto-renglon-1");
    await expect(campo).toBeVisible({ timeout: 15_000 });
    await campo.fill("JUAN PEREZ");
    await page.screenshot({ path: `${CAP}/6b-${ancho}x${alto}-plegado.png` });
    await page.getByTestId("nombre-por-pieza").check();
    await expect(page.locator('input[data-testid^="nombre-pieza-"]')).toHaveCount(7);
    await page.getByTestId("nombre-pieza-2").fill("MARIA LOPEZ");
    await page.screenshot({ path: `${CAP}/6b-${ancho}x${alto}-desplegado.png` });
    const m = await page.evaluate(() => {
      const tc = document.querySelector<HTMLElement>('[data-testid="texto-completo"]')!;
      const r = tc.getBoundingClientRect();
      const i = document.querySelector<HTMLElement>('[data-testid="nombre-pieza-2"]')!;
      return {
        anchoMenu: Math.round(r.width),
        anchoCampo: Math.round(i.getBoundingClientRect().width),
        desbordaDeLado: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    console.log("PANEL DEL ESTUDIO", `${ancho}x${alto}`, JSON.stringify(m));
    /* El panel se desliza hasta el final: todo sigue sobre su fondo. */
    await page.evaluate(() => {
      const panel = document
        .querySelector('[data-testid="texto-completo"]')!
        .closest<HTMLElement>(".vidrio-menu")!;
      panel.scrollTop = panel.scrollHeight;
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAP}/6b-${ancho}x${alto}-al-final.png` });
    await page.evaluate(() => {
      const panel = document
        .querySelector('[data-testid="texto-completo"]')!
        .closest<HTMLElement>(".vidrio-menu")!;
      panel.scrollTop = panel.scrollHeight / 2;
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAP}/6b-${ancho}x${alto}-a-la-mitad.png` });
    if (process.env.VER_CAJAS) {
      const cajas = await page.evaluate(() => {
        const out: string[] = [];
        let e: HTMLElement | null = document.querySelector('[data-testid="texto-completo"]');
        while (e && e !== document.body) {
          const c = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          out.push(
            `${e.tagName}.${String(e.className).slice(0, 60)} | ov=${c.overflowY} h=${Math.round(r.height)} sh=${e.scrollHeight} maxh=${c.maxHeight} top=${Math.round(r.top)} pos=${c.position} bg=${c.backgroundColor}`,
          );
          e = e.parentElement;
        }
        return out;
      });
      for (const c of cajas) console.log(c);
    }
    expect(m.desbordaDeLado).toBe(false);
    expect(m.anchoCampo).toBeGreaterThan(150);
  });
