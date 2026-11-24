import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, cruzarElMarcado, sinCompuertaPorOmision } from "./entrar";

/* v76 · TEXTO DESPUÉS DE VARIOS LOGOTIPOS (Diego, 24-nov, vuelta 3).
 * Pedido con TRES logotipos ya puestos (pecho izquierdo y las dos mangas,
 * datos ficticios sembrados en el borrador) → «+ Texto». La pestaña del texto
 * debe ocupar todo su panel, la previa debe cambiar al cambiar la letra
 * (= el tamaño) y el texto debe verse a su escala física contra el logotipo. */

const CAPTURAS =
  process.env.CAPTURAS_V76 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad";
const ETAPA = process.env.ETAPA_V76 ?? "despues";
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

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
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: cve,
    impreso: false,
    observacion: `Recodificación de ${cve}`,
    deCompra: { serie: "PB", folio: "90001" },
  },
});

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("varios logotipos → + texto: pestaña completa, previa viva y a escala", async ({
  page,
}, info) => {
  const pc = info.project.name !== "ipad";
  if (pc) await page.setViewportSize({ width: 1536, height: 730 });
  const tag = `${ETAPA}-${pc ? "1536" : "ipad"}`;
  await clienteNuevo(page, "CLIENTE VARIOS LOGOS V76");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.evaluate(
    (ls) => {
      const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
      for (const r of b.partidas[0].renglones)
        r.elecciones = { "0803O0": ls[0], "0803Q6": ls[1], "0803Q7": ls[2] };
      b.partidas[0].llevaBordado = true;
      localStorage.setItem("unitam:borrador", JSON.stringify(b));
    },
    [logo("LN00001"), logo("LN00002"), logo("LN00003")],
  );
  await page.reload();
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  await page.waitForTimeout(1500);
  const ir = page.getByTestId("subpaso-ir-logotipo");
  if (await ir.isVisible()) await ir.click();
  const mas = page.getByTestId("agregar-texto");
  await expect(mas).toBeEnabled({ timeout: 15_000 });
  await mas.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURAS}/texto3-${tag}-1-clave.png` });
  await page.getByTestId("clave-texto-LG007A").click();
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURAS}/texto3-${tag}-2-renglones.png` });
  /* Medidas: panel del texto contra su contenedor. */
  const med = await page.evaluate(() => {
    const r = (s: string) => {
      const e = document.querySelector(s);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return {
        x: Math.round(b.x),
        y: Math.round(b.y),
        w: Math.round(b.width),
        h: Math.round(b.height),
      };
    };
    const tc = document.querySelector('[data-testid="texto-completo"]');
    const padre = tc?.parentElement;
    const pb = padre?.getBoundingClientRect();
    return {
      texto: r('[data-testid="texto-completo"]'),
      padre: pb
        ? { w: Math.round(pb.width), h: Math.round(pb.height), cls: padre!.className }
        : null,
      prendaDelTexto: r('[data-testid="prenda-del-texto"]'),
      vivo: r('[data-testid="texto-en-vivo"]'),
      scrollH: tc ? [tc.scrollHeight, tc.clientHeight] : null,
      cadena: (() => {
        const out: string[] = [];
        let e: Element | null = tc;
        for (let i = 0; e && i < 9; i++, e = e.parentElement) {
          const b = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          out.push(
            `${e.tagName}.${String(e.className).slice(0, 50)} ${Math.round(b.width)}x${Math.round(b.height)} ov=${cs.overflowY} sh=${e.scrollHeight} st=${e.scrollTop} maxh=${cs.maxHeight} disp=${cs.display}`,
          );
        }
        return out;
      })(),
    };
  });
  console.log("MEDIDAS", tag, JSON.stringify(med, null, 1));
  await page.screenshot({ path: `${CAPTURAS}/texto3-${tag}-3-completo.png`, fullPage: false });

  /* Posición: abajo del logotipo del pecho izquierdo. */
  const zona = page.locator('[data-testid="zona-del-texto"][data-lado="izquierdo"]:enabled');
  if ((await page.getByTestId("prenda-del-texto").getAttribute("data-en-su-lugar")) !== "si")
    await zona.last().click();
  await expect(page.getByTestId("prenda-del-texto")).toHaveAttribute("data-en-su-lugar", "si");
  const tamTexto = async () => {
    await page.waitForTimeout(400);
    return page.evaluate(() => {
      const caja = (s: string) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return { w: Math.round(b.width), h: Math.round(b.height) };
      };
      return {
        colocado: caja('[data-testid="texto-colocado"]'),
        enPrenda: caja('[data-testid="prenda-del-texto"] .prenda-marca[data-texto="si"] > *'),
        logo: caja(
          '[data-testid="prenda-del-texto"] .prenda-marca[data-posicion="Pecho izquierdo"]:not([data-texto]) img',
        ),
      };
    });
  };
  const antes = await tamTexto();
  /* Cambiar el tamaño: la letra más grande del renglón 1 (8.5 mm). */
  const grande = page.locator('[aria-label$=" 8.5 mm"]').first();
  await grande.scrollIntoViewIfNeeded();
  await grande.click();
  const despues = await tamTexto();
  console.log("TAMANO", tag, JSON.stringify({ antes, despues }));
  await page.screenshot({ path: `${CAPTURAS}/texto3-${tag}-4-tamano.png` });
  expect(despues.colocado!.w, "la previa sigue al tamaño").not.toBe(antes.colocado!.w);
});
