import { expect, test, type Page } from "@playwright/test";
import { altaRapida, elegirCamino, entrar } from "./entrar";

/* IIS · LA CARPETA COMO EN EL SERVIDOR (e2e/iis.config.ts). Cada prueba toca una
 * pieza que pasa por una función de servidor o por el bridge con la sesión de la
 * tablet; todas deben contestar con el ERP vivo, no con «sin conexión». */

const FIRMA = process.env["FIRMA_IIS"] ?? "";
test.skip(!FIRMA, "sin FIRMA_IIS (ver e2e/iis.config.ts)");

async function sesionReal(page: Page) {
  await page.addInitScript((firma) => {
    const pruebas = { clave: "PRUEBAS", nombre: "PRUEBAS", serie: "PB", almacen: "C-PRUEBA" };
    const ahora = Date.now();
    localStorage.setItem(
      "unitam:sesion",
      JSON.stringify({
        v: 2,
        firma,
        envioReal: false,
        vendedores: [],
        vendedor: "",
        usuario: {
          clave: "JBARRIOS",
          nombre: "SISTEMAS-MERCADOTECNIA",
          puesto: "04",
          nombrePuesto: "VENDEDORA CALLE",
          idPerfil: 4,
          perfil: "CEDIS",
          esAgente: true,
        },
        sucursal: pruebas,
        sucursales: [pruebas],
        permisos: ["PEDIDOS", "CLIENTES", "SOL_LOGOTIPOS"],
        desde: ahora,
        vence: ahora + 8 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("unitam:sucursal", "PRUEBAS");
    /* Teclado físico, como el resto de la suite (el modo Touch abre el teclado en pantalla). */
    localStorage.setItem("unitam:teclado", "nunca");
  }, FIRMA);
}

async function alCatalogo(page: Page) {
  await sesionReal(page);
  await entrar(page);
  await altaRapida(page, "CLIENTE DE PRUEBA IIS");
  await expect(page.locator("img[src*='/prendas/']").first()).toBeVisible({ timeout: 30_000 });
}

test("el bridge contesta por el sitio con la sesión (web.config)", async ({ page }) => {
  await sesionReal(page);
  await page.goto("/");
  await expect(page.locator("html[data-hidratado]")).toHaveCount(1, { timeout: 30_000 });
  const r = await page.evaluate(async (firma) => {
    const x = await fetch("/erp/sesion/vigente", { headers: { "X-Unitam-Sesion": firma } });
    return { status: x.status, cuerpo: (await x.json()) as unknown };
  }, FIRMA);
  expect(r.status).toBe(200);
  expect(r.cuerpo).toMatchObject({ ok: true, usuario: "JBARRIOS" });
});

test("C3 · cupo Super Fast de hoy en el catálogo, con el ERP vivo", async ({ page }) => {
  await alCatalogo(page);
  await page.getByTestId("abrir-super-fast-de-hoy-catalogo").click();
  const v = page.getByTestId("ventana-super-fast-de-hoy");
  await expect(v).toBeVisible();
  await expect(v.getByTestId("super-fast-de-hoy-error")).toHaveCount(0, { timeout: 20_000 });
  await expect(v).toContainText(/quedan|piezas/i, { timeout: 20_000 });
});

test("C8 · existencias a nivel nacional, con el ERP vivo", async ({ page }) => {
  await alCatalogo(page);
  /* La primera tarjeta es «Digitalización» (solicitud de logotipo): una prenda con foto. */
  await page.locator("ul.grid > li button:has(img[src*='/prendas/'])").first().click();
  await page.getByTestId("boton-existencias").first().click();
  await page.getByTestId("pestana-existencias-nacional").click();
  await expect(page.getByTestId("nacional-consultando")).toHaveCount(0, { timeout: 40_000 });
  await expect(page.getByTestId("nacional-sin-erp")).toHaveCount(0);
  await expect(
    page.getByTestId("nacional-contador").or(page.getByTestId("nacional-ninguna")),
  ).toBeVisible();
});

test("C1 · buscar un cliente registrado dice su sucursal de alta", async ({ page }) => {
  await sesionReal(page);
  await entrar(page);
  await elegirCamino(page, "registrado");
  const busca = page
    .getByRole("searchbox")
    .or(page.getByPlaceholder(/nombre|rfc|tel/i))
    .first();
  await busca.fill("INSTITUTO");
  await expect(page.getByText(/sucursal|registrad/i).first()).toBeVisible({ timeout: 30_000 });
});
