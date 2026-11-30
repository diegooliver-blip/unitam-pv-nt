import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* ESTUDIO DE BORDADO · ATRÁS SUB-PASO A SUB-PASO Y ALARMA AL SALIR
 * (Diego, 2026-10-23). El atrás del navegador dentro del estudio regresa al
 * sub-paso anterior (4.3 → 4.2 → 4.1) y sólo al intentar SALIR del estudio
 * pregunta, diciendo en qué paso va. Antes, de 4.3 se caía a 4.1 (el editor se
 * volvía a montar en el logotipo) y de 4.1 se salía al catálogo sin aviso.
 * El bordado se inyecta al borrador como en v48 para no recorrer el alta. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string) =>
  expect.poll(() => paso(page), { timeout: 15_000 }).toBe(p);
const atrasDelNavegador = (page: Page) => page.evaluate(() => window.history.back());

test("atrás del navegador recorre 4.3 → 4.2 → 4.1 y al salir pregunta", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE ESTUDIO");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 120;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.fillRect(10, 10, 100, 100);
    const arte = c.toDataURL("image/png");
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = {
      modo: "imagen",
      logo: "arte-prueba-1",
      logoNombre: arte,
      arteDelCliente: true,
      tamano: "chico",
      tipo: "Bordado dry action",
      texto: {
        texto: "",
        fuente: "Normal",
        colorHex: "#081d3e",
        altoLetraCm: 1,
        hiloClave: null,
        tipoLetra: null,
      },
      generado: true,
      descripcion: "LOGO PRUEBA",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones)
      r.elecciones = { "0803O0": e, "0801WJ": e, "0803R2": e };
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  });
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page
    .getByTestId("panel-del-pedido")
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  await irAlCierre(page, "pedido").catch(() => {});
  await esperarPaso(page, "5.1");

  /* Del cierre al último sub-paso del estudio. */
  await page.getByTitle("Regresar un paso").click();
  await esperarPaso(page, "4.3");
  await atrasDelNavegador(page);
  await esperarPaso(page, "4.2");
  await expect(page.getByTestId("alarma-salir-del-estudio")).toHaveCount(0);
  await atrasDelNavegador(page);
  await esperarPaso(page, "4.1");
  await expect(page.getByTestId("alarma-salir-del-estudio")).toHaveCount(0);

  /* Salir del estudio: pregunta y dice el paso. «Seguir» no mueve nada. */
  const alarma = page.getByTestId("alarma-salir-del-estudio");
  /* En 4.1, si el resultado del logotipo está ENCIMA, el atrás lo cierra a la
   * vista; sin nada encima, el primer atrás ya pregunta. Nunca un atrás mudo
   * (antes lo consumía una recepción del logotipo que no estaba a la vista). */
  const encima = page.getByTestId("camino-automatico");
  const habiaEncima = (await encima.count()) > 0;
  await atrasDelNavegador(page);
  if (habiaEncima) {
    await expect(encima).toHaveCount(0);
    await esperarPaso(page, "4.1");
    await expect(alarma).toHaveCount(0);
    await atrasDelNavegador(page);
  }
  await expect(alarma).toBeVisible();
  /* Glosario v44 (tuteo, «Logotipo»): dice dónde estás y qué se pierde. */
  await expect(alarma).toContainText("¿Seguro que quieres salir del estudio?");
  await expect(alarma).toContainText("Estás en «Logotipo»");
  await expect(alarma).toContainText("se pierde lo que personalizaste");
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/alarma-salir-del-estudio.png` });
  await page.getByTestId("alarma-salir-seguir").click();
  await expect(alarma).toHaveCount(0);
  await esperarPaso(page, "4.1");

  /* La flecha del encabezado pasa por la misma alarma; confirmar sale a 3. */
  await page.getByTitle("Regresar un paso").click();
  await expect(alarma).toBeVisible();
  await page.getByTestId("alarma-salir-confirmar").click();
  await esperarPaso(page, "3");
});
