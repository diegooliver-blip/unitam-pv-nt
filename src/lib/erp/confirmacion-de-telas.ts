import { hilosParaElNt } from "@/lib/hilos-mapa";
import type { Eleccion, Partida } from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import {
  esLogoNuevo,
  llaveDelLogoNuevo,
  logosNuevosDelPedido,
  type LogoNuevoDelPedido,
} from "@/lib/erp/plan-json";
import {
  pideTelaDeMuestra,
  validarTelaDeMuestra,
  type ContextoDeTela,
} from "@/lib/erp/telas-de-muestra";

/* UN SOLO «CONFIRMAR TELA DE MUESTRA» (Diego, 2026-10-14: «dejar 1 solo botón al
 * final… sin que se muestren como 8 botones de confirmación obligatorios»).
 *
 * La confirmación es UNA para todo el pedido: quién, cuándo y la huella de lo que
 * se confirmó (cada logotipo nuevo que pide tela, su técnica y su tela). Si
 * después cambia un logotipo, su técnica o su tela, la huella ya no cuadra y la
 * confirmación se cae sola. Sin confirmación vigente no se levanta el pedido
 * (D5, Diego 2026-10-14). Qué tela vale para qué tipo de bordado sigue siendo de
 * `telas-de-muestra.ts`: aquí sólo se junta y se sella. */

export type Tela = { cve_tipotela: string; art: string };

export type ConfirmacionDeTelas = {
  quien: string;
  /** ISO 8601. */
  en: string;
  huella: string;
};

/** Las prendas del pedido donde va ese logotipo nuevo. */
export function prendasDelLogo(partidas: readonly Partida[], llave: string): Partida[] {
  return partidas.filter((p) =>
    renglonesPorGrupo(p.renglones).some((r) =>
      Object.values(r.elecciones).some((x) => esLogoNuevo(x) && llaveDelLogoNuevo(x) === llave),
    ),
  );
}

/** Prenda + colores del logotipo: el impreso acepta o no una tela según sus
 *  colores (`validarTelaDeMuestra`, AccionesLogotipos.cs:1579-1606). */
export const contextoDe = (p: Partida, e?: Eleccion): ContextoDeTela => {
  const clase = PRENDAS.find((x) => x.sku === p.modelo)?.clase;
  const hilos = e?.mapaHilos
    ? hilosParaElNt(e.mapaHilos)
        .map((h) => h.cveColor)
        .filter((c): c is string => Boolean(c))
    : [];
  return { modelo: p.modelo, ...(clase ? { clase } : {}), ...(hilos.length ? { hilos } : {}) };
};

/** Los logotipos nuevos del pedido que piden tela de muestra (todos menos Pin). */
export function logosQuePidenTela(
  partidas: readonly Partida[],
): { l: LogoNuevoDelPedido; numero: number }[] {
  return logosNuevosDelPedido([...partidas])
    .map((l, i) => ({ l, numero: i + 1 }))
    .filter(({ l }) => pideTelaDeMuestra(tecnicaDelCompilador(l.eleccion.tipo)));
}

/** Lo que se confirma, en texto estable: llave · técnica · tela de cada logotipo.
 *  `propuestas` (por llave) sustituye la tela guardada: es lo que el botón va a
 *  guardar en el mismo toque. */
export function huellaDeTelas(
  partidas: readonly Partida[],
  propuestas: Readonly<Record<string, Tela>> = {},
): string {
  return JSON.stringify(
    logosQuePidenTela(partidas).map(({ l }) => {
      const t = propuestas[l.llave] ?? l.eleccion.arte?.telaMuestra;
      return [l.llave, tecnicaDelCompilador(l.eleccion.tipo), t?.cve_tipotela ?? "", t?.art ?? ""];
    }),
  );
}

/** Cada logotipo que pide tela con su motivo si su tela guardada no vale (o falta). */
export function telasQueNoValen(
  partidas: readonly Partida[],
): { numero: number; motivo: string }[] {
  const fuera: { numero: number; motivo: string }[] = [];
  for (const { l, numero } of logosQuePidenTela(partidas)) {
    const base = prendasDelLogo(partidas, l.llave)[0] ?? l.partida;
    const v = validarTelaDeMuestra(
      tecnicaDelCompilador(l.eleccion.tipo),
      l.eleccion.arte?.telaMuestra,
      contextoDe(base, l.eleccion),
    );
    if (!v.ok) fuera.push({ numero, motivo: v.motivo });
  }
  return fuera;
}

export type EstadoDeConfirmacion =
  | { tipo: "no-aplica" }
  | { tipo: "confirmada"; quien: string; en: string }
  | { tipo: "por-confirmar"; vencida: boolean };

/** ¿Hay una confirmación vigente para las telas de este pedido? */
export function estadoDeConfirmacion(
  partidas: readonly Partida[],
  confirmacion: ConfirmacionDeTelas | null | undefined,
): EstadoDeConfirmacion {
  if (logosQuePidenTela(partidas).length === 0) return { tipo: "no-aplica" };
  if (!confirmacion) return { tipo: "por-confirmar", vencida: false };
  if (confirmacion.huella !== huellaDeTelas(partidas) || telasQueNoValen(partidas).length > 0)
    return { tipo: "por-confirmar", vencida: true };
  return { tipo: "confirmada", quien: confirmacion.quien, en: confirmacion.en };
}
