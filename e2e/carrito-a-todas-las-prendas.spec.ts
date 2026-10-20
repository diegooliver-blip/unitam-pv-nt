import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  marcarDesdeElCarrito,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
} from "./entrar";

/* EL CAMINO QUE REPORTÓ EL USUARIO, TAL CUAL.
 *
 * Tres prendas de familias distintas → carrito → «Lleva bordado» en la primera
 * → el estudio abre directo en «¿Dónde va el bordado?» (v39: ya NO pregunta
 * qué prendas) → Pecho izquierdo, texto, generar → en el carrito se marcan las
 * otras dos → «Pagar ahora» copia el bordado a las marcadas → en «Revisa tu
 * bordado y cierra» «Aplicar a todas las familias» está encendido → las tres
 * llevan bordado y ninguna queda por verificar ni por definir. Ver
 * `pagar()` en `src/routes/index.tsx` y
 * `src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx`. */

/** Camisa casual (PT_CAMISA), polo (PT_PLAYERA) y bata corta: tres familias. */
const PEDIDO = ["CACSML0A2203C", "PLCSTPCJ6316C", "BAHSMCCC4202D"] as const;

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

/* DESDE EL 2026-10-16 EL CIERRE NO EDITA NI ENSEÑA EL BORDADO por partida
 * (Diego: «sólo ponlo en el carrito»). El resumen ya no dice «Bordado
 * definido»; el estado se comprueba donde ahora vive: el carrito, que el
 * cierre abre con «Editar». */
async function definidosEnElCarrito(page: Page, n: number) {
  await expect(page.getByTestId("cierre-carrusel").getByText("Bordado definido")).toHaveCount(0);
  await page.getByTestId("cierre-editar-pedido").click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).getByText("Bordado definido")).toHaveCount(n);
  await carrito(page).getByRole("button", { name: "Cerrar el carrito" }).click();
  await expect(carrito(page)).toBeHidden();
}

test.beforeEach(() => {
  test.slow();
});

test("carrito → estudio sin preguntar prendas → las otras se marcan en el carrito → cierre → aplicar a todas las familias", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE TODAS LAS PRENDAS");
  for (const sku of PEDIDO) await alCarrito(page, sku);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  /* EL ESTUDIO NO PREGUNTA QUÉ PRENDAS: abre en «¿Dónde va el bordado?»
   * sobre la prenda con la que se llegó. */
  await pasarPrendas(page);
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-descripcion", /CAMISA/i);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  /* Las otras dos se marcan en el carrito: con un bordado ya definido el
   * radio NO salta al estudio, se queda en la hoja. */
  await marcarDesdeElCarrito(page, /POLO/i, { irAlEstudio: false });
  await marcarDesdeElCarrito(page, /BATA/i, { irAlEstudio: false });
  await expect(
    carrito(page).getByRole("radio", { name: "Lleva bordado", checked: true }),
  ).toHaveCount(PEDIDO.length);
  /* UN solo botón (Diego, 2026-10-15): con marcadas sin definir «Pagar ahora»
   * no aparece; el bordado se copia a todas con el de todas las familias. */
  await expect(carrito(page).getByRole("button", { name: "Pagar ahora" })).toHaveCount(0);
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  const interruptor = page.getByTestId("interruptor-todas-las-familias");
  await expect(interruptor).toBeVisible();
  await expect(interruptor).toHaveAttribute("role", "switch");
  /* «Pagar ahora» YA aplicó el mismo logotipo a las otras dos marcadas
   * (`pagar` en routes/index.tsx): se llega al cierre con el
   * interruptor encendido, sin que el estudio pida definir las demás. */
  await expect(interruptor).toHaveAttribute("aria-checked", "true");

  /* Las tres llevan bordado; ninguna por verificar ni por definir. */
  await definidosEnElCarrito(page, PEDIDO.length);
  await expect(page.getByTestId("verifica-este-bordado")).toHaveCount(0);
  await expect(page.getByText(/falta definir/i)).toHaveCount(0);

  /* Y SE PUEDE APAGAR: el bordado se queda solo en la prenda original. */
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
  await definidosEnElCarrito(page, 1);
  /* Y volver a encender lo pone otra vez en las tres (posiciones equivalentes
   * por familia, nunca a ciegas). Desde el 2026-10-20 (orden de Diego: «quita
   * la doble verificación») un toque aplica: el resumen llega como resultado. */
  await interruptor.click();
  await expect(page.getByTestId("resumen-del-resultado")).toContainText(/Aplicado en 2 prendas/);
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  await definidosEnElCarrito(page, PEDIDO.length);
});
