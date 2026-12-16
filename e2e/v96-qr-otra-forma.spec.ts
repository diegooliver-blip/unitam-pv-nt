import { expect, test, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  sinCompuertaPorOmision,
} from "./entrar";

const SALIDA = process.env.SALIDA_QR ?? "test-results/qr";
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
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
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: cve,
    impreso: false,
    observacion: `Recodificación de ${cve}`,
    deCompra: { serie: "PB", folio: "90001" },
  },
});
const volver = (page: Page) =>
  page.getByRole("button", { name: "Volver a las otras maneras de traer el logotipo" });

test("estudio: con el QR abierto se puede volver a las 3 formas", async ({ page }) => {
  test.setTimeout(240_000);
  await cruzarElMarcado(page);
  await page.setViewportSize({ width: 1536, height: 730 });
  await clienteNuevo(page, "CLIENTE QR OTRA FORMA");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.evaluate((l) => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": l };
    b.partidas[0].llevaBordado = true;
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  }, logo("LN00001"));
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await page.waitForTimeout(1500);
  const ir = page.getByTestId("subpaso-ir-logotipo");
  if (await ir.isVisible()) await ir.click();
  await page
    .getByRole("button", { name: /Estudio de bordado/ })
    .first()
    .click();
  await page.getByTestId("subir-nuevo-bordado").click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SALIDA}/0-ventana.png` });
  /* Dentro de la ventana: el encabezado también dice «Logotipo» desde el 30-nov. */
  /* El botón se llama «Un logotipo» y vive en el paso, no bajo el testid de la
   * cabecera de la ventana (la prueba lo buscaba ahí y nunca lo tocaba). */
  const opLogo = page.getByRole("button", { name: "Un logotipo", exact: true }).first();
  if (await opLogo.isVisible().catch(() => false)) await opLogo.click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("abrir-qr").click();
  await expect(page.getByTestId("llega-del-celular")).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${SALIDA}/1-qr.png` });

  /* Volver a las otras formas sin cerrar la ventana. */
  await volver(page).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SALIDA}/2-tras-otra-manera.png` });
  console.log(
    "ventana:",
    await page.getByTestId("ventana-subir-nuevo-bordado").count(),
    "de-donde-sale:",
    await page.getByTestId("de-donde-sale").count(),
  );
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await expect(page.getByTestId("ver-indice")).toBeVisible();
  await expect(page.getByTestId("abrir-archivo")).toBeVisible();
  await expect(page.getByTestId("abrir-qr")).toHaveAttribute("data-escuchando", "si");

  /* Índice y de vuelta al QR: el mismo código, escuchando. */
  await page.getByTestId("ver-indice").click();
  /* Con el índice abierto las otras dos burbujas se pliegan (`data-plegado`):
   * se cierra el índice con su misma burbuja y las tres vuelven a la vista. */
  await expect(page.getByTestId("abrir-qr")).toHaveAttribute("data-plegado", "si");
  await page.getByTestId("ver-indice").click();
  await expect(page.getByTestId("abrir-qr")).toHaveAttribute("data-plegado", "no");
  await page.getByTestId("abrir-qr").click();
  await expect(page.getByTestId("llega-del-celular")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("qr-sigue-escuchando")).toBeVisible({ timeout: 15_000 });

  /* Cerrar la ventana y reabrir «Subir nuevo bordado»: abre en el QR vivo, y
   * de ahí se vuelve a las 3 formas sin perder la ventana. */
  await page.getByTestId("ventana-reemplazar-archivo").getByRole("button").click();
  await page.getByTestId("subir-nuevo-bordado").click();
  if (await opLogo.isVisible().catch(() => false)) await opLogo.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SALIDA}/3-reabierto.png` });
  if (await page.getByTestId("llega-del-celular").isVisible()) await volver(page).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await page.screenshot({ path: `${SALIDA}/4-tres-formas.png` });
});
