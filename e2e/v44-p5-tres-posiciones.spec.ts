import { expect, test, type Locator, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, cruzarElMarcado, sinCompuertaPorOmision } from "./entrar";

/* v44 · P5 · LAS 3 POSICIONES MÁS USADAS + «MÁS» (Diego, 30-nov-2026: «al
 * arrastrar un logotipo, que me salgan solo las 3 posiciones MÁS usadas, las
 * demás, agregar un botón de "MÁS" y ahí dentro esconder TODAS las demás»).
 *
 *  1 · En reposo las zonas no se ven; al arrastrar salen ≤3 zonas + «Más (n)».
 *  2 · Soltar en una de las 3 coloca EXACTO en su clave del ERP.
 *  3 · Soltar en «Más» abre la hoja: por región, con buscador; escoger coloca.
 *  4 · Soltar fuera regresa (nada cambia).
 *  5 · Sin arrastre: tocar el logotipo y luego la zona también coloca.
 *  6 · (30-nov) Durante el arrastre: EXACTAMENTE 3 zonas + «Más» y CERO puntos
 *      verdes de otras posiciones a la vista; soltar donde estaba un punto
 *      oculto regresa el logotipo.
 * Corre con `npx playwright test -c e2e/v44-estudio.config.ts v44-p5`. */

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

/** Los puntos verdes de la prenda que se VEN ahora, con su clave de las 3. */
const puntosVisibles = (page: Page) =>
  page
    .locator(
      '[data-testid="posicion-libre-en-la-prenda"], [data-testid="posicion-ocupada-en-la-prenda"]',
    )
    .evaluateAll((xs) =>
      xs
        .filter((x) => {
          const cs = getComputedStyle(x);
          const r = x.getBoundingClientRect();
          return cs.visibility !== "hidden" && cs.display !== "none" && r.width > 0;
        })
        .map((x) => ({
          posicion: x.getAttribute("data-posicion"),
          top: x.getAttribute("data-top-clave"),
          dondeEsta: x.getAttribute("data-es-donde-esta"),
        })),
    );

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
  await page
    .getByTestId("panel-del-pedido")
    .getByTestId("personalizar-bordado-partida")
    .nth(0)
    .click();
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

test.beforeEach(() => test.slow());

test("al arrastrar: 3 zonas + «Más»; soltar en una coloca exacto; «Más» abre la hoja", async ({
  page,
}) => {
  await alEstudio(page);
  const zonas = page.getByTestId("zonas-rapidas");
  const tira = page.getByTestId("logotipo-para-asignar");

  /* 1 · En reposo no se ven. */
  await expect(zonas).toHaveAttribute("data-visible", "no");

  /* 4 · Soltar fuera: nada cambia y las zonas se esconden. */
  const a4 = await puestas(page);
  await arrastrar(page, tira.first(), async () => ({ x: 5, y: 400 }));
  expect(await puestas(page)).toEqual(a4);
  await expect(zonas).toHaveAttribute("data-visible", "no");

  /* 1+2 · Al arrastrar salen ≤3 grandes y «Más (n)»; soltar en la 1.ª coloca exacto. */
  const top = page.getByTestId("zona-top");
  let primera = "";
  let n = 0;
  await arrastrar(
    page,
    tira.first(),
    async () => centro(top.first()),
    async () => {
      await expect(zonas).toHaveAttribute("data-visible", "si");
      n = await top.count();
      expect(n, "exactamente 3 zonas").toBe(3);
      await expect(page.getByTestId("zona-mas")).toBeVisible();
      /* CERO puntos verdes de otras posiciones: cada punto visible es de una de las 3. */
      const claves = await top.evaluateAll((xs) => xs.map((x) => x.getAttribute("data-clave")));
      const vis = await puntosVisibles(page);
      console.log("[P5] puntos visibles al arrastrar", JSON.stringify(vis));
      for (const v of vis)
        expect(claves, `punto «${v.posicion}» visible fuera de las 3`).toContain(v.top);
      primera = (await top.first().getAttribute("data-clave"))!;
      for (let i = 0; i < n; i++) {
        const caja = (await top.nth(i).boundingBox())!;
        expect(caja.height, "zona grande (≥44 px)").toBeGreaterThanOrEqual(44);
      }
      await expect(page.getByTestId("zona-mas")).toHaveText(/Más \(\d+\)/);
    },
  );
  await expect.poll(async () => (await puestas(page))[primera]).toBe("LN00001");
  console.log("[P5] top", n, "primera", primera, JSON.stringify(await puestas(page)));

  /* 3 · Soltar en «Más»: hoja por región, con buscador; escoger coloca exacto. */
  await arrastrar(page, tira.last(), async () => centro(page.getByTestId("zona-mas")));
  const hoja = page.getByTestId("hoja-mas-posiciones");
  await expect(hoja).toBeVisible();
  const total = Number(
    /\((\d+)\)/.exec((await hoja.getByRole("heading").first().textContent()) ?? "")?.[1] ?? 0,
  );
  const regiones = await hoja
    .locator("section[data-region]")
    .evaluateAll((xs) => xs.map((x) => x.getAttribute("data-region")));
  expect(regiones.length).toBeGreaterThan(0);
  for (const r of regiones) expect(["Frente", "Espalda", "Mangas", "Cuello", "Otras"]).toContain(r);
  /* Ninguna de las 3 se repite en «Más». */
  const enHoja = await hoja
    .getByTestId("mas-posicion")
    .evaluateAll((xs) => xs.map((x) => x.getAttribute("data-clave")));
  expect(enHoja.length).toBe(total);
  expect(enHoja).not.toContain(primera);
  /* Buscador. */
  await hoja.getByTestId("hoja-mas-buscar").fill("cuello");
  const filtradas = hoja.getByTestId("mas-posicion").and(page.locator(":enabled"));
  const nf = await filtradas.count();
  expect(nf).toBeLessThanOrEqual(total);
  if (nf === 0) await hoja.getByTestId("hoja-mas-buscar").fill("");
  const elegida = (await hoja
    .locator('[data-testid="mas-posicion"]:enabled')
    .first()
    .getAttribute("data-clave"))!;
  await hoja.locator('[data-testid="mas-posicion"]:enabled').first().click();
  await expect(hoja).toHaveCount(0);
  await expect.poll(async () => (await puestas(page))[elegida]).toBe("LN00002");
  console.log("[P5] Más", total, "regiones", regiones.join(","), "elegida", elegida);
});

test("soltar donde estaba un punto oculto regresa el logotipo", async ({ page }) => {
  await alEstudio(page);
  const tira = page.getByTestId("logotipo-para-asignar");
  /* En reposo se ven todos; uno que NO es de las 3 se oculta al arrastrar. */
  const oculto = page.locator(
    '[data-testid="posicion-libre-en-la-prenda"][data-fuera-del-top="si"]',
  );
  const nOcultos = await oculto.count();
  console.log("[P5] puntos fuera de las 3 en reposo", nOcultos);
  expect(nOcultos).toBeGreaterThan(0);
  /* El oculto más lejos de los puntos de las 3 (fuera de su imán de 60 px:
   * cerca de uno de las 3, soltar cae, con razón, en ese). */
  const i = await page.locator('[data-testid="posicion-libre-en-la-prenda"]').evaluateAll((xs) => {
    const c = (x: Element) => {
      const r = x.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const tops = xs.filter((x) => x.getAttribute("data-top-clave")).map(c);
    const fuera = xs.filter((x) => x.getAttribute("data-fuera-del-top") === "si");
    const lejos = fuera.map((x) => {
      const p = c(x);
      return Math.min(...tops.map((t) => Math.hypot(t.x - p.x, t.y - p.y)), 1e9);
    });
    return lejos.indexOf(Math.max(...lejos));
  });
  const elOculto = oculto.nth(i);
  await expect(elOculto).toBeVisible();
  const donde = await centro(elOculto);
  console.log("[P5] soltar donde estaba", await elOculto.getAttribute("data-posicion"));
  const antes = await puestas(page);
  await arrastrar(
    page,
    tira.first(),
    async () => donde,
    async () => {
      await expect(elOculto).toBeHidden();
    },
  );
  expect(await puestas(page)).toEqual(antes);
  await expect(elOculto).toBeVisible();
});

test("sin arrastre: tocar el logotipo y luego la zona coloca igual", async ({ page }) => {
  await alEstudio(page);
  const zonas = page.getByTestId("zonas-rapidas");
  await page.getByTestId("logotipo-para-asignar").first().click();
  await expect(zonas).toHaveAttribute("data-visible", "si");
  /* Tomado con un toque: la misma regla, 3 + «Más» y sólo los puntos de las 3. */
  await expect(page.getByTestId("zona-top")).toHaveCount(3);
  const claves = await page
    .getByTestId("zona-top")
    .evaluateAll((xs) => xs.map((x) => x.getAttribute("data-clave")));
  for (const v of await puntosVisibles(page)) expect(claves).toContain(v.top);
  const z = page.getByTestId("zona-top").first();
  const clave = (await z.getAttribute("data-clave"))!;
  await z.click();
  await expect.poll(async () => (await puestas(page))[clave]).toBe("LN00001");
  await expect(zonas).toHaveAttribute("data-visible", "no");
});
