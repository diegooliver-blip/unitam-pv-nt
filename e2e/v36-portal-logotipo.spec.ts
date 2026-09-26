import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readdirSync } from "node:fs";

/* EL PORTAL YA PASA POR `prepararLogotipo`, y esa cadena importa el motor de
 * trazo como `…wasm?url` (convención de Vite). Esbuild no la conoce: aquí se
 * resuelve al MISMO asset que sirve el sitio construido (`.output/public/
 * assets`), así el banco traza con el vtracer real y no con un respaldo. */
const urlDeVite = {
  name: "url-de-vite",
  setup(b: import("esbuild").PluginBuild) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-de-vite" }));
    b.onLoad({ filter: /.*/, namespace: "url-de-vite" }, (a) => {
      const base = path.basename(a.path.replace(/\?url$/, "")).replace(/\.[^.]+$/, "");
      const dir = path.join(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
        ".output/public/assets",
      );
      let hallado = "";
      try {
        hallado = readdirSync(dir).find((f) => f.startsWith(`${base}-`)) ?? "";
      } catch {
        hallado = "";
      }
      return {
        contents: `export default ${JSON.stringify(hallado ? `/assets/${hallado}` : "")};`,
        loader: "js",
      };
    });
  },
};

/* EL PORTAL DEL LOGOTIPO, EN UN NAVEGADOR DE VERDAD.
 *
 * QUÉ DEMUESTRA ESTA PRUEBA. Que del recorte al vector confirmado se llega en
 * TRES TOQUES contados por la propia pantalla, que ninguno viene
 * preseleccionado, que la razón del fondo está escrita antes de decidir, que
 * las advertencias salen con su medida real, que el catálogo de hilos declara
 * su hueco, y que cuando el trazo se queda sin geometría la pantalla ofrece
 * seguir con el recorte plano marcado en vez de cerrarse.
 *
 * POR QUÉ MONTA EL COMPONENTE EN LUGAR DE NAVEGAR A UNA RUTA. El enganche del
 * portal dentro de `AjusteDelBordado.tsx` es de otro agente y todavía no
 * existe. Así que la prueba abre el SITIO YA CONSTRUIDO —con sus tokens, su
 * CSS y sus tipos de letra reales— y monta el portal encima con el banco de
 * `portal/Demostracion.tsx`, empaquetado al vuelo con esbuild. Lo que se prueba
 * es el código del repo, no una copia escrita aquí. El día que el enganche
 * exista, esta prueba se queda igual y se le agrega la de pantalla encima.
 *
 * EL LOGOTIPO ES DIBUJADO, no un archivo: el arte de un cliente no entra al
 * repo, ni siquiera para probar.
 */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function banco(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/components/erp/bordado/portal/Demostracion.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "BANCO",
    target: "es2022",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.join(RAIZ, "src") },
    loader: { ".json": "json" },
    plugins: [urlDeVite],
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

type Opciones = { condicion?: string; posicion?: string | null; ancho?: number };

type Banco = {
  montar: (o: Opciones) => void;
};

async function abrirPortal(page: Page, opciones: Opciones = {}) {
  await page.goto("/logotipo");
  await page.addScriptTag({ content: await banco() });
  await page.evaluate((o) => {
    (window as unknown as { BANCO: Banco }).BANCO.montar(o);
  }, opciones);
  await expect(page.getByTestId("portal-del-logotipo")).toBeVisible();
}

/** Las capturas se guardan en disco, no sólo en el reporte: la evidencia de
 *  esta pantalla es visual y tiene que poder abrirse sin levantar el reporte
 *  HTML. */
async function capturar(page: Page, info: TestInfo, nombre: string, completa = true) {
  const destino = path.join(RAIZ, "test-results/portal", `${nombre}.png`);
  await page.screenshot({ path: destino, fullPage: completa });
  await info.attach(nombre, { path: destino, contentType: "image/png" });
}

const portal = (page: Page) => page.getByTestId("portal-del-logotipo");
const toques = async (page: Page) => Number(await portal(page).getAttribute("data-taps"));

test.describe("El portal del logotipo", () => {
  test("del recorte al vector confirmado en tres toques", async ({ page }, info) => {
    await abrirPortal(page);

    /* PARADA 1 · el recorte ya viene puesto. */
    await expect(page.getByTestId("parada-recorte")).toBeVisible();
    await expect(page.getByTestId("caja-del-recorte")).toBeVisible();
    await expect(page.getByTestId("marca-de-propuesta")).toBeVisible();
    expect(await toques(page)).toBe(0);
    await capturar(page, info, "1-encontre-tu-logo");

    /* TOQUE 1. */
    await page.getByTestId("confirmar-recorte").click();
    await expect(page.getByTestId("parada-fondo")).toBeVisible();
    expect(await toques(page)).toBe(1);

    /* EL FONDO YA VIENE QUITADO. No por lo que calculó nadie: es la política
     * del mostrador. El estado inicial es «sin fondo» SIEMPRE, y el botón
     * visible del otro lado dice «Bordar con fondo». */
    await expect(page.getByTestId("parada-fondo")).toHaveAttribute("data-estado", "quitado");
    await expect(page.getByTestId("accion-fondo-conservado")).toHaveText(/Bordar con fondo/);

    /* LA RAZÓN ESTÁ ESCRITA ANTES DE DECIDIR, y con el porcentaje que la
     * sostiene: sin eso es una preferencia, no una propuesta. */
    const razon = await page.getByTestId("razon-del-fondo").innerText();
    expect(razon).toMatch(/conviene quitar el fondo|podría convenir dejar/);
    expect(razon).toMatch(/\d+\s?%/);
    await expect(page.getByTestId("version-conservado")).toBeVisible();
    await expect(page.getByTestId("version-quitado")).toBeVisible();
    await capturar(page, info, "2-el-arte-llega-sin-fondo");

    /* TOQUE 2. */
    await page.getByTestId("elegir-fondo-quitado").click();
    expect(await toques(page)).toBe(2);

    /* EL VECTOR LLEGA DETRÁS, sin bloquear: mientras traza, el comparador
     * sigue en pantalla. */
    await expect(page.getByTestId("portal-antes-y-despues")).toBeVisible();
    await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 30_000 });

    const lienzo = page.getByTestId("lienzo-del-vector");
    const anchoMm = Number(await lienzo.getAttribute("data-ancho-mm"));
    const altoMm = Number(await lienzo.getAttribute("data-alto-mm"));
    expect(anchoMm).toBeGreaterThan(0);
    expect(altoMm).toBeGreaterThan(0);
    await expect(page.getByTestId("regla-horizontal")).toBeVisible();
    await expect(page.getByTestId("regla-vertical")).toBeVisible();
    await expect(page.getByTestId("cifra-colores")).toBeVisible();
    await expect(page.getByTestId("cifra-nodos")).toBeVisible();

    /* EL SELLO NO DICE «FIEL» POR OMISIÓN: mientras mide, dice que está
     * midiendo, y sólo cuando la compuerta corre escribe su veredicto. */
    const sello = page.getByTestId("sello-fidelidad");
    await expect(sello).toBeVisible();
    await expect(sello).not.toHaveAttribute("data-veredicto", "midiendo", { timeout: 30_000 });
    expect(["fiel", "revisar", "descartado", "no-aplica"]).toContain(
      await sello.getAttribute("data-veredicto"),
    );

    await capturar(page, info, "3-asi-queda-limpio");
    /* Y lo mismo sin desplazar: lo que de verdad se ve de pie frente al
     * mostrador es la primera pantalla, no el documento completo. */
    await capturar(page, info, "3b-asi-queda-limpio-sin-bajar", false);

    /* TOQUE 3. */
    await page.getByTestId("confirmar-vector").click();
    expect(await toques(page)).toBe(3);

    const salida = await page.evaluate(
      () =>
        (
          window as unknown as {
            SALIDA_DEL_PORTAL?: {
              svg: string | null;
              anchoMm: number | null;
              marca: string | null;
              toques: number;
              vector: {
                nodos: number;
                capas: unknown[];
                advertencias: unknown[];
                lienzo: { maxAnchoMm: number | null };
              } | null;
              fondo: {
                decision: string;
                propuesta: string;
                razon: string;
                siguioPropuesta: boolean;
              };
            };
          }
        ).SALIDA_DEL_PORTAL,
    );
    expect(salida).toBeTruthy();
    expect(salida!.toques).toBe(3);
    expect(salida!.marca).toBeNull();
    expect(salida!.svg).toContain("<svg");
    expect(salida!.svg).toContain("mm");
    expect(salida!.anchoMm).toBeCloseTo(anchoMm, 1);
    /* LA DECISIÓN DE FONDO VIAJA COMPLETA: qué se decidió, qué se proponía, por
     * qué, y si una siguió a la otra. Eso es lo que se imprime. */
    expect(salida!.fondo.decision).toBe("quitado");
    expect(salida!.fondo.razon.length).toBeGreaterThan(20);
    expect(typeof salida!.fondo.siguioPropuesta).toBe("boolean");

    /* CAMBIÓ DE FORMA, NO DE INTENCIÓN (2026-09-24). La salida llevaba sólo el
     * SVG y su medida; ahora lleva TAMBIÉN el vector completo que esta pantalla
     * ya había calculado —nodos, capas, lienzo, advertencias—, porque sin eso
     * el paquete para Diseño no se puede armar. Lo que se afirma aquí es que no
     * viaja una cáscara: las capas son las mismas que la persona vio en el mapa
     * de hilos, y el lienzo es el que la regla midió. */
    expect(salida!.vector).toBeTruthy();
    expect(salida!.vector!.nodos).toBeGreaterThan(0);
    expect(salida!.vector!.capas.length).toBeGreaterThan(0);
    expect(Array.isArray(salida!.vector!.advertencias)).toBe(true);
    expect(salida!.vector!.lienzo).toBeTruthy();
  });

  /* CAMBIÓ DE INTENCIÓN, NO SÓLO DE FORMA (2026-09-23). Esta prueba afirmaba
   * que la parada del fondo llegaba con las dos caras sin marcar. Ya no: por
   * decisión de producto el fondo se quita por omisión, así que el arte LLEGA
   * sin fondo. Lo que se sigue exigiendo —y es lo que vale de la prueba— es que
   * el estado por omisión no se disfrace de decisión tomada: `data-elegida`
   * sigue en «no» en las dos caras hasta que alguien toque, y nada se traza
   * hasta entonces. */
  test("el arte llega sin fondo, y eso no cuenta como decisión tomada", async ({ page }) => {
    await abrirPortal(page);
    await expect(page.getByTestId("parada-recorte")).toBeVisible();

    /* Antes del primer toque no hay vector: el sistema calculó las dos
     * versiones y no trazó ninguna. */
    expect(await toques(page)).toBe(0);
    await expect(page.getByTestId("parada-fondo")).toHaveCount(0);
    await expect(page.getByTestId("parada-vector")).toHaveCount(0);

    await page.getByTestId("confirmar-recorte").click();

    /* NADIE HA ELEGIDO NADA: cero toques sobre el fondo. */
    for (const cual of ["conservado", "quitado"]) {
      await expect(page.getByTestId(`elegir-fondo-${cual}`)).toHaveAttribute("data-elegida", "no");
    }
    /* Y SIN EMBARGO EL ARTE YA VA SIN FONDO: es lo que se borda si nadie toca
     * nada, y la pantalla lo enseña puesto en vez de esconderlo. */
    await expect(page.getByTestId("elegir-fondo-quitado")).toHaveAttribute("data-estado", "si");
    await expect(page.getByTestId("elegir-fondo-conservado")).toHaveAttribute("data-estado", "no");
    await expect(page.getByTestId("parada-vector")).toHaveCount(0);

    /* La propuesta sigue marcada como propuesta, no como elegida. */
    await expect(page.getByText("Propuesta", { exact: true }).first()).toBeVisible();
  });

  /* EL CASO QUE PONE A PRUEBA LA DECISIÓN. Con el arte a sangre el sistema
   * propone DEJAR el fondo —no encontró fondo que separar— y el arte llega
   * igual sin fondo: la propuesta ya no elige el estado inicial. Lo que la
   * propuesta sí hace es avisar, en palabras, por qué aquí podría convenir
   * dejarlo; y un toque lo regresa. */
  test("aunque el sistema proponga dejarlo, el arte llega sin fondo y un toque lo regresa", async ({
    page,
  }, info) => {
    await abrirPortal(page, { condicion: "a-sangre" });
    await page.getByTestId("confirmar-recorte").click();

    const razon = page.getByTestId("razon-del-fondo");
    await expect(razon).toHaveAttribute("data-propuesta", "dejar");
    await expect(razon).toContainText("podría convenir dejar el fondo");
    await expect(page.getByTestId("parada-fondo")).toHaveAttribute("data-estado", "quitado");
    await expect(page.getByTestId("elegir-fondo-quitado")).toHaveAttribute("data-estado", "si");
    await expect(page.getByTestId("elegir-fondo-quitado")).toHaveAttribute("data-elegida", "no");
    await capturar(page, info, "6-propone-dejarlo-y-llega-sin-fondo");

    /* UN TOQUE LO REGRESA. */
    await expect(page.getByTestId("accion-fondo-conservado")).toHaveText(/Bordar con fondo/);
    await page.getByTestId("elegir-fondo-conservado").click();
    expect(await toques(page)).toBe(2);

    /* Y lo que viaja es lo que se tocó. */
    await Promise.race([
      page.getByTestId("confirmar-vector").waitFor({ state: "visible", timeout: 60_000 }),
      page.getByTestId("seguir-sin-vectorizar").waitFor({ state: "visible", timeout: 60_000 }),
    ]);
    const escape = await page.getByTestId("seguir-sin-vectorizar").count();
    await page.getByTestId(escape ? "seguir-sin-vectorizar" : "confirmar-vector").click();
    await capturar(page, info, "7-con-el-fondo-de-vuelta");

    const salida = await page.evaluate(
      () =>
        (
          window as unknown as {
            SALIDA_DEL_PORTAL?: { fondo: { decision: string; siguioPropuesta: boolean } };
          }
        ).SALIDA_DEL_PORTAL,
    );
    expect(salida!.fondo.decision).toBe("conservado");
    /* La decisión coincidió con la propuesta, y así se imprime. */
    expect(salida!.fondo.siguioPropuesta).toBe(true);
    /* Nadie corrigió nada: el fondo quedó como el sistema lo proponía. */
    await expect(page.getByTestId("correccion-con-fondo")).toHaveCount(0);
  });

  test("los hilos declaran su hueco y resaltan la capa que se toca", async ({ page }, info) => {
    await abrirPortal(page);
    await page.getByTestId("confirmar-recorte").click();
    await page.getByTestId("elegir-fondo-quitado").click();
    await expect(page.getByTestId("parada-hilos")).toBeVisible({ timeout: 30_000 });

    const capas = page.getByTestId("mapa-de-capas").locator("li");
    expect(await capas.count()).toBeGreaterThanOrEqual(2);

    /* EL HUECO DECLARADO: los hilos del catálogo real no traen color medible,
     * así que no hay sugerencia, y la pantalla lo dice con todas sus letras. */
    await expect(page.getByTestId("aviso-catalogo-sin-color")).toBeVisible();
    await expect(page.getByTestId("sin-hilo-color-1")).toBeVisible();

    const vector = page.getByTestId("vector-en-el-lienzo");
    const antes = await vector.getAttribute("src");
    await page.getByTestId("capa-color-1").click();
    await expect(page.getByTestId("capa-color-1")).toHaveAttribute("data-activa", "si");
    const despues = await vector.getAttribute("src");
    expect(despues).not.toBe(antes);
    /* Resaltar es APAGAR LAS OTRAS sobre el mismo SVG que se entrega: si
     * apareciera geometría nueva, la pantalla estaría dibujando algo que el
     * archivo no tiene. */
    expect(decodeURIComponent(despues!)).toContain('opacity="0.12"');

    await capturar(page, info, "4-estos-son-los-hilos");
  });

  test("las advertencias salen con su medida real", async ({ page }) => {
    await abrirPortal(page);
    await page.getByTestId("confirmar-recorte").click();
    await page.getByTestId("elegir-fondo-quitado").click();
    await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 30_000 });

    const lista = page.getByTestId("advertencias");
    await expect(lista).toBeVisible();
    const renglones = lista.locator("li");
    const cuantas = await renglones.count();
    expect(cuantas).toBeGreaterThan(0);

    /* Al menos una tiene que traer su número en milímetros: una advertencia sin
     * medida no se puede discutir con el cliente. */
    const textos = await renglones.allInnerTexts();
    expect(textos.some((t) => /\d+[.,]\d+ mm/.test(t))).toBe(true);

    /* Y la que declara el hueco del catálogo de hilos tiene que estar: es el
     * mismo hueco que enseña el mapa de capas, dicho donde se decide. */
    await expect(page.getByTestId("advertencia-hilos-sin-color")).toBeVisible();
  });

  test("la medida sin validar se dice en pantalla", async ({ page }) => {
    /* Sin clave de posición el lienzo es el de omisión, y eso NO se calla. */
    await abrirPortal(page, { posicion: null });
    await page.getByTestId("confirmar-recorte").click();
    await page.getByTestId("elegir-fondo-quitado").click();
    await expect(page.getByTestId("parada-vector")).toBeVisible({ timeout: 30_000 });

    await expect(page.getByTestId("lienzo-sin-validar")).toBeVisible();
    await expect(page.getByTestId("advertencia-medida-no-validada")).toBeVisible();
    await expect(page.getByTestId("motivo-de-la-medida")).toContainText("no está calibrada");
  });

  test("ruta de escape: si el trazo se queda sin geometría, se sigue marcado", async ({
    page,
  }, info) => {
    /* La condición es real, no simulada: el arte está en una esquina, el
     * recorte se arrastra a la parte vacía de la hoja y se pide «sin fondo».
     * Ahí el trazo no encuentra una sola forma y `compilarVector` devuelve el
     * motivo. Nada de esto está falseado en el banco. */
    await abrirPortal(page, { condicion: "en-una-esquina" });

    const caja = page.getByTestId("caja-del-recorte");
    const r = (await caja.boundingBox())!;
    const marco = (await page.getByTestId("foto-original").boundingBox())!;
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.mouse.move(marco.x + marco.width - 10, marco.y + marco.height - 10, { steps: 12 });
    await page.mouse.up();

    await page.getByTestId("confirmar-recorte").click();
    await page.getByTestId("elegir-fondo-quitado").click();

    await expect(page.getByTestId("sin-vectorizar")).toBeVisible({ timeout: 30_000 });
    await capturar(page, info, "5-ruta-de-escape");

    await page.getByTestId("seguir-sin-vectorizar").click();
    await expect(portal(page)).toHaveAttribute("data-marca", "sin-vectorizar");
    await expect(page.getByTestId("marca-sin-vectorizar")).toBeVisible();

    const salida = await page.evaluate(
      () =>
        (
          window as unknown as {
            SALIDA_DEL_PORTAL?: {
              marca: string | null;
              svg: string | null;
              vector: unknown | null;
            };
          }
        ).SALIDA_DEL_PORTAL,
    );
    expect(salida!.marca).toBe("sin-vectorizar");
    expect(salida!.svg).toBeNull();
    /* POR LA RUTA DE ESCAPE NO HAY VECTOR, Y SE DICE CON `null`. Quien reciba
     * esto distingue «no se vectorizó» de «se vectorizó y salió vacío» por la
     * marca: aquí van juntos `marca === "sin-vectorizar"` y `vector === null`,
     * y ésa es la única combinación en la que el vector falta. */
    expect(salida!.vector).toBeNull();

    /* Y el movimiento del recorte quedó anotado como corrección: es el dato con
     * el que se mide cuánto acierta la detección. */
    await expect(page.getByTestId("correccion-recorte")).toBeVisible();
  });

  test("todo lo que se toca mide 44 px o más", async ({ page }) => {
    await abrirPortal(page);

    const medir = async () =>
      page.evaluate(() => {
        const caja = document.getElementById("banco-del-portal");
        if (!caja) return [];
        return [...caja.querySelectorAll("button, input, [role=button]")]
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              que: el.getAttribute("data-testid") ?? el.tagName,
              alto: Math.round(r.height),
              ancho: Math.round(r.width),
            };
          })
          .filter((m) => m.alto > 0);
      });

    const chicos = (m: { alto: number; ancho: number }[]) =>
      m.filter((x) => x.alto < 44 || x.ancho < 44);

    expect(chicos(await medir())).toEqual([]);

    await page.getByTestId("confirmar-recorte").click();
    await expect(page.getByTestId("parada-fondo")).toBeVisible();
    expect(chicos(await medir())).toEqual([]);

    await page.getByTestId("elegir-fondo-quitado").click();
    await expect(page.getByTestId("parada-hilos")).toBeVisible({ timeout: 30_000 });
    expect(chicos(await medir())).toEqual([]);
  });

  /* ── EL PORTAL SE COMPONE POR EL ANCHO QUE TIENE, NO POR EL DE LA PANTALLA ──
   *
   * Esta prueba mide PÍXELES, no clases. El defecto que cierra no se veía en
   * ninguna aserción de contenido: la pantalla decía todo lo que tenía que
   * decir y respondía a todos los clics; lo único que estaba mal era el ancho.
   * Con la rejilla partida por `lg:` —media consulta de VIEWPORT— dentro de la
   * hoja del pedido (516 px), al recorte le quedaban 176 px reales: ahí no se
   * arrastra la esquina de una caja con el dedo. El viewport del iPad mide
   * 1 080 px en las dos composiciones, así que encoger la ventana no reproduce
   * nada: hay que darle al portal una caja estrecha, que es lo que hace
   * `ancho`. */
  test("en una hoja estrecha el recorte se queda con el ancho, no con 176 px", async ({
    page,
  }, info) => {
    const HOJA = 516; // lo que da la hoja del pedido en la tablet de mostrador

    await abrirPortal(page, { ancho: HOJA });
    expect(await page.getByTestId("portal-del-logotipo").evaluate((e) => e.clientWidth)).toBe(HOJA);

    /* La rejilla se apila: una sola columna, aunque el viewport sea de 1 080. */
    const columnas = await page
      .getByTestId("portal-composicion")
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
    expect(columnas).toBe(1);

    const anchoDe = async (id: string) =>
      Math.round((await page.getByTestId(id).boundingBox())!.width);

    /* LA CIFRA DEL DEFECTO. 176 px era el ancho con el que se pedía decidir el
     * recorte; con la rejilla apilada la decisión se queda con la hoja entera
     * menos su propio marco. Se compara contra 400 y no contra 177 a propósito:
     * lo que hay que garantizar es que se pueda TOCAR, no que el número haya
     * cambiado. Medido el 2026-09-23: 516 px en la hoja estrecha (eran 176) y
     * 640 px suelto en 980. */
    const recorte = await anchoDe("parada-recorte");
    expect(recorte).toBeGreaterThan(400);
    expect(recorte).toBeLessThanOrEqual(HOJA);

    /* Y el comparador cae debajo, entero: no se queda en la rebanada de 320. */
    const comparador = await anchoDe("portal-antes-y-despues");
    expect(comparador).toBeGreaterThan(400);
    await capturar(page, info, "8-hoja-estrecha-apilada");

    /* SUELTO, EN CAMBIO, SÍ SE PARTE EN DOS. Si no, la solución sería «apilar
     * siempre», que no es medir el contenedor: es rendirse. */
    await abrirPortal(page, { ancho: 980 });
    const dos = await page
      .getByTestId("portal-composicion")
      .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
    expect(dos).toBe(2);
    expect(await anchoDe("parada-recorte")).toBeGreaterThan(400);
  });

  test("el comparador está a la mano desde la primera parada", async ({ page }) => {
    await abrirPortal(page);
    await expect(page.getByTestId("portal-antes-y-despues")).toBeVisible();
    await expect(page.getByTestId("comparador-antes")).toBeVisible();

    await page.getByTestId("confirmar-recorte").click();
    await expect(page.getByTestId("comparador-despues")).toBeVisible();

    const tirador = page.getByTestId("tirador-comparador");
    await tirador.fill("20");
    await expect(tirador).toHaveValue("20");
  });
});
