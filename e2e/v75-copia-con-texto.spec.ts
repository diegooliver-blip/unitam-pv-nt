import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
} from "./entrar";

/* v75 · COPIAR UN PEDIDO CON LOGOTIPO Y AGREGARLE TEXTO (Diego, 2026-11-24).
 * «Al copiar un pedido ya personalizado con logotipos y luego agregarle
 * textos, QUITA los logotipos.» El pedido copiado se siembra en el borrador tal
 * cual lo arma `comprarOtraVez` (logotipo LN00001 en 0803O0 «LOGOTIPO LADO
 * IZQUIERDO», recodificación de la compra PB-90001, sin generar): datos
 * ficticios. Luego «+ Texto en el pecho» LG007A de 2 renglones ABAJO del
 * logotipo a 5 cm; el logotipo debe seguir, la previa enseña los dos y el plan
 * del PV (Simular envío) lleva logotipo + LG007A ruta 12 + «a 5 cm». */

const CAPTURAS =
  process.env.CAPTURAS_V75 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad";
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

const COPIADO = {
  modo: "imagen",
  logo: "LN00001",
  logoNombre: "LOGO LN00001",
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
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: "LN00001",
    impreso: false,
    observacion: "Recodificación de LN00001 con la medida de la compra PB-90001",
    deCompra: { serie: "PB", folio: "90001" },
  },
};

type Borrador = {
  partidas: { renglones: { elecciones: Record<string, { modo: string; logo?: string }> }[] }[];
};
const borrador = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}") as Borrador);

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("pedido copiado: + texto LG007A abajo del logotipo a 5 cm conserva el logotipo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE COPIA CON TEXTO V75");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  /* La copia: el renglón trae el logotipo de la compra anterior. */
  await page.evaluate((e) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, COPIADO);
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${CAPTURAS}/copia24-01-estudio-copiado.png` });
  const logoSigue = async () => {
    const b = await borrador(page);
    return b.partidas[0]!.renglones[0]!.elecciones["0803O0"]?.logo ?? null;
  };
  expect(await logoSigue()).toBe("LN00001");

  /* + Texto en el pecho: desde el logotipo copiado. */
  const ir = page.getByTestId("subpaso-ir-logotipo");
  if (await ir.isVisible()) await ir.click();
  const mas = page.getByTestId("agregar-texto");
  await expect(mas).toBeEnabled({ timeout: 15_000 });
  await mas.click();
  await page.getByTestId("clave-texto-LG007A").click();
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await letraYColorDelTexto(page);
  expect(await logoSigue()).toBe("LN00001");
  const zonaIzq = page.locator('[data-testid="zona-del-texto"][data-lado="izquierdo"]:enabled');
  if ((await page.getByTestId("prenda-del-texto").getAttribute("data-en-su-lugar")) !== "si")
    await zonaIzq.first().click();
  await page.screenshot({ path: `${CAPTURAS}/copia24-02-texto-puesto.png` });
  expect(await logoSigue()).toBe("LN00001");

  /* ABAJO del logotipo a 5 cm: teclado sobre el texto colocado. */
  const colocado = page.getByTestId("texto-colocado");
  await colocado.focus();
  for (let k = 0; k < 40; k++) {
    const lado = await colocado.getAttribute("data-lado");
    const s = Number(await colocado.getAttribute("data-separacion"));
    if (lado === "abajo" && s === 5) break;
    await page.keyboard.press(lado !== "abajo" || s < 5 ? "ArrowDown" : "ArrowUp");
  }
  await expect(colocado).toHaveAttribute("data-lado", "abajo");
  await expect(colocado).toHaveAttribute("data-separacion", "5");
  await expect(page.getByTestId("cobro-clave")).toHaveAttribute("data-ruta", "12");
  expect(await logoSigue()).toBe("LN00001");

  /* La previa: logotipo y texto en el pecho izquierdo. */
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await page.waitForTimeout(800);
  if (await page.getByTestId("ver-prenda-completa").isVisible())
    await page.getByTestId("ver-prenda-completa").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${CAPTURAS}/copia24-03-previa.png` });
  await expect(page.locator('.prenda-marca[data-posicion="Pecho izquierdo"]')).toHaveCount(2);
  expect(await logoSigue()).toBe("LN00001");

  /* Hasta el plan del PV (Simular envío; nunca Levantar). */
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click({ timeout: 60_000 });
  await expect(page.getByTestId("resumen-costos")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  const crudo = (await plan.getByTestId("plan-json").textContent()) ?? "{}";
  const json = JSON.parse(crudo);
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
  expect(crudo).toContain("LN00001");
  expect(crudo).toMatch(/a 5 ?cm/i);
});

/* LA CAUSA RAÍZ (reproducida 2026-11-24): el pedido copiado abre el estudio en
 * «¿Qué logotipo lleva?» con Logotipo · Texto. Tocar «Texto» sobre la
 * posición del logotipo copiado la CAMBIABA a texto: la confirmación sólo
 * existía para el arte subido (`subidosQueSePierden`), y el logotipo copiado
 * es de catálogo (`arteDelCliente: false`), así que se iba sin preguntar.
 * Ahora «Texto» sobre un logotipo agrega el texto junto a él, en su pecho. */
test("pedido copiado: tocar «Texto» sobre el logotipo copiado agrega el texto y deja el logotipo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE COPIA TOCA TEXTO V75");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.evaluate((e) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, COPIADO);
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  await page.getByTestId("que-va-texto").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${CAPTURAS}/copia24-04-toca-texto.png` });
  const b = await borrador(page);
  const els = b.partidas[0]!.renglones[0]!.elecciones;
  expect(els["0803O0"]?.modo).toBe("imagen");
  expect(els["0803O0"]?.logo).toBe("LN00001");
  expect(Object.values(els).filter((e) => e.modo === "texto")).toHaveLength(1);
  await expect(page.getByTestId("clave-del-texto")).toBeVisible();
});

/* LÍMITE QUE DETIENE (Diego, 2026-11-24): un texto que no cabe en la posición
 * ya no deja continuar, y dice por qué en una línea. */
test("texto que no cabe en el pecho: «Siguiente» deshabilitado con su razón", async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE LIMITE V75");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.evaluate((e) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, COPIADO);
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  await page.getByTestId("que-va-texto").click();
  await page.getByTestId("clave-texto-LG006A").click();
  await page.getByTestId("texto-renglon-1").fill("DEPARTAMENTO DE MANTENIMIENTO GENERAL");
  await letraYColorDelTexto(page);
  const aviso = page.getByTestId("limite-de-medida");
  await expect(aviso).toHaveAttribute("data-bloquea", "si");
  await expect(aviso).toContainText(/^Mide [\d.]+ cm; en pecho izquierdo caben hasta [\d.]+ cm\.$/);
  await expect(page.getByTestId("siguiente-al-tamano")).toBeDisabled();
  /* Vuelta 3 (24-nov): tras la pausa, la mini ventana explica por qué y
   * propone lo más cercano (letra más chica de su familia). Si ni así cabe y
   * LG006A es de un solo texto, lo dice y «Siguiente» sigue apagado. */
  const ventana = page.getByTestId("texto-ajustado");
  await expect(ventana).toBeVisible({ timeout: 5_000 });
  await expect(page.getByTestId("texto-ajustado-razon")).toContainText(
    /^En pecho izquierdo caben hasta [\d.]+ cm de ancho y el texto mide [\d.]+ cm/,
  );
  await expect(page.getByTestId("texto-ajustado-aceptar")).toBeFocused();
  if (await page.getByTestId("siguiente-al-tamano").isDisabled())
    await expect(page.getByTestId("texto-ajustado-razon")).toContainText("acórtalo");
  await aviso.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/ajuste3-texto-${test.info().project.name}.png` });
  await page.getByTestId("texto-ajustado-aceptar").click();
  await expect(ventana).toHaveCount(0);
  /* Uno que SÍ se arregla bajando la letra: se aplica solo y deja seguir. */
  await page.getByTestId("texto-renglon-1").fill("MANTENIMIENTO GENERAL");
  await page.waitForTimeout(1_200);
  if ((await aviso.count()) === 0 || (await ventana.count()) > 0) {
    await page.screenshot({
      path: `${CAPTURAS}/ajuste3-texto-letra-${test.info().project.name}.png`,
    });
  }
  /* Corto: vuelve a dejar. */
  await page.getByTestId("texto-renglon-1").fill("VENTAS");
  await expect(aviso).toHaveCount(0);
  await expect(page.getByTestId("siguiente-al-tamano")).toBeEnabled();
});
