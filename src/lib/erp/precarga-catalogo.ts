import { PRENDAS, rangoPrenda, seOfrece } from "@/lib/catalogo-oficial";
import { catalogoVivo } from "@/lib/erp/catalogo-vivo";
import {
  EDAD_MAXIMA_VOLATIL_MS,
  precargarArticulos,
  precargarProductos,
} from "@/lib/erp/bridge-cliente";
import { fotoDe } from "@/lib/fotos";
import { listaValida } from "@/lib/precios";
import { compararPrendas } from "@/lib/vitrinas-del-catalogo";

/* EL CATÁLOGO SE CARGA ANTES (Diego, 2026-10-21: «al llegar no se vea ese
 * jalón ni cómo se actualizan los modelos»). Desde que empieza el pedido
 * (`Armar`, pasos 1 y 2) se pide en segundo plano lo mismo que el catálogo
 * pediría al montarse, con la misma caché (`bridge-cliente.ts`):
 *   1. `/erp/productos` (catálogo vivo: descontinuados fuera, modelos del ERP),
 *   2. los artículos de la primera página de «Todas» (agotados),
 *   3. las miniaturas de esa primera página (la foto ya está al pintar).
 * Sin bridge solo precarga las fotos. Nunca decide nada: el catálogo sigue
 * calculándose en `Paso2Prendas` con estos mismos datos. */

const PRIMERA_PAGINA = 24;
let enCurso: { lista: string; t: number } | null = null;

export function precargarCatalogo(listaDelPedido: string | null | undefined): void {
  if (typeof window === "undefined") return;
  const lista = listaValida(listaDelPedido);
  /* Misma lista dentro de 30 s: ya está en camino (la caché revalida sola). */
  if (enCurso?.lista === lista && Date.now() - enCurso.t < EDAD_MAXIMA_VOLATIL_MS) return;
  enCurso = { lista, t: Date.now() };
  void precargarProductos().then((r) => {
    const primeras = catalogoVivo(PRENDAS, r?.datos ?? null)
      .filter(seOfrece)
      .filter((m) => !m.cotizable || rangoPrenda(m.sku, lista))
      .sort(compararPrendas())
      .slice(0, PRIMERA_PAGINA);
    precargarArticulos(primeras.map((m) => m.sku));
    for (const m of primeras) {
      const f = fotoDe(m.foto);
      if (f) {
        const img = new Image();
        img.decoding = "async";
        img.src = f.mini;
      }
    }
  });
}
