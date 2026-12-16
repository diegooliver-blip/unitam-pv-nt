import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
  clienteNuevo,
  alCarrito,
  firmarYLevantar,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  subPasoDelCierre,
  personalizarDelCarrito,
} from "./entrar";

/* «APLICAR BORDADO A TODAS LAS FAMILIAS» · lo que se hereda y lo que no.
 *
 * Dentro de la familia del origen (misma clasificación ERP y misma manga) la
 * copia es la misma vista previa que el cliente ya vio: hereda el «generado»
 * y «Pagar ahora» va directo al cierre, sin volver al estudio. Una prenda de
 * otra familia recibe el MISMO logotipo en la posición EQUIVALENTE de su
 * catálogo; si la clave cambió, se verifica en el estudio (2026-10-14).
 * La firma sigue en el cierre, sobre todo el pedido. Ver
 * `src/lib/bordado-para-todas.ts`. */

/** Camisas casuales de manga larga del MISMO modelo: PT_CAMISA · manga larga.
 *  Desde el 2-dic el catálogo vivo del ERP sólo ofrece dos colores con tallas
 *  (2245C y 2284C salieron); un modelo distinto ya pediría verificarse. */
const CAMISAS = ["CACSML0A2203C", "CACSML0A2238C"] as const;
/** Polo con catálogo de posiciones que admite la espalda: PT_PLAYERA. */
const POLO = "PLCSTPCJ6301C";

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const estudio = (page: Page) => page.getByTestId("subpasos-del-estudio");
const cierre = (page: Page) =>
  page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i });

/** Borda la primera prenda con un texto en `parte`, lo genera (toque 4) y
 *  abre el carrito para aplicarlo a todas las familias. */
async function bordarGenerarYAplicar(page: Page, parte: string) {
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(estudio(page)).toBeVisible();
  await pasarPrendas(page);
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, parte);
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByTestId("abrir-pedido").click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
}

test.beforeEach(() => {
  test.slow();
});

test("misma familia: se genera una vez, se aplica a todas y se paga sin volver al estudio", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE MISMA FAMILIA");
  for (const sku of CAMISAS) await alCarrito(page, sku, 2);

  await bordarGenerarYAplicar(page, "Pecho-izquierdo");
  const hoja = carrito(page);
  await expect(
    hoja.locator(
      '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
    ),
  ).toHaveCount(CAMISAS.length);
  await expect(hoja.getByText(/lista, misma vista previa/)).toBeVisible();
  /* Ninguna de la misma familia pide verificarse. */
  await expect(hoja.getByTestId("verifica-este-bordado")).toHaveCount(0);

  /* «Pagar ahora» llega a Revisa y cierra, sin pasar por el estudio. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(cierre(page)).toBeVisible();
  await expect(estudio(page)).toHaveCount(0);

  /* La firma y el folio siguen existiendo, en su orden. */
  await firmarYLevantar(page);
});

test("otra familia: recibe el bordado en su posición equivalente; el resumen genera solo su vista previa, sin alarma", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE MISMA FAMILIA");
  await alCarrito(page, CAMISAS[0], 2);
  await alCarrito(page, CAMISAS[1], 2);
  await alCarrito(page, POLO, 2);

  await bordarGenerarYAplicar(page, "Espalda");
  const hoja = carrito(page);
  /* 2026-10-14: el polo —otra familia— recibe el logotipo en la posición
   * EQUIVALENTE de su catálogo (`reglas/posiciones-por-familia.md`). Como la
   * clave cambió, el cliente no ha visto esa vista previa: no hereda
   * «generado» y se pide verificar antes de cobrar. */
  await expect(
    hoja.locator(
      '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
    ),
  ).toHaveCount(3);
  await expect(hoja.locator('[data-estado="falta"]')).toHaveCount(0);
  await expect(hoja.getByTestId("verifica-este-bordado")).toHaveCount(1);

  /* «Pagar ahora» lleva al resumen (2026-10-15)… */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(cierre(page)).toBeVisible();
  await expect(subPasoDelCierre(page, "pedido")).toBeVisible();

  /* …y el resumen genera solo la copia con el arte ya procesado (Diego,
   * 2026-10-16: 'la alarma me mandaba a volver a analizar el mismo bordado'),
   * sin enseñar vistas previas (Diego, 2026-10-19). Sin alarma, sin volver al
   * estudio. */
  await expect(page.getByTestId("copias-ya-vistas")).toHaveCount(0);
  await expect(estudio(page)).toHaveCount(0);
  await expect(page.getByTestId("alarmas-del-resumen")).toHaveCount(0);
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);

  /* La firma y el folio siguen existiendo, en su orden. */
  await firmarYLevantar(page);
});
