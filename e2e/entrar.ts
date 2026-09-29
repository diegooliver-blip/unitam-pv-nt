import { expect, type Page } from "@playwright/test";

/* ENTRAR · la única puerta por la que las pruebas llegan a la bienvenida.
 *
 * POR QUÉ EXISTE.
 *
 * Desde el umbral, `/` ya no abre en la bienvenida: abre en la pantalla en
 * reposo —blanco y el orbe— y la bienvenida espera debajo, montada pero
 * escondida con `visibility: hidden` (ver src/components/escena/Umbral.tsx: se
 * esconde así, y no con `opacity`, justo para que nadie —ni un lector de
 * pantalla ni una prueba— pueda tocar lo que el cliente no ve).
 *
 * Esa decisión de diseño es correcta y es exactamente lo que rompe una prueba
 * que entra con `goto("/")` y toca: el botón existe en el DOM, pero Playwright
 * lo ve oculto y se queda esperándolo hasta agotar los 45 s. Doce pruebas se
 * caían así, cada una con su propia forma de abrir la puerta. Ahora la puerta
 * es una sola y está aquí.
 *
 * QUÉ SE ROMPE SIN ESTE ARCHIVO. Todo lo que arranque en `/`: el alta, el
 * catálogo, el bordado, el cierre, el borrador. No con un fallo que explique
 * nada —diría "elemento oculto"—, sino con una suite en rojo que parece hablar
 * del formulario cuando en realidad habla de la pantalla de antes.
 *
 * POR QUÉ NO BASTA CON ESPERAR EL TIEMPO DEL VIAJE. El viaje dura VIAJE_MS y
 * la bienvenida se destapa a REVELA_MS, pero esos números son decisiones de
 * animación: el día que se afinen, una espera de reloj queda o corta —y la
 * prueba falla sin que nada esté mal— o larga —y la suite entera paga el
 * margen—. Lo que aquí se espera es el HECHO: que un elemento real de la
 * bienvenida esté a la vista. Es la misma señal que ve la vendedora.
 */

/** El botón que la bienvenida siempre tiene, y por el que se sabe que la
 * bienvenida ya está de verdad en pantalla. */
const puertaAbierta = (page: Page) => page.getByRole("button", { name: /es la primera vez/i });

/** El toque que despierta la tablet. Nombrado por su nombre accesible porque
 * la superficie del umbral es un botón sin texto: no hay nada que leer en
 * pantalla, a propósito. */
const puertaDelUmbral = (page: Page) =>
  page.getByRole("button", { name: "Toca para empezar el pedido" });

/**
 * Cruza el umbral y no devuelve el control hasta que la bienvenida se pueda
 * tocar. Vale igual después de un `reload()`, que es donde vuelve a aparecer:
 * la tablet recargada es una tablet en reposo otra vez.
 */
export async function cruzarUmbral(page: Page): Promise<void> {
  /* EL TOQUE SE REINTENTA, Y SE COMPRUEBA ANTES QUE EL UMBRAL SIGA AHÍ.
   *
   * Lo primero, por lo mismo que ya documentan los demás specs: el clic entra
   * mientras React todavía hidrata —el botón viene en el HTML del servidor,
   * así que se encuentra y se oprime, pero aún no tiene manejador y el clic se
   * pierde EN SILENCIO, y solo bajo carga—. `toPass` no confía en ninguna
   * señal: oprime, mira si la pantalla cambió, y si no cambió vuelve a oprimir.
   *
   * Lo segundo porque el umbral es una pantalla, no una ley: si un día se
   * quita, este helper tiene que seguir llevando a la bienvenida en vez de
   * quedarse esperando un botón que ya no existe. Por eso se pregunta si está
   * antes de tocarlo, y lo que se afirma siempre es el destino. */
  await expect(async () => {
    if ((await puertaDelUmbral(page).count()) > 0) {
      await puertaDelUmbral(page).click({ timeout: 2000 });
    }
    await expect(puertaAbierta(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20000 });
}

/**
 * Abre la tablet en la bienvenida: navega a `/`, cruza el umbral y espera a que
 * la bienvenida esté visible y tocable. Es el `goto("/")` de esta suite.
 */
export async function entrar(page: Page): Promise<void> {
  await page.goto("/");
  await cruzarUmbral(page);
}

/** Registra el apartado de hoy en efectivo, por lo que falta.
 *
 *  SIN PAGO EL PEDIDO NO SE LEVANTA, como en el ERP: la pantalla de pedidos
 *  no guarda un apartado en cero (`UscPedidosEdit.cs:1474-1479`). Antes estas
 *  pruebas levantaban pedidos sin un peso cobrado porque la tablet solo
 *  avisaba; ahora el botón lo frena y el servidor también. */
export async function cobrarLoDeHoy(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Cobrar \$/ }).click();
  await expect(page.getByText(/falta por cubrir \$0\.00/i)).toBeVisible();
}

/**
 * «¿QUÉ PRENDAS VAN A LLEVAR BORDADO?» · con más de una prenda en el pedido es
 * la primera pregunta del estudio, también al llegar desde el carrito. La
 * prenda con la que se llegó ya viene marcada: basta «Seguir». Con una sola
 * prenda el paso nace contestado y aquí no se toca nada.
 */
export async function pasarPrendas(page: Page): Promise<void> {
  const paso1 = page.getByTestId("paso-1");
  await expect(paso1).toBeVisible();
  const abierto = (await paso1.getAttribute("data-estado")) === "abierto";
  if (!abierto) return;
  await expect(paso1.getByText("¿Qué prendas van a llevar bordado?")).toBeVisible();
  await paso1.getByRole("button", { name: "Seguir", exact: true }).click();
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");
}

/** LAS TALLAS SE ELIGEN ANTES DE ESCRIBIR. La hoja de la prenda enseña una
 *  rejilla de tallas (`chip-talla`) y solo la que se toca despliega su campo
 *  «Cantidad exacta talla …». Toca la talla `indice` si todavía no hay ningún
 *  campo a la vista, y devuelve el primer campo. Con una sola talla (unitalla)
 *  el campo ya está abierto y no se toca nada. */
export async function abrirTalla(page: Page, indice = 0) {
  const campo = page.getByLabel(/Cantidad exacta talla/i).first();
  const chips = page.getByTestId("chip-talla");
  await expect(chips.first().or(campo)).toBeVisible();
  if ((await campo.count()) === 0 && (await chips.count()) > 0) await chips.nth(indice).click();
  await expect(campo).toBeVisible();
  return campo;
}
