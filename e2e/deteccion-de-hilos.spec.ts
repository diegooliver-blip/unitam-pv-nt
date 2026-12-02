import { expect, test, type Page } from "@playwright/test";
import {
  cruzarElMarcado,
  clienteNuevo,
  abrirTalla,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* Cuántos hilos ve el sistema en un logotipo.
 *
 * EL DEFECTO QUE ESTO IMPIDE. Un logotipo de Netflix —que es rojo y ya— salía
 * con ocho hilos. Tres cosas lo causaban y las tres están cubiertas aquí:
 * agrupar en RGB en vez de en ΔE, contar el halo del recorte como color, y
 * listar un área por tono en vez de una por hilo. Ninguna máquina borda ocho
 * rojos.
 */

async function hastaElPaso3(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  /* La cantidad por talla ya no son burbujas: es un campo por talla. */
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  /* «Bordar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  /* Y SE ELIGE EL LUGAR ANTES DE SUBIR EL ARTE. La posición ya no viene puesta
   * —decisión de producto, con su razón escrita en `Paso3Bordado.tsx`— y sin
   * posición no hay `Eleccion`, así que la pregunta «¿qué va?» no se pinta y no
   * existe el campo de archivo donde este archivo lo buscaba. */
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

/** Dibuja el arte en el navegador: así el antialiasing es el de verdad, que es
 *  justo lo que hacía aparecer hilos de más. */
async function subirArte(page: Page, dibujo: string) {
  const png = await page.evaluate((d) => {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 200;
    const x = c.getContext("2d")!;
    new Function("x", "c", d)(x, c);
    return c.toDataURL("image/png");
  }, dibujo);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
}

const FONDO = "x.fillStyle='#fff';x.fillRect(0,0,400,200);";

const CASOS: { nombre: string; dibujo: string; hilos: number }[] = [
  {
    nombre: "letras de un solo color, con antialiasing",
    dibujo: `${FONDO}x.fillStyle='#E50914';x.font='bold 120px sans-serif';x.fillText('NFX',40,140);`,
    hilos: 1,
  },
  {
    /* CON UNA VENTANA ADENTRO. El bloque liso de antes ya no es un logotipo:
     * la compuerta «¿hay logo?» rechaza una superficie lisa (ver a14f9ed y
     * 93be6c0: el arte opaco intacto solo declara caja si dentro hay figura) y
     * sale «volver a tomar», sin hilos. La ventana blanca NO es fondo: es el
     * blanco interior de un componente grande y único, que se queda opaco y se
     * borda (DEFINIDO 2026-10-26 «dentro del logo no se recorta ni se quita
     * nada» y 2026-11-16 «Se queda opaco el blanco interior de un componente
     * grande y único»; sólo el hueco de una LETRA es transparente). Son DOS
     * hilos, rojo y blanco, y ninguno de más: es lo que esta prueba fija. */
    nombre: "un bloque rojo con ventana blanca de diseño",
    dibujo: `${FONDO}x.fillStyle='#E50914';x.fillRect(40,30,320,140);x.fillStyle='#fff';x.fillRect(150,70,100,60);`,
    hilos: 2,
  },
  {
    nombre: "dos colores",
    dibujo: `${FONDO}x.fillStyle='#E50914';x.fillRect(20,20,180,160);x.fillStyle='#1C3A7A';x.fillRect(210,20,170,160);`,
    hilos: 2,
  },
  {
    nombre: "tres colores",
    dibujo: `${FONDO}x.fillStyle='#C41E2A';x.fillRect(10,20,120,160);x.fillStyle='#1C3A7A';x.fillRect(140,20,120,160);x.fillStyle='#F6C82A';x.fillRect(270,20,120,160);`,
    hilos: 3,
  },
];

test.beforeEach(() => {
  test.slow();
});

for (const caso of CASOS) {
  test(`${caso.nombre} → ${caso.hilos} hilo(s)`, async ({ page }) => {
    await hastaElPaso3(page);
    await subirArte(page, caso.dibujo);
    /* UNA TARJETA POR LOGOTIPO (DEFINIDO 2026-12-01 noche): los hilos leídos
     * se ven en la tarjeta «Así quedó · N hilos», uno por chip, sin que nadie
     * toque; [Usar] ya no pasa por el «Estudio de hilos». Si llega por el
     * camino de excepción (resultado), siguen en su sección como antes. */
    const resultado = logotipoListo(page);
    await expect(resultado).toBeVisible({ timeout: 60_000 });
    if ((await page.getByTestId("tarjeta-del-logotipo").count()) > 0) {
      const tarjeta = page.getByTestId("tarjeta-del-logotipo");
      await expect(tarjeta).toContainText(
        `Así quedó · ${caso.hilos} ${caso.hilos === 1 ? "hilo" : "hilos"}`,
        { timeout: 15_000 },
      );
      await expect(tarjeta.getByTestId("tarjeta-del-logotipo-hilos").locator("li")).toHaveCount(
        caso.hilos,
      );
      return;
    }
    await botonUsarLogotipo(page).click();
    await expect(page.getByTestId("seccion-hilos")).toBeVisible();
    await expect(page.locator(".hl-chip")).toHaveCount(caso.hilos, { timeout: 15_000 });
  });
}
