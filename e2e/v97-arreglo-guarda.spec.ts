import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* EL ARREGLO GUARDA LO QUE SE HACE (Diego, 2026-11-25: «hago ciertos ajustes
 * y NO me los guarda; si recorto la imagen, NO me la guarda… SIN necesitar
 * una API»). El arreglo trae «Retocar aquí»: recorte por márgenes, brillo y
 * contraste, quitar bordes vacíos, quitar fondo blanco, girar y voltear, todo
 * con canvas en el navegador, con «Deshacer» y «Restablecer». «Guardar
 * cambios» escribe el arte recortado en la elección y en el borrador. Corre
 * igual servido por http://<ip> (sin contexto seguro): no usa red ni crypto.
 * El arte se inyecta al borrador como en v61 para no recorrer el pipeline. */

test.use({ viewport: { width: 1536, height: 730 }, reducedMotion: "reduce" });
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string) =>
  expect.poll(() => paso(page), { timeout: 15_000 }).toBe(p);
const atras = (page: Page) => page.evaluate(() => window.history.back());

/** Medidas del arte de la primera elección del borrador. */
const medidasDelBorrador = (page: Page) =>
  page.evaluate(async () => {
    window.dispatchEvent(new Event("pagehide"));
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    /* El borrador guarda cada data URL una vez en `artes` (`borrador.ts`). */
    const artes = (b.artes ?? {}) as Record<string, string>;
    const real = (v: unknown): string =>
      typeof v === "string" ? v : (artes[(v as { "@arte": string })["@arte"]] ?? "");
    const e0 = Object.values(b.partidas[0].renglones[0].elecciones)[0] as {
      logoNombre: unknown;
      arte?: { fondoBase?: unknown };
    };
    const e = {
      logoNombre: real(e0.logoNombre),
      arte: e0.arte ? { fondoBase: e0.arte.fondoBase ? real(e0.arte.fondoBase) : "" } : null,
    };
    const medir = (src: string) =>
      new Promise<[number, number]>((ok) => {
        const i = new Image();
        i.onload = () => ok([i.naturalWidth, i.naturalHeight]);
        i.onerror = () => ok([0, 0]);
        i.src = src;
      });
    return {
      logo: await medir(e.logoNombre),
      base: e.arte?.fondoBase ? await medir(e.arte.fondoBase) : null,
    };
  });

const medidaDeLaVista = (page: Page) =>
  page
    .getByTestId("arreglo-imagen")
    .evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);

test("recortar y retocar en el arreglo se guarda en la elección y el borrador", async ({
  page,
}) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await clienteNuevo(page, "CLIENTE ARREGLO GUARDA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.evaluate(() => {
    /* 200×200 con margen blanco: un círculo y un cuadro al centro. */
    const c = document.createElement("canvas");
    c.width = c.height = 200;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 200, 200);
    g.fillStyle = "#081d3e";
    g.beginPath();
    g.arc(100, 100, 50, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c8102e";
    g.fillRect(80, 80, 40, 40);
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
      descripcion: "LOGO ARREGLO",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones) r.elecciones = { "0803O0": e };
    localStorage.setItem("unitam:borrador", JSON.stringify(b));
  });
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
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

  const arreglo = page.getByTestId("estudio-de-arreglo");
  const corregir = page.getByRole("button", { name: "Corregir algo" });
  await expect(arreglo.or(corregir).first()).toBeVisible({ timeout: 30_000 });
  if (await corregir.isVisible()) await corregir.click();
  await expect(arreglo).toBeVisible();
  /* La app ya trabajó el arte que entró; el recorte se mide contra la vista. */
  const [w0, h0] = await medidaDeLaVista(page);
  expect(w0).toBeGreaterThan(0);
  const recortado = [Math.round(w0! * 0.8), Math.round(h0! * 0.9)];
  const girado = [recortado[1], recortado[0]];

  /* Desde aquí, ninguna petición a otro origen: todo es local. */
  const origen = new URL(page.url()).origin;
  const remotas: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(origen) && !u.startsWith("data:") && !u.startsWith("blob:")) remotas.push(u);
  });

  /* Recorte por márgenes: sin «Aplicar» no se puede guardar a medias. */
  await arreglo.getByTestId("arreglo-recorte-izq").fill("20");
  await arreglo.getByTestId("arreglo-recorte-arr").fill("10");
  await expect(arreglo.getByTestId("arreglo-guardar")).toBeDisabled();
  await arreglo.getByTestId("arreglo-aplicar-recorte").click();
  await expect.poll(() => medidaDeLaVista(page)).toEqual(recortado);
  /* Girar y deshacer: vuelve al recortado. */
  await arreglo.getByTestId("arreglo-girar").click();
  await expect.poll(() => medidaDeLaVista(page)).toEqual(girado);
  await arreglo.getByTestId("arreglo-deshacer").click();
  await expect.poll(() => medidaDeLaVista(page)).toEqual(recortado);
  /* Brillo y quitar fondo blanco. */
  await arreglo.getByTestId("arreglo-brillo").fill("10");
  await arreglo.getByTestId("arreglo-aplicar-recorte").click();
  await arreglo.getByTestId("arreglo-quitar-fondo-claro").click();
  await expect(arreglo.getByTestId("arreglo-error")).toHaveCount(0);
  await expect.poll(() => medidaDeLaVista(page)).toEqual(recortado);

  await arreglo.getByTestId("arreglo-guardar").click();
  await esperarPaso(page, "4.2");
  const despues = await medidasDelBorrador(page);
  expect(despues.base).toEqual(recortado);
  expect(despues.logo).toEqual(recortado);

  /* De regreso al arreglo, el arte que entra es el recortado. */
  await atras(page);
  await esperarPaso(page, "4.1");
  await expect(arreglo.or(corregir).first()).toBeVisible({ timeout: 30_000 });
  if (await corregir.isVisible()) await corregir.click();
  await expect(arreglo).toBeVisible();
  await expect.poll(() => medidaDeLaVista(page)).toEqual(recortado);

  expect(remotas).toEqual([]);
  expect(errores).toEqual([]);
});
