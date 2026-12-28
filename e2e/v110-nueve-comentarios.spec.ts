import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  abrirTalla,
  alCarrito,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito,
  ubicarElTexto,
  pasarTuLogo,
} from "./entrar";

/* v110 · LOS NUEVE COMENTARIOS DEL 9-DIC-2026, a 1536×730, contra un build ya
 * levantado:
 *   SOLO=v110-nueve REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * Un `test` por punto, independientes. Capturas en `V110_DIR`. */
const DIR = process.env["V110_DIR"] ?? "test-results/v110";
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const cap = (page: Page, nombre: string) => page.screenshot({ path: `${DIR}/${nombre}.png` });

test.beforeEach(async ({ page }) => {
  test.setTimeout(100_000);
  await cruzarElMarcado(page);
});

async function subirPng(page: Page, color: string) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: "logo-laptop.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

const enElEstudio = (page: Page) =>
  expect(page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]')).toContainText(
    "Estudio de bordado",
  );

/** Cliente nuevo → `sku` al carrito → estudio con un PNG subido y [Usar]. */
async function alEstudio(page: Page, sku = "CACSML0A2203C", piezas = 2, color = "#1f4fbf") {
  await clienteNuevo(page, "CLIENTE V110");
  await alCarrito(page, sku, piezas);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /./);
  await subirPng(page, color);
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await enElEstudio(page);
}

const borrador = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("unitam:borrador") ?? "null"));

/** Toca el punto libre de `parte` y deja el menú abierto. */
async function abrirMenuDelPunto(page: Page, parte: string) {
  const punto = page.locator(`button[data-punto-parte="${parte}"]`).first();
  await expect(punto).toBeVisible({ timeout: 15_000 });
  await punto.click();
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  return menu;
}

test("1 · catálogo: color exacto y tela del ERP en cada tarjeta, sin desbordes", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE V110");
  await expect(page.getByTestId("color-y-tela").first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  await cap(page, "01-catalogo-rejilla");
  const m = await page.evaluate(() => {
    const tarjetas = [...document.querySelectorAll<HTMLElement>("ul.grid > li")];
    let conColor = 0;
    let conTela = 0;
    let fuera = 0;
    let cortadas = 0;
    let encimaDelPrecio = 0;
    const ejemplos: string[] = [];
    for (const li of tarjetas) {
      const ct = li.querySelector<HTMLElement>('[data-testid="color-y-tela"]');
      if (!ct) continue;
      const c = ct.querySelector<HTMLElement>('[data-testid="color-exacto"]');
      const t = ct.querySelector<HTMLElement>('[data-testid="tela-exacta"]');
      if (c) conColor++;
      if (t) conTela++;
      const L = li.getBoundingClientRect();
      const R = ct.getBoundingClientRect();
      if (
        R.left < L.left - 1 ||
        R.right > L.right + 1 ||
        R.top < L.top - 1 ||
        R.bottom > L.bottom + 1
      )
        fuera++;
      const corta = [ct, c, t].some(
        (e) => e && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1),
      );
      if (corta) {
        cortadas++;
        if (ejemplos.length < 4) ejemplos.push(`${c?.textContent ?? ""} | ${t?.textContent ?? ""}`);
      }
      const pie = li.querySelector<HTMLElement>(".prendas-tarjeta__pie");
      if (pie) {
        const P = pie.getBoundingClientRect();
        if (R.bottom > P.top + 1 && R.top < P.bottom - 1) encimaDelPrecio++;
      }
    }
    return {
      tarjetas: tarjetas.length,
      conColor,
      conTela,
      fuera,
      cortadas,
      encimaDelPrecio,
      ejemplos,
      desbordaDeLado: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  console.log("V110-1 CATALOGO", JSON.stringify(m));
  /* 2 · el aviso NO va en la rejilla. */
  await expect(page.getByTestId("aviso-colores-pueden-variar")).toHaveCount(0);
  expect(m.conColor).toBeGreaterThan(0);
  expect(m.conTela).toBeGreaterThan(0);
  expect(m.fuera).toBe(0);
  expect(m.encimaDelPrecio).toBe(0);
  expect(m.desbordaDeLado).toBe(false);
});

test("2 · prenda abierta: «Los colores pueden variar…» al pie de la foto, no en la rejilla", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE V110");
  await expect(page.locator("ul.grid > li button").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("aviso-colores-pueden-variar")).toHaveCount(0);
  await expect(page.locator("ul.grid")).not.toContainText("Los colores pueden variar");
  await page.waitForTimeout(900);
  /* Una PRENDA real (tarjeta con color y tela), no la tarjeta de digitalización. */
  const prenda = page
    .locator("ul.grid > li")
    .filter({ has: page.getByTestId("color-y-tela") })
    .first();
  console.log("V110-2 PRENDA", (await prenda.innerText()).replace(/\s+/g, " ").slice(0, 90));
  await prenda.locator("button").first().click();
  const aviso = page.getByTestId("aviso-colores-pueden-variar");
  await expect(aviso).toBeVisible();
  await expect(aviso).toHaveText("Los colores pueden variar. Pregunta con el equipo.");
  await page.waitForTimeout(900);
  await cap(page, "02-prenda-abierta-aviso-de-color");
  const r = await aviso.evaluate((e) => {
    const b = e.getBoundingClientRect();
    const c = getComputedStyle(e);
    return {
      top: Math.round(b.top),
      bottom: Math.round(b.bottom),
      alto: innerHeight,
      letra: c.fontSize,
      cortado: e.scrollWidth > e.clientWidth + 1,
    };
  });
  console.log("V110-2 AVISO", JSON.stringify(r));
  expect(r.bottom).toBeLessThanOrEqual(r.alto);
});

const NUEVE = [
  "CACSML0A2203C",
  "CACSML0A2238C",
  "CACSMC0A2979C",
  "PLCSTPCJ6341C",
  "PLCSTPCJ6301C",
  "CAVSML0F4301C",
  "PLCSTPCJ6316C",
  "BAISMC0C4210U",
  "PLCSCCHD1010C",
];

/* TARJETAS COMPACTAS + RESUMEN FIJO (Diego, 2026-12-14; sustituye la tabla del
 * 9-dic): cada prenda plegada mide ≤ 130 px, se ven al menos 4 enteras a
 * 1536×730, las 9 caben en ≤ 2 pantallas de desplazamiento, nada se sale de
 * lado y el resumen (total y «Pagar ahora») queda siempre a la vista. */
test("3 · carrito: 9 prendas en tarjetas compactas, sin scroll de lado, resumen a la vista; «Más opciones» y cantidades", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE V110");
  for (const sku of NUEVE) await alCarrito(page, sku, 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  await expect(hoja.getByTestId("carrito-partida")).toHaveCount(9);
  await page.waitForTimeout(900);
  await cap(page, "03-carrito-nueve-prendas");
  const medir = () =>
    hoja.evaluate((h) => {
      const cuerpo = h.querySelector<HTMLElement>(".carrito-tabla__cuerpo")!;
      const filas = [...h.querySelectorAll<HTMLElement>('[data-testid="carrito-partida"]')];
      const C = cuerpo.getBoundingClientRect();
      return {
        anchoHoja: Math.round(h.getBoundingClientRect().width),
        altoHoja: Math.round(h.getBoundingClientRect().height),
        scrollWidth: cuerpo.scrollWidth,
        clientWidth: cuerpo.clientWidth,
        scrollHeight: cuerpo.scrollHeight,
        clientHeight: cuerpo.clientHeight,
        altoFila: Math.round(filas[0]!.getBoundingClientRect().height),
        altoFilaMax: Math.round(Math.max(...filas.map((f) => f.getBoundingClientRect().height))),
        /* El nombre va en UNA línea con elipsis: cortado sólo vale con `title`. */
        cortadas: [
          ...h.querySelectorAll<HTMLElement>(".carrito-fila__nombre, .carrito-fila__datos"),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.title !== (e.textContent ?? ""))
          .map((e) => (e.textContent ?? "").slice(0, 40)),
        letraMinima: Math.min(
          ...[
            ...h.querySelectorAll<HTMLElement>(
              ".carrito-fila p, .carrito-fila span, .carrito-fila button",
            ),
          ]
            .filter((e) => e.getClientRects().length > 0 && (e.textContent ?? "").trim() !== "")
            .map((e) => parseFloat(getComputedStyle(e).fontSize)),
        ),
        resumen: (() => {
          const r = h.querySelector<HTMLElement>(".carrito-pie")!.getBoundingClientRect();
          const b = h
            .querySelector<HTMLElement>(
              '[data-testid="pagar-ahora"], [data-testid="personalizar-el-bordado"]',
            )
            ?.getBoundingClientRect();
          return {
            izquierda: Math.round(r.left),
            derecha: Math.round(r.right),
            botonAbajo: b ? Math.round(b.bottom) : null,
          };
        })(),
        ventana: { ancho: innerWidth, alto: innerHeight },
        anchoPrenda: Math.round(
          h.querySelector<HTMLElement>(".carrito-fila__nombre")!.getBoundingClientRect().width,
        ),
        filasALaVista: filas.filter((f) => {
          const b = f.getBoundingClientRect();
          return b.top >= C.top - 1 && b.bottom <= C.bottom + 1;
        }).length,
        paginaDeLado: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
  const m = await medir();
  console.log("V110-3 CARRITO", JSON.stringify(m));
  const total = hoja.locator(".carrito-pie__total");
  const antes = (await total.innerText()).replace(/\s+/g, " ");

  /* «Más opciones» de una prenda. */
  await hoja.getByTestId("carrito-mas-opciones").first().click();
  await expect(hoja.getByTestId("editor-partida").first()).toBeVisible();
  await page.waitForTimeout(600);
  await cap(page, "03-carrito-chevron-abierto");
  await hoja
    .getByRole("button", { name: /^Una pieza más de la talla/ })
    .first()
    .click();
  await expect
    .poll(async () => (await total.innerText()).replace(/\s+/g, " "), { timeout: 5000 })
    .not.toBe(antes);
  const mas = (await total.innerText()).replace(/\s+/g, " ");
  await hoja
    .getByRole("button", { name: /^Una pieza menos de la talla/ })
    .first()
    .click();
  await expect
    .poll(async () => (await total.innerText()).replace(/\s+/g, " "), { timeout: 5000 })
    .toBe(antes);
  console.log("V110-3 TOTAL", JSON.stringify({ antes, mas }));

  expect(m.anchoHoja).toBeLessThanOrEqual(m.ventana.ancho);
  expect(m.cortadas, "lo que se corta lleva el texto completo en `title`").toEqual([]);
  expect(m.altoFilaMax, "tarjeta plegada compacta").toBeLessThanOrEqual(130);
  expect(m.letraMinima, "nada debajo de 12 px").toBeGreaterThanOrEqual(12);
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth + 1);
  expect(m.paginaDeLado).toBe(false);
  expect(m.filasALaVista, "al menos 4 prendas enteras a la vista").toBeGreaterThanOrEqual(4);
  expect(m.scrollHeight, "las 9 prendas en ≤ 2 pantallas de desplazamiento").toBeLessThanOrEqual(
    m.clientHeight * 2,
  );
  /* El resumen no se va con el desplazamiento: entero dentro de la ventana. */
  expect(m.resumen.derecha).toBeLessThanOrEqual(m.ventana.ancho);
  expect(m.resumen.izquierda).toBeGreaterThan(0);
  expect(m.resumen.botonAbajo, "el botón del resumen a la vista").not.toBeNull();
  expect(m.resumen.botonAbajo!).toBeLessThanOrEqual(m.ventana.alto);
});

test("4 · aviso de hilo contra prenda: logotipo negro subido sobre prenda negra", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE V110");
  /* Una prenda NEGRA por el camino de la pantalla: el buscador. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("camisa negro");
  await page.waitForTimeout(1500);
  const colores = await page
    .getByTestId("color-exacto")
    .evaluateAll((bs) => bs.slice(0, 8).map((b) => b.textContent));
  console.log("V110-4 COLORES DE «camisa negro»", JSON.stringify(colores));
  const negra = page
    .locator("ul.grid > li")
    .filter({ has: page.getByTestId("color-exacto").filter({ hasText: /NEGRO/i }) })
    .first();
  await negra.locator("button").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.getByTestId("agregar-al-pedido").click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  await page.waitForTimeout(800);
  const b0 = await borrador(page);
  console.log(
    "V110-4 PRENDA",
    JSON.stringify(b0.partidas.map((p: { modelo: string; color: string }) => [p.modelo, p.color])),
  );
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /./);
  await subirPng(page, "#000000");
  await cap(page, "04-tarjeta-logotipo-negro");
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await enElEstudio(page);
  const menu = await abrirMenuDelPunto(page, "Pecho izquierdo");
  await menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  await page.waitForTimeout(800);
  const hilos = async () => {
    const b = await borrador(page);
    return b.partidas.flatMap((p: { renglones: { elecciones: Record<string, any> }[] }) =>
      p.renglones.flatMap((r) =>
        Object.entries(r.elecciones).map(([k, e]) => ({
          posicion: k,
          logo: e.logo ?? null,
          conMapa: e.mapaHilos != null,
          areas: (e.mapaHilos?.areas ?? []).map((a: any) => ({
            hiloClave: a.hiloClave ?? null,
            hiloNombre: a.hiloNombre ?? null,
            poblacion: a.poblacion,
          })),
        })),
      ),
    );
  };
  console.log("V110-4 HILOS EN POSICIÓN", JSON.stringify(await hilos()));
  await cap(page, "04-estudio-posicion-sin-o-con-aviso");
  /* El aviso vive en «Tamaño y ajustes» (paso 4). */
  await page.getByTestId("continuar-posiciones").click();
  await page.waitForTimeout(2500);
  console.log("V110-4 HILOS EN TAMAÑO", JSON.stringify(await hilos()));
  await cap(page, "04-estudio-tamano-aviso-de-hilo");
  const aviso = page.getByTestId("aviso-hilo-contra-prenda");
  console.log("V110-4 AVISO A LA VISTA", await aviso.count());
  await expect(aviso).toBeVisible({ timeout: 8000 });
  console.log("V110-4 AVISO", await aviso.innerText());
});

/** Estudio con el logotipo en el pecho derecho y la ventana «¿Qué lleva?» en
 *  Texto con la clave LG006A: deja «¿Dónde va el texto?» en pantalla. */
async function hastaDondeVaElTexto(page: Page) {
  await alEstudio(page);
  const menu = await abrirMenuDelPunto(page, "Pecho derecho");
  await menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  await page.removeLocatorHandler(
    page.locator('[data-testid="que-va-en-la-posicion"][data-pendiente="si"]'),
  );
  const subir = page.getByTestId("subir-nuevo-bordado");
  await expect(subir).toContainText(/Subir LOGOTIPO o TEXTO/i);
  await subir.click();
  await expect(page.getByTestId("ventana-subir-nuevo-bordado")).toBeVisible();
  await page.getByTestId("que-va-texto").click();
  await expect(page.getByTestId("texto-en-el-estudio")).toBeVisible();
  await page.getByTestId("clave-texto-LG006A").click();
  await expect(page.getByTestId("ubicar-texto")).toBeVisible();
}

test("5 · «Subir LOGOTIPO o TEXTO» → Texto → «¿Dónde va el texto?» con fantasma", async ({
  page,
}) => {
  /* La medida de abajo (`m.bottom <= 730`) es de la PC de mostrador: la pantalla
   * se fija aquí para que no dependa del proyecto (el iPad mide 1080×810). */
  await page.setViewportSize({ width: 1536, height: 730 });
  await hastaDondeVaElTexto(page);
  const panel = page.getByTestId("ubicar-texto");
  await expect(panel).toHaveAttribute("data-estado", "lugar");
  await expect(page.getByTestId("texto-renglon-1")).toHaveCount(0);
  await page.waitForTimeout(700);
  await cap(page, "05-donde-va-el-texto");
  const m = await panel.evaluate((p) => {
    const r = p.getBoundingClientRect();
    /* EL PANEL («Tamaño y ajustes», paso-4) no debe necesitar scroll. La página
     * del estudio (`.armazon__momento`) tiene su propio scroll desde antes de
     * esta pregunta (el escenario mide más que la ventana a 730 px): se reporta
     * aparte en `scrollDeLaPagina`, no es del panel. */
    const hoja = p.closest<HTMLElement>('[data-testid="paso-4"]');
    let e: HTMLElement | null = p;
    let conScroll: string | null = null;
    while (e && e !== document.body) {
      const c = getComputedStyle(e);
      if (/auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 1) {
        conScroll = `${e.className.toString().slice(0, 50)} ${e.scrollHeight}>${e.clientHeight}`;
        break;
      }
      if (e === hoja) break;
      e = e.parentElement;
    }
    const pagina = document.querySelector<HTMLElement>(".armazon__momento");
    return {
      enLaHoja: !!hoja,
      scrollDeLaPagina: pagina
        ? `${pagina.scrollHeight}>${pagina.clientHeight} corrido ${Math.round(pagina.scrollTop)}`
        : null,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      alto: innerHeight,
      conScroll,
      lugares: [...p.querySelectorAll('[data-testid="ubicar-texto-lugar"]')].map(
        (b) => `${b.getAttribute("data-lado")}:${(b.textContent ?? "").trim().slice(0, 40)}`,
      ),
      masLugares: !!p.querySelector('[data-testid="ubicar-texto-mas-lugares"]'),
    };
  });
  console.log("V110-5 PREGUNTA", JSON.stringify(m));
  const derecho = page.locator('[data-testid="ubicar-texto-lugar"][data-lado="derecho"]:enabled');
  await derecho.first().click();
  await page.waitForTimeout(700);
  console.log("V110-5 ESTADO TRAS PECHO DERECHO", await panel.getAttribute("data-estado"));
  console.log("V110-5 FANTASMAS", await page.getByTestId("fantasma-del-texto").count());
  await cap(page, "05-pecho-derecho-arriba-o-abajo-fantasma");
  /* Las DOS cajas candidatas, del tamaño real del texto; nunca una banda. */
  const medirFantasmas = () =>
    page.evaluate(() => {
      const logo = document.querySelector<HTMLElement>("button.prenda-marca");
      const L = logo?.getBoundingClientRect();
      return {
        logo: L
          ? { top: Math.round(L.top), bottom: Math.round(L.bottom), ancho: Math.round(L.width) }
          : null,
        cajas: [...document.querySelectorAll<HTMLElement>(".dvt-fantasma")].map((f) => {
          const r = f.getBoundingClientRect();
          const e = f.querySelector<HTMLElement>(".dvt-fantasma__eti")?.getBoundingClientRect();
          return {
            lado: f.dataset.lado ?? null,
            estado: f.dataset.estado,
            enfasis: f.dataset.enfasis ?? null,
            opacidad: getComputedStyle(f).opacity,
            ancho: Math.round(r.width),
            alto: Math.round(r.height),
            cy: Math.round(r.top + r.height / 2),
            texto: (f.textContent ?? "").trim(),
            etiquetaAlto: e ? Math.round(e.height) : null,
            etiquetaAncho: e ? Math.round(e.width) : null,
          };
        }),
      };
    });
  await page.getByTestId("ubicar-texto-arriba").hover();
  await page.waitForTimeout(400);
  const fArriba = await medirFantasmas();
  console.log("V110-5 FANTASMA · señalando ARRIBA", JSON.stringify(fArriba));
  await cap(page, "05-fantasma-senalando-arriba");
  await page.getByTestId("ubicar-texto-abajo").hover();
  await page.waitForTimeout(400);
  const fAbajo = await medirFantasmas();
  console.log("V110-5 FANTASMA · señalando ABAJO", JSON.stringify(fAbajo));
  await cap(page, "05-fantasma-senalando-abajo");
  expect(fArriba.cajas.length).toBe(2);
  for (const c of fArriba.cajas) {
    expect(c.texto === "" || c.texto === "Aquí va el texto").toBe(true);
    expect(c.ancho, "la caja es del tamaño del texto, no una banda").toBeLessThan(260);
    expect(c.alto).toBeLessThan(90);
    if (c.etiquetaAlto != null)
      expect(c.etiquetaAlto, "etiqueta chica, sin crecer con la lente").toBeLessThanOrEqual(24);
  }
  expect(fArriba.cajas.find((c) => c.lado === "arriba")?.enfasis).toBe("si");
  expect(fAbajo.cajas.find((c) => c.lado === "abajo")?.enfasis).toBe("si");
  if (fArriba.logo) {
    /* La marca del logotipo (su botón) es más alta que el arte: se compara con su centro. */
    const centro = (fArriba.logo.top + fArriba.logo.bottom) / 2;
    expect(fArriba.cajas.find((c) => c.lado === "arriba")!.cy).toBeLessThan(centro - 20);
    expect(fArriba.cajas.find((c) => c.lado === "abajo")!.cy).toBeGreaterThan(centro + 20);
  }
  /* «Otro lugar» se lee y no queda cortado. */
  const otro = await page.getByTestId("ubicar-texto-otro-lugar").evaluate((b) => {
    const r = b.getBoundingClientRect();
    return { bottom: Math.round(r.bottom), color: getComputedStyle(b).color };
  });
  console.log("V110-5 OTRO LUGAR", JSON.stringify(otro));
  await expect(panel).toHaveAttribute("data-estado", "arriba-o-abajo");
  await expect(page.getByTestId("ubicar-texto-arriba")).toBeVisible();
  await expect(page.getByTestId("ubicar-texto-abajo")).toBeVisible();
  await expect(page.getByTestId("fantasma-del-texto").first()).toBeVisible();
  await page.locator('[data-testid^="ubicar-texto-a"]:enabled').last().click();
  if (await confirmarPosicionPocoUsada(page)) console.log("V110-5 hubo alarma de posición");
  await expect(panel).toHaveAttribute("data-estado", "puesto");
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.waitForTimeout(900);
  await cap(page, "05-texto-escrito");
  expect(m.bottom).toBeLessThanOrEqual(730);
  expect(m.enLaHoja).toBe(true);
  expect(m.conScroll, "el panel «¿Dónde va el texto?» cabe sin scroll").toBeNull();
});

test("6 · hilo del texto: el buscador filtra por nombre y por clave", async ({ page }) => {
  await hastaDondeVaElTexto(page);
  await ubicarElTexto(page, { pecho: "derecho", delLogo: "abajo" });
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  const busca = page.getByTestId("buscar-hilo-1");
  await expect(busca).toBeVisible();
  const pastillas = page.getByTestId("hilo-renglon-1").locator('[role="radio"]');
  const todas = await pastillas.count();
  await busca.scrollIntoViewIfNeeded();
  await busca.fill("rojo");
  await page.waitForTimeout(500);
  const rojos = await pastillas.evaluateAll((bs) =>
    bs.map((b) => ({
      aria: b.getAttribute("aria-label"),
      texto: (b.textContent ?? "").replace(/\s+/g, " ").trim(),
      cortada: (b as HTMLElement).scrollWidth > (b as HTMLElement).clientWidth + 1,
    })),
  );
  console.log("V110-6 TODAS", todas, "ROJO", rojos.length, JSON.stringify(rojos.slice(0, 6)));
  await cap(page, "06-buscar-hilo-rojo");
  expect(rojos.length).toBeGreaterThan(0);
  expect(rojos.length).toBeLessThan(todas);
  /* «rojo» ya no trae NARANJA 1254 ni CAFE 1189 (coincidían por el nombre en
   * inglés de la carta, que la pastilla no enseña). */
  const ajenos = rojos.filter((r) => !/roj/i.test(r.aria ?? ""));
  console.log("V110-6 CON «rojo» SIN DECIR ROJO", JSON.stringify(ajenos.map((r) => r.aria)));
  expect(rojos[0]!.aria ?? "").toMatch(/roj/i);
  /* Sólo lo que la pastilla enseña (clave y nombre del ERP): ningún ajeno. */
  expect(ajenos).toEqual([]);
  expect(rojos.some((r) => r.cortada)).toBe(false);
  const clave = /·\s*(\S+)\s*$/.exec(rojos[0]!.aria ?? "")?.[1] ?? "1018";
  await busca.fill(clave);
  await page.waitForTimeout(500);
  const porClave = await pastillas.evaluateAll((bs) =>
    bs.map((b) => ({
      aria: b.getAttribute("aria-label"),
      texto: (b.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
  console.log("V110-6 CLAVE", clave, JSON.stringify(porClave.slice(0, 6)));
  await cap(page, "06-buscar-hilo-clave");
  expect(porClave.length).toBeGreaterThan(0);
  expect(porClave.length).toBeLessThan(todas);
  expect(porClave.some((p) => (p.aria ?? "").includes(clave))).toBe(true);
  /* Cada pastilla enseña clave y nombre A LA VISTA (no sólo en aria-label). */
  for (const p of porClave) {
    const [nombre, k] = (p.aria ?? "").split(" · ");
    expect(p.texto, `pastilla ${p.aria}`).toContain(k!);
    /* El nombre del ERP ya trae la clave («ROJO 1308»): a la vista va «1308 ROJO». */
    expect(p.texto.toUpperCase(), `pastilla ${p.aria}`).toContain(
      nombre!.replace(k!, "").trim().toUpperCase(),
    );
  }
  await expect(page.getByTestId("hilos-del-cliente-1")).toHaveCount(0);
  await pastillas.first().click();
  await expect(pastillas.first()).toHaveAttribute("aria-checked", "true");
});

test("7 · personalizar por grupos: separar 3 de 10; resumen en el carrito y en el cierre", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await alEstudio(page, "CACSML0A2203C", 10);
  /* 2026-12-28 (C5/C12): los grupos viven en la hoja «Personalizar piezas»; en la
   * barra del estudio sólo queda su botón y, con grupos, «Editando: …». */
  const botonHoja = page.getByTestId("personalizar-piezas-abrir");
  const hojaDePiezas = page.getByTestId("personalizar-piezas");
  const panel = page.getByTestId("grupos-panel");
  const abrirGrupos = async () => {
    if (!(await hojaDePiezas.isVisible())) await botonHoja.click();
    await expect(hojaDePiezas).toBeVisible();
    if (!(await panel.isVisible())) await page.getByTestId("grupos-abrir").click();
    await expect(panel).toBeVisible();
  };
  const leerResumen = async () => {
    await botonHoja.click();
    const r = await page.getByTestId("grupos-resumen").innerText();
    await page.getByTestId("personalizar-piezas-cerrar").click();
    await expect(hojaDePiezas).toBeHidden();
    return r;
  };
  await expect(botonHoja).toBeVisible();
  /* Cuánto alto le quita al estudio, cerrado. */
  const medir = () =>
    page.evaluate(() => {
      const caja = (s: string) => {
        const e = document.querySelector<HTMLElement>(s);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), alto: Math.round(r.height) };
      };
      return {
        barra: caja('[data-testid="personalizar-piezas-abrir"]'),
        panel: caja('[data-testid="grupos-panel"]'),
        prenda: caja('[data-testid="prenda-activa"]'),
        editando: caja('[data-testid="personalizar-piezas-editando"]'),
        pie: caja(".estudio-acciones"),
        ventana: innerHeight,
      };
    });
  await page.waitForTimeout(500);
  const cerrado = await medir();
  console.log("V110-7 CERRADO", JSON.stringify(cerrado));
  await cap(page, "07-grupos-cerrado");
  expect(
    cerrado.barra!.alto,
    "el botón «Personalizar piezas» mide ≤ 44 px (mínimo de toque)",
  ).toBeLessThanOrEqual(44);

  /* Abierto: la hoja flota encima; el estudio no se mueve. */
  await abrirGrupos();
  const mas = panel.getByRole("button", { name: "Separar una pieza más" }).first();
  await mas.click();
  await mas.click();
  await page.waitForTimeout(300);
  const abierto = await medir();
  console.log("V110-7 ABIERTO", JSON.stringify(abierto));
  await cap(page, "07-grupos-panel-abierto");
  expect(abierto.prenda?.top, "abrir el panel no empuja la prenda").toBe(cerrado.prenda?.top);
  expect(abierto.panel!.bottom).toBeLessThanOrEqual(abierto.ventana);
  /* Las dos maneras de empezar, a la vista; ninguna elegida. */
  const igual = panel.locator('[data-testid^="grupos-separar-igual-"]').first();
  const sinBordado = panel
    .locator('[data-testid^="grupos-separar-"]:not([data-testid*="igual"])')
    .first();
  await expect(igual).toContainText("Separar 3 · empezar igual que este grupo");
  await expect(sinBordado).toContainText("Separar 3 · empezar sin bordado");
  await sinBordado.click();
  /* Elegir el grupo cierra la hoja: se borda ese grupo en la prenda. */
  await expect(hojaDePiezas).toBeHidden();
  const editando = page.getByTestId("personalizar-piezas-editando");
  await expect(editando).toBeVisible();
  await expect(editando).toContainText(/Editando: 3 piezas de /);
  await expect(editando).toContainText("los demás grupos no cambian");
  console.log("V110-7 EDITANDO", await editando.innerText());
  console.log("V110-7 RESUMEN", await leerResumen());
  /* El grupo nuevo NO regresa a «1 Logotipo»: sigue en el estudio y el
   * logotipo que ya está en el pedido se puede usar con un toque. */
  await enElEstudio(page);
  await expect(page.getByText("todavía no tiene logotipos")).toHaveCount(0);
  await page.waitForTimeout(700);
  console.log("V110-7 SEPARADO", JSON.stringify(await medir()));
  await cap(page, "07-grupos-separados-3");
  /* El logotipo que ya está en el pedido (del otro grupo) se reutiliza: un
   * toque en su tarjeta y el punto. SÓLO cae en el grupo de 3. */
  const delPedido = page.getByTestId("logotipo-para-asignar").first();
  await expect(delPedido).toContainText("De otro grupo");
  await delPedido.click();
  const menu = await abrirMenuDelPunto(page, "Pecho izquierdo");
  await menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  await page.waitForTimeout(700);
  const resumen = await leerResumen();
  console.log("V110-7 RESUMEN CON LOGOTIPO", resumen);
  expect(resumen).toMatch(/7 sin bordado/);
  expect(resumen).toMatch(/3 con logotipo A/);
  await expect(editando).toBeVisible();
  await cap(page, "07-grupo-de-3-con-logotipo");
  /* La ficha de la posición dice las piezas del GRUPO en edición, no las 10. */
  const ficha = page.getByTestId("fila-del-menu").first();
  if (await ficha.count()) {
    console.log("V110-7 FICHA", (await ficha.innerText()).replace(/\s+/g, " "));
    await expect.soft(ficha).toContainText("3 pz");
  } else console.log("V110-7 FICHA no está a la vista");
  /* El grupo de 7 se abre con un toque y sigue SIN bordado. */
  await abrirGrupos();
  await panel.locator('li:not([data-editando="si"]) [data-testid="grupo-editar"]').first().click();
  await expect(hojaDePiezas).toBeHidden();
  await expect(editando).toContainText(/Editando: 7 piezas de /);
  await enElEstudio(page);
  await expect(page.locator("button.prenda-marca")).toHaveCount(0);
  await page.waitForTimeout(700);
  await cap(page, "07-grupo-de-7-sin-bordado");
  /* Y de regreso al de 3: su logotipo sigue puesto. */
  await abrirGrupos();
  await panel.locator('li:not([data-editando="si"]) [data-testid="grupo-editar"]').first().click();
  await expect(hojaDePiezas).toBeHidden();
  await expect(editando).toContainText(/Editando: 3 piezas de /);
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  const b = await borrador(page);
  console.log(
    "V110-7 RENGLONES",
    JSON.stringify(
      b.partidas[0].renglones.map((r: any) => ({
        talla: r.talla,
        cantidad: r.cantidad,
        activo: r.grupoActivo,
        elecciones: Object.keys(r.elecciones ?? {}),
        grupos: (r.grupos ?? []).map((g: any) => ({
          id: g.id,
          cantidad: g.cantidad,
          elecciones: Object.keys(g.elecciones ?? {}),
        })),
      })),
    ),
  );
  /* El carrito. */
  await page.getByTestId("abrir-pedido").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  const enCarrito = hoja.getByTestId("carrito-resumen-de-grupos");
  await expect(enCarrito).toBeVisible();
  const cr = await enCarrito.evaluate((e) => ({
    texto: e.textContent,
    cortado: e.scrollWidth > e.clientWidth + 1,
  }));
  console.log("V110-7 CARRITO", JSON.stringify(cr));
  expect(cr.cortado).toBe(false);
  await page.waitForTimeout(700);
  await cap(page, "07-resumen-de-grupos-en-el-carrito");
  await hoja.getByTestId("cerrar-pedido").click();
  await expect(hoja).toBeHidden();
  /* El cierre. */
  await page.getByTestId("continuar-posiciones").click();
  await page.getByTestId("generar-bordado").click();
  await expect(page.getByTestId("render-de-prenda").first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(700);
  await cap(page, "07-revision-con-grupos");
  const revision = (await page.getByTestId("render-de-prenda").first().innerText()).replace(
    /\s+/g,
    " ",
  );
  console.log("V110-7 REVISION", revision);
  expect.soft(revision).toMatch(/7 sin bordado · 3 con logotipo A/);
  await page.getByRole("button", { name: /Revisar y firmar/ }).click();
  const enHoja = page.getByTestId("hoja-resumen-de-grupos").first();
  await expect(enHoja).toBeVisible({ timeout: 30_000 });
  await enHoja.scrollIntoViewIfNeeded();
  console.log("V110-7 HOJA", (await enHoja.innerText()).replace(/\s+/g, " "));
  /* Una previa por grupo, cada una con su rótulo. */
  const previas = page.getByTestId("hoja-previa-de-grupo");
  await expect(previas).toHaveCount(2);
  const rotulos = await previas.locator("figcaption").allInnerTexts();
  console.log("V110-7 PREVIAS", JSON.stringify(rotulos));
  expect(rotulos.join(" | ")).toMatch(/3 piezas · \S+ · con logotipo A/);
  expect(rotulos.join(" | ")).toMatch(/7 piezas · \S+ · sin bordado/);
  /* CADA PREVIA PINTA LO DE SU GRUPO (es lo que se firma): la del grupo sin
   * bordado va limpia —ni el logotipo estacionado «sin posición»— y la del
   * grupo de 3 lleva su logotipo. */
  const previaSin = previas.filter({ has: page.locator("figcaption", { hasText: "sin bordado" }) });
  const previaCon = previas.filter({
    has: page.locator("figcaption", { hasText: "con logotipo A" }),
  });
  await expect(previaSin).toHaveCount(1);
  await expect(previaCon).toHaveCount(1);
  await expect(previaSin.locator("[data-bordados]").first()).toHaveAttribute("data-bordados", "0");
  await expect(previaSin.locator("[data-clave]")).toHaveCount(0);
  await expect(previaCon.locator("[data-bordados] [data-clave]")).toHaveCount(1);
  await previas.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await cap(page, "07-resumen-de-grupos-en-el-cierre");
});

test("8 · menú del punto: sólo 3 resaltadas y «Más posiciones»", async ({ page }) => {
  await alEstudio(page);
  const menu = await abrirMenuDelPunto(page, "Pecho izquierdo");
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  const mas = menu.getByTestId("menu-del-punto-ver-todas");
  await page.waitForTimeout(500);
  await cap(page, "08-menu-plegado");
  const plegado = await renglones.evaluateAll((bs) =>
    bs.map((b) => ({
      clave: b.getAttribute("data-clave"),
      resaltada: b.getAttribute("data-resaltada"),
      texto: (b.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60),
    })),
  );
  console.log("V110-8 PLEGADO", JSON.stringify(plegado), "|", await mas.innerText());
  expect(plegado.length).toBe(3);
  for (const r of plegado) expect(r.resaltada).toBe("si");
  await expect(mas).toContainText(/Más posiciones \(\d+\)/);
  await mas.click();
  await expect(menu.getByTestId("menu-del-punto-menos-posiciones")).toBeVisible();
  const n = await renglones.count();
  const caja = await menu.evaluate((m) => {
    const r = m.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), alto: innerHeight };
  });
  console.log(
    "V110-8 DESPLEGADO",
    n,
    "resaltadas",
    await menu.locator('[data-resaltada="si"]').count(),
    JSON.stringify(caja),
  );
  await page.waitForTimeout(400);
  await cap(page, "08-menu-desplegado");
  expect(n).toBeGreaterThan(3);
  await expect(menu.locator('[data-resaltada="si"]')).toHaveCount(3);
  expect(caja.top).toBeGreaterThanOrEqual(0);
  expect(caja.bottom).toBeLessThanOrEqual(caja.alto);
  /* Se vuelve a plegar. */
  await menu.getByTestId("menu-del-punto-menos-posiciones").click();
  await expect(renglones).toHaveCount(3);
});

test("9 · posición poco usada: alarma, confirmar, y la segunda vez ya no pregunta", async ({
  page,
}) => {
  await alEstudio(page);
  const menu = await abrirMenuDelPunto(page, "Pecho izquierdo");
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  const alarma = page.getByTestId("alarma-posicion");
  await menu.getByTestId("menu-del-punto-ver-todas").click();
  /* De la menos usada hacia arriba, hasta que una suene. */
  const claves = await renglones.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  let clave = "";
  for (const k of claves.slice(3).reverse()) {
    await menu.locator(`[data-testid="menu-del-punto-renglon"][data-clave="${k}"]`).click();
    if (
      await alarma
        .waitFor({ state: "visible", timeout: 1500 })
        .then(() => true)
        .catch(() => false)
    ) {
      clave = k;
      break;
    }
    /* No sonó: quedó puesta sin preguntar. Se reporta y se detiene. */
    console.log("V110-9 la oculta", k, "no sonó");
    break;
  }
  console.log("V110-9 OCULTAS", JSON.stringify(claves.slice(3)), "SONÓ", clave);
  expect(clave, "una posición oculta poco usada debe sonar la alarma").not.toBe("");
  await page.waitForTimeout(500);
  await cap(page, "09-alarma-posicion-poco-usada");
  console.log("V110-9 ALARMA", (await alarma.innerText()).replace(/\s+/g, " "));
  await expect(page.getByTestId("alarma-posicion-cambiar")).toBeVisible();
  /* «Cambiar» regresa sin poner nada. */
  await page.getByTestId("alarma-posicion-cambiar").click();
  await expect(alarma).toBeHidden();
  await expect(page.locator("button.prenda-marca")).toHaveCount(0);
  console.log("V110-9 TRAS CAMBIAR · menú a la vista:", await menu.isVisible());
  await cap(page, "09-tras-cambiar");
  if (!(await menu.isVisible())) {
    await abrirMenuDelPunto(page, "Pecho izquierdo");
    await menu.getByTestId("menu-del-punto-ver-todas").click();
  } else if ((await menu.locator(`[data-clave="${clave}"]`).count()) === 0)
    await menu.getByTestId("menu-del-punto-ver-todas").click();
  await menu.locator(`[data-testid="menu-del-punto-renglon"][data-clave="${clave}"]`).click();
  await expect(alarma).toBeVisible();
  await page.getByTestId("alarma-posicion-confirmar").click();
  await expect(alarma).toBeHidden();
  await expect(menu).toBeHidden();
  await expect(page.locator("button.prenda-marca")).toHaveCount(1);
  const puestas = async () =>
    Object.keys((await borrador(page)).partidas[0].renglones[0].elecciones ?? {});
  await expect.poll(puestas).toContain(clave);
  await page.waitForTimeout(600);
  await cap(page, "09-confirmada-y-puesta");

  /* Moverla a otra y regresarla: la segunda vez ya no pregunta. */
  const marca = page.locator("button.prenda-marca").first();
  const abrirDeLaMarca = async () => {
    await marca.click({ button: "right" });
    if (!(await menu.isVisible().catch(() => false))) {
      const mover = page.getByRole("menuitem", { name: /mover|cambiar de posición/i }).first();
      if (await mover.count()) await mover.click();
    }
    await expect(menu).toBeVisible();
  };
  await abrirDeLaMarca();
  await cap(page, "09-menu-al-mover");
  /* El clic derecho sobre un logotipo PUESTO abre el menú de 6 + «Ver todas»
   * (las 3 resaltadas son sólo al SOLTAR): se toma cualquier otra posición. */
  const otra = menu.locator(
    `[data-testid="menu-del-punto-renglon"]:enabled:not([data-clave="${clave}"])`,
  );
  const claveOtra = await otra.first().getAttribute("data-clave");
  await otra.first().click();
  await expect(alarma).toBeHidden();
  if (await confirmarPosicionPocoUsada(page)) console.log("V110-9 la otra posición también sonó");
  await expect.poll(puestas).toContain(claveOtra!);
  await expect(menu).toBeHidden();
  await abrirDeLaMarca();
  if ((await menu.locator(`[data-clave="${clave}"]`).count()) === 0)
    await menu.getByTestId("menu-del-punto-ver-todas").click();
  await menu.locator(`[data-testid="menu-del-punto-renglon"][data-clave="${clave}"]`).click();
  const volvioASonar = await alarma
    .waitFor({ state: "visible", timeout: 1500 })
    .then(() => true)
    .catch(() => false);
  console.log("V110-9 SEGUNDA VEZ · volvió a sonar:", volvioASonar);
  await cap(page, "09-segunda-vez-sin-alarma");
  expect(volvioASonar).toBe(false);
  await expect.poll(puestas).toContain(clave);
});
