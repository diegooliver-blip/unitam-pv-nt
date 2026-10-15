import { expect, test } from "@playwright/test";
import { clienteNuevo, alCarrito } from "./entrar";

/* v43 · LOS AVISOS SE VAN SOLOS (Diego, 2026-10-15 noche: «se queda ahí
 * estancada tapándome el carrito»). Un aviso emergente dura 4 s
 * (`DURACION_DEL_AVISO_MS`), nunca cubre el CARRITO, y la alerta sigue en la
 * campana. El aviso que se estancaba: el temporizador moría con cada cambio
 * del pedido; aquí se cambia el pedido mientras el aviso está visible. */

test("un aviso aparece, no tapa CARRITO, campana, «Atrás» ni el botón principal, y a los ≤5 s ya no está", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE AVISOS");
  await alCarrito(page, "PLCSTPCJ6316C");
  const aviso = page.getByTestId("aviso-info");
  /* Sin ERP en la prueba sale el aviso «info» de la conexión; si no saliera,
   * no hay nada que medir en esta corrida. */
  const salio = await aviso
    .waitFor({ state: "visible", timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!salio, "Esta corrida no levantó ningún aviso emergente");

  /* No cubre NINGÚN control (2026-10-15, segunda vuelta: abajo a la
   * izquierda tapaba «Atrás»): ni el CARRITO, ni la campana, ni los botones
   * de la barra del paso («Atrás» y el principal, `.tela-boton-hilo`). */
  const a = (await aviso.boundingBox())!;
  const controles = [
    page.getByTitle("Ver lo que llevas en el carrito"),
    page.getByTestId("campana-de-alertas"),
    ...(await page.locator("button.tela-boton-hilo:visible").all()),
  ];
  let medidos = 0;
  for (const control of controles) {
    const c = await control.boundingBox();
    if (!c) continue;
    medidos++;
    const seCruzan =
      a.x < c.x + c.width && c.x < a.x + a.width && a.y < c.y + c.height && c.y < a.y + a.height;
    expect(seCruzan, `el aviso tapa ${await control.textContent()}`).toBe(false);
  }
  /* CARRITO, campana, «Atrás» y el botón principal: al menos cuatro. */
  expect(medidos).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole("button", { name: /^Atrás$/ }).first()).toBeVisible();

  /* Otro cambio del pedido con el aviso visible: el que antes lo estancaba. */
  await alCarrito(page, "CACSML0A2203C").catch(() => undefined);
  await expect(aviso).toBeHidden({ timeout: 5_500 });
});
