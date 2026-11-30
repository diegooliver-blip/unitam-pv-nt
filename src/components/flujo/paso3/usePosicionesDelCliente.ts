import { useEffect, useState } from "react";
import { bridge, usePedidosDelCliente } from "@/lib/erp/bridge-cliente";
import { posicionesQueUsaElCliente } from "@/lib/posiciones-mas-usadas";

/* LAS POSICIONES QUE ESTE CLIENTE YA BORDÓ EN ESTA PRENDA (v44 · P5).
 *
 * De sus últimos pedidos (la lista de «Comprar otra vez», que ya trae los
 * modelos de cada uno) se abren SÓLO los que llevan este modelo —a lo más
 * dos, los más recientes— con el mismo `bridge.pedido` del copiado, y de sus
 * logotipos sale la clave de posición. Sin cliente, sin ERP o sin pedido con
 * este modelo: lista vacía (nada inventado; el orden cae al uso real). */
const MAX_PEDIDOS = 2;

export function usePosicionesDelCliente(cliente: string | null, sku: string | null): string[] {
  const lista = usePedidosDelCliente(cliente).r?.datos ?? null;
  const modelo = (sku ?? "").trim().toUpperCase().slice(0, 13);
  const conModelo = (lista ?? [])
    .filter((p) => modelo.length === 13 && p.modelos.some((m) => m.toUpperCase() === modelo))
    .slice(0, MAX_PEDIDOS);
  const llave = conModelo.map((p) => `${p.serie}-${p.folio}`).join(",");
  const [claves, setClaves] = useState<{ llave: string; claves: string[] }>({
    llave: "",
    claves: [],
  });
  useEffect(() => {
    if (!llave || !sku) return;
    let vivo = true;
    void Promise.all(conModelo.map((p) => bridge.pedido(p.serie, p.folio).catch(() => null)))
      .then((rs) => {
        const pedidos = rs.flatMap((r) => (r?.datos ? [r.datos] : []));
        if (vivo) setClaves({ llave, claves: posicionesQueUsaElCliente(pedidos, sku) });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la llave ya resume la lista
  }, [llave, sku]);
  return claves.llave === llave ? claves.claves : [];
}
