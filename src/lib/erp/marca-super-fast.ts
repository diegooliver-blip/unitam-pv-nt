/* SUPERFAST: SÓLO LA MARCA (mandato de Diego, 2026-10-06).
 *
 * El pedido se marca SuperFast y la marca viaja al NT. Aquí NO se calculan
 * cargos ni plazos propios de SuperFast: el precio SuperFast vive en la base
 * (pvPrecioSF, `CambioListaPrecio.Cambiarsf`, CambioListaPrecio.cs:204-215) y
 * no lo tenemos. Las reglas de si un pedido APLICA están en `super-fast.ts`.
 *
 * 1. En el NT SuperFast es del PEDIDO, no de la partida:
 *    Unitam.Core/Pedidos/Models/EditorPedido.cs:304   public bool SuperFast { get; set; }
 *    EditorPedido.cs:2048   item.SuperFast = this.SuperFast ? "S" : "N";
 *    Unitam.Repositories/Pedidos/PedidosCRUDRepository.cs:66   sp.SuperFast = pedido.SuperFast;
 *    BD/Stored Procedures/spu_Pedidos_Ins_Upd.sql:63    @pSuperFast VarChar(2) = 'N',
 *    spu_Pedidos_Ins_Upd.sql:985 (INSERT pvPedidos) y :1046 (UPDATE, `paquete = @pSuperFast`).
 *    La tablet marca por partida (`Partida.express`, el control que ya existe);
 *    basta una partida marcada para que el pedido viaje con 'S'. */
export function superFastDelPedido(partidas: readonly { express: boolean }[]): "S" | "N" {
  return partidas.some((p) => p.express) ? "S" : "N";
}

/** Lo que se imprime en el resumen y el PDF: una marca, sin monto. */
export const rotuloSuperFast = (partidas: readonly { express: boolean }[]): string =>
  superFastDelPedido(partidas) === "S" ? "sí (marcado)" : "no";

/* 2. Lo que el NT hace con la marca al grabar, y que la plataforma debe saber
 *    ANTES de mandarla (no se calcula nada; se avisa):
 *
 *  a) spu_Pedidos_Ins_Upd.sql:368-371
 *       if @pPrendasDaniadas = 'S' AND @pSuperFast = 'S' begin
 *         raiserror('El pedido no puede ser de PRENDAS DAÑADAS y SUPER FAST', 16, 1)
 *     (ya replicada en `super-fast.ts`, causa «prendas-danadas»).
 *
 *  b) spu_Pedidos_Ins_Upd.sql:775-793
 *       if @pSuperFast = 'S' ... inner join UNITA..IV00108 b on b.ITEMNMBR = a.Tamanio
 *         and b.PRCLEVEL = a.ListaPrecios
 *       if (Select count(sku) From #PreciosValx Where PrecioPed = PrecioLis) > 0
 *         raiserror('Favor de actualizar SuperFast', 16, 1)
 *     Con la marca puesta, un bordado cobrado al precio NORMAL de su lista hace
 *     que el NT rechace el pedido completo. Como la plataforma no tiene el precio
 *     SuperFast, todo pedido marcado y con bordados queda en este caso.
 *
 *  HALLAZGO: la regla de «≤ 6 000 puntadas» y la de gorra 3D por sucursal
 *  (spu_Pedidos_Ins_Upd.sql:742-767) están DENTRO de un comentario /* … *\/
 *  (:734-768) en el checkout. No se replican como rechazo del NT. */
export type BordadoConPrecio = {
  claveTamano: string; // a.Tamanio (LG00xx)
  lista: string; // a.ListaPrecios
  precioDelPedido: number; // a.PrecioUnitario
  /** UOMPRICE de IV00108 para (clave, lista); `null` = no lo tenemos. */
  precioDeLista: number | null;
};

export type RechazoSuperFast =
  | { estado: "pasa"; motivo: string }
  | { estado: "rechaza"; motivo: string; claves: string[] }
  | { estado: "no-se-sabe"; motivo: string };

export function rechazoPorPrecioNormal(
  superFast: "S" | "N",
  bordados: readonly BordadoConPrecio[],
): RechazoSuperFast {
  if (superFast !== "S" || bordados.length === 0)
    return { estado: "pasa", motivo: "Sin SuperFast o sin bordados, el NT no revisa este precio." };
  const iguales = bordados.filter(
    (b) => b.precioDeLista != null && Math.abs(b.precioDelPedido - b.precioDeLista) < 0.005,
  );
  if (iguales.length > 0)
    return {
      estado: "rechaza",
      motivo:
        "Marcado SuperFast, el sistema rechaza bordados cobrados al precio normal («Favor de actualizar SuperFast»). Falta el precio SuperFast.",
      claves: [...new Set(iguales.map((b) => b.claveTamano))],
    };
  if (bordados.some((b) => b.precioDeLista == null))
    return {
      estado: "no-se-sabe",
      motivo:
        "No tenemos el precio de lista de algún bordado: no se sabe si el sistema lo rechazará por SuperFast.",
    };
  return { estado: "pasa", motivo: "Ningún bordado va al precio normal de su lista." };
}

export const MOTIVO_LOGOS_CON_SUPER_FAST =
  "Pedido marcado SuperFast: el NT rechaza los bordados a precio normal (spu_Pedidos_Ins_Upd.sql:775-793) y el precio SuperFast (pvPrecioSF) no está en la plataforma.";
