import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, irAlCierre } from "./entrar";

/* FUNCIÓN PREMIUM DEL RESUMEN (Diego, 2026-10-13): tocar la foto de la prenda
 * abre sus 4 vistas con los logotipos ya puestos; tocar una la abre en grande.
 * El bordado se inyecta al borrador —un arte del cliente pintado con canvas en
 * pecho izquierdo, manga izquierda y espalda de la camisa— para no recorrer
 * aquí el alta del logotipo. */
test("la foto del resumen abre las 4 vistas con los logotipos", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE VISTAS");
  await alCarrito(page, "CACSML0A2238C", 2);
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 120;
    const g = c.getContext("2d")!;
    g.fillStyle = "#081d3e";
    g.fillRect(10, 10, 100, 100);
    const arte = c.toDataURL("image/png");
    const b = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const e = {
      modo: "imagen",
      logo: "arte-prueba-1",
      logoNombre: arte,
      arteDelCliente: true,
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
      generado: true,
      descripcion: "LOGO PRUEBA",
    };
    b.partidas[0].llevaBordado = true;
    for (const r of b.partidas[0].renglones)
      r.elecciones = { "0803O0": e, "0801WJ": e, "0803R2": e };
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

  const foto = page.getByTestId("abrir-cuatro-vistas").first();
  await expect(foto).toBeVisible({ timeout: 20000 });
  await foto.click();
  const dialogo = page.getByTestId("cuatro-vistas");
  await expect(dialogo).toBeVisible();
  await expect(page.getByTestId("cuatro-vistas-vista")).toHaveCount(4);
  /* Con logotipos puestos: frente (pecho), lateral (manga) y espalda. */
  await expect(dialogo.locator('[data-bordados]:not([data-bordados="0"])')).toHaveCount(3);

  /* Una vista se abre en grande; Escape regresa a las 4 y otro Escape cierra. */
  await page.getByTestId("cuatro-vistas-vista").nth(1).click();
  await expect(page.getByTestId("visor-de-vistas")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialogo).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialogo).toHaveCount(0);
});
