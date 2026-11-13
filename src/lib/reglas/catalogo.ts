import {
  bordadosDeRenglon,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
  type Totales,
} from "@/lib/calculo";
import type { Pago } from "@/lib/pago";
import { revisarCierre, type PuntoDeCierre } from "@/lib/cierre";
import { problemasDeLaPartida, type ProblemaDeLaPartida } from "@/lib/edicion-pedido";
import {
  listasDeBordadoDelEncabezado,
  listasDelEncabezado,
  LISTAS_CON_PRECIO_DE_BORDADO,
  MOTIVO_SIN_PRECIO_DE_BORDADO,
} from "@/lib/erp/listas-del-cliente";

/* EL CATÁLOGO DE REGLAS DEL PEDIDO (puntos 4 y 9, Diego 2026-10-14).
 *
 * Un solo lugar donde viven TODAS las reglas que avisan o frenan, para que la
 * campana, el contador de cada paso, el «Pagar ahora» y RENO digan lo mismo.
 * Las reglas no se reescriben aquí: el catálogo LLAMA a las que ya existen
 * (`revisarCierre`, `problemasDeLaPartida`, listas por cliente) y las traduce a
 * una alerta con tres partes —qué pasa, por qué, cómo se arregla— y su paso.
 * Agregar una regla es agregar una entrada a `REGLAS`; la eval
 * `reglas-catalogo-de-reglas.ts` recorre el catálogo.
 *
 * Niveles: «info» se va solo; «aviso» se queda en su sección pero deja seguir;
 * «bloquea» no deja avanzar. Sin ERP nada se congela: sólo se avisa. */

export type NivelDeAlerta = "info" | "aviso" | "bloquea";
export type PasoDeAlerta = "cliente" | "prendas" | "bordado" | "cerrar";

export type Alerta = {
  /** Estable: sirve para no repetir un aviso que ya se enseñó. */
  id: string;
  regla: string;
  nivel: NivelDeAlerta;
  paso: PasoDeAlerta;
  que: string;
  porque: string;
  como: string;
};

export type ContextoDeReglas = {
  encabezado: Encabezado;
  partidas: Partida[];
  totales: Totales;
  entrega: Entrega;
  firma: string | null;
  opciones: Opciones;
  pagos: readonly Pago[];
  /** Estado de la conexión con el ERP: `true` vivo, `false` sin respuesta,
   *  `null` el piloto no usa ERP. */
  erpConectado: boolean | null;
  /** Cuántas digitalizaciones sueltas lleva (Diego, 2026-11-04). */
  sueltas?: number | undefined;
};

export type Regla = {
  id: string;
  alcance: "pedido" | "cliente" | "prenda" | "bordado";
  descripcion: string;
  /** De dónde sale: archivo del ERP u orden de Diego. */
  cita: string;
  evaluar: (c: ContextoDeReglas) => Alerta[];
};

const PASO_DEL_CIERRE: Record<number, PasoDeAlerta> = {
  0: "cliente",
  1: "prendas",
  2: "bordado",
  3: "cerrar",
};

const COMO_POR_PASO: Record<PasoDeAlerta, string> = {
  cliente: "Toca para ir a Cliente.",
  prendas: "Toca para ir a Prendas y corrígelo en la línea marcada.",
  bordado: "Toca para ir al estudio de bordado.",
  cerrar: "Resuélvelo en «¿Así va tu pedido?».",
};

const alertaDelCierre = (p: PuntoDeCierre): Alerta => {
  const paso = PASO_DEL_CIERRE[p.paso] ?? "cerrar";
  return {
    id: `cierre.${p.id}`,
    regla: "cierre",
    nivel: p.estado === "bloquea" ? "bloquea" : "aviso",
    paso,
    que: p.titulo,
    porque: p.detalle,
    como: COMO_POR_PASO[paso],
  };
};

const PASO_DEL_PROBLEMA: Record<ProblemaDeLaPartida["tipo"], PasoDeAlerta> = {
  "sin-piezas": "prendas",
  corte: "prendas",
  talla: "prendas",
  existencia: "prendas",
  precio: "prendas",
  lista: "prendas",
};

export const REGLAS: readonly Regla[] = [
  {
    id: "cierre",
    alcance: "pedido",
    descripcion:
      "El checklist del cierre (cliente, piezas, precio, digitalización, tela de muestra, firma, pago).",
    cita: "src/lib/cierre.ts · revisarCierre",
    evaluar: (c) =>
      revisarCierre(
        c.encabezado,
        c.partidas,
        c.totales,
        c.entrega,
        c.firma,
        c.opciones.incluirLogo,
        c.pagos,
        c.sueltas ?? 0,
      )
        /* «pedido» junta lo de cada línea; aquí va desglosado por línea (abajo). */
        .filter((p) => p.estado !== "listo" && p.id !== "pedido")
        .map(alertaDelCierre),
  },
  {
    id: "linea",
    alcance: "prenda",
    descripcion:
      "Lo que una edición dejó inválido en una línea: sin piezas, talla, corte, existencia, precio y lista no habilitada (prenda o bordado).",
    cita: "src/lib/edicion-pedido.ts · problemasDeLaPartida; spu_Pedidos_Ins_Upd:432-444",
    evaluar: (c) =>
      c.partidas.flatMap((p) =>
        problemasDeLaPartida(
          p,
          listasDelEncabezado(c.encabezado),
          listasDeBordadoDelEncabezado(c.encabezado),
        ).map((x, i) => ({
          id: `linea.${p.id}.${x.tipo}.${i}`,
          regla: "linea",
          /* La existencia avisa (R12, 2026-10-06): se trabaja sobre pedido. */
          nivel: x.tipo === "existencia" ? ("aviso" as const) : ("bloquea" as const),
          paso: PASO_DEL_PROBLEMA[x.tipo],
          que: p.descripcion || p.modelo,
          porque: x.motivo,
          como: COMO_POR_PASO[PASO_DEL_PROBLEMA[x.tipo]],
        })),
      ),
  },
  {
    id: "erp-sin-respuesta",
    alcance: "pedido",
    descripcion: "Sin ERP la existencia y el precio vivo no se verifican; nada se congela.",
    cita: "DEFINIDO-POR-DIEGO 2026-10-06 (sin ERP no se bloquea nada)",
    evaluar: (c) =>
      c.erpConectado === false && c.partidas.length > 0
        ? [
            {
              id: "erp.sin-respuesta",
              regla: "erp-sin-respuesta",
              nivel: "aviso",
              paso: "prendas",
              que: "Inventario sin verificar",
              porque:
                "El ERP no contesta: la existencia y el precio vivo no se pudieron revisar. Se cobra con la copia de la lista.",
              como: "Puedes seguir; cuando vuelva la conexión se revisa solo.",
            },
          ]
        : [],
  },
  {
    id: "listas-solo-prenda",
    alcance: "cliente",
    descripcion:
      "Listas del cliente que sirven para la prenda pero no para el bordado (el bordado no tiene precio ahí).",
    cita: "erp-precios-logotipo.json (IV00108); Diego 2026-10-14",
    evaluar: (c) => {
      if (!c.encabezado.cliente.trim() || c.encabezado.buscandoCliente) return [];
      /* SÓLO CUANDO DE VERDAD PEGA (cierre 2026-11-14). Antes avisaba por
       * TENER la lista disponible (APROMOCION la tienen todos), y salía a
       * cualquier cliente aunque cobrara en MENUDEO y no llevara bordado.
       * Ahora: la lista ELEGIDA para cobrar el bordado de alguna prenda que
       * LO LLEVA no tiene precio de bordado. Igual para nuevo y registrado. */
      const conBordado = c.partidas.filter((p) =>
        p.llevaBordado !== undefined
          ? p.llevaBordado
          : p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0),
      );
      const elegidas = [
        ...new Set(
          conBordado.map((p) =>
            (p.listaBordado || p.lista || c.encabezado.lista).trim().toUpperCase(),
          ),
        ),
      ].filter((l) => l && !(LISTAS_CON_PRECIO_DE_BORDADO as readonly string[]).includes(l));
      return elegidas.map((l) => ({
        id: `listas.solo-prenda.${l}`,
        regla: "listas-solo-prenda",
        /* El servidor rechaza ese pedido al levantarlo (levantar.ts,
         * listasFueraDelPedido): es un aviso que pide actuar, en el paso del
         * bordado, no una nota informativa. */
        nivel: "aviso" as const,
        paso: "bordado" as const,
        que: `${l} sólo para prendas`,
        porque: `Se eligió ${l} para cobrar, pero ${MOTIVO_SIN_PRECIO_DE_BORDADO(l)}.`,
        como: "Elige otra lista para cobrar el bordado (por ejemplo MENUDEO) en el carrito.",
      }));
    },
  },
];

/** Todas las alertas del pedido, en el orden del flujo y lo grave primero. */
export function evaluarPedido(c: ContextoDeReglas): Alerta[] {
  const orden: PasoDeAlerta[] = ["cliente", "prendas", "bordado", "cerrar"];
  const peso: Record<NivelDeAlerta, number> = { bloquea: 0, aviso: 1, info: 2 };
  return REGLAS.flatMap((r) => r.evaluar(c)).sort(
    (a, b) => orden.indexOf(a.paso) - orden.indexOf(b.paso) || peso[a.nivel] - peso[b.nivel],
  );
}

/** Cuántas alertas de un nivel o más grave hay en cada paso. */
export function pendientesPorPaso(
  alertas: readonly Alerta[],
  desde: NivelDeAlerta = "bloquea",
): Record<PasoDeAlerta, number> {
  const cuenta: Record<PasoDeAlerta, number> = { cliente: 0, prendas: 0, bordado: 0, cerrar: 0 };
  const grave = (n: NivelDeAlerta) =>
    desde === "info" || n === "bloquea" || (desde === "aviso" && n === "aviso");
  for (const a of alertas) if (grave(a.nivel)) cuenta[a.paso] += 1;
  return cuenta;
}

/** Lo que RENO lee: una línea por alerta, «[nivel] qué — por qué». */
export const alertasParaReno = (alertas: readonly Alerta[]): string[] =>
  alertas.map((a) => `[${a.nivel}] ${a.que} — ${a.porque}`);
