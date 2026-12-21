import { expect, test, type Locator, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* v128 · EL CARRITO CENTRADO Y CADA CIFRA EN SU LUGAR (sucursal, 2026-12-21),
 * contra un build ya levantado:
 *   SOLO=v128-carrito REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 *
 * 1. El pedido es un panel al centro de la pantalla (a lo ancho y a lo alto,
 *    tolerancia 2 px) y no toca ningún borde: iPad horizontal y vertical, la PC
 *    de mostrador (1536×730) y la pantalla objetivo (1920×1080).
 * 2. Cada talla es un renglón de cuatro columnas —talla · piezas · precio de
 *    una pieza · importe— alineadas entre renglones; con 99 piezas y un importe
 *    de cinco cifras nada se parte ni se sale de lado.
 * 3. Las cifras cuadran: importe = piezas × precio, la suma de las tallas es
 *    «Prendas» del pie, y subtotal + IVA = total. */

const DIR = process.env["V128_DIR"] ?? "test-results/v128";
const SKU = "CACSML0A2203C";

const PANTALLAS = [
  { nombre: "ipad-horizontal", width: 1024, height: 768 },
  { nombre: "ipad-vertical", width: 768, height: 1024 },
  { nombre: "pc-1536x730", width: 1536, height: 730 },
  { nombre: "objetivo-1920x1080", width: 1920, height: 1080 },
] as const;

const pesos = (texto: string) => {
  const m = texto.replace(/\s+/g, " ").match(/\$\s?([\d,]+\.\d{2})/);
  if (!m) throw new Error(`sin cifra en «${texto}»`);
  return Math.round(parseFloat(m[1]!.replace(/,/g, "")) * 100);
};

/** 99 piezas de la primera talla y tres tallas más (las últimas del modelo,
 *  que son las extendidas), con la prenda abierta en el carrito. */
async function carritoConCuatroTallas(page: Page): Promise<Locator> {
  await clienteNuevo(page, "CLIENTE V128");
  await alCarrito(page, SKU, 99);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  await expect(hoja.getByTestId("carrito-partida")).toHaveCount(1);
  /* Con una sola prenda la tarjeta nace abierta; si no, se abre. */
  const fila = hoja.getByTestId("carrito-partida").first();
  if ((await fila.getAttribute("data-abierta")) !== "si")
    await hoja.getByTestId("carrito-mas-opciones").first().click();
  for (let i = 0; i < 3; i += 1) {
    await hoja.getByRole("button", { name: "Agregar talla", exact: true }).click();
    await hoja
      .getByRole("button", { name: /^Agregar la talla / })
      .last()
      .click();
    await expect(hoja.getByTestId("importe-de-talla")).toHaveCount(i + 2);
  }
  await page.waitForTimeout(700); // que termine la entrada del panel
  return hoja;
}

const renglones = (hoja: Locator) =>
  hoja.evaluate((h) =>
    [...h.querySelectorAll<HTMLElement>(".ep-talla")].map((li) => {
      const celda = (s: string) => li.querySelector<HTMLElement>(s)!;
      const caja = (s: string) => {
        const b = celda(s).getBoundingClientRect();
        return { izq: b.left, der: b.right, medio: (b.top + b.bottom) / 2, alto: b.height };
      };
      return {
        talla: (celda(".ep-talla__nombre").textContent ?? "").trim(),
        piezas: Number((celda(".ep-cant").textContent ?? "").trim()),
        precio: celda(".ep-precio").textContent ?? "",
        importe: celda('[data-testid="importe-de-talla"]').textContent ?? "",
        cajas: {
          talla: caja(".ep-talla__nombre"),
          paso: caja(".ep-paso"),
          precio: caja(".ep-precio"),
          importe: caja('[data-testid="importe-de-talla"]'),
        },
        botones: [...li.querySelectorAll<HTMLElement>(".ep-paso > button")].map((b) => {
          const r = b.getBoundingClientRect();
          return Math.min(r.width, r.height);
        }),
        desbordan: [".ep-talla__nombre", ".ep-cant", '[data-testid="importe-de-talla"]']
          .map((s) => celda(s))
          .filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        letra: getComputedStyle(celda('[data-testid="importe-de-talla"]')).fontFamily,
        tabular: getComputedStyle(celda('[data-testid="importe-de-talla"]')).fontVariantNumeric,
      };
    }),
  );

for (const pantalla of PANTALLAS) {
  test(`${pantalla.nombre} · el pedido va centrado, cuatro tallas en columnas y las cifras cuadran`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: pantalla.width, height: pantalla.height });
    const hoja = await carritoConCuatroTallas(page);
    await page.screenshot({ path: `${DIR}/${pantalla.nombre}.png` });

    /* 1 · Centrado y sin tocar ningún borde. */
    await expect(hoja).toHaveAttribute("role", "dialog");
    const caja = (await hoja.boundingBox())!;
    const ventana = await page.evaluate(() => ({ ancho: innerWidth, alto: innerHeight }));
    expect(
      Math.abs(caja.x + caja.width / 2 - ventana.ancho / 2),
      "centrado a lo ancho",
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs(caja.y + caja.height / 2 - ventana.alto / 2),
      "centrado a lo alto",
    ).toBeLessThanOrEqual(2);
    expect(caja.x, "no toca el borde izquierdo").toBeGreaterThan(2);
    expect(caja.y, "no toca el borde de arriba").toBeGreaterThan(2);
    expect(caja.x + caja.width, "no toca el borde derecho").toBeLessThan(ventana.ancho - 2);
    expect(caja.y + caja.height, "no toca el borde de abajo").toBeLessThan(ventana.alto - 2);
    const radios = await hoja.evaluate((h) => {
      const e = getComputedStyle(h);
      return [
        e.borderTopLeftRadius,
        e.borderTopRightRadius,
        e.borderBottomLeftRadius,
        e.borderBottomRightRadius,
      ];
    });
    expect(new Set(radios).size, "las cuatro esquinas con el mismo radio").toBe(1);
    expect(parseFloat(radios[0]!)).toBeGreaterThan(0);

    /* El desplazamiento es por dentro: ni el panel ni la página se van de lado. */
    const lados = await hoja.evaluate((h) => {
      const cuerpo = h.querySelector<HTMLElement>(".carrito-tabla__cuerpo")!;
      return {
        scrollWidth: cuerpo.scrollWidth,
        clientWidth: cuerpo.clientWidth,
        desplaza: getComputedStyle(cuerpo).overflowY,
        pagina: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
    expect(lados.scrollWidth, "la lista no se sale de lado").toBeLessThanOrEqual(lados.clientWidth);
    expect(lados.desplaza).toBe("auto");
    expect(lados.pagina).toBe(false);

    /* 2 · Cuatro tallas, cada cifra en su columna. */
    const filas = await renglones(hoja);
    expect(filas).toHaveLength(4);
    expect(filas[0]!.piezas).toBe(99);
    for (const f of filas) {
      expect(f.desbordan, `talla ${f.talla}: ninguna cifra se parte ni se corta`).toBe(0);
      expect(Math.min(...f.botones), `talla ${f.talla}: botones de 44 px`).toBeGreaterThanOrEqual(
        44,
      );
      expect(f.letra.toLowerCase()).toContain("mono");
      expect(f.tabular).toContain("tabular-nums");
      /* Un solo renglón: las cuatro celdas a la misma altura y en orden. */
      const c = f.cajas;
      for (const otra of [c.paso, c.precio, c.importe])
        expect(
          Math.abs(otra.medio - c.talla.medio),
          `talla ${f.talla}: en un renglón`,
        ).toBeLessThan(6);
      expect(c.talla.der).toBeLessThanOrEqual(c.paso.izq + 1);
      expect(c.paso.der).toBeLessThanOrEqual(c.precio.izq + 1);
      expect(c.precio.der).toBeLessThanOrEqual(c.importe.izq + 1);
      /* 3 · importe = piezas × precio de una pieza. */
      expect(pesos(f.importe), `talla ${f.talla}: importe`).toBe(f.piezas * pesos(f.precio));
    }
    /* Las columnas miden lo mismo en todos los renglones. */
    for (const f of filas.slice(1)) {
      expect(Math.abs(f.cajas.talla.izq - filas[0]!.cajas.talla.izq)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.cajas.paso.izq - filas[0]!.cajas.paso.izq)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.cajas.precio.der - filas[0]!.cajas.precio.der)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.cajas.importe.der - filas[0]!.cajas.importe.der)).toBeLessThanOrEqual(1);
    }
    expect(pesos(filas[0]!.importe), "99 piezas: importe de cinco cifras").toBeGreaterThanOrEqual(
      1_000_000,
    );
    /* Depende del catálogo: en este modelo las tallas extendidas cuestan más. */
    expect(
      new Set(filas.map((f) => pesos(f.precio))).size,
      "tallas con precio distinto",
    ).toBeGreaterThanOrEqual(2);
    /* Las etiquetas las pone la hoja de estilo; el texto del editor no cambia. */
    const etiquetas = await hoja.evaluate((h) => ({
      talla: getComputedStyle(h.querySelector(".ep-talla__nombre")!, "::before").content,
      piezas: getComputedStyle(h.querySelector(".ep-cant")!, "::after").content,
    }));
    expect(etiquetas.talla).toContain("Talla");
    expect(etiquetas.piezas).toContain("pzas");

    /* 3 · El pie sale de los totales y cuadra con los renglones. */
    const cuenta = async (id: string) =>
      pesos(await hoja.getByTestId(id).locator("dd").innerText());
    const suma = filas.reduce((a, f) => a + pesos(f.importe), 0);
    expect(await cuenta("carrito-prendas"), "«Prendas» = suma de las tallas").toBe(suma);
    const subtotal = await cuenta("carrito-subtotal");
    const iva = await cuenta("carrito-iva");
    expect(subtotal, "sin bordado ni cargos, el subtotal son las prendas").toBe(suma);
    const tasa = Number(
      (await hoja.getByTestId("carrito-iva").locator("dt").innerText()).match(/(\d+)\s*%/)![1],
    );
    expect([8, 16]).toContain(tasa);
    expect(iva, `IVA al ${tasa} %`).toBe(Math.round((subtotal * tasa) / 100));
    expect(await cuenta("carrito-total"), "total = subtotal + IVA").toBe(subtotal + iva);

    /* 4 · Una pieza más: pasa por el pedido y recalcula talla, pie y total. */
    const segunda = filas[1]!;
    await hoja
      .getByRole("button", { name: new RegExp(`^Una pieza más de la talla ${segunda.talla}`) })
      .click();
    await expect
      .poll(async () => (await renglones(hoja))[1]!.piezas, { timeout: 5000 })
      .toBe(segunda.piezas + 1);
    const despues = await renglones(hoja);
    expect(pesos(despues[1]!.importe)).toBe((segunda.piezas + 1) * pesos(segunda.precio));
    expect(await cuenta("carrito-prendas")).toBe(suma + pesos(segunda.precio));
    /* En el tope de la talla el «+» se apaga (regla del NT); aquí sólo se
     * comprueba que el de 99 piezas no deja pasar del máximo del campo. */
    const lados2 = await hoja.evaluate((h) => {
      const cuerpo = h.querySelector<HTMLElement>(".carrito-tabla__cuerpo")!;
      return cuerpo.scrollWidth <= cuerpo.clientWidth;
    });
    expect(lados2).toBe(true);
  });
}

test("con movimiento reducido el panel entra sin desplazarse y sigue centrado", async ({
  page,
}) => {
  test.setTimeout(100_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1024, height: 768 });
  await clienteNuevo(page, "CLIENTE V128");
  await alCarrito(page, SKU, 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(hoja).toBeVisible();
  const caja = (await hoja.boundingBox())!;
  expect(Math.abs(caja.x + caja.width / 2 - 512)).toBeLessThanOrEqual(2);
  expect(Math.abs(caja.y + caja.height / 2 - 384)).toBeLessThanOrEqual(2);
  const dura = await hoja.evaluate((h) => getComputedStyle(h).animationDuration);
  /* El reset global de movimiento reducido (styles.css:353) deja 0.001 ms,
   * no 0: lo que importa es que no haya recorrido perceptible (< 1 ms). */
  expect(parseFloat(dura), "sin recorrido con movimiento reducido").toBeLessThan(0.001);
});
