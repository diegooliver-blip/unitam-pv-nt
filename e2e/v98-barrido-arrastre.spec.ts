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
  await page.waitForTimeout(400);
}
const marca = (page: Page, clave: string) =>
  page.locator(`[data-se-mueve="si"][data-clave="${clave}"]`).first();
const libre = (page: Page) => page.getByTestId("posicion-libre-en-la-prenda");
const menu = (page: Page) => page.getByTestId("menu-del-punto");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const pecho = (page: Page) =>
  libre(page).filter({
    has: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho')]"),
  });
const noPecho = (page: Page) =>
  libre(page).filter({
    hasNot: page.locator("xpath=self::*[starts-with(@data-posicion,'Pecho')]"),
  });
const renglonesDelMenu = (page: Page) =>
  menu(page).locator(
    ':is([data-testid="menu-del-punto-renglon"],[data-testid="menu-del-punto-texto"]):enabled:not([data-actual="si"]):not([aria-current="true"])',
  );

/** Caso 10: la marca de `clave` se ve y su centro cae dentro de la prenda. */
async function enSuZona(page: Page, clave: string, caso: string) {
  const m = marca(page, clave);
  const ok = await m.isVisible().catch(() => false);
  expect.soft(ok, `${caso}: marca de ${clave} visible`).toBe(true);
  if (!ok) return;
  const c = await centro(m);
  const caja = (await page.getByTestId("camara-vista").boundingBox())!;
  const dentro =
    c.x >= caja.x && c.x <= caja.x + caja.width && c.y >= caja.y && c.y <= caja.y + caja.height;
  expect.soft(dentro, `${caso}: marca de ${clave} dentro de la prenda`).toBe(true);
}

/** Abre el selector si salió y elige la opción `i` (o la única). */
async function elegirSiPregunta(page: Page, i: number, foto?: string) {
  if (
    !(await menu(page)
      .isVisible()
      .catch(() => false))
  )
    return null;
  const o = renglonesDelMenu(page);
  const n = await o.count();
  if (n === 0) return null;
  const k = Math.min(i, n - 1);
  const c = await o.nth(k).getAttribute("data-clave");
  if (foto) await page.screenshot({ path: foto });
  const antes = JSON.stringify(await puestas(page));
  await o.nth(k).click();
  /* El borrador se guarda un momento después: se espera a que cambie. */
  await expect
    .poll(async () => JSON.stringify(await puestas(page)), { timeout: 4000 })
    .not.toBe(antes)
    .catch(() => {});
  return c;
}

async function alEstudioCon(page: Page, sku: string) {
  await clienteNuevo(page, "CLIENTE BARRIDO V98");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, sku);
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
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page
    .getByTestId("panel-del-pedido")
    .getByTestId("personalizar-bordado-partida")
    .nth(0)
    .click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
}

/* DESDE EL 30-NOV (Diego: «al arrastrar un logotipo, que me salgan solo las 3
 * posiciones MÁS usadas, las demás, agregar un botón de "MÁS" y ahí dentro
 * esconder TODAS las demás»): mientras se arrastra un logotipo sólo se
 * encienden las 3 + «Más»; los demás puntos se ocultan. Las posiciones de las
 * 3 se asignan por ARRASTRE (a su zona o a su punto); las demás, por «Más»
 * (abrir la hoja y elegir la posición por su nombre). Siempre se verifica la
 * clave exacta en `unitam:borrador`. */
const zonaTop = (page: Page) => page.getByTestId("zona-top");
const hojaMas = (page: Page) => page.getByTestId("hoja-mas-posiciones");

/** Arrastra `desde` y, con el gesto ya vivo (las 3 y «Más» sólo salen al
 *  arrastrar), suelta en lo que diga `hacia`. */
async function arrastrarHasta(
  page: Page,
  desde: Locator,
  hacia: () => Promise<{ x: number; y: number }>,
) {
  const o = await centro(desde);
  await page.mouse.move(o.x, o.y);
  await page.mouse.down();
  await page.mouse.move(o.x + 30, o.y - 30, { steps: 6 });
  await page.waitForTimeout(150);
  const a = await hacia();
  await page.mouse.move(a.x, a.y, { steps: 16 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

/** Por «Más»: soltar en «Más», y en la hoja elegir la posición POR SU NOMBRE
 *  (el primer nombre de `nombres` que la hoja ofrezca libre). */
async function porMas(page: Page, desde: Locator, nombres: RegExp[]) {
  await arrastrarHasta(page, desde, () => centro(page.getByTestId("zona-mas")));
  await expect(hojaMas(page)).toBeVisible();
  const ops = hojaMas(page).locator('[data-testid="mas-posicion"]:enabled');
  for (const n of nombres) {
    const op = ops.filter({ has: page.locator("span", { hasText: n }) }).first();
    if ((await op.count()) === 0) continue;
    const nombre = (await op.locator("span").first().textContent())!;
    const clave = (await op.getAttribute("data-clave"))!;
    const antes = JSON.stringify(await puestas(page));
    await op.click();
    await expect(hojaMas(page)).toHaveCount(0);
    await expect
      .poll(async () => JSON.stringify(await puestas(page)), { timeout: 4000 })
      .not.toBe(antes)
      .catch(() => {});
    return { clave, nombre };
  }
  await page.keyboard.press("Escape");
  return null;
}

/** Casos 0, 9, 2, 9b, 1, 4, 3 y 10 con logotipos de la tira. */
async function barridoDeLogotipos(page: Page, tag: string) {
  const tira = page.getByTestId("logotipo-para-asignar");
  /* 0 · Con los logotipos esperando y nada puesto, el estudio abre de FRENTE. */
  await page.waitForTimeout(500);
  const nPecho = await pecho(page).count();
  console.log(tag, "CASO0 puntos de pecho", nPecho);
  expect.soft(nPecho, `${tag} 0: abre de frente`).toBeGreaterThan(0);
  await page.screenshot({ path: `${FINAL}/${tag}-0-estudio.png` });

  /* 9 · Soltar fuera de la prenda y de las zonas: nada cambia. */
  const a9 = await puestas(page);
  await arrastrar(page, tira.first(), { x: 5, y: 400 });
  expect.soft(await puestas(page), `${tag} 9`).toEqual(a9);

  /* 2 · Una de las 3, por ARRASTRE a su zona: cae EXACTA en su clave. */
  let clave2 = "";
  await arrastrarHasta(page, tira.first(), async () => {
    await expect(zonaTop(page)).toHaveCount(3);
    clave2 = (await zonaTop(page).first().getAttribute("data-clave"))!;
    return centro(zonaTop(page).first());
  });
  const d2 = await puestas(page);
  console.log(tag, "CASO2 de las 3", clave2, JSON.stringify(d2));
  expect.soft(d2[clave2], `${tag} 2: en ${clave2}`).toBe("L:LN00001");
  await enSuZona(page, clave2, `${tag} 2`);
  await page.screenshot({ path: `${FINAL}/${tag}-2-de-las-3.png` });

  /* 9b · «Más» y Escape con la hoja abierta: nada cambia. */
  const a9b = await puestas(page);
  await arrastrarHasta(page, tira.last(), () => centro(page.getByTestId("zona-mas")));
  await expect.soft(hojaMas(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.soft(hojaMas(page)).toHaveCount(0);
  expect.soft(await puestas(page), `${tag} 9b`).toEqual(a9b);

  /* 1 · Una que NO es de las 3 (de frente: cuello primero; ni manga ni puño,
   * que se pintan en su vista lateral), por «MÁS» y su nombre: exacta. */
  const a1 = await puestas(page);
  const m1 = await porMas(page, tira.last(), [/^Cuello derecho$/, /^Cuello/, /^(?!Manga|Puño)/]);
  const clave1 = m1?.clave ?? "";
  const d1 = await puestas(page);
  console.log(
    tag,
    "CASO1 por Más",
    m1?.nombre,
    clave1,
    JSON.stringify(a1),
    "→",
    JSON.stringify(d1),
  );
  expect.soft(clave1, `${tag} 1: se eligió en «Más»`).not.toBe("");
  expect.soft(d1[clave1], `${tag} 1: en ${clave1}`).toBe("L:LN00002");
  if (clave1) await enSuZona(page, clave1, `${tag} 1`);

  /* 4 · Puesto → zona ocupada por otro logotipo: intercambian. */
  if (clave1 && clave2) {
    const a4 = await puestas(page);
    await arrastrar(page, marca(page, clave1), await centro(marca(page, clave2)));
    if (await menu(page).isVisible()) await page.keyboard.press("Escape");
    const d4 = await puestas(page);
    console.log(tag, "CASO4", JSON.stringify(a4), "→", JSON.stringify(d4));
    expect.soft(d4[clave1], `${tag} 4: ${clave1}`).toBe(a4[clave2]);
    expect.soft(d4[clave2], `${tag} 4: ${clave2}`).toBe(a4[clave1]);
  }

  /* 3 · Puesto → el PUNTO VERDE de otra de las 3, libre: se muda EXACTO a esa
   * clave y la vieja queda vacía (si ningún punto de las 3 libre se ve de
   * frente, su zona junto a la prenda). */
  if (clave1) {
    const a3 = await puestas(page);
    let nueva = "";
    let por = "";
    await arrastrarHasta(page, marca(page, clave1), async () => {
      const puntos = page.locator(
        '[data-testid="posicion-libre-en-la-prenda"][data-top-clave]:visible',
      );
      for (let i = 0; i < (await puntos.count()); i++) {
        const t = (await puntos.nth(i).getAttribute("data-top-clave"))!;
        if (t in a3) continue;
        [nueva, por] = [t, `punto ${await puntos.nth(i).getAttribute("data-posicion")}`];
        return centro(puntos.nth(i));
      }
      for (let i = 0; i < (await zonaTop(page).count()); i++) {
        const t = (await zonaTop(page).nth(i).getAttribute("data-clave"))!;
        if (t in a3) continue;
        [nueva, por] = [t, "zona"];
        return centro(zonaTop(page).nth(i));
      }
      return { x: 5, y: 400 };
    });
    await expect.poll(async () => (await puestas(page))[clave1]).toBeUndefined();
    const d3 = await puestas(page);
    console.log(tag, "CASO3", por, nueva, JSON.stringify(a3), "→", JSON.stringify(d3));
    expect.soft(d3[clave1], `${tag} 3: vieja vacía`).toBeUndefined();
    expect.soft(d3[nueva], `${tag} 3: en ${nueva}`).toBe(a3[clave1]);
    if (nueva) await enSuZona(page, nueva, `${tag} 3`);
    await page.screenshot({ path: `${FINAL}/${tag}-3-mudado.png` });
  }
}

const TEXTO = "T:JUAN PEREZ";
const dondeEstaElTexto = async (page: Page) =>
  Object.entries(await puestas(page)).find(([, v]) => v === TEXTO)?.[0];

test("barrido: logotipos y textos en la camisa", async ({ page }) => {
  await alEstudioCon(page, "CACSML0A2203C");
  await barridoDeLogotipos(page, "camisa");

  /* 8 · Texto por la interfaz: «Subir nuevo bordado» → Texto → lugar exacto. */
  await page.getByTestId("subir-nuevo-bordado").click();
  await page.getByTestId("que-va-texto").click();
  const lg = page.getByTestId("clave-texto-LG006A");
  if (await lg.isVisible().catch(() => false)) await lg.click();
  const donde = page.locator('[data-testid="donde-opcion"]:enabled').first();
  const clave8 = (await donde.getAttribute("data-clave"))!;
  await donde.click();
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("ventana-reemplazar-archivo").getByRole("button").last().click();
  await page.waitForTimeout(800);
  const d8 = await puestas(page);
  console.log("camisa CASO8", clave8, JSON.stringify(d8));
  expect.soft(d8[clave8], `8: texto en ${clave8}`).toBe(TEXTO);
  await enSuZona(page, clave8, "8");
  await page.screenshot({ path: `${FINAL}/camisa-8-texto.png` });

  /* 6 · Texto a una zona fuera del pecho: no disponible, regresa. */
  const t6 = await dondeEstaElTexto(page);
  if (t6 && (await noPecho(page).count()) > 0) {
    const a6 = await puestas(page);
    /* De lado (arriba/abajo junto al logotipo es otro gesto: el lado del texto). */
    const t = await centro(marca(page, t6));
    const ps = await noPecho(page).evaluateAll((xs) =>
      xs.map((x) => {
        const r = x.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }),
    );
    const lado = ps
      .filter((p) => Math.abs(p.x - t.x) > Math.abs(p.y - t.y) + 20)
      .sort((a, b) => Math.abs(b.x - t.x) - Math.abs(a.x - t.x))[0];
    console.log("camisa CASO6 destino", JSON.stringify(lado));
    await arrastrar(page, marca(page, t6), lado ?? ps[0]!);
    await expect.soft(menu(page)).toBeHidden();
    if (await menu(page).isVisible()) await page.keyboard.press("Escape");
    expect.soft(await puestas(page), "6: fuera del pecho no cambia").toEqual(a6);
  }

  /* 5 · Texto puesto → pecho con logotipo: selector de TEXTO, logotipo intacto. */
  const t5 = await dondeEstaElTexto(page);
  /* El logotipo del OTRO pecho: el más lejos (en x) del texto. */
  let conLogo: string | undefined;
  if (t5) {
    const tx = (await centro(marca(page, t5))).x;
    let lejos = -1;
    for (const [c, v] of Object.entries(await puestas(page))) {
      if (!v.startsWith("L:") || !(await marca(page, c).isVisible())) continue;
      const d = Math.abs((await centro(marca(page, c))).x - tx);
      if (d > lejos) [lejos, conLogo] = [d, c];
    }
  }
  if (t5 && conLogo) {
    const a5 = await puestas(page);
    await arrastrar(page, marca(page, t5), await centro(marca(page, conLogo)));
    const sel5 = await elegirSiPregunta(page, 0, `${FINAL}/camisa-5-selector-texto.png`);
    const d5 = await puestas(page);
    const ahora = await dondeEstaElTexto(page);
    console.log("camisa CASO5", conLogo, sel5, JSON.stringify(a5), "→", JSON.stringify(d5));
    expect.soft(d5[conLogo], "5: logotipo intacto").toBe(a5[conLogo]);
    if (sel5) expect.soft(ahora, "5: texto en la elegida").toBe(sel5);
    if (ahora) await enSuZona(page, ahora, "5");
  }

  /* 7 · Clic derecho sobre el TEXTO → subposición de texto → exacto. */
  const t7 = await dondeEstaElTexto(page);
  if (t7) {
    await marca(page, t7).click({ button: "right" });
    await page.waitForTimeout(300);
    const n = await renglonesDelMenu(page).count();
    console.log("camisa CASO7 opciones", n);
    expect.soft(n, "7: hay subposiciones de texto").toBeGreaterThan(0);
    const c7 = await elegirSiPregunta(page, 0, `${FINAL}/camisa-7-clic-derecho.png`);
    if (c7) {
      const d7 = await puestas(page);
      console.log("camisa CASO7", c7, JSON.stringify(d7));
      expect.soft(d7[c7], `7: texto en ${c7}`).toBe(TEXTO);
      await enSuZona(page, c7, "7");
    }
  }
});

test("barrido: logotipos en la playera", async ({ page }) => {
  await alEstudioCon(page, "PLCSTPCJ6316C");
  await barridoDeLogotipos(page, "playera");
});
