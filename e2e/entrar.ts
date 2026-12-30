import { expect, type Locator, type Page } from "@playwright/test";

/* ENTRAR · la única puerta por la que las pruebas llegan a la bienvenida, y
 * el único lugar donde vive la navegación del pedido.
 *
 * POR QUÉ EXISTE. Cada vez que el rediseño mueve una pantalla, las pruebas que
 * la cruzan para llegar a lo que de verdad comprueban (un monto, un bloqueo,
 * la firma) se caían todas a la vez, cada una con su propia copia del camino.
 * Ahora el camino está aquí y se cambia en un solo lugar.
 *
 * «El pedido se cose» (2026-09-30): ya no hay umbral «Toca para empezar el
 * pedido». `/` abre directo en la pregunta «¿Ya es cliente o es la primera
 * vez?» con dos burbujas.
 *
 * LA HIDRATACIÓN. El HTML del servidor trae las burbujas, pero sin manejador
 * hasta que React hidrata: un clic en ese hueco se pierde EN SILENCIO (en dev
 * pasa siempre; en preview, bajo carga). `src/routes/__root.tsx` pone
 * `data-hidratado` en <html> desde un efecto, y aquí se espera ese HECHO, no
 * un reloj. Aun así los toques de puerta se reintentan con `toPass`: se
 * afirma el destino, no el clic. */

/** El título del comprobante al cerrar (bitácora CIE-02, 4-dic-2026): «Pedido
 *  levantado» sólo sale con folio del ERP. Sin ERP en la prueba, la pantalla
 *  dice con verdad que el pedido va en camino, en cola o que no llegó. */
export const TITULO_DEL_COMPROBANTE =
  /pedido levantado|mandando el pedido|pedido en cola|todavía no llega|pedido no registrado|no sabemos si el pedido/i;

/** El botón que la bienvenida siempre tiene. */
const puertaAbierta = (page: Page) => page.getByRole("button", { name: /es la primera vez/i });

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/** La compuerta «¿Qué lleva?» todavía sin contestar (2026-11-14). */
export const compuertaPendiente = (page: Page) =>
  page.locator('[data-testid="que-va-en-la-posicion"][data-pendiente="si"]');

const conCompuertaPorOmision = new WeakSet<Page>();
/** COMPUERTA ESTRICTA «LOGOTIPO · TEXTO» (Diego, 2026-11-14). La pantalla ya
 *  no elige nada por omisión; casi toda la batería prueba el camino del
 *  logotipo, así que aquí, como lo haría quien atiende, se contesta
 *  «Logotipo» cada vez que la compuerta aparece cerrada. Las pruebas de la
 *  compuerta o de textos lo quitan con `sinCompuertaPorOmision` y eligen
 *  ellas (`elegirLogotipo` / `elegirTexto`). Que «Un texto» se toque después
 *  sigue funcionando: sin logotipo puesto, cambiar a texto no pierde nada. */
export async function compuertaPorOmision(page: Page): Promise<void> {
  if (conCompuertaPorOmision.has(page)) return;
  conCompuertaPorOmision.add(page);
  await page.addLocatorHandler(
    compuertaPendiente(page),
    async () => {
      await page.getByTestId("que-va-logotipo").click();
    },
    { noWaitAfter: true },
  );
}
export async function sinCompuertaPorOmision(page: Page): Promise<void> {
  conCompuertaPorOmision.add(page);
  await page.removeLocatorHandler(compuertaPendiente(page));
}
/** Contesta la compuerta con «Logotipo». */
export async function elegirLogotipo(page: Page): Promise<void> {
  await page.getByTestId("que-va-logotipo").click();
  await expect(page.getByTestId("que-va-logotipo")).toHaveAttribute("aria-pressed", "true");
}
/** Contesta la compuerta con «Texto» y espera el editor del texto. */
export async function elegirTexto(
  page: Page,
  clave: "LG006A" | "LG007A" | null = "LG006A",
): Promise<void> {
  /* v48 · lo elegido se pliega (Diego, 2026-12-02): si ya se contestó
   * «Logotipo», la pregunta está plegada; «Atrás» (aquí, el del navegador) la
   * vuelve a abrir. */
  const que = page.getByTestId("que-va-en-la-posicion");
  if ((await que.getAttribute("data-plegada").catch(() => null)) === "si") {
    await page.goBack();
    await expect(que).toHaveAttribute("data-plegada", "no");
  }
  await page.getByTestId("que-va-texto").click();
  /* 2026-11-23 · Lo PRIMERO del texto es su clave (1 o 2 renglones), sin
   * preseleccionar: sin clave todavía no hay editor. */
  await expect(page.getByTestId("clave-del-texto")).toHaveAttribute("data-pendiente", "si");
  await expect(page.getByTestId("texto-completo")).toHaveCount(0);
  if (clave == null) return;
  await page.getByTestId(`clave-texto-${clave}`).click();
  await expect(page.getByTestId("texto-completo")).toBeVisible();
}

/* UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche). Al llegar un
 * logotipo se ve UNA tarjeta «Así quedó · N hilos» (`tarjeta-del-logotipo`)
 * con [Usar] (`tarjeta-usar`, directo al estudio) y [Corregir]
 * (`tarjeta-corregir`, al arreglo). Sustituye «¿Así está bien?»
 * (`resultado-del-logotipo` / `resultado-seguir`) → «Estudio de hilos»
 * (`hilos-continuar`). El resultado viejo sigue en dos casos (la foto pide
 * volver a tomarse, o hay propuesta de vector): por eso los ayudantes aceptan
 * cualquiera de los dos, y nunca ambos a la vez (`Logo.tsx`). */

/** La pregunta del logotipo que llegó: la tarjeta o, en sus excepciones, el
 *  resultado de siempre. */
export const logotipoListo = (page: Page | Locator) =>
  page.getByTestId("tarjeta-del-logotipo").or(page.getByTestId("resultado-del-logotipo")).first();
/** El botón que acepta el logotipo: [Usar] de la tarjeta, o «Listo, seguir». */
export const botonUsarLogotipo = (page: Page | Locator) => {
  atajoTuLogo("page" in page && typeof page.page === "function" ? page.page() : (page as Page));
  return page.getByTestId("tarjeta-usar").or(page.getByTestId("resultado-seguir")).first();
};

/* «TU LOGO» EN LAS PRUEBAS QUE NO LO PRUEBAN (comentario 22, 2026-12-21).
 * El paso nuevo sale entre [Usar] y los hilos. Las pruebas de antes cruzan el
 * logotipo con su propio camino y no lo conocen: un manejador de Playwright,
 * puesto una vez por página, escribe el nombre si viene vacío y toca
 * «Continuar» cada vez que «Tu logo» aparece. Lo pone cualquier ayuda de este
 * archivo que lleve al camino del logotipo. Las pruebas DE «Tu logo» (v125,
 * v126, v138) lo quitan con `sinAtajoTuLogo(page)` antes de subir. */
const TU_LOGO_CONTINUAR = "tu-logo-continuar";
const conAtajo = new WeakSet<Page>();
const sinAtajo = new WeakSet<Page>();
function atajoTuLogo(page: Page): void {
  if (conAtajo.has(page) || sinAtajo.has(page)) return;
  conAtajo.add(page);
  void page
    .addLocatorHandler(page.getByTestId(TU_LOGO_CONTINUAR), async (continuar) => {
      const campo = page.getByTestId("tu-logo-nombre");
      if ((await campo.count()) > 0 && !(await campo.inputValue()).trim())
        await campo.fill("LOGOTIPO DE PRUEBA");
      await continuar.click();
    })
    .catch(() => {
      /* la página ya se cerró */
    });
}
export async function sinAtajoTuLogo(page: Page): Promise<void> {
  sinAtajo.add(page);
  if (conAtajo.has(page)) {
    conAtajo.delete(page);
    await page.removeLocatorHandler(page.getByTestId(TU_LOGO_CONTINUAR));
  }
}
/** El botón que abre el arreglo: [Corregir] de la tarjeta o del resultado. */
export const botonCorregirLogotipo = (page: Page | Locator) =>
  page.getByTestId("tarjeta-corregir").or(page.getByTestId("resultado-corregir")).first();

/** LOS HILOS, EN EL MISMO PROCESO (Diego, 2026-12-14): tras [Usar] aparece
 *  «Ahora, los hilos de tu logotipo». Lo cruza con «Elegir después» si sale
 *  (en lote, o con un logotipo del índice, no sale: por eso no se exige).
 *  Devuelve si lo cruzó. */
export async function cruzarLosHilos(page: Page, espera = 4000): Promise<boolean> {
  atajoTuLogo(page);
  const despues = page.getByTestId("hilos-despues");
  const encadenado = await despues
    .waitFor({ state: "visible", timeout: espera })
    .then(() => true)
    .catch(() => false);
  if (!encadenado) return false;
  await despues.click();
  await expect(despues).toHaveCount(0, { timeout: 15_000 });
  return true;
}

/** «TU LOGO» (comentario 22, 2026-12-21): tras [Usar] de la tarjeta sale
 *  «Tu logo» (nombre obligatorio, Ancho × Largo, recorte). Escribe el nombre
 *  si viene vacío y toca «Continuar», que abre los hilos. Si no sale (lote,
 *  logotipo del índice), no hace nada. Devuelve si lo cruzó. */
export async function pasarTuLogo(
  page: Page,
  nombre = "LOGOTIPO DE PRUEBA",
  espera = 4000,
): Promise<boolean> {
  const tu = page.getByTestId("tu-logo");
  const sale = await tu
    .waitFor({ state: "visible", timeout: espera })
    .then(() => true)
    .catch(() => false);
  if (!sale) return false;
  const campo = page.getByTestId("tu-logo-nombre");
  if (!(await campo.inputValue()).trim()) await campo.fill(nombre);
  await page.getByTestId("tu-logo-continuar").click();
  await expect(tu).toHaveCount(0, { timeout: 15_000 });
  return true;
}

/** Toca [Usar] y llega al estudio. Si el camino de excepción abre el «Estudio
 *  de hilos» de antes, lo cruza con su «Siguiente: dónde va». */
export async function aceptarLogotipo(
  page: Page,
  opciones: { timeout?: number } = {},
): Promise<void> {
  const usar = botonUsarLogotipo(page);
  await expect(usar).toBeVisible({ timeout: opciones.timeout ?? 120_000 });
  const eraTarjeta = (await page.getByTestId("tarjeta-usar").count()) > 0;
  await usar.click();
  if (eraTarjeta) {
    await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(0, { timeout: 15_000 });
    /* C22: antes de los hilos, «Tu logo» (nombre + Continuar). */
    await pasarTuLogo(page);
    /* LOS HILOS, EN EL MISMO PROCESO (Diego, 2026-12-14): [Usar] abre el
     * estudio de hilos de ese logotipo; «Elegir después» sigue sin tocarlos.
     * En lote ([Usar todos]) no aparece: por eso se espera sin exigirlo. */
    const despues = page.getByTestId("hilos-despues");
    const encadenado = await despues
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (encadenado) await despues.click();
    return;
  }
  const hilos = page.getByTestId("hilos-continuar");
  const hayHilos = await hilos
    .waitFor({ state: "visible", timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (hayHilos) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  }
}

const conTodasLasSucursales = new WeakSet<Page>();
/** «SÓLO LOS DE LA SUCURSAL» POR OMISIÓN (Diego, 2026-12-14). La sesión de
 *  prueba es de PRUEBAS, las pruebas corren sin ERP y el índice guardado es de
 *  NORTE: el buscador de logotipos sale vacío con el aviso «No se pudieron
 *  consultar…». Quien atiende tocaría «Buscar en todas las sucursales»; aquí
 *  se hace lo mismo cada vez que ese aviso aparece. La prueba que quiera ver
 *  el aviso lo quita con `sinTodasLasSucursalesPorOmision`. */
export async function todasLasSucursalesPorOmision(page: Page): Promise<void> {
  if (conTodasLasSucursales.has(page)) return;
  conTodasLasSucursales.add(page);
  await page.addLocatorHandler(
    page.getByTestId("sin-logotipos-de-la-sucursal"),
    async () => {
      const todas = page.getByTestId("todas-las-sucursales");
      if ((await todas.getAttribute("aria-checked").catch(() => null)) === "false")
        await todas.click();
    },
    { noWaitAfter: true },
  );
}
export async function sinTodasLasSucursalesPorOmision(page: Page): Promise<void> {
  conTodasLasSucursales.add(page);
  await page.removeLocatorHandler(page.getByTestId("sin-logotipos-de-la-sucursal"));
}

/** Espera a que React haya hidratado la página (ver `__root.tsx`). */
export async function esperarHidratado(page: Page): Promise<void> {
  await compuertaPorOmision(page);
  await todasLasSucursalesPorOmision(page);
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-hidratado"), null, {
    timeout: 30_000,
  });
}

/** Deja la bienvenida tocable. Vale igual después de un `reload()`. Conserva
 *  el nombre de cuando había umbral para no tocar a quien lo usa. */
export async function cruzarUmbral(page: Page): Promise<void> {
  await esperarHidratado(page);
  await expect(puertaAbierta(page)).toBeVisible({ timeout: 20_000 });
}

/** LA SESIÓN DE LAS PRUEBAS (2026-12-07). Desde que la plataforma pide inicio
 *  de sesión, la tablet de las pruebas ya trae una abierta: la cuenta de
 *  pruebas JBARRIOS en la sucursal PRUEBAS, como la dejaría `abrirSesion`
 *  (`src/lib/sesion.ts`). La pantalla de acceso se prueba aparte, sin esto.
 *  No pisa una sesión que la prueba haya puesto o borrado a propósito
 *  (`unitam:sin-sesion` = la prueba quiere ver el acceso). */
export async function sembrarSesion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem("unitam:sin-sesion") !== null) return;
      if (localStorage.getItem("unitam:sesion") !== null) return;
      const pruebas = { clave: "PRUEBAS", nombre: "PRUEBAS", serie: "PB", almacen: "C-PRUEBA" };
      const norte = { clave: "NORTE", nombre: "NORTE", serie: "N-", almacen: "" };
      const ahora = Date.now();
      localStorage.setItem(
        "unitam:sesion",
        JSON.stringify({
          v: 2,
          firma: "sesion-de-prueba",
          envioReal: false,
          vendedores: [],
          vendedor: "",
          usuario: {
            clave: "JBARRIOS",
            nombre: "SISTEMAS-MERCADOTECNIA",
            puesto: "04",
            nombrePuesto: "VENDEDORA CALLE",
            idPerfil: 4,
            perfil: "CEDIS",
            esAgente: true,
          },
          sucursal: pruebas,
          sucursales: [norte, pruebas],
          permisos: ["PEDIDOS", "CLIENTES", "SOL_LOGOTIPOS"],
          desde: ahora,
          vence: ahora + 12 * 60 * 60 * 1000,
        }),
      );
      if (localStorage.getItem("unitam:sucursal") === null)
        localStorage.setItem("unitam:sucursal", "PRUEBAS");
    } catch {
      /* sin storage: la prueba verá la pantalla de acceso */
    }
  });
}

/** Abre la tablet en la bienvenida. Es el `goto("/")` de esta suite. */
export async function entrar(page: Page): Promise<void> {
  atajoTuLogo(page);
  await sembrarSesion(page);
  /* QUIÉN ATIENDE YA BLOQUEA (auditoría UX, punto 1: el ERP rechaza el pedido
   * sin vendedor, `UscVentaMostrador.cs:699`). La tablet de mostrador lo
   * recuerda en `unitam:agente`; aquí se deja puesto como en una tablet ya
   * usada, salvo que la prueba lo haya puesto o borrado a propósito. */
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem("unitam:agente") === null)
        localStorage.setItem("unitam:agente", "PRUEBAS");
      /* El catálogo abre en carrusel desde el 2026-12-16 (pantalla touch). Las
       * pruebas de siempre tocan las tarjetas de la cuadrícula: se deja esa vista,
       * salvo que la prueba haya elegido otra (v118 prueba el carrusel). */
      if (localStorage.getItem("unitam:catalogo-vista") === null)
        localStorage.setItem("unitam:catalogo-vista", "cuadricula");
    } catch {
      /* sin storage: la prueba verá el bloqueo */
    }
  });
  await page.goto("/");
  await cruzarUmbral(page);
}

/** Toca una burbuja de la bienvenida y espera a que la pantalla cambie. La
 *  burbuja «vuela» antes de avanzar; con movimiento reducido es inmediato. */
export async function elegirCamino(page: Page, camino: "nuevo" | "registrado"): Promise<void> {
  const burbuja = page.getByRole("button", {
    name: camino === "nuevo" ? /es la primera vez/i : /ya es cliente/i,
  });
  /* Con un pedido a medias ofrecido, elegir camino lo descarta y desde el
   * 2026-10-16 eso se pregunta: aquí se acepta, como antes pasaba en silencio. */
  const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
  await expect(async () => {
    if ((await descartar.count()) > 0) await descartar.click({ timeout: 2000 });
    else if ((await burbuja.count()) > 0) await burbuja.click({ timeout: 2000 });
    await expect(burbuja).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

/** Contesta la caja de `ConfirmarAccion` que abrió un borrado: toca la acción
 *  en rojo (la que destruye) y espera a que la caja se cierre. */
export async function confirmarBorrado(page: Page): Promise<void> {
  const caja = page.getByRole("alertdialog");
  await expect(caja).toBeVisible();
  await caja.locator(".armazon-modal__perder").click();
  await expect(caja).toHaveCount(0);
}

/** El turno del correo del alta (obligatorio desde el 2026-11-06): lo escribe
 *  y sale con Enter. Espera a que aparezca. */
export async function escribirCorreo(page: Page, correo = "prueba@ejemplo.com"): Promise<void> {
  const campo = page.getByPlaceholder("correo@delcliente.com");
  await expect(campo).toBeVisible();
  await campo.fill(correo);
  await campo.press("Enter");
}

/**
 * EL ALTA RÁPIDA · desde la bienvenida hasta el catálogo, venta de mostrador.
 * El alta es un turno por escena (`momentos/BloqueCliente.tsx`): nombre →
 * WhatsApp → correo → «¿Lleva factura?». C44 (2026-12-21): SOLO «CONTINUAR»
 * AVANZA. El nombre, el WhatsApp y el correo salen con Enter (o «Seguir»); la
 * burbuja «Venta de mostrador» SELECCIONA y se queda: pasa con «Seguir», y el
 * alta completa abre el catálogo con su «Continuar» final.
 */
export async function altaRapida(
  page: Page,
  nombre = "CLIENTE DE PRUEBA",
  telefono = "8331234567",
  correo = "prueba@ejemplo.com",
): Promise<void> {
  await abrirAltaClasica(page);
  const campoNombre = page.getByPlaceholder(/nombre, empresa/i);
  await campoNombre.fill(nombre);
  await campoNombre.press("Enter");
  const tel = page.getByPlaceholder("833 123 4567");
  await expect(tel).toBeVisible();
  await tel.fill(telefono);
  await tel.press("Enter");
  await escribirCorreo(page, correo);
  await cerrarAltaDeMostrador(page);
}

/** Comentario 14 (2026-12-21): el cliente nuevo arranca directo al catálogo y
 *  sus datos se piden al final. Las pruebas de siempre siguen capturándolo AL
 *  INICIO, que sigue valiendo: la flecha «Atrás» desde el catálogo abre el
 *  alta. Deja el campo del nombre a la vista. El camino nuevo lo prueba v123. */
export async function abrirAltaClasica(page: Page): Promise<void> {
  await elegirCamino(page, "nuevo");
  const campoNombre = page.getByPlaceholder(/nombre, empresa/i);
  await expect(buscador(page)).toBeVisible({ timeout: 25_000 });
  await expect(async () => {
    /* Con el teclado en pantalla abierto (Touch), tapa la barra de abajo:
     * Escape lo cierra primero. */
    if ((await page.getByTestId("teclado-en-pantalla").count()) > 0)
      await page.keyboard.press("Escape");
    if ((await campoNombre.count()) === 0)
      await page
        .getByRole("button", { name: "Atrás", exact: true })
        .first()
        .click({ timeout: 2000 });
    await expect(campoNombre).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

/** C44 · «Venta de mostrador» selecciona; «Seguir» pasa el turno (y el de la
 *  clave, si aparece); el «Continuar» final abre el catálogo. */
export async function cerrarAltaDeMostrador(page: Page): Promise<void> {
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  const seguir = page.getByRole("button", { name: "Seguir", exact: true });
  const continuar = page.getByTestId("cliente-continuar");
  await expect(async () => {
    if ((await continuar.count()) > 0) await continuar.click({ timeout: 2000 });
    else if (
      (await mostrador.count()) > 0 &&
      (await mostrador.getAttribute("aria-pressed")) !== "true"
    )
      await mostrador.click({ timeout: 2000 });
    else if ((await seguir.count()) > 0) await seguir.first().click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
}

/** C44 · [Usar todos] ya no avanza solo: cada tarjeta lista espera su
 *  «Continuar con el siguiente» / «Continuar al estudio». Toca hasta que la
 *  tira del estudio tenga `cuantos` logotipos. */
export async function usarTodosYContinuar(page: Page, cuantos: number): Promise<void> {
  await page.getByTestId("lote-usar-todos").click();
  const para = page.getByTestId("logotipo-para-asignar");
  const usar = page.getByTestId("tarjeta-usar");
  await expect(async () => {
    if ((await usar.count()) > 0) await usar.first().click({ timeout: 2000 });
    await expect(para).toHaveCount(cuantos, { timeout: 3000 });
  }).toPass({ timeout: 180_000 });
}

/** Entra y da de alta un cliente nuevo de mostrador: deja el catálogo abierto. */
export async function clienteNuevo(page: Page, nombre = "CLIENTE DE PRUEBA"): Promise<void> {
  await entrar(page);
  await altaRapida(page, nombre);
}

/** Busca `sku` en el catálogo, abre su hoja, pone `piezas` en la primera
 *  talla y lo manda al carrito. */
/** «Agregar al pedido». Si la tienda tiene piezas, el primer toque pregunta de
 *  dónde salen (Diego, 2026-12-30) y el segundo confirma la propuesta. */
export async function agregarDeLaFicha(page: Page | Locator): Promise<void> {
  const boton = page.getByTestId("agregar-al-pedido");
  await boton.click();
  const deDonde = await page
    .getByTestId("rejilla-surtido")
    .waitFor({ state: "visible", timeout: 600 })
    .then(() => true)
    .catch(() => false);
  if (deDonde) await boton.click();
}

export async function alCarrito(page: Page, sku: string, piezas = 2): Promise<void> {
  await buscador(page).fill(sku);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await abrirTalla(page);
  await expect(talla).toBeVisible();
  await talla.fill(String(piezas));
  await agregarDeLaFicha(page);
  /* «Al carrito» cierra la ficha sola (Diego, 2026-10-19) y el catálogo
   * avisa lo que entró. `cerrarFicha` no falla si ya se cerró. */
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  await cerrarFicha(page);
  await borradorGuardado(page, sku);
}

/** El borrador se guarda al dejar de escribir (`ESPERA_DEL_BORRADOR_MS`, 400 ms):
 *  las pruebas que lo siembran esperan a que la prenda ya esté en el disco.
 *  `sku` puede ser un término de búsqueda («polo»): se compara sin mayúsculas. */
export async function borradorGuardado(page: Page, sku: string): Promise<void> {
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => localStorage.getItem("unitam:borrador") ?? "")).toUpperCase(),
      { timeout: 5_000 },
    )
    .toContain(sku.toUpperCase());
}

/** Cierra la ficha de la prenda con su botón «Cerrar» y espera el catálogo. */
export async function cerrarFicha(page: Page): Promise<void> {
  const cerrar = page
    .locator("section.prendas-hoja")
    .getByRole("button", { name: "Cerrar", exact: true });
  /* Desde el 2026-10-19 «Al carrito» ya la cierra: sólo se toca si sigue abierta. */
  if ((await cerrar.count()) > 0) await cerrar.click().catch(() => undefined);
  await expect(page.getByTestId("agregar-al-pedido")).toHaveCount(0);
}

/** Los sub-pasos del cierre (`PASOS_DEL_CIERRE` en Paso4Cerrar.tsx). Con
 *  bordado: pedido → firma (con «Levantar» abajo); sin bordado: pedido →
 *  levantar. Sin pantalla de cobro desde el 2026-10-28. */
export type PasoDelCierre = "pedido" | "firma" | "levantar";

/** El encabezado por el que se sabe que se está en el cierre. */
export const encabezadoDelCierre = (page: Page) =>
  page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i });

/** La sección del cierre. Desde el 2026-11-24 el resumen y la firma son UNA
 *  pantalla (`cierre-subpaso`); «firma»/«levantar» son secciones de ella
 *  (`data-pasos`). El localizador es la pantalla entera mientras la sección
 *  exista en este pedido. */
export const subPasoDelCierre = (page: Page, paso: PasoDelCierre) =>
  paso === "pedido"
    ? page.locator('[data-testid="cierre-subpaso"]')
    : page.locator(`[data-testid="cierre-subpaso"][data-pasos~="${paso}"]`);

/** Lleva a una sección del cierre: ya no hay «Sí, así va» ni «Continuar»
 *  (Diego, 2026-11-24): sólo se trae la sección a la vista. Devuelve si esa
 *  sección existe en este pedido. */
export async function irAlCierre(page: Page, paso: PasoDelCierre): Promise<boolean> {
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  const capas = page.getByTestId("cierre-subpaso");
  await expect(capas).toHaveCount(1);
  const pasos = ((await capas.getAttribute("data-pasos")) ?? "").split(" ");
  if (!pasos.includes(paso)) return false;
  if (paso !== "pedido") await page.getByTestId("cierre-firmar").scrollIntoViewIfNeeded();
  await expect(subPasoDelCierre(page, paso)).toBeVisible();
  return true;
}

/** ¿Este pedido tiene el sub-paso de la firma (sólo con bordado)? */
export async function hayFirmaEnElCierre(page: Page): Promise<boolean> {
  const capas = page.getByTestId("cierre-subpaso");
  await expect(capas).toHaveCount(1);
  return ((await capas.getAttribute("data-pasos")) ?? "").split(" ").includes("firma");
}

/** «¿Cuándo lo entregamos?» salió del cierre (2026-09-30): la fecha la acuerda
 *  el NT. Se conserva la firma para no tocar cada llamada; no hace nada. */
export async function aceptarFecha(_page: Page, _fecha = "2026-12-24"): Promise<void> {}

/**
 * EL TOQUE DEL CONSENTIMIENTO, sobre la caja que lo dice. A 1920×1080 el
 * `<label>` que envuelve la casilla queda encima de ella al medir el punto de
 * toque y `check()` reintentaba hasta agotar el reloj («label intercepts
 * pointer events»); la persona toca la caja entera, y eso es lo que se hace
 * aquí. Sigue siendo UN toque propio y se comprueba que la casilla quedó
 * marcada: no se preselecciona nada.
 */
export async function aceptarConsentimiento(page: Page): Promise<void> {
  const casilla = page.getByTestId("consentimiento-casilla");
  await expect(casilla).not.toBeChecked();
  await page.locator("label").filter({ has: casilla }).click();
  await expect(casilla).toBeChecked();
}

/** Consentimiento → firmar → trazo → «Listo» (sub-paso «firma»). Toques
 *  separados de la cadena de evidencia; no se fusionan. Desde el 2026-12-21 la
 *  firma es de varios trazos: levantar el dedo no la termina, «Listo» sí. */
export async function firmarElBordado(page: Page): Promise<void> {
  await irAlCierre(page, "firma");
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  await expect(page.getByText(/huella\s+[0-9a-f]{8}/i)).toBeVisible({ timeout: 20_000 });
  const lienzo = page.locator("canvas.touch-none").first();
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  await page.mouse.move(caja.x + 30, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width - 40, caja.y + caja.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await page.getByTestId("firma-lista").click();
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
}

/** TELA DE MUESTRA (2026-10-28): ya no hay botón que confirmar; la tablet la
 *  elige y la confirma sola. Comprueba que quedó confirmada. Sin logotipo
 *  nuevo no hay sección y no hace nada. */
export async function confirmarTelaDeMuestra(page: Page): Promise<void> {
  const enEsta = page.getByTestId("telas-de-muestra");
  if ((await enEsta.count()) === 0) {
    if (!(await irAlCierre(page, "pedido"))) return;
  }
  const telas = page.getByTestId("telas-de-muestra");
  if ((await telas.count()) === 0) return;
  await expect(telas).toHaveAttribute("data-confirmacion", "confirmada");
}

/** Del cierre al folio: fecha, tela de muestra (si hay logotipo nuevo), firma
 *  (si hay bordado), cobro de hoy (si hay total) y «Levantar el pedido». */
export async function firmarYLevantar(
  page: Page,
  opciones: { fecha?: string } = {},
): Promise<void> {
  await aceptarFecha(page, opciones.fecha);
  await confirmarTelaDeMuestra(page);
  /* Con bordado, «Levantar» vive bajo la firma (Diego, 2026-10-28). */
  if (await hayFirmaEnElCierre(page)) await firmarElBordado(page);
  else await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible({
    timeout: 20_000,
  });
}

/** Comprueba el apartado de hoy: ya viene asentado con tarjeta, sin tocar nada.
 *
 *  SIN PAGO EL PEDIDO NO SE LEVANTA, como en el ERP: la pantalla de pedidos
 *  no guarda un apartado en cero (`UscPedidosEdit.cs:1474-1479`). Antes estas
 *  pruebas levantaban pedidos sin un peso cobrado porque la tablet solo
 *  avisaba; ahora el botón lo frena y el servidor también. */
export async function cobrarLoDeHoy(page: Page): Promise<void> {
  /* La pantalla del cobro salió (Diego, 2026-10-28): el apartado se asienta
   * solo y la factura ya no se pregunta. Se conserva para no tocar cada prueba. */
  if (!(await hayFirmaEnElCierre(page))) await irAlCierre(page, "levantar");
}

/**
 * EL ESTUDIO YA NO PREGUNTA QUÉ PRENDAS LLEVAN BORDADO (v39). Esa pregunta era
 * el paso 1 y se quitó: el estudio abre directo en «¿Dónde va el bordado?»
 * sobre la prenda con la que se llegó, y cuáles más lo llevan se decide en el
 * cierre (interruptor «Aplicar a todas las familias»). Se conserva el nombre
 * para no tocar a cada prueba que lo llama; ahora solo comprueba que no hay
 * nada que contestar antes de elegir la parte.
 */
export async function pasarPrendas(page: Page): Promise<void> {
  /* LOGOTIPO PRIMERO (2026-10-15): el estudio abre en 4.1 Logotipo; la
   * pestaña «Posición» llega después de elegirlo (`asignarPosicion`). Aquí
   * solo se comprueba que no hay pregunta de prendas antes. */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await expect(page.getByTestId("paso-1")).toHaveCount(0);
  await expect(page.getByText("¿Qué prendas van a llevar bordado?")).toHaveCount(0);
}

/**
 * ABRIR EL ESTUDIO DE UNA PRENDA DESDE EL CARRITO: el botón del renglón
 * («Personalizar logotipo», un solo botón desde el 2026-11-30) lleva al estudio en ESA prenda.
 */
/** El único «Personalizar logotipo» del carrito (30-nov noche): con prendas
 *  por definir es `personalizar-el-bordado`; con 0 logotipos, el principal
 *  fijo `editar-logotipo-nuevo` (2026-12-01). */
export const personalizarDelCarrito = (hoja: Locator) =>
  hoja.getByTestId("personalizar-el-bordado").or(hoja.getByTestId("editar-logotipo-nuevo")).first();

export async function marcarDesdeElCarrito(
  page: Page,
  nombre: RegExp,
  { irAlEstudio = true }: { irAlEstudio?: boolean } = {},
): Promise<void> {
  const hoja = page.getByTestId("panel-del-pedido");
  /* «Ver carrito y continuar» abre la hoja en el render siguiente: leer
   * `isVisible()` al instante daba falso y el toque al CARRITO caía en el velo
   * de la hoja ya abierta (la prueba se colgaba; a una persona no le pasa). */
  await hoja.waitFor({ state: "visible", timeout: 1500 }).catch(() => {});
  if (!(await hoja.isVisible())) await page.getByTestId("abrir-pedido").click();
  await expect(hoja).toBeVisible();
  /* Sin «Lleva / Sin bordado» desde el 2026-11-23 (Diego): el renglón trae su
   * botón azul al estudio y la prenda lleva bordado cuando el estudio le
   * define uno. `irAlEstudio: false` ya no marca nada: sólo deja el carrito
   * abierto con la prenda a la vista. */
  const renglon = hoja.getByTestId("carrito-partida").filter({ hasText: nombre }).first();
  await expect(renglon).toBeVisible();
  if (!irAlEstudio) return;
  /* SIN BOTÓN POR PRENDA (Diego, 30-nov noche): el carrito tiene UN solo
   * «Personalizar logotipo», el grande, que abre la prenda que falta (o la
   * última marcada). Abajo se comprueba que abrió `nombre`. */
  await personalizarDelCarrito(hoja).click();
  /* LOGOTIPO PRIMERO (2026-10-15): el estudio abre en 4.1, no en «Dónde va». */
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute("data-descripcion", nombre);
}

/** LAS TALLAS SE ELIGEN ANTES DE ESCRIBIR. La hoja de la prenda enseña una
 *  rejilla de tallas (`chip-talla`) y solo la que se toca despliega su campo
 *  «Cantidad exacta talla …». Toca la talla `indice` si todavía no hay ningún
 *  campo a la vista, y devuelve el primer campo. Con una sola talla (unitalla)
 *  el campo ya está abierto y no se toca nada.
 *
 *  `indice` puede ser el NOMBRE de la talla («CH»). Hace falta desde el volcado
 *  real del ERP (7f0a555): la primera talla del Polo es XS y la posición de
 *  pecho izquierdo no tiene medida capturada para XS (tiene 0L, 0M, 2L, CH,
 *  XL), así que el estudio dice «Consulta a Bordados» en vez de la respuesta
 *  y el bastidor. Eso es correcto; la prueba del ajuste necesita una talla
 *  con medida. */
export async function abrirTalla(page: Page, indice: number | string = 0) {
  const campo = page.getByLabel(/Cantidad exacta talla/i).first();
  const chips = page.getByTestId("chip-talla");
  await expect(chips.first().or(campo).first()).toBeVisible();
  if ((await campo.count()) === 0 && (await chips.count()) > 0)
    await (
      typeof indice === "string"
        ? chips.and(page.getByRole("button", { name: `Talla ${indice}`, exact: true }))
        : chips.nth(indice)
    ).click();
  await expect(campo).toBeVisible();
  return campo;
}

/** El punto de `parte`: acepta el nombre viejo con guiones («Pecho-izquierdo»,
 *  el de la botonera que se fue el 2026-11-24) y el de la región («Pecho
 *  izquierdo»); la espalda por vista se llama «Espalda#<clave>». */
export function selectorDelPunto(prefijo: string, parte: string): string {
  const n = parte.replace(/-/g, " ");
  return `${prefijo}[data-punto-parte="${n}"], ${prefijo}[data-punto-parte^="${n}#"]`;
}

/** Toca el punto verde LIBRE de `parte` (o el primero libre): pone el
 *  logotipo tomado en la posición más usada de esa región (Diego, 2026-11-24). */
export async function tocarPunto(page: Page, parte?: string): Promise<void> {
  const punto = parte
    ? page.locator(selectorDelPunto("button", parte))
    : page.locator("button[data-punto-parte]");
  /* PUNTOS POR VISTA (2026-11-24): la región sólo se dibuja en la vista que el
   * ERP le da (`pvuVistasTiposPrenda`); si no está en la que se ve, se gira la
   * prenda como lo haría quien atiende. */
  if (parte) {
    await punto
      .first()
      .waitFor({ state: "visible", timeout: 5000 })
      .catch(() => {});
    for (const vista of ["Espalda", "Frente", "Lateral derecho", "Lateral izquierdo"]) {
      if (await punto.first().isVisible()) break;
      const boton = page.getByRole("button", { name: vista, exact: true });
      if ((await boton.count()) === 0) continue;
      await boton.first().click();
      await punto
        .first()
        .waitFor({ state: "visible", timeout: 1000 })
        .catch(() => {});
    }
  }
  await expect(punto.first()).toBeVisible({ timeout: 15_000 });
  await punto.first().click();
  /* TOCAR PREGUNTA IGUAL QUE SOLTAR (Diego, 2026-12-04): si la zona tiene
   * varias posiciones de logotipo sale «¿En cuál posición exacta?»; se elige
   * la primera (la más usada), que es donde caía antes el toque. */
  const menu = page.getByTestId("menu-del-punto");
  if (
    await menu
      .waitFor({ state: "visible", timeout: 1200 })
      .then(() => true)
      .catch(() => false)
  ) {
    const r = menu.locator(
      '[data-testid="menu-del-punto-renglon"]:enabled, [data-testid="menu-del-punto-texto"]:enabled',
    );
    if (await r.count()) {
      await r.first().click();
      await confirmarPosicionPocoUsada(page);
    } else await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
}

/** ALARMA DE POSICIÓN POCO USADA (Diego, 9-dic-2026): si al elegir una posición
 *  sale «Posición poco usada: revísala», se confirma («Sí, es esta posición»).
 *  Devuelve si hubo alarma. */
export async function confirmarPosicionPocoUsada(page: Page): Promise<boolean> {
  const si = page.getByTestId("alarma-posicion-confirmar");
  const hubo = await si
    /* Con la máquina cargada la alarma tarda más de 600 ms en salir y el
     * pedido se quedaba sin esa clave (2026-12-15). No más de 1 s: el acercamiento
     * de la cámara dura 1.6 s y hay pruebas que lo miden justo después. */
    .waitFor({ state: "visible", timeout: 1000 })
    .then(() => true)
    .catch(() => false);
  if (hubo) await si.click();
  return hubo;
}

/** Abre el menú del punto (clic derecho) y elige el renglón de `clave` (o el
 *  primero): el bordado queda en ESA subposición. */
export async function elegirEnElMenuDelPunto(
  page: Page,
  parte: string,
  clave?: string,
): Promise<void> {
  await page.locator(`[data-punto-parte="${parte}"]`).first().click({ button: "right" });
  const menu = page.getByTestId("menu-del-punto");
  await expect(menu).toBeVisible();
  if (clave && (await menu.locator(`[data-clave="${clave}"]`).count()) === 0) {
    const todas = page.getByTestId("menu-del-punto-ver-todas");
    if (await todas.isVisible()) await todas.click();
  }
  const r = clave
    ? menu.locator(`[data-clave="${clave}"]`)
    : menu.locator('[data-testid="menu-del-punto-renglon"], [data-testid="menu-del-punto-texto"]');
  await r.first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toBeHidden();
}

/** SOLTAR EN UN PUNTO VERDE PREGUNTA LA POSICIÓN EXACTA (Diego, 30-nov: «la
 *  soltaba en un punto verde y ahí me preguntaba la posición específica»).
 *  Si al soltar salió el menú del punto, comprueba que es el de `parte` y elige
 *  `clave` (si ya la ocupa ese mismo logotipo, sólo lo cierra). Devuelve si
 *  hubo menú. */
export async function elegirAlSoltar(
  page: Page,
  parte: string | null,
  clave?: string,
): Promise<boolean> {
  const menu = page.getByTestId("menu-del-punto");
  if (
    !(await menu
      .waitFor({ state: "visible", timeout: 1000 })
      .then(() => true)
      .catch(() => false))
  )
    return false;
  if (parte) await expect(menu).toHaveAttribute("data-parte", parte);
  if (clave && (await menu.locator(`[data-clave="${clave}"]`).count()) === 0) {
    const todas = page.getByTestId("menu-del-punto-ver-todas");
    if (await todas.isVisible()) await todas.click();
  }
  const r = clave
    ? menu.locator(`[data-testid="menu-del-punto-renglon"][data-clave="${clave}"]`).first()
    : menu.locator('[data-testid="menu-del-punto-renglon"]:enabled').first();
  if ((await r.count()) && (await r.isEnabled())) {
    await r.click();
    await confirmarPosicionPocoUsada(page);
  } else await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  return true;
}

/** Arrastre real desde la tira hasta el centro (más dx, dy) de `destino`.
 *  Al tomar el logotipo la cámara regresa a la prenda completa: el punto se
 *  mide YA arrastrando, donde lo ve quien atiende. */
export async function arrastrarAlPunto(
  page: Page,
  destino: Locator,
  dx = 0,
  dy = 0,
  logo: Locator = page.getByTestId("logotipo-para-asignar").first(),
): Promise<void> {
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.waitForTimeout(700);
  const b = (await destino.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 14 });
  await page.mouse.up();
}

/**
 * PESTAÑA «POSICIÓN» DEL ESTUDIO DE BORDADO CON EL LOGOTIPO YA ELEGIDO. El
 * logotipo del 4.1 llega «sin posición»: se toca su tarjeta flotante (con uno
 * solo ya va tocado) y luego la posición. Toca la `parte` pedida o, sin ella,
 * la más usada de la primera parte que enseñe su top-5; y pasa a la pestaña
 * «Tamaño y ajustes».
 *
 * Desde el 2026-10-20 «Dónde va» y «Tamaño» son UN sub-paso («Estudio de
 * bordado», `SUBPASOS_DEL_ESTUDIO` en `paso3/Editor.tsx`) con dos pestañas;
 * `continuar-posiciones` ya no es «Siguiente: tamaño» sino la pestaña «Tamaño
 * y ajustes», deshabilitada mientras falte la posición (`puedeAjustar`).
 */
export async function asignarPosicion(page: Page, parte?: string): Promise<void> {
  const listo = page.getByTestId("continuar-posiciones");
  await expect(listo).toBeVisible();
  /* Desde el 2026-10-23 la pestaña ya no se apaga (el sistema coloca solo lo
   * que espera); con `parte`, la prueba la pone ella misma. */
  /* SUBIR NO ES ASIGNAR (Diego, 2026-10-26): ya nada se coloca solo al abrir
   * «Tamaño y ajustes». Sin `parte`, si ninguna parte lleva logotipo todavía,
   * la prueba pone uno ella misma (la más usada), como lo haría quien atiende. */
  /* LA BOTONERA DE POSICIONES SE FUE (Diego, 2026-11-24, orden 9): la posición
   * se asigna tocando el PUNTO VERDE de la prenda (`data-punto-parte`); el
   * ocupado es `posicion-ocupada-en-la-prenda` con la misma parte. */
  const sinPoner = parte
    ? (await page
        .locator(selectorDelPunto('[data-testid="posicion-ocupada-en-la-prenda"]', parte))
        .count()) === 0
    : (await page.getByTestId("posicion-ocupada-en-la-prenda").count()) === 0;
  /* SUBIR NO ES ASIGNAR (Diego, 2026-10-26; `alAjustes` en paso3/Editor.tsx):
   * abrir «Tamaño y ajustes» ya no coloca solo al logotipo que espera en la
   * bandeja, y la pestaña sigue encendida con él «Sin posición». Si alguno
   * espera, la prueba lo pone como lo haría quien atiende. */
  const esperando =
    (await page.locator('[data-testid="logotipo-para-asignar"][data-sin-posicion="si"]').count()) >
    0;
  if (sinPoner || esperando || (await listo.isDisabled())) {
    const logos = page.getByTestId("logotipo-para-asignar");
    if ((await logos.count()) > 1) await logos.first().click();
    await tocarPunto(page, parte);
  }
  await expect(listo).toBeEnabled();
  await listo.click();
  await expect(listo).toHaveAttribute("aria-selected", "true");
}

/**
 * SUB-PASOS DEL ESTUDIO (2026-10-20): Logotipo → Estudio de bordado (pestañas
 * Posición · Tamaño y ajustes) → Revisar y confirmar. «GENERAR MI BORDADO»
 * solo sale en la pestaña «Tamaño y ajustes»: del logotipo se sale con
 * «Siguiente: dónde va» (`siguiente-al-tamano`, nombre viejo) a la pestaña
 * «Posición», ahí se asigna la posición (`asignarPosicion`) y la pestaña
 * «Tamaño y ajustes» (`continuar-posiciones`, nombre viejo) abre el tamaño.
 *
 * Espera el HECHO (qué sub-paso está a la vista) en vez de un `isVisible()`
 * instantáneo, que leía la pantalla antes de que el estudio terminara de pintar.
 * No toca GENERAR: ese toque es de la persona y lo da cada prueba. `parte`
 * (p. ej. «Pecho izquierdo») es la que se asigna en «Dónde va»; sin ella, la
 * más usada.
 */
export async function alTamanoEnLaPrenda(page: Page, parte?: string): Promise<void> {
  const generar = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const listo = page.getByTestId("continuar-posiciones");
  /* UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07): mientras el resultado o la
   * sección de Hilos están abiertos, la barra esconde su «Siguiente»; se avanza
   * con «Listo, seguir» → Hilos → «Siguiente: tamaño en la prenda». */
  /* v46 · una tarjeta por logotipo: [Usar] lleva directo al estudio. */
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(generar.or(siguiente).or(listo).or(seguir).or(hilos).first()).toBeVisible({
    timeout: 15_000,
  });
  if (await seguir.isVisible()) {
    await seguir.click();
    await expect(hilos.or(generar).or(listo).first()).toBeVisible();
  }
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else if (await siguiente.isVisible()) {
    await expect(siguiente).toBeEnabled({ timeout: 15_000 });
    await siguiente.click();
  }
  await expect(generar.or(listo).first()).toBeVisible();
  /* Si «Tamaño y ajustes» ya es la pestaña abierta (la posición se asignó
   * antes, p. ej. con `asignarPosicion`), no se vuelve a «Posición»: los
   * puntos libres sólo se asignan ahí y esperarlos colgaba la prueba. */
  if ((await listo.isVisible()) && (await listo.getAttribute("aria-selected")) !== "true")
    await asignarPosicion(page, parte);
  await expect(generar).toBeVisible();
}

/**
 * LETRA Y COLOR DEL TEXTO (reglas del ERP, 2026-10-06): cada renglón con texto
 * lleva su tipo de letra del catálogo del ERP y su color; sin ellos «GENERAR»
 * no se habilita (`bloqueosDeTextos`). Elige lo primero de cada lista para los
 * renglones que haya, como lo haría quien atiende.
 */
export async function letraYColorDelTexto(page: Page): Promise<void> {
  for (let i = 1; i <= 3; i++) {
    /* Desde el 2026-10-16 la letra es una tarjeta (FUENTES_PARA_PRENDA) y
     * nace en la del ERP por omisión (14); sólo falta el hilo. */
    const color = page.getByLabel(`Color del renglón ${i}`);
    if ((await color.count()) === 0) break;
    /* Desde el 2026-11-23 el hilo son pastillas de color (radiogroup). */
    const c = color.first();
    if ((await c.evaluate((x) => x.tagName)) === "SELECT") await c.selectOption({ index: 1 });
    else if ((await c.getAttribute("aria-haspopup")) === "listbox") {
      /* Desde el 2026-12-21 la lista por renglón de `TextoBordado.tsx` es el
       * buscador único: se abre y se toca el primer hilo. */
      await c.click();
      await page.getByTestId("opcion-de-hilo").first().click();
    } else await c.getByRole("radio").first().click();
  }
}

/** «MARCA TU LOGOTIPO» (Diego, 2026-10-07): toda imagen que llega se marca
 *  antes del escáner. Los specs que no prueban esa etapa la cruzan sola con
 *  «Usar toda la imagen», que pasa la imagen INTACTA al pipeline: su salida es
 *  la misma de antes de la etapa. `e2e/v36-portal-recorte-manual.spec.ts`
 *  prueba el recuadro y «Procesar este logotipo».
 *
 *  Desde el 2026-10-19 (Diego) el paso 4.1 Logotipo ya no enseña el recorte:
 *  la foto de la tablet o del celular entra directo al camino automático. El
 *  recorte sigue sólo en /logotipo. El manejador no estorba donde no aparece:
 *  `addLocatorHandler` sólo actúa si el botón se ve, así que los specs siguen
 *  llamándolo igual. */
export async function cruzarElMarcado(page: Page): Promise<void> {
  /* `noWaitAfter`: con varias imágenes, tras cruzar una aparece el MISMO botón
   * para la siguiente; esperar a que se oculte colgaría la prueba. */
  await page.addLocatorHandler(
    page.getByTestId("recorte-toda"),
    async (b) => {
      await b.click();
    },
    { noWaitAfter: true },
  );
}

/** Acepta el aviso de RECODIFICACIÓN si aparece (Diego, 2026-10-16). El pedido
 *  de prueba es de PRUEBAS y el índice de logotipos es de NORTE: todo logotipo
 *  elegido del índice es de otra sucursal y pide «Usar y recodificar»
 *  (`AvisoDeRecodificacion.tsx`). Se espera corto: si no sale (misma sucursal,
 *  o el logotipo no vino del índice), se sigue. Mientras el ERP se consulta se
 *  ve «Revisando…»; eso se espera antes de decidir. */
/** VISTA PREVIA DEL LOGOTIPO (2026-12-21): tocar un logotipo del buscador abre
 *  su vista previa; elegirlo es «Utilizar este logotipo». Si la vista no se
 *  abrió (no se tocó un logotipo del catálogo), no hace nada. */
export async function utilizarEsteLogotipo(page: Page, espera = 4000): Promise<void> {
  const utilizar = page.getByTestId("utilizar-este-logotipo");
  try {
    await utilizar.waitFor({ state: "visible", timeout: espera });
  } catch {
    return;
  }
  await utilizar.click();
  await expect(page.getByTestId("vista-previa-del-logotipo")).toHaveCount(0);
}

export async function aceptarRecodificacionSiAparece(page: Page, espera = 5000): Promise<void> {
  await utilizarEsteLogotipo(page);
  await page
    .getByTestId("recod-revisando")
    .waitFor({ state: "hidden", timeout: 15_000 })
    .catch(() => {});
  const usar = page.getByTestId("recod-usar");
  try {
    await usar.waitFor({ state: "visible", timeout: espera });
  } catch {
    return;
  }
  await usar.click();
  await expect(page.getByTestId("aviso-recodificacion")).toHaveCount(0);
}

/** LAS ACCIONES DEL LOGOTIPO EN EL INSPECTOR DEL TAMAÑO van plegadas desde el
 *  2026-10-20 (Diego, «para ahorrar espacio»): se despliegan tocando la cabeza
 *  «Posición». Devuelve el contenedor ya a la vista. */
export async function abrirAccionesDelLogotipo(page: Page) {
  const acciones = page.getByTestId("acciones-del-logotipo-tamano");
  if (!(await acciones.isVisible())) await page.getByTestId("posicion-del-inspector").click();
  await expect(acciones).toBeVisible();
  return acciones;
}

/** El mini menú del CLIC DERECHO sobre el bordado enfocado de la prenda
 *  (Estudio de bordado, 2026-10-20). */
export async function menuDelBordado(page: Page) {
  await page.getByTestId("posicion-enfocada-en-la-prenda").click({ button: "right" });
  const menu = page.getByTestId("menu-del-bordado");
  await expect(menu).toBeVisible();
  return menu;
}

/** LA CLAVE DEL TEXTO VA PRIMERO (2026-11-23): tras «Un texto» el editor no
 *  sale hasta elegir 1 o 2 renglones. Elige `clave` si sigue pendiente; si
 *  ya hay editor, no toca nada. */
export async function claveDelTextoSiFalta(
  page: Page,
  clave: "LG006A" | "LG007A" = "LG006A",
): Promise<void> {
  const pendiente = page.locator('[data-testid="clave-del-texto"][data-pendiente="si"]');
  await pendiente
    .or(page.getByTestId("texto-completo"))
    .first()
    .waitFor({ timeout: 15_000 })
    .catch(() => {});
  if ((await pendiente.count()) === 0) return;
  await page.getByTestId(`clave-texto-${clave}`).click();
  await expect(page.getByTestId("texto-completo")).toBeVisible();
}

/** TEXTO NUEVO · «¿DÓNDE VA EL TEXTO?» (Diego, 24-nov vuelta 5). Con logotipos
 *  en la prenda, el texto se coloca ANTES de capturarlo: se toca el chip del
 *  lugar pedido. Si ya está colocado en otro lugar, «Cambiar» y el chip. Sin
 *  `donde`, el primer lugar libre. */
export async function colocarTexto(
  page: Page,
  donde: { pecho?: "izquierdo" | "derecho"; delLogo?: "arriba" | "abajo" } = {},
): Promise<void> {
  /* 2026-12-09: en el estudio el lugar se pregunta en el panel («ubicar-texto»). */
  if (await ubicarElTexto(page, donde)) return;
  const prenda = page.getByTestId("prenda-del-texto");
  await expect(prenda).toBeVisible();
  if ((await prenda.getAttribute("data-elegido")) === "si") {
    const lugar = (await page.getByTestId("texto-lugar-elegido").textContent()) ?? "";
    const ya =
      (!donde.pecho || lugar.includes(`Pecho ${donde.pecho}`)) &&
      (!donde.delLogo || lugar.includes(`${donde.delLogo} del logotipo`));
    if (ya) return;
    await page.getByTestId("texto-cambiar-lugar").click();
  }
  const sel =
    '[data-testid="donde-opcion"]' +
    (donde.pecho ? `[data-lado="${donde.pecho}"]` : "") +
    (donde.delLogo ? `[data-lado-del-logo="${donde.delLogo}"]` : "") +
    ":enabled";
  await page.locator(sel).first().click();
  await expect(prenda).toHaveAttribute("data-elegido", "si");
}

/** «¿DÓNDE VA EL TEXTO?» EN EL ESTUDIO (Diego, 2026-12-09): tras la clave, todo
 *  texto nuevo del estudio («Subir LOGOTIPO o TEXTO» y «+ Texto en el pecho»)
 *  pregunta el lugar y, con logotipo ahí, arriba o abajo. Contesta si la
 *  pregunta está en pantalla (y la alarma de posición poco usada, si sale);
 *  devuelve `false` si no se preguntó (p. ej. el paso «Logotipo», que usa la
 *  prenda). Sin `donde`: el primer lugar libre y «abajo» del logotipo. */
export async function ubicarElTexto(
  page: Page,
  donde: { pecho?: "izquierdo" | "derecho"; delLogo?: "arriba" | "abajo" } = {},
): Promise<boolean> {
  const panel = page.getByTestId("ubicar-texto");
  const salio = await panel
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (!salio) return false;
  if ((await panel.getAttribute("data-estado")) === "puesto") return true;
  const confirmarAlarma = async () => {
    const si = page.getByTestId("alarma-posicion-confirmar");
    if (await si.isVisible().catch(() => false)) await si.click();
  };
  if ((await panel.getAttribute("data-estado")) === "lugar") {
    const sel = `[data-testid="ubicar-texto-lugar"]${donde.pecho ? `[data-lado="${donde.pecho}"]` : ""}:enabled`;
    if ((await page.locator(sel).count()) === 0) {
      const mas = page.getByTestId("ubicar-texto-mas-lugares");
      if (await mas.isVisible().catch(() => false)) await mas.click();
    }
    await page.locator(sel).first().click();
    await confirmarAlarma();
  }
  if ((await panel.getAttribute("data-estado")) === "arriba-o-abajo") {
    const lado = donde.delLogo ?? "abajo";
    const boton = page.getByTestId(`ubicar-texto-${lado}`);
    if (await boton.isEnabled()) await boton.click();
    else await page.locator('[data-testid^="ubicar-texto-a"]:enabled').first().click();
    await confirmarAlarma();
  }
  await expect(panel).toHaveAttribute("data-estado", "puesto");
  return true;
}

/** «MÁS OPCIONES» DEL TAMAÑO (v44 · P6, estudio limpio): técnica, nota para el
 *  taller, Super Fast y «Mismo logotipo en todas» van plegados ahí. Lo abre si
 *  está cerrado. */
export async function abrirMasOpcionesTamano(page: Page): Promise<void> {
  const mas = page.getByTestId("mas-opciones-tamano").first();
  if ((await mas.getAttribute("open")) === null)
    await page.getByTestId("mas-opciones-tamano-abrir").first().click();
  await expect(mas).toHaveAttribute("open", "");
}

/** LA LETRA Y LAS MAYÚSCULAS DE UN RENGLÓN van en su «Más opciones» (v44 · P6).
 *  Lo abre si está cerrado. */
export async function abrirLetraDelRenglon(page: Page, n: number): Promise<void> {
  const mas = page.getByTestId(`mas-opciones-texto-${n}`).first();
  if ((await mas.getAttribute("open")) === null)
    await page.getByTestId(`mas-opciones-texto-${n}-abrir`).first().click();
  await expect(mas).toHaveAttribute("open", "");
}

/** ACERCAR Y FONDO DEL ESTUDIO DE HILOS van en «Zoom y fondo» (v44 · P6). Lo
 *  abre si está cerrado. */
export async function abrirZoomYFondo(page: Page): Promise<void> {
  const mas = page.getByTestId("mas-opciones-hilos-vista").first();
  if ((await mas.getAttribute("open")) === null)
    await page.getByTestId("mas-opciones-hilos-vista-abrir").first().click();
  await expect(mas).toHaveAttribute("open", "");
}

/** EL BUSCADOR DEL CATÁLOGO DE HILOS vive en «Agregar hilo del catálogo»
 *  (Más opciones, v44 · P6): se abre si está plegado y se escribe `termino`. */
export async function buscarHilo(page: Page, termino: string): Promise<void> {
  const campo = page.getByTestId("hilos-buscar");
  if (!(await campo.isVisible())) {
    const abrir = page.getByTestId("mas-opciones-hilos-catalogo-abrir");
    if (await abrir.isVisible()) await abrir.click();
  }
  await campo.fill(termino);
}
