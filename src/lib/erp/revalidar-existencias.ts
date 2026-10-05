import { bridge, type ClienteDelBridge } from "@/lib/erp/bridge-cliente";
import { estadoDeTalla, type EstadoDeTalla } from "@/lib/erp/contrato-bridge";
import { topeDelNt } from "@/lib/erp/estado-de-talla";

/* REVALIDACIÓN DE EXISTENCIAS AL CIERRE (v41 · 7-D).
 *
 * Entre que la colaboradora eligió la talla y el cobro pueden pasar minutos, y
 * en ese tiempo otra caja pudo vender la última pieza. Esto vuelve a consultar
 * el bridge UNA vez por modelo (SKU de 13) y devuelve solo los renglones
 * afectados. No decide nada: el cierre (otro módulo) decide qué enseñar.
 *
 * Devuelve `null` si no se pudo verificar NINGÚN modelo (sin ERP, bridge
 * caído y sin copia): «no verificado» no es lo mismo que «todo bien».
 */

export type LineaAfectada = {
  partidaId: string;
  modelo: string;
  sku: string;
  talla: string;
  cantidad: number;
  estado: EstadoDeTalla;
  tienda: number;
  almacen: number;
  /** Por qué se marca, en palabras de mostrador. */
  motivo: "agotada" | "solo-almacen" | "no-alcanza";
  /** La existencia viene de la copia guardada, no del ERP en vivo. */
  desdeCopia: boolean;
};

type PartidaParaRevalidar = {
  id: string;
  modelo: string;
  renglones: ReadonlyArray<{ talla: string; cantidad: number }>;
};

export async function revalidarExistencias(
  partidas: readonly PartidaParaRevalidar[],
  cliente: Pick<ClienteDelBridge, "activo" | "articulo"> = bridge,
): Promise<LineaAfectada[] | null> {
  if (!cliente.activo) return null;
  const modelos = [...new Set(partidas.map((p) => p.modelo.trim().toUpperCase()))].filter(Boolean);
  // `?fresco=1`: el bridge salta su caché de 15 s; al cierre manda el ERP de ahora.
  const respuestas = await Promise.all(modelos.map((m) => cliente.articulo(m, true)));
  const porModelo = new Map(modelos.map((m, i) => [m, respuestas[i] ?? null]));
  if (respuestas.every((r) => !r)) return null;

  const afectadas: LineaAfectada[] = [];
  for (const p of partidas) {
    const modelo = p.modelo.trim().toUpperCase();
    const art = porModelo.get(modelo);
    if (!art) continue;
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      const t = art.datos.tallas.find(
        (x) => x.talla.trim().toUpperCase() === r.talla.trim().toUpperCase(),
      );
      if (!t) continue;
      const estado = estadoDeTalla(t);
      /* Regla del NT (estado-de-talla.ts R10/R11): la vigente de una familia
       * fuera de pvValidaExiClase no tiene tope de almacén → nunca «no
       * alcanza»; se surte de producción. La descontinuada cuenta traspasos. */
      const nt = topeDelNt(t);
      const motivo: LineaAfectada["motivo"] | null = !nt.capturable
        ? "agotada"
        : nt.tope != null && r.cantidad > nt.tope
          ? "no-alcanza"
          : t.tienda >= r.cantidad
            ? null
            : "solo-almacen";
      if (!motivo) continue;
      afectadas.push({
        partidaId: p.id,
        modelo,
        sku: t.sku,
        talla: t.talla,
        cantidad: r.cantidad,
        estado,
        tienda: t.tienda,
        almacen: t.almacen,
        motivo,
        desdeCopia: art.copiaLocal || art.origen === "snapshot",
      });
    }
  }
  return afectadas;
}
