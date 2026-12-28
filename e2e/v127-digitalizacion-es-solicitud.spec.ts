import { expect, test, type Page, type Route } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* V127 · LA DIGITALIZACIÓN ES UNA SOLICITUD DE LOGOTIPO (comentarios 12 y 7 de
 * sucursal, 2026-12-21). La tarjeta «Digitalización» del catálogo abre la
 * ventana única de solicitudes: un renglón por logotipo, una llamada por
 * renglón a `POST /erp/solicitud-logotipo` y el CÓDIGO del logotipo de regreso.
 *
 * ESCRITO SIN CORRER (el encargo lo prohibía). Lo que hay que validar al
 * correrlo por primera vez:
 *   · Los renglones «ya ajustados» se SIEMBRAN en el almacén de la tablet
 *     (IndexedDB `pvnt-solicitudes-de-logotipo` / `lote` / `actual`) con la
 *     misma forma que pasa `faltasDelRenglon` en
 *     `evals/datos/reglas-solicitud-sin-pedido.ts` (renglón «ajustado»). El
 *     camino del estudio («Ajustar») tiene sus propios specs.
 *   · Que `clienteNuevo` deje al cliente con clave y celular; si la ventana
 *     pide «a nombre de quién», el envío no sale (lo dice `solicitudes-falta-cliente`).
 *   · El patrón de las rutas del bridge en el ambiente de e2e. */

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFElEQVR4nGP8z8Dwn4EIwESMolGFAIkOAg7XQ2tqAAAAAElFTkSuQmCC";

const renglonAjustado = (n: number, nombre: string) => ({
  llave: `llave-e2e-v127-${n}`,
  nombre,
  imagen: PNG,
  tecnica: "Bordado",
  jpg: {
    mime: "image/jpeg",
    base64: "AAAA",
    anchoPx: 350,
    altoPx: 200,
    origen: { anchoPx: 700, altoPx: 400 },
  },
  eleccion: {
    modo: "imagen",
    logo: "ARTE",
    logoNombre: PNG,
    arteDelCliente: true,
    tamano: "chico",
    tipo: "Bordado",
    texto: "",
    generado: false,
    descripcion: nombre,
    arte: {
      aro: 5.5,
      anchoCm: 4,
      altoCm: 3,
      vertices: [],
      segmentos: [],
      claveTamano: "",
      confianza: 0.9,
      anchoPx: 800,
      altoPx: 640,
      telaMuestra: { cve_tipotela: "TEALG100I300AMB", art: "OVIMLRCA2730C" },
    },
    mapaHilos: {
      confirmado: true,
      catalogoDemo: false,
      areas: [
        {
          id: "area-1",
          color: { r: 0, g: 0, b: 0 },
          poblacion: 1,
          hiloClave: "1900",
          hiloNombre: "NEGRO",
          hiloRgb: "#000000",
          origen: "sugerido",
          confianza: null,
          deltaE: null,
        },
      ],
    },
  },
  envio: { estado: "borrador" },
});

/** Deja renglones en el almacén de la tablet, como si la ventana se hubiera
 *  cerrado a medias. */
async function sembrarLote(page: Page, renglones: unknown[]): Promise<void> {
  await page.evaluate(
    (rs) =>
      new Promise<void>((bien, mal) => {
        const p = indexedDB.open("pvnt-solicitudes-de-logotipo", 1);
        p.onupgradeneeded = () => p.result.createObjectStore("lote");
        p.onerror = () => mal(p.error);
        p.onsuccess = () => {
          const t = p.result.transaction("lote", "readwrite");
          t.objectStore("lote").put(rs, "actual");
          t.oncomplete = () => {
            p.result.close();
            bien();
          };
          t.onerror = () => mal(t.error);
        };
      }),
    renglones,
  );
}

type Bridge = {
  /** Las llaves de idempotencia que llegaron, en orden. */
  llaves: string[];
  /** Llamadas a `/erp/pedido-pv`: debe quedar en 0. */
  pedidos: number;
};

/** Intercepta capacidades y la solicitud. `fallar` decide por llave y por
 *  número de intento si esa llamada responde 502. */
async function bridge(
  page: Page,
  op: { instalada?: boolean; fallar?: (llave: string, intento: number) => boolean } = {},
): Promise<Bridge> {
  const b: Bridge = { llaves: [], pedidos: 0 };
  const intentos = new Map<string, number>();
  await page.route(/\/erp\/capacidades(\?|$)/, async (r: Route) => {
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ envioReal: false, solicitudDeLogotipo: op.instalada ?? true }),
    });
  });
  await page.route(/\/erp\/pedido-pv(\?|$)/, async (r: Route) => {
    b.pedidos++;
    await r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
  await page.route(/\/erp\/solicitud-logotipo(\?|$)/, async (r: Route) => {
    const cuerpo = r.request().postDataJSON() as { idempotencia: string };
    b.llaves.push(cuerpo.idempotencia);
    const n = (intentos.get(cuerpo.idempotencia) ?? 0) + 1;
    intentos.set(cuerpo.idempotencia, n);
    if (op.instalada === false)
      return r.fulfill({
        status: 501,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          error: { codigo: "SP_NO_INSTALADO", mensaje: "Falta instalar" },
        }),
      });
    if (op.fallar?.(cuerpo.idempotencia, n))
      return r.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ ok: false }),
      });
    const k = Number(cuerpo.idempotencia.split("-").pop());
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        repetido: n > 1,
        cve_logo: `PB90${k}`,
        logo: { imagen: "subida" },
      }),
    });
  });
  return b;
}

/* LA SOLICITUD SÓLO VIAJA DIRECTO AL BRIDGE (`transporteDelBridge`, sin buzón
 * ni función del servidor). La suite construye en modo servidor (sin
 * `VITE_ERP_BRIDGE_URL`): ahí la ventana no pregunta capacidades ni manda nada
 * —cada renglón queda «pendiente: no hay conexión»—, y las pruebas que cuentan
 * llamadas al bridge no tienen qué contar. Se corren contra un build en modo
 * directo con el bridge simulado, como v111:
 *   VITE_ERP_BRIDGE_URL=http://127.0.0.1:8799 npm run build && npx vite preview --port 4182
 *   E2E_BRIDGE_SIMULADO=1 SOLO=v127 REPRO_URL=http://localhost:4182 npx playwright test -c e2e/v100.config.ts */
const conBridge = () =>
  test.skip(
    !process.env["E2E_BRIDGE_SIMULADO"],
    "necesita el build en modo directo (bridge simulado)",
  );

async function abrirVentana(page: Page) {
  await page.getByTestId("tarjeta-digitalizacion").click();
  const v = page.getByTestId("ventana-de-solicitudes");
  await expect(v).toBeVisible();
  return v;
}

test("sin prendas: la tarjeta abre la solicitud, no la pregunta de «pagar y dejar pendiente»", async ({
  page,
}) => {
  await bridge(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  const v = await abrirVentana(page);
  await expect(page.getByTestId("digitalizacion-pendiente")).toHaveCount(0);
  await expect(page.getByTestId("hoja-digitalizacion")).toHaveCount(0);
  await expect(v.getByTestId("solicitud-renglon")).toHaveCount(1);
  /* El nombre es el primer campo del renglón. */
  await expect(v.getByTestId("solicitud-renglon").locator("input").first()).toHaveAttribute(
    "data-testid",
    "solicitud-nombre",
  );
  await expect(v.getByTestId("solicitudes-cobro")).toContainText(/pendiente de cobro/i);
  await expect(v.getByTestId("solicitudes-enviar")).toBeDisabled();
  /* Y ya no se continúa a un pedido de solo digitalización. */
  await v.getByTestId("solicitudes-cerrar").click();
  await expect(page.getByTestId("ver-pedido-y-continuar")).toBeDisabled();
});

test("1 solicitud con nombre → una llamada y el código visible en grande", async ({ page }) => {
  conBridge();
  const b = await bridge(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await sembrarLote(page, [renglonAjustado(1, "LOGO UNO")]);
  const v = await abrirVentana(page);
  await expect(v.getByTestId("solicitud-nombre")).toHaveValue("LOGO UNO");
  await expect(v.getByTestId("solicitudes-enviar")).toHaveText(/Enviar solicitud/);
  await v.getByTestId("solicitudes-enviar").click();
  const fin = page.getByTestId("solicitudes-confirmacion");
  await expect(fin).toBeVisible();
  await expect(fin.getByTestId("solicitud-codigo-grande")).toHaveText("PB901");
  expect(b.llaves).toEqual(["llave-e2e-v127-1"]);
  expect(b.pedidos).toBe(0);
});

test("5 en una ventana → 5 llamadas con 5 llaves y 5 códigos", async ({ page }) => {
  conBridge();
  const b = await bridge(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await sembrarLote(
    page,
    [1, 2, 3, 4, 5].map((n) => renglonAjustado(n, `LOGO ${n}`)),
  );
  const v = await abrirVentana(page);
  await expect(v.getByTestId("solicitud-renglon")).toHaveCount(5);
  await expect(v.getByTestId("solicitudes-enviar")).toHaveText(/Enviar 5 solicitudes/);
  await v.getByTestId("solicitudes-enviar").click();
  const codigos = page.getByTestId("solicitudes-codigos").getByTestId("solicitud-codigo-grande");
  await expect(codigos).toHaveCount(5);
  await expect(codigos).toHaveText(["PB901", "PB902", "PB903", "PB904", "PB905"]);
  expect(new Set(b.llaves).size).toBe(5);
  expect(b.pedidos).toBe(0);
});

test("una falla → las otras 4 entran y la fallida se reintenta con la MISMA llave", async ({
  page,
}) => {
  conBridge();
  const b = await bridge(page, {
    fallar: (llave, intento) => llave.endsWith("-3") && intento === 1,
  });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await sembrarLote(
    page,
    [1, 2, 3, 4, 5].map((n) => renglonAjustado(n, `LOGO ${n}`)),
  );
  const v = await abrirVentana(page);
  await v.getByTestId("solicitudes-enviar").click();
  const fin = page.getByTestId("solicitudes-confirmacion");
  await expect(fin.getByTestId("solicitud-codigo-grande")).toHaveCount(4);
  await page.getByTestId("solicitudes-otra").click();
  const queda = v.getByTestId("solicitud-renglon");
  await expect(queda).toHaveCount(1);
  await expect(queda).toHaveAttribute("data-estado", "pendiente");
  await queda.getByTestId("solicitud-reintentar").click();
  await expect(
    page.getByTestId("solicitudes-confirmacion").getByTestId("solicitud-codigo-grande"),
  ).toHaveText("PB903");
  expect(b.llaves.filter((l) => l === "llave-e2e-v127-3")).toHaveLength(2);
  expect(b.llaves).toHaveLength(6);
});

test("nombre vacío → ese renglón dice por qué y no se manda; el otro sí", async ({ page }) => {
  conBridge();
  const b = await bridge(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await sembrarLote(page, [
    renglonAjustado(1, "LOGO UNO"),
    {
      ...renglonAjustado(2, ""),
      eleccion: { ...renglonAjustado(2, "").eleccion, descripcion: "" },
    },
  ]);
  const v = await abrirVentana(page);
  const vacio = v.getByTestId("solicitud-renglon").nth(1);
  await expect(vacio).toHaveAttribute("data-completo", "no");
  await expect(vacio.getByTestId("solicitud-falta")).toContainText(
    "Escribe el nombre del logotipo.",
  );
  await v.getByTestId("solicitudes-enviar").click();
  await expect(
    page.getByTestId("solicitudes-confirmacion").getByTestId("solicitud-codigo-grande"),
  ).toHaveText("PB901");
  expect(b.llaves).toEqual(["llave-e2e-v127-1"]);
  /* El incompleto sigue en la ventana. */
  await page.getByTestId("solicitudes-otra").click();
  await expect(v.getByTestId("solicitud-renglon")).toHaveCount(1);
  await expect(v.getByTestId("solicitud-nombre")).toHaveValue("");
});

test("solicitud sin instalar → todo queda «pendiente» en la tablet, sin código y sin pedido", async ({
  page,
}) => {
  conBridge();
  const b = await bridge(page, { instalada: false });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await sembrarLote(page, [renglonAjustado(1, "LOGO UNO"), renglonAjustado(2, "LOGO DOS")]);
  const v = await abrirVentana(page);
  await expect(v.getByTestId("solicitudes-sin-instalar")).toBeVisible();
  await v.getByTestId("solicitudes-enviar").click();
  const pendientes = v.getByTestId("solicitud-pendiente");
  await expect(pendientes).toHaveCount(2);
  await expect(pendientes.first()).toContainText(
    "Pendiente de enviar: falta instalar la solicitud de logotipo en el punto de venta",
  );
  await expect(pendientes.first().getByTestId("solicitud-reintentar")).toBeVisible();
  await expect(page.getByTestId("solicitudes-confirmacion")).toHaveCount(0);
  await expect(v.getByTestId("solicitud-codigo")).toHaveCount(0);
  /* Capacidades ya lo dijo: ni se intenta, y nunca como pedido. */
  expect(b.llaves).toHaveLength(0);
  expect(b.pedidos).toBe(0);
  /* Cerrar y volver a abrir no pierde nada. */
  await v.getByTestId("solicitudes-cerrar").click();
  await abrirVentana(page);
  await expect(page.getByTestId("solicitud-pendiente")).toHaveCount(2);
});

test("con prendas en el carrito pregunta UNA vez: solo el logotipo o con las prendas", async ({
  page,
}) => {
  await bridge(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* Una prenda real del catálogo (PB10680 no es un SKU del catálogo). */
  await alCarrito(page, "CACSML0A2203C", 2);
  /* La tarjeta sólo va en el catálogo sin búsqueda (o buscando «digit»,
   * `conDigi` de Paso2Prendas): se borra lo buscado. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("");
  await page.getByTestId("tarjeta-digitalizacion").click();
  const pregunta = page.getByTestId("digitalizacion-camino");
  await expect(pregunta).toContainText(
    "¿Solo el logotipo (solicitud), o va con las prendas de este pedido?",
  );
  await pregunta.getByTestId("digitalizacion-con-las-prendas").click();
  /* El camino de hoy: el servicio dentro del pedido. */
  await expect(page.getByTestId("hoja-digitalizacion")).toBeVisible();
});
