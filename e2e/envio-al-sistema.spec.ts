import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* EL CAMINO AUTOMÁTICO VA PRIMERO. Al subir la foto el sistema la prepara
 * solo (estación → resultado); el compilador manual que prueban estos casos
 * se abre con «Corregir algo». */
async function abrirCorreccion(page: Page) {
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Corregir algo" }).click();
}

/* De la foto del cliente al renglón del NT, en el navegador de verdad.
 *
 * Lo que se demuestra aquí, y es lo que hay que poder enseñarle a sistemas
 * antes de pedirles una conexión: una imagen cualquiera entra, y sale un alta
 * de logotipo que el procedimiento del ERP aceptaría — con la clave que
 * devolvería, la medida en centímetros, la clave de tamaño y los puntos de
 * contorno. Todo corrido contra `nt-simulacro.ts`, que es una copia del T-SQL
 * real de los tres procedimientos, no una suposición.
 *
 * Lo que NO se demuestra, y la propia pantalla lo dice: que la red llegue.
 */

/* El logotipo de prueba es `pngDeLogo` (`./logo-de-prueba.ts`): la placa del
 * color pedido con figura calada adentro. Un rectángulo liso lo rechaza, con
 * razón, la compuerta «¿hay logo?». */
const pngDePrueba = pngDeLogo;

async function lista(page: Page) {
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
}

async function subir(page: Page, dataUrl: string) {
  const base64 = dataUrl.split(",")[1]!;
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(base64, "base64"),
  });
}

test("el logotipo ajustado se convierte en un alta que el NT aceptaría", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 600,
    alto: 600,
    x: 200,
    y: 225,
    w: 200,
    h: 150,
    color: "#c81414",
  });
  await lista(page);
  await subir(page, png);

  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("MANTENIMIENTO Y MONTAJE");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: /usar logotipo/i }).click();
  // Usar el corregido abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();

  // La pantalla que se le enseña a sistemas.
  const envio = page.getByText(/lo que se le mandaría al sistema/i);
  await expect(envio).toBeVisible();

  // La clave la arma el servidor: serie de la sucursal + consecutivo.
  await expect(page.getByText("PB4329", { exact: true })).toBeVisible();

  // Lo que quedaría escrito: la descripción en MAYÚSCULAS, como hace el INSERT.
  // `.first()` porque desde v33 la Ficha de Logotipo, más abajo, también la
  // muestra: es el mismo dato leído del mismo lugar, no una segunda verdad.
  await expect(page.getByText("MANTENIMIENTO Y MONTAJE", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Bordado", { exact: true }).last()).toBeVisible();

  // Y el contorno viaja con sus puntos, no vacío.
  const puntos = page.getByRole("definition").filter({ hasText: /^\d+$/ });
  await expect(puntos.first()).toBeVisible();

  /* El JPG del NT sale del MISMO armador que el cierre del pedido: image/jpeg,
   * lado mayor de 350 px como tope, y la validación no le encuentra reparo. */
  const nt = page.getByTestId("listo-para-el-nt");
  await expect(nt).toHaveAttribute("data-imagen", /^image\/jpeg \d+x\d+$/, { timeout: 15_000 });
  const [w, h] = ((await nt.getAttribute("data-imagen")) ?? "")
    .split(" ")[1]!
    .split("x")
    .map(Number);
  expect(Math.max(w!, h!)).toBeLessThanOrEqual(350);
  await expect(nt).not.toContainText(/JPG mide|no son JPG|transparencia/);

  // Se dice, sin adornos, que no se mandó a ningún lado.
  await expect(page.getByText(/no se mandó a ningún lado/i)).toBeVisible();
});

test("los huecos que faltan se nombran, no se esconden", async ({ page }) => {
  await page.goto("/logotipo");

  const png = await pngDePrueba(page, {
    ancho: 500,
    alto: 400,
    x: 150,
    y: 120,
    w: 200,
    h: 160,
    color: "#0369a1",
  });
  await lista(page);
  await subir(page, png);

  await abrirCorreccion(page);
  await page.getByLabel("Nombre del logotipo").fill("FERRETERIA JIMENEZ");
  await page.getByRole("button", { name: "AJUSTAR LOGOTIPO" }).click();
  await expect(page.getByText(/logotipo ajustado/i)).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: /usar logotipo/i }).click();
  // Usar el corregido abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();

  /* Sin catálogo de posiciones el alta iría sin posición, y sin el catálogo de
   * digitalización iría sin ese código. Las dos cosas las acepta el servidor en
   * silencio — por eso la pantalla las dice con su nombre. */
  await expect(page.getByText(/pasa, pero con \d+ hueco/i)).toBeVisible();
  await expect(page.getByText(/cero posiciones/i)).toBeVisible();
  await expect(page.getByText(/sin código de digitalización/i)).toBeVisible();
});
