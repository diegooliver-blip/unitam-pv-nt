import type { Page } from "@playwright/test";

/* EL ACERCAMIENTO DURA 1.6 s Y REGRESA SOLO (DEFINIDO 2026-10-30). Con la
 * máquina cargada, un `expect` que pregunta después puede llegar cuando ya
 * regresó. Se deja un vigilante ANTES del toque que anota si la lente llegó a
 * acercarse, y la prueba lo consulta cuando quiera. */
export async function vigilarAcercamiento(page: Page): Promise<() => Promise<boolean>> {
  await page.evaluate(() => {
    const w = window as unknown as { __acercada?: boolean; __vigia?: MutationObserver };
    w.__acercada = !!document.querySelector('.prenda-lente[data-acercada="si"]');
    w.__vigia?.disconnect();
    w.__vigia = new MutationObserver(() => {
      if (document.querySelector('.prenda-lente[data-acercada="si"]')) w.__acercada = true;
    });
    w.__vigia.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-acercada"],
    });
  });
  return () => page.evaluate(() => !!(window as unknown as { __acercada?: boolean }).__acercada);
}
