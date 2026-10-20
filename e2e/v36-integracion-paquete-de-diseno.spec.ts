import { expect, test, type Download, type Page, type TestInfo } from "@playwright/test";
import fs from "node:fs/promises";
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

/* ── Leer un zip sin dependencias ──────────────────────────────────────────
 *
 * El directorio central de un ZIP termina con el registro `PK\x05\x06`. Desde
 * ahí se salta a los registros `PK\x01\x02`, y cada uno trae el nombre del
 * archivo y su tamaño comprimido. Es suficiente para responder las dos
 * preguntas que importan: qué hay dentro y si trae bytes. */
function archivosDelZip(bytes: Buffer): { nombre: string; bytes: number }[] {
  const fin = bytes.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (fin < 0) throw new Error("El archivo descargado no es un ZIP: no tiene directorio central.");
  const cuantos = bytes.readUInt16LE(fin + 10);
  let p = bytes.readUInt32LE(fin + 16);
  const salida: { nombre: string; bytes: number }[] = [];
  for (let i = 0; i < cuantos; i += 1) {
    if (bytes.readUInt32LE(p) !== 0x02014b50) throw new Error("Directorio central corrupto.");
    const comprimido = bytes.readUInt32LE(p + 20);
    const largoNombre = bytes.readUInt16LE(p + 28);
    const largoExtra = bytes.readUInt16LE(p + 30);
    const largoComentario = bytes.readUInt16LE(p + 32);
    salida.push({
      nombre: bytes.toString("utf8", p + 46, p + 46 + largoNombre),
      bytes: comprimido,
    });
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return salida;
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

test("un pedido con el logotipo vectorizado entrega el paquete de Diseño en un zip", async ({
  page,
}, info) => {
  await clienteYPrenda(page);
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });

  /* La recepción se cierra por su botón: el vector NO sale de aquí, sale del
   * portal del estudio, y ese es justo el camino que esta prueba recorre. */
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  /* Orden del 15-oct: «Dónde va» llega después del logotipo. */
  await asignarPosicion(page, "Pecho izquierdo");

  /* ── EL ESTUDIO Y SUS TRES TOQUES ──────────────────────────────────────
   * Recorte, fondo y vector. Ninguno viene preseleccionado y ninguno se
   * fusiona con otro: es la cadena de evidencia del arte del cliente. */
  /* Desde 4.3 (menú único, 15-oct) se vuelve al logotipo con el «Editar» del
   * inspector; ya no hay `paso-3`. */
  await (await abrirAccionesDelLogotipo(page)).getByTestId("editar-logotipo").click();
  await page.getByTestId("abrir-hilos").first().click();
  const estudio = page.getByTestId("estudio-de-bordado");
  await expect(estudio).toHaveAttribute("data-portal", "abierto");

  await expect(page.getByTestId("parada-recorte")).toBeVisible({ timeout: 30_000 });
  await capturar(page, info, "1-portal-el-recorte");
  await page.getByTestId("confirmar-recorte").click();

  /* EL FONDO YA VIENE DECIDIDO POR OMISIÓN desde el camino automático: el
   * portal lo enseña con su «Cambiar» y no lo vuelve a pedir. */
  await expect(page.getByTestId("fondo-ya-decidido")).toHaveAttribute("data-decision", "quitado");

  await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 60_000 });
  await capturar(page, info, "2-portal-el-vector");

  /* Si el trazo se hubiera caído, el portal ofrecería la ruta de escape. Esta
   * prueba es la del camino con vector: que la ruta de escape aparezca aquí
   * sería un fallo del trazador, no de la integración, y se dice así. */
  await expect(page.getByTestId("confirmar-vector")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("confirmar-vector").click();
  await expect(estudio).toHaveAttribute("data-portal", "confirmado");
  await expect(estudio).toHaveAttribute("data-marca", "");

  /* Se sale del estudio y se cierra el pedido, como cualquier otro día. */
  await page.getByTestId("hilos-pantalla-completa").getByRole("button", { name: "Listo" }).click();

  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».

  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");

  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();

  await firmarYLevantar(page);
  await capturar(page, info, "3-confirmacion-con-el-boton-encendido");

  /* ── EL BOTÓN, ENCENDIDO ────────────────────────────────────────────────
   * Hasta hoy aquí salía el aviso de que la carpeta no se podía armar. */
  const entrega = page.getByTestId("entrega-a-diseno");
  await expect(entrega).toBeVisible();
  await expect(page.getByTestId("sin-paquete")).toHaveCount(0);

  const boton = page.getByTestId("descargar-paquete");
  await expect(boton).toBeVisible();
  /* El vector que llegó es el del portal, no un objeto vacío que se le
   * parezca: trae capas y nodos contados sobre el trazo real. */
  const capas = Number(await boton.getAttribute("data-capas"));
  const nodos = Number(await boton.getAttribute("data-nodos"));
  expect(capas).toBeGreaterThan(0);
  expect(nodos).toBeGreaterThan(0);

  /* ── LA DESCARGA DE VERDAD ──────────────────────────────────────────────*/
  const esperando: Promise<Download> = page.waitForEvent("download", { timeout: 60_000 });
  await boton.click();
  const descarga = await esperando;

  expect(descarga.suggestedFilename()).toMatch(/\.zip$/);
  const enDisco = path.join(CAPTURAS, descarga.suggestedFilename());
  await fs.mkdir(CAPTURAS, { recursive: true });
  await descarga.saveAs(enDisco);
  await info.attach("paquete.zip", { path: enDisco, contentType: "application/zip" });

  const bytes = await fs.readFile(enDisco);
  expect(bytes.byteLength).toBeGreaterThan(2000);

  const dentro = archivosDelZip(bytes);
  /* TODO VA DENTRO DE LA CARPETA, no suelto en la raíz del zip: el nombre
   * `<codigo>_<cliente>_<tecnica>_<ancho>x<alto>mm` es lo que permite
   * encontrar un arte seis meses después sin base de datos, y se perdería si
   * los archivos se descomprimieran sueltos entre los de otro pedido. */
  const carpeta = dentro[0]!.nombre.split("/")[0]!;
  expect(carpeta).toMatch(/^[A-Z0-9-]+_CLIENTE-DE-PRUEBA_[A-Z0-9-]+_\d+x\d+mm$/);
  for (const a of dentro) expect(a.nombre.startsWith(`${carpeta}/`)).toBe(true);
  const nombres = dentro.map((a) => a.nombre.slice(carpeta.length + 1));
  await info.attach("archivos-del-zip", {
    body: dentro.map((a) => `${a.nombre} · ${a.bytes} bytes`).join("\n"),
    contentType: "text/plain",
  });

  /* EL ARTE Y LA HOJA SON LO INNEGOCIABLE. `logo.svg` es el vector a tamaño
   * real con una capa por color; `hoja-de-arte.pdf` es la página que un
   * digitalizador puede leer sin abrir nada más, con los pendientes en rojo
   * hasta arriba. La ficha completa va en JSON al lado. */
  /* v41 · EL ARTE ES EL RECORTE, NO EL VECTOR (Diego, 2026-10-04: «el
   * vectorizado no nos sirve»). `logo-recorte.png` es lo que Diseño traza en
   * Wilcom; el limpio y el de colores planos salen del raster. El vector, si
   * viene, solo dentro de `borrador-vectorial-opcional/` y solo si fue «fiel». */
  expect(nombres).toContain("logo-recorte.png");
  expect(nombres).toContain("logo-limpio.png");
  expect(nombres).toContain("logo-colores-planos.png");
  expect(nombres).not.toContain("logo.svg");
  expect(nombres).not.toContain("logo-planos.png");
  for (const n of nombres.filter((x) => x.endsWith(".svg"))) {
    expect(n.startsWith("borrador-vectorial-opcional/")).toBe(true);
  }
  expect(nombres).toContain("hoja-de-arte.pdf");
  expect(nombres).toContain("ficha-logotipo.json");
  /* Y EL ARCHIVO DEL CLIENTE, TAL COMO LLEGÓ. Es contra lo que se compara
   * cuando algo no cuadra: sin él, Diseño tiene el vector y la palabra del
   * mostrador de que salió de ahí. */
  expect(nombres).toContain("original.png");
  /* La tira de la transformación también, que es de dónde salió el vector. */
  expect(nombres).toContain("transformacion.png");
  /* Y ninguno va vacío: un archivo de cero bytes en la carpeta sería el mismo
   * defecto que esta prueba vino a cerrar, sólo que más difícil de ver. */
  for (const a of dentro) expect(a.bytes, `${a.nombre} salió vacío`).toBeGreaterThan(0);

  /* La pantalla lista lo mismo que trae el archivo: lo que se promete es lo
   * que se descarga. */
  const armado = page.getByTestId("paquete-armado");
  await expect(armado).toBeVisible();
  await expect(armado).toContainText("logo-recorte.png");
  await expect(armado).toContainText("hoja-de-arte.pdf");
  await capturar(page, info, "4-carpeta-descargada-con-sus-archivos");
});

/* ═══════════════════════════════════════════════════════════════════════════
 * LA RUTA DE ESCAPE SIGUE SIENDO ESCAPE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Un arte que no pasó por el portal no tiene vector, y el cierre lo dice con
 * esas palabras —y con el arreglo— en vez de ofrecer una carpeta que iría sin
 * el arte dentro. */

test("sin pasar por el portal, el camino automático ya deja arte para la carpeta", async ({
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
