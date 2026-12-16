import { expect, test, type Page } from "@playwright/test";
import {
  elegirTexto,
  alCarrito,
  asignarPosicion,
  clienteNuevo,
  pasarPrendas,
  letraYColorDelTexto,
  personalizarDelCarrito,
  sinCompuertaPorOmision,
} from "./entrar";

/* v40 · UN RENDER POR PRENDA Y EL VISOR DE 4 VISTAS.
 *
 * «Así van a quedar tus prendas» pintaba un bloque por partida × talla × vista.
 * Ahora es UNA foto por prenda bordada (`Modelado.tsx`), y tocarla abre el
 * visor (`VisorDeVistas.tsx`): diálogo modal, chips por vista con
 * `aria-pressed`, Escape cierra. Ver la sección «v40 · un render por prenda y
 * visor de 4 vistas» de `styles-bordado.css`. */

/** Polo y camisa casual: dos modelos distintos, así que no se fusionan. */
const PEDIDO = ["PLCSTPCJ6316C", "CACSML0A2203C"] as const;

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

async function bordarConTexto(page: Page, texto: string) {
  await pasarPrendas(page);
  /* «Un texto» ya no existe con ese nombre: la compuerta «Logotipo · Texto». */
  await elegirTexto(page);
  await page.getByLabel("Texto que va bordado").fill(texto);
  await letraYColorDelTexto(page);
  // Sub-pasos (2026-10-15): logotipo → «Siguiente» → Dónde va → tamaño.
  await page.getByTestId("siguiente-al-tamano").click();
  await asignarPosicion(page, "Pecho izquierdo");
}

/** LA SEGUNDA PRENDA SE ELIGE EN EL ESTUDIO (lista «Prenda», 2026-12-14): el
 *  carrito ya no trae un botón por renglón. Sin personalización todavía, el
 *  estudio la abre en su paso «Logotipo», con la compuerta sin contestar. */
async function aLaOtraPrenda(page: Page, sku: string) {
  await page.getByTestId("prenda-del-estudio-abrir").click();
  const opcion = page.locator(`[data-testid="prenda-del-estudio-opcion"][data-modelo="${sku}"]`);
  const partida = (await opcion.getAttribute("data-partida")) ?? "";
  await opcion.click();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-partida", partida);
}

test.beforeEach(() => {
  test.slow();
});

test("un render por prenda bordada, y el visor gira entre sus vistas", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE RENDER POR PRENDA");
  /* La compuerta «Logotipo · Texto» la contesta esta prueba (con «Texto»). */
  await sinCompuertaPorOmision(page);
  for (const sku of PEDIDO) await alCarrito(page, sku, 3);

  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await bordarConTexto(page, "UNITAM");

  /* La segunda prenda se elige en el estudio (lista «Prenda») y se borda igual. */
  await aLaOtraPrenda(page, PEDIDO[1]);
  await bordarConTexto(page, "TAMPICO");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });

  /* UNA foto por prenda con bordado, no una por talla ni por vista. */
  const renders = page.getByTestId("render-de-prenda");
  await expect(renders).toHaveCount(PEDIDO.length);
  for (const r of await renders.all()) {
    await expect(r).toHaveAttribute("data-partida", /\S/);
    /* La vista por omisión es la que lleva el bordado: el pecho va al frente. */
    await expect(r.locator("[data-bordados]")).toHaveAttribute("data-bordados", "1");
  }
  await expect(page.getByRole("button", { name: /Revisar y firmar/i })).toBeVisible();

  /* EL VISOR, sobre la camisa: de ese modelo sí hay las cuatro fotos (el
   * polo no tiene foto, y su visor solo ofrecería el frente). */
  await renders
    .filter({ hasText: /CAMISA/i })
    .getByRole("button", { name: /4 vistas/i })
    .click();
  const visor = page.getByTestId("visor-de-vistas");
  await expect(visor).toBeVisible();
  await expect(visor).toHaveAttribute("role", "dialog");
  await expect(visor).toHaveAttribute("aria-modal", "true");
  await expect(visor.getByTestId("vista-Frente")).toHaveAttribute("aria-pressed", "true");

  for (const v of ["Lateral-izquierdo", "Espalda", "Lateral-derecho"])
    await expect(visor.getByTestId(`vista-${v}`)).toBeVisible();
  const espalda = visor.getByTestId("vista-Espalda");
  await espalda.click();
  await expect(espalda).toHaveAttribute("aria-pressed", "true");
  await expect(visor.getByTestId("vista-Frente")).toHaveAttribute("aria-pressed", "false");
  await expect(visor).toHaveAttribute("data-vista", "Espalda");

  await page.keyboard.press("Escape");
  await expect(visor).toHaveCount(0);

  /* ARRASTRAR GIRA: un tercio del ancho a la izquierda avanza una vista en
   * la vuelta (Frente → Lateral izquierdo). */
  await renders
    .filter({ hasText: /CAMISA/i })
    .getByRole("button", { name: /4 vistas/i })
    .click();
  await expect(visor).toHaveAttribute("data-vista", "Frente");
  const caja = (await visor.locator(".visor-vistas__escena").boundingBox())!;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(caja.x + caja.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width * 0.45, y, { steps: 6 });
  await page.mouse.up();
  await expect(visor).toHaveAttribute("data-vista", "Lateral izquierdo");
  await visor.getByRole("button", { name: "Cerrar visor" }).click();
  await expect(visor).toHaveCount(0);
});
