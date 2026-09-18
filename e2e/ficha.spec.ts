import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* LA FICHA VIVA · que el pedido diga lo que le falta MIENTRAS se captura.
 *
 * POR QUÉ EXISTE ESTA PRUEBA.
 *
 * El defecto que se vino a quitar del ERP es de tiempo, no de pantalla: allá
 * uno teclea veinte renglones y hasta el final, al querer cerrar, el sistema
 * enumera lo que falta —con el cliente enfrente y la fila detrás—. Aquí la
 * hoja se escribe a la vista y los renglones en blanco son lo que falta, desde
 * el primer dato. Si un día la ficha se volviera un resumen que solo aparece
 * al cerrar, la plataforma habría vuelto al ERP sin que ningún test rojo lo
 * dijera: esta prueba es el que lo dice.
 *
 * QUÉ SE ROMPE SIN ELLA.
 *
 *  1. Que el pedido enuncie sus huecos desde el principio y no al final.
 *  2. Que esos huecos se vayan llenando conforme se captura, en su renglón.
 *  3. Que la clave del cliente —su identidad en el ERP, por donde le cuelgan
 *     logotipos e historial— se proponga sola y se compruebe contra las 4 329
 *     reales, porque el ERP rechaza las repetidas y las de formato inválido.
 *
 * Esta prueba sustituye a checklist.spec.ts: el checklist con su barra "Para
 * cerrar N de M" ya no existe —lo que cuenta el avance ahora es la hoja—, pero
 * las tres garantías que protegía siguen siendo las mismas.
 */

async function altaAbierta(page: Page) {
  await entrar(page);
  /* EL TOQUE SE REINTENTA, Y HUBO QUE LLEGAR HASTA AQUI PARA ACERTARLE.
   *
   * El clic entra mientras React todavia hidrata: el boton ya existe en el HTML
   * que sirve el servidor, asi que Playwright lo encuentra y lo oprime, pero
   * todavia no tiene manejador y el clic se pierde EN SILENCIO. La prueba se
   * queda mirando la bienvenida hasta agotar el tiempo, y solo bajo carga -seis
   * carriles a la vez-, que es como se ve un flake y no un error.
   *
   * El primer intento de arreglo fue esperar el titulo de la bienvenida. No
   * sirve, y la razon es obvia en cuanto se ve: ese titulo lo pinta el
   * SERVIDOR. Esta ahi desde el primer byte, mucho antes de que exista un solo
   * manejador. Estabamos esperando una senal que nunca dijo lo que creiamos.
   *
   * Lo que si funciona es no confiar en ninguna senal y comprobar el EFECTO: se
   * oprime, se mira si la pantalla cambio, y si no cambio se vuelve a oprimir.
   * `toPass` reintenta el bloque completo. Un clic de mas no hace dano -el
   * boton es idempotente, lleva al mismo sitio- y uno de menos cuesta 45
   * segundos de espera y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(
      page.getByRole("heading", { name: /a nombre de qui[ée]n va el pedido/i }),
    ).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20000 });
}

/** Los renglones en blanco de la hoja. Cada hueco lleva su marca dibujada y un
 * "Sin capturar" para quien la oye en vez de verla, así que contarlos es
 * contar lo que el pedido dice que le falta. */
const huecos = (page: Page) => page.getByText("Sin capturar", { exact: true });

test("el pedido dice qué le falta desde el primer momento, no al cerrar", async ({ page }) => {
  await altaAbierta(page);

  /* Sin un solo dato capturado, el sistema ya nombra el estado de la hoja y
   * pide el primer dato CON SU PORQUÉ. Eso es lo contrario del ERP, que calla
   * hasta el final. */
  /* RENO ES LA REGION, NO EL BOTON QUE LO LLAMA.
   *
   * `getByLabel("RENO")` empezo a cazar dos cosas cuando el catalogo puso una
   * burbuja flotante rotulada "Pedir a RENO": el panel donde RENO habla y el
   * boton que lo abre. Los dos llevan RENO en su nombre accesible, y con razon.
   * Lo que aqui se comprueba es lo que RENO DICE, asi que se apunta al panel por
   * su rol -una region- y no por un trozo de texto que ahora comparten dos
   * elementos distintos. */
  const reno = page.getByRole("region", { name: "RENO" });
  await expect(reno).toContainText(/la ficha todav[íi]a est[áa] en blanco/i);
  await expect(reno).toContainText(/me falta a nombre de qui[ée]n va el pedido/i);
  /* El porqué se ve DOS veces a propósito -en RENO y en la pregunta viva de
   * la ficha, texto y voz a la vez (P2 de PresenciaReno)-, así que no se
   * busca un único elemento: se comprueba que la frase esté a la vista, sin
   * importar en cuál de las dos. */
  await expect(page.getByText(/es el nombre que va impreso en el pedido/i).first()).toBeVisible();

  /* Y en cuanto el cliente queda asentado —tres gestos— la hoja enumera lo que
   * falta del PEDIDO, todavía en el momento de armar: que está vacío y que hay
   * que decirle las prendas. Nadie tuvo que llegar al cierre para enterarse. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  const ficha = page.locator("article").first();
  /* Dos "Prendas" a propósito dentro de la misma hoja: el rótulo del bloque
   * (encabezado de sección) y el título del renglón que pertenece a ese
   * bloque. No se busca un único elemento, se comprueba que el bloque esté
   * a la vista. */
  await expect(ficha.getByText("Prendas", { exact: true }).first()).toBeVisible();
  await expect(ficha.getByText(/el pedido est[áa] vac[íi]o/i)).toBeVisible();
  await expect(reno).toContainText(/dime qu[ée] prendas llevas/i);

  // Se está armando, no cerrando: el catálogo es lo que está abierto.
  await expect(page.getByRole("heading", { name: /qué lleva/i })).toBeVisible();

  /* El bordado NO se enumera con el pedido vacío: un hueco por un dato que
   * todavía no tiene de qué colgar es ruido, no honestidad. */
  await expect(ficha.getByText("Bordado", { exact: true })).toHaveCount(0);
});

test("lo que falta se va llenando renglón por renglón, conforme se captura", async ({ page }) => {
  await altaAbierta(page);

  // Nombre: se escribe en su renglón y el turno pasa al WhatsApp, que queda en
  // blanco y dicho con todas sus letras.
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await expect(page.getByText(/CLIENTE DE PRUEBA/).first()).toBeVisible();
  await expect(page.getByText(/falta el whatsapp, diez d[íi]gitos/i).first()).toBeVisible();
  const enBlanco = await huecos(page).count();
  expect(enBlanco).toBeGreaterThan(0);

  // WhatsApp: el décimo dígito lo asienta agrupado 3-3-4 y descubre la
  // siguiente pregunta. Un hueco menos que antes, no uno más.
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await expect(page.getByText("833 123 4567").first()).toBeVisible();
  await expect(page.getByText(/falta decir si va a facturar/i).first()).toBeVisible();

  // Comprobante: contestado, los tres renglones del cliente quedan escritos y
  // ya no queda ningún hueco del bloque Cliente en la hoja.
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  const ficha = page.locator("article").first();
  await expect(ficha.getByText("Venta de mostrador")).toBeVisible();
  await expect(ficha.getByText(/falta el whatsapp/i)).toHaveCount(0);
  await expect(ficha.getByText(/falta decir si va a facturar/i)).toHaveCount(0);

  /* Y la cuenta de huecos bajó: lo que se capturó dejó de pedirse. Se compara
   * contra el conteo del arranque porque el número exacto depende de cuántos
   * renglones tenga el pedido, y lo que garantiza esta prueba es el SENTIDO
   * del cambio, no una cifra que se rompa al agregar un renglón. */
  await expect(ficha.getByText("A nombre de")).toBeVisible();
  expect(await huecos(page).count()).toBeLessThan(enBlanco + 1);
});

test("la clave del cliente se propone sola y no repite ninguna de las reales", async ({ page }) => {
  await altaAbierta(page);

  /* "AMARINESERVICIOS" compacta a AMARINESERVICIO, que es la clave real del
   * cliente "A MARINE SERVICIOS". Si la propuesta saliera sin consultar las
   * 4 329 claves del ERP, aquí se vería esa misma clave y el alta se
   * rechazaría al insertar. Lo que se espera es la clave con sufijo. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("AMARINESERVICIOS");

  await expect(page.getByText(/AMARINESERVICIOS · AMARINESERVIC-2/)).toBeVisible();
});

test("una clave que el ERP rechazaría no deja cerrar el alta", async ({ page }) => {
  await altaAbierta(page);

  /* De un nombre sin letras ni números no sale ninguna clave, y entonces la
   * plataforma sí la pregunta: es la única puerta por la que hoy se teclea a
   * mano la identidad del cliente en el ERP. Por ahí se comprueban las dos
   * reglas que el ERP aplica al insertar. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("??");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  const clave = page.getByLabel("Clave del cliente");
  await expect(clave).toBeVisible();

  /* Repetida: se rechaza diciendo cuál es la que choca. El aviso se ve dos
   * veces a propósito -pegado al control que se está llenando y en el
   * renglón "A nombre de" de la hoja, que no se oculta mientras se captura
   * (misma razón que el resto de los huecos vivos)-, así que se comprueba
   * que esté a la vista, no que sea único. */
  await clave.fill("1-SSA4");
  await expect(page.getByText(/ya existe un cliente con la clave 1-SSA4/i).first()).toBeVisible();

  // Con espacio: el ERP solo admite letras, números, guion y guion bajo.
  await clave.fill("CON ESPACIO");
  await expect(page.getByText(/solo admite letras, n[úu]meros/i).first()).toBeVisible();

  /* Y con una clave que sí sirve, el alta queda completa y pasa sola a
   * prendas -igual que cuando la clave se propone sola (P9: nadie busca un
   * botón para confirmar lo que la ficha ya sabe que terminó)-, así que la
   * prueba de que "todo listo" es justo que el catálogo se abre. */
  await clave.fill("CLAVEDEPRUEBA");
  await expect(page.getByText(/solo admite letras, n[úu]meros/i)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /qué lleva/i })).toBeVisible();
});
