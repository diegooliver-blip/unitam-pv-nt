import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  alCarrito,
  asignarPosicion,
  clienteNuevo,
  letraYColorDelTexto,
  pasarPrendas,
} from "./entrar";

/* «EDITAR LOGOTIPO NUEVO» EN EL CARRITO (Diego, 2026-10-16, segunda vuelta).
 * Sale el recuadro «Ninguna prenda lleva bordado» y en su sitio, debajo de la
 * lista, va UN solo botón azul claro con letras blancas. Tres estados:
 *   · sin bordados marcados → «Editar logotipo nuevo» + «Pagar ahora».
 *   · con pendientes        → sólo «Personalizar el bordado (N falta)» al pie.
 *   · todo listo            → «Editar logotipo nuevo» + «Pagar ahora».
 * Nunca dos azules que hagan lo mismo; siempre hay un camino al bordado.
 * Desde el 2026-11-23 (Diego: «elimina los botones de LLEVA BORDADO y SIN
 * BORDADO») una prenda lleva bordado sólo cuando tiene uno definido: abrir el
 * estudio y volver sin definir NO deja pendientes, así que «Personalizar el
 * bordado (N falta)» ya no se alcanza desde aquí y el estado 2 comprueba eso.
 * CAPTURAS=<dir> guarda las tres a 1920×1080. */
const CAPTURAS = process.env["CAPTURAS"];
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function captura(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  /* El botón vive bajo la lista: se baja hasta él para que salga en la foto. */
  const nuevo = carrito(page).getByTestId("editar-logotipo-nuevo");
  if ((await nuevo.count()) > 0) await nuevo.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
}

test("carrito: «Editar logotipo nuevo» en lugar del recuadro, en los tres estados", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE CAPTURA");
  await alCarrito(page, "CACSMC0A2979C", 1);
  await alCarrito(page, "BAISTCBA6830U", 3);
  await alCarrito(page, "PLCSCR0A3715U", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  await expect(hoja).toBeVisible();

  /* 1 · Sin bordados marcados. */
  await expect.soft(hoja.getByText("Ninguna prenda lleva bordado")).toHaveCount(0);
  await expect.soft(hoja.getByTestId("editar-logotipo-nuevo")).toHaveCount(1);
  await expect.soft(hoja.getByTestId("personalizar-el-bordado")).toHaveCount(0);
  await expect.soft(hoja.getByRole("button", { name: "Pagar ahora" })).toBeVisible();
  await captura(page, "1-sin-bordados");

  /* El texto blanco se lee: contraste ≥ 3:1 (texto grande, 600). */
  const boton = hoja.getByTestId("editar-logotipo-nuevo");
  if ((await boton.count()) > 0) {
    const ratio = await boton.evaluate((el) => {
      const lum = (css: string) => {
        const c = document.createElement("canvas").getContext("2d")!;
        c.fillStyle = css;
        c.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(c.getImageData(0, 0, 1, 1).data).map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const st = getComputedStyle(el);
      const a = lum(st.backgroundColor);
      const b = lum(st.color);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect.soft(ratio).toBeGreaterThanOrEqual(3);
  }

  /* 2 · Abrir el estudio de una prenda y volver sin definir: sigue lisa, sin
   *     pendientes (orden del 2026-11-23); el camino al bordado sigue ahí. */
  await hoja.getByTestId("personalizar-bordado-partida").nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(carrito(page)).toBeVisible();
  await expect.soft(carrito(page).getByTestId("personalizar-el-bordado")).toHaveCount(0);
  await expect.soft(carrito(page).getByTestId("editar-logotipo-nuevo")).toHaveCount(1);
  await expect.soft(carrito(page).getByRole("button", { name: "Pagar ahora" })).toBeVisible();
  await captura(page, "2-estudio-sin-definir");

  /* 3 · Todo listo: texto con posición. */
  await carrito(page).getByTestId("editar-logotipo-nuevo").click();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await asignarPosicion(page, "Pecho izquierdo");
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(carrito(page)).toBeVisible();
  await expect.soft(carrito(page).getByTestId("personalizar-el-bordado")).toHaveCount(0);
  await expect.soft(carrito(page).getByTestId("editar-logotipo-nuevo")).toHaveCount(1);
  await expect.soft(carrito(page).getByRole("button", { name: "Pagar ahora" })).toBeVisible();
  await captura(page, "3-todo-listo");

  /* El botón lleva al estudio. */
  await carrito(page).getByTestId("editar-logotipo-nuevo").click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
});
