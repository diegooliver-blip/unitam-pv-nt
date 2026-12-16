/* EL ARO DE TRABAJO DE CADA LOGOTIPO NUEVO DEL PEDIDO · funciones puras.
 *
 * Junta `aro-de-trabajo.ts` con el pedido: recorre los renglones (o grupos de
 * piezas) donde va cada logotipo nuevo, con su SKU, su posición (clave
 * completa) y TODAS sus tallas, y de ahí sale el aro del contorno.
 *
 * CÓMO SE MODELA «UN LOGOTIPO = UNA CLAVE EN EL NT». La plataforma junta un
 * logotipo nuevo por `llaveDelLogoNuevo` (mismo arte + tamaño + técnica =
 * UNA alta, `plan-json.ts`). El NT guarda UN contorno por clave, con UN aro: el
 * más chico entre todas las posiciones elegidas (MME:804-840, :899-916). Por
 * eso aquí el aro se toma sobre TODOS los usos de esa llave en el pedido
 * —todas las prendas, posiciones y tallas—, no sobre el renglón abierto.
 *
 * LA MEDIDA POR TALLA entra como función (`medidaDe`): el estudio pasa la del
 * ERP vivo (`useMapaDelErp().medidaEnTalla`); el cierre y el plan, que son
 * puros, usan la copia (`medidaDelCatalogo`, volcado de pvuPosicionPrenda +
 * pvuPosicionPrendaDetalle por modelo). */

import type { ArteAjustado, Eleccion, Partida } from "@/lib/calculo";
import {
  buscarPosicion,
  posicionesDadasDeBajaDelModelo,
  posicionesDelModelo,
} from "@/lib/ajuste-logo";
import { aroPorMedida, esAroDelNt } from "@/lib/erp/aro-del-nt";
import {
  aroDeTrabajoDe,
  arteAlAroDeTrabajo,
  revisarContornoParaElNt,
  type AroDeTrabajo,
  type UsoDelLogotipo,
} from "@/lib/erp/aro-de-trabajo";
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { esLogoNuevo, llaveDelLogoNuevo } from "@/lib/personalizacion/escribir-en-el-logotipo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";

export type MedidaDelPedido = (
  clave: string,
  talla: string,
  modelo: string,
) => MedidaDeTalla | null;

/* El aro es del tipo de prenda EXACTO (el NT busca así, `UscPedidosEdit.cs:2415`):
 * si el modelo no tiene esa clave no se toma la medida de otro tipo, se declara
 * «sin medida». Medido el 2026-12-15: 0 de 47 253 (modelo, clave) calibrados
 * caían en el tipo ajeno; esto sólo cierra el camino. */
const DE_LA_COPIA: MedidaDelPedido = (c, t, m) => {
  const p = buscarPosicion(c, m);
  const delModelo =
    !!p && (posicionesDelModelo(m).includes(p) || posicionesDadasDeBajaDelModelo(m).includes(p));
  return delModelo ? medidaDelCatalogo(c, t, m) : null;
};

/** Impreso y vinil se miden con ÁREA, no con aro (UMM:66-77): fuera de aquí. */
const llevaAro = (e: Pick<Eleccion, "tipo">) => !/impres|vinil/i.test(e.tipo);

type PartidaConRenglones = Pick<Partida, "id" | "renglones">;

/** Dónde va el logotipo nuevo de `llave`: un uso por prenda (SKU de 10 →
 *  modelo) × posición, con todas las tallas vivas de esa prenda. */
export function usosDelLogoNuevo(
  partidas: readonly PartidaConRenglones[],
  llave: string,
  medidaDe: MedidaDelPedido = DE_LA_COPIA,
): UsoDelLogotipo[] {
  const porUso = new Map<string, { clave: string; modelo: string; tallas: string[] }>();
  for (const p of partidas) {
    const renglones = renglonesPorGrupo(p.renglones);
    const vivos = renglones.filter((r) => r.cantidad > 0);
    for (const r of vivos.length ? vivos : renglones)
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!esLogoNuevo(e) || !llevaAro(e) || llaveDelLogoNuevo(e) !== llave) continue;
        const modelo = genericoDeSku(r.sku);
        const k = `${modelo}|${clave}`;
        const uso = porUso.get(k) ?? { clave, modelo, tallas: [] };
        uso.tallas.push(r.talla);
        porUso.set(k, uso);
      }
  }
  return [...porUso.values()].map((u) => ({
    clave: u.clave,
    tallas: u.tallas,
    medidaEnTalla: (t: string) => medidaDe(u.clave, t, u.modelo),
  }));
}

/** El aro con que se arma el contorno cuando el ERP no da ninguno (alta sin
 *  prenda, o posición sin fila): el del arte si es del NT; si no, el del NT
 *  para esa medida (`ObtieneAroPorMedida`, MME:849-875). Nunca un aro elegido
 *  por la diagonal. */
function aroSinPosicion(a: Pick<ArteAjustado, "aro" | "anchoCm" | "altoCm">): number | null {
  if (a.aro != null && esAroDelNt(a.aro)) return a.aro;
  if (a.anchoCm == null || a.altoCm == null) return null;
  return aroPorMedida(Math.max(a.anchoCm, a.altoCm));
}

export type ArteParaElNt = { arte: ArteAjustado | undefined; trabajo: AroDeTrabajo };

/** EL ARTE COMO VIAJA AL NT: su contorno a la escala del aro de la posición y
 *  ese mismo aro declarado. Es lo que usa el plan (`altasDeLasPartidas`). */
export function arteParaElNt(
  partidas: readonly PartidaConRenglones[],
  e: Eleccion,
  medidaDe: MedidaDelPedido = DE_LA_COPIA,
): ArteParaElNt {
  const trabajo = aroDeTrabajoDe(
    llevaAro(e) ? usosDelLogoNuevo(partidas, llaveDelLogoNuevo(e), medidaDe) : [],
  );
  /* EL PLAN NO CAMBIA MEDIDAS (2026-12-14): lo firmado es lo enviado. Aquí
   * sólo se pone el aro de trabajo y se reescala el contorno a lo DECLARADO.
   * Lo que no cabe se corrige antes, en el borrador
   * (`ajustesAlAroDelPedido`, `lib/ajuste-al-aro-del-pedido.ts`); si aun así
   * llega algo que no cabe, el cierre lo bloquea. */
  if (!e.arte || !llevaAro(e)) return { arte: e.arte, trabajo };
  return { arte: arteAlAroDeTrabajo(e.arte, trabajo.aroCm ?? aroSinPosicion(e.arte)), trabajo };
}

export type ContornoQueNoSeEnvia = { partida: string; clave: string; llave: string; que: string };

/** EL INVARIANTE DEL PEDIDO: los logotipos nuevos cuyo contorno el NT mediría
 *  distinto de lo declarado, que no caben, o cuya posición trae un aro que el
 *  NT no acepta. Vacío = se puede enviar. Lo usa el cierre (`cierre.ts`). */
export function contornosQueNoSeEnvian(
  partidas: readonly PartidaConRenglones[],
  medidaDe: MedidaDelPedido = DE_LA_COPIA,
): ContornoQueNoSeEnvia[] {
  const out: ContornoQueNoSeEnvia[] = [];
  const vistos = new Set<string>();
  for (const p of partidas)
    for (const r of renglonesPorGrupo(p.renglones))
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!esLogoNuevo(e) || !llevaAro(e)) continue;
        const llave = llaveDelLogoNuevo(e);
        if (vistos.has(llave)) continue;
        vistos.add(llave);
        const { arte, trabajo } = arteParaElNt(partidas, e, medidaDe);
        if (trabajo.bloqueo) {
          out.push({ partida: p.id, clave, llave, que: trabajo.bloqueo });
          continue;
        }
        /* Sin contorno o sin medida no hay nada que el NT pueda medir mal: el
         * plan ya lo declara pendiente («Sin contorno», `logotipos.ts`). */
        if (
          !arte ||
          (arte.segmentos?.length ?? 0) < 3 ||
          arte.anchoCm == null ||
          arte.altoCm == null
        )
          continue;
        const rev = revisarContornoParaElNt(arte, trabajo);
        if (!rev.ok) out.push({ partida: p.id, clave, llave, que: rev.que });
      }
  return out;
}

/** Lo que se declara en pantalla sin detener (talla sin medida en el ERP). */
export function avisosDelAroDelPedido(
  partidas: readonly PartidaConRenglones[],
  medidaDe: MedidaDelPedido = DE_LA_COPIA,
): { llave: string; que: string }[] {
  const out: { llave: string; que: string }[] = [];
  const vistos = new Set<string>();
  for (const p of partidas)
    for (const r of renglonesPorGrupo(p.renglones))
      for (const e of Object.values(r.elecciones)) {
        if (!esLogoNuevo(e) || !llevaAro(e)) continue;
        const llave = llaveDelLogoNuevo(e);
        if (vistos.has(llave)) continue;
        vistos.add(llave);
        const t = aroDeTrabajoDe(usosDelLogoNuevo(partidas, llave, medidaDe));
        if (t.aviso) out.push({ llave, que: t.aviso });
      }
  return out;
}
