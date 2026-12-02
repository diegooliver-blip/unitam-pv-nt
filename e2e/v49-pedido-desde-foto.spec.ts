import { expect, test } from "@playwright/test";
import { clienteNuevo, cruzarElMarcado } from "./entrar";

/* v49 · EL PEDIDO DESDE UNA FOTO (Diego, 2026-12-02). La cámara junto al
 * buscador abre «Subir documento» / «Tomar captura con dispositivo móvil».
 * Con el lector real (un CSV se lee por reglas, sin modelo de lenguaje): la
 * clave exacta queda elegida; «BLUSA BLANCA» queda ambigua y NO entra hasta
 * elegir prenda y talla; al agregar entra todo por el mismo camino del carrito. */

const CSV = Buffer.from(
  ["Modelo,Talla,Piezas", "PLCSTPCJ6301C,CH,4", "BLUSA BLANCA,M,6", ""].join(
    String.fromCharCode(10),
  ),
  "utf8",
);

test.beforeEach(async ({ page }) => {
  await cruzarElMarcado(page);
});

test("subir una foto, elegir el candidato y agregar al carrito", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE FOTO PEDIDO");
  await page.getByTestId("pedido-desde-foto").click();
  const hoja = page.getByTestId("pedido-desde-archivo");
  await expect(hoja).toBeVisible();
  await expect(hoja.getByTestId("pda-subir-documento")).toContainText("Subir documento");
  await expect(hoja.getByTestId("pda-con-celular")).toContainText(
    "Tomar captura con dispositivo móvil",
  );

  /* El QR lleva al MISMO relevo, en modo pedido. */
  await hoja.getByTestId("pda-con-celular").click();
  await expect(hoja.getByTestId("pda-qr-url")).toContainText(
    /\/subir\/[a-z0-9]{16,32}\?modo=pedido/,
  );
  await hoja.getByRole("button", { name: "Atrás" }).click();

  await hoja.getByTestId("pda-archivo").setInputFiles({
    name: "pedido.csv",
    mimeType: "text/csv",
    buffer: CSV,
  });
  await expect(hoja.getByRole("heading", { name: "Esto leí del pedido" })).toBeVisible({
    timeout: 20_000,
  });
  const renglones = hoja.getByTestId("pda-renglon");
  await expect(renglones).toHaveCount(2);
  await expect(renglones.nth(0)).toHaveAttribute("data-listo", "true");
  /* El ambiguo: pendiente, con su duda a la vista. */
  await expect(renglones.nth(1)).toHaveAttribute("data-listo", "false");
  await expect(renglones.nth(1)).toHaveAttribute("data-duda", "true");
  await expect(hoja.getByTestId("pda-pendientes")).toContainText("1 renglón pendiente");
  await expect(hoja.getByTestId("pda-agregar")).toHaveText("Agregar 4 prendas al carrito");

  const candidatos = renglones.nth(1).getByTestId("pda-candidato");
  expect(await candidatos.count()).toBeGreaterThan(0);
  await candidatos.nth(0).click();
  await expect(candidatos.nth(0)).toHaveAttribute("aria-pressed", "true");
  if ((await renglones.nth(1).getAttribute("data-listo")) !== "true") {
    const talla = renglones.nth(1).getByTestId("pda-talla");
    const opciones = await talla.locator("option").allTextContents();
    const primera = opciones.find((o) => o !== "Elige…");
    expect(primera).toBeTruthy();
    await talla.selectOption(primera!);
  }
  await expect(renglones.nth(1)).toHaveAttribute("data-listo", "true");
  await expect(hoja.getByTestId("pda-agregar")).toHaveText("Agregar 10 prendas al carrito");

  await hoja.getByTestId("pda-agregar").click();
  await expect(hoja).toHaveCount(0);
  await expect(page.getByTestId("catalogo-agregado")).toContainText("10 piezas");

  /* Las dos partidas quedaron en el pedido (el borrador las guarda). */
  await expect
    .poll(
      async () => {
        const b = await page.evaluate(() => localStorage.getItem("unitam:borrador") ?? "");
        const partidas = (JSON.parse(b || "{}") as { partidas?: { renglones: unknown[] }[] })
          .partidas;
        return partidas?.map((p) => p.renglones.length).join(",") ?? "";
      },
      { timeout: 5_000 },
    )
    .toBe("1,1");
});

test("un archivo que no se puede leer se dice, no se manda", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE FOTO MALA");
  await page.getByTestId("pedido-desde-foto").click();
  const hoja = page.getByTestId("pedido-desde-archivo");
  await hoja.getByTestId("pda-archivo").setInputFiles({
    name: "virus.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("MZ"),
  });
  await expect(hoja.getByTestId("pda-error")).toContainText("no es un formato");
});
