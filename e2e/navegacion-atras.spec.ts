import { expect, test, type Page } from "@playwright/test";
import {
  abrirAltaClasica,
  alCarrito,
  clienteNuevo,
  cruzarUmbral,
  elegirCamino,
  entrar,
  cerrarAltaDeMostrador,
} from "./entrar";

/* ATRÁS ES UN PASO, Y ES EL MISMO POR LOS DOS LADOS.
 *
 * Lo reportado: la flecha a veces regresaba al inicio y no al paso anterior,
 * al regresar se perdía lo capturado, y el atrás de la tablet SALÍA de la app.
 * La flecha y el botón del navegador son ahora la misma cosa
 * (`useAtrasDelNavegador` en `src/lib/atras.tsx`), y una recarga en la misma
 * pestaña regresa al mismo lugar con el pedido. */

const SKU = "CAVSML0F4301C";
const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const flecha = (page: Page) => page.getByTitle("Regresar un paso");
const pregunta = (page: Page, texto: RegExp) => page.getByRole("heading", { name: texto });
const partidasGuardadas = (page: Page) =>
  page.evaluate(() => {
    const b = localStorage.getItem("unitam:borrador");
    return b ? (JSON.parse(b) as { partidas: unknown[] }).partidas.length : 0;
  });

test.beforeEach(() => {
  test.slow();
});

test("atrás en el alta retrocede un turno sin borrar lo capturado", async ({ page }) => {
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.fill("CLIENTE ATRAS");
  await nombre.press("Enter");
  await expect(page.getByPlaceholder("833 123 4567")).toBeVisible();

  await flecha(page).click();
  await expect(pregunta(page, /a nombre de quién/i)).toBeVisible();
  await expect(page.getByPlaceholder(/nombre, empresa/i)).toHaveValue("CLIENTE ATRAS");
});

test("desde el catálogo, atrás abre el último turno del alta y no la bienvenida", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE ATRAS");
  await alCarrito(page, SKU, 1);

  await flecha(page).click();
  await expect(pregunta(page, /lleva factura/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0);

  /* Varias veces seguidas: factura → correo → WhatsApp → nombre. */
  await flecha(page).click();
  await expect(pregunta(page, /cuál es su correo/i)).toBeVisible();
  await flecha(page).click();
  await expect(pregunta(page, /whatsapp/i)).toBeVisible();
  await flecha(page).click();
  await expect(pregunta(page, /a nombre de quién/i)).toBeVisible();
  await expect(page.getByPlaceholder(/nombre, empresa/i)).toHaveValue("CLIENTE ATRAS");
  expect(await partidasGuardadas(page)).toBe(1);
});

test("atrás y avanzar conserva el carrito", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE ATRAS");
  await alCarrito(page, SKU, 1);
  await flecha(page).click();
  await expect(pregunta(page, /lleva factura/i)).toBeVisible();
  await cerrarAltaDeMostrador(page);
  await expect(buscador(page)).toBeVisible();
  expect(await partidasGuardadas(page)).toBe(1);
});

test("el atrás del navegador es la flecha y no sale de la app", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE ATRAS");
  await alCarrito(page, SKU, 1);
  await page.goBack();
  await expect(pregunta(page, /lleva factura/i)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.goBack();
  await expect(pregunta(page, /cuál es su correo/i)).toBeVisible();
  await page.goBack();
  await expect(pregunta(page, /whatsapp/i)).toBeVisible();
  expect(await partidasGuardadas(page)).toBe(1);
});

test("en la bienvenida, atrás del navegador no sale ni borra", async ({ page }) => {
  await entrar(page);
  await page.goBack();
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("una recarga a media captura vuelve al mismo lugar con el pedido", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE RECARGA");
  await alCarrito(page, SKU, 1);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(buscador(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/qued[oó] un pedido a medias/i)).toHaveCount(0);
  expect(await partidasGuardadas(page)).toBe(1);

  /* En una pestaña nueva (sin lugar guardado) se OFRECE, como siempre. */
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await cruzarUmbral(page);
  await expect(page.getByText(/qued[oó] un pedido a medias/i)).toBeVisible();
});
