import { expect, test } from "@playwright/test";
import { cruzarUmbral, entrar, esperarHidratado } from "./entrar";

/* EL ACCESO (2026-12-07 · DEFINIDO-POR-DIEGO «Inicio de sesión»). La
 * validación contra el ERP se prueba en `evals/datos/reglas-sesion.ts`; aquí,
 * lo que se ve: sin sesión no hay pedido, con sesión todo lleva su nombre. */

test("sin sesión, la primera pantalla es el acceso y no la bienvenida", async ({ page }) => {
  await page.goto("/");
  await esperarHidratado(page);
  await expect(page.getByTestId("inicio-de-sesion")).toBeVisible();
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0);
  /* La sucursal ya no sale fija en PRUEBAS: se pone sola con el usuario. */
  await expect(page.locator('select[name="sucursal"]')).toHaveValue("");
  await expect(page.locator('select[name="sucursal"]')).toBeDisabled();
  await expect(page.getByText(/bien cosido/i)).toHaveCount(0);

  /* La marca: toda la altura, la mitad del ancho. */
  const vista = page.viewportSize()!;
  const marca = (await page.locator(".acceso__marca").boundingBox())!;
  expect(Math.round(marca.height)).toBe(vista.height);
  expect(Math.abs(marca.width - vista.width / 2)).toBeLessThan(vista.width * 0.02);

  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText("Escribe tu usuario y tu contraseña");

  /* El usuario se escribe en mayúsculas, como en el punto de venta. */
  await page.locator('input[name="usuario"]').fill("jbarrios");
  await expect(page.locator('input[name="usuario"]')).toHaveValue("JBARRIOS");
  /* Sin ERP no se valida a nadie y no se deja pasar. */
  await page.locator('input[name="contrasena"]').fill("la-que-sea");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toContainText(/sin él no se puede validar/i);
  await expect(page.getByTestId("inicio-de-sesion")).toBeVisible();
});

test("con sesión: saludo, pie con su usuario, y cerrar sesión vuelve al acceso", async ({
  page,
}) => {
  await entrar(page);
  await expect(page.getByTestId("saludo-de-sesion")).toHaveText(
    "Hola, Sistemas-Mercadotecnia · Sucursal PRUEBAS",
  );
  await expect(page.getByTestId("pie-quien-atiende")).toHaveText("Atiende JBARRIOS");

  /* La sesión sobrevive a recargar. */
  await page.reload();
  await cruzarUmbral(page);

  await page.getByTestId("pie-quien-atiende").click();
  await expect(page.getByTestId("tarjeta-quien-atiende")).toContainText("Vendedora Calle");
  /* A partir de aquí la prueba quiere ver el acceso: que no se vuelva a sembrar. */
  await page.evaluate(() => localStorage.setItem("unitam:sin-sesion", "1"));
  await page.getByTestId("cerrar-sesion").click();
  await expect(page.getByTestId("inicio-de-sesion")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("unitam:sesion"))).toBeNull();
});

test("el botón «Cerrar sesión» está a la vista en el encabezado y regresa al acceso", async ({
  page,
}) => {
  await entrar(page);
  const salir = page.getByTestId("cerrar-sesion-cabeza");
  await expect(salir).toBeVisible();
  await page.evaluate(() => localStorage.setItem("unitam:sin-sesion", "1"));
  await salir.click();
  await expect(page.getByTestId("inicio-de-sesion")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("unitam:sesion"))).toBeNull();
});
