/* LO QUE EL CIERRE BLOQUEARÍA Y TIENE ARREGLO, SE ARREGLA EN EL BORRADOR.
 *
 * 2026-12-14 (e2e v116b). El ajuste global (`ajustesAlBastidor`,
 * `medida-libre.ts`) confía en el veredicto GUARDADO de la elección
 * (`medidasFueraDelBastidor`: `if (guardado) … continue`). Cuando el estudio
 * midió con el ERP vivo y éste no acotó la posición (sin fila para esa talla),
 * guardó «cabe» y nada volvía a mirar; el cierre —que revisa con la copia del
 * ERP y con el círculo del aro— bloqueaba 12 × 6 en `0803O0`.
 *
 * Aquí se usa LA MISMA revisión del cierre (`arteParaElNt` +
 * `revisarContornoParaElNt`) sobre el borrador, ANTES del resumen y de la
 * firma: lo firmado es lo enviado y el plan no cambia medidas.
 *
 * NO SE TOCA (se queda y el cierre bloquea):
 *  · lo que `puedeCambiar` niega (logotipo de otra sucursal, medida fija);
 *  · la medida registrada en el ERP (`arte.medidaDelErp`, REV-7);
 *  · la medida ESCRITA A MANO que quedó en rojo (Diego, 2026-11-24, orden 11):
 *    `medidaFueraDeLimite` con `medidaFijada` y sin `medidaSugerida`.
 *
 * Puro. Regla: `evals/datos/reglas-medida-que-cabe-en-el-aro.ts`. */
import type { TamanoBordado } from "@/lib/bordado";
import type { Eleccion, Partida } from "@/lib/calculo";
import {
  ajusteAlAroDeTrabajo,
  formaDelArte,
  revisarContornoParaElNt,
} from "@/lib/erp/aro-de-trabajo";
import { arteParaElNt, type MedidaDelPedido } from "@/lib/erp/aro-del-pedido";
import { medidaDelCatalogo } from "@/lib/erp/medida-de-la-posicion";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import {
  revisarMedidaLibre,
  veredictoDelBastidor,
  type VeredictoDelBastidor,
} from "@/lib/medida-libre";
import { esLogoNuevo, llaveDelLogoNuevo } from "@/lib/personalizacion/escribir-en-el-logotipo";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";

export type AjusteAlAroDelPedido = {
  partida: string;
  sku: string;
  clave: string;
  antes: { anchoCm: number; altoCm: number };
  despues: { anchoCm: number; altoCm: number };
  aroCm: number;
  tamano: TamanoBordado | null;
  bastidor: VeredictoDelBastidor;
  aviso: string;
};

/** ¿La medida la escribió una persona y quedó en rojo? Ésa no se baja sola. */
export const escritaAManoEnRojo = (e: Eleccion): boolean =>
  !!e.medidaFueraDeLimite && !!e.arte?.medidaFijada && !e.arte.medidaSugerida;

export function ajustesAlAroDelPedido(
  partidas: readonly Partida[],
  puedeCambiar: (e: Eleccion) => boolean,
  medidaDe: MedidaDelPedido = (c, t, m) => medidaDelCatalogo(c, t, m),
): AjusteAlAroDelPedido[] {
  const out: AjusteAlAroDelPedido[] = [];
  const vistas = new Set<string>();
  for (const p of partidas)
    for (const r of p.renglones)
      for (const e of Object.values(r.elecciones)) {
        if (!esLogoNuevo(e) || !e.arte) continue;
        const llave = llaveDelLogoNuevo(e);
        if (vistas.has(llave)) continue;
        vistas.add(llave);
        const a = e.arte;
        if (a.anchoCm == null || a.altoCm == null || formaDelArte(a).length < 3) continue;
        const { arte, trabajo } = arteParaElNt(partidas, e, medidaDe);
        if (trabajo.bloqueo || !arte || revisarContornoParaElNt(arte, trabajo).ok) continue;
        if (!puedeCambiar(e) || a.medidaDelErp || escritaAManoEnRojo(e)) continue;
        const aj = ajusteAlAroDeTrabajo(a, trabajo);
        if (!aj) continue;
        /* Todos los usos de ese logotipo con ESA medida, en todo el pedido. */
        const hechos = new Set<string>();
        for (const p2 of partidas)
          for (const r2 of p2.renglones)
            for (const [clave, e2] of Object.entries(r2.elecciones)) {
              if (!esLogoNuevo(e2) || llaveDelLogoNuevo(e2) !== llave) continue;
              if (e2.arte?.anchoCm !== a.anchoCm || e2.arte.altoCm !== a.altoCm) continue;
              const k = `${p2.id}|${clave}`;
              if (hechos.has(k)) continue;
              hechos.add(k);
              const modelo = genericoDeSku(r2.sku);
              const tallas = p2.renglones
                .filter((x) => x.cantidad > 0 && x.elecciones[clave])
                .map((x) => x.talla);
              const deTalla = (t: string) => medidaDe(clave, t, modelo);
              const forma = formaDelArte(a);
              const nombre = posicionDeClave(clave, r2.sku)?.nombre ?? clave;
              out.push({
                partida: p2.id,
                sku: r2.sku,
                clave,
                antes: aj.antes,
                despues: aj.despues,
                aroCm: aj.aroCm,
                tamano: revisarMedidaLibre(
                  aj.despues.anchoCm,
                  aj.despues.altoCm,
                  e2.tipo,
                  tallas,
                  deTalla,
                  forma,
                ).tamano,
                bastidor: veredictoDelBastidor(
                  aj.despues,
                  e2.tipo,
                  tallas,
                  deTalla,
                  "local",
                  nombre,
                  forma,
                ),
                aviso: `Ajusté el logotipo de ${nombre.toLowerCase()} de ${aj.antes.anchoCm} × ${aj.antes.altoCm} a ${aj.despues.anchoCm} × ${aj.despues.altoCm} cm para caber en el aro de ${aj.aroCm} cm.`,
              });
            }
      }
  return out;
}

/** El borrador con los ajustes aplicados (para la regla y para quien no tiene
 *  `setEleccion`): la misma escritura que hace `AjusteAlBastidor.tsx`. */
export function conAjustesAlAro<P extends Partida>(
  partidas: readonly P[],
  ajustes: readonly AjusteAlAroDelPedido[],
): P[] {
  return partidas.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([clave, e]) => {
          const a = ajustes.find((x) => x.partida === p.id && x.clave === clave);
          if (
            !a ||
            !e.arte ||
            e.arte.anchoCm !== a.antes.anchoCm ||
            e.arte.altoCm !== a.antes.altoCm
          )
            return [clave, e];
          return [clave, parcheDelAjusteAlAro(e, a)];
        }),
      ),
    })),
  }));
}

/** La elección ya ajustada: medida, veredicto y tamaño; la bandera roja se va. */
export function parcheDelAjusteAlAro(e: Eleccion, a: AjusteAlAroDelPedido): Eleccion {
  return {
    ...e,
    arte: { ...e.arte!, ...a.despues, medidaFijada: true, medidaSugerida: false },
    bastidor: a.bastidor,
    medidaFueraDeLimite: undefined,
    ...(a.tamano ? { tamano: a.tamano } : {}),
  };
}
