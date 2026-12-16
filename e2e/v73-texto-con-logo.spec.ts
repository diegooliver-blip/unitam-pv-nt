import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  elegirLogotipo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
  colocarTexto,
  aceptarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
  ubicarElTexto,
} from "./entrar";

/* v73 · TEXTO CON CLAVE Y LOGOTIPO + TEXTO EN EL MISMO PECHO (Diego, 2026-11-23).
 * El camino de Diego: logotipo en el pecho izquierdo → «+ Texto» → la CLAVE
 * primero (LG007A, nada preseleccionado) → 2 renglones → «arriba del logotipo»
 * en el pecho izquierdo, sin quitar el logotipo → otro texto LG006A en el pecho
 * derecho (LG007A ya no cabe) → el 4.º renglón queda bloqueado → el cobro dice
 * LG007A «12» + LG006A «3». */

const CAPTURAS =
  process.env.CAPTURAS_V73 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad";
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function arteDePrueba(page: Page) {
  const d = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  return {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(d.split(",")[1]!, "base64"),
  };
}

const izq = '.prenda-marca[data-posicion="Pecho izquierdo"]';
const caja = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;
/** Arrastra el texto del pecho izquierdo en vertical, en la prenda del estudio,
 *  hasta que la etiqueta flotante diga `lado` y `cm`. */
async function arrastrarA(page: Page, lado: "Arriba" | "Abajo", cm: number) {
  const flotante = page.getByTestId("texto-separacion-flotante");
  const t0 = await caja(page, `${izq}[data-texto="si"]`);
  const x = t0.x + t0.width / 2;
  let y = t0.y + t0.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + (lado === "Arriba" ? -8 : 8), { steps: 2 });
  y += lado === "Arriba" ? -8 : 8;
  for (let i = 0; i < 400; i++) {
    const txt = (await flotante.textContent().catch(() => "")) ?? "";
    const m = /^(Arriba|Abajo) del logotipo · ([\d.]+) cm$/.exec(txt.trim());
    if (m && m[1] === lado && parseFloat(m[2]!) === cm) break;
    const paso =
      !m || m[1] !== lado
        ? lado === "Arriba"
          ? -2
          : 2
        : parseFloat(m[2]!) < cm === (lado === "Arriba")
          ? -1
          : 1;
    y += paso;
    await page.mouse.move(x, y);
  }
  await expect(flotante).toHaveText(`${lado} del logotipo · ${cm} cm`);
  await page.mouse.up();
}

test("logotipo + texto LG007A arriba del logo + LG006A en el pecho derecho, tope de 3", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE TEXTO CON LOGO V73");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("que-va-en-la-posicion")).toBeVisible({ timeout: 15_000 });
  await elegirLogotipo(page);
  await page.setInputFiles(
    '[data-testid="de-donde-sale"] input[type="file"]',
    await arteDePrueba(page),
  );
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* De regreso al logotipo: ahí vive «+ Texto en el pecho». */
  /* «+ Texto en el pecho» vive en el estudio (v44 · P6): ya no se regresa a «Logotipo». */

  /* 1 · «+ Texto» y la CLAVE primero, sin preseleccionar. */
  const mas = page.getByTestId("agregar-texto");
  await expect(mas).toBeEnabled({ timeout: 15_000 });
  await mas.click();
  const clave = page.getByTestId("clave-del-texto");
  await expect(clave).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("clave-texto-LG006A")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("clave-texto-LG007A")).toHaveAttribute("aria-pressed", "false");
  /* Clave visual (23-nov tarde): camisa + renglones; la clave, dato secundario. */
  await expect(page.getByTestId("clave-texto-LG006A")).toContainText("1 renglón");
  await expect(page.getByTestId("clave-texto-LG006A")).toContainText("LG006A");
  await expect(page.getByTestId("clave-texto-LG007A")).toContainText("2 renglones");
  await expect(page.getByTestId("clave-texto-LG007A").locator("svg")).toBeVisible();
  await expect(page.getByTestId("texto-completo")).toHaveCount(0);
  await clave.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/texto-visual-clave.png` });

  /* 2 · LG007A → exactamente 2 renglones, Texto 1 y Texto 2. */
  await page.getByTestId("clave-texto-LG007A").click();
  /* 2026-12-09: tras la clave se pregunta el lugar; aquí, el pecho del logotipo. */
  await ubicarElTexto(page, { pecho: "izquierdo", delLogo: "arriba" });
  await expect(page.getByTestId("renglon-1")).toContainText("Texto 1");
  await expect(page.getByTestId("renglon-2")).toContainText("Texto 2");
  await expect(page.getByTestId("renglon-3")).toHaveCount(0);
  await expect(page.getByTestId("agregar-renglon")).toHaveCount(0);

  /* 3 · v46 (DEFINIDO 2026-12-01): «El texto se escribe dentro del estudio». El
   * lugar ya está elegido (el pecho del logotipo); sin la prenda de zonas del
   * paso «Logotipo» (sigue ahí: se prueba con el 2.º texto, paso 4). */
  const editor = page.getByTestId("texto-en-el-estudio");
  await expect(editor).toBeVisible();
  await expect(editor).toContainText("Pecho izquierdo");
  await expect(page.getByTestId("prenda-del-texto")).toHaveCount(0);
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await letraYColorDelTexto(page);
  await page.screenshot({ path: `${CAPTURAS}/texto-visual-escribiendo.png` });
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-ruta", "12");
  await expect(page.getByTestId("renglones-de-la-prenda")).toContainText("2 de 3 renglones");
  await page.getByTestId("texto-listo").click();
  /* 3a · Arrastre en la prenda del estudio: el texto arriba del logo a 5 cm. */
  await arrastrarA(page, "Arriba", 5);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
        const el = b.partidas[0].renglones[0].elecciones as Record<
          string,
          { modo?: string; texto?: { texto?: string; lado?: string; separacionCm?: number } }
        >;
        const t = Object.values(el).find((e) => e?.texto?.texto?.startsWith("JUAN PEREZ"));
        return t ? `${t.texto!.lado} ${t.texto!.separacionCm}` : null;
      }),
    )
    .toBe("arriba 5");
  /* El logotipo sigue puesto en el pecho izquierdo. */
  await expect(page.locator(`${izq}:not([data-texto]) img`).first()).toBeVisible();
  /* 3b · Acercamiento al pecho del texto: el texto va a escala real (de lejos
   * no se lee); con el texto enfocado la lente se acerca sola a su pecho. */
  const lente = page.locator('.prenda-lente[data-acercada="si"]:visible');
  await expect(lente.first()).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${CAPTURAS}/final-acercamiento-texto.png` });
  /* La barra del pie («Generar» + «Atrás») no tapa los controles del escenario
   * (2026-11-23, reproducido a 1536×730): el escenario reserva su alto real. */
  const sobreLaBarra = async () => {
    const barra = (await page.locator(".estudio-acciones").boundingBox())!;
    for (const sel of [
      '[data-testid="camara-de-la-prenda"]',
      '[data-testid="ver-prenda-completa"]',
      ".estudio-prenda-grande > .logos-mini",
    ]) {
      const id = sel;
      const el = page.locator(sel).first();
      if (!(await el.isVisible())) continue;
      const b = (await el.boundingBox())!;
      expect(b.y + b.height, id).toBeLessThanOrEqual(barra.y + 1);
    }
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
    /* La prenda NO se achica para hacer lugar a la barra (≥ 308×462 a 1536×730). */
    const foto = (await page.getByTestId("prenda-activa").first().boundingBox())!;
    console.log(
      "PRENDA",
      page.viewportSize()?.width,
      Math.round(foto.width),
      Math.round(foto.height),
    );
    /* v46 (DEFINIDO 2026-12-01 «Una sola barra abajo»: ningún contenido debajo
     * de la barra). Antes medía 472 px pero el pie quedaba tapado; ahora entera
     * sobre la barra, y «Qué sigue» baja a la barra para no quitarle alto. */
    const barraArriba = (await page.locator(".estudio-acciones").boundingBox())!.y;
    expect(foto.y + foto.height).toBeLessThanOrEqual(barraArriba + 1);
    expect(foto.height).toBeGreaterThanOrEqual(340);
  };
  await sobreLaBarra();
  await page.setViewportSize({ width: 1920, height: 950 });
  await page.waitForTimeout(400);
  await sobreLaBarra();
  await page.screenshot({ path: `${CAPTURAS}/final-estudio-1920x950.png` });
  await page.setViewportSize({ width: 1536, height: 730 });
  await page.waitForTimeout(400);
  /* D4 (previa 2026-11-23): el acercamiento al grupo NO regresa solo mientras
   * el texto siga seleccionado; «Ver prenda completa» lo cierra. */
  await page.waitForTimeout(2_000);
  await expect(lente.first()).toBeVisible();
  if (await page.getByTestId("ver-prenda-completa").isVisible()) {
    await page.getByTestId("ver-prenda-completa").click();
    await expect(lente).toHaveCount(0, { timeout: 6_000 });
  }
  /* 3c · Menú de la zona con logotipo: ofrece texto sin quitar el logotipo. */
  const elLogo = page.locator(
    '[data-posicion="Pecho izquierdo"]:is([data-testid=bordado-en-la-prenda],[data-testid=posicion-enfocada-en-la-prenda]):has(img)',
  );
  /* Blancos de toque (2026-11-23): el texto sólo en su caja real; el centro
   * del logotipo es del logotipo. Gesto real: toque y clic derecho. */
  const elTexto = page.locator('.prenda-marca[data-posicion="Pecho izquierdo"][data-texto="si"]');
  const cajaLogo = (await elLogo.first().locator("img").first().boundingBox())!;
  const cajaTexto = (await elTexto.locator(":scope > *").first().boundingBox())!;
  expect(cajaTexto.y + cajaTexto.height).toBeLessThanOrEqual(cajaLogo.y + 1);
  await page.mouse.click(cajaTexto.x + cajaTexto.width / 2, cajaTexto.y + cajaTexto.height / 2);
  await expect(elTexto).toHaveAttribute("data-enfocada", "si");
  /* Enfocar el texto acerca la lente al grupo; se cierra a mano. */
  await expect(lente.first()).toBeVisible({ timeout: 5_000 });
  if (await page.getByTestId("ver-prenda-completa").isVisible()) {
    await page.getByTestId("ver-prenda-completa").click();
    await expect(lente).toHaveCount(0, { timeout: 6_000 });
  }
  await page.mouse.click(cajaLogo.x + cajaLogo.width / 2, cajaLogo.y + cajaLogo.height / 2);
  await expect(elLogo.first()).toHaveAttribute("data-enfocada", "si");
  await page.mouse.click(cajaLogo.x + cajaLogo.width / 2, cajaLogo.y + cajaLogo.height / 2, {
    button: "right",
  });
  const menuZona = page.getByTestId("menu-del-bordado");
  await expect(menuZona).toBeVisible();
  await expect(menuZona.getByTestId("ctx-agregar-texto").first()).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/final-menu-zona.png` });
  await page.keyboard.press("Escape");
  await expect(menuZona).toHaveCount(0);
  /* Los dos encendidos en el pecho izquierdo: logotipo y texto. */
  await expect(page.locator('.prenda-marca[data-posicion="Pecho izquierdo"]')).toHaveCount(2);
  /* El clic derecho enfocó el logotipo: se vuelve a enfocar el texto. */
  await page.mouse.click(cajaTexto.x + cajaTexto.width / 2, cajaTexto.y + cajaTexto.height / 2);
  await expect(elTexto).toHaveAttribute("data-enfocada", "si");
  /* La tira «Logotipo · Estudio · Revisar» ya no se pinta dentro del estudio
   * (Diego, 2026-12-02): al logotipo se vuelve con el «Atrás» de la pantalla,
   * que abre la tarjeta «Así quedó tu logotipo» con su «Agregar texto»
   * (Diego, 2026-12-04). Ahí ya no está «¿Dónde va el texto?»: sólo se trae a
   * la vista para la captura si sigue en pantalla (2026-12-15). */
  await page.getByRole("button", { name: "Atrás", exact: true }).first().click();
  await expect(page.getByTestId("agregar-texto")).toBeVisible();
  if (await page.getByTestId("donde-va-el-texto").count())
    await page.getByTestId("donde-va-el-texto").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/pantalla-logo-y-texto.png` });

  /* 4 · Otro texto: LG007A ya no cabe (2 de 3) → LG006A en el pecho derecho. */
  await page.getByTestId("agregar-texto").click();
  await expect(page.getByTestId("clave-del-texto")).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("clave-texto-LG007A")).toBeDisabled();
  await expect(page.getByTestId("clave-texto-LG007A-motivo")).toContainText(
    "Ya van 2 de 3 renglones en esta prenda: sólo cabe 1 renglón más",
  );
  await page.getByTestId("clave-texto-LG006A").click();
  /* Posición TOCANDO LA PRENDA (23-nov tarde) en el paso «Logotipo»: zonas que
   * laten con el fantasma del texto, sólo del pecho; el toque coloca el texto. */
  await expect(page.getByTestId("prenda-del-texto")).toBeVisible();
  const zonas = page.getByTestId("zona-del-texto");
  for (const lado of await zonas.evaluateAll((xs) => xs.map((x) => x.getAttribute("data-lado"))))
    expect(["izquierdo", "derecho"]).toContain(lado);
  await page.screenshot({ path: `${CAPTURAS}/texto-visual-zonas.png` });
  /* Fantasmas (2026-11-23): cada uno en su caja real, nunca encima del logotipo
   * ni del texto ya puesto, y uno solo por lugar físico. */
  const cajas = await page.evaluate(() => {
    const r = (sel: string) =>
      [...document.querySelectorAll(`[data-testid="prenda-del-texto"] ${sel}`)].map((x) => {
        const b = x.getBoundingClientRect();
        return { l: b.left, r: b.right, t: b.top, b: b.bottom };
      });
    return { zonas: r(".pdt-zona"), puestos: r('[data-testid="bordado-en-miniatura"]') };
  });
  type R = { l: number; r: number; t: number; b: number };
  const pisa = (a: R, b: R) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  cajas.zonas.forEach((z, i) => {
    for (const p of cajas.puestos) expect(pisa(z, p), `zona ${i} pisa un bordado`).toBe(false);
    cajas.zonas.forEach((o, j) => j > i && expect(pisa(z, o), `zonas ${i}/${j}`).toBe(false));
  });
  await colocarTexto(page, { pecho: "derecho" });
  await page.getByTestId("texto-renglon-1").fill("GERENTE");
  await letraYColorDelTexto(page);
  await expect(page.getByTestId("renglon-1")).toContainText("Texto 3");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-clave", "LG006A");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-ruta", "3");

  /* 5 · Tope: 3 de 3, el 4.º renglón no se puede pedir. */
  await expect(page.getByTestId("renglones-de-la-prenda")).toContainText("3 de 3 renglones");
  await expect(page.getByTestId("agregar-texto")).toBeDisabled();
  await expect(page.getByTestId("tope-de-renglones")).toContainText("no cabe otro texto");
  await page.getByTestId("tope-de-renglones").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/pantalla-tope.png` });

  /* 6 · Hasta el ERP: el cobro dice LG007A y LG006A con sus montos, y el plan
   * que va al PV trae UN pvpednombre con los 3 textos, el kit LG007A «12» y
   * LG006A «3», y el logotipo en su renglón aparte. */
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click({ timeout: 60_000 });
  const resumen = page.getByTestId("resumen-costos");
  await expect(resumen).toBeVisible({ timeout: 20_000 });
  /* La nota de cobro: cada texto con su clave y su ruta (R2/R9). */
  const claves = page.getByTestId("hoja-clave-texto");
  await expect(claves.filter({ hasText: "Texto · LG007A · texto 1 y 2" })).toHaveCount(1);
  await expect(claves.filter({ hasText: "Texto · LG006A · texto 3" })).toHaveCount(1);
  const nota = page.locator("body");
  /* Previa 2026-11-23: la mini del texto se dibuja en satín (TextoEnLaPrenda),
   * así que el texto vive en su aria-label, no en el innerText. */
  await expect(
    page.locator(`[aria-label^="Texto «JUAN PEREZ"][aria-label*="VENTAS"]`).first(),
  ).toBeAttached();
  await expect(page.locator('[aria-label^="Texto «GERENTE»"]').first()).toBeAttached();
  await expect(nota).toContainText(/Texto · LG007A · texto 1 y 2\s*\$50\.00\s*2\s*\$100\.00/);
  await expect(nota).toContainText(/Texto · LG006A · texto 3\s*\$31\.90\s*2\s*\$63\.80/);
  /* CON IVA EN LA HOJA FINAL (Diego, 2026-11-24): con el interruptor en «Con
   * IVA» (por omisión) cada renglón del desglose lleva su IVA: 163.80 × 1.16. */
  await expect(nota).toContainText(/Total de textos\s*4\s*\$190\.01/);
  await page.getByText("Total de textos").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/final-resumen-cobro.png` });
  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  const json = JSON.parse((await plan.getByTestId("plan-json").textContent()) ?? "{}");
  const objetos: Record<string, unknown>[] = [];
  const juntar = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(juntar);
    else if (v && typeof v === "object") {
      objetos.push(v as Record<string, unknown>);
      Object.values(v).forEach(juntar);
    }
  };
  juntar(json);
  const vals = (o: Record<string, unknown>) => Object.values(o).map((x) => String(x ?? ""));
  const conJuan = objetos.filter((o) => vals(o).includes("JUAN PEREZ"));
  expect(conJuan.length).toBeGreaterThan(0);
  for (const o of conJuan) {
    expect(vals(o)).toContain("VENTAS");
    expect(vals(o)).toContain("GERENTE");
  }
  /* Pedlogos (pvPedKitLog; en el JSON copiado con las llaves del SP vivo:
   * «pedidoLogos» / «cveLogotipo», `llaves-del-sp.ts`): LG007A «12», LG006A
   * «3» y el logotipo aparte. */
  const pedlogos: Record<string, unknown>[] = [];
  const buscar = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(buscar);
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        if ((k === "Pedlogos" || k === "pedidoLogos") && Array.isArray(x))
          pedlogos.push(
            ...(x as Record<string, unknown>[]).map((o) => ({
              ...o,
              cve_logotipo: o.cve_logotipo ?? o.cveLogotipo,
            })),
          );
        else buscar(x);
      }
  };
  buscar(json);
  expect(pedlogos.filter((k) => k.cve_logotipo === "LG007A" && k.ruta === "12")).toHaveLength(1);
  expect(pedlogos.filter((k) => k.cve_logotipo === "LG006A" && k.ruta === "3")).toHaveLength(1);
  expect(
    pedlogos.filter((k) => k.cve_logotipo !== "LG007A" && k.cve_logotipo !== "LG006A" && !k.ruta)
      .length,
  ).toBeGreaterThan(0);
});

/* PREVIA 2026-11-23 · LA POLO (el ERP no trae «arriba del logo» en
 * PLCSTPCJ6341C): el lado y la separación se eligen arrastrando el texto (D3; sin mini-barra desde 2026-11-23),
 * el acercamiento encuadra el grupo logo+texto (D4) y las cajas salen de la
 * escena, sin encimarse (D1). */
test("polo: texto arriba a 5 cm y abajo a 2 cm del logotipo arrastrando el texto", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE PREVIA POLO P4");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "PLCSTPCJ6341C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("que-va-en-la-posicion")).toBeVisible({ timeout: 15_000 });
  await elegirLogotipo(page);
  await page.setInputFiles(
    '[data-testid="de-donde-sale"] input[type="file"]',
    await arteDePrueba(page),
  );
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.screenshot({ path: `${CAPTURAS}/p4-prenda-completa.png` });
  /* «+ Texto en el pecho» vive en el estudio (v44 · P6): ya no se regresa a «Logotipo». */
  await page.getByTestId("agregar-texto").click();
  await page.getByTestId("clave-texto-LG007A").click();
  /* 2026-12-09: el estudio pregunta el lugar (pecho izquierdo, junto al logotipo). */
  await ubicarElTexto(page, { pecho: "izquierdo" });
  /* v46 (DEFINIDO 2026-12-01): «El texto se escribe dentro del estudio»; el lugar
   * ya está elegido (el pecho del logotipo) y no se sale al paso «Logotipo». */
  await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
  await expect(page.getByTestId("texto-en-el-estudio")).toContainText("Pecho izquierdo");
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await letraYColorDelTexto(page);
  await page.getByTestId("texto-listo").click();
  const lente = page.locator('.prenda-lente[data-acercada="si"]:visible');
  await expect(lente.first()).toBeVisible({ timeout: 5_000 });
  /* Sin mini-barra (Diego, 2026-11-23): el lado y los cm se eligen ARRASTRANDO
   * el texto respecto a su logotipo, con la etiqueta flotante de cm. */
  await expect(page.locator('[data-testid="mini-barra"]')).toHaveCount(0);
  await arrastrarA(page, "Arriba", 5);
  await page.waitForTimeout(800);
  let tx = await caja(page, `${izq}[data-texto="si"] > *`);
  let lg = await caja(page, `${izq}:not([data-texto]) img`);
  expect(tx.y + tx.height).toBeLessThan(lg.y);
  const esc = await caja(page, ".estudio-prenda-grande");
  expect(tx.y).toBeGreaterThan(esc.y);
  expect(lg.y + lg.height).toBeLessThan(esc.y + esc.height);
  await page.screenshot({ path: `${CAPTURAS}/p4-seleccionado-arriba-5cm.png` });
  await arrastrarA(page, "Abajo", 2);
  await page.waitForTimeout(800);
  tx = await caja(page, `${izq}[data-texto="si"] > *`);
  lg = await caja(page, `${izq}:not([data-texto]) img`);
  expect(tx.y).toBeGreaterThan(lg.y + lg.height);
  await page.screenshot({ path: `${CAPTURAS}/p4-grupo-abajo-2cm.png` });
  if (await page.getByTestId("ver-prenda-completa").isVisible()) {
    await page.getByTestId("ver-prenda-completa").click();
    await expect(lente).toHaveCount(0, { timeout: 6_000 });
  }
  await page.screenshot({ path: `${CAPTURAS}/p4-prenda-completa-con-texto.png` });
});
