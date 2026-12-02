import { expect, test } from "@playwright/test";
import {
  abrirMasOpcionesTamano,
  aceptarRecodificacionSiAparece,
  elegirEnElMenuDelPunto,
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
} from "./entrar";

/* v55 · 4.3 DESPLEGADO Y LOGOTIPO SIN IMAGEN EN LA PRENDA (Diego, 2026-10-18).
 *
 * · «No me gusta el scroll en la selección de la posición, déjalas desplegadas
 *   por default»: la lista del menú de tamaño no tiene scroll propio.
 * · «Deja desplegado lo de nota para taller · pedido Fast»: abierta al entrar.
 * · «Extiende el menú… dimensionándolo con la previsualización de la prenda»:
 *   el menú mide por lo menos lo que la prenda.
 * · «No se ven los logotipos de otras sucursales… que se apliquen en la
 *   prenda»: un logotipo del catálogo SIN imagen publicada ya no desaparece;
 *   en la prenda queda su recuadro con la clave (la imagen real está pendiente
 *   de la URL del servidor de imágenes del NT). */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("4.3 sin scroll, nota abierta, menú a la altura de la prenda y logo sin imagen visible", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DESPLEGADO");
  await alCarrito(page, "PLCSTPCJ6341C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 · un logotipo del índice que NO tiene imagen publicada. */
  /* Con el ERP en vivo el NT publica imagen de casi todos los del índice y ya
   * no queda uno «sin arte» (2-dic): el arte del blob se niega aquí, así el
   * logotipo elegido llega SIN imagen como el caso real. */
  await page.route("**/unitamblobcontaineraz/**", (r) => r.fulfill({ status: 404, body: "" }));
  await page.route("**/erp/logotipos/*/imagen*", (r) => r.fulfill({ status: 404, body: "" }));
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const filas = page.locator('[data-testid="de-donde-sale"] ul button');
  const marcadoSinArte = filas.filter({
    has: page.locator('[title="Este logotipo aún no tiene arte publicado"]'),
  });
  await expect(filas.first()).toBeVisible({ timeout: 15_000 });
  const sinArte = (await marcadoSinArte.count()) > 0 ? marcadoSinArte : filas;
  await expect(sinArte.first()).toBeVisible({ timeout: 15_000 });
  const clave = (await sinArte.first().getByTestId("clave-de-logo").innerText()).trim();
  await sinArte.first().click();
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) await hilos.click();
  else await siguiente.click();

  /* 4.2 · en la prenda ya se ve su recuadro con la clave. */
  await page.getByTestId("logotipo-para-asignar").first().click();
  /* Pecho izquierdo desde su punto verde (ola 24-nov: sin botonera). */
  await elegirEnElMenuDelPunto(page, "Pecho izquierdo");
  await page.getByTestId("continuar-posiciones").click();

  /* 4.3 */
  const menu = page.getByTestId("panel-del-tamano");
  await expect(menu).toBeVisible();
  const recuadro = page.getByTestId("prenda-activa").getByTestId("logo-sin-imagen").first();
  await expect(recuadro).toBeVisible();
  await expect(recuadro).toContainText(clave);

  const lista = menu.getByRole("listbox", { name: "Logotipos del pedido" });
  const desborda = await lista.evaluate((l) => {
    const s = getComputedStyle(l);
    return { overflow: s.overflowY, max: s.maxHeight, sobra: l.scrollHeight - l.clientHeight };
  });
  expect(desborda.max).toBe("none");
  expect(desborda.sobra).toBeLessThanOrEqual(1);

  /* Estudio limpio (v44 · P6): la nota para el taller va en «Más opciones», a
   * un toque; abierta, se ve. */
  await abrirMasOpcionesTamano(page);
  await expect(menu.getByTestId("nota-del-bordado")).toBeVisible();

  /* 2.ª VUELTA DE DISEÑO (ola 24-nov): la fila del arte (logotipos y «Subir
   * nuevo bordado») encabeza la columna derecha; la columna completa —de esa
   * fila al pie del menú— es la que se dimensiona con la prenda. */
  /* 24-nov noche 2: lo que se ve es la HOJA (`paso-4`, el vidrio); la tarjeta
   * `panel-del-tamano` va adentro, sin marco (§3 de estudio-ola24.css), y queda
   * su relleno más corta. La regla «el menú mide lo que la prenda» se mide en
   * la hoja que la colaboradora ve. */
  const m = (await page.getByTestId("paso-4").boundingBox())!;
  const fila = page.locator(".estudio-arte-fila");
  const arriba = (await fila.isVisible()) ? (await fila.boundingBox())!.y : m.y;
  const altoMenu = m.y + m.height - arriba;
  const altoPrenda = (await page.locator(".estudio-prenda-grande").first().boundingBox())!.height;
  expect(altoMenu).toBeGreaterThanOrEqual(altoPrenda - 2);
});
