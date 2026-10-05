import { z } from "zod";
import { bordadosDeRenglon, type Encabezado, type Opciones, type Partida } from "@/lib/calculo";
import type { TamanoBordado } from "@/lib/bordado";
import { claveDeTamano, letraDeTipo } from "@/lib/clave-tamano";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { QUIEN_ATIENDE, SUCURSAL_DE_CONSULTA } from "@/lib/erp/hardcodes";
import type { IdTamano } from "@/lib/logo-compilador";
import type { MontosCalculados } from "@/server/pedidos/contrato";

/* EL PLAN DE TRANSACCIONES DEL PEDIDO HACIA EL NT · puro, DRY-RUN.
 *
 * Qué SP llamaría la plataforma, en qué orden, con qué parámetros y de dónde
 * sale cada uno, si hoy levantara el pedido en el punto de venta. NO EJECUTA
 * NADA: no hay I/O en este archivo. La cadena y cada número de línea vienen de
 * `conocimiento/negocio/transacciones-del-pedido.md` (ruta de mostrador, 1a):
 *
 *   TRAN 1  por cada logotipo NUEVO (T6-T10)
 *     Spu_SolLogObtieneTamanoLogo  (solo lectura; da la LG00xx)  → lo hace el
 *                                    bridge en vivo: /erp/tamano-logo
 *     Spu_SolLogInsertaNvoLog      → cve_logo (serie L + consecutivo)
 *     Spu_SolLogInsertaHilos       → por hilo, con el cve_logo
 *   TRAN 2  spu_Pedidos_Ins_Upd   (T12-T19) encabezado + partidas + pvPedKitLog
 *           por partida con logo = cve_logo y cve_logotipo = LG00xx (T17)
 *   TRAN 3  spu_GenerarFactPed    (T21) pagos, al facturar
 *
 * PLACEHOLDER HONESTO. Lo que no se puede derivar del pedido de la plataforma
 * va como `PENDIENTE: <motivo>`, nunca rellenado. Los MONTOS nunca se calculan
 * aquí: salen de `MontosCalculados` del servidor (`server/pedidos/calcular.ts`);
 * sin ellos, cada monto es PENDIENTE.
 */

export const PREFIJO_PENDIENTE = "PENDIENTE: ";
export const pendiente = (motivo: string): string => `${PREFIJO_PENDIENTE}${motivo}`;
export const esPendiente = (v: unknown): boolean =>
  typeof v === "string" && v.startsWith(PREFIJO_PENDIENTE);

/** Marcador de un valor que sólo existe cuando corre el paso anterior. */
export const marcador = (que: string): string => `‹${que}›`;

/* ── La forma del plan ──────────────────────────────────────────────────── */

const Plano = z.union([z.string(), z.number(), z.null()]);
const Renglones = z.array(z.record(z.string(), Plano));
export const ValorDeParametro = z.union([Plano, Renglones]);
export type ValorDeParametro = z.infer<typeof ValorDeParametro>;

export const PasoDelPlan = z.strictObject({
  paso: z.enum(["solicitud", "hilos", "encabezado-partidas-personalizacion", "pagos"]),
  sp: z.string().min(1),
  /** 1 alta del logotipo, 2 pedido, 3 cobro/factura (T6, T12, T21). */
  transaccion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** Para qué logotipo es este paso (sólo en la transacción 1). */
  logotipo: z.string().optional(),
  parametros: z.record(z.string(), ValorDeParametro),
  /** De dónde sale cada parámetro (mismo juego de llaves que `parametros`). */
  origen: z.record(z.string(), z.string()),
  /** Valores que produce un paso previo, como marcador «‹…›». */
  dependeDe: z.array(z.string()),
  escribe: z.array(z.string()),
  /** Lo que el paso devuelve y alimenta al siguiente. */
  devuelve: z.string(),
  evidencia: z.string(),
});
export type PasoDelPlan = z.infer<typeof PasoDelPlan>;

export const PlanDeTransacciones = z.strictObject({
  simulacion: z.literal(true),
  sucursal: z.string(),
  pasos: z.array(PasoDelPlan),
  /** Toda la lista de PENDIENTE, `paso.parámetro — motivo`. */
  pendientes: z.array(z.string()),
  /** Salvedades documentadas que el plan no resuelve. */
  salvedades: z.array(z.string()),
});
export type PlanDeTransacciones = z.infer<typeof PlanDeTransacciones>;

/* ── La entrada ─────────────────────────────────────────────────────────── */

export type PedidoParaPlan = {
  encabezado: Pick<
    Encabezado,
    "cliente" | "clienteClave" | "registrado" | "ordenCompra" | "correo" | "telefono"
  > &
    Partial<Pick<Encabezado, "sucursal" | "usoCfdi">>;
  partidas: readonly Partida[];
  opciones: Pick<
    Opciones,
    "surtirParcial" | "prendasDanadas" | "todoMC" | "incluirLogo" | "incluirCinta" | "ivaDesglosado"
  >;
  /** Los montos del SERVIDOR. Sin ellos, todo monto va PENDIENTE. */
  montos?: MontosCalculados | null;
};

/* ── Tamaño → IdTamaño → clave ──────────────────────────────────────────── */

/** `IdTamano` del ERP para cada tamaño de la plataforma (4 Chico, 3 Mediano,
 *  2 Grande; `logo-compilador.ts` NOMBRE_ID_TAMANO). */
export const ID_TAMANO: Record<TamanoBordado, IdTamano> = { chico: 4, mediano: 3, grande: 2 };
/** El texto del combo que viaja en `@tamano` del alta (T6). */
const TEXTO_TAMANO: Record<TamanoBordado, string> = {
  chico: "Chico",
  mediano: "Mediano",
  grande: "Grande",
};

/** La LG00xx de un tipo y tamaño, resuelta como el NT (T3-T4) contra la
 *  matriz local de `pvcatborimp`. Si el NT haría elegir a la colaboradora (más
 *  de una clave), se respeta la que haya fijado el ajuste del arte; si no hay,
 *  PENDIENTE. */
export function claveLgDe(tipo: string, tamano: TamanoBordado, fijada?: string): string {
  if (fijada && fijada.trim()) return fijada.trim();
  const r = claveDeTamano(tipo, ID_TAMANO[tamano]);
  if (r.clave) return r.clave;
  /* Las claves de servilleta (LG?BS0) y cubrebocas (LG018A) salen junto con la
   * de prenda (en vivo, 2026-10-05: Bordado chico → LG001A, LG018A, LGCBS0) y
   * el SP de pedido las valida aparte (T17). Para una PRENDA quedan fuera; si
   * aun así sobra más de una, la colaboradora elige: PENDIENTE. */
  const deprenda = r.candidatas.filter((c) => !/SERVILLETA|CUBREBOCAS/i.test(c.descripcion));
  if (deprenda.length === 1) return deprenda[0]!.clave;
  return pendiente(`clave de tamaño sin resolver para ${tipo} ${tamano}: ${r.mensaje}`);
}

/* ── El plan ─────────────────────────────────────────────────────────────── */

type Bordado = {
  pos: string;
  sku: string;
  talla: string;
  posicion: string;
  logo: string;
  logoNombre: string;
  nuevo: boolean;
  tipo: string;
  tamano: TamanoBordado;
  claveLg: string;
  modo: string;
  hilos: number | null;
  descripcion: string;
  ancho: number | null;
  alto: number | null;
};

const SN = (b: boolean): string => (b ? "S" : "N");
const numPart = (i: number): string => String(i + 1).padStart(3, "0");

function bordadosDelPedido(partidas: readonly Partida[]): Bordado[] {
  const out: Bordado[] = [];
  partidas.forEach((p, i) => {
    const vistos = new Set<string>();
    for (const r of p.renglones) {
      for (const [posicion, e] of Object.entries(r.elecciones)) {
        if (!bordadosDeRenglon(r).includes(e)) continue;
        const k = `${posicion}|${e.logo}|${e.tamano}`;
        if (vistos.has(k)) continue; // un renglón de pvPedKitLog por partida y posición
        vistos.add(k);
        out.push({
          pos: numPart(i),
          sku: r.sku,
          talla: r.talla,
          posicion,
          logo: e.logo,
          logoNombre: e.logoNombre,
          nuevo: e.arteDelCliente,
          tipo: e.tipo,
          tamano: e.tamano,
          claveLg: claveLgDe(e.tipo, e.tamano, e.arte?.claveTamano),
          modo: e.modo,
          hilos: e.mapaHilos ? e.mapaHilos.areas.length : null,
          descripcion: (e.descripcion ?? "").trim(),
          ancho: e.arte?.anchoCm ?? null,
          alto: e.arte?.altoCm ?? null,
        });
      }
    }
  });
  return out;
}

export function planDeTransacciones(pedido: PedidoParaPlan): PlanDeTransacciones {
  const pendientes: string[] = [];
  const pasos: PasoDelPlan[] = [];
  const sucursal = SUCURSAL_DE_CONSULTA;
  const usuario = QUIEN_ATIENDE.includes("PRUEBAS") ? "PRUEBAS" : (QUIEN_ATIENDE[0] ?? "");
  const m = pedido.montos && pedido.montos.origen === "servidor" ? pedido.montos : null;
  const enc = pedido.encabezado;
  const bordados = bordadosDelPedido(pedido.partidas);
  const cveCte =
    enc.registrado && enc.clienteClave.trim()
      ? enc.clienteClave.trim()
      : pendiente("el cliente no está dado de alta en el NT: primero su alta (spu_pvuClientes)");
  const monto = (v: number | undefined, campo: string): number | string =>
    m && v !== undefined ? v : pendiente(`${campo}: lo calcula el servidor al levantar el pedido`);

  /* TRAN 1 · un alta por logotipo NUEVO (mismo logo en dos partidas = un alta). */
  const nuevos = new Map<string, Bordado>();
  for (const b of bordados)
    if (b.nuevo && b.modo === "imagen" && !nuevos.has(b.logo)) nuevos.set(b.logo, b);
  let n = 0;
  const cveLogoDe = new Map<string, string>();
  for (const b of nuevos.values()) {
    n += 1;
    const cveLogo = marcador(`cve_logo del logotipo nuevo ${n}`);
    cveLogoDe.set(b.logo, cveLogo);
    const letra = letraDeTipo(b.tipo);
    pasos.push({
      paso: "solicitud",
      sp: "Spu_SolLogInsertaNvoLog",
      transaccion: 1,
      logotipo: b.logoNombre || b.logo,
      parametros: {
        descripcion:
          b.descripcion || pendiente("el nombre del logotipo lo teclea quien atiende en el cierre"),
        cve_cte: cveCte,
        nombre_cliente: enc.cliente.trim() || pendiente("falta el nombre del cliente"),
        cve_sucursal: sucursal,
        tipologo: b.tipo,
        tamano: TEXTO_TAMANO[b.tamano],
        cvetamano: b.claveLg,
        agente: pendiente("el NT pide Agente.ID; falta el catálogo de agentes por sucursal"),
        ancho: b.ancho ?? pendiente("el arte no trae medida en cm"),
        alto: b.alto ?? pendiente("el arte no trae medida en cm"),
        cve_tipotela: pendiente("la tela del logotipo no se captura como clave del NT"),
        art: b.sku.slice(0, 13),
        num_hilos: b.hilos ?? pendiente("los hilos no se han confirmado en el estudio"),
        qgenera: usuario,
        celular: enc.telefono.trim() || pendiente("sin celular del cliente"),
        correo: enc.correo.trim() || pendiente("sin correo del cliente"),
        cve_logotipo: marcador("OUTPUT"),
      },
      origen: {
        descripcion: "Eleccion.descripcion (cierre, ListoParaElNT)",
        cve_cte: "Encabezado.clienteClave",
        nombre_cliente:
          "Encabezado.cliente (para identificar la solicitud; el SP liga por cve_cte)",
        cve_sucursal: "hardcodes.ts SUCURSAL_DE_CONSULTA (piloto NORTE)",
        tipologo: "Eleccion.tipo (texto del combo, T6)",
        tamano: "Eleccion.tamano → texto del combo (T6)",
        cvetamano: `Spu_SolLogObtieneTamanoLogo(@tamano=${ID_TAMANO[b.tamano]}, @bordado='${letra ?? "?"}') vía /erp/tamano-logo; aquí resuelto con la matriz local (clave-tamano.ts)`,
        agente: "sin fuente",
        ancho: "Eleccion.arte.anchoCm",
        alto: "Eleccion.arte.altoCm",
        cve_tipotela: "sin fuente",
        art: "RenglonTalla.sku (modelo de 13)",
        num_hilos: "Eleccion.mapaHilos.areas",
        qgenera: "hardcodes.ts QUIEN_ATIENDE (PRUEBAS, por confirmar con Sistemas)",
        celular: "Encabezado.telefono",
        correo: "Encabezado.correo",
        cve_logotipo: "OUTPUT del SP: serie L de pvcatsucfolio + consecutivo (T7)",
      },
      dependeDe: [],
      escribe: [
        "pvcatsucfolio (L)",
        "pvcatlogotipos",
        "pvcatlogstatus",
        "pvlogoautorizacion",
        "pvlogoobserv",
      ],
      devuelve: cveLogo,
      evidencia: "AccionesLogotipos.cs:2040-2056; Spu_SolLogInsertaNvoLog.sql:59-97 (T6-T7)",
    });
    pasos.push({
      paso: "hilos",
      sp: "Spu_SolLogInsertaHilos",
      transaccion: 1,
      logotipo: b.logoNombre || b.logo,
      parametros: {
        cve_sucursal: sucursal,
        cve_logo: cveLogo,
        hilos:
          b.hilos !== null
            ? `${b.hilos} hilo(s) del mapa del estudio, uno por llamada`
            : pendiente("los hilos no se han confirmado en el estudio"),
      },
      origen: {
        cve_sucursal: "hardcodes.ts SUCURSAL_DE_CONSULTA",
        cve_logo: "devuelto por Spu_SolLogInsertaNvoLog (mismo paso de la TRAN 1)",
        hilos: "Eleccion.mapaHilos",
      },
      dependeDe: [cveLogo],
      escribe: ["pvcatlogohil"],
      devuelve: "—; commit de la TRAN 1 sólo si el WS «Logotipos» acepta la imagen (T9)",
      evidencia: "AccionesLogotipos.cs:2058-2061; Spu_SolLogInsertaHilos.sql:19 (T8)",
    });
  }

  /* TRAN 2 · encabezado + partidas + personalización por partida. */
  const partidasXml = pedido.partidas.flatMap((p, i) =>
    p.renglones
      .filter((r) => r.cantidad > 0)
      .map((r) => ({
        POS: numPart(i),
        SKU: r.sku,
        Talla: r.talla,
        Cantidad: r.cantidad,
        Lista: p.lista,
        Precio: pendiente("el precio de la partida lo pone el servidor (lista × SKU × talla)"),
      })),
  );
  const logotiposXml = bordados.map((b) => ({
    POS: b.pos,
    Posicion: b.posicion,
    Clave:
      b.modo === "texto"
        ? pendiente(
            "texto bordado: va por pNombres/pNombresPartidas, faltan catálogos de letra y color del NT",
          )
        : b.nuevo
          ? (cveLogoDe.get(b.logo) ?? pendiente("logotipo nuevo sin alta"))
          : b.logo,
    Tamanio: b.modo === "texto" ? pendiente("clave del texto bordado por confirmar") : b.claveLg,
    Linea: pendiente("línea de la posición: Spu_RegionesPrendaPosic_Sel (posiciones del ERP)"),
    Sublinea: pendiente("sublínea de la posición: Spu_RegionesPrendaPosic_Sel"),
    Clasificacion: pendiente("IV00101.ITMCLSCD del modelo"),
    Precio: pendiente("el servidor no guarda precio por bordado"),
  }));
  const deps = [...cveLogoDe.values()];
  const tasa = tasaIvaDeSucursal(enc.sucursal || sucursal).tasa;
  pasos.push({
    paso: "encabezado-partidas-personalizacion",
    sp: "spu_Pedidos_Ins_Upd",
    transaccion: 2,
    parametros: {
      pSerie: null,
      pFolio: null,
      pCve_Sucursal: sucursal,
      pCve_Cte: cveCte,
      pAgente: pendiente("el NT pide Agente.ID; falta el catálogo de agentes por sucursal"),
      pCve_Usuario: usuario,
      pOrd_Compra: enc.ordenCompra,
      pLista: "MENUDEO",
      pTasaIva: tasa,
      pMontoApartado: monto(m?.apartado, "pMontoApartado"),
      pSubtotal: monto(m?.subtotal, "pSubtotal"),
      pIVA: monto(m?.iva, "pIVA"),
      pTotal: monto(m?.total, "pTotal"),
      pSurtirParcial: SN(pedido.opciones.surtirParcial),
      pIVAIncluido: pedido.opciones.ivaDesglosado ? "N" : "S",
      pPrendasDaniadas: SN(pedido.opciones.prendasDanadas),
      pIncluirCostoLogo: SN(pedido.opciones.incluirLogo),
      pIncluirCostoCinta: SN(pedido.opciones.incluirCinta),
      pMangaCorta: SN(pedido.opciones.todoMC),
      pCve_Entrega: pendiente("falta el catálogo PlazoEntrega (spu_PlazoEntregaPedido_Lkp)"),
      pId_Paqueteria: pendiente(
        "la tablet manda el nombre, el NT el ID (spu_Pedidos_Paqueteria_Sel)",
      ),
      pPartidas: partidasXml,
      pLogotipos: logotiposXml,
    },
    origen: {
      pSerie: "null: alta nueva, la pone el SP (pvCatSucFolio 'P', T15)",
      pFolio: "null: alta nueva, max(consecutivo)+1 (T15)",
      pCve_Sucursal: "hardcodes.ts SUCURSAL_DE_CONSULTA (NORTE; piloto por confirmar, T14)",
      pCve_Cte: "Encabezado.clienteClave",
      pAgente: "sin fuente",
      pCve_Usuario: "hardcodes.ts QUIEN_ATIENDE (PRUEBAS; por confirmar con Sistemas, T14)",
      pOrd_Compra: "Encabezado.ordenCompra",
      pLista:
        "encabezado fijo 'MENUDEO' (spu_Pedidos_Ins_Upd.sql:988, T13); la de cada partida viaja en pPartidas",
      pTasaIva:
        "informativo: el SP la saca de pvCatSucursal.TaxSchid → TX00201 (T13); aquí tasaIvaDeSucursal, la misma tabla leída del ERP",
      pMontoApartado: "MontosCalculados.apartado del servidor",
      pSubtotal: "MontosCalculados.subtotal del servidor",
      pIVA: "MontosCalculados.iva del servidor",
      pTotal: "MontosCalculados.total del servidor",
      pSurtirParcial: "Opciones.surtirParcial",
      pIVAIncluido: "Opciones.ivaDesglosado",
      pPrendasDaniadas: "Opciones.prendasDanadas",
      pIncluirCostoLogo: "Opciones.incluirLogo",
      pIncluirCostoCinta: "Opciones.incluirCinta",
      pMangaCorta: "Opciones.todoMC",
      pCve_Entrega: "sin fuente",
      pId_Paqueteria: "sin fuente",
      pPartidas: "un renglón por talla: Partida.renglones (POS = num_part)",
      pLogotipos:
        "un Item por bordado de cada partida → pvPedKitLog: logo = Clave (cve_logo), cve_logotipo = Tamanio (LG00xx) (T17)",
    },
    dependeDe: deps,
    escribe: [
      "pvCatSucFolio (P)",
      "pvPedidos",
      "pvHistPedidos",
      "pvPedObserv",
      "pvPedMod",
      "pvPedNombre",
      "pvPedNomMod",
      "pvPedKitLog",
      "pvPedCintas",
      "pvpeddigit",
    ],
    devuelve: marcador("serie y folio del pedido"),
    evidencia: "UscPedidosEdit.cs:1641-1658; spu_Pedidos_Ins_Upd.sql:932-1330 (T12-T19)",
  });

  /* TRAN 3 · pagos al facturar. */
  const folio = marcador("serie y folio del pedido");
  pasos.push({
    paso: "pagos",
    sp: "spu_GenerarFactPed",
    transaccion: 3,
    parametros: {
      Sucursal: sucursal,
      Pedido: folio,
      Pagos: pendiente(
        "las formas de pago se registran al facturar (UscFacturarPedido); importe de MontosCalculados del servidor",
      ),
      UsoCFDI: enc.usoCfdi?.trim() || pendiente("sin uso de CFDI capturado"),
      MetodoPago: m ? m.metodoPago : pendiente("lo decide el servidor (PUE/PPD) con los pagos"),
    },
    origen: {
      Sucursal: "hardcodes.ts SUCURSAL_DE_CONSULTA",
      Pedido: "devuelto por spu_Pedidos_Ins_Upd (TRAN 2)",
      Pagos: "pantalla Facturar pedido (T21)",
      UsoCFDI: "Encabezado.usoCfdi (catálogo SAT)",
      MetodoPago: "MontosCalculados.metodoPago del servidor",
    },
    dependeDe: [folio],
    escribe: [
      "spgrabaventas",
      "spgrabavtasdet",
      "spgrabavtaspagos (por pago)",
      "spGdaDatoFac33",
      "pvpedstatus",
    ],
    devuelve: "ticket / factura",
    evidencia:
      "spu_GenerarFactPed.sql:399-806; FacturarPedido.cs:85 (T21; tablas de spgraba* por confirmar, T22)",
  });

  for (const p of pasos) {
    for (const [k, v] of Object.entries(p.parametros)) {
      if (esPendiente(v))
        pendientes.push(`${p.sp}.${k} — ${String(v).slice(PREFIJO_PENDIENTE.length)}`);
      if (Array.isArray(v))
        for (const fila of v)
          for (const [c, x] of Object.entries(fila))
            if (esPendiente(x))
              pendientes.push(
                `${p.sp}.${k}[${fila["POS"] ?? "?"}].${c} — ${String(x).slice(PREFIJO_PENDIENTE.length)}`,
              );
    }
  }

  return PlanDeTransacciones.parse({
    simulacion: true,
    sucursal,
    pasos,
    pendientes: [...new Set(pendientes)],
    salvedades: [
      "La ruta web (spu_Pedidos_PersonalizadoWeb_Crear) sólo guarda tamano «Chico» o «Grande» (no existe «Mediano», .sql:224) aunque cve_tamano sea LG001C; este plan sigue la ruta de mostrador, que sí guarda «Mediano».",
      "En Bordado chico el NT devuelve también LG018A (cubrebocas) y LGCBS0 (servilleta): la colaboradora elige; el plan toma LG001A para prenda.",
      "La TRAN 1 no comparte transacción con el pedido: si el pedido falla, el logotipo queda dado de alta (T19, §5).",
      "Sucursal NORTE y usuario PRUEBAS son del piloto: por confirmar con Sistemas (T14).",
    ],
  });
}
