import { cuentaComoBordado, type Eleccion, type Partida } from "@/lib/calculo";
import { formatoMXN } from "@/lib/datos-reales";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import {
  conTodosLosJuegos,
  fusionarIguales,
  gruposDe,
  juegosDe,
} from "@/lib/personalizacion/grupos-de-piezas";
import { personalizarPiezas } from "@/lib/personalizacion/personalizar-piezas";

/* QUITAR UN BORDADO DESDE EL RESUMEN (comentario 20 de sucursal, 2026-12-21)
 * · puro.
 *
 * «Eliminar un bordado individual desde el resumen»: en «Editar esta prenda»
 * cada bordado —logotipo O TEXTO en una posición— trae su «Quitar». Antes sólo
 * los logotipos lo tenían (`bordadosConHilos` lista `modo === "imagen"`) y
 * `sinBordadoEn` borraba la posición del grupo ACTIVO de cada talla: un grupo
 * apartado (`grupos-de-piezas.ts`) seguía bordándolo y cobrándolo aunque la
 * pantalla dijera «se quitó». Aquí:
 *
 *   De todas  → `quitarDeTodas`: la posición sale de TODOS los juegos de cada
 *               talla (activo y apartados, `conTodosLosJuegos`) cuando lleva
 *               ESE bordado (mismo logotipo o mismo texto): un grupo con OTRO
 *               logotipo en la misma posición es otro bordado y se queda. Lo
 *               que quedó igual se junta (`fusionarIguales`).
 *   De algunas → `quitarDePiezas`: la selección por piezas del comentario 17
 *               (`personalizarPiezas` con el juego SIN esa posición): esas
 *               piezas se separan en su propia línea.
 *
 * Los montos NO se tocan aquí: salen de las elecciones que quedan
 * (`calcularTotales`) y la digitalización ligada desaparece sola si ningún
 * bordado la usa (`cargosDeDigitalizacion` se recalcula de cero). */

export type BordadoDeLaPrenda = {
  /** Llave estable en la lista: posición + lo bordado. */
  llave: string;
  posicion: string;
  tipo: "logo" | "texto";
  eleccion: Eleccion;
  /** El nombre del logotipo o el texto tal cual (renglones con « / »). */
  contenido: string;
  /** Cuántas piezas de la prenda lo llevan (todas las tallas y grupos). */
  piezas: number;
};

/** ¿Es ESTE bordado? Mismo logotipo, o mismo texto, en la posición. */
export const firmaDelBordado = (e: Eleccion): string =>
  e.modo === "texto" || (!e.logo && e.texto.texto.trim())
    ? `t:${e.texto.texto.trim()}`
    : `l:${e.logo}:${e.arteDelCliente ? e.logoNombre : ""}`;

const esTexto = (e: Eleccion) => e.modo === "texto" || (!e.logo && !!e.texto.texto.trim());

/** Los bordados de la prenda, logotipos Y textos, uno por posición y
 *  contenido, contando piezas en todas las tallas y todos los grupos. */
export function bordadosDeLaPrenda(p: Partida): BordadoDeLaPrenda[] {
  const out = new Map<string, BordadoDeLaPrenda>();
  for (const r of p.renglones) {
    if (r.cantidad <= 0) continue;
    for (const j of juegosDe(r)) {
      if (j.cantidad <= 0) continue;
      for (const [posicion, e] of Object.entries(j.elecciones)) {
        if (!cuentaComoBordado(e)) continue;
        const llave = `${posicion}\u0000${firmaDelBordado(e)}`;
        const ya = out.get(llave);
        if (ya) ya.piezas += j.cantidad;
        else
          out.set(llave, {
            llave,
            posicion,
            tipo: esTexto(e) ? "texto" : "logo",
            eleccion: e,
            contenido: esTexto(e)
              ? e.texto.texto.trim().split(/\r?\n/).join(" / ")
              : nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente"),
            piezas: j.cantidad,
          });
      }
    }
  }
  return [...out.values()];
}

/** Quita ESE bordado de TODAS las tallas y TODOS los grupos de la prenda. */
export function quitarDeTodas(p: Partida, b: Pick<BordadoDeLaPrenda, "posicion" | "eleccion">): Partida {
  const firma = firmaDelBordado(b.eleccion);
  let cambio = false;
  const renglones = p.renglones.map((r) => {
    const sin = conTodosLosJuegos(r, (juego) => {
      const e = juego[b.posicion];
      if (!e || firmaDelBordado(e) !== firma) return juego;
      const { [b.posicion]: _fuera, ...resto } = juego;
      return resto;
    });
    if (sin === r) return r;
    cambio = true;
    return fusionarIguales(sin);
  });
  if (!cambio) return p;
  const queda = tieneBordadoDefinido({ ...p, renglones });
  return { ...p, renglones, ...(queda ? {} : { llevaBordado: false }) };
}

export type PiezasPorTalla = { sku: string; cantidad: number };

/** Por talla, cuántas piezas llevan ESE bordado (para el contador − N +). */
export function piezasConElBordado(
  p: Partida,
  b: Pick<BordadoDeLaPrenda, "posicion" | "eleccion">,
): (PiezasPorTalla & { talla: string })[] {
  const firma = firmaDelBordado(b.eleccion);
  return p.renglones
    .map((r) => ({
      sku: r.sku,
      talla: r.talla,
      cantidad: juegosDe(r).reduce((a, j) => {
        const e = j.elecciones[b.posicion];
        return a + (e && cuentaComoBordado(e) && firmaDelBordado(e) === firma ? j.cantidad : 0);
      }, 0),
    }))
    .filter((x) => x.cantidad > 0);
}

/** Quita ESE bordado de N piezas por talla: cada talla se reparte entre sus
 *  grupos que lo llevan, y esas piezas pasan a su propia línea
 *  (`personalizarPiezas`, comentario 17). Si alguna no se puede, el pedido
 *  queda IGUAL (misma referencia) y se dice por qué. */
export function quitarDePiezas(
  partidas: readonly Partida[],
  partidaId: string,
  b: Pick<BordadoDeLaPrenda, "posicion" | "eleccion">,
  seleccion: readonly PiezasPorTalla[],
): { partidas: Partida[]; piezas: number; motivo: string | null } {
  const mismas = partidas as Partida[];
  const firma = firmaDelBordado(b.eleccion);
  let actuales = mismas;
  let piezas = 0;
  const p0 = mismas.find((x) => x.id === partidaId);
  const hay = p0 ? piezasConElBordado(p0, b) : [];
  for (const s of seleccion) {
    const t = hay.find((x) => x.sku === s.sku);
    if (!Number.isInteger(s.cantidad) || s.cantidad < 0 || s.cantidad > (t?.cantidad ?? 0))
      return {
        partidas: mismas,
        piezas: 0,
        motivo: `La talla ${t?.talla ?? s.sku} tiene ${t?.cantidad ?? 0} ${(t?.cantidad ?? 0) === 1 ? "pieza" : "piezas"} con ese bordado.`,
      };
  }
  for (const s of seleccion) {
    let faltan = s.cantidad;
    while (faltan > 0) {
      const p = actuales.find((x) => x.id === partidaId);
      const r = p?.renglones.find((x) => x.sku === s.sku);
      const g = r
        ? gruposDe(r).find((x) => {
            const e = x.elecciones[b.posicion];
            return x.cantidad > 0 && !!e && firmaDelBordado(e) === firma;
          })
        : undefined;
      if (!g) return { partidas: mismas, piezas: 0, motivo: `La talla ${r?.talla ?? s.sku} no tiene ${faltan} piezas con ese bordado.` };
      const n = Math.min(faltan, g.cantidad);
      const { [b.posicion]: _fuera, ...resto } = g.elecciones;
      const hecho = personalizarPiezas(
        { partidas: actuales },
        { partidaId, sku: s.sku, grupoId: g.id, cantidad: n },
        { elecciones: resto },
      );
      if (!hecho.aplicado) return { partidas: mismas, piezas: 0, motivo: hecho.bloqueo?.motivo ?? "No se pudo quitar de esas piezas." };
      actuales = hecho.partidas;
      faltan -= n;
      piezas += n;
    }
  }
  /* Si ya ninguna pieza lo lleva, la prenda puede quedar sin bordado. */
  actuales = actuales.map((x) =>
    x.id === partidaId && !tieneBordadoDefinido(x) ? { ...x, llevaBordado: false } : x,
  );
  return { partidas: actuales, piezas, motivo: null };
}

const pzas = (n: number) => `${n} ${n === 1 ? "pieza" : "piezas"}`;

/** «Se quitó el logo X del pecho izquierdo de 3 piezas · el total pasó de $A
 *  a $B». La franja con «Deshacer» y el aviso de la firma dicen esto mismo. */
export function textoDeLoQuitado(x: {
  tipo: "logo" | "texto";
  contenido: string;
  lugar: string;
  piezas: number;
  totalAntes: number;
  totalDespues: number;
}): string {
  const que = x.tipo === "texto" ? `el texto «${x.contenido}»` : `el logotipo ${x.contenido}`;
  return [
    `Se quitó ${que} del ${x.lugar.toLowerCase()} de ${pzas(x.piezas)}`,
    x.totalAntes === x.totalDespues
      ? `el total sigue en ${formatoMXN(x.totalDespues)}`
      : `el total pasó de ${formatoMXN(x.totalAntes)} a ${formatoMXN(x.totalDespues)}`,
  ].join(" · ");
}
