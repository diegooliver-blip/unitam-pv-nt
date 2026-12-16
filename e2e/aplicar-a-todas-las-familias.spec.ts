import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  irAlCierre,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  personalizarDelCarrito,
} from "./entrar";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * Encenderlo copia el bordado ya trabajado a TODAS las prendas del carrito,
 * de cualquier familia (misma lógica que `bordado-para-todas.ts`); apagarlo les devuelve lo que
 * tenían. El estado se lee del pedido, no de un booleano guardado. Ver
 * `src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx`. */

const CAMISAS = ["CACSML0A2203C", "CACSML0A2238C"] as const;
const POLO = "PLCSTPCJ6301C";
const CAPTURAS = process.env.CAPTURAS;

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test.beforeEach(() => {
  test.slow();
});

test("encender copia el logotipo a todas las prendas; apagar las deja como estaban", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE INTERRUPTOR");
  await sinCompuertaPorOmision(page);
  for (const sku of [...CAMISAS, POLO]) await alCarrito(page, sku);

  /* Toques 2 a 4 en UNA prenda: activar, elegir, generar. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await pasarPrendas(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  /* Las otras dos van lisas: desde el 2026-11-23 el carrito no marca prendas
   * (sin «Lleva / Sin bordado»); una prenda lleva bordado cuando el estudio
   * le define uno. El estado se lee en el carrito, que abre «Editar». */
  await page.getByTestId("cierre-editar-pedido").click();
  await expect(carrito(page).locator('[data-estado="definido"]')).toHaveCount(1);
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(0);
  /* Sin botón por renglón (v49/v50): un solo «Editar logotipo nuevo» bajo la
   * lista lleva al estudio, y ningún renglón trae su propio «Personalizar». */
  await expect(personalizarDelCarrito(carrito(page))).toBeVisible();
  await expect(carrito(page).getByTestId("personalizar-bordado-partida")).toHaveCount(0);
  await carrito(page).getByTestId("cerrar-pedido").click();
  await expect(carrito(page)).toBeHidden();

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  const alto = (await interruptor.boundingBox())!.height;
  expect(alto).toBeGreaterThanOrEqual(44);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cierre-interruptor-apagado.png` });

  /* Cada prenda de otra familia recibe la posición EQUIVALENTE de su catálogo
   * del ERP. Desde el 2026-10-20 (orden de Diego: «quita la doble
   * verificación») un toque aplica: ya no hay plan que confirmar; el resumen
   * llega después, como resultado. */
  await interruptor.click();
  /* 2026-10-23: bajo el interruptor ya no sale texto; las restricciones van
   * en la ficha de cada prenda (v58). */
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("cierre-editar-pedido").click();
  await expect(carrito(page).locator('[data-estado="definido"]')).toHaveCount(3);
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(0);
  await carrito(page).getByTestId("cerrar-pedido").click();
  await expect(carrito(page)).toBeHidden();
  await expect(page.getByText(/posición sin confirmar en su catálogo/)).toHaveCount(0);
  await expect(page.getByText(/sin posición del catálogo/)).toHaveCount(0);
  /* La firma no se da por puesta: el consentimiento sigue sin marcar. */
  await irAlCierre(page, "firma");
  await expect(page.getByTestId("consentimiento-casilla")).not.toBeChecked();
  if (CAPTURAS) {
    await page.screenshot({ path: `${CAPTURAS}/cierre-interruptor-encendido.png` });
    /* Con texto no hay digitalización: la sección solo sale con logotipo. */
    const serv = page.getByRole("heading", { name: "Servicios del pedido" });
    if ((await serv.count()) > 0) console.log("SERVICIOS", await serv.locator("..").innerText());
  }

  /* El interruptor vive en el sub-paso «pedido» del cierre (rediseño 4a657c1:
   * una pregunta por pantalla); arriba se fue a «firma», así que se vuelve. */
  await irAlCierre(page, "pedido");
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  /* Apagar las deja como estaban: lisas, sin «Falta definir». */
  await page.getByTestId("cierre-editar-pedido").click();
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(0);
  await expect(carrito(page).locator('[data-estado="definido"]')).toHaveCount(1);
});
