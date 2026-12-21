import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  tocarPunto,
  aceptarLogotipo,
  logotipoListo,
  cruzarLosHilos,
} from "./entrar";

/* v126 · EL TAMAÑO SE CLASIFICA SOLO Y «VER EN TALLA» SE FUE
 * (retroalimentación de sucursal, 2026-12-21 · comentarios 2 y 9).
 *
 * Por el camino de mostrador (carrito → «Personalizar bordado» → logotipo →
 * dónde va → tamaño):
 *   · en el menú de tamaño ya no existe la fila «Ver en talla»;
 *   · al escribir Alto/Ancho la clasificación sale sola con el nombre del ERP
 *     y su clave de catálogo («Entra en Chico · LG001A»);
 *   · debajo hay UNA línea pasiva con las tallas de la partida en que cabe;
 *   · una medida que no cabe lo dice en esa línea (con el máximo) mientras el
 *     campo tiene foco, aunque el ajuste automático ya la haya bajado.
 * Lógica: `src/lib/medida-libre.ts` (`lineaDeTallasQueCaben`, `topeMasChicoCm`);
 * evals `reglas-medida-libre.ts` y `reglas-clasificacion-de-medida.ts`. */

test.beforeEach(() => {
  test.slow();
});

test("tamaño clasificado solo: sin «Ver en talla», clase con su clave y línea de tallas que caben", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6341C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);

  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo-unitam.png",
    mimeType: "image/png",
    buffer: readFileSync("public/logo-unitam.png"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  /* C22: tras [Usar] sale «Tu logo»; `aceptarLogotipo` lo cruza. */
  await aceptarLogotipo(page);
  await cruzarLosHilos(page);

  await page.getByTestId("logotipo-para-asignar").first().click();
  await tocarPunto(page, "Pecho izquierdo");
  await page.getByTestId("continuar-posiciones").click();

  const alto = page.getByTestId("medida-libre-alto");
  const ancho = page.getByTestId("medida-libre-ancho");
  /* Alto y Ancho a la vista sin abrir nada. */
  await expect(alto).toBeVisible();
  await expect(ancho).toBeVisible();

  /* 1 · Cero «Ver en talla». */
  await expect(page.getByTestId("talla-que-se-ve")).toHaveCount(0);
  await expect(page.getByTestId("panel-del-tamano").getByText(/Ver en talla/i)).toHaveCount(0);

  /* 2 · Escribir una medida → clase y clave, solas. */
  const clase = page.getByTestId("medida-libre-clase");
  const linea = page.getByTestId("tallas-que-caben");
  await ancho.fill("6");
  await expect(clase).toHaveText(/Entra en Chico · LG001A/);
  await expect(clase).toHaveAttribute("data-clave", "LG001A");
  await expect(page.getByTestId("tamano-de-la-posicion")).toHaveAttribute("data-clave", "LG001A");
  await expect(page.getByTestId("clave-del-tamano")).toHaveText(/LG001A/);
  /* 3 · La línea pasiva: una sola, con la talla de la partida. */
  await expect(linea).toHaveCount(1);
  await expect(linea).toHaveText(/^Cabe en tallas? /);

  /* 4 · Una medida que no cabe: la línea lo dice (con el máximo) mientras el
   * campo tiene foco. C46: la medida escrita NO se ajusta sola; sale el aviso
   * con opciones y la persona escoge «Ajustar a…». */
  await ancho.fill("30");
  await expect(linea).toHaveText(/no cabe en .+\(máx\. .+cm/i);
  await expect(page.getByTestId("medida-no-cabe-opciones")).toBeVisible({ timeout: 10_000 });
  await expect(ancho).toHaveValue("30");
  await page.getByTestId("medida-opcion-ajustar").click();
  await ancho.blur();
  await expect(linea).toHaveText(/^Cabe en tallas? /);
  await expect(clase).toHaveText(/Entra en Chico · LG001A/);
});
