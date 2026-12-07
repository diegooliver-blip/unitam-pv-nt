import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { sembrarSesion } from "./entrar";

/* LA PRUEBA NEGATIVA · cambiar algo después de firmar vuelve a pedir el trazo.
 *
 * ES LA MITAD QUE SE OLVIDA. Que la firma se amarre a lo que el cliente vio no
 * sirve de nada si después se puede cambiar la tela, el hilo o la medida y la
 * firma sigue ahí, tan tranquila: una firma sobre una previsualización distinta
 * no es una firma. Aquí se comprueba lo contrario de lo habitual —que el
 * sistema SE NIEGUE— y se comprueba también su límite: cambiar la nota para
 * quien borda NO vuelve a pedir el trazo. Si invalidara todo, mostrador
 * aprendería a re-firmar por reflejo y la firma volvería a no significar nada.
 *
 * DÓNDE ACABA ESTA PRUEBA Y DÓNDE EMPIEZA LA DEL INTEGRADOR. Aquí se prueba la
 * decisión: `revisarFirma()` dice que hay que volver a pedir el trazo y con qué
 * palabras se le dice a la vendedora. Lo que todavía no existe es el enganche
 * en `Paso4Cerrar.tsx` —limpiar `firma` y volver a enseñar el recuadro—, que es
 * de otro agente; cuando exista, la prueba de pantalla se agrega encima y esta
 * se queda como el contrato que aquella tiene que honrar.
 *
 * El módulo se empaqueta al vuelo con esbuild y se inyecta como `window.EV`:
 * lo que se prueba es EL CÓDIGO DEL REPO, no una copia escrita en la prueba. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let empaquetado: string | null = null;
async function moduloEmpaquetado(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/lib/evidencia-preview.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "EV",
    target: "es2022",
    platform: "browser",
    alias: { "@": path.join(RAIZ, "src") },
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

type Params = Record<string, unknown>;
type Revision = {
  vigente: boolean;
  hayQueVolverAFirmar: boolean;
  cambios: string[];
  desconocido: boolean;
  aviso: string | null;
  motivo: string | null;
};

type ModuloEnLaPagina = {
  paramsDeLaFirma: (e: unknown) => Params;
  revisarFirma: (e: { firmadoCon: Params | null; ahora: Params; hayTrazo: boolean }) => Revision;
  textoDeParams: (p: Params) => string;
  huellaDeParams: (p: Params) => Promise<{ hex: string; calculada: boolean }>;
  textoLegal: (clave: string) => { texto: string; version: string; revisado: boolean };
  SIN_SIMULADOR: string;
};

declare global {
  interface Window {
    EV: ModuloEnLaPagina;
  }
}

async function conModulo(page: Page): Promise<void> {
  await sembrarSesion(page);
  await page.goto("/");
  await page.addScriptTag({ content: await moduloEmpaquetado() });
  await expect.poll(() => page.evaluate(() => typeof window.EV)).toBe("object");
}

/** El pedido que se firma: 5 playeras M con el logotipo al frente. */
const PEDIDO = {
  bordados: [
    {
      partida: "p1",
      sku: "PL-ROJ-M",
      talla: "M",
      posicion: "Frente izquierdo",
      logo: "LOG-0042",
      tipo: "Bordado",
      tamano: "LG004A",
      anchoMm: 70,
      altoMm: 45,
      hilos: [{ area: "a1", hiloClave: "1018", origen: "sugerido", catalogo: "DEMO" }],
      nota: "que quede un dedo arriba de la bolsa",
    },
  ],
  cantidades: [{ sku: "PL-ROJ-M", talla: "M", cantidad: 5 }],
  tela: { tipo: null, colorClave: null, colorHex: null, procedencia: "PENDIENTE" },
  total: {
    subtotal: 1250,
    tasaIva: 0.16,
    iva: 200,
    total: 1450,
    origen: "calculado-en-la-tablet",
  },
};

/** Firma con `PEDIDO`, luego aplica `parche` y pregunta si el trazo sigue
 *  valiendo. Es literalmente la secuencia del mostrador. */
async function firmarYCambiar(page: Page, parche: Record<string, unknown>): Promise<Revision> {
  return page.evaluate(
    ({ pedido, parche: p }) => {
      const firmadoCon = window.EV.paramsDeLaFirma(pedido);
      const ahora = window.EV.paramsDeLaFirma({ ...pedido, ...p });
      return window.EV.revisarFirma({ firmadoCon, ahora, hayTrazo: true });
    },
    { pedido: PEDIDO, parche },
  );
}

test.describe("Cambiar el pedido después de firmar", () => {
  test("cambiar la TELA después de firmar vuelve a pedir el trazo", async ({ page }) => {
    await conModulo(page);

    /* Antes: firmado y quieto. El trazo vale. */
    const quieto = await firmarYCambiar(page, {});
    expect(quieto.vigente).toBe(true);
    expect(quieto.hayQueVolverAFirmar).toBe(false);
    expect(quieto.aviso).toBeNull();

    /* Y ahora alguien cambia la tela en el mostrador. */
    const despues = await firmarYCambiar(page, {
      tela: { tipo: "Dry action", colorClave: "AZ-01", colorHex: null, procedencia: "DEMO" },
    });

    expect(despues.hayQueVolverAFirmar).toBe(true);
    expect(despues.vigente).toBe(false);
    expect(despues.cambios).toEqual(["tela"]);
    expect(despues.desconocido).toBe(false);
    /* El motivo técnico, para el expediente. */
    expect(despues.motivo).toBe("tela");
    /* Y el aviso, en lenguaje de mostrador: qué pasó y qué hay que hacer. */
    expect(despues.aviso).toContain("Se cambió la tela");
    expect(despues.aviso).toContain("Pídele que firme otra vez");
    expect(despues.aviso).not.toMatch(/par[aá]metro|hash|payload/i);
  });

  test("los seis cambios del contrato invalidan, cada uno con su nombre", async ({ page }) => {
    await conModulo(page);

    const casos: [string, Record<string, unknown>][] = [
      ["medida", { bordados: [{ ...PEDIDO.bordados[0], anchoMm: 95 }] }],
      ["posicion", { bordados: [{ ...PEDIDO.bordados[0], posicion: "Espalda" }] }],
      [
        "hilo",
        {
          bordados: [
            {
              ...PEDIDO.bordados[0],
              hilos: [{ area: "a1", hiloClave: "1900", origen: "manual", catalogo: "DEMO" }],
            },
          ],
        },
      ],
      [
        "tela",
        { tela: { tipo: "Gabardina", colorClave: "BL", colorHex: null, procedencia: "DEMO" } },
      ],
      ["cantidades", { cantidades: [{ sku: "PL-ROJ-M", talla: "M", cantidad: 9 }] }],
      ["total", { total: { ...PEDIDO.total, total: 1900 } }],
    ];

    for (const [nombre, parche] of casos) {
      const r = await firmarYCambiar(page, parche);
      expect(r.hayQueVolverAFirmar, `${nombre} tiene que invalidar`).toBe(true);
      expect(r.cambios, `${nombre} tiene que decir su nombre`).toContain(nombre);
      expect(r.desconocido, `${nombre} tiene que quedar clasificado`).toBe(false);
    }
  });

  test("cambiar la nota para quien borda NO vuelve a pedir el trazo", async ({ page }) => {
    await conModulo(page);

    const r = await firmarYCambiar(page, {
      bordados: [{ ...PEDIDO.bordados[0], nota: "el azul un poco más oscuro que la muestra" }],
    });

    /* La nota es una instrucción para la persona que borda: no cambia la
     * medida, ni el aro, ni el precio, ni lo que el cliente aprobó. */
    expect(r.hayQueVolverAFirmar).toBe(false);
    expect(r.vigente).toBe(true);
    expect(r.cambios).toEqual([]);

    /* Y como no entra al hash, el params.json es byte por byte el mismo. */
    const mismoHash = await page.evaluate(async (pedido) => {
      const a = await window.EV.huellaDeParams(window.EV.paramsDeLaFirma(pedido));
      const b = await window.EV.huellaDeParams(
        window.EV.paramsDeLaFirma({
          ...pedido,
          bordados: [{ ...pedido.bordados[0], nota: "otra cosa distinta" }],
        }),
      );
      return { a: a.hex, b: b.hex, calculada: a.calculada };
    }, PEDIDO);
    expect(mismoHash.calculada).toBe(true);
    expect(mismoHash.a).toBe(mismoHash.b);
  });

  test("el texto que se acepta sale del archivo de datos, y dice que es provisional", async ({
    page,
  }) => {
    await conModulo(page);

    const legal = await page.evaluate(() => ({
      consentimiento: window.EV.textoLegal("consentimiento"),
      trazo: window.EV.textoLegal("aviso-trazo-biometrico"),
      sinSimulador: window.EV.SIN_SIMULADOR,
    }));

    /* El texto no vive en el componente: vive en
     * `datos-reales/negocio/textos-legales.json`, con su versión. */
    expect(legal.consentimiento.texto).toContain("logotipo");
    expect(legal.consentimiento.version).toBe("0.1-provisional");
    /* Mientras un abogado no lo revise, se dice. No se promueve a aprobado. */
    expect(legal.consentimiento.revisado).toBe(false);
    expect(legal.trazo.texto).toContain("dato personal");
    /* Y el hueco del simulador se imprime tal cual, no como cadena vacía. */
    expect(legal.sinSimulador).toBe("sin-simulador");
  });
});
