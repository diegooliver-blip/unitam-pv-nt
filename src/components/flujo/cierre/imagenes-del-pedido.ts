import { useSyncExternalStore } from "react";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { esPendiente } from "@/lib/alta-nt/contrato";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { refLogoDe } from "@/lib/erp/pedido-pv/logotipos";
import { nombreParaElServidor } from "@/lib/pedido-solicitud";
import type { fichasConArte } from "@/components/flujo/ficha-del-pedido";

/* LOS JPG DEL NT, POR ref_logo (Diego, 2026-10-13: «analiza por qué no llega la
 * imagen»). El JPG de 350 px se arma en el cierre (`Paso4Cerrar`, canvas) y
 * sólo lo usaba el envío automático del comprobante, que necesita el bridge en
 * la MISMA computadora. Desde otra (la laptop) nunca salía, y el JSON de
 * «Simular envío» que se copia no lo traía: ningún pedido de prueba llevó
 * imagen. Ahora el cierre lo publica aquí y lo leen la simulación (el JSON
 * copiado lo lleva en `envio.imagenes[].jpg`) y el envío automático. */

export type ImagenDelPedido = { ref_logo: string; jpg: string };

/** De las altas ya armadas (con su JPG) a la lista por ref_logo. Puro. */
export function imagenesDelPedido(
  altasNT: readonly (AltaDeLogotipoNT | null | "catalogo")[],
  conArte: ReturnType<typeof fichasConArte>,
): ImagenDelPedido[] {
  const out: ImagenDelPedido[] = [];
  altasNT.forEach((alta, i) => {
    if (!alta || alta === "catalogo" || esPendiente(alta.imagen)) return;
    const uso = conArte[i]?.logotipo.usos[0];
    if (!uso) return;
    const ref = refLogoDe(
      llaveDeLogo({ ...uso.eleccion, logoNombre: nombreParaElServidor(uso.eleccion.logoNombre) }),
    );
    out.push({ ref_logo: ref, jpg: alta.imagen.valor.base64 });
  });
  return out;
}

let actuales: readonly ImagenDelPedido[] = [];
const oyentes = new Set<() => void>();

/** El cierre publica los JPG en cuanto los tiene. */
export function publicarImagenesDelPedido(lista: readonly ImagenDelPedido[]): void {
  const igual =
    lista.length === actuales.length &&
    lista.every((x, i) => x.ref_logo === actuales[i]?.ref_logo && x.jpg === actuales[i]?.jpg);
  if (igual) return;
  actuales = lista;
  for (const o of oyentes) o();
}

export function useImagenesDelPedido(): readonly ImagenDelPedido[] {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => actuales,
    () => actuales,
  );
}
