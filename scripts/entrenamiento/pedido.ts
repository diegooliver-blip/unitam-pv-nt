import { expect, type Page } from "@playwright/test";
import * as e from "../../e2e/entrar";
import * as h from "./h";

/* UN PEDIDO COMPLETO DEL ENTRENAMIENTO, desde un plan. Lo corre `paso.ts`:
 *
 *   npx tsx scripts/entrenamiento/paso.ts <plan-NN.ts>
 *
 * donde el plan es `await correr(page, foto, log, { ... })` con este módulo
 * importado como `p`. Cada prenda con bordado se abre: la primera desde el
 * carrito, las demás con «Personalizar esta prenda» del cierre. */

export type Escalon = "Chico" | "Mediano" | "Grande";
export type BordadoDelPlan = {
  /** Fotos de entrenamiento que se suben en esta prenda («01»…«07»). */
  nuevos: string[];
  /** Clave de un logotipo existente (del cliente o del índice) que se elige
   *  primero en el 4.1; si es de otra sucursal se acepta la recodificación. */
  existente?: string;
  /** [índice en la tira, parte]. La tira: los de esta prenda en orden de
   *  llegada y luego los «de otra prenda». */
  colocar: [number, string][];
  tamanos?: [string, Escalon][];
  medidaLibre?: { parte: string; ancho: number };
  /** Marca «Pedido Fast» y escribe la nota para el taller en la fila elegida. */
  fast?: boolean;
  nota?: string;
};
export type PrendaDelPlan = {
  busqueda: string;
  filtro?: RegExp;
  /** Para encontrar su renglón en el carrito y en el cierre. */
  nombre: RegExp;
  tallas: Record<string, number>;
  lista?: string;
  bordado?: BordadoDelPlan;
};
export type Plan = {
  n: number;
  cliente: { busqueda: string; clave: string };
  /** Cliente que llega por primera vez: alta rápida (nombre → WhatsApp →
   *  venta de mostrador). Si está, `cliente` se ignora. */
  nuevo?: { nombre: string; telefono: string };
  /** El cliente ya quedó capturado a mano y el catálogo está abierto. */
  clienteListo?: boolean;
  /** Las prendas ya están en el carrito (se retoma después de capturarlas). */
  prendasListas?: boolean;
  prendas: PrendaDelPlan[];
  cobro?: { pagoTotal?: boolean; factura?: { regimen?: string; uso?: string } };
  /** Toca «Aplicar logotipo a todas las familias» en el cierre antes de cerrar. */
  aplicarATodas?: boolean;
  /** Ida y vuelta: carrito del encabezado, «Regresar un paso» a la ficha del
   *  cliente y de regreso, y atrás/adelante entre los sub-pasos del cierre. */
  navegar?: boolean;
};

type Foto = (nombre: string) => Promise<void>;
type Log = (...a: unknown[]) => void;

const pref = (n: number) => `p${String(n).padStart(2, "0")}`;

export async function bordar(
  page: Page,
  b: BordadoDelPlan,
  enVentana: boolean,
  foto: Foto,
  log: Log,
  tag: string,
) {
  if (b.existente && !enVentana) {
    const usados = page.getByTestId("ver-logotipos-usados");
    if ((await usados.getAttribute("aria-expanded").catch(() => null)) === "false")
      await usados.click();
    await page.waitForTimeout(600);
    const tarjeta = page.getByText(b.existente, { exact: true }).last();
    await tarjeta.scrollIntoViewIfNeeded();
    await tarjeta.click({ force: true });
    await page.waitForTimeout(2500);
    const rec = page.getByTestId("aviso-recodificacion");
    if (await rec.isVisible().catch(() => false)) {
      log("recodificación", (await rec.innerText()).replace(/\n+/g, " | ").slice(0, 300));
      await foto(`${tag}-recodificacion`);
    }
    await e.aceptarRecodificacionSiAparece(page, 8000);
    await page.waitForTimeout(1500);
  }
  for (const [i, n] of b.nuevos.entries()) {
    if (enVentana) {
      await page.getByRole("button", { name: /Subir nuevo bordado/ }).click();
      await page.waitForTimeout(1200);
      await page.locator('input[type="file"]').last().setInputFiles(h.rutaDelLogo(n));
      await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
      await page.waitForTimeout(1200);
      await foto(`${tag}-logo-${n.replace(/[^A-Za-z0-9]+/g, "")}`);
      await page.getByTestId("resultado-seguir").click();
      await page.waitForTimeout(1200);
      const hilos = page.getByTestId("hilos-continuar");
      if (await hilos.isVisible()) {
        await expect(hilos).toBeEnabled({ timeout: 15_000 });
        await hilos.click();
        await page.waitForTimeout(1500);
      }
    } else {
      await h.subirLogo(page, n, i > 0 || !!b.existente);
      await page
        .getByTestId("resultado-del-logotipo")
        .evaluate((el) => el.scrollIntoView({ block: "center" }));
      await foto(`${tag}-logo-${n.replace(/[^A-Za-z0-9]+/g, "")}`);
    }
  }
  if (!enVentana) await h.alDondeVa(page);
  log(
    "tira",
    await page
      .getByTestId("logotipo-para-asignar")
      .allInnerTexts()
      .then((x) => x.map((s) => s.replace(/\s+/g, " "))),
  );
  for (const [i, parte] of b.colocar) await h.colocar(page, i, parte);
  await foto(`${tag}-posiciones`);
  for (const [parte, esc] of b.tamanos ?? [])
    log("tamaño", parte, esc, await h.tamano(page, parte, esc));
  if (b.medidaLibre) {
    const panel = page.getByTestId("panel-del-tamano");
    if (!(await panel.isVisible())) await page.getByTestId("continuar-posiciones").click();
    await panel
      .locator(`[data-testid="fila-del-menu"][data-posicion="${b.medidaLibre.parte}"]`)
      .click();
    const ancho = panel.getByTestId("medida-libre-ancho");
    await panel.getByTestId("medida-libre-alto").fill("");
    await ancho.fill("");
    await ancho.fill(String(b.medidaLibre.ancho));
    await page.waitForTimeout(900);
    log(
      "medida libre",
      await panel.getByTestId("medida-libre-alto").inputValue(),
      "x",
      await ancho.inputValue(),
    );
  }
  if (b.fast || b.nota) {
    const panel = page.getByTestId("panel-del-tamano");
    if (!(await panel.isVisible())) await page.getByTestId("continuar-posiciones").click();
    if (b.fast)
      await panel
        .getByText(/Pedido Fast/)
        .first()
        .click();
    if (b.nota) await panel.getByPlaceholder(/que quede 2 cm/i).fill(b.nota);
    await page.waitForTimeout(800);
    await foto(`${tag}-fast-nota`);
  }
  if (await page.getByTestId("panel-del-tamano").isVisible())
    log("filas", await h.filasDelTamano(page));
  await foto(`${tag}-tamano`);
  if (enVentana) {
    await page.getByRole("button", { name: "Generar el bordado" }).click();
    await page.waitForTimeout(5000);
    await foto(`${tag}-generada`);
    const listo = page
      .getByTestId("estudio-de-la-prenda")
      .getByRole("button", { name: "Listo", exact: true });
    if (await listo.isVisible().catch(() => false)) await listo.click();
    await page.waitForTimeout(2000);
  } else {
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await page.waitForTimeout(6000);
    await page.getByText(/toca para ver 4 vistas/).click();
    await page.waitForTimeout(2000);
    for (const v of ["Frente", "Espalda", "Lateral izquierdo", "Lateral derecho"]) {
      await page.getByRole("button", { name: v, exact: true }).click();
      await page.waitForTimeout(1200);
      await foto(`${tag}-vista-${v.replace(/\s+/g, "-").toLowerCase()}`);
    }
    await page.mouse.click(1492, 34);
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Ver desglose y firmar|Revisar y firmar/i }).click();
    await page.waitForTimeout(3000);
  }
}

export async function correr(page: Page, foto: Foto, log: Log, plan: Plan) {
  const P = pref(plan.n);
  const t0 = Date.now();
  if (!plan.clienteListo) {
    await page.goto("https://unitam-pv-nt.vercel.app/");
    await e.esperarHidratado(page);
    const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
    const burbuja = page.locator("#burbuja-registrado");
    /* Con un pedido a medias la raíz lo retoma: se vuelve al inicio y se descarta. */
    for (let i = 0; i < 4 && !(await burbuja.isVisible().catch(() => false)); i++) {
      if (await descartar.isVisible().catch(() => false)) await descartar.click();
      else await page.getByRole("button", { name: "Volver al inicio" }).click();
      await page.waitForTimeout(1200);
    }
    if (plan.nuevo) {
      await e.altaRapida(page, plan.nuevo.nombre, plan.nuevo.telefono);
      await foto(`${P}-01-cliente-nuevo`);
      log(
        "cliente nuevo",
        (await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 300),
      );
    } else {
      await burbuja.click({ force: true });
      await page.getByRole("textbox", { name: /a nombre de qui/i }).fill(plan.cliente.busqueda);
      await page
        .locator("form")
        .getByText(plan.cliente.clave, { exact: true })
        .click({ timeout: 30_000 });
      await page.waitForTimeout(3500);
      await foto(`${P}-01-cliente`);
      log("cliente", (await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 420));
      await page.getByRole("button", { name: /sí, son sus datos/i }).click();
    }
  }
  await expect(page.getByPlaceholder(/Buscar: playera, polo/i)).toBeVisible({ timeout: 20_000 });

  if (!plan.prendasListas)
    for (const pr of plan.prendas)
      log("prenda", await h.prenda(page, pr.busqueda, pr.tallas, pr.filtro));
  if (plan.navegar) await h.idaYVuelta(page, foto, log, P);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page.waitForTimeout(1500);
  const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
  const sel = hoja.getByLabel("Lista de precios de la prenda");
  for (const [i, pr] of plan.prendas.entries())
    if (pr.lista) {
      await sel.nth(i).selectOption({ label: pr.lista });
      await page.waitForTimeout(2000);
    }
  await foto(`${P}-02-carrito`);
  log("carrito", (await hoja.innerText()).replace(/\n+/g, " | ").slice(-300));

  const conBordado = plan.prendas.filter((x) => x.bordado);
  for (const [k, pr] of conBordado.entries()) {
    const tag = `${P}-${String(k + 3).padStart(2, "0")}-${pr.busqueda.replace(/\W+/g, "")}`;
    if (k === 0) {
      await e.marcarDesdeElCarrito(page, pr.nombre);
      await page.waitForTimeout(1500);
      await bordar(page, pr.bordado!, false, foto, log, tag);
    } else {
      const idx = plan.prendas.indexOf(pr);
      const btn = page.getByRole("button", { name: "Personalizar esta prenda" }).nth(idx);
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await page.waitForTimeout(3500);
      await bordar(page, pr.bordado!, true, foto, log, tag);
    }
  }

  if (plan.aplicarATodas) {
    await page.getByText("Aplicar logotipo a todas las familias").first().click();
    await page.waitForTimeout(4000);
    await foto(`${P}-89-aplicar-a-todas`);
    log(
      "aplicar a todas",
      (await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 500),
    );
  }
  return cerrar(page, foto, log, plan, t0);
}

/** Del cierre al folio PB: tela, firma, cobro, levantar y mandar. */
export async function cerrar(page: Page, foto: Foto, log: Log, plan: Plan, t0 = Date.now()) {
  const P = pref(plan.n);
  const t = (await page.locator("main").innerText()).replace(/\n+/g, " | ");
  const j = t.indexOf("Resumen del pedido");
  log("resumen", t.slice(j, j + 420));
  await foto(`${P}-90-cierre`);

  if (plan.navegar) {
    await e.irAlCierre(page, "pedido");
    await foto(`${P}-90b-cierre-atras`);
    const pasos = await page.getByTestId("cierre-subpaso").getAttribute("data-pasos");
    log("navegar · sub-pasos del cierre", pasos);
    for (const paso of (pasos ?? "").split(" ").filter(Boolean)) {
      await e.irAlCierre(page, paso as Parameters<typeof e.irAlCierre>[1]);
      await foto(`${P}-90c-cierre-${paso}`);
    }
    await e.irAlCierre(page, "pedido");
    log("navegar · cierre adelante y atrás OK");
  }
  await e.confirmarTelaDeMuestra(page);
  /* Sin pantalla de cobro (28-oct): con bordado «Levantar» vive bajo la firma. */
  if (await e.hayFirmaEnElCierre(page)) await e.firmarElBordado(page);
  else await e.irAlCierre(page, "levantar");
  await foto(`${P}-91-antes-de-levantar`);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(
    page
      .getByRole("heading", { name: /pedido levantado/i })
      .or(page.getByTestId("error-al-levantar")),
  ).toBeVisible({ timeout: 40_000 });
  if (await page.getByTestId("error-al-levantar").isVisible()) {
    await foto(`${P}-92-rechazo`);
    throw new Error(`RECHAZO: ${await page.getByTestId("error-al-levantar").innerText()}`);
  }
  const envio = page.getByTestId("envio-al-punto-de-venta");
  await expect(envio).toBeVisible({ timeout: 20_000 });
  const t1 = Date.now();
  await page.getByTestId("mandar-al-punto-de-venta").click();
  await expect(
    page.getByTestId("envio-pv-listo").or(envio.getByRole("button", { name: /Reintentar/ })),
  ).toBeVisible({ timeout: 180_000 });
  await foto(`${P}-93-enviado`);
  const txt = (await envio.innerText()).replace(/\s+/g, " ");
  log(
    `ENVÍO (${((Date.now() - t1) / 1000).toFixed(1)} s; pedido completo ${((Date.now() - t0) / 60000).toFixed(1)} min):`,
    txt,
  );
  return /PB (\d+)/.exec(txt)?.[1] ?? null;
}
