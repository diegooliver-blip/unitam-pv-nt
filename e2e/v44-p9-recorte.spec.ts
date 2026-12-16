import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* v44 · p9 · SÓLO RECORTAR, Y QUE SE GUARDE DE VERDAD (Diego, 2026-11-30:
 * «quiero que elimines toda esa pestaña, no quiero que las personas puedan
 * editar la imagen en la plataforma, solo permíteles RECORTAR la imagen, y
 * que REALMENTE se guarde la imagen con el recorte que hizo el usuario»).
 *
 * El logotipo del cliente entra al borrador ya trabajado (con su foto
 * original guardada, como queda tras el pipeline: así no se recorre el
 * pipeline, que no es lo que se prueba). Se abre el arreglo, se comprueba que
 * NO hay brillo/contraste/girar/voltear/quitar fondo, se arrastran esquina y
 * lado del rectángulo, «Aplicar recorte», y la imagen de trabajo (arreglo,
 * elección y borrador) mide EXACTAMENTE el rectángulo, también tras recargar.
 * La medida en cm sigue la escala (antes se quedaba la de la imagen sin
 * recortar: 13 × 8.7 cm para un recorte casi cuadrado). Volver a recortar
 * abre la imagen ORIGINAL con el último rectángulo puesto.
 *
 * Corre contra `npm run dev` (o un build): REPRO_URL=http://localhost:8080
 * npx playwright test -c e2e/v44.config.ts */

test.use({ viewport: { width: 1536, height: 730 }, reducedMotion: "reduce" });

const ANCHO = 300;
const ALTO = 200;
const CM = { ancho: 9, alto: 6 };

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string) =>
  expect.poll(() => paso(page), { timeout: 30_000 }).toBe(p);
const atras = (page: Page) => page.evaluate(() => window.history.back());

/** Lo que el borrador guarda de la primera elección: medidas reales de cada imagen. */
const delBorrador = (page: Page) =>
  page.evaluate(async () => {
    window.dispatchEvent(new Event("pagehide"));
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const artes = { ...((b.artes ?? {}) as Record<string, string>) };
    /* Desde v50 (2026-12-02) las imágenes del borrador viven en IndexedDB
     * (`src/lib/borrador-imagenes.ts`: base «unitam-borrador», almacén «artes»,
     * llave = id de contenido) y localStorage sólo lleva `{ "@arte": id }` y la
     * lista `fuera`. Se leen de ahí; el guardado es asíncrono, se espera. */
    const deIdb = (id: string) =>
      new Promise<string>((ok) => {
        const pet = indexedDB.open("unitam-borrador");
        pet.onerror = () => ok("");
        pet.onsuccess = () => {
          const db = pet.result;
          if (!db.objectStoreNames.contains("artes")) {
            db.close();
            return ok("");
          }
          const g = db.transaction("artes", "readonly").objectStore("artes").get(id);
          g.onsuccess = () => {
            db.close();
            ok(typeof g.result === "string" ? g.result : "");
          };
          g.onerror = () => {
            db.close();
            ok("");
          };
        };
      });
    for (const id of (b.fuera ?? []) as string[]) {
      for (let i = 0; i < 30 && !artes[id]; i++) {
        const v = await deIdb(id);
        if (v) artes[id] = v;
        else await new Promise((r) => setTimeout(r, 100));
      }
    }
    const real = (v: unknown): string =>
      typeof v === "string" ? v : v ? (artes[(v as { "@arte": string })["@arte"]] ?? "") : "";
    const e0 = Object.values(b.partidas[0].renglones[0].elecciones)[0] as {
      logoNombre: unknown;
      arte?: Record<string, unknown>;
    };
    const medir = (src: string) =>
      new Promise<number[]>((ok) => {
        if (!src) return ok([0, 0]);
        const i = new Image();
        i.onload = () => ok([i.naturalWidth, i.naturalHeight]);
        i.onerror = () => ok([0, 0]);
        i.src = src;
      });
    const a = e0.arte ?? {};
    return {
      logo: await medir(real(e0.logoNombre)),
      base: await medir(real(a["fondoBase"])),
      respaldo: await medir(real(a["sinRecortar"])),
      caja: (a["recorteDelUsuario"] ?? null) as {
        x: number;
        y: number;
        ancho: number;
        alto: number;
      } | null,
      cm: [a["anchoCm"], a["altoCm"]] as [number, number],
    };
  });

const vista = (page: Page) =>
  page
    .getByTestId("arreglo-imagen")
    .evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);

/** Del carrito al arreglo del logotipo (4.1), como en v97. */
async function alArreglo(page: Page) {
  await page.waitForSelector("html[data-hidratado]");
  const arreglo = page.getByTestId("estudio-de-arreglo");
  const carrito = page.getByTestId("ver-pedido-y-continuar");
  await expect(arreglo.or(carrito).first()).toBeVisible({ timeout: 60_000 });
  /* Tras recargar, el pedido se retoma justo donde estaba: en el arreglo. */
  if (await arreglo.isVisible()) return arreglo;
  await carrito.click();
  await page
    .getByTestId("panel-del-pedido")
    .getByRole("button", { name: /Pagar ahora|Continuar|Revisar/i })
    .first()
    .click();
  await irAlCierre(page, "pedido").catch(() => {});
  await esperarPaso(page, "5.1");
  await page.getByTitle("Regresar un paso").click();
  await esperarPaso(page, "4.3");
  await atras(page);
  await esperarPaso(page, "4.2");
  await atras(page);
  await esperarPaso(page, "4.1");
  /* v46 (2026-12-01 noche): o [Corregir] de la tarjeta «Así quedó». */
  const corregir = page
    .getByRole("button", { name: "Corregir algo" })
    .or(page.getByTestId("tarjeta-corregir"))
    .first();
  await expect(arreglo.or(corregir).first()).toBeVisible({ timeout: 60_000 });
  if (await corregir.isVisible()) await corregir.click();
  await expect(arreglo).toBeVisible();
  return arreglo;
}

test("sólo recortar: el recorte se aplica, se guarda y sobrevive a recargar", async ({ page }) => {
  test.setTimeout(240_000);
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await clienteNuevo(page, "CLIENTE SOLO RECORTE");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.evaluate(
    ({ ANCHO, ALTO, CM }) => {
      /* 300×200: fondo blanco, un rectángulo navy y un cuadro rojo. */
      const c = document.createElement("canvas");
      c.width = ANCHO;
      c.height = ALTO;
      const g = c.getContext("2d")!;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, ANCHO, ALTO);
      g.fillStyle = "#081d3e";
      g.fillRect(30, 30, 240, 140);
      g.fillStyle = "#c8102e";
      g.fillRect(60, 60, 60, 80);
      const arte = c.toDataURL("image/png");
      window.dispatchEvent(new Event("pagehide"));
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
        generado: false,
        descripcion: "LOGO SOLO RECORTE",
        arte: {
          aro: null,
          anchoCm: CM.ancho,
          altoCm: CM.alto,
          medidaFijada: true,
          vertices: [],
          segmentos: [],
          claveTamano: "",
          confianza: 0,
          anchoPx: ANCHO,
          altoPx: ALTO,
          fondoFinal: "transparente",
          fondoBase: arte,
          recibidaDelCliente: arte,
        },
      };
      b.partidas[0].llevaBordado = true;
      for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
      localStorage.setItem("unitam:borrador", JSON.stringify(b));
    },
    { ANCHO, ALTO, CM },
  );
  await page.reload();
  let arreglo = await alArreglo(page);
  await expect.poll(() => vista(page)).toEqual([ANCHO, ALTO]);

  /* 1 · Ningún control de edición de imagen. */
  for (const id of [
    "arreglo-retoque",
    "arreglo-brillo",
    "arreglo-contraste",
    "arreglo-girar",
    "arreglo-voltear",
    "arreglo-quitar-fondo-claro",
    "arreglo-recortar-al-logo",
    "arreglo-deshacer",
    "arreglo-recorte-izq",
  ])
    await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(arreglo.locator('input[type="range"]')).toHaveCount(0);
  await expect(
    arreglo.getByRole("button", { name: /brillo|contraste|girar|voltear|fondo blanco|rotar/i }),
  ).toHaveCount(0);

  /* 2 · La herramienta de recorte: abre con la caja de la tinta propuesta. */
  await arreglo.getByTestId("arreglo-recortar").click();
  const herramienta = page.getByTestId("recorte-del-logotipo");
  await expect(herramienta).toBeVisible();
  const rect = herramienta.getByTestId("recorte-rectangulo");
  await expect(rect).toHaveAttribute("data-caja", "20,24,260,152");
  for (const a of ["no", "n", "ne", "e", "se", "s", "so", "o"]) {
    const bb = await herramienta.getByTestId(`recorte-asa-${a}`).boundingBox();
    expect(bb!.width).toBeGreaterThanOrEqual(44);
    expect(bb!.height).toBeGreaterThanOrEqual(44);
  }
  /* Ningún control de edición tampoco aquí. */
  await expect(herramienta.locator('input[type="range"]')).toHaveCount(0);

  /* Arrastra la esquina superior izquierda hacia adentro (con la cuadrícula
   * de tercios a la vista mientras se arrastra) y el lado derecho. */
  const arrastrar = async (asa: string, dx: number, dy: number, verTercios = false) => {
    /* Al centro de la pantalla: la cabecera fija tapa lo de arriba. */
    await rect.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const bb = (await herramienta.getByTestId(`recorte-asa-${asa}`).boundingBox())!;
    const x = bb.x + bb.width / 2;
    const y = bb.y + bb.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    if (verTercios) await expect(herramienta.locator(".recorte__tercios")).toBeVisible();
    await page.mouse.up();
  };
  await arrastrar("no", 60, 40, true);
  await expect(herramienta.locator(".recorte__tercios")).toHaveCount(0);
  await arrastrar("e", -50, 0);
  const caja = (await rect.getAttribute("data-caja"))!.split(",").map(Number) as [
    number,
    number,
    number,
    number,
  ];
  expect(caja[2]).toBeLessThan(260);
  expect(caja[3]).toBeLessThan(152);
  expect(caja[2]).toBeGreaterThanOrEqual(32);
  /* «Restablecer» vuelve a la propuesta; se repite el arrastre. */
  await herramienta.getByTestId("recorte-restablecer").click();
  await expect(rect).toHaveAttribute("data-caja", "20,24,260,152");
  await arrastrar("no", 60, 40);
  await arrastrar("e", -50, 0);
  await expect(rect).toHaveAttribute("data-caja", caja.join(","));
  const [, , w, h] = caja;

  /* 3 · «Aplicar recorte»: la imagen de trabajo mide EXACTAMENTE el rectángulo. */
  await herramienta.getByTestId("recorte-aplicar").click();
  await expect(herramienta).toHaveCount(0);
  await expect.poll(() => vista(page)).toEqual([w, h]);
  const guardado = await delBorrador(page);
  expect(guardado.logo).toEqual([w, h]);
  expect(guardado.base).toEqual([w, h]);
  /* El original se conserva intacto como respaldo. */
  expect(guardado.respaldo).toEqual([ANCHO, ALTO]);
  expect(guardado.caja).toEqual({ x: caja[0], y: caja[1], ancho: w, alto: h });
  /* La medida sigue la escala del arte: cada cm mide lo mismo. */
  expect(guardado.cm[0]).toBeCloseTo((CM.ancho * w) / ANCHO, 1);
  expect(guardado.cm[1]).toBeCloseTo((CM.alto * h) / ALTO, 1);
  /* Los píxeles del recorte son los del rectángulo: arriba a la izquierda
   * del recorte está lo que había en (x, y) de la original. */
  const esquina = await page.getByTestId("arreglo-imagen").evaluate((i: HTMLImageElement) => {
    const c = document.createElement("canvas");
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const g = c.getContext("2d")!;
    g.drawImage(i, 0, 0);
    return [...g.getImageData(0, 0, 1, 1).data];
  });
  /* (x, y) = (80, 64) cae en el cuadro rojo (60–120, 60–140). */
  expect(caja[0]).toBe(80);
  expect(caja[1]).toBe(64);
  expect(esquina.slice(0, 3)).toEqual([200, 16, 46]);

  /* 4 · Recargar: el recorte sigue siendo la imagen de trabajo. */
  await page.reload();
  arreglo = await alArreglo(page);
  await expect.poll(() => vista(page)).toEqual([w, h]);
  const trasRecargar = await delBorrador(page);
  expect(trasRecargar.logo).toEqual([w, h]);
  expect(trasRecargar.base).toEqual([w, h]);

  /* 5 · Volver a recortar: parte del ORIGINAL con el último rectángulo puesto. */
  await arreglo.getByTestId("arreglo-recortar").click();
  await expect(rect).toHaveAttribute("data-caja", caja.join(","));
  await expect
    .poll(() =>
      herramienta
        .locator("img")
        .evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]),
    )
    .toEqual([ANCHO, ALTO]);
  await herramienta.getByTestId("recorte-cancelar").click();
  await expect(herramienta).toHaveCount(0);
  await expect.poll(() => vista(page)).toEqual([w, h]);

  expect(errores).toEqual([]);
});
