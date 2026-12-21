/* EL MENÚ DE TAMAÑO DEL ESTUDIO (sub-paso 4.3), SIN PANTALLA.
 *
 * Orden de Diego (2026-10-15): «un solo menú, inteligente y sincronizado con la
 * previsualización, que no se vea sobrecargado… que quepa todo en la pantalla
 * aunque el pedido sea de 5, 10 o 50 piezas». Aquí vive la lógica; la pantalla
 * es `components/flujo/paso3/MenuDeTamano.tsx`.
 *
 * Las cuatro primeras funciones SALEN DE `Editor.tsx` tal cual (panel
 * «¿Así está bien el tamaño?», ~2124-2410): mismo orden de fuentes, mismo
 * texto, mismo cálculo. No se inventa ningún dato: medida, precio y tamaños
 * vienen de `bordado.ts`, `variantes-logo.ts` y del ajuste del logotipo.
 *
 * Lo nuevo es el AGRUPADO. `setEleccion` (`pedido-erp.tsx`) escribe en TODAS
 * las tallas de la partida salvo `soloEsta`, así que las tallas con la misma
 * elección son, de hecho, una sola decisión: van en una fila. Si una talla
 * difiere (se cambió con `soloEsta`), tiene fila propia y se edita sola. */
import { gruposDe, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import {
  cmDeTamano,
  cmQueSePinta,
  precioBordado,
  type PosicionPrevia,
  type TamanoBordado,
} from "@/lib/bordado";
import type { ArteAjustado, Eleccion, Partida } from "@/lib/calculo";
import { formatoMXN, type Lista } from "@/lib/precios";
import { NOMBRE_TAMANO, sinPrecio } from "@/lib/variantes-logo";
import { medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import { nombreDelLogotipo } from "@/lib/acciones-de-logotipo";
import { cuentaComoBordado, serviciosDe } from "@/lib/calculo";
import { bordadosSinGenerar } from "@/lib/cierre";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { logosSinPosicion, motivoSinPosicion } from "@/lib/logo-sin-posicion";
import {
  AVISO_NO_CONTINUA,
  medidasFueraDelBastidor,
  TITULO_FUERA_DEL_BASTIDOR,
} from "@/lib/medida-libre";

/* ── LO QUE SALE DE EDITOR.TSX ─────────────────────────────────────────── */

/** La medida que se enseña: la del ajuste si el logotipo ya se midió; si no,
 *  la del tamaño en esa posición (`cmDeTamano`); si no hay, «sin medida». */
export function medidaEnTextoDelTamano(
  el: Pick<Eleccion, "arte" | "tamano">,
  pos: PosicionPrevia | null,
): string {
  const m = medidaDelAjuste(el);
  if (m) return medidaCm({ ancho: m.anchoCm, largo: m.altoCm });
  /* Un tamaño que ya no existe en la posición (Mediano en pecho de 13, tres
   * medidas del 2026-11-25) enseña el cm del más grande que sí existe. */
  const cm = cmQueSePinta(pos, el.tamano);
  return cm != null ? `${cm} cm` : "sin medida";
}

/** Lo que cuesta una pieza con esa técnica y tamaño en la lista del bordado. */
export function precioPorPieza(
  tipo: string,
  tamano: TamanoBordado,
  lista: Lista,
): { sinPrecio: boolean; monto: number | null; texto: string } {
  if (sinPrecio(tipo, NOMBRE_TAMANO[tamano]))
    return { sinPrecio: true, monto: null, texto: "sin precio" };
  const monto = precioBordado(tipo, tamano, lista);
  return { sinPrecio: false, monto, texto: formatoMXN(monto) };
}

/** El parche de elegir un tamaño. Si el ajuste ya dio medida, el botón la
 *  mueve (`arteConMedidaDeTamano`, inyectada para que esto siga siendo puro):
 *  sin eso la prenda seguía dibujando la medida del ajuste y el botón parecía
 *  no hacer nada. */
export function parcheDeTamano(
  el: Eleccion,
  pos: PosicionPrevia | null,
  tamano: TamanoBordado,
  arteConMedidaDeTamano: (e: Eleccion, cm: number) => ArteAjustado,
): Partial<Eleccion> {
  const cm = cmDeTamano(pos, tamano);
  return {
    tamano,
    ...(medidaDelAjuste(el) && cm != null ? { arte: arteConMedidaDeTamano(el, cm) } : {}),
  };
}

/** La posición con la medida máxima de ESA talla según el ERP, si la tiene
 *  tabulada; si no, la de siempre. */
export function posicionConMedidaDelErp<P extends PosicionPrevia>(pos: P, maxCm: number | null): P {
  return maxCm != null ? { ...pos, maxCm } : pos;
}

/* ── EL AGRUPADO ───────────────────────────────────────────────────────── */

export type FilaDelMenu = {
  /** `partidaId|clave|sku,sku…`: estable mientras no cambie el agrupado. */
  id: string;
  partidaId: string;
  clave: string;
  /** Tallas (sku) que esta fila decide, en el orden de la partida. */
  skus: string[];
  tallas: string[];
  piezas: number;
  /** ¿Cubre todas las tallas vivas de la partida? Entonces una sola llamada. */
  todas: boolean;
  eleccion: Eleccion;
  /** «IMSS GOBIERNO», «del cliente», «Texto · JUAN». */
  logotipo: string;
};

export type GrupoDelMenu = {
  partidaId: string;
  modelo: string;
  descripcion: string;
  piezas: number;
  filas: FilaDelMenu[];
  abierto: boolean;
};

export type SeleccionDelMenu = { partidaId: string; clave: string; sku: string };

/** Lo que decide si dos tallas llevan «lo mismo». No entra `generado`: se
 *  apaga solo con cualquier cambio y no es una elección. */
function firma(e: Eleccion): string {
  return JSON.stringify([
    e.modo,
    e.logo,
    e.arteDelCliente,
    e.tipo,
    e.tamano,
    e.modo === "texto" ? e.texto?.texto : "",
    e.nota ?? "",
    e.descripcion ?? "",
    e.arte?.anchoCm ?? null,
    e.arte?.altoCm ?? null,
  ]);
}

function nombreDeFila(e: Eleccion): string {
  if (e.modo === "texto") {
    const t = e.texto?.texto?.trim().split("\n")[0] ?? "";
    return t ? `Texto · ${t}` : "Texto";
  }
  return nombreDelLogotipo(e);
}

/** Las piezas que llevan `r.elecciones`: toda la talla, o su grupo activo. */
const piezasDelActivo = (r: Partida["renglones"][number]): number =>
  tieneGrupos(r) ? (gruposDe(r).find((g) => g.activo)?.cantidad ?? r.cantidad) : r.cantidad;

/** Una fila por logotipo × posición; las tallas con la misma elección, juntas. */
export function filasDePartida(p: Partida): FilaDelMenu[] {
  const vivos = p.renglones.filter((r) => r.cantidad > 0);
  const claves: string[] = [];
  for (const r of vivos)
    for (const c of Object.keys(r.elecciones)) if (!claves.includes(c)) claves.push(c);
  const filas: FilaDelMenu[] = [];
  for (const clave of claves) {
    const porFirma = new Map<string, typeof vivos>();
    for (const r of vivos) {
      const e = r.elecciones[clave];
      /* Sin logotipo ni texto (o estacionada sin posición) no es un bordado:
       * no se cobra ni viaja, y en el menú salía como «sin nombre · Pecho
       * izquierdo» en la gorra (entrenamiento de pedidos, 2026-10-27). */
      if (!cuentaComoBordado(e)) continue;
      const f = firma(e);
      porFirma.set(f, [...(porFirma.get(f) ?? []), r]);
    }
    for (const rs of porFirma.values()) {
      const eleccion = rs[0]?.elecciones[clave];
      if (!eleccion) continue;
      filas.push({
        id: `${p.id}|${clave}|${rs.map((r) => r.sku).join(",")}`,
        partidaId: p.id,
        clave,
        skus: rs.map((r) => r.sku),
        tallas: rs.map((r) => r.talla),
        /* Con grupos de piezas (2026-12-09) `r.elecciones` es el juego del grupo
         * ACTIVO: sus piezas, no las de toda la talla (el cobro ya usa ésas). */
        piezas: rs.reduce((s, r) => s + piezasDelActivo(r), 0),
        todas: rs.length === vivos.length,
        eleccion,
        logotipo: nombreDeFila(eleccion),
      });
    }
  }
  return filas;
}

/** Los grupos del menú, uno por prenda con bordado. Con varias prendas sólo
 *  se abre la de la selección: 50 piezas no son una página infinita. */
export function gruposDelMenu(
  partidas: readonly Partida[],
  seleccion: SeleccionDelMenu | null,
): GrupoDelMenu[] {
  const grupos = partidas
    .map((p) => ({
      partidaId: p.id,
      modelo: p.modelo,
      descripcion: p.descripcion,
      piezas: p.renglones.reduce((s, r) => s + Math.max(0, r.cantidad), 0),
      filas: filasDePartida(p),
      abierto: false,
    }))
    .filter((g) => g.filas.length > 0);
  return gruposAbiertos(grupos, seleccion);
}

/** Qué grupos van abiertos: todos si es uno solo; si no, sólo el seleccionado
 *  (o el primero, si la selección no cae en ninguno). */
export function gruposAbiertos(
  grupos: GrupoDelMenu[],
  seleccion: SeleccionDelMenu | null,
): GrupoDelMenu[] {
  if (grupos.length <= 1) return grupos.map((g) => ({ ...g, abierto: true }));
  const elegido = grupos.some((g) => g.partidaId === seleccion?.partidaId)
    ? seleccion!.partidaId
    : grupos[0]?.partidaId;
  return grupos.map((g) => ({ ...g, abierto: g.partidaId === elegido }));
}

/** La fila que corresponde a la selección (partida.id, enfocada, sku). Si la
 *  talla no está en ninguna fila de esa posición, la primera de la posición;
 *  si tampoco, la primera de la prenda. */
export function filaDeSeleccion(
  grupos: readonly GrupoDelMenu[],
  sel: SeleccionDelMenu | null,
): FilaDelMenu | null {
  if (!sel) return grupos[0]?.filas[0] ?? null;
  const g = grupos.find((x) => x.partidaId === sel.partidaId);
  if (!g) return grupos[0]?.filas[0] ?? null;
  const dePos = g.filas.filter((f) => f.clave === sel.clave);
  return dePos.find((f) => f.skus.includes(sel.sku)) ?? dePos[0] ?? g.filas[0] ?? null;
}

/** La fila de al lado en el orden del menú (todas las prendas en fila).
 *  `null` en las orillas: no da la vuelta. */
export function filaVecina(
  grupos: readonly GrupoDelMenu[],
  filaId: string,
  dir: 1 | -1,
): FilaDelMenu | null {
  const todas = grupos.flatMap((g) => g.filas);
  const i = todas.findIndex((f) => f.id === filaId);
  if (i < 0) return null;
  return todas[i + dir] ?? null;
}

/** La selección que le toca a una fila (para `onSeleccion`). */
export function seleccionDeFila(f: FilaDelMenu): SeleccionDelMenu {
  return { partidaId: f.partidaId, clave: f.clave, sku: f.skus[0] ?? "" };
}

export type LlamadaSetEleccion = {
  id: string;
  sku: string;
  posicion: string;
  parche: Partial<Eleccion>;
  soloEsta: boolean;
};

/** Cómo se escribe un cambio en una fila. Si cubre todas las tallas, una sola
 *  llamada sin `soloEsta` (lo que hace hoy Editor). Si no, una por talla con
 *  `soloEsta`, para no pisar las tallas que llevan otra cosa. */
export function aplicarEnFila(f: FilaDelMenu, parche: Partial<Eleccion>): LlamadaSetEleccion[] {
  if (f.todas)
    return [{ id: f.partidaId, sku: f.skus[0] ?? "", posicion: f.clave, parche, soloEsta: false }];
  return f.skus.map((sku) => ({ id: f.partidaId, sku, posicion: f.clave, parche, soloEsta: true }));
}

/* ── «PARA LEVANTAR» (Diego, 2026-10-15 noche) ─────────────────────────────
 *
 * Lo OBLIGATORIO del pedido que se decide en el estudio, una línea cada uno.
 * No hay regla nueva: son los mismos puntos que BLOQUEAN el cierre en
 * `cierre.ts` (`revisarCierre`) y que dependen del bordado —posición, precio
 * del logotipo, bordado posible, digitalización— más «Generar» (tap 4 de los
 * 6, `bordadosSinGenerar`), que la firma exige. La «Autorización del
 * logotipo» NO entra: no bloquea el cierre ni viaja al NT. */
export type LineaParaLevantar = {
  id: "posicion" | "medida" | "precio" | "posible" | "digitalizacion" | "generar";
  titulo: string;
  listo: boolean;
  /** Listo, pero con aviso (medida fuera del bastidor, 2026-10-16). */
  avisa?: boolean;
  /** Qué falta o qué se avisa (vacío si está listo sin aviso). */
  detalle: string;
};

export function paraLevantarDelEstudio(partidas: Partida[]): LineaParaLevantar[] {
  const sinPos = logosSinPosicion(partidas);
  const sinPrecioLogo = logotiposSinPrecio(partidas);
  const imposibles = bordadosImposibles(partidas);
  const sin3D = falta3D(partidas);
  const servicios = serviciosDe(partidas);
  const faltaDigi = faltanDigitalizaciones(
    partidas,
    servicios.map((x) => x.detalle),
  );
  const sinGenerar = bordadosSinGenerar(partidas);
  const fueraDelBastidor = medidasFueraDelBastidor(partidas);
  const out: LineaParaLevantar[] = [
    {
      id: "posicion",
      titulo: "Posición de cada logotipo",
      listo: sinPos.length === 0,
      detalle: sinPos[0] ? motivoSinPosicion(sinPos[0]) : "",
    },
    {
      id: "medida",
      titulo: TITULO_FUERA_DEL_BASTIDOR.replace("fuera del", "dentro del"),
      /* 2026-11-24 (Diego, orden 11): fuera del bastidor vuelve a faltar. */
      listo: fueraDelBastidor.length === 0,
      avisa: false,
      detalle: fueraDelBastidor[0] ? `${fueraDelBastidor[0].que} ${AVISO_NO_CONTINUA}` : "",
    },
    {
      id: "precio",
      titulo: "Precio del bordado",
      listo: sinPrecioLogo.length === 0,
      detalle: sinPrecioLogo[0]?.que ?? "",
    },
    {
      id: "posible",
      titulo: "Bordado posible en la prenda",
      listo: imposibles.length === 0 && sin3D.length === 0,
      detalle: imposibles[0]?.que ?? (sin3D.length > 0 ? motivo3D(sin3D) : ""),
    },
  ];
  if (servicios.length > 0 || faltaDigi.length > 0)
    out.push({
      id: "digitalizacion",
      titulo: "Digitalización",
      listo: faltaDigi.length === 0,
      detalle: faltaDigi.length > 0 ? motivoDigitalizacion(faltaDigi) : "",
    });
  out.push({
    id: "generar",
    titulo: "Generar y ver el bordado",
    /* Opcional desde el 2026-11-14 (Diego): se informa, no detiene. */
    listo: true,
    detalle:
      sinGenerar > 0
        ? `${sinGenerar} ${sinGenerar === 1 ? "bordado" : "bordados"} sin generar (opcional).`
        : "",
  });
  return out;
}
