import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  abrirTalla,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  irAlCierre,
  logotipoListo,
} from "./entrar";

/* v124 · EL BUSCADOR ÚNICO EN LAS TELAS DE MUESTRA (comentario 4 de sucursal,
 * 2026-12-21).
 *
 * Diez telas de uso común se encuentran ESCRIBIENDO: al tocar «Cambiar tela»
 * el campo sale ya enfocado, la lista se filtra en cada tecla y la tela queda
 * elegida con un toque. Se cuentan los toques y el tiempo de cada una. Las
 * consultas van como se teclean en mostrador: sin acentos, a medias, con las
 * palabras al revés y con un error de dedo. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

/** Lo que se teclea → lo que tiene que decir el NOMBRE del primer renglón: lo
 *  que coincide en el nombre o el artículo va antes que lo que sólo coincide
 *  en la descripción del ERP (decisión del 2026-12-21). */
const TELAS: readonly { escribe: string; espera: RegExp }[] = [
  { escribe: "gabar", espera: /GABARDINA/i },
  { escribe: "gabradina", espera: /GABARDINA/i },
  { escribe: "pique", espera: /PIQUE/i },
  { escribe: "oxford", espera: /OXFORD/i },
  { escribe: "mezcl", espera: /MEZCLILLA/i },
  { escribe: "lincoln", espera: /LINCOLN/i },
  { escribe: "blanco borus", espera: /BORUS.*BLANCO/i },
  { escribe: "cambridge negro", espera: /CAMBRIDGE.*NEGRO/i },
  { escribe: "lancaster", espera: /LANCASTER/i },
  { escribe: "algodon", espera: /ALG/i },
];

/** Toques por tela: «Cambiar tela» + el renglón. Escribir no cuenta como toque. */
const TOQUES_POR_TELA = 2;
/** Tope por tela, con el tecleo incluido. */
const SEGUNDOS_POR_TELA = 6;

test.beforeEach(({ page }) => cruzarElMarcado(page));

test("diez telas de uso común se encuentran escribiendo", async ({ page }) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(420_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, 0)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 60_000 });
  await seguir.click();
  await irAlCierre(page, "pedido");

  const telas = page.getByTestId("telas-de-muestra");
  await telas.getByText("Telas de muestra").first().click();
  const tarjeta = telas.getByTestId("tela-de-muestra-tarjeta").first();
  await expect(tarjeta).toBeVisible();

  const medidas: { escribe: string; toques: number; ms: number; primera: string }[] = [];
  let noHalladas = 0;
  for (const { escribe, espera } of TELAS) {
    const t0 = Date.now();
    let toques = 0;

    await tarjeta.getByTestId("cambiar-tela").click();
    toques += 1;
    const campo = tarjeta.getByTestId("buscar-tela-de-muestra");
    /* El campo ya trae el foco: se escribe sin tocarlo. */
    await expect(campo).toBeFocused();
    await page.keyboard.type(escribe, { delay: 40 });

    const opciones = tarjeta.getByTestId("opcion-de-tela");
    const cuantas = await opciones.count();
    if (cuantas === 0) {
      /* La técnica o la prenda pueden no permitir esa tela: se cierra y se anota. */
      noHalladas += 1;
      medidas.push({ escribe, toques, ms: Date.now() - t0, primera: "(ninguna)" });
      await tarjeta.getByTestId("cambiar-tela").click();
      continue;
    }
    const primera = (await opciones.first().innerText()).replace(/\s+/g, " ");
    expect(primera, `«${escribe}» deja primero una tela que le corresponde`).toMatch(espera);
    /* Lo que coincidió va pintado en el nombre del primer renglón. */
    await expect(opciones.first().locator("mark").first()).toBeVisible();

    await opciones.first().click();
    toques += 1;
    await expect(tarjeta.getByTestId("selector-de-tela")).toHaveCount(0);
    const ms = Date.now() - t0;
    medidas.push({ escribe, toques, ms, primera });

    expect(toques, `toques para «${escribe}»`).toBeLessThanOrEqual(TOQUES_POR_TELA);
    expect(ms, `tiempo para «${escribe}»`).toBeLessThan(SEGUNDOS_POR_TELA * 1000);
    await expect(telas).toHaveAttribute("data-confirmacion", "confirmada");
  }

  console.table(medidas);
  const halladas = medidas.filter((m) => m.primera !== "(ninguna)");
  const total = halladas.reduce((s, m) => s + m.ms, 0);
  console.log(
    `v124 · ${halladas.length}/${TELAS.length} telas · ${halladas.reduce((s, m) => s + m.toques, 0)} toques · ` +
      `${(total / 1000).toFixed(1)} s en total · ${(total / Math.max(1, halladas.length) / 1000).toFixed(1)} s por tela`,
  );
  /* Las diez son telas del catálogo del bordado: a lo más una puede no estar
   * permitida para la prenda de la prueba. */
  expect(noHalladas, "telas que no se encontraron").toBeLessThanOrEqual(1);
});

test("sin resultados dice qué se buscó y deja borrar", async ({ page }) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(300_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, 0)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  await page.getByRole("button", { name: /revisar y firmar/i }).click({ timeout: 60_000 });
  await irAlCierre(page, "pedido");

  const telas = page.getByTestId("telas-de-muestra");
  await telas.getByText("Telas de muestra").first().click();
  const tarjeta = telas.getByTestId("tela-de-muestra-tarjeta").first();
  await tarjeta.getByTestId("cambiar-tela").click();
  await page.keyboard.type("zzzzqq");
  await expect(tarjeta.getByTestId("opcion-de-tela")).toHaveCount(0);
  await expect(tarjeta.getByTestId("selector-de-tela")).toContainText("zzzzqq");
  await tarjeta.getByRole("button", { name: "Borrar lo escrito" }).click();
  await expect(tarjeta.getByTestId("buscar-tela-de-muestra")).toHaveValue("");
  await expect(tarjeta.getByTestId("opcion-de-tela").first()).toBeVisible();
});
