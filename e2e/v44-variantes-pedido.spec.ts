import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* v44 · V44-M07 · VARIANTES DEL PEDIDO SIN PRUEBA e2e.
 *
 * La matriz de variantes (v44) encontró tres sin recorrido de navegador:
 * pedido grande (100+ piezas), cliente con lista de precios restringida y
 * talla agotada. La primera se recorre en el modo sin ERP; las otras dos sólo
 * existen con el ERP vivo y aquí se declaran saltadas con su razón. */

test("pedido de 120 piezas: entra al carrito completo y el borrador guarda las 120", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE PEDIDO GRANDE");
  await alCarrito(page, "CACSML0A2238C", 120);
  const piezas = await page.evaluate(() => {
    /* Se busca el 120 en cualquier campo de cantidad del borrador, sin
     * depender de la forma exacta del renglón. */
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "{}") as unknown;
    const vistos: number[] = [];
    const recorrer = (v: unknown, llave = ""): void => {
      if (typeof v === "number" && /cantidad|piezas/i.test(llave)) vistos.push(v);
      else if (Array.isArray(v)) v.forEach((x) => recorrer(x, llave));
      else if (v && typeof v === "object")
        for (const [k, x] of Object.entries(v)) recorrer(x, /^\d|^[A-Z0-9]+$/.test(k) ? llave : k);
    };
    recorrer(b);
    return Math.max(0, ...vistos);
  });
  expect(piezas).toBe(120);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await expect(page.getByRole("dialog", { name: "Carrito del pedido" })).toContainText("120");
});

test("cliente con lista de precios restringida (OUTLET / APROMOCION)", () => {
  test.skip(
    true,
    "Sin ERP no hay cliente registrado ni sus listas (listas-del-cliente.ts lee las del ERP); el cliente nuevo de mostrador siempre cobra con la lista OFICIAL.",
  );
});

test("talla agotada", () => {
  test.skip(
    true,
    "«Agotado» sale de useAgotadosDelErp (existencias del ERP); sin ERP no hay existencias y v41-sin-erp ya prueba que no se marca nada como agotado.",
  );
});
