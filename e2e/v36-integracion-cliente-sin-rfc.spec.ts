import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* EL CLIENTE, DESPUÉS DE QUE EL RFC SALIÓ DEL REPOSITORIO.
 *
 * QUÉ CAMBIÓ. `src/lib/clientes.ts` pasó de `[nombre, rfc, clave]` a
 * `[nombre, clave]`: el RFC de persona física lleva la fecha de nacimiento
 * embebida, así que se fue del repo entero. Con él se fueron las claves de los
 * 2 725 clientes que tenían su RFC COMO clave —de 4 328 claves quedan 1 604—.
 *
 * QUÉ PRUEBA ESTE ARCHIVO. Los dos huecos que eso abrió, que son huecos
 * DECLARADOS y por tanto tienen que verse en pantalla:
 *
 *   1. Reconocer a un cliente ya no trae su RFC. El renglón no puede quedarse
 *      en "por capturar" a secas —eso se lee como un campo olvidado—: dice el
 *      motivo, con `MOTIVO_SIN_RFC` de `src/lib/rfc-de-cliente.ts`.
 *   2. La clave que se propone sola ya no se puede comprobar contra el
 *      directorio completo, así que "libre aquí" no significa "libre en el
 *      ERP". Se avisa junto a la clave y se pide confirmarla allá.
 *
 * Y el defecto que tsc NO veía y que esto caza: `rfc: c[1]` metía la CLAVE en
 * el campo del RFC. Un RFC inventado a partir de otro dato es peor que un RFC
 * vacío, porque nadie lo va a volver a mirar. Por eso aquí se afirma que el
 * campo está VACÍO, no solo que hay un aviso.
 */

/** Un cliente real de la base, sin expediente demo y sin clave en el repo:
 * de los 2 725 que la tenían igual a su RFC y se quedaron sin ella. */
const SIN_CLAVE = "3G CARRIERS";

/** Y uno de los 1 604 que SÍ conservan clave. Este es el que caza el defecto:
 * con `rfc: c[1]` su clave se escribía en el renglón del RFC, y como
 * "AMARINESERVICIO" no se parece a un RFC nadie iba a mirarlo dos veces. */
const CON_CLAVE = "A MARINE SERVICIOS";
const SU_CLAVE = "AMARINESERVICIO";

async function pantallaDeCliente(page: Page) {
  await entrar(page);
  await page.getByRole("button", { name: /ya es cliente/i }).click();
  await expect(page.getByRole("textbox", { name: /a nombre de qui/i })).toBeVisible();
}

test("reconocer al cliente no inventa su RFC, y dice por qué está vacío", async ({ page }) => {
  await pantallaDeCliente(page);

  await page.getByRole("textbox", { name: /a nombre de qui/i }).fill("3G CARRIERS");
  const sugerencia = page.locator("form").getByText(SIN_CLAVE, { exact: false }).last();
  await expect(sugerencia).toBeVisible();

  /* La clave se lee en la sugerencia ANTES de tocarla: este cliente no la
   * tiene en el repo, y eso se dice con todas sus letras en vez de dejar el
   * renglón en blanco. */
  await expect(page.getByText(/sin clave registrada/i).first()).toBeVisible();

  await sugerencia.click();

  /* El expediente ya está abierto: el cliente quedó reconocido. La insignia
   * «Cliente UNITAM» se quitó en la limpieza del 2026-10-15; lo que lo dice
   * ahora es el paso 2 «¿Son sus datos?» con su nombre. */
  await expect(page.getByRole("heading", { name: /son sus datos/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: SIN_CLAVE, exact: true })).toBeVisible();

  /* EL RFC ESTÁ VACÍO Y LO DICE. Si alguien vuelve a llenarlo con la clave
   * —que es exactamente lo que hacía `rfc: c[1] || e.rfc`— esta línea cae:
   * "por capturar" desaparecería y en su lugar habría un dato que nadie
   * tecleó. */
  await expect(page.getByText("por capturar").first()).toBeVisible();
  await expect(page.getByText(/el rfc no se guarda en esta plataforma/i)).toBeVisible();

  await page.screenshot({
    path: "test-results/capturas/cliente-registrado-sin-rfc.png",
    fullPage: true,
  });
});

test("la clave del cliente no se escribe en el renglón del RFC", async ({ page }) => {
  await pantallaDeCliente(page);

  await page.getByRole("textbox", { name: /a nombre de qui/i }).fill(CON_CLAVE);
  const sugerencia = page.locator("form").getByText(CON_CLAVE, { exact: false }).last();
  await expect(sugerencia).toBeVisible();
  // La clave sigue saliendo donde le toca: en la sugerencia, junto al nombre.
  await expect(page.getByText(SU_CLAVE, { exact: false }).first()).toBeVisible();

  await sugerencia.click();
  await expect(page.getByRole("heading", { name: /son sus datos/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: CON_CLAVE, exact: true })).toBeVisible();

  /* EL RENGLÓN DEL RFC NO PUEDE CONTENER LA CLAVE. Esta es la línea que tsc no
   * podía escribir: `c[1]` es un `string` en las dos lecturas, así que el
   * compilador aceptaba la de más y la pantalla enseñaba un RFC que no existía. */
  const renglonRfc = page.locator("div", { has: page.locator("dt", { hasText: /^RFC$/ }) }).last();
  await expect(renglonRfc).not.toContainText(SU_CLAVE);
  await expect(page.getByText(/el rfc no se guarda en esta plataforma/i)).toBeVisible();
});

test("la clave propuesta avisa que el directorio ya no está completo", async ({ page }) => {
  await entrar(page);
  /* Sin la pantalla en reposo (C1), el primer toque puede caer antes de que
   * React hidrate: se reintenta hasta que la pantalla cambie. */
  const nombre = page.getByRole("textbox").first();
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(nombre).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20000 });
  await nombre.fill("TALLERES DEL GOLFO SA DE CV");

  /* La propuesta de clave llega con el catálogo de claves, que se trae en
   * diferido: se espera al hecho —la clave escrita en el renglón—, no a un
   * reloj. */
  await expect(page.getByText(/conf[ií]rmala/i)).toBeVisible({ timeout: 20000 });

  /* Y el aviso es una NOTA, no un freno: el alta sigue su curso. Si algún día
   * esto bloquea, la vendedora se queda sin poder dar de alta a nadie por un
   * hueco que no es suyo. */
  await expect(page.getByText(/no se puede dar de alta/i)).toHaveCount(0);

  await page.screenshot({
    path: "test-results/capturas/clave-propuesta-con-aviso.png",
    fullPage: true,
  });
});
