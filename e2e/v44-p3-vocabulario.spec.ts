import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  TITULO_DEL_COMPROBANTE,
  personalizarDelCarrito,
  alCarrito,
  abrirAltaClasica,
  cerrarAltaDeMostrador,
  entrar,
  escribirCorreo,
  sinCompuertaPorOmision,
} from "./entrar";
import { TERMINOS_OBSOLETOS } from "../src/lib/textos";

/* v44 · P3 · VOCABULARIO DEL PROCESO DE HOY (Diego, 2026-11-30).
 *
 * «Algunos botones y secciones tienen títulos con palabras clave de versiones
 * anteriores, se debe de actualizar para que todo el proceso tenga lógica.»
 *
 * Recorre el pedido completo como lo hace el mostrador —bienvenida, alta,
 * catálogo, hoja de la prenda, panel del pedido, estudio, cierre y
 * comprobante— y en cada pantalla:
 *
 *  1. guarda el texto visible (`innerText`) para el inventario en vivo
 *     (`test-results/vocabulario/<pantalla>.txt`, lo lee
 *     `scripts/inventario-textos.ts`);
 *  2. comprueba que ningún término obsoleto del glosario se ve
 *     (`TERMINOS_OBSOLETOS`, `src/lib/textos.ts`);
 *  3. comprueba que el NOMBRE ACCESIBLE de cada botón visible contiene su
 *     texto visible (WCAG 2.5.3, «etiqueta en el nombre»): si un botón dice
 *     «Pedido» y su aria-label dice «Carrito», quien lo maneja por voz o con
 *     lector de pantalla oye otra cosa que la que ve.
 *
 * Lo del estudio (paso 4) se guarda y se mide, pero sus términos obsoletos
 * sólo se anotan mientras su reescritura está en otra rama
 * (docs/glosario-pendientes-estudio.md). */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

const SALIDA = path.join("test-results", "vocabulario");
const SKU = "CAVSML0F4301C";

interface Hallazgo {
  pantalla: string;
  tipo: "obsoleto" | "nombre-accesible";
  detalle: string;
}
const HALLAZGOS: Hallazgo[] = [];
/** Pantallas cuyos términos obsoletos sólo se anotan (estudio en otra rama · 2026-11-30). */
const SOLO_ANOTAR = new Set<string>();

/** Sin acentos, sin signos y SIN espacios: el texto visible se lee del DOM
 *  sin los saltos entre bloques («BordadoSin empezar»), y el nombre los trae
 *  («Bordado: Sin empezar»). Lo que se compara son las palabras. */
function normaliza(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[«»"“”·:.,;()¿?¡!…→←]/g, " ")
    .replace(/\s+/g, "");
}

async function revisarPantalla(page: Page, pantalla: string): Promise<void> {
  await page.waitForTimeout(400);
  const texto = await page.evaluate(() => document.body.innerText);
  fs.mkdirSync(SALIDA, { recursive: true });
  fs.writeFileSync(path.join(SALIDA, `${pantalla}.txt`), texto, "utf8");

  /* «Tu logo» es el nombre del paso tal como lo dictó Diego (comentario 22,
   * V12): excepción declarada a la regla de vocabulario en DEFINIDO-POR-DIEGO.
   * Sólo ese nombre exacto; cualquier otro «logo» sigue contando. */
  const aRevisar = texto.replace(/\bTu logo\b/g, "");
  for (const t of TERMINOS_OBSOLETOS) {
    const m = aRevisar.match(t.patron);
    if (m) {
      const h: Hallazgo = { pantalla, tipo: "obsoleto", detalle: `«${m[0]}» → ${t.usar}` };
      HALLAZGOS.push(h);
      if (!SOLO_ANOTAR.has(pantalla)) expect.soft(m[0], `${pantalla}: término obsoleto`).toBe("");
    }
  }

  /* Botones visibles: visible = innerText; nombre = aria-labelledby, aria-label o contenido. */
  const botones = await page.evaluate(() => {
    const visible = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const fuera: { visible: string; nombre: string }[] = [];
    for (const b of Array.from(document.querySelectorAll('button, [role="button"], a[href]'))) {
      if (!visible(b)) continue;
      const etiquetaPor = b.getAttribute("aria-labelledby");
      const aria = b.getAttribute("aria-label");
      if (!etiquetaPor && !aria) continue; // nombre = contenido: contiene su texto por definición
      const nombre = etiquetaPor
        ? etiquetaPor
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? "")
            .join(" ")
        : (aria ?? "");
      /* Texto visible sin lo que sólo oye el lector (sr-only). */
      const copia = b.cloneNode(true) as HTMLElement;
      copia.querySelectorAll(".sr-only, [aria-hidden='true']").forEach((n) => n.remove());
      const vis = (copia.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]{2,}/.test(vis)) continue; // botón de ícono o de número
      fuera.push({ visible: vis, nombre });
    }
    return fuera;
  });
  for (const b of botones) {
    const vis = normaliza(b.visible);
    const nom = normaliza(b.nombre);
    if (!nom.includes(vis)) {
      const h: Hallazgo = {
        pantalla,
        tipo: "nombre-accesible",
        detalle: `se ve «${b.visible}» · se llama «${b.nombre}»`,
      };
      HALLAZGOS.push(h);
      if (SOLO_ANOTAR.has(pantalla)) continue;
      expect
        .soft(b.nombre, `${pantalla}: el nombre accesible no contiene «${b.visible}»`)
        .toContain(b.visible);
    }
  }
}

test.afterAll(() => {
  fs.mkdirSync(SALIDA, { recursive: true });
  fs.writeFileSync(path.join(SALIDA, "hallazgos.json"), JSON.stringify(HALLAZGOS, null, 2));
});

test("el recorrido completo habla con el vocabulario de hoy y cada botón se llama como se ve", async ({
  page,
}) => {
  await entrar(page);
  await revisarPantalla(page, "bienvenida");

  /* Comentario 14 (V12): el cliente nuevo abre en el catálogo; «Atrás» abre el
   * alta, que sigue valiendo al inicio. */
  await abrirAltaClasica(page);
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await expect(nombre).toBeVisible();
  await revisarPantalla(page, "alta-nombre");
  await nombre.fill("CLIENTE VOCABULARIO");
  await nombre.press("Enter");
  const tel = page.getByPlaceholder("833 123 4567");
  await expect(tel).toBeVisible();
  await revisarPantalla(page, "alta-whatsapp");
  await tel.fill("8331234567");
  /* C44: 10 dígitos ya no avanzan solos; sale con Enter. */
  await tel.press("Enter");
  await escribirCorreo(page);
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(mostrador).toBeVisible();
  await revisarPantalla(page, "alta-factura");
  const buscador = page.getByPlaceholder(/Buscar: playera, polo/i);
  /* C44: la burbuja selecciona; «Seguir» y el «Continuar» del alta avanzan. */
  await cerrarAltaDeMostrador(page);
  await expect(buscador).toBeVisible();
  await revisarPantalla(page, "catalogo");

  /* Hoja de la prenda abierta, con una talla capturada. */
  await buscador.fill(SKU);
  await page.waitForTimeout(900);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    await page.locator("ul.grid > li button").first().click();
  }
  await expect(page.getByTestId("chip-talla").first().or(talla).first()).toBeVisible();
  if ((await talla.count()) === 0) await page.getByTestId("chip-talla").first().click();
  await talla.fill("2");
  await revisarPantalla(page, "hoja-de-la-prenda");
  await page
    .locator("section.prendas-hoja")
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();

  await alCarrito(page, SKU, 1);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  await revisarPantalla(page, "pedido");

  /* Estudio: se mide y se vuelve sin tocar nada. */
  /* «Sin tocar nada»: la compuerta «Logotipo · Texto» se deja sin contestar
   * (contestada se pliega, y «Atrás» la reabre en vez de salir del estudio). */
  await sinCompuertaPorOmision(page);
  await personalizarDelCarrito(hoja).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await revisarPantalla(page, "estudio");
  await page.getByTitle("Regresar un paso").click();
  const salir = page.getByTestId("alarma-salir-confirmar");
  if (await salir.isVisible().catch(() => false)) await salir.click();
  await expect(buscador).toBeVisible({ timeout: 15_000 });

  /* Cierre sin bordado y comprobante. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? ""))
    .toMatch(/^5/);
  await revisarPantalla(page, "cierre");
  const levantar = page.getByRole("button", { name: "Levantar el pedido", exact: true });
  await levantar.scrollIntoViewIfNeeded();
  await levantar.click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible({
    timeout: 30_000,
  });
  await revisarPantalla(page, "comprobante");

  const duros = HALLAZGOS.filter((h) => !SOLO_ANOTAR.has(h.pantalla));
  console.log(`vocabulario: ${HALLAZGOS.length} hallazgos (${duros.length} fuera del estudio)`);
  for (const h of HALLAZGOS) console.log(`  ${h.pantalla} · ${h.tipo} · ${h.detalle}`);
});
