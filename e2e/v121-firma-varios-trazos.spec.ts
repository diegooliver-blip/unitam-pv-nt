import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  cruzarElMarcado,
  entrar,
  altaRapida,
  abrirTalla,
  alTamanoEnLaPrenda,
  aceptarConsentimiento,
  aceptarLogotipo,
  confirmarBorrado,
  irAlCierre,
  logotipoListo,
} from "./entrar";

/* v121 · LA FIRMA ES DE VARIOS TRAZOS (sucursal, 2026-12-21 · comentario 10:
 * «al levantar el dedo ya la da por firmada» y «si borro y vuelvo a firmar ya
 * no me deja levantar»). Con el dedo, en tablet:
 *  - 5 trazos con pausas son UNA firma, y no existe hasta tocar «Listo»;
 *  - borrar 30 veces alternando nunca se traba y «Levantar» se habilita;
 *  - la palma (segundo puntero) y un toque cancelado no firman;
 *  - borrar después de «Listo» invalida y se vuelve a firmar sin recargar;
 *  - girar la tablet a mitad no borra la firma. */

test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));
test.beforeEach(() => test.slow());

const dedo = { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, bubbles: true };
const palma = { pointerType: "touch", pointerId: 8, isPrimary: false, button: 0, bubbles: true };

const lienzoDe = (page: Page) => page.getByTestId("lienzo-firma");
const pad = (page: Page) => page.getByTestId("firma-pad");
const firmado = (page: Page) => page.getByText(/bordado firmado por el cliente/i);
const levantar = (page: Page) => page.locator("[data-levantar]");

/** Un trazo de dedo de (x0,y0) a (x1,y1), en fracciones del lienzo. `fin`
 *  dice cómo termina: levantando, cancelado por el sistema o sin terminar. */
async function trazo(
  l: Locator,
  de: [number, number],
  a: [number, number],
  opciones: {
    puntero?: typeof dedo;
    fin?: "pointerup" | "pointercancel" | null;
    pasos?: number;
  } = {},
) {
  const { puntero = dedo, fin = "pointerup", pasos = 10 } = opciones;
  const b = (await l.boundingBox())!;
  const en = (fx: number, fy: number) => ({
    clientX: b.x + b.width * fx,
    clientY: b.y + b.height * fy,
  });
  await l.dispatchEvent("pointerdown", { ...puntero, ...en(de[0], de[1]), buttons: 1 });
  for (let i = 1; i <= pasos; i += 1) {
    const t = i / pasos;
    await l.dispatchEvent("pointermove", {
      ...puntero,
      ...en(de[0] + (a[0] - de[0]) * t, de[1] + (a[1] - de[1]) * t),
      buttons: 1,
    });
  }
  if (fin) await l.dispatchEvent(fin, { ...puntero, ...en(a[0], a[1]), buttons: 0 });
}

/** Cuántos píxeles con tinta tiene el lienzo. */
function tinta(l: Locator): Promise<number> {
  return l.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n += 1;
    return n;
  });
}

async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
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
}

/** Pedido con bordado, hasta el recuadro de la firma abierto y vacío. */
async function hastaElRecuadro(page: Page) {
  await entrar(page);
  await altaRapida(page, "CLIENTE V121");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await irAlCierre(page, "firma");
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });
  const l = lienzoDe(page);
  await l.scrollIntoViewIfNeeded();
  await expect(l).toBeVisible();
  return l;
}

/** Una firma completa de 3 trazos, sin «Listo». */
async function tresTrazos(l: Locator) {
  await trazo(l, [0.1, 0.5], [0.4, 0.35]);
  await trazo(l, [0.45, 0.6], [0.7, 0.4]);
  await trazo(l, [0.2, 0.75], [0.85, 0.7]);
}

test("v121: 5 trazos con pausas son una sola firma y sólo existe al tocar «Listo»", async ({
  page,
}) => {
  const l = await hastaElRecuadro(page);
  await expect(levantar(page)).toBeDisabled();

  for (let i = 0; i < 5; i += 1) {
    await trazo(l, [0.08 + i * 0.17, 0.3 + (i % 2) * 0.3], [0.2 + i * 0.17, 0.6 - (i % 2) * 0.3]);
    /* Levantar el dedo NO firma: ni acuse, ni firma en el pedido. */
    await expect(pad(page)).toHaveAttribute("data-trazos", String(i + 1));
    await expect(firmado(page)).toHaveCount(0);
    await expect(page.getByTestId("firma-registrada")).toHaveCount(0);
    await page.waitForTimeout(350);
  }
  await expect(levantar(page)).toBeDisabled();

  /* «Listo» mide ≥ 44 px, igual que deshacer y borrar. */
  for (const id of ["firma-lista", "firma-deshacer", "firma-borrar"]) {
    expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  await page.getByTestId("firma-lista").click();
  await expect(firmado(page)).toBeVisible();
  await expect(page.getByTestId("firma-registrada")).toBeVisible();
  await expect(page.getByTestId("huellas-de-la-firma")).toBeVisible();
  await expect(levantar(page)).toBeEnabled();
  /* Los 5 trazos siguen en el lienzo. */
  await expect(pad(page)).toHaveAttribute("data-trazos", "5");
  expect(await tinta(l)).toBeGreaterThan(200);
});

test("v121: «Listo» con el recuadro vacío avisa y no firma; deshacer quita sólo el último trazo", async ({
  page,
}) => {
  const l = await hastaElRecuadro(page);

  await page.getByTestId("firma-lista").click();
  await expect(page.getByTestId("firma-aviso")).toBeVisible();
  await expect(firmado(page)).toHaveCount(0);

  await tresTrazos(l);
  await expect(page.getByTestId("firma-aviso")).toHaveCount(0);
  const conTres = await tinta(l);
  await page.getByTestId("firma-deshacer").click();
  await expect(pad(page)).toHaveAttribute("data-trazos", "2");
  const conDos = await tinta(l);
  expect(conDos).toBeLessThan(conTres);
  expect(conDos).toBeGreaterThan(0);
  await page.getByTestId("firma-deshacer").click();
  await page.getByTestId("firma-deshacer").click();
  await expect(pad(page)).toHaveAttribute("data-trazos", "0");
  expect(await tinta(l)).toBe(0);
  await expect(page.getByTestId("firma-deshacer")).toBeDisabled();
});

test("v121: la palma y un toque cancelado no firman", async ({ page }) => {
  const l = await hastaElRecuadro(page);

  /* Un puntero no primario (la palma apoyada) no deja ni tinta. */
  await trazo(l, [0.6, 0.8], [0.9, 0.85], { puntero: palma });
  await expect(pad(page)).toHaveAttribute("data-trazos", "0");
  expect(await tinta(l)).toBe(0);

  /* Con el dedo abajo, la palma no se mete en el trazo ni lo corta. */
  await trazo(l, [0.1, 0.4], [0.3, 0.4], { fin: null });
  await trazo(l, [0.6, 0.85], [0.9, 0.9], { puntero: palma });
  await expect(pad(page)).toHaveAttribute("data-trazos", "0");
  const b = (await l.boundingBox())!;
  await l.dispatchEvent("pointerup", {
    ...dedo,
    clientX: b.x + b.width * 0.3,
    clientY: b.y + b.height * 0.4,
  });
  await expect(pad(page)).toHaveAttribute("data-trazos", "1");
  await page.getByTestId("firma-borrar").click();
  await expect(pad(page)).toHaveAttribute("data-trazos", "0");

  /* Un trazo largo que el sistema cancela se descarta entero. */
  await trazo(l, [0.1, 0.5], [0.9, 0.5], { fin: "pointercancel", pasos: 20 });
  await expect(pad(page)).toHaveAttribute("data-trazos", "0");
  expect(await tinta(l)).toBe(0);
  await page.getByTestId("firma-lista").click();
  await expect(page.getByTestId("firma-aviso")).toBeVisible();
  await expect(firmado(page)).toHaveCount(0);
  await expect(levantar(page)).toBeDisabled();
});

test("v121: borrar 30 veces alternando nunca se traba; borrar tras «Listo» invalida y se vuelve a firmar", async ({
  page,
}) => {
  const l = await hastaElRecuadro(page);
  const armadas = await page.getByTestId("firma-columna").getAttribute("data-evidencias-armadas");

  for (let i = 0; i < 30; i += 1) {
    await tresTrazos(l);
    if (i % 2 === 0) {
      /* Sin confirmar: borra directo, sin preguntar. */
      await page.getByTestId("firma-borrar").click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
    } else {
      /* Confirmada con «Listo»: borrar pregunta, e invalida la firma. */
      await page.getByTestId("firma-lista").click();
      await expect(firmado(page)).toBeVisible();
      await expect(levantar(page)).toBeEnabled();
      await page.getByTestId("firma-borrar").click();
      await confirmarBorrado(page);
      await expect(firmado(page)).toHaveCount(0);
      await expect(levantar(page)).toBeDisabled();
    }
    await expect(pad(page)).toHaveAttribute("data-trazos", "0");
    expect(await tinta(l), `la tinta no reaparece tras el borrado ${i + 1}`).toBe(0);
    /* El recuadro sigue abierto: no hay que volver a «Firmar el pedido». */
    await expect(lienzoDe(page)).toBeVisible();
    await expect(page.getByTestId("firmar-el-pedido")).toHaveCount(0);
  }

  /* Después de 30 borrados se firma, CON evidencia, y «Levantar» se habilita. */
  await tresTrazos(l);
  await page.getByTestId("firma-lista").click();
  await expect(firmado(page)).toBeVisible();
  await expect(page.getByTestId("huellas-de-la-firma")).toBeVisible();
  await expect(page.getByText(/falta la evidencia de la firma/i)).toHaveCount(0);
  await expect(levantar(page)).toBeEnabled();
  /* El pedido no cambió: la evidencia es la que se armó antes del primer trazo. */
  await expect(page.getByTestId("firma-columna")).toHaveAttribute(
    "data-evidencias-armadas",
    armadas!,
  );
});

test("v121: girar la tablet a mitad de la firma no la borra", async ({ page }) => {
  const l = await hastaElRecuadro(page);
  await trazo(l, [0.1, 0.5], [0.4, 0.35]);
  await trazo(l, [0.45, 0.6], [0.7, 0.4]);
  const antes = await tinta(l);
  expect(antes).toBeGreaterThan(0);

  await page.setViewportSize({ width: 820, height: 1180 });
  await l.scrollIntoViewIfNeeded();
  await expect(pad(page)).toHaveAttribute("data-trazos", "2");
  await expect.poll(() => tinta(l)).toBeGreaterThan(0);
  /* El lienzo se volvió a medir: su tamaño en píxeles es el de la caja nueva. */
  const medida = await l.evaluate((c: HTMLCanvasElement) => {
    const r = c.getBoundingClientRect();
    return Math.abs(c.width - Math.round(r.width * devicePixelRatio));
  });
  expect(medida).toBeLessThanOrEqual(1);

  /* Se sigue firmando en la orientación nueva y sale UNA firma. */
  await trazo(l, [0.2, 0.75], [0.85, 0.7]);
  await expect(pad(page)).toHaveAttribute("data-trazos", "3");
  await page.getByTestId("firma-lista").click();
  await expect(firmado(page)).toBeVisible();
  await expect(levantar(page)).toBeEnabled();

  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByTestId("firma-registrada")).toBeVisible();
  await expect.poll(() => tinta(l)).toBeGreaterThan(0);
});
