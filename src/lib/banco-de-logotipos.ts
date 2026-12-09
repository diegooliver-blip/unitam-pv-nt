import type { Eleccion, Partida } from "@/lib/pedido-erp";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";

/* EL BANCO DE LOGOTIPOS DEL PEDIDO (Diego, 2026-10-23).
 *
 * «Sube TODOS tus logotipos, quitando el límite de 3: máximo 10. Y que la
 * persona pueda decidir dónde van.» El banco no es una lista aparte que viaje
 * al NT: es la UNIÓN de los logotipos que ya viven en las elecciones de todas
 * las prendas del pedido (cada logotipo subido nace en un cajón «sin
 * posición» de la prenda donde se subió). Así el JSON al NT no cambia de
 * forma y la bandeja del estudio es la misma para todas las prendas: un
 * logotipo subido en la prenda 1 se arrastra a los puntos de la prenda 2.
 *
 * El tope vive AQUÍ y en ningún otro lugar. */
export const MAX_LOGOTIPOS_POR_PEDIDO = 10;

/** Cómo se reconoce un mismo logotipo entre posiciones y prendas: el arte del
 *  cliente por su archivo (todos llevan el centinela `ARTE-CLIENTE`), el del
 *  NT por su clave. Es la misma huella que agrupa el Editor. */
export const huellaDeLogotipo = (e: Eleccion): string =>
  e.arteDelCliente ? `arte:${e.logoNombre}` : e.logo;

export type LogotipoDelBanco = {
  huella: string;
  /** El arte completo, tal como se eligió la primera vez. */
  e: Eleccion;
  /** En qué prendas (id de partida) ya está. */
  partidas: string[];
};

/** Todos los logotipos distintos del pedido, en el orden en que aparecen. */
export function bancoDelPedido(partidas: readonly Partida[]): LogotipoDelBanco[] {
  const banco = new Map<string, LogotipoDelBanco>();
  for (const p of partidas)
    /* Grupos de piezas (2026-12-09): el logotipo de un grupo apartado sigue en
     * el banco (y cuenta para el tope). Sin grupos, los mismos renglones. */
    for (const r of renglonesPorGrupo(p.renglones)) {
      if (r.cantidad <= 0) continue;
      for (const e of Object.values(r.elecciones)) {
        if (!e || e.modo !== "imagen" || !e.logo) continue;
        const h = huellaDeLogotipo(e);
        const g = banco.get(h) ?? { huella: h, e, partidas: [] };
        if (!g.partidas.includes(p.id)) g.partidas.push(p.id);
        banco.set(h, g);
      }
    }
  return [...banco.values()];
}

/* ENTRADA DIRECTA A UNA PRENDA DEL ESTUDIO (Diego, 2026-10-23: «EDITAR me
 * regresa al inicio y empiezo a editar la PRIMERA prenda, no la que quiero»).
 * Cualquiera —la hoja del resumen, por ejemplo— abre el estudio en la prenda
 * que quiere con `abrirEstudioEn(partidaId)`. La ruta escucha el evento y va
 * al estudio con esa prenda; si el estudio ya está abierto, cambia a esa
 * prenda sin perder lo de las demás. */
export const ABRIR_ESTUDIO_EN = "unitam:abrir-estudio-en";

export function abrirEstudioEn(partidaId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(ABRIR_ESTUDIO_EN, { detail: partidaId }));
}
