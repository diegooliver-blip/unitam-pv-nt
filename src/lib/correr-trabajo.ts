/* ═══════════════════════════════════════════════════════════════════════════
 * CORRER UN TRABAJO DE LOGO · el pipeline automático, fuera de la pantalla
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Es el MISMO efecto que vivía dentro de `/logotipo` (preparar → si no alcanzó,
 * reconstruir → ajustar al ERP y leer hilos), sacado tal cual a una función
 * para poder correrlo una vez por imagen. No cambia el pipeline ni su salida:
 * sólo, en vez de llamar a ~10 `setX`, entrega parches del `TrabajoDeLogo`.
 *
 * `onCambio` recibe una función (estado anterior → parche): así las etapas se
 * acumulan sobre lo último que hay, como hacía `setEtapas((e) => …)`.
 * `señal` corta todo lo que llegue tarde (la imagen se quitó o se cambió).
 */
import {
  cerrarPendientes,
  conAviso,
  etapasIniciales,
} from "@/components/erp/bordado/portal/automatico/desde-el-pipeline";
import { motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import type { Resultado } from "@/lib/logo-imagen";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import type { LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import type { TrabajoDeLogo } from "@/lib/trabajos-de-logo";

export type CambioDeTrabajo = (t: TrabajoDeLogo) => Partial<TrabajoDeLogo>;

export type OpcionesDeCorrida = {
  /** La posición vigente; se lee al momento (moverla no vuelve a correr). */
  posicion: () => string;
};

/** El ajuste del ERP y los hilos, sobre el logotipo final. */
export async function ajustarYLeer(
  logotipo: LogotipoPreparado,
  posicion: string,
): Promise<{ resultado: Resultado | null; mapa: MapaDeHilos | null }> {
  const { ajustarParaElErpDesde, leerHilosDelLogotipo } =
    await import("@/lib/vector/preparar-logotipo");
  const [r, m] = await Promise.all([
    ajustarParaElErpDesde(logotipo, posicion).catch(() => null),
    leerHilosDelLogotipo(logotipo).catch(() => null),
  ]);
  return { resultado: r, mapa: m };
}

/** Parche que deja el ajuste en el trabajo: el resultado manual no se pisa. */
export function conElAjuste(r: Resultado | null, m: MapaDeHilos | null): CambioDeTrabajo {
  return (t) => ({ ...(r && !t.usadoAMano ? { resultado: r } : {}), mapaAuto: m });
}

export async function correrTrabajo(
  original: string,
  opciones: OpcionesDeCorrida,
  onCambio: (f: CambioDeTrabajo) => void,
  señal: AbortSignal,
): Promise<void> {
  const vivo = () => !señal.aborted;
  onCambio(() => ({ iniciado: true }));
  const { prepararLogotipo } = await import("@/lib/vector/preparar-logotipo");
  let logotipo: LogotipoPreparado;
  try {
    logotipo = await prepararLogotipo(original, {
      posicion: opciones.posicion(),
      onEtapa: (a) => {
        if (vivo()) onCambio((t) => ({ etapas: conAviso(t.etapas, a) }));
      },
    });
  } catch (e) {
    if (!vivo()) return;
    onCambio((t) => ({
      etapas: cerrarPendientes(t.etapas),
      fallo: e instanceof Error && e.message ? e.message : motivoNoSePudoLeer(),
      terminado: true,
    }));
    return;
  }
  if (!vivo()) return;
  onCambio((t) => ({ etapas: cerrarPendientes(t.etapas), preparado: logotipo }));
  if (logotipo.estado === "volver-a-tomar") {
    /* LA FOTO NO ALCANZÓ: se intenta reconstruir (nunca antes). */
    onCambio(() => ({ reconstruyendo: true, terminado: true }));
    const { reconstruirEnElNavegador } = await import("@/lib/vector/reconstruir-en-el-navegador");
    let etapasDeLaReconstruccion = etapasIniciales();
    const d = await reconstruirEnElNavegador(logotipo, original, async (s) => {
      const l = await prepararLogotipo(s, {
        posicion: opciones.posicion(),
        onEtapa: (a) => {
          etapasDeLaReconstruccion = conAviso(etapasDeLaReconstruccion, a);
        },
      });
      return { aceptado: l.estado !== "volver-a-tomar", valor: l };
    }).catch((e: unknown) => {
      console.error("[reconstruccion-ia]", e);
      return { tipo: "fallo" as const, motivo: "" };
    });
    if (!vivo()) return;
    if (d.tipo === "aceptada")
      onCambio(() => ({
        propuesta: {
          reconstruida: d.reconstruida,
          preparado: d.preparado,
          etapas: cerrarPendientes(etapasDeLaReconstruccion),
          procedencia: d.procedencia,
        },
      }));
    else if (d.tipo === "rechazada") onCambio(() => ({ notaReconstruccion: d.nota }));
    onCambio(() => ({ reconstruyendo: false }));
    return;
  }
  onCambio(() => ({ terminado: true }));
  const { resultado, mapa } = await ajustarYLeer(logotipo, opciones.posicion());
  if (!vivo()) return;
  onCambio(conElAjuste(resultado, mapa));
}
