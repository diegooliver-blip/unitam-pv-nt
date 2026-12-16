import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  elegirAlSoltar,
  confirmarPosicionPocoUsada,
  sinCompuertaPorOmision,
} from "./entrar";

/* v44 · P5 · LAS 3 POSICIONES MÁS USADAS + «MÁS» (Diego, 30-nov-2026: «al
 * arrastrar un logotipo, que me salgan solo las 3 posiciones MÁS usadas, las
 * demás, agregar un botón de "MÁS" y ahí dentro esconder TODAS las demás»).
 *
 *  1 · En reposo las zonas no se ven; al arrastrar salen ≤3 zonas + «Más (n)».
 *  2 · Soltar en una de las 3 coloca EXACTO en su clave del ERP.
 *  3 · Soltar en «Más» abre la hoja: por región, con buscador; escoger coloca.
 *  4 · Soltar fuera regresa (nada cambia).
 *  5 · Sin arrastre: tocar el logotipo y luego la zona también coloca.
 * Corre con `npx playwright test -c e2e/v44-estudio.config.ts v44-p5`.
 * DESDE EL 30-NOV las zonas están apagadas: ver las pruebas de abajo. */

const SKU = "CACSML0A2203C";
const logo = (cve: string) => ({
  modo: "imagen",
  logo: cve,
  logoNombre: `LOGO ${cve}`,
  arteDelCliente: false,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: {
    texto: "",
    fuente: "Normal",
    colorHex: "#081D3E",
    altoLetraCm: 1.2,
    hiloClave: null,
    tipoLetra: null,
  },
  generado: false,
  sinPosicion: true,
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: cve,
    impreso: false,
    observacion: `Recodificación de ${cve}`,
    deCompra: { serie: "PB", folio: "90001" },
  },
});

/** Clave → logotipo puesto (sin los cajones «sin posición»). */
const puestas = (page: Page) =>
  page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const el = b.partidas[0].renglones[0].elecciones as Record<
      string,
      { sinPosicion?: boolean; logo?: string }
    >;
    const out: Record<string, string> = {};
    for (const [c, e] of Object.entries(el)) if (e && !e.sinPosicion && e.logo) out[c] = e.logo;
    return out;
  });

const centro = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

async function alEstudio(page: Page) {
  await cruzarElMarcado(page);
  await clienteNuevo(page, "CLIENTE TRES POSICIONES");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, SKU);
  await page.evaluate(
    (ls) => {
      const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
      for (const r of b.partidas[0].renglones) r.elecciones = { "0803Q6": ls[0], "0803Q7": ls[1] };
      b.partidas[0].llevaBordado = true;
      localStorage.setItem("unitam:borrador", JSON.stringify(b));
    },
    [logo("LN00001"), logo("LN00002")],
  );
  await page.reload();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
}

/** Arrastra con el ratón y, ANTES de soltar, deja medir lo que se ve. */
async function arrastrar(
  page: Page,
  desde: Locator,
  hacia: () => Promise<{ x: number; y: number }>,
  antesDeSoltar?: () => Promise<void>,
) {
  const o = await centro(desde);
  await page.mouse.move(o.x, o.y);
  await page.mouse.down();
  await page.mouse.move(o.x + 30, o.y - 30, { steps: 6 });
  await page.waitForTimeout(150);
  if (antesDeSoltar) await antesDeSoltar();
  const a = await hacia();
  await page.mouse.move(a.x, a.y, { steps: 14 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(500);
}

/* LAS 3 ZONAS + «MÁS» SE APAGARON (DEFINIDO 30-nov noche: «debería de ser como
 * estaba antes: la soltaba en un punto verde») y SOLTAR PONE LA PRINCIPAL
 * (DEFINIDO 1-dic noche, con «… · cambiar posición exacta»). Estas pruebas
 * cuidan ahora que las zonas grandes NO vuelvan y que el punto verde coloque. */

test.beforeEach(() => test.slow());

const puntoVerde = (page: Page) =>
  page.getByTestId("posicion-libre-en-la-prenda").and(page.locator("[data-clave]"));

test("al arrastrar: sin las 3 zonas grandes; soltar en un punto verde pone la principal", async ({
  page,
}) => {
  await alEstudio(page);
  const tira = page.getByTestId("logotipo-para-asignar");

  /* Soltar fuera: nada cambia. */
  const a4 = await puestas(page);
  await arrastrar(page, tira.first(), async () => ({ x: 5, y: 400 }));
  expect(await puestas(page)).toEqual(a4);

  /* Durante el arrastre no salen las zonas grandes ni «Más»; sí los puntos verdes. */
  const punto = puntoVerde(page).first();
  await arrastrar(
    page,
    tira.first(),
    async () => centro(punto),
    async () => {
      await expect(page.getByTestId("zonas-rapidas")).toHaveCount(0);
      await expect(page.getByTestId("zona-mas")).toHaveCount(0);
      await expect(puntoVerde(page).first()).toBeVisible();
    },
  );
  /* Soltar pregunta la posición exacta (30-nov): se elige la más usada. */
  if (!(await elegirAlSoltar(page, null))) await confirmarPosicionPocoUsada(page);
  await expect.poll(async () => Object.values(await puestas(page))).toContain("LN00001");
  await expect(page.getByTestId("cambiar-exacta")).toContainText("cambiar posición exacta");
});

test("sin arrastre: tocar el logotipo no saca zonas grandes; luego el punto verde coloca", async ({
  page,
}) => {
  await alEstudio(page);
  await page.getByTestId("logotipo-para-asignar").first().click();
  await expect(page.getByTestId("zonas-rapidas")).toHaveCount(0);
  await puntoVerde(page).first().click();
  /* Tocar pregunta igual que soltar (4-dic): se elige la más usada. */
  if (!(await elegirAlSoltar(page, null))) await confirmarPosicionPocoUsada(page);
  await expect.poll(async () => Object.values(await puestas(page))).toContain("LN00001");
});
