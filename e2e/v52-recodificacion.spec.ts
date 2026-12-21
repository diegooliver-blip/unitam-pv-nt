import { expect, test } from "@playwright/test";
import { abrirTalla, clienteNuevo } from "./entrar";

/* v52 · RECODIFICACIÓN DE UN LOGOTIPO DE OTRA SUCURSAL (Diego, 2026-10-16).
 *
 * El pedido es de PRUEBAS y el índice es de NORTE: al elegir un logotipo del
 * índice sale el aviso «Este logotipo es de la sucursal NORTE · RECODIFICACIÓN
 * · sin costo (LG012A $0.00)» con Cancelar / Usar y recodificar. Sin ERP en el
 * preview, la dueña sale del origen del índice y el aviso lo dice. El cargo se
 * ve en el carrito como «Recodificación de LNxxxx (de sucursal NORTE) · sin
 * costo» (recodificaciones gratis siempre, DEFINIDO 2026-11-24). */

test.beforeEach(() => {
  test.slow();
});

test("logotipo de otra sucursal: aviso, cancelar, aceptar y cargo en el carrito", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RECODIFICACION");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();

  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* SÓLO LOS DE LA SUCURSAL POR OMISIÓN (Diego, 2026-12-14): los de otra
   * sucursal salen con el interruptor «Todas las sucursales» encendido. */
  {
    const todas = page.getByTestId("todas-las-sucursales");
    await expect(todas).toBeVisible();
    if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
    await expect(todas).toHaveAttribute("aria-checked", "true");
  }
  /* Con bridge (2026-10-18) el buscador es el vivo de todas las sucursales y
   * cada renglón dice su dueña; sin bridge, el índice de NORTE. */
  const vivo = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const estatico = page.getByTestId("etiqueta-otra-sucursal");
  /* El índice local llega primero y el vivo lo reemplaza: con ERP se espera
   * al vivo; sólo si no llega se sigue con el índice. */
  const conBridge = await vivo
    .first()
    .waitFor({ state: "visible", timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (!conBridge) await expect(estatico.first()).toBeVisible();
  const primero = conBridge
    ? vivo.first()
    : /* El renglón que lleva la etiqueta «otra sucursal»: el primero del índice
       * puede ser de esta sucursal (Serie PB) y no recodifica. */
      page.locator('[data-testid="de-donde-sale"] ul button').filter({ has: estatico }).first();
  const dueña = conBridge
    ? (/^De (\S+)/.exec(
        (await primero.getByTestId("estado-en-sucursal").innerText()).trim(),
      )?.[1] ?? "")
    : "NORTE";
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();

  /* Cancelar no elige nada. */
  await primero.click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  const aviso = page.getByTestId("aviso-recodificacion");
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  await expect(aviso).toContainText(`sucursal ${dueña}`);
  await expect(aviso).toContainText(/RECODIFICACIÓN/);
  /* Recodificaciones gratis siempre (DEFINIDO 2026-11-24): el aviso nombra el
   * artículo del ERP, pero dice «sin costo» y $0.00, nunca «se cobrará». */
  await expect(aviso).toContainText(/sin costo/);
  await expect(aviso).toContainText(/LG01[23]A \$0\.00/);
  await expect(aviso).not.toContainText(/se cobrar/);
  await expect(page.getByTestId("recod-observacion")).toHaveValue(
    new RegExp(`Recodificación de ${clave} de sucursal ${dueña}`),
  );
  await page.getByTestId("recod-cancelar").click();
  await expect(aviso).toHaveCount(0);

  /* Usar y recodificar. Se vuelve a tocar EL MISMO logotipo (por su clave):
   * con el ERP en vivo la lista puede reordenarse tras cancelar. */
  await (conBridge ? vivo : page.locator('[data-testid="de-donde-sale"] ul button'))
    .filter({ hasText: clave })
    .first()
    .click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  await page.getByTestId("recod-usar").click();
  await expect(aviso).toHaveCount(0);

  /* El renglón en el carrito: RECODIFICACIONES GRATIS SIEMPRE (orden 10 del
   * 24-nov, DEFINIDO 2026-11-24). Se sigue declarando, pero sin costo. */
  await page.getByTestId("abrir-pedido").click();
  const cargo = page.getByTestId("carrito-recodificacion").first();
  await expect(cargo).toBeVisible({ timeout: 15_000 });
  await expect(cargo).toContainText(
    new RegExp(`Recodificación de ${clave} \\(de sucursal ${dueña}\\) · sin costo`),
  );
  await expect(cargo).toContainText("$0.00");
});
