import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  borradorGuardado,
  cerrarFicha,
  claveDelTextoSiFalta,
  clienteNuevo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
  colocarTexto,
} from "./entrar";

/* v115 · «PEGAR LISTA» Y EL CANDADO DEL TEXTO INCOMPLETO (Diego, 2026-12-14).
 *
 * 1. «Mi clienta me mandó la lista por WhatsApp y yo le quiero dar copiar y
 *    pegar… que se pegue toda una lista completa sin tener que estar
 *    escribiendo nombre por nombre»: pedido de 10 piezas en 3 tallas, «Texto
 *    distinto por prenda», se pega una lista de 10 nombres tal como llega del
 *    chat (sello, numeración, viñetas, *negritas* y dos «nombre - talla»), la
 *    vista previa dice a qué pieza va cada uno ANTES de aplicar, y al
 *    confirmar las 10 piezas quedan con su nombre.
 * 2. «No dejes avanzar si no se han seleccionado los textos completos o si no
 *    se seleccionan los hilos del texto»: con una pieza sin nombre y el texto
 *    sin hilo, el cierre no deja firmar, dice qué falta y en qué pieza, y la
 *    alarma lleva a ese texto; al completarlo, la firma se abre.
 * 3. Con las 10 completas, el resumen enseña las 10 miniaturas.
 *
 * Lógica pura: evals/datos/reglas-pegar-lista.ts, reglas-texto-incompleto.ts y
 * reglas-cada-nombre-en-el-resumen.ts. */

/* La pantalla del mostrador donde se juzga (1536×730). */
test.use({ viewport: { width: 1536, height: 730 } });

const SKU = "CACSML0A2203C";
const PIEZAS = [4, 3, 3];
const NOMBRES = [
  "Ana López",
  "Luis Mora",
  "Eva Ruiz",
  "Raúl Paz",
  "Sara Gil",
  "Iván Cruz",
  "Nora Díaz",
  "Hugo Lara",
  "Lola Peña",
  "Juan Soto",
];

/** La lista como llega del chat. `t2` y `t3` son la segunda y la tercera talla
 *  del pedido: «Raúl Paz - t3» y «t2: Lola Peña» dicen su talla. */
const listaDelChat = (t2: string, t3: string) =>
  [
    "[12/12/26 10:31] Clienta: 1. Ana López",
    "2. Luis Mora",
    "3) Eva Ruiz",
    `- Raúl Paz - ${t3}`,
    "• Sara Gil",
    "",
    "6.- Iván   Cruz",
    "*Nora Díaz*",
    "8. Hugo Lara",
    `Lola Peña - ${t2}`,
    "10. Juan Soto",
  ].join("\n");

/** `piezas[i]` en la talla i de la prenda; devuelve los nombres de esas tallas. */
async function alCarritoPorTallas(page: Page, sku: string, piezas: number[]): Promise<string[]> {
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill(sku);
  await page.waitForTimeout(900);
  const chips = page.getByTestId("chip-talla");
  if ((await chips.count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await abrirTalla(page);
  const tallas: string[] = [];
  for (const [i, n] of piezas.entries()) {
    const chip = chips.nth(i);
    const talla = ((await chip.getAttribute("aria-label")) ?? "").replace(/^Talla\s+/i, "").trim();
    const campo = page.getByLabel(`Cantidad exacta talla ${talla}`, { exact: true });
    if ((await campo.count()) === 0) await chip.click();
    await expect(campo).toBeVisible();
    await campo.fill(String(n));
    tallas.push(talla);
  }
  await page.getByTestId("agregar-al-pedido").click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  await cerrarFicha(page);
  await borradorGuardado(page, sku);
  return tallas;
}

test("pegar la lista del chat en 10 piezas, candado del texto incompleto y las 10 miniaturas", async ({
  page,
}, info) => {
  test.slow();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const foto = (nombre: string) => page.screenshot({ path: info.outputPath(nombre) });

  await clienteNuevo(page, "CLIENTE LISTA V115");
  await sinCompuertaPorOmision(page);
  const tallas = await alCarritoPorTallas(page, SKU, PIEZAS);
  expect(new Set(tallas).size).toBe(3);
  const [t1, t2, t3] = tallas as [string, string, string];
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible();

  /* ── El texto de ESTA prenda, sin hilo todavía ─────────────────────────── */
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await ventana.getByTestId("que-va-texto").click();
  await claveDelTextoSiFalta(page);
  await colocarTexto(page, { pecho: "izquierdo" });
  await ventana.getByLabel("Texto que va bordado").fill("NOMBRE");
  await ventana.getByTestId("renglon-1").getByTestId("nombre-por-pieza").check();
  const campos = ventana.locator('[data-testid^="nombre-pieza-"]');
  await expect(campos).toHaveCount(10);
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("0 de 10 con texto");

  /* ── PIEZA 1 · pegar la lista: la vista previa antes de aplicar ────────── */
  await ventana.getByTestId("pegar-lista").click();
  await ventana.getByTestId("lista-de-nombres").fill(listaDelChat(t2, t3));
  const previa = ventana.getByTestId("pegar-vista-previa");
  await expect(previa).toHaveAttribute("data-leidos", "10");
  await expect(previa).toHaveAttribute("data-asignados", "10");
  await expect(previa).toHaveAttribute("data-sobran", "0");
  await expect(previa).toHaveAttribute("data-sin-texto", "0");
  await expect(ventana.getByTestId("pegar-resumen")).toContainText("10");
  /* Cada renglón de la vista previa dice su pieza, su talla y su nombre, ya
   * sin sello, numeración, viñetas ni asteriscos. */
  const renglones = previa.locator('[data-testid^="pegar-pieza-"]');
  await expect(renglones).toHaveCount(10);
  const textoPrevia = await previa.innerText();
  for (const n of NOMBRES) expect(textoPrevia).toContain(n);
  expect(textoPrevia).not.toMatch(/Clienta|10:31|\*|•|\d\.\s|\d\)/);
  /* Los que dijeron su talla van a una pieza de ESA talla. */
  await expect(
    renglones.filter({ hasText: "Raúl Paz" }).filter({ hasText: `talla ${t3}` }),
  ).toHaveCount(1);
  await expect(
    renglones.filter({ hasText: "Lola Peña" }).filter({ hasText: `talla ${t2}` }),
  ).toHaveCount(1);
  /* Nada se aplicó todavía. */
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("0 de 10 con texto");
  await previa.scrollIntoViewIfNeeded();
  await foto("v115-1-vista-previa.png");

  await ventana.getByTestId("repartir-lista").click();
  await expect(ventana.getByTestId("pegar-lista-cuadro")).toHaveCount(0);
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("10 de 10 con texto");
  const puestos = await campos.evaluateAll((els) =>
    els.map((el) => ({
      nombre: (el as HTMLInputElement).value,
      rotulo: el.getAttribute("aria-label") ?? "",
    })),
  );
  expect(puestos.map((p) => p.nombre).sort()).toEqual([...NOMBRES].sort());
  expect(puestos.find((p) => p.nombre === "Raúl Paz")?.rotulo).toContain(`talla ${t3}`);
  expect(puestos.find((p) => p.nombre === "Lola Peña")?.rotulo).toContain(`talla ${t2}`);
  /* El primero de la lista, a la pieza 1 (talla 1). */
  await expect(ventana.getByTestId("nombre-pieza-1")).toHaveValue("Ana López");
  expect(puestos[0]?.rotulo).toContain(`talla ${t1}`);
  await ventana.getByTestId("lista-por-pieza").scrollIntoViewIfNeeded();
  await foto("v115-2-lista-aplicada.png");

  /* Segunda pegada con textos ya escritos: sólo llena la vacía, el que sobra
   * se dice y no pisa a nadie. */
  const nombreDeLa3 = await ventana.getByTestId("nombre-pieza-3").inputValue();
  await ventana.getByTestId("nombre-pieza-3").fill("");
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("9 de 10 con texto");
  await ventana.getByTestId("pegar-lista").click();
  await ventana.getByTestId("lista-de-nombres").fill("Marta Ríos\nPedro Sol");
  await expect(previa).toHaveAttribute("data-asignados", "1");
  await expect(previa).toHaveAttribute("data-sobran", "1");
  await expect(ventana.getByTestId("pegar-sobran")).toContainText("Pedro Sol");
  await previa.scrollIntoViewIfNeeded();
  await foto("v115-3-solo-las-vacias.png");
  await ventana.getByTestId("cancelar-pegar-lista").click();
  await expect(ventana.getByTestId("nombre-pieza-3")).toHaveValue("");

  /* ── PIEZA 2 · el candado: pieza 3 sin nombre y el texto sin hilo ──────── */
  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);
  const firma = page.getByTestId("cierre-firmar");
  await firma.scrollIntoViewIfNeeded();
  const alarmas = page.getByTestId("alarmas-de-la-firma");
  await expect(alarmas).toBeVisible();
  /* Dice qué falta, en qué prenda y en qué pieza. */
  await expect(alarmas).toContainText(/Faltan 1 de 10 textos por pieza/);
  await expect(alarmas).toContainText(`pieza 3 (talla ${t1})`);
  await expect(alarmas).toContainText(/Elegir el hilo de los textos por pieza de Pecho izquierdo/);
  await expect(page.getByTestId("firma-espera-textos")).toBeVisible();
  /* No se puede firmar ni levantar. */
  await expect(page.getByTestId("consentimiento-casilla")).toHaveCount(0);
  await expect(page.getByTestId("firmar-el-pedido")).toHaveCount(0);
  const levantar = page.getByTestId("levantar-el-pedido");
  if ((await levantar.count()) > 0) await expect(levantar).toBeDisabled();
  await foto("v115-4-candado.png");

  /* Cada motivo trae su «Ir a arreglarlo» (a dónde lleva: la segunda prueba). */
  await expect(alarmas.getByTestId("alarma-del-cierre").filter({ hasText: /texto/ })).toHaveCount(
    2,
  );
  await expect(
    alarmas
      .getByTestId("alarma-del-cierre")
      .filter({ hasText: /texto/ })
      .getByTestId("ir-a-arreglarlo"),
  ).toHaveCount(2);

  /* Se completa desde la hoja, en la ventana de ESA prenda. */
  await hoja.scrollIntoViewIfNeeded();
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  await expect(ventana).toBeVisible();
  /* La ventana reabre en «Tamaño y ajustes»: «Editar» abre el texto. */
  await ventana.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(ventana.getByTestId("nombre-pieza-3")).toBeVisible();
  await ventana.getByTestId("nombre-pieza-3").fill(nombreDeLa3);
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("10 de 10 con texto");
  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);

  /* Con los 10 nombres pero sin hilo, sigue cerrado: sólo queda ese motivo. */
  await firma.scrollIntoViewIfNeeded();
  await expect(alarmas).toContainText(/Elegir el hilo de los textos por pieza de Pecho izquierdo/);
  await expect(alarmas).not.toContainText(/textos por pieza en/);
  await expect(page.getByTestId("firma-espera-textos")).toBeVisible();
  await expect(page.getByTestId("firmar-el-pedido")).toHaveCount(0);
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  await expect(ventana).toBeVisible();
  await ventana.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(ventana.getByTestId("hilo-renglon-1")).toBeVisible();
  await letraYColorDelTexto(page);
  await expect(ventana.getByTestId("texto-fallos")).toHaveAttribute("data-fallos", "0");
  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);

  /* Completo: el candado se abre. */
  await firma.scrollIntoViewIfNeeded();
  await expect(page.getByTestId("firma-espera-textos")).toHaveCount(0);
  await expect(alarmas.filter({ hasText: /texto/i })).toHaveCount(0);
  await expect(page.getByTestId("consentimiento-casilla")).toBeVisible();
  await foto("v115-6-candado-abierto.png");

  /* ── PIEZA 3 · las 10 miniaturas del resumen ───────────────────────────── */
  const seccion = hoja.getByTestId("asi-se-borda-cada-nombre");
  await expect(seccion).toHaveCount(1);
  const t0 = Date.now();
  await seccion.scrollIntoViewIfNeeded();
  await expect(seccion.getByTestId("cada-nombre-conteo")).toHaveText("10 nombres · 10 piezas");
  await expect(seccion.getByTestId("cada-nombre-mini")).toHaveCount(10);
  await expect(seccion.locator('[data-testid="cada-nombre-mini"][data-dibujada="si"]')).toHaveCount(
    10,
    { timeout: 30_000 },
  );
  await expect(seccion.locator('[data-texto-bordado="motor"]')).toHaveCount(10, {
    timeout: 60_000,
  });
  const tardo = Date.now() - t0;
  info.annotations.push({ type: "10 miniaturas en satín (ms)", description: String(tardo) });
  console.log(`v115 · 10 miniaturas dibujadas por el motor en ${tardo} ms`);
  expect((await seccion.getByTestId("cada-nombre-texto").allInnerTexts()).sort()).toEqual(
    [...NOMBRES].sort(),
  );
  await foto("v115-7-diez-miniaturas.png");
  await seccion.screenshot({ path: info.outputPath("v115-8-seccion-sola.png") });
  await hoja.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("v115-9-hoja-entera.png"), fullPage: true });
  expect(errores).toEqual([]);
});

/* «IR A ARREGLARLO» LLEVA A ESE TEXTO Y SE QUEDA AHÍ. Si esta prueba está en
 * rojo es un defecto del PRODUCTO, no de la prueba: `destinoResuelto`
 * (src/lib/resolver-alarma.ts) da por resuelto al instante todo destino con
 * `clave` que no sea una medida fuera del bastidor, y la ruta regresa sola al
 * resumen 1.2 s después de abrir el estudio. */
test("«Ir a arreglarlo» de un texto incompleto abre ese texto y no se regresa solo", async ({
  page,
}, info) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE CANDADO V115");
  await sinCompuertaPorOmision(page);
  await alCarritoPorTallas(page, SKU, [2]);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await ventana.getByTestId("que-va-texto").click();
  await claveDelTextoSiFalta(page);
  await colocarTexto(page, { pecho: "izquierdo" });
  await ventana.getByLabel("Texto que va bordado").fill("NOMBRE");
  await letraYColorDelTexto(page);
  await ventana.getByTestId("renglon-1").getByTestId("nombre-por-pieza").check();
  await ventana.getByTestId("nombre-pieza-1").fill("Ana López");
  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);

  await page.getByTestId("cierre-firmar").scrollIntoViewIfNeeded();
  const alarma = page
    .getByTestId("alarmas-de-la-firma")
    .getByTestId("alarma-del-cierre")
    .filter({ hasText: /Faltan 1 de 2 textos por pieza/ });
  await expect(alarma).toContainText("pieza 2");
  await alarma.click();
  /* Llega al editor de ESE texto, con la pieza que falta a la vista… */
  const editor = page.getByTestId("texto-completo");
  await expect(editor).toBeVisible({ timeout: 8_000 });
  await expect(page.getByTestId("nombre-pieza-2")).toBeVisible();
  await page.screenshot({ path: info.outputPath("v115-ir-1-al-llegar.png") });
  /* …y se queda ahí mientras no se complete (no regresa solo al resumen). */
  await page.waitForTimeout(3_000);
  await page.screenshot({ path: info.outputPath("v115-ir-2-tres-segundos-despues.png") });
  await expect(editor).toBeVisible();
  await page.getByTestId("nombre-pieza-2").fill("Luis Mora");
  await expect(page.getByTestId("cuenta-nombres")).toHaveText("2 de 2 con texto");
});
