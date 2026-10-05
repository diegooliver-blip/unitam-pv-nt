import {
  PAQUETERIA_POR_OMISION,
  PAQUETERIAS,
  validarPaqueteria,
} from "@/lib/erp/sucursales-del-erp";
import type { Encabezado, Partida } from "@/lib/calculo";

/* La entrada de `validarPaqueteria()` armada con lo que sabe el pedido de la
 * tablet. Ver el comentario de cabecera de AutorizacionFlete.tsx. */

export type EstadoAutorizacion = "sin-pedir" | "autorizado" | "rechazado" | "no-disponible";

function idDePaqueteria(nombre: string): number | null {
  const n = nombre.trim().toUpperCase();
  if (!n) return null;
  if (n === "TIENDA") return PAQUETERIA_POR_OMISION;
  return PAQUETERIAS.find((p) => p.nombre.toUpperCase() === n)?.id ?? null;
}

export function motivoDePaqueteria(
  e: Pick<Encabezado, "rfc">,
  paqueteria: string,
  partidas: readonly Partida[],
  autorizado: boolean,
): string | null {
  return validarPaqueteria({
    idPaqueteria: idDePaqueteria(paqueteria),
    tienePartidaPaqueteria: partidas.some((p) => /flete|paqueter/i.test(p.descripcion)),
    fleteGratis: false,
    fleteSinCobro: false,
    autorizadoConContrasena: autorizado,
    cliente: e.rfc?.trim() ? e.rfc.trim().toUpperCase() : null,
  });
}
