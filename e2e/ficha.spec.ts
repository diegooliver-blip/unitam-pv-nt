import { expect, test, type Page } from "@playwright/test";
import { abrirAltaClasica, entrar, escribirCorreo, cerrarAltaDeMostrador } from "./entrar";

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
  /* Comentario 14 (2026-12-21): el alta se abre con «Atrás» desde el catálogo. */
  await abrirAltaClasica(page);
}

/* LA FICHA SE VOLVIÓ EL HILO DEL PEDIDO (reescritas 2026-11-24).
 *
 * La hoja con renglones «Sin capturar» (`article`) ya no existe: el rediseño
 * «El pedido se cose» (4a657c1f) pasó el alta a una pregunta por pantalla y lo
 * que falta lo dice la barra «Lo que lleva el pedido» (`HiloDelPedido.tsx`:
 * cada etapa con «Falta: …» y «N de 4 pasos cerrados»). La garantía es la
 * misma —el pedido enuncia sus huecos desde el primer momento, no al cerrar—;
 * sólo cambió dónde se ve. Desde el 2026-10-28 la portada no pinta el hilo
 * vacío (DEFINIDO «Sin el recuadro…»), pero sus etiquetas salen al llenarse. */
const hilo = (page: Page) => page.getByRole("navigation", { name: "Lo que lleva el pedido" });

test("el pedido dice qué le falta desde el primer momento, no al cerrar", async ({ page }) => {
  await altaAbierta(page);
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  /* C44: el nombre sale con Enter, nada avanza solo. */
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter");
  await escribirCorreo(page);
  await cerrarAltaDeMostrador(page);

  // Se está armando, no cerrando: el catálogo es lo que está abierto.
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();

  /* Y con el cliente asentado, el hilo ya enumera lo que falta del PEDIDO. */
  const h = hilo(page);
  await expect(h.getByRole("button", { name: /^Cliente: CLIENTE DE PRUEBA/ })).toBeVisible();
  await expect(h.getByRole("button", { name: /^Prendas: Sin prendas/ })).toBeVisible();
  await expect(h.getByRole("button", { name: /^Logotipo: Falta: elegir prendas/ })).toBeVisible();
  await expect(h.getByRole("button", { name: /^Total: Falta: elegir prendas/ })).toBeVisible();
  await expect(h.getByRole("status")).toHaveText(/1 de 4 pasos cerrados/);
});

test("lo que falta se va llenando renglón por renglón, conforme se captura", async ({ page }) => {
  await altaAbierta(page);

  /* Nombre: queda escrito en «Lo que ya contestó» y el turno pasa al WhatsApp,
   * pedido con su porqué. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  /* C44: el nombre sale con Enter, nada avanza solo. */
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  const contesto = page.getByRole("list", { name: "Lo que ya contestó" });
  await expect(page.getByRole("heading", { name: /whatsapp/i })).toBeVisible();
  await expect(contesto).toContainText("CLIENTE DE PRUEBA");

  /* WhatsApp: el décimo dígito lo asienta y descubre la siguiente pregunta
   * (correo, obligatorio desde el 2026-11-06). */
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter");
  await escribirCorreo(page);

  /* Comprobante: contestado, el cliente queda cerrado y se abre el catálogo. */
  await cerrarAltaDeMostrador(page);
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();
  await expect(
    hilo(page).getByRole("button", { name: /^Cliente: CLIENTE DE PRUEBA/ }),
  ).toBeVisible();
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
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter");
  await escribirCorreo(page);
  await cerrarAltaDeMostrador(page);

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
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();
});
