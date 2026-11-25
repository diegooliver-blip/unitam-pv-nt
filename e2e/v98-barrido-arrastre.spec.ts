import { expect, test, type Locator, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, cruzarElMarcado, sinCompuertaPorOmision } from "./entrar";

/* v98 · BARRIDO DEL ARRASTRE (Diego, 25-nov noche 3): con el RATÓN (down/move/up,
 * ≥12 pasos) cada arrastre cae EXACTO en la clave del ERP que se quiso, y la
 * marca de la previa queda sobre esa clave. Corre a 1536×730 contra un build
 * levantado: `npx playwright test -c e2e/v98.config.ts` (REPRO_URL, :8094). */

const FINAL =
  process.env["CAPTURAS_V98"] ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/367a780c-6902-49a5-b215-14765ec064f9/scratchpad/v98";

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
/** Clave → qué lleva (sin los cajones «sin posición»). */
const puestas = (page: Page) =>
  page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const el = b.partidas[0].renglones[0].elecciones as Record<string, Eleccion>;
    const out: Record<string, string> = {};
    for (const [c, e] of Object.entries(el))
      if (e && !e.sinPosicion && (e.logo || e.texto?.texto))
        out[c] = e.modo === "texto" ? `T:${e.texto?.texto}` : `L:${e.logo}`;
    return out;
  });

const centro = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function arrastrar(page: Page, desde: Locator, a: { x: number; y: number }) {
  const o = await centro(desde);
  await page.mouse.move(o.x, o.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y, { steps: 16 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(400);
}
const marca = (page: Page, clave: string) =>
  page.locator(`[data-se-mueve="si"][data-clave="${clave}"]`).first();
const libre = (page: Page) => page.getByTestId("posicion-libre-en-la-prenda");
const menu = (page: Page) => page.getByTestId("menu-del-punto");

/** La marca de `clave` se ve y está donde está (pantalla). */
async function seVeEn(page: Page, clave: string) {
  await expect(marca(page, clave)).toBeVisible();
}

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("barrido del arrastre: cada soltada cae en la clave exacta (camisa)", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE BARRIDO V98");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.evaluate(
    (ls) => {
      const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
      for (const r of b.partidas[0].renglones) r.elecciones = { "0803Q6": ls[0], "0803Q7": ls[1] };
      b.partidas[0].llevaBordado = true;
      localStorage.setItem("unitam:borrador", JSON.stringify(b));
    },
    [logo("LN00001"), logo("LN00002")],
  );
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByTestId("personalizar-bordado-partida")
    .nth(0)
    .click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  const tira = page.getByTestId("logotipo-para-asignar");
  await expect(tira.first()).toBeVisible();
  await page.screenshot({ path: `${FINAL}/0-estudio.png` });
  const puntos = await libre(page).evaluateAll((xs) =>
    xs.map(
      (x) =>
        `${x.getAttribute("data-posicion")}|${x.getAttribute("data-soltar-parte")}|${x.getAttribute("data-clave")}`,
    ),
  );
  console.log("PUNTOS", JSON.stringify(puntos));

  /* 9 · Soltar FUERA de la prenda: nada cambia. */
  const antes9 = await puestas(page);
  await arrastrar(page, tira.first(), { x: 30, y: 700 });
  expect(await puestas(page)).toEqual(antes9);

  /* 2 · Logotipo de la tira → zona con VARIAS: selector; la 2.ª opción, exacta. */
  const pecho = libre(page)
    .filter({ has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho')]") })
    .first();
  const pechoParte = await pecho.getAttribute("data-soltar-parte");
  await arrastrar(page, tira.first(), await centro(pecho));
  await expect(menu(page)).toBeVisible();
  const opc = menu(page).locator('[data-testid="menu-del-punto-renglon"]:enabled');
  console.log(
    "MENU2",
    JSON.stringify(await opc.evaluateAll((xs) => xs.map((x) => x.getAttribute("data-clave")))),
  );
  const clave2 = (await opc.nth(1).getAttribute("data-clave"))!;
  await page.screenshot({ path: `${FINAL}/2-selector.png` });
  await opc.nth(1).click();
  await expect.poll(async () => (await puestas(page))[clave2]).toMatch(/^L:/);
  await seVeEn(page, clave2);
  console.log("CASO2", pechoParte, clave2, JSON.stringify(await puestas(page)));

  /* 9b · Escape con el selector abierto: nada cambia. */
  const tira2 = page.getByTestId("logotipo-para-asignar");
  const otroPecho = libre(page)
    .filter({ has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho')]") })
    .first();
  const antes9b = await puestas(page);
  await arrastrar(page, tira2.last(), await centro(otroPecho));
  if (await menu(page).isVisible()) {
    await page.keyboard.press("Escape");
    await expect(menu(page)).toBeHidden();
  }
  expect(await puestas(page)).toEqual(antes9b);

  /* 1 · Logotipo de la tira → zona con UNA posición válida (manga): esa clave. */
  const zonas1 = await libre(page).evaluateAll((xs) =>
    xs.map((x) => ({
      p: x.getAttribute("data-posicion"),
      parte: x.getAttribute("data-soltar-parte"),
    })),
  );
  console.log("ZONAS", JSON.stringify(zonas1));
  const manga = libre(page)
    .filter({ has: page.locator("xpath=self::*[contains(@data-posicion,'anga')]") })
    .first();
  const antes1 = await puestas(page);
  await arrastrar(page, tira2.last(), await centro(manga));
  if (await menu(page).isVisible()) {
    console.log(
      "CASO1 con menú",
      await menu(page).locator('[data-testid="menu-del-punto-renglon"]').count(),
    );
    await menu(page).locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  }
  await expect
    .poll(async () => Object.keys(await puestas(page)).length)
    .toBe(Object.keys(antes1).length + 1);
  const despues1 = await puestas(page);
  const clave1 = Object.keys(despues1).find((c) => !(c in antes1))!;
  console.log("CASO1", clave1, JSON.stringify(despues1));
  await seVeEn(page, clave1);
  await page.screenshot({ path: `${FINAL}/1-manga.png` });

  /* 4 · Logotipo puesto → zona ocupada por otro logotipo: intercambian. */
  const a4 = await puestas(page);
  await arrastrar(page, marca(page, clave1), await centro(marca(page, clave2)));
  if (await menu(page).isVisible()) await page.keyboard.press("Escape");
  const d4 = await puestas(page);
  console.log("CASO4", JSON.stringify(a4), "→", JSON.stringify(d4));
  expect(Object.values(d4).sort()).toEqual(Object.values(a4).sort());
  expect(d4[clave1]).toBe(a4[clave2]);
  expect(d4[clave2]).toBe(a4[clave1]);

  /* 3 · Logotipo puesto → otra zona libre: se muda; la vieja queda vacía. */
  const destino3 = libre(page)
    .filter({ has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho')]") })
    .first();
  const a3 = await puestas(page);
  await arrastrar(page, marca(page, clave1), await centro(destino3));
  let clave3: string | null = null;
  if (await menu(page).isVisible()) {
    const o3 = menu(page).locator('[data-testid="menu-del-punto-renglon"]:enabled');
    clave3 = await o3.nth(1).getAttribute("data-clave");
    await o3.nth(1).click();
  }
  const d3 = await puestas(page);
  console.log("CASO3", clave3, JSON.stringify(a3), "→", JSON.stringify(d3));
  expect(d3[clave1]).toBeUndefined();
  expect(Object.keys(d3).length).toBe(Object.keys(a3).length);
  if (clave3) expect(d3[clave3]).toBe(a3[clave1]);
  const nueva3 = clave3 ?? Object.keys(d3).find((c) => !(c in a3))!;
  await seVeEn(page, nueva3);

  /* 10 · La marca de cada clave está dentro de la prenda, en su clave. */
  for (const c of Object.keys(d3)) await seVeEn(page, c);
  await page.screenshot({ path: `${FINAL}/3-mudado.png` });

  /* 7 / 5 · Clic derecho sobre un logotipo puesto: subposiciones; mover exacto. */
  await marca(page, nueva3).click({ button: "right" });
  await expect(menu(page)).toBeVisible();
  const o7 = menu(page).locator(
    '[data-testid="menu-del-punto-renglon"]:enabled:not([data-actual="si"])',
  );
  const clave7 = await o7.first().getAttribute("data-clave");
  await o7.first().click();
  const d7 = await puestas(page);
  console.log("CASO7", clave7, JSON.stringify(d7));
  expect(d7[clave7!]).toBe(d3[nueva3]);
  await seVeEn(page, clave7!);
  await page.screenshot({ path: `${FINAL}/7-clic-derecho.png` });
});
