import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* v73 · LA COPIA DE «COMPRAR OTRA VEZ» SE EDITA (Diego, 2026-11-13).
 *
 * «Cuando repito el último pedido y jala la información de los logos, no me
 * deja borrar los logos; me sale el logo de cada posición y el botón de
 * Ajustar logotipo: bórralo con todo lo de Ajuste del bordado. Permite que se
 * puedan borrar los logos que ya se asignaron a una posición. El tamaño y las
 * dimensiones de los copiados siguen bloqueados, pero sí se edita la prenda y
 * se quitan y agregan logos.»
 *
 * La copia se inyecta al borrador tal como la deja `comprar-otra-vez.ts`
 * (`recodificar.deCompra`, NUNCA generado): no se toca el ERP. Claves de
 * logotipo ficticias (LN00001/LN00002): sin datos de clientes.
 *
 * POR QUÉ SIGUE INYECTADA (v44, V44-M08). El botón «Comprar otra vez» sólo
 * existe para un cliente REGISTRADO con historial del ERP
 * (ComprasAnteriores.tsx); el modo sin ERP de la suite no lo ofrece. El
 * recorrido por el botón real ya lo hace `v74-comprar-otra-vez-flujo-real`
 * con el bridge simulado (necesita su build propio). Esta prueba se queda con
 * la copia sembrada para correr en la suite normal. */

test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");

async function copiaDeCompra(page: Page) {
  await clienteNuevo(page, "CLIENTE COMPRA OTRA VEZ");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const logo = (clave: string) => ({
      modo: "imagen",
      logo: clave,
      logoNombre: `LOGO ${clave}`,
      arteDelCliente: false,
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
      descripcion: `LOGO ${clave}`,
      recodificar: {
        deSucursal: "PRUEBAS",
        cveLogo: clave,
        impreso: false,
        observacion: `Recodificación de ${clave} con la medida de la compra PB-10645`,
        deCompra: { serie: "PB", folio: "10645" },
      },
    });
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones)
      r.elecciones = { "0803O0": logo("LN00001"), "0801WJ": logo("LN00002") };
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
}

test("copia de compra: sin «Ajustar logotipo», se quita un logo copiado y el que queda sigue con su medida de compra", async ({
  page,
}) => {
  await copiaDeCompra(page);
  /* Al estudio, en el logotipo de la posición enfocada. */
  await expect.poll(() => paso(page), { timeout: 20_000 }).toMatch(/^(4\.\d|5\.\d)$/);
  for (let i = 0; i < 4 && !/^4\.1$/.test(await paso(page)); i++) {
    await page.getByTitle("Regresar un paso").click();
    await page.waitForTimeout(400);
  }
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/v73-copia-4-1.png` });

  /* 1 · «Ajustar logotipo» y el «Ajuste del bordado» ya no existen. */
  await expect(page.getByText("Ajustar logotipo", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("abrir-hilos")).toHaveCount(0);
  await expect(page.getByTestId("hilos-pantalla-completa")).toHaveCount(0);

  /* 2 · El logotipo copiado se quita de su posición. */
  const quitar = page.getByTestId("quitar-de-la-posicion");
  await expect(quitar).toBeVisible();
  const antes = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    return Object.keys(b.partidas[0].renglones[0].elecciones).length;
  });
  await quitar.click();
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
          return Object.keys(b.partidas[0].renglones[0].elecciones).length;
        }),
      { timeout: 10_000 },
    )
    .toBe(antes - 1);
  if (dir) await page.screenshot({ path: `${dir}/v73-quitado.png` });

  /* 3 · El copiado que queda sigue con la medida de su compra. */
  const resto = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    return Object.values(b.partidas[0].renglones[0].elecciones) as {
      recodificar?: { deCompra?: unknown };
      generado?: boolean;
    }[];
  });
  expect(resto.length).toBe(1);
  expect(resto[0]!.recodificar?.deCompra).toBeTruthy();
  expect(resto[0]!.generado).toBe(false);
});
