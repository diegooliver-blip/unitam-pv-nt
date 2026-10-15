import { SUCURSALES } from "@/lib/datos-reales";

/** EL CÓDIGO DEL PEDIDO, SIEMPRE A LA VISTA EN EL RESUMEN (Diego, 2026-10-15;
 *  bloqueado en docs/DEFINIDO-POR-DIEGO.md).
 *
 *  Antes de levantar NO HAY FOLIO DEL ERP: la base lo pone al guardar
 *  (`pedido-erp.tsx`, «SIN SERVIDOR NO HAY FOLIO»). Lo que sí existe es el
 *  código provisional del pedido (`folioProvisional`, el mismo que sella la
 *  evidencia de la firma) y la serie de la sucursal (`SUCURSALES`, dato real
 *  del ERP). Se enseñan los dos con la etiqueta «provisional»; el número del
 *  folio se declara pendiente, no se adivina.
 *
 *  Después de levantar se enseña el folio que dio el servidor. */
export function CodigoDelPedido({
  folio,
  folioProvisional,
  sucursal,
}: {
  folio: string | null;
  folioProvisional: string;
  sucursal: string;
}) {
  if (folio) {
    return (
      <p className="codigo-pedido" data-testid="codigo-del-pedido" data-estado="levantado">
        <span className="codigo-pedido__etiqueta">Pedido · folio</span>
        <span className="codigo-pedido__codigo">{folio}</span>
      </p>
    );
  }
  const serie = SUCURSALES.find((s) => s.clave === sucursal)?.serie ?? null;
  return (
    <p className="codigo-pedido" data-testid="codigo-del-pedido" data-estado="provisional">
      <span className="codigo-pedido__etiqueta">
        Pedido {serie && <span className="codigo-pedido__codigo">{serie}</span>} · folio al levantar
      </span>
      <span className="codigo-pedido__codigo" data-testid="codigo-del-pedido-provisional">
        {folioProvisional}
      </span>
      <span className="codigo-pedido__marca">provisional</span>
    </p>
  );
}
