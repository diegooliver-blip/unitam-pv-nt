/* EL RELOJ DE 4.1 · cuánto tarda cada etapa desde que llega la imagen hasta
 * que «¿Así está bien?» enseña el logotipo sin fondo (Diego, 2026-10-21:
 * «menos de 3 segundos»). Son `performance.mark` con el prefijo `4.1:`; no
 * viajan a ningún lado. Se leen en DevTools (Rendimiento → Marcas) o con
 * `performance.getEntriesByType("mark")`, que es lo que mide el e2e
 * `tiempo-4-1-menos-de-3s`. */
export function marca41(etapa: string): void {
  try {
    performance.mark(`4.1:${etapa}`);
  } catch {
    /* sin reloj, sin marca: nunca rompe el flujo */
  }
}
