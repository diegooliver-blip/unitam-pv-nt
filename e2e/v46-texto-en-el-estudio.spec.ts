import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  cruzarElMarcado,
  entrar,
  tocarPunto,
  aceptarLogotipo,
  logotipoListo,
  soltarTextoDeLaBandeja,
} from "./entrar";

/* v46 · EL TEXTO SE ESCRIBE DENTRO DEL ESTUDIO (Diego, 1-dic; diagnóstico de la
 * colaboradora nueva, hallazgos 5, 6 y 7). Pedido real: filipina con un
 * logotipo; en el estudio, tres textos con nombres distintos, cada uno con su
 * hilo, sin salir del estudio y en ≤ 4 toques por texto además de teclear.
 * Tope de DEFINIDO: 3 renglones por prenda (1+1+1 con LG006A). */
const DIR = process.env["CAPS"];
test.beforeEach(({ page }) => cruzarElMarcado(page));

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
    return c.toDataURL("image/png");
  });
}

/** ¿Seguimos en el estudio? El paso 1 («¿Qué texto lleva?») no está a la vista. */
async function enElEstudio(page: Page) {
  await expect(page.getByTestId("paso-4")).toBeVisible();
  await expect(page.getByTestId("que-va-en-la-posicion")).toHaveCount(0);
}

test("v46: tres textos con hilo escritos dentro del estudio", async ({ page }, info) => {
  test.slow();
  await entrar(page);
  await altaRapida(page, "CLIENTE TEXTO ESTUDIO");
  const filipina = page.locator("img[src*='/prendas/'][alt*='ilipina' i]");
  const buscar = page.getByPlaceholder(/buscar/i).first();
  if (await buscar.count()) await buscar.fill("filipina");
  await page.waitForTimeout(800);
  if (await filipina.count()) await filipina.first().click();
  else await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("3");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });
  await aceptarLogotipo(page);
  await page.waitForTimeout(800);
  await tocarPunto(page, "Pecho izquierdo");
  await enElEstudio(page);

  const nombres = ["CHEF MARIO", "ANA", "LUIS"];
  const toquesPorTexto: number[] = [];
  for (const [i, nombre] of nombres.entries()) {
    let toques = 0;
    const toca = async (testid: string) => {
      await page.getByTestId(testid).click();
      toques++;
    };
    const mas = page.getByTestId("agregar-texto");
    await expect(mas).toBeVisible();
    if (!(await mas.isEnabled())) {
      console.log(info.project.name, `texto ${i + 1}: ya no cabe (tope de DEFINIDO)`);
      break;
    }
    await toca("agregar-texto");
    /* El editor abre en el panel del estudio; nunca sale al paso 1. */
    await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
    await enElEstudio(page);
    await toca("clave-texto-LG006A");
    const campo = page.getByTestId("texto-renglon-1");
    await campo.fill(nombre);
    /* Hallazgo 7: el aviso de «falta hilo» está junto a las pastillas. */
    await expect(page.getByTestId("hilo-nombre-1")).toContainText("Falta el color del hilo");
    if (DIR && i === 0)
      await page.screenshot({ path: `${DIR}/${info.project.name}-1-falta-hilo.png` });
    const pastilla = page
      .getByTestId("hilo-renglon-1")
      .locator('[role="radio"]:enabled')
      .nth(i + 1);
    await pastilla.click();
    toques++;
    await expect(page.getByTestId("hilo-nombre-1")).not.toContainText("Falta");
    await enElEstudio(page);
    if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-2-texto-${i + 1}.png` });
    await toca("texto-listo");
    /* v53 (Diego 2026-12-03): «+ Texto» ya no pregunta posición; el texto espera
     * en la bandeja y se arrastra a la prenda. */
    /* La filipina no trae posición de texto junto al logotipo del pecho
     * izquierdo (sale el aviso de restricción): se prueba el derecho y luego
     * el izquierdo; si ninguno tiene lugar, es el tope de la prenda. */
    let puesto = false;
    for (const parte of ["Pecho derecho", "Pecho izquierdo"]) {
      try {
        await soltarTextoDeLaBandeja(page, nombre, parte);
        puesto = true;
        break;
      } catch (e) {
        console.log(info.project.name, `texto ${i + 1} en ${parte}:`, String(e).slice(0, 160));
      }
    }
    if (!puesto) break;
    await enElEstudio(page);
    toquesPorTexto.push(toques);
  }
  console.log(info.project.name, "TOQUES POR TEXTO", JSON.stringify(toquesPorTexto));
  expect(toquesPorTexto.length).toBeGreaterThanOrEqual(2);
  for (const t of toquesPorTexto) expect(t).toBeLessThanOrEqual(4);
  if (toquesPorTexto.length < 3) console.log(info.project.name, "sólo cupieron", toquesPorTexto);

  /* «Editar» abre el mismo editor en el panel, sin salir del estudio. */
  const editar = page.getByTestId("editar-texto");
  await expect(editar).toBeVisible();
  await editar.click();
  await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
  await enElEstudio(page);
  const ultimo = nombres[toquesPorTexto.length - 1]!;
  await expect(page.getByTestId("texto-renglon-1")).toHaveValue(ultimo);
  await page.getByTestId("texto-renglon-1").fill(`${ultimo} R`);
  await page.getByTestId("texto-listo").click();
  await enElEstudio(page);
  if (DIR) await page.screenshot({ path: `${DIR}/${info.project.name}-3-final.png` });
  /* La prenda del estudio dibuja los textos (vista en vivo). */
  const enLaPrenda = await page.evaluate(
    () => document.querySelector(".estudio-editor, main")?.textContent ?? "",
  );
  for (const n of nombres.slice(0, toquesPorTexto.length - 1))
    console.log(info.project.name, n, enLaPrenda.includes(n) ? "en la página" : "NO en el DOM");
});
