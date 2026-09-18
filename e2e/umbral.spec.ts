import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* EL UMBRAL · la pantalla en la que la tablet descansa entre un cliente y otro.
 *
 * POR QUÉ EXISTE ESTA PRUEBA.
 *
 * El umbral es lo primero que el cliente ve de UNITAM, y es la única pantalla
 * del sistema cuyo valor entero está en lo que NO tiene: ni logo, ni título, ni
 * botón —blanco y el orbe respirando—. Eso lo vuelve frágil de una manera
 * particular: cualquier ajuste que adelante un poco la bienvenida (un fundido
 * en vez de `visibility`, un revelado que arranque antes, un orbe que se monte
 * dos veces) no rompe nada que se note leyendo el código, y sin embargo
 * convierte el plano continuo en un corte de edición. La pantalla seguiría
 * "funcionando" y ya no sería la que se pidió.
 *
 * QUÉ SE ROMPE SIN ELLA.
 *
 *  1. Que la tablet en reposo enseñe SOLO el orbe. Si la bienvenida se filtrara
 *     detrás —aunque fuera medio visible o solo para un lector de pantalla—, el
 *     mostrador estaría mostrando un formulario en reposo, que es justo lo que
 *     el umbral vino a quitar.
 *  2. Que el toque sirva EN CUALQUIER PARTE. La superficie que escucha cubre la
 *     pantalla entera a propósito: no hay nada rotulado que tocar, así que si
 *     algún día solo respondiera el centro, nadie sabría que la tablet despertó.
 *  3. Que el orbe sea UNO. El viaje es el mismo elemento del DOM saliendo del
 *     centro y llegando a su hueco; si al final quedaran dos —el que viajó y el
 *     que la bienvenida pinta en su sitio—, se vería el empalme en el último
 *     fotograma, que es el único que el ojo sí alcanza a ver.
 *  4. Que el saludo bajo el logo siga siendo el saludo. Es la primera frase que
 *     el cliente lee del sistema y está escrita como se habla en el mostrador.
 *
 * Esta prueba es además la que justifica `entrar.ts`: todo lo demás de la suite
 * cruza el umbral para llegar a su trabajo; aquí el umbral ES el trabajo.
 */

/** Cada orbe en pantalla. `:visible` descarta el que la bienvenida tiene
 * escondido debajo con `visibility`, que existe en el DOM pero no se ve. */
const orbes = (page: Page) => page.locator("circle.orbe-anillo-a:visible");

test("la tablet en reposo enseña el orbe y nada más", async ({ page }) => {
  await page.goto("/");

  /* La bienvenida está montada debajo —de ahí sale la medida a la que el orbe
   * tiene que llegar—, pero no se ve ni se puede tocar. Se comprueba con
   * `toBeHidden` y no con `toHaveCount(0)` justo por eso: lo que se garantiza
   * no es que falte, es que esté escondida. */
  await expect(page.getByRole("heading", { name: /vamos a levantar tu pedido/i })).toBeHidden();
  await expect(page.getByRole("button", { name: /ya es cliente/i })).toBeHidden();
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toBeHidden();

  // Y lo único que sí está en pantalla es el orbe.
  await expect(orbes(page)).toHaveCount(1);
});

test("un toque en cualquier parte despierta la tablet y deja la bienvenida tocable", async ({
  page,
}) => {
  await page.goto("/");

  /* SE TOCA UNA ESQUINA, NO EL ORBE. Lo que se está protegiendo es que la
   * superficie que escucha cubra la pantalla entera: si un día solo respondiera
   * el orbe, tocar aquí no haría nada y la tablet se quedaría dormida con el
   * cliente enfrente.
   *
   * El toque se reintenta por la misma razón que en el resto de la suite: entra
   * mientras React todavía hidrata, y hasta que hidrata el clic se pierde EN
   * SILENCIO. Se comprueba el EFECTO y se vuelve a tocar; lo que decide si hay
   * que tocar otra vez es que la puerta del umbral siga ahí. */
  await expect(async () => {
    if ((await page.getByRole("button", { name: "Toca para empezar el pedido" }).count()) > 0) {
      await page.mouse.click(120, 120);
    }
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toBeVisible({
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });

  await expect(page.getByRole("heading", { name: /vamos a levantar tu pedido/i })).toBeVisible();

  /* Visible no basta: el umbral deja una capa encima con el orbe, y una capa
   * que se comiera el toque dejaría la bienvenida mirándose sin poder usarse.
   * La prueba de que se puede tocar es que el camino se abre. */
  await page.getByRole("button", { name: /es la primera vez/i }).click();
  await expect(
    page.getByRole("heading", { name: /a nombre de qui[ée]n va el pedido/i }),
  ).toBeVisible();
});

test("al terminar el viaje queda un solo orbe, no dos", async ({ page }) => {
  await entrar(page);

  /* Mientras el orbe viaja, el hueco que la bienvenida le reserva se apaga con
   * `umbral-hueco` para que no haya dos a la vez. Que esa clase desaparezca es
   * la señal de que el viaje terminó y el orbe del umbral ya se desmontó: es el
   * instante exacto en que se podrían ver los dos. */
  await expect(page.locator(".umbral-hueco")).toHaveCount(0);
  await expect(orbes(page)).toHaveCount(1);
});

test("el saludo bajo el logo dice «Hola, vamos a levantar tu pedido»", async ({ page }) => {
  await entrar(page);

  const saludo = page.getByRole("heading", { name: "Hola, vamos a levantar tu pedido" });
  await expect(saludo).toBeVisible();

  /* Y va DEBAJO del logo, que es lo que lo vuelve un saludo y no un título de
   * página: primero se reconoce la marca, después habla quien atiende. */
  const logo = await page.getByAltText("UNITAM Uniformes").boundingBox();
  const frase = await saludo.boundingBox();
  expect(frase!.y).toBeGreaterThan(logo!.y);
});
