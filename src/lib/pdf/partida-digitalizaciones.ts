/* LA PARTIDA «DIGITALIZACIONES» · una sola lectura del motor para tres papeles.
 *
 * El cierre en pantalla, la hoja impresa (`DocumentoPedido.tsx`) y el PDF
 * (`secciones.ts`) enseñan la MISMA partida: una fila por cargo que arroja
 * `cargosDeDigitalizacion()`, con su logotipo, su técnica, su motivo y dónde
 * aplica. Si cada papel armara sus filas, un día dirían cosas distintas del
 * mismo cargo. Aquí no se decide nada: el motor ya decidió; esto solo lo pone
 * en renglones.
 *
 * EL MONTO SE ENSEÑA CON IVA DE LA SUCURSAL, como lo dice el mostrador
 * ($137.93 + 16 % = $160.00), y la etiqueta lo aclara: «IVA incl.». El total
 * del pedido sigue sumando el monto SIN IVA dentro de «Cargos» y aplica el IVA
 * una vez sobre el subtotal; por eso el subtotal de esta partida se calcula
 * igual (suma sin IVA, luego IVA) y se imprime también sin IVA, para que quien
 * revise vea que es la misma cifra que entra a «Cargos».
 *
 * LO QUE NO SUMA SE ENSEÑA. Un cargo «por confirmar» (D3) o «por cotizar» (D4)
 * va en su fila, marcado y sin monto, y una nota dice que Diseño lo confirma.
 */
import { redondear, sumar } from "@/lib/centavos";
import type { Partida } from "@/lib/calculo";
import { logoDelCargo, type Digitalizacion, type EstadoDelCargo } from "@/lib/digitalizacion";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";

export type FilaDeDigitalizacion = {
  id: string;
  estado: EstadoDelCargo;
  /** Clave del logotipo, o `null` si es arte nuevo del cliente. */
  clave: string | null;
  /** Lo que se escribe en la columna «Logotipo». */
  logotipo: string;
  tecnica: string;
  tamano: string;
  motivo: string;
  /** «Prenda · posición», una por lugar del pedido que lo comparte. */
  aplicaEn: string[];
  /** Con IVA de la sucursal. `null` = no suma (por confirmar / por cotizar). */
  montoConIva: number | null;
  montoSinIva: number | null;
};

export type PartidaDeDigitalizaciones = {
  filas: FilaDeDigitalizacion[];
  /** Lo que entra al total, sin IVA: la misma cifra que suma «Cargos». */
  subtotalSinIva: number;
  /** El mismo subtotal con el IVA de la sucursal. */
  subtotalConIva: number;
  /** Cuántas filas se enseñan sin sumar. */
  sinMonto: number;
};

export const ETIQUETA_ESTADO: Record<EstadoDelCargo, string> = {
  cobro: "Se cobra",
  "por-confirmar": "Por confirmar",
  "por-cotizar": "Por cotizar",
};

export const NUEVO_SIN_CLAVE = "Nuevo · clave pendiente";

export const NOTA_SIN_MONTO =
  "Los cargos marcados «Por confirmar» o «Por cotizar» no suman al total: Diseño confirmará el monto antes de producir.";

export function partidaDeDigitalizaciones(
  cargos: readonly Digitalizacion[],
  partidas: readonly Pick<Partida, "id" | "modelo" | "descripcion">[],
  tasaIva: number,
): PartidaDeDigitalizaciones {
  const modeloDe = new Map(partidas.map((p) => [p.id, p.modelo]));
  const filas = cargos.map((c): FilaDeDigitalizacion => {
    const { clave } = logoDelCargo(c);
    return {
      id: c.id,
      estado: c.estado,
      clave,
      logotipo: clave ?? NUEVO_SIN_CLAVE,
      tecnica: c.tecnica,
      tamano: c.tamano,
      motivo: c.motivo,
      aplicaEn: c.donde.map(
        (d) => `${d.descripcion} · ${nombreDePosicion(d.posicion, modeloDe.get(d.partida))}`,
      ),
      montoSinIva: c.estado === "cobro" ? c.monto : null,
      montoConIva:
        c.estado === "cobro" && c.monto != null ? redondear(c.monto * (1 + tasaIva)) : null,
    };
  });
  const subtotalSinIva = sumar(...filas.map((f) => f.montoSinIva ?? 0));
  return {
    filas,
    subtotalSinIva,
    subtotalConIva: redondear(subtotalSinIva * (1 + tasaIva)),
    sinMonto: filas.filter((f) => f.montoConIva == null).length,
  };
}
