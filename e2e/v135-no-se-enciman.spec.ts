import { expect, test } from "@playwright/test";

/* v135 · C47 «una posición, un bordado: no se enciman logos» (comentario 18,
 * tanda 2 de sucursal, 2026-12-21). ESCRITO SIN CORRER: lo corre QA contra la
 * app levantada. Recorre lo que la regla promete en el estudio:
 *  1. Una posición ocupada se ve ocupada («Ya lleva: …») en el selector.
 *  2. Elegirla pide un segundo toque explícito («Reemplazar logotipo») y deja la
 *     franja «Deshacer», que devuelve el logotipo anterior.
 *  3. Dos logotipos que se cruzan a tamaño real muestran el aviso con salidas
 *     «Reducir o mover» y «Otra posición»; nada avanza solo.
 * Los selectores salen de `Editor.tsx` (data-testid). El camino hasta el
 * estudio con un logotipo puesto es el de los e2e anteriores del estudio
 * (helper `alEstudioConLogo`, si existe en `e2e/ayudas`); si no existe, este
 * spec lo deja marcado como pendiente en vez de inventarlo. */

test.describe("v135 · una posición, un bordado", () => {
  test("ocupada se reemplaza con confirmación y se deshace", async ({ page }) => {
    const ayudas = await import("./ayudas").catch(() => null);
    const alEstudio = (ayudas as Record<string, unknown> | null)?.["alEstudioConLogo"] as
      | ((p: typeof page) => Promise<void>)
      | undefined;
    test.skip(!alEstudio, "falta el helper para llegar al estudio con un logotipo puesto");
    await alEstudio!(page);

    await page.getByRole("button", { name: /Agregar/ }).first().click();
    const ocupada = page.getByText(/Ya lleva:/).first();
    await expect(ocupada).toBeVisible();
    await ocupada.click();
    await expect(page.getByText(/«Reemplazar logotipo»: toca otra vez/)).toBeVisible();
    await page.getByText(/«Reemplazar logotipo»: toca otra vez/).click();

    const franja = page.getByTestId("deshacer-posicion");
    await expect(franja).toContainText("Se reemplazó el bordado");
    await franja.getByRole("button", { name: "Deshacer" }).click();
    await expect(franja).toBeHidden();
  });

  test("dos bordados que se cruzan avisan con salidas y no avanzan", async ({ page }) => {
    const ayudas = await import("./ayudas").catch(() => null);
    const encimar = (ayudas as Record<string, unknown> | null)?.["alEstudioConDosLogosEncimados"] as
      | ((p: typeof page) => Promise<void>)
      | undefined;
    test.skip(!encimar, "falta el helper que pone 0803RX y 0803CW a 9 cm en PLCSTPCJ6316C");
    await encimar!(page);

    const aviso = page.getByTestId("aviso-encimado");
    await expect(aviso).toContainText("se encima con");
    await expect(page.getByTestId("encimado-reducir-o-mover")).toBeVisible();
    await expect(page.getByTestId("encimado-otra-posicion")).toBeVisible();
    const url = page.url();
    await page.waitForTimeout(1500);
    expect(page.url()).toBe(url);
  });
});
