import {
  areasCorregidasAMano,
  areasARevisar,
  areasHuerfanas,
  hilosParaElNt,
  type MapaDeHilos,
  type OrigenDelHilo,
  type Confianza,
} from "@/lib/hilos-mapa";
import type { DecisionDeFondo } from "@/lib/arte-vectorial";
import { NOMBRE_DEL_ARTE, type EleccionDelArte } from "@/lib/eleccion-del-arte";
import { MOTIVO_NO_VALIDADA, MOTIVO_TAMANO_MAXIMO } from "@/lib/limites-bordado";
import { MOTIVO_CATALOGO_INCOMPLETO, type AdvertenciaDeTela } from "@/lib/telas-muestra";
import { CUANTOS_HILOS_REALES, NOMBRE_DEL_CATALOGO } from "@/lib/catalogo-hilos";
import { CATALOGO_DEMO } from "@/lib/hilos-demo";
import {
  notaDeReconstruccion,
  type ProcedenciaReconstruida,
} from "@/lib/vector/reconstruir-logotipo";

/* La Ficha de Logotipo.
 *
 * Hoy el output de un logotipo es un código suelto —25377— que la colaboradora
 * copia a mano a cada prenda y que además tiene que enlazar a mano al cobro de
 * la digitalización (R42). Todo lo demás —posiciones, medidas, aro, tela,
 * hilos— vive disperso y en la cabeza de quien lo levantó.
 *
 * Esta es la única fuente. La impresión, la pantalla de resumen y lo que reciba
 * el área de diseño leen de aquí. **Nada se recalcula al imprimir**: recalcular
 * es como se producen dos verdades del mismo pedido.
 *
 * EL CAMPO QUE NO ES NEGOCIABLE es `pendientes`. Si una medida no se validó
 * porque el máximo era PENDIENTE, o si los hilos salieron de un catálogo de
 * prueba, aparece ahí **y se imprime**. Nadie en producción debe recibir una
 * ficha que parezca validada sin serlo; una ficha que calla lo que no sabe es
 * peor que no tener ficha, porque se le cree.
 *
 * Y `origen` por hilo viaja hasta el papel: diseño tiene que poder ver qué
 * eligió una persona y qué propuso el sistema.
 */

export type ImagenDeLaFicha = {
  original: string | null;
  recortada: string | null;
  /** El recorte enderezado con fondo (EL ARTE para Wilcom). */
  recorte?: string | null;
  /** La foto tal como la mandó el cliente. */
  recibida?: string | null;
  tolerancia: number | null;
};

export type PosicionDeLaFicha = {
  posicion: string;
  prenda: string;
  grupo: string | null;
  tipo: string | null;
  talla: string | null;
  medidaFinal: { ancho: number | null; alto: number | null } | null;
  maximoAplicado: string | null;
  aro: number | null;
  /** `false` cuando el máximo de esa posición es PENDIENTE. */
  validada: boolean;
};

export type TelaDeLaFicha = {
  clave: string | null;
  art: string | null;
  descripcion: string;
  advertencias: readonly AdvertenciaDeTela[];
};

export type RenglonDeMapaHilos = {
  area: string;
  hiloClave: string | null;
  hiloNombre: string | null;
  hiloRgb: string | null;
  origen: OrigenDelHilo;
  confianza: Confianza | null;
  /** Lo que habría propuesto el ERP (RGB crudo), solo si difiere. */
  claveErp?: string;
};

export type DigitalizacionDeLaFicha = {
  requerida: boolean;
  tamanoAmarrado: string | null;
  enlazadaAlCobro: boolean;
};

export type Pendiente = { id: string; que: string };

export type FichaLogotipo = {
  codigo: string | null;
  imagen: ImagenDeLaFicha;
  tecnica: string | null;
  tamano: {
    nombre: string | null;
    ancho: number | null;
    alto: number | null;
    clave: string | null;
  };
  posiciones: readonly PosicionDeLaFicha[];
  telaMuestra: TelaDeLaFicha | null;
  mapaHilos: readonly RenglonDeMapaHilos[];
  digitalizacion: DigitalizacionDeLaFicha;
  /** QUÉ SE DECIDIÓ CON EL FONDO, Y SI LO DECIDIÓ ALGUIEN.
   *
   * A veces el fondo es parte del emblema y a veces estorba, y desde fuera no
   * se distingue: por eso lo decide una persona y no el sistema. Pero la
   * decisión solo sirve si viaja. Diseño tiene que poder ver que el fondo se
   * quitó **a propósito**, y no suponer que el arte llegó así.
   *
   * `null` significa que nadie la tomó —el arte se procesó sin pasar por la
   * pregunta— y eso levanta un pendiente. No es lo mismo que "se conservó". */
  fondo: DecisionDeFondo | null;
  /** QUÉ ARTE SE VA A BORDAR, decidido en la parada 3 del portal: el vector
   *  aprobado o la alterna que viaja en su lugar (recorte original, logotipo
   *  del paso 2, recorte plano porque el trazo no salió), con su declaración.
   *  `null` = el arte no pasó por esa parada. Cuando NO es un vector aprobado
   *  levanta el pendiente `arte-no-es-vector-aprobado`, que sale en el PDF y en
   *  el paquete para Diseño: un PNG que viaja sin decirlo se le cree. */
  eleccionDelArte: EleccionDelArte | null;
  /** El arte lo reconstruyó un modelo de imagen (ver `ArteAjustado`). `null`
   *  = salió de la foto del cliente. Levanta `arte-reconstruido-por-ia`. */
  reconstruccion: ProcedenciaReconstruida | null;
  /** Obligatorio y honesto. Ver arriba. */
  pendientes: readonly Pendiente[];
};

export type EntradaDeFicha = {
  codigo: string | null;
  imagen?: Partial<ImagenDeLaFicha>;
  tecnica: string | null;
  tamano?: {
    nombre?: string | null;
    ancho?: number | null;
    alto?: number | null;
    clave?: string | null;
  };
  posiciones?: readonly PosicionDeLaFicha[];
  telaMuestra?: TelaDeLaFicha | null;
  /** La decisión del fondo, venga del portal completo o de la única pregunta
   *  del camino corto. Las dos vías escriben aquí: si cada una tuviera su
   *  campo, el mismo trabajo produciría dos fichas distintas. */
  fondo?: DecisionDeFondo | null;
  mapa?: MapaDeHilos | null;
  /** La decisión de la parada 3 del portal. Ver `FichaLogotipo.eleccionDelArte`. */
  eleccionDelArte?: EleccionDelArte | null;
  /** Ver `FichaLogotipo.reconstruccion`. */
  reconstruccion?: ProcedenciaReconstruida | null;
  digitalizacion?: Partial<DigitalizacionDeLaFicha>;
  /** Si el catálogo real de telas no está cargado. */
  catalogoTelasIncompleto?: boolean;
  /** Lo que el ajuste contra las reglas del ERP no pudo dar por bueno. Entra
   *  tal cual: el motor ya sabe qué le faltó, y esconderlo aquí sería volver a
   *  producir una ficha que parece validada. */
  pendientesDelAjuste?: readonly string[];
};

/** Arma la ficha y, en el mismo paso, levanta sus pendientes. No hay forma de
 *  construir una ficha y "olvidar" declarar lo que no se validó: sale del mismo
 *  recorrido de los datos. */
export function armarFicha(e: EntradaDeFicha): FichaLogotipo {
  const posiciones = e.posiciones ?? [];
  const mapa = e.mapa ?? null;
  const fondo = e.fondo ?? null;
  const eleccionDelArte = e.eleccionDelArte ?? null;
  const pendientes: Pendiente[] = [];
  const reconstruccion = e.reconstruccion ?? null;

  /* EL ARTE NO SALIÓ DE LA FOTO: lo dibujó un modelo de imagen y el cliente lo
   * aceptó. Va primero porque cambia cómo se lee todo lo demás. */
  if (reconstruccion) {
    pendientes.push({ id: "arte-reconstruido-por-ia", que: notaDeReconstruccion(reconstruccion) });
  }

  /* El arte que viaja NO es un vector aprobado: una persona rechazó el vector
   * o el trazo no salió. Diseño tiene que trazarlo, y eso se dice primero. */
  if (eleccionDelArte && eleccionDelArte.arte !== "vector-aprobado") {
    pendientes.push({
      id: "arte-no-es-vector-aprobado",
      que:
        eleccionDelArte.declaracion ??
        `El arte NO es un vector aprobado: viaja «${NOMBRE_DEL_ARTE[eleccionDelArte.arte]}». Diseño tiene que trazarlo.`,
    });
  }

  /* Que nadie haya decidido el fondo NO es que se haya conservado. El arte
   * llegó como llegó, y quien lo borde tiene derecho a saber que esa decisión
   * está sin tomar en vez de suponer que alguien la revisó.
   *
   * Solo cuando HAY arte: preguntar quién decidió el fondo de un logotipo que
   * todavía no existe es ruido, y una ficha que inventa pendientes enseña a
   * ignorarlos —que es exactamente lo que no puede pasar con este campo—. */
  const hayArte = e.imagen?.original != null || e.imagen?.recortada != null;
  if (hayArte && fondo === null) {
    pendientes.push({
      id: "fondo-sin-decidir",
      que: "Nadie decidió si el fondo del logotipo se quita o se deja: el arte se procesó sin pasar por esa pregunta.",
    });
  }

  const sinValidar = posiciones.filter((p) => !p.validada);
  if (sinValidar.length > 0) {
    pendientes.push({
      id: "medidas-sin-validar",
      que: `${sinValidar.length === 1 ? "Una posición" : `${sinValidar.length} posiciones`} sin restricción de tamaño cargada. ${MOTIVO_NO_VALIDADA}`,
    });
  }

  if (e.tamano?.ancho != null && e.tamano.alto != null) {
    pendientes.push({ id: "tamano-fijo-o-maximo", que: MOTIVO_TAMANO_MAXIMO });
  }

  /* Con el muestrario de prueba, «quedó lejos del color del arte» no dice nada
   * del arte: dice que doce hilos inventados no cubren sus colores. Por eso ahí
   * no es un aviso aparte —en 58 de 60 logotipos reales salía siempre, y un
   * aviso que sale siempre deja de leerse—: su cuenta va dentro del aviso del
   * catálogo. Con el catálogo real vuelve a ser su propio pendiente. */
  const revisar = mapa ? areasARevisar(mapa) : [];

  if (mapa?.catalogoDemo) {
    const lejos =
      revisar.length > 0
        ? ` En ese muestrario, ${revisar.length} área(s) no tienen un hilo cercano.`
        : "";
    pendientes.push({
      id: "catalogo-hilos-demo",
      que: `Las claves y nombres de hilo son reales (carta ${NOMBRE_DEL_CATALOGO}, ${CUANTOS_HILOS_REALES} pedibles), pero sus colores no están cargados: falta el RGB de pvcatcolor. Por eso el sistema propone contra un muestrario de prueba de ${CATALOGO_DEMO.length} hilos, y las claves que propone salen de ese muestrario, no de la carta. No mandar a producción sin confirmarlas.${lejos}`,
    });
  }

  if (mapa) {
    const huerfanas = areasHuerfanas(mapa);
    if (huerfanas.length > 0) {
      pendientes.push({
        id: "areas-sin-hilo",
        que: `${huerfanas.length} área(s) del logotipo sin hilo asignado.`,
      });
    }
    if (!mapa.catalogoDemo && revisar.length > 0) {
      pendientes.push({
        id: "hilos-de-baja-confianza",
        que: `${revisar.length} hilo(s) propuestos por el sistema quedaron lejos del color del arte. Revisar antes de bordar.`,
      });
    }
    if (!mapa.confirmado) {
      pendientes.push({
        id: "mapa-sin-confirmar",
        que: "El mapa de hilos todavía no lo confirmó una persona.",
      });
    }
  }

  if (e.telaMuestra) {
    for (const a of e.telaMuestra.advertencias) {
      pendientes.push({ id: `tela-${a.id}`, que: a.que });
    }
  }
  if (e.catalogoTelasIncompleto) {
    pendientes.push({ id: "catalogo-telas-incompleto", que: MOTIVO_CATALOGO_INCOMPLETO });
  }
  for (const [i, p] of (e.pendientesDelAjuste ?? []).entries()) {
    pendientes.push({ id: `ajuste-${i + 1}`, que: p });
  }

  return {
    codigo: e.codigo,
    imagen: {
      original: e.imagen?.original ?? null,
      recortada: e.imagen?.recortada ?? null,
      recorte: e.imagen?.recorte ?? null,
      recibida: e.imagen?.recibida ?? null,
      tolerancia: e.imagen?.tolerancia ?? null,
    },
    tecnica: e.tecnica,
    tamano: {
      nombre: e.tamano?.nombre ?? null,
      ancho: e.tamano?.ancho ?? null,
      alto: e.tamano?.alto ?? null,
      clave: e.tamano?.clave ?? null,
    },
    posiciones,
    telaMuestra: e.telaMuestra ?? null,
    fondo,
    eleccionDelArte,
    reconstruccion,
    mapaHilos: mapa
      ? mapa.areas.map((a) => ({
          area: a.id,
          hiloClave: a.hiloClave,
          hiloNombre: a.hiloNombre,
          hiloRgb: a.hiloRgb,
          origen: a.origen,
          confianza: a.confianza,
          ...(a.claveErp ? { claveErp: a.claveErp } : {}),
        }))
      : [],
    digitalizacion: {
      requerida: e.digitalizacion?.requerida ?? false,
      tamanoAmarrado: e.digitalizacion?.tamanoAmarrado ?? null,
      enlazadaAlCobro: e.digitalizacion?.enlazadaAlCobro ?? false,
    },
    pendientes,
  };
}

/** Una ficha con pendientes no es una ficha inválida: es una ficha honesta. Lo
 *  que no se vale es esconderlos. */
export const fichaTienePendientes = (f: FichaLogotipo): boolean => f.pendientes.length > 0;

/** Lo que se lleva el NT del mapa: la lista numerada de `pvcatlogohil`. */
export const hilosDeLaFichaParaElNt = (f: FichaLogotipo) =>
  hilosParaElNt({
    areas: f.mapaHilos.map((r, i) => ({
      id: r.area || `area-${i + 1}`,
      color: { r: 0, g: 0, b: 0 },
      poblacion: 0,
      hiloClave: r.hiloClave,
      hiloNombre: r.hiloNombre,
      hiloRgb: r.hiloRgb,
      origen: r.origen,
      confianza: r.confianza,
      deltaE: null,
    })),
    confirmado: true,
    catalogoDemo: false,
  });

/* ── La impresión ────────────────────────────────────────────────────────── */

export type RenglonImpreso = { etiqueta: string; valor: string };

/** El resumen en pantalla y el impreso salen de esta misma función, así que no
 *  pueden decir cosas distintas. */
export function fichaParaImprimir(f: FichaLogotipo): {
  encabezado: RenglonImpreso[];
  hilos: RenglonImpreso[];
  posiciones: RenglonImpreso[];
  pendientes: string[];
} {
  const encabezado: RenglonImpreso[] = [
    { etiqueta: "Logotipo", valor: f.codigo ?? "sin código" },
    { etiqueta: "Técnica", valor: f.tecnica ?? "—" },
    {
      etiqueta: "Tamaño",
      valor:
        f.tamano.nombre == null
          ? "—"
          : f.tamano.ancho != null && f.tamano.alto != null
            ? `${f.tamano.nombre} · ${f.tamano.ancho} × ${f.tamano.alto} cm${f.tamano.clave ? ` · ${f.tamano.clave}` : ""}`
            : `${f.tamano.nombre}${f.tamano.clave ? ` · ${f.tamano.clave}` : ""}`,
    },
    {
      etiqueta: "Tela de muestra",
      valor: f.telaMuestra ? f.telaMuestra.descripcion : "—",
    },
    /* Se imprime SIEMPRE, también cuando nadie decidió. Quien borda tiene que
     * poder distinguir «se dejó el fondo a propósito» de «nadie lo miró», y
     * esas dos cosas se ven igual en el arte. */
    {
      etiqueta: "Fondo",
      valor:
        f.fondo == null
          ? "SIN DECIDIR · nadie pasó por la pregunta"
          : `${f.fondo.decision === "quitado" ? "quitado" : "se dejó"} · ${f.fondo.razon}` +
            (f.fondo.siguioPropuesta ? "" : " · la persona cambió lo que proponía el sistema"),
    },
    /* Sólo cuando el arte pasó por la parada 3: un logotipo del catálogo del
     * ERP no tiene elección que declarar. */
    ...(f.eleccionDelArte
      ? [{ etiqueta: "Arte", valor: NOMBRE_DEL_ARTE[f.eleccionDelArte.arte] }]
      : []),
    {
      etiqueta: "Digitalización",
      valor: f.digitalizacion.requerida
        ? `requerida${f.digitalizacion.enlazadaAlCobro ? " · enlazada al cobro" : " · SIN enlazar al cobro"}`
        : "no requerida",
    },
  ];

  const hilos: RenglonImpreso[] = f.mapaHilos.map((r) => ({
    etiqueta: r.area,
    valor: `${r.hiloNombre ?? "sin hilo"}${r.hiloClave ? ` (${r.hiloClave})` : ""} · ${r.origen === "manual" ? "elegido a mano" : `propuesto por el sistema${r.confianza ? `, confianza ${r.confianza}` : ""}`}${r.claveErp ? ` · el ERP habría propuesto ${r.claveErp}` : ""}`,
  }));

  const posiciones: RenglonImpreso[] = f.posiciones.map((p) => ({
    etiqueta: `${p.posicion} · ${p.prenda}`,
    valor: [
      p.talla ? `talla ${p.talla}` : null,
      p.medidaFinal?.ancho != null && p.medidaFinal.alto != null
        ? `${p.medidaFinal.ancho} × ${p.medidaFinal.alto} cm`
        : null,
      p.maximoAplicado ? `máx. ${p.maximoAplicado}` : null,
      p.aro != null ? `aro ${p.aro}` : null,
      p.validada ? null : "NO VALIDADA",
    ]
      .filter(Boolean)
      .join(" · "),
  }));

  return { encabezado, hilos, posiciones, pendientes: f.pendientes.map((p) => p.que) };
}

/** Cuántas áreas corrigió una persona, para el pie de la ficha. */
export const corregidasAMano = (mapa: MapaDeHilos): number => areasCorregidasAMano(mapa);
