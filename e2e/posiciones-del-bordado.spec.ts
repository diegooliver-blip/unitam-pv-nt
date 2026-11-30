import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, abrirTalla, tocarPunto } from "./entrar";

/* VARIAS POSICIONES EN LA MISMA PRENDA · cada una con su tamaño, todas a la
 * vista.
 *
 * Lo que se reportó: con tres posiciones marcadas no se podía elegir el tamaño
 * de cada una, la prenda sólo pintaba la enfocada, las miniaturas de las
 * cuatro vistas eran la foto lisa y la etiqueta de arriba decía «pecho
 * izquierdo» aunque se estuviera viendo la espalda.
 *
 * Aquí: pecho izquierdo, espalda y manga; un logotipo del índice; «mismo
 * logotipo en todas» encendido; un tamaño distinto en cada posición; y en cada
 * vista, sus bordados, su etiqueta y sus datos. */

const CAPTURAS = process.env["CAPTURAS_POSICIONES"] ?? path.join("test-results", "posiciones");

async function capturar(page: Page, nombre: string, foco?: string) {
  if (foco) await page.getByTestId(foco).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(CAPTURAS, `posiciones-${nombre}.png`) });
}

test.beforeEach(() => {
  test.slow();
});

test("tres posiciones, un tamaño cada una, el mismo logotipo y todas en sus vistas", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* Un polo: es la prenda que el catálogo de posiciones del ERP cubre. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  /* ── LOGOTIPO PRIMERO (Diego, 2026-10-15): un logotipo del índice ────── */
  /* UN SOLO PANEL (Diego, 2026-10-15 noche): el bloque aparte de tamaños por
   * posición se fundió en el menú de 4.3 (`MenuDeTamano`): una fila por
   * logotipo × posición y el inspector de la fila seleccionada. */
  const panel = page.getByTestId("panel-del-tamano");
  /* En 4.1 «Logotipo» solo está la pregunta; el menú vive en 4.3 «Tamaño». */
  await expect(panel).toHaveCount(0);
  /* ARTE SUBIDO EN LA PRUEBA, NO DEL ÍNDICE: el primero de «IMSS» es hoy
   * LN14787B, de NORTE, y un logotipo de otra sucursal NO cambia de tamaño ni
   * hilos (DEFINIDO 2026-10-23 A2, `recodificacion-por-cambio.ts`); además el
   * índice depende del ERP en vivo. Un arte del cliente sí se escala. */
  const png = await page.evaluate(() => {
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
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();

  /* ── 4.2 LAS TRES POSICIONES con el logotipo tocado ───────────────────── */
  /* El arte subido ya cae en su posición más usada (Pecho izquierdo); con el
   * logotipo tomado se tocan la espalda y la manga. */
  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toBeVisible({ timeout: 15_000 });
  await logo.click();
  if (await logo.getByText("Sin posición").count()) await tocarPunto(page, "Pecho izquierdo");
  await expect(logo).not.toContainText("Sin posición");
  /* PUNTOS POR VISTA (2026-11-24, orden 1): la espalda sólo tiene punto en su
   * vista; `tocarPunto` gira la prenda como lo haría quien atiende. Que las
   * tres quedaron puestas lo dicen las tres filas del menú de abajo. */
  await tocarPunto(page, "Espalda");
  await tocarPunto(page, "Manga derecha");
  const continuar = page.getByTestId("continuar-posiciones");
  if (await continuar.isVisible()) await continuar.click();
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
  await expect(panel).toBeVisible();
  const filas = panel.getByTestId("fila-del-menu");
  await expect(filas).toHaveCount(3);
  const fila = (n: string) => panel.locator(`[data-testid="fila-del-menu"][data-posicion="${n}"]`);
  /* El interruptor «mismo logotipo en todas» vive en «Más opciones» (v44 · P6). */
  await panel.getByTestId("mas-opciones-tamano-abrir").click();
  await expect(panel.getByTestId("mismo-logo-en-todas")).toBeVisible();
  await panel.getByTestId("mas-opciones-tamano-abrir").click();

  /* ── EL MISMO LOGOTIPO EN LAS TRES: tocado en 4.2, cada posición nueva lo
   * lleva (antes lo copiaba el interruptor «mismo logotipo en todas»). ──── */
  for (const n of ["Pecho izquierdo", "Espalda", "Manga derecha"])
    await expect(fila(n)).not.toContainText("Sin logotipo");

  /* ── UN TAMAÑO DISTINTO EN CADA POSICIÓN ─────────────────────────────── */
  const medida = async () =>
    Number.parseFloat((await panel.getByTestId("medida-del-tamano").innerText()).replace(",", "."));
  /* SIN BOTONES CHICO/MEDIANO/GRANDE (Diego, 2026-11-25 noche): el tamaño de
   * cada posición se escribe en la medida libre (Alto/Ancho) y el escalón sale
   * de la medida. Pecho a 8 cm de ancho (Chico) y espalda a 25 (Grande). */
  const anchoDe = async (n: string, cm: number) => {
    await fila(n).click();
    const ancho = panel.getByTestId("medida-libre-ancho");
    await ancho.fill(String(cm));
    await ancho.press("Tab");
    await expect(fila(n)).toHaveAttribute("data-tamano", cm <= 13 ? "chico" : "grande");
  };
  await anchoDe("Pecho izquierdo", 8);
  const cmPecho = await medida();
  await anchoDe("Espalda", 25);
  const cmEspalda = await medida();
  await expect(fila("Pecho izquierdo")).toHaveAttribute("data-tamano", "chico");
  await expect(fila("Espalda")).toHaveAttribute("data-tamano", "grande");
  await expect(fila("Manga derecha")).toHaveAttribute("data-tamano", /.+/);
  /* Cada posición mide lo suyo: la espalda grande no mide lo que el pecho chico. */
  expect(cmEspalda).toBeGreaterThan(cmPecho);
  await capturar(page, "1-panel");

  /* ── LAS MINIATURAS VAN BORDADAS, cada vista con lo suyo ──────────────── */
  /* «¿Dónde va el bordado?» ya no se pliega (v39): la prenda grande está
   * siempre a la vista, no hay que reabrir nada para mirarla. */
  const vistas = page.getByTestId("vistas-de-la-prenda");
  const mini = (v: string) =>
    vistas.getByTestId(`miniatura-${v}`).getByTestId("bordado-en-miniatura");
  await expect(mini("Frente")).toHaveCount(1);
  await expect(mini("Espalda")).toHaveCount(1);
  await expect(mini("Lateral-derecho")).toHaveCount(1);
  await expect(mini("Frente")).toHaveAttribute("data-posicion", "Pecho izquierdo");
  await expect(mini("Espalda")).toHaveAttribute("data-posicion", "Espalda");
  await expect(mini("Lateral-derecho")).toHaveAttribute("data-posicion", "Manga derecha");

  /* ── CADA VISTA DIBUJA LO SUYO ───────────────────────────────────────── */
  /* La etiqueta y los datos encima de la foto salieron el 2026-10-23 (9f331f4c,
   * «nada encima de la foto», v65): el tamaño de cada posición ya lo dicen las
   * filas del menú (arriba); aquí queda que cada vista dibuje su bordado. */

  await vistas.getByRole("button", { name: "Frente" }).click();
  /* El logotipo del pecho se dibuja en el frente. No tiene por qué ser el
   * enfocado: en 4.3 elegir la fila de un tamaño enfoca su posición (aquí, la
   * manga, la última que se tocó), y la vista a mano no cambia el foco. */
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Pecho izquierdo"] img').first(),
  ).toBeVisible();
  await capturar(page, "2-frente");

  await vistas.getByRole("button", { name: "Espalda" }).click();
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Espalda"] img').first(),
  ).toBeVisible();
  await capturar(page, "3-espalda");

  await vistas.getByRole("button", { name: "Lateral derecho" }).click();
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Manga derecha"] img').first(),
  ).toBeVisible();
  await capturar(page, "4-manga");
});
