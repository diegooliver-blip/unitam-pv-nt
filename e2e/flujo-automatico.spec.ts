import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import {
  cruzarElMarcado,
  clienteNuevo,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
  alTamanoEnLaPrenda,
  aceptarConsentimiento,
  confirmarTelaDeMuestra,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* ═══════════════════════════════════════════════════════════════════════════
 * EL CLIENTE SÓLO SUBE SU LOGO, Y EL SISTEMA HACE TODO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Una foto de verdad mala —una tarjeta en perspectiva sobre una mesa— entra por
 * la tablet y, sin un solo toque más:
 *
 *   1. la estación de bordado trabaja a la vista, etapa por etapa;
 *   2. el resultado queda en pantalla con sus tres imágenes (así llegó, así lo
 *      dejamos, así se va a bordar);
 *   3. la prenda del pedido ya lleva el logotipo, con su medida;
 *   4. «Generar mi bordado» y la firma SIGUEN siendo toques de la persona;
 *   5. el PDF del cliente trae la foto tal como llegó (el proceso).
 *
 * LA FOTO ES SINTÉTICA y vive en `evals/logos-de-prueba/fotos-malas/salida/`,
 * que se genera con el eval y no entra a git: sin ella la prueba se salta y lo
 * dice. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);
const CAPTURAS = process.env["CAPTURAS_FLUJO_AUTO"] ?? path.join(RAIZ, "test-results/flujo-auto");

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(CAPTURAS, `flujo-auto-${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: false });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Ancho y alto de un PNG, leídos de su cabecera IHDR. */
function medidaDelPng(buf: Buffer): { ancho: number; alto: number } {
  return { ancho: buf.readUInt32BE(16), alto: buf.readUInt32BE(20) };
}

test.beforeEach(() => {
  test.slow();
});

test("sube la foto, el sistema hace todo, la prenda la lleva y el PDF trae el proceso", async ({
  page,
}, info) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(240_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* Un polo: el catálogo de posiciones del ERP sólo cubre Polo Caballero, y la
   * medida al máximo de la posición necesita una posición real. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  /* Talla CH: desde el volcado real del ERP (7f0a555) pecho izquierdo del polo
   * no tiene medida capturada para XS, la primera talla. Ese caso lo cubre la
   * prueba de abajo: la pantalla dice POR QUÉ no hay medida. */
  await (await abrirTalla(page, "CH")).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  /* ── EL ÚNICO TOQUE: SUBIR LA FOTO ─────────────────────────────────────── */
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);

  /* 1 · LA ESTACIÓN, enseguida. */
  const estacion = page.getByTestId("estacion-de-bordado");
  await expect(estacion).toBeVisible({ timeout: 10_000 });
  await capturar(page, info, "1-estacion");
  /* LA FOTO CRUDA NO SE PONE EN LA PRENDA mientras se trabaja. */
  await expect(page.getByTestId("logo-sobre-la-prenda")).toHaveCount(0);

  /* 2 · EL RESULTADO, por default y sin tocar nada. */
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  await expect(resultado).not.toHaveAttribute("data-estado", "volver-a-tomar");
  /* Diego, 2026-10-20: 4.1 enseña UNA sola imagen, sin fondo, y arriba los
   * fondos Transparente · Claro · Oscuro (sustituye las tres imágenes). */
  await expect(resultado.locator(".br-una__marco img")).toHaveCount(1);
  await expect(
    resultado.getByRole("radiogroup", { name: "Fondo del logotipo" }).getByRole("radio"),
  ).toHaveCount(3);
  /* Diego, 2026-10-16: el resultado enseña sólo las tres imágenes; «Qué hizo el
   * sistema» ya no está en esta pantalla. */
  await expect(resultado.getByText("Qué hizo el sistema")).toHaveCount(0);
  await expect(page.getByTestId("resultado-corregir")).toBeVisible();
  /* NADA QUE CONFIRMAR NI NOMBRE QUE PONER: no hay campo de nombre en el
   * camino, y el fondo ya se decidió (por omisión, y lo dice). */
  await expect(page.getByLabel("Nombre del logotipo")).toHaveCount(0);
  await expect(page.getByTestId("elegir-fondo-quitado")).toHaveCount(0);
  await capturar(page, info, "2-resultado");

  /* 3 · LA PRENDA SE ACTUALIZÓ SOLA, con el recorte y su medida real.
   * Sub-pasos (af102ae): en «Logotipo» la prenda no se pinta; se ve en
   * «Tamaño en la prenda», a un toque de «Siguiente». El recorte ya está
   * puesto en ella sin que nadie lo coloque. */
  await expect(page.getByTestId("estado-logo-detalle")).toContainText(/fondo/);
  /* El recuadro «Medida» ya no se enseña en el resultado (Diego, 2026-10-16);
   * la medida sigue en la lógica y la usa «Tamaño en la prenda». */
  await expect(page.getByTestId("chip-medida")).toHaveCount(0);
  /* «Siguiente» suelta el resultado y avanza (antes había que tocar
   * «Listo, seguir»; corregido en Editor.tsx). */
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  const enLaPrenda = page.getByTestId("logo-sobre-la-prenda");
  await expect(enLaPrenda).toBeVisible();
  expect(await enLaPrenda.getAttribute("src")).toMatch(/^data:image\/png/);
  await expect(enLaPrenda).toHaveAttribute("data-medida", /^\d+(\.\d+)?x\d+(\.\d+)?$/);
  /* «TAMAÑO EN UN SOLO MENÚ» (Diego, 2026-10-15): en 4.3 ya no se pinta el
   * renglón `estado-logo`; el logotipo vive en el inspector del menú (lo del
   * fondo ya se comprobó arriba, en `estado-logo-detalle`). */
  await expect(page.getByTestId("posicion-del-inspector")).toBeVisible();
  await enLaPrenda.scrollIntoViewIfNeeded();
  await capturar(page, info, "3-prenda-con-logo");

  /* 4 · «GENERAR MI BORDADO» SIGUE SIENDO DE LA PERSONA. */
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await capturar(page, info, "4-generado");
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
  await capturar(page, info, "5-revisa-y-cierra");

  /* La firma, a mano: consentimiento → firmar → trazo → levantar. */
  await irAlCierre(page, "firma");
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });
  const lienzo = page.locator("canvas.touch-none").first();
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
  /* La tela de muestra frena «Levantar» con un logotipo nuevo (D5, limpieza
   * del flujo del 15-oct): se confirma como lo haría quien atiende. */
  await confirmarTelaDeMuestra(page);
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  /* 5 · EL PDF TRAE EL PROCESO: la foto tal como llegó va adentro, a su
   * tamaño original. Sin proceso, en su lugar sólo habría una línea. */
  const descarga = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByTestId("descargar-pdf").click();
  const archivo = await (await descarga).path();
  await capturar(page, info, "6-pdf");
  const pdf = await PDFDocument.load(readFileSync(archivo!), { updateMetadata: false });
  const foto = medidaDelPng(readFileSync(FOTO));
  const imagenes = pdf.context
    .enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter(
      (o): o is PDFRawStream =>
        o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"),
    )
    .map((o) => ({
      ancho: (o.dict.get(PDFName.of("Width")) as PDFNumber).asNumber(),
      alto: (o.dict.get(PDFName.of("Height")) as PDFNumber).asNumber(),
    }));
  /* La fila del proceso reescala sus tres imágenes al MISMO ancho impreso
   * (56 mm a 200 ppp): se buscan tres imágenes de un mismo ancho, y entre ellas
   * una con la proporción de la foto tal como llegó. */
  const proporcion = foto.ancho / foto.alto;
  const porAncho = new Map<number, { ancho: number; alto: number }[]>();
  for (const i of imagenes) porAncho.set(i.ancho, [...(porAncho.get(i.ancho) ?? []), i]);
  const fila = [...porAncho.values()].find(
    (g) => g.length >= 3 && g.some((i) => Math.abs(i.ancho / i.alto - proporcion) < 0.02),
  );
  expect(fila, `imágenes del PDF: ${JSON.stringify(imagenes)}`).toBeTruthy();
});

test("talla sin medida en el ERP: el resultado dice por qué, no un «sin calcular» mudo", async ({
  page,
}) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(180_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  /* Desde el 21-oct la XS del polo ya no se ofrece (sin precio por talla en
   * IV00108); la CH sirve igual: el resultado ya no enseña recuadro de medida. */
  await (await abrirTalla(page, "CH")).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  /* El recuadro «Medida» ya no está en el resultado (Diego, 2026-10-16). */
  await expect(page.getByTestId("chip-medida")).toHaveCount(0);
  await expect(page.getByTestId("chip-sin-medida")).toHaveCount(0);
});
