import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  irAlCierre,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
} from "./entrar";

/* v51 · SIN ALARMA FALSA DE «BORDADOS SIN GENERAR» (Diego, 2026-10-16).
 *
 * «Falta en Firma: hay 3 bordados sin generar / por verificar … Tócalo para
 * generarlo» y el toque lo mandaba a volver a analizar el MISMO bordado que ya
 * había subido y editado. Las copias de «Aplicar logotipo a todas las
 * familias» en otra familia nacen sin generar (otra prenda, otra posición);
 * el arte ya lo vio el cliente. Ahora el resumen genera solo su vista previa
 * con el arte ya procesado, la enseña y la alarma no sale
 * (`src/lib/copias-ya-vistas.ts`, `cierre/CopiasYaVistas.tsx`). */

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

test("aplicar a todas las familias: el resumen enseña la copia y no pide re-generar", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE SIN ALARMA");
  for (const sku of ["CACSML0A2203C", "PLCSTPCJ6316C"]) await alCarrito(page, sku);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* El tap «Generar» del bordado original se conserva. */
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  await page.getByTestId("cierre-editar-pedido").click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(1).click();
  await carrito(page).getByRole("button", { name: "Cerrar el carrito" }).click();
  await page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ }).click();
  /* Sin confirmación: un toque aplica (orden de Diego, 2026-10-20, «quita la doble verificación»). */

  /* Las copias se generan solas, SIN vistas previas en el resumen (Diego,
   * 2026-10-19: «no quiero ver esas previsualizaciones ahí»). */
  await expect(
    page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("copias-ya-vistas")).toHaveCount(0);

  /* Y no hay alarma de «sin generar» en el resumen ni en la firma. */
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
  await irAlCierre(page, "firma");
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
});
