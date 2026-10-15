import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, alCarrito, pasarPrendas, irAlCierre, letraYColorDelTexto } from "./entrar";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * Encenderlo copia el bordado ya trabajado a TODAS las prendas del carrito,
 * de cualquier familia (misma lógica que `bordado-para-todas.ts`); apagarlo les devuelve lo que
 * tenían. El estado se lee del pedido, no de un booleano guardado. Ver
 * `src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx`. */

const CAMISAS = ["CACSML0A2203C", "CACSML0A2245C"] as const;
const POLO = "PLCSTPCJ6316C";
const CAPTURAS = process.env.CAPTURAS;

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

test("encender copia el logotipo a todas las prendas; apagar las deja como estaban", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE INTERRUPTOR");
  for (const sku of [...CAMISAS, POLO]) await alCarrito(page, sku);

  /* Toques 2 a 4 en UNA prenda: activar, elegir, generar. */
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».
  if (await page.getByTestId("siguiente-al-tamano").isVisible())
    await page.getByTestId("siguiente-al-tamano").click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  /* Las otras dos se marcan a mano: el interruptor no marca ninguna. El
   * «Pedido» del cierre es de sólo lectura: se marcan en el carrito, que abre
   * «Editar». */
  await page.getByTestId("cierre-editar-pedido").click();
  const lleva = carrito(page).getByRole("radio", { name: "Lleva bordado" });
  await lleva.nth(1).click();
  await lleva.nth(2).click();
  await carrito(page).getByRole("button", { name: "Cerrar el carrito" }).click();
  await expect(carrito(page)).toBeHidden();
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(2);

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  const alto = (await interruptor.boundingBox())!.height;
  expect(alto).toBeGreaterThanOrEqual(44);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cierre-interruptor-apagado.png` });

  /* 2026-10-14: encender enseña ANTES el plan y pide confirmar; cada prenda
   * de otra familia recibe la posición EQUIVALENTE de su catálogo del ERP. */
  await interruptor.click();
  await expect(page.getByTestId("resumen-del-plan")).toContainText(/Se aplicará en/);
  await page.getByTestId("confirmar-todas-las-familias").click();
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Bordado definido")).toHaveCount(3);
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(0);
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
  await expect(page.getByText("Falta definir el bordado")).toHaveCount(2);
  await expect(page.getByText("Bordado definido")).toHaveCount(1);
});
