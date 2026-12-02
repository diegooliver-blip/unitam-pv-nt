import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  sinCompuertaPorOmision,
} from "./entrar";

/* v53 · EL TEXTO NUEVO VA A LA BANDEJA (Diego, 2026-12-03: «cuando yo agregue un
 * texto, NO me pregunte la posición, sólo debe agregar el texto AL LADO de todos
 * los otros logos… luego yo arrastro el texto hacia donde lo quiero; si hay un
 * logotipo ahí, que me dé las opciones disponibles»).
 * Polo con un logotipo en Pecho izquierdo; «+ Texto» lo estaciona en la bandeja,
 * se escribe «JUAN PEREZ», se arrastra sobre el logotipo → el menú sólo trae las
 * posiciones de texto que van con él (arriba/abajo); el logotipo se queda. Un
 * segundo texto soltado en un pecho libre se pone directo.
 * Corre contra un build: E2E_URL=http://localhost:8142 … -c playwright.sin-servidor.config.ts */

const CAPS = process.env["CAPS"];
const SKU = "PLCSTPCJ6301C";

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
  sinPosicion: true,
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: cve,
    impreso: false,
    observacion: `Recodificación de ${cve}`,
    deCompra: { serie: "PB", folio: "90001" },
  },
});

type Eleccion = { modo?: string; sinPosicion?: boolean; logo?: string; texto?: { texto?: string } };
const elecciones = (page: Page) =>
  page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    return b.partidas[0].renglones[0].elecciones as Record<string, Eleccion>;
  });
/** Clave → qué lleva (sin los cajones «sin posición»). */
const puestas = async (page: Page) => {
  const out: Record<string, string> = {};
  for (const [c, e] of Object.entries(await elecciones(page)))
    if (e && !e.sinPosicion && (e.logo || e.texto?.texto))
      out[c] = e.modo === "texto" ? `T:${e.texto?.texto}` : `L:${e.logo}`;
  return out;
};
const centro = async (l: Locator) => {
  const b = (await l.boundingBox({ timeout: 5000 }))!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function arrastrar(page: Page, desde: Locator, a: { x: number; y: number }) {
  const o = await centro(desde);
  await page.mouse.move(o.x, o.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y, { steps: 16 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(500);
}
const marca = (page: Page, clave: string) =>
  page.locator(`[data-se-mueve="si"][data-clave="${clave}"]`).first();
const libre = (page: Page) => page.getByTestId("posicion-libre-en-la-prenda");
const menu = (page: Page) => page.getByTestId("menu-del-punto");
const tira = (page: Page) => page.getByTestId("logotipo-para-asignar");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("v53: «+ Texto» va a la bandeja y se arrastra; sobre el logotipo, sólo las compatibles", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE TEXTO BANDEJA V53");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU);
  await page.evaluate((l) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803Q6": l };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, logo("LN00001"));
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await expect(tira(page).first()).toBeVisible();

  /* 1 · El logotipo a Pecho izquierdo. */
  const pechoIzq = libre(page).filter({
    has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho izquierdo')]"),
  });
  await arrastrar(page, tira(page).first(), await centro(pechoIzq.first()));
  if (await menu(page).isVisible()) {
    await menu(page).locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  }
  await expect.poll(async () => Object.values(await puestas(page)).length).toBe(1);
  const claveLogo = Object.keys(await puestas(page))[0]!;
  console.log(info.project.name, "LOGO EN", claveLogo);

  /* 2 · «+ Texto»: no pregunta posición; nace estacionado y va a la bandeja. */
  const mas = page.getByTestId("agregar-texto");
  await expect(mas).toBeVisible();
  await mas.click();
  await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await expect
    .poll(
      async () =>
        Object.values(await elecciones(page)).filter((e) => e?.sinPosicion && e.modo === "texto")
          .length,
      { message: "el texto nace sin posición" },
    )
    .toBe(1);
  await expect(tira(page).filter({ hasText: /Texto nuevo/ })).toBeVisible();
  expect(await puestas(page), "nada nuevo puesto en la prenda").toEqual({
    [claveLogo]: "L:LN00001",
  });

  /* 3 · Se escribe en el panel (antes de colocarlo). */
  const lg = page.getByTestId("clave-texto-LG006A");
  if (await lg.isVisible().catch(() => false)) await lg.click();
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  const textoEnTira = tira(page).filter({ hasText: /JUAN PEREZ/ });
  await expect(textoEnTira).toBeVisible();
  if (CAPS)
    await page.screenshot({ path: `${CAPS}/${info.project.name}-1-texto-en-la-bandeja.png` });

  /* 4 · Arrastrado sobre el logotipo: menú con SÓLO las de texto que van con él. */
  await arrastrar(page, textoEnTira, await centro(marca(page, claveLogo)));
  await expect(menu(page)).toBeVisible();
  const opciones = menu(page).locator('[data-testid="menu-del-punto-texto"]');
  const n = await opciones.count();
  const relaciones = await opciones.evaluateAll((os) =>
    os.map((o) => `${o.getAttribute("data-clave")}:${o.getAttribute("data-relacion")}`),
  );
  console.log(info.project.name, "OPCIONES", JSON.stringify(relaciones));
  expect(n).toBeGreaterThan(0);
  for (const r of relaciones) expect(r, "compatible con el logotipo").not.toMatch(/:ninguna$/);
  await expect(menu(page).locator('[data-testid="menu-del-punto-renglon"]')).toHaveCount(0);
  if (CAPS) await page.screenshot({ path: `${CAPS}/${info.project.name}-2-menu-compatibles.png` });
  const elegida = opciones.locator("xpath=self::*[not(@disabled)]").first();
  const claveTexto = (await elegida.getAttribute("data-clave"))!;
  await elegida.click();
  await expect.poll(async () => (await puestas(page))[claveTexto]).toBe("T:JUAN PEREZ");
  expect((await puestas(page))[claveLogo], "el logotipo se queda").toBe("L:LN00001");
  expect(
    Object.values(await elecciones(page)).some((e) => e?.sinPosicion && e.modo === "texto"),
    "ya no queda texto estacionado",
  ).toBe(false);

  /* 5 · Un segundo texto a un pecho LIBRE: se pone directo. */
  const listo = page.getByTestId("texto-listo");
  if (await listo.isVisible().catch(() => false)) await listo.click();
  await marca(page, claveLogo).click();
  await page.waitForTimeout(400);
  const mas2 = page.getByTestId("agregar-texto");
  if (!(await mas2.isVisible().catch(() => false)) || !(await mas2.isEnabled())) {
    console.log(info.project.name, "sin lugar para un segundo texto (tope de renglones)");
    return;
  }
  await mas2.click();
  const lg2 = page.getByTestId("clave-texto-LG006A");
  if (await lg2.isVisible().catch(() => false)) await lg2.click();
  await page.getByTestId("texto-renglon-1").fill("ANA");
  const pechoDer = libre(page).filter({
    has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho derecho')]"),
  });
  await expect(pechoDer.first()).toBeVisible();
  const antes = await puestas(page);
  await arrastrar(page, tira(page).filter({ hasText: /ANA/ }), await centro(pechoDer.first()));
  /* Pecho libre: con varias posiciones de texto, la regla vigente (v47, DEFINIDO
   * 2026-12-02) pregunta la exacta; con una, se pone sola. Se espera lo que salga. */
  await expect
    .poll(
      async () =>
        (await menu(page).isVisible()) || Object.values(await puestas(page)).includes("T:ANA"),
    )
    .toBe(true);
  const pregunto = await menu(page).isVisible();
  console.log(info.project.name, "PECHO DERECHO pregunta:", pregunto);
  if (pregunto)
    await menu(page).locator('[data-testid="menu-del-punto-texto"]:enabled').first().click();
  await expect
    .poll(async () => Object.values(await puestas(page)).filter((v) => v === "T:ANA").length)
    .toBe(1);
  const despues = await puestas(page);
  const nueva = Object.keys(despues).find((c) => !(c in antes))!;
  console.log(info.project.name, "ANA EN", nueva, JSON.stringify(despues));
  expect(despues[claveLogo]).toBe("L:LN00001");
  expect(despues[claveTexto]).toBe("T:JUAN PEREZ");
  if (CAPS) await page.screenshot({ path: `${CAPS}/${info.project.name}-3-dos-textos.png` });
});
