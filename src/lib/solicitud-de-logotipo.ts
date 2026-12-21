/* LA SOLICITUD DE LOGOTIPO SE CIERRA ANTES DE LEVANTAR (Diego, 2026-10-23,
 * «paso obligatorio previo»).
 *
 * En el NT el logotipo nuevo se da de alta en su propia pantalla y con su
 * propio botón antes de que el pedido lo use: `Spu_SolLogInsertaNvoLog`
 * (conocimiento/logotipo/06-alta-y-uso-en-pedido.md; contrato en
 * conocimiento/negocio/contrato-logotipo-nt.md). Aquí la colaboradora revisa
 * el resumen (imagen, medidas, posiciones, hilos, observaciones) y lo cierra.
 *
 * Al cerrar se guarda en la elección la HUELLA del resumen
 * (`Eleccion.solicitudCerrada`). Si después cambia algo del resumen, la huella
 * ya no coincide: la solicitud se REABRE sola y lo dice. Mientras haya una
 * abierta, «Levantar el pedido» queda bloqueado con el motivo.
 *
 * Puro. Eval: evals/datos/reglas-solicitud-de-logotipo.ts. */

import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { esLogoNuevo, llaveDelLogoNuevo } from "@/lib/erp/plan-json";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";

export type ResumenDeSolicitud = {
  llave: string;
  /** data URL del recorte, o vacío si no está en la tablet. */
  imagen: string;
  medida: string;
  posiciones: string[];
  hilos: string[];
  observaciones: string;
};

/** FNV-1a de 32 bits: corto y estable, sólo para comparar. */
function huella(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** El resumen de UN logotipo nuevo, juntando todos sus usos en el pedido. */
export function resumenDeSolicitud(
  partidas: readonly Partida[],
  llave: string,
): ResumenDeSolicitud | null {
  let primera: Eleccion | null = null;
  const posiciones = new Set<string>();
  const hilos = new Set<string>();
  const notas = new Set<string>();
  for (const p of partidasPorGrupos(partidas)) // todos los grupos de piezas
    for (const r of p.renglones)
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!esLogoNuevo(e) || llaveDelLogoNuevo(e) !== llave) continue;
        if (!bordadosDeRenglon(r).includes(e)) continue;
        primera ??= e;
        posiciones.add(`${p.modelo || r.sku} · ${posicionDeClave(clave, r.sku)?.nombre ?? clave}`);
        for (const a of e.mapaHilos?.areas ?? []) if (a.hiloNombre) hilos.add(a.hiloNombre);
        if (e.nota?.trim()) notas.add(e.nota.trim());
      }
  if (!primera) return null;
  const a = primera.arte;
  const medida =
    a?.anchoCm != null && a?.altoCm != null
      ? `${medidaCm({ ancho: a.anchoCm, largo: a.altoCm })} (ancho × largo)`
      : `Tamaño ${primera.tamano}, sin medida en cm`;
  const obs = [primera.descripcion?.trim() ?? "", ...notas].filter(Boolean).join(" · ");
  return {
    llave,
    imagen: primera.logoNombre.startsWith("data:") ? primera.logoNombre : "",
    medida,
    posiciones: [...posiciones].sort(),
    hilos: [...hilos].sort(),
    observaciones: obs,
  };
}

/** La huella de lo que se revisó: cambia si cambia cualquier dato del resumen. */
export const huellaDeSolicitud = (r: ResumenDeSolicitud) =>
  huella(
    [huella(r.llave), r.medida, r.posiciones.join("|"), r.hilos.join("|"), r.observaciones].join(
      "§",
    ),
  );

export type EstadoDeSolicitud = "abierta" | "cerrada" | "reabierta";

/** ¿Está cerrada? «reabierta» = se cerró y algo cambió después. */
export function estadoDeSolicitud(partidas: readonly Partida[], llave: string): EstadoDeSolicitud {
  const r = resumenDeSolicitud(partidas, llave);
  if (!r) return "abierta";
  const actual = huellaDeSolicitud(r);
  const usos = partidasPorGrupos(partidas).flatMap((p) =>
    p.renglones.flatMap((rg) =>
      bordadosDeRenglon(rg).filter((e) => esLogoNuevo(e) && llaveDelLogoNuevo(e) === llave),
    ),
  );
  if (usos.every((e) => e.solicitudCerrada === actual)) return "cerrada";
  return usos.some((e) => e.solicitudCerrada) ? "reabierta" : "abierta";
}

export const AVISO_REABIERTA =
  "Cambió el logotipo después de cerrar su solicitud: revísala y ciérrala otra vez.";

/** Los motivos que frenan «Levantar el pedido»: uno por solicitud abierta. */
export function solicitudesSinCerrar(
  partidas: readonly Partida[],
  llaves: readonly string[],
): string[] {
  return llaves.flatMap((llave, i) => {
    const est = estadoDeSolicitud(partidas, llave);
    if (est === "cerrada") return [];
    return [
      est === "reabierta"
        ? `Logotipo ${i + 1}: la solicitud de logotipo se reabrió porque cambió; ciérrala otra vez.`
        : `Logotipo ${i + 1}: falta cerrar la solicitud de logotipo.`,
    ];
  });
}
