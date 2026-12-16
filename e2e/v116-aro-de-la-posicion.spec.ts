import { expect, test, type Page } from "@playwright/test";
import {
  aceptarLogotipo,
  cerrarFicha,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  cruzarElMarcado,
  logotipoListo,
  personalizarDelCarrito,
  tocarPunto,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v116 · EL CONTORNO VIAJA EN EL ARO DE LA POSICIÓN (2026-12-14, reporte del
 * Ing. Matías; `conocimiento/negocio/manual-de-medidas.md` §12).
 *
 * Cada prueba levanta un pedido de punta a punta en pantalla (catálogo →
 * estudio → cierre → «Simular envío») y lee lo que VIAJARÍA al NT del JSON del
 * plan (`plan-json`): las filas del contorno (LinIniX… + Aro). La caja en px y
 * la división entre la escala del aro se calculan AQUÍ, sin importar nada de
 * `src/`: 5.5→50, 8.5→35, 11→32, 13→32, 28→17 px/cm, truncado a 1 decimal.
 *
 * Corre contra la compilación de PRUEBAS (sin bridge: medidas de la copia). */

test.use({ viewport: { width: 1536, height: 730 }, actionTimeout: 20_000 });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const PX_POR_CM: Record<string, number> = { "5.5": 50, "8.5": 35, "11": 32, "13": 32, "28": 17 };
const trunc1 = (n: number) => Math.floor(n * 10 + 1e-7) / 10;

const BLUSA = "BLCSMC0A2203D"; // Casual · PT_BLUSA (tipo 1)
const POLO_CAB = "PLCSCPPJ6201C"; // Polo Caballero (tipo 7)
const POLO_DAMA = "PLCSDPPJ6201D"; // Polo Dama (tipo 5)
const CAMISA = "CACSMC0A2203C"; // Casual · PT_CAMISA
const CARIBE = "CAEJSMCO0101C"; // Caribe (tipo 15)

type Forma = "cuadrado" | "alargado";

async function agregar(page: Page, sku: string, tallas: string[], piezas = 2): Promise<boolean> {
  await buscador(page).fill(sku);
  await page.waitForTimeout(900);
  const chips = page.getByTestId("chip-talla");
  if ((await chips.count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    if (
      !(await tarjeta
        .waitFor({ state: "visible", timeout: 6000 })
        .then(() => true)
        .catch(() => false))
    )
      return false;
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await expect(chips.first()).toBeVisible();
  for (const t of tallas) {
    const campo = page.getByLabel(`Cantidad exacta talla ${t}`, { exact: true });
    if ((await campo.count()) === 0)
      await chips.and(page.getByRole("button", { name: new RegExp(`^Talla ${t}\\b`) })).click();
    await expect(campo).toBeVisible();
    await campo.fill(String(piezas));
  }
  await page.getByTestId("agregar-al-pedido").click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  await cerrarFicha(page);
  return true;
}

async function subir(page: Page, forma: Forma) {
  const arte = await pngDeLogo(
    page,
    forma === "cuadrado"
      ? { ancho: 600, alto: 600, x: 150, y: 150, w: 300, h: 300, color: "#c0392b" }
      : { ancho: 900, alto: 600, x: 150, y: 180, w: 600, h: 300, color: "#1f4fbf" },
  );
  await page.setInputFiles(ENTRADA, {
    name: `logo-${forma}.png`,
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
}

/** Gira la prenda hasta ver el punto de `parte` y elige la clave exacta. */
async function ponerEnClave(page: Page, parte: string, clave: string) {
  const punto = page.locator(`button[data-punto-parte^="${parte}"]`).first();
  await punto.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  for (const vista of ["Lateral izquierdo", "Lateral derecho", "Espalda", "Frente"]) {
    if (await punto.isVisible()) break;
    const b = page.getByRole("button", { name: vista, exact: true });
    if ((await b.count()) === 0) continue;
    await b.first().click();
    await punto.waitFor({ state: "visible", timeout: 2000 }).catch(() => {});
  }
  await punto.click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  if ((await menu.locator(`[data-clave="${clave}"]`).count()) === 0) {
    const todas = page.getByTestId("menu-del-punto-ver-todas");
    if (await todas.isVisible()) await todas.click();
  }
  await menu.locator(`[data-clave="${clave}"]`).first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toBeHidden();
}

type Leido = {
  aro: number | null;
  declarado: { ancho: number | null; alto: number | null };
  lee: { ancho: number; alto: number } | null;
  cajaPx: { ancho: number; alto: number } | null;
  cabeEnCirculo: boolean | null;
  clave: string;
  tallas: string[];
  crudo: { aro: number | null; ancho: number | null; alto: number | null } | null;
  bloqueos: string[];
  puntos: number;
};

const eleccionDelBorrador = (page: Page) =>
  page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}");
    const out: { clave: string; talla: string; arte: any; tamano: string }[] = [];
    for (const p of b.partidas ?? [])
      for (const r of p.renglones ?? [])
        for (const [clave, e] of Object.entries<any>(r.elecciones ?? {}))
          if (r.cantidad > 0)
            out.push({
              clave,
              talla: r.talla,
              tamano: e.tamano,
              arte: e.arte
                ? { aro: e.arte.aro, anchoCm: e.arte.anchoCm, altoCm: e.arte.altoCm }
                : null,
            });
    return out;
  });

/** Del estudio (pestaña Tamaño) al cierre, y lee lo que viajaría al NT. */
async function alCierreYLeer(page: Page): Promise<Leido> {
  await page.waitForTimeout(700);
  const el = await eleccionDelBorrador(page);
  const generar = page.getByTestId("generar-bordado");
  if (await generar.isVisible()) await generar.click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click({ timeout: 60_000 });
  await expect(page.getByTestId("resumen-costos")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  const todos = await page
    .getByTestId("alarma-del-cierre")
    .evaluateAll((a) => a.map((x) => (x.textContent ?? "").replace(/\s+/g, " ").trim()));
  const bloqueos = todos.filter((t) =>
    /punto de venta mediría|no cabe|Bordados|aro|contorno|sobresale|máximo/i.test(t),
  );
  await page.getByTestId("simular-punto-de-venta").click();
  const crudoJson = (await page.getByTestId("plan-json").textContent()) ?? "{}";
  const json = JSON.parse(crudoJson);
  /* Las filas del contorno, donde estén, y el objeto que las trae. */
  let filas: any[] = [];
  let padre: Record<string, unknown> | null = null;
  const buscar = (v: unknown) => {
    if (Array.isArray(v)) {
      if (v.length && v[0] && typeof v[0] === "object" && "LinIniX" in v[0] && !filas.length)
        filas = v;
      v.forEach(buscar);
    } else if (v && typeof v === "object")
      for (const x of Object.values(v)) {
        if (
          Array.isArray(x) &&
          x.length &&
          x[0] &&
          typeof x[0] === "object" &&
          "LinIniX" in x[0] &&
          !padre
        )
          padre = v as Record<string, unknown>;
        buscar(x);
      }
  };
  buscar(json);
  const escalares = padre
    ? Object.fromEntries(Object.entries(padre).filter(([, x]) => typeof x !== "object"))
    : null;
  if (process.env["V116_VERBOSO"])
    console.log("V116 padre del contorno", JSON.stringify(escalares).slice(0, 900));
  const num = (re: RegExp) => {
    const k = Object.keys(escalares ?? {}).find((x) => re.test(x));
    const v = k ? Number((escalares as any)[k]) : NaN;
    return Number.isFinite(v) ? v : null;
  };
  const aro = filas.length ? Number(filas[0].Aro) : null;
  const xs = filas.map((f) => f.LinIniX as number);
  const ys = filas.map((f) => f.LinIniY as number);
  const cajaPx = filas.length
    ? { ancho: Math.max(...xs) - Math.min(...xs), alto: Math.max(...ys) - Math.min(...ys) }
    : null;
  const esc = aro != null ? (PX_POR_CM[String(aro)] ?? 0) : 0;
  const lee =
    cajaPx && esc ? { ancho: trunc1(cajaPx.ancho / esc), alto: trunc1(cajaPx.alto / esc) } : null;
  /* Declarado: del JSON si lo trae junto al contorno; si no, del pedido. */
  const declarado = {
    ancho: num(/^ancho/i) ?? el[0]?.arte?.anchoCm ?? null,
    alto: num(/^alto/i) ?? el[0]?.arte?.altoCm ?? null,
  };
  /* Cada punto dentro del círculo del aro, centrado en (250, 250). */
  const cabeEnCirculo =
    filas.length && esc && aro !== 28
      ? filas.every(
          (f) => (f.LinIniX - 250) ** 2 + (f.LinIniY - 250) ** 2 <= ((aro! * esc) / 2) ** 2 + 1e-6,
        )
      : null;
  return {
    aro,
    declarado,
    lee,
    cajaPx,
    cabeEnCirculo,
    clave: [...new Set(el.map((x) => x.clave))].join("+"),
    tallas: el.map((x) => x.talla),
    crudo: el[0]?.arte
      ? { aro: el[0].arte.aro, ancho: el[0].arte.anchoCm, alto: el[0].arte.altoCm }
      : null,
    bloqueos,
    puntos: filas.length,
  };
}

const linea = (caso: string, l: Leido) =>
  console.log(
    `V116 ${caso} aro=${l.aro} declarado=${l.declarado.ancho}×${l.declarado.alto} leeElNt=${l.lee?.ancho}×${l.lee?.alto} cajaPx=${l.cajaPx?.ancho}×${l.cajaPx?.alto} puntos=${l.puntos} dentroDelCirculo=${l.cabeEnCirculo} posición=${l.clave} tallas=${l.tallas.join(",")} · en el estudio (antes del plan): aro=${l.crudo?.aro} ${l.crudo?.ancho}×${l.crudo?.alto} · bloqueos=${JSON.stringify(l.bloqueos)}`,
  );

/** CASO 5 · el invariante: lo que lee el NT = lo declarado ± 0.1. */
function invariante(l: Leido) {
  expect(l.puntos, "el contorno viaja con puntos").toBeGreaterThanOrEqual(3);
  expect(l.lee, "el aro del contorno es uno de los cinco del NT").not.toBeNull();
  expect(Math.abs(l.lee!.ancho - l.declarado.ancho!)).toBeLessThanOrEqual(0.1 + 1e-9);
  expect(Math.abs(l.lee!.alto - l.declarado.alto!)).toBeLessThanOrEqual(0.1 + 1e-9);
}

async function alEstudio(page: Page, sku: string, tallas: string[], forma: Forma) {
  await clienteNuevo(page, "CLIENTE ARO");
  const hay = await agregar(page, sku, tallas);
  if (!hay) return false;
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await subir(page, forma);
  return true;
}

async function alTamano(page: Page) {
  const listo = page.getByTestId("continuar-posiciones");
  await expect(listo).toBeEnabled();
  await listo.click();
  await expect(page.getByTestId("generar-bordado")).toBeVisible();
  await page.waitForTimeout(900);
}

async function escribirMedida(page: Page, ancho: number) {
  const campo = page.getByTestId("medida-libre-ancho");
  await campo.scrollIntoViewIfNeeded();
  await campo.fill(String(ancho));
  await campo.press("Tab");
  await page.waitForTimeout(900);
}

const aroDibujado = (page: Page) =>
  page.getByTestId("aro-de-la-posicion").evaluateAll((a) =>
    a.map((x) => {
      const r = x.getBoundingClientRect();
      return `${x.getAttribute("data-forma")} talla=${x.getAttribute("data-talla")} ${Math.round(r.width)}×${Math.round(r.height)}px`;
    }),
  );

const captura = (page: Page, nombre: string) =>
  page.screenshot({ path: test.info().outputPath(nombre) });

/* ── 1 · Blusa Casual, manga izquierda 08011Y: 8.5 en chicas, 11 de M arriba ── */
for (const [nombre, tallas, aro] of [
  ["1a blusa talla CH", ["CH"], 8.5],
  ["1b blusa talla XL", ["XL"], 11],
  ["1c blusa CH+XL", ["CH", "XL"], 8.5],
] as const)
  test(`caso ${nombre} → aro ${aro}`, async ({ page }) => {
    test.setTimeout(300_000);
    expect(await alEstudio(page, BLUSA, [...tallas], "cuadrado")).toBe(true);
    await ponerEnClave(page, "Manga izquierda", "08011Y");
    await alTamano(page);
    console.log(`V116 ${nombre} aro dibujado:`, await aroDibujado(page));
    await captura(page, `estudio-${nombre.replace(/\W+/g, "-")}.png`);
    const l = await alCierreYLeer(page);
    linea(nombre, l);
    await captura(page, `cierre-${nombre.replace(/\W+/g, "-")}.png`);
    expect.soft(l.aro).toBe(aro);
    invariante(l);
    expect.soft(l.cabeEnCirculo, "cada punto dentro del aro").toBe(true);
    expect.soft(l.bloqueos, "la medida por omisión no debe bloquear").toEqual([]);
  });

/* ── 2 · Polo Caballero vs Dama, manga 08014C, talla CH: 11 vs 8.5 ── */
for (const [nombre, sku, aro] of [
  ["2 polo caballero CH", POLO_CAB, 11],
  ["2 polo dama CH", POLO_DAMA, 8.5],
] as const)
  test(`caso ${nombre} → aro ${aro}`, async ({ page }) => {
    test.setTimeout(300_000);
    expect(await alEstudio(page, sku, ["CH"], "cuadrado")).toBe(true);
    await ponerEnClave(page, "Manga derecha", "08014C");
    await alTamano(page);
    console.log(`V116 ${nombre} aro dibujado:`, await aroDibujado(page));
    await captura(page, `estudio-${nombre.replace(/\W+/g, "-")}.png`);
    const l = await alCierreYLeer(page);
    linea(nombre, l);
    expect.soft(l.aro).toBe(aro);
    invariante(l);
    expect.soft(l.cabeEnCirculo, "cada punto dentro del aro").toBe(true);
    expect.soft(l.bloqueos, "la medida por omisión no debe bloquear").toEqual([]);
  });

/* ── 3 · Pecho de camisa 0803R4 (13×6): logotipo de ~6 cm → aro 13 ── */
test("caso 3 camisa 0803R4 con logotipo chico → aro 13", async ({ page }) => {
  test.setTimeout(300_000);
  expect(await alEstudio(page, CAMISA, ["40"], "cuadrado")).toBe(true);
  /* 0803R4 («lado izquierdo de la bata») NO está en el frente: el ERP la da
   * en la «Vista Espalda» de la camisa, región «Bata»
   * (`erp-posiciones-por-prenda.json`, tipo 13, vista 25, región 76). Se
   * busca en cada punto de cada vista, girando la prenda como quien atiende
   * (2026-12-15). */
  let puesto = false;
  for (const vista of [null, "Espalda", "Lateral derecho", "Lateral izquierdo"]) {
    if (puesto) break;
    if (vista) {
      const boton = page.getByRole("button", { name: vista, exact: true });
      if ((await boton.count()) === 0) continue;
      await boton.first().click();
      await page.waitForTimeout(600);
    }
    const n = await page.locator("button[data-punto-parte]").count();
    for (let i = 0; i < n && !puesto; i++) {
      /* Un punto tapado por otro (en la espalda, «Cuello espalda» queda bajo
       * «Espalda alta») no se puede tocar: se pasa al siguiente. */
      const tocado = await page
        .locator("button[data-punto-parte]")
        .nth(i)
        .click({ button: "right", timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      if (!tocado) continue;
      const menu = page.getByTestId("menu-del-punto");
      if (!(await menu.isVisible().catch(() => false))) continue;
      const todas = page.getByTestId("menu-del-punto-ver-todas");
      if (await todas.isVisible()) await todas.click();
      const r = menu.locator('[data-clave="0803R4"]').first();
      if (await r.count()) {
        await r.click();
        await confirmarPosicionPocoUsada(page);
        puesto = true;
      } else {
        /* «Ver todas» desmonta el botón enfocado y el foco cae fuera del menú:
         * Escape (que el menú oye en su `onKeyDown`) ya no llega. Se regresa el
         * foco a un renglón antes de cerrarlo con el teclado (2026-12-15). */
        await menu.getByRole("menuitem").first().focus();
        await page.keyboard.press("Escape");
      }
      await expect(menu).toBeHidden();
    }
  }
  expect(puesto, "0803R4 se ofrece en algún punto de la camisa").toBe(true);
  await alTamano(page);
  await escribirMedida(page, 5.5);
  console.log("V116 3 aro dibujado:", await aroDibujado(page));
  await captura(page, "estudio-3-camisa-0803R4.png");
  const l = await alCierreYLeer(page);
  linea("3 camisa 0803R4", l);
  expect.soft(l.aro).toBe(13);
  invariante(l);
  expect.soft(l.bloqueos).toEqual([]);
});

/* ── 4 · cambiar el tamaño desde el menú: el contorno se reescala ── */
test("caso 4 cambiar el tamaño reescala el contorno", async ({ page }) => {
  test.setTimeout(300_000);
  expect(await alEstudio(page, POLO_CAB, ["CH"], "alargado")).toBe(true);
  await ponerEnClave(page, "Manga derecha", "08014C");
  await alTamano(page);
  const antes = await eleccionDelBorrador(page);
  await escribirMedida(page, 6);
  const despues = await eleccionDelBorrador(page);
  console.log("V116 4 antes", JSON.stringify(antes), "después", JSON.stringify(despues));
  await captura(page, "estudio-4-tamano-cambiado.png");
  const l = await alCierreYLeer(page);
  linea("4 tamaño cambiado a 6 de ancho", l);
  expect.soft(l.declarado.ancho).toBe(6);
  expect.soft(l.aro).toBe(11);
  invariante(l);
  expect.soft(l.bloqueos).toEqual([]);
});

/* ── 6 · el bloqueo: Camisa Caribe 0803Q6 (S + W 9: aro que el NT no acepta) ── */
test("caso 6 Caribe 0803Q6 no deja enviar", async ({ page }) => {
  test.setTimeout(300_000);
  await clienteNuevo(page, "CLIENTE ARO");
  let hay = false;
  for (const t of ["40", "38", "42"]) {
    hay = await agregar(page, CARIBE, [t]).catch(() => false);
    if (hay) break;
  }
  test.skip(!hay, `La Camisa Caribe (${CARIBE}) no se ofrece en el catálogo de pruebas.`);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await subir(page, "alargado");
  await ponerEnClave(page, "Manga derecha", "0803Q6");
  await alTamano(page);
  await captura(page, "estudio-6-caribe.png");
  const l = await alCierreYLeer(page);
  linea("6 caribe 0803Q6", l);
  await page.getByTestId("falta-para-levantar").scrollIntoViewIfNeeded();
  await captura(page, "cierre-6-bloqueo.png");
  expect(l.bloqueos.join(" | ")).toMatch(/avísale a Bordados/i);
});

/* ── 7 · ¿qué tan seguido bloquea de más? medida POR OMISIÓN ── */
const PARTES = ["Pecho izquierdo", "Pecho derecho", "Espalda", "Manga derecha", "Manga izquierda"];
for (const [prenda, sku, talla] of [
  ["polo", POLO_CAB, "CH"],
  ["camisa", CAMISA, "40"],
] as const)
  for (const forma of ["cuadrado", "alargado"] as const)
    for (const parte of PARTES)
      test(`caso 7 ${prenda} · ${forma} · ${parte} · por omisión`, async ({ page }) => {
        test.setTimeout(300_000);
        /* La polo PLCSCPPJ6201C sólo tiene foto de tienda de frente
         * (`fotos.ts`, origen "tienda-frente"): sin vista de espalda no hay
         * punto de espalda. Hueco declarado en DEFINIDO-POR-DIEGO («las 25
         * fotos de tienda no tienen espalda ni laterales»). */
        test.fixme(
          prenda === "polo" && parte === "Espalda",
          "la polo de la prueba sólo tiene foto de frente (tienda-frente): no hay punto de espalda que tocar, 2026-12-15",
        );
        expect(await alEstudio(page, sku, [talla], forma)).toBe(true);
        await tocarPunto(page, parte);
        await alTamano(page);
        const l = await alCierreYLeer(page);
        linea(`7 ${prenda}|${forma}|${parte}|omisión`, l);
        console.log(
          `V116 TABLA7 | ${prenda} | ${forma} | ${parte} (${l.clave}) | omisión ${l.declarado.ancho}×${l.declarado.alto} | aro ${l.aro} | ${l.bloqueos.length ? `BLOQUEA: ${l.bloqueos.join(" ¦ ")}` : "pasa"}`,
        );
        if (l.bloqueos.length)
          await captura(page, `cierre-7-${prenda}-${forma}-${parte.replace(/\s/g, "-")}.png`);
        expect.soft(l.bloqueos, "la medida por omisión no debe bloquear").toEqual([]);
        if (l.puntos) invariante(l);
      });
