/* SIN «AJUSTE DEL BORDADO» (Diego, 2026-11-13): se retiró la pantalla
 * («Ajustar logotipo» y su ajuste de las primeras versiones). Las pruebas que
 * la recorrían se quitaron: «un pedido con el logotipo vectorizado entrega el paquete de Diseño en un zip». */
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cruzarElMarcado,
  clienteNuevo,
  firmarYLevantar,
  abrirTalla,
  alTamanoEnLaPrenda,
  asignarPosicion,
  abrirAccionesDelLogotipo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* ═══════════════════════════════════════════════════════════════════════════
 * EL PAQUETE PARA DISEÑO, DESCARGADO DE VERDAD
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ SE PRUEBA, Y POR QUÉ ESTA PRUEBA NO EXISTÍA. El empaquetador está
 * escrito y probado desde hace tiempo, pero SIEMPRE con un `ArteVectorial` de
 * banco: nadie lo había llamado desde un pedido cerrado en la pantalla. El
 * hueco estaba en el camino, no en el empaquetador: el portal trazaba el
 * vector, el estudio lo pintaba, y al desmontarse la pantalla se perdía. El
 * cierre ofrecía la ficha y explicaba que la carpeta no se podía armar.
 *
 * Así que lo que se comprueba aquí no es que el zip se arme —eso ya estaba—,
 * sino que el vector LLEGUE: una colaboradora sube el arte, pasa el portal con
 * sus tres toques propios, cierra el pedido, firma, y el botón de la carpeta
 * entrega un archivo real con su contenido dentro.
 *
 * SE ABRE EL ZIP Y SE LISTAN SUS ARCHIVOS. Un `download` que existe no prueba
 * nada: un zip vacío también se descarga. Se lee el directorio central del
 * propio archivo, sin dependencias, y se exige `logo.svg` —que es el arte— y
 * `hoja-de-arte.pdf` —que es lo que un digitalizador lee sin abrir nada más—.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAPTURAS = path.join(RAIZ, "test-results/paquete-de-diseno");

async function capturar(page: Page, info: TestInfo, nombre: string) {
  const destino = path.join(CAPTURAS, `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: true });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

/** Un logotipo dibujado: el arte de un cliente no entra al repo. Tres barras
 *  de colores planos y distintos, que es lo que el trazador sabe separar en
 *  capas —una capa es un hilo—. */
async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(360, 110, 120, 180);
    return c.toDataURL("image/png");
  });
}

async function clienteYPrenda(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
}

test.beforeEach(() => {
  test.slow();
});

/* ═══════════════════════════════════════════════════════════════════════════
 * EL VECTOR DEL PORTAL LLEGA AL CIERRE Y SALE EN UNA CARPETA
 * ═══════════════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════════════
 * LA RUTA DE ESCAPE SIGUE SIENDO ESCAPE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Un arte que no pasó por el portal no tiene vector, y el cierre lo dice con
 * esas palabras —y con el arreglo— en vez de ofrecer una carpeta que iría sin
 * el arte dentro.
 *
 * SALTADA: LO QUE PROTEGÍA YA NO EXISTE POR ORDEN DE DIEGO. Desde el
 * 2026-10-26 «Pedido levantado» no muestra la entrega a Diseño (fichas,
 * carpeta, alta para el NT, nombre del logotipo): DEFINIDO-POR-DIEGO.md,
 * «2026-10-26 · Estudio de bordado: arrastre, posiciones y pedido levantado»,
 * último punto; commit ae45ea03 la desmontó de `ComprobanteLevantado` y
 * 659003b2 (2026-11-15) borró `EntregaADiseno.tsx`, ya sin montar. Diseño
 * recibe el pedido en el NT. Ni `descargar-paquete`, ni `sin-paquete`, ni
 * `ficha-para-diseno` existen ya en `src/`. Vuelve el día que Diego pida otra
 * vez la carpeta en pantalla. */

test.skip("sin pasar por el portal, el camino automático ya deja arte para la carpeta", async ({
  page,
}, info) => {
  await clienteYPrenda(page);
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();

  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».

  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await firmarYLevantar(page);

  /* ESTO AFIRMABA LO CONTRARIO: sin portal no había vector y la pantalla
   * mandaba a AJUSTAR LOGOTIPO. Ahora el camino automático traza solo: si el
   * vector pasó la compuerta sale la carpeta; si no, viaja «sin vectorizar» y
   * se dice. Lo que ya NO puede pasar es el «nadie lo trazó» (sin-portal). */
  const aviso = page.getByTestId("sin-paquete");
  const carpeta = page.getByTestId("descargar-paquete");
  await expect(carpeta.or(aviso).first()).toBeVisible();
  if (await aviso.isVisible()) {
    await expect(aviso).not.toHaveAttribute("data-motivo", "sin-portal");
  }
  /* Y la ficha sigue completa: lo que falta es el arte, no lo que se sabe de
   * él. */
  await expect(page.getByTestId("ficha-para-diseno")).toBeVisible();
  await capturar(page, info, "5-sin-portal-sin-carpeta");
});
