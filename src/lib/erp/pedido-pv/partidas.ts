import {
  claveLgDelBordado,
  listaDelErp,
  llaveDeLogo,
  POSICION,
  skuDelNt,
} from "@/lib/erp/pedido-nt/armar";
import { precioDeLogotipoEnErp } from "@/lib/erp/precios-de-logotipo";
import { SKUS_DIGIT } from "@/lib/erp/digitalizacion-xml";
import type { SegmentoNt } from "@/lib/erp/contorno-nt";
import { digitalizacionesDe } from "@/lib/digitalizacion";
import {
  partidasConBordado,
  RECARGO_FAST_DIGITALIZACION,
  RECARGO_FAST_LOGOTIPO,
} from "@/lib/calculo";
import { partidasDelServidor, sueltasDelServidor } from "@/server/pedidos/calcular";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { clavePosicion, POSICIONES, type PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { encuadreDe, enMostrador, POSICIONES_PREVIA } from "@/lib/bordado";
import { usosDeClave } from "@/lib/mapa-de-posiciones";
import { refLogoDe } from "./logotipos";
import { renglonesDeClave, textosDeLaPrenda, type AsignacionDeTexto } from "@/lib/texto-reparto";
import {
  cuantosTextosDeClave,
  cuantosTextosDeRuta,
  HUECO_RUTA_123,
  rutaDelTexto,
  precioTexto,
  SKU_TEXTO_1,
  SKU_TEXTO_2,
  type CuantosTextos,
} from "@/lib/texto-bordado";
import type { Lista } from "@/lib/precios";
import type { EntradaPedidoPv, Pendiente, Seccion, TipoDePendiente } from "./tipos";
import { sucursalDelEnvio } from "@/lib/erp/identidad";
import { SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { recodificacionAlArmar } from "@/lib/erp/recodificacion";
import { sufijosDeSubpartida, variantesDeManga } from "@/lib/personalizacion/grupos-de-piezas";
import { repartir } from "@/lib/surtido";

/* PARTIDAS DEL PEDIDO PARA `Usp_InsPedidoPv` · pvpedmod[] + pvPedKitLog[] + pvpeddigit[].
 *
 * Llaves y tipos: la definición viva del SP (secciones 2.3, 2.4 y 2.6, `WITH (...)`).
 * HUECO DEL SP, DECLARADO: en la definición del 2026-10-08 esas tres secciones
 * están COMENTADAS (sólo corre el alta de logotipos), y la 2.4 inserta
 * `cve_logotipo = @mapLogos.cve_logotipo` (la clave del logo NUEVO) con un JOIN
 * interno por `ref_logo`. En el NT `pvPedKitLog.logo` es la clave del logotipo y
 * `cve_logotipo` es la LG00xx del tamaño (conocimiento/negocio/
 * transacciones-del-pedido.md T17/W7): aquí `cve_logotipo` = LG00xx y la liga
 * del logo viaja en `ref_logo` (nuevo, del mismo JSON) o en `logo` (existente,
 * LN…/AC…). Con el SP como está, un renglón con logo existente se perdería en
 * el JOIN: va como pendiente.
 *
 * LOS MONTOS SALEN DEL SERVIDOR (`registro.calculado`), sin IVA, a 2 decimales. */

export type RenglonPvpedmod = {
  cve_sucursal: string;
  /** Modelo de 13 (SKU del NT = clave 13 + talla 2) o el SKU DIGIT% del servicio. */
  clave: string;
  talla: string;
  cantidad: number;
  /** Sin IVA, 2 decimales: el precio vivo IV00108 que cobró el servidor. */
  preciou: number | null;
  /** ID de la lista en el ERP (IV00108.PRCLEVEL). */
  cve_lp: string;
  /** Al levantar, todo está por surtir. */
  xsurtir: number;
  /** Piezas que se toman de la tienda (venta de mostrador). Nunca null. */
  cant_tienda: number;
  /** Piezas que se piden a ALM PT (venta de pedido): cantidad − cant_tienda. Nunca null. */
  cant_almpt: number;
  /** La partida del NT, "001"…: ver `numPartDe`. */
  num_part: string;
};

export type RenglonKitLog = {
  cve_sucursal: string;
  /** Modelo de 13 de la prenda que lleva el bordado. */
  clave: string;
  cantidad: number;
  cve_lp: string;
  preciou: number | null;
  total: number | null;
  /** Logo NUEVO de este mismo JSON (`pvcatlogotipos[].ref_logo`). */
  ref_logo: string | null;
  /** Logo EXISTENTE: su clave del NT (LN…/AC…), `pvPedKitLog.logo`. */
  logo: string | null;
  /** La LG00xx del tamaño (`pvPedKitLog.cve_logotipo`). */
  cve_logotipo: string | null;
  cve_posic: string | null;
  cve_linea: string | null;
  cve_sublinea: string | null;
  /** La partida de la prenda que lleva el bordado. */
  num_part: string;
  /** SP v4: 1 = `logo` es de otra sucursal y se recodifica (AvisoDeRecodificacion). */
  recodificar: 0 | 1;
  /** Sucursal dueña de `logo` cuando se recodifica; "" si no. */
  sucursal_logo: string;
  /** Opción B: contorno re-recortado del original (sólo si el suyo es malo). */
  contorno?: SegmentoNt[];
  /** pvPedKitLog.ruta: renglones del texto bordado («1», «12»…); "" en un logotipo. */
  ruta: string;
};

export type RenglonDigit = {
  cve_sucursal: string;
  /** La partida DIGITALIZACIO de pvpedmod que la cobra. */
  num_part: string;
  ref_logo: string | null;
  logo: string | null;
};

export type DatosPartidas = {
  pvpedmod: RenglonPvpedmod[];
  pvPedKitLog: RenglonKitLog[];
  pvpeddigit?: RenglonDigit[];
};

/** Existencia disponible por SKU del NT de 15 (`spu_ConsultaArticulo`,
 *  QTYONHND − ATYALLOC): `tienda` = almacén de la sucursal de consulta,
 *  `almacen` = ALM PT. null o ausente = no se conoce. */
export type ExistenciaDelSku = { tienda: number; almacen: number };
export type Existencias = (sku15: string) => ExistenciaDelSku | null | undefined;

/** ¿El renglón se surte sólo de ALM PT? Regla del ERP (spu_Pedidos_Ins_Upd:1381-1405,
 *  definición viva 2026-10-09): al final del guardado, toda partida con renglón
 *  en pvpedkitlog (logotipo, o texto bordado: va ahí como LG006A/LG007A,
 *  2026-12-30) o en pvpedcintas pasa su cant_tienda a cant_almpt.
 *  Las cintas de la plataforma son del pedido completo (`opciones.incluirCinta`),
 *  así que con cinta ningún renglón sale de tienda. */
export function soloDeAlmPt(conBordado: boolean, conCinta: boolean): boolean {
  return conBordado || conCinta;
}

/** Reparto tienda / ALM PT de un renglón (Diego, 2026-10-09: «lo que se toma de
 *  tienda y lo que se va a pedir al almacén PT»). En mostrador la cajera lo
 *  captura y el SP exige tienda ≤ existencia de la tienda (spu_Pedidos_Ins_Upd:585).
 *  Aquí también desde el 2026-12-30 (`deTienda`); sin elección se toma de tienda
 *  lo que alcance. El resto se pide a ALM PT. */
export function repartoTiendaAlmPt(
  cantidad: number,
  tiendaDisponible: number,
  soloAlmPt: boolean,
  deTienda?: number,
): { cant_tienda: number; cant_almpt: number } {
  if (soloAlmPt) return { cant_tienda: 0, cant_almpt: cantidad };
  const r = repartir(cantidad, deTienda, {
    tienda: tiendaDisponible,
    almacen: 0,
    descontinuada: false,
  });
  return { cant_tienda: r.tienda, cant_almpt: r.almacen };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
/** La sucursal del pedido, leída al armar (no al cargar el módulo). */
const SUC = () => sucursalDelEnvio();

/** Un logotipo del catálogo del que no se anotó la sucursal (borrador de antes
 *  del 2026-12-09): no se manda a ciegas a una sucursal real. */
export const MOTIVO_LOGOTIPO_SIN_SUCURSAL = (logo: string, sucursal: string) =>
  `No se sabe de qué sucursal es el logotipo ${logo} y el pedido queda en ${sucursal}: vuelve a elegir el logotipo en la prenda para confirmarlo`;

/** La partida de digitalización como la guarda el NT en pvpedmod: consultado
 *  en el ERP el 2026-10-08 (sólo SELECT, `SELECT clave, talla, COUNT(*) FROM
 *  pvpedmod WHERE clave LIKE 'DIGITALIZ%'`): «DIGITALIZACIO» + talla «N» en
 *  176 045 renglones (SKU DIGITALIZACION = clave 13 + talla); 3D y foto van
 *  «DIGITALIZAC3D»/«DIGITALIZAFOT» + «ST». Es la misma partición clave(13) +
 *  talla del resto de SKUs (spu_Pedidos_Ins_Upd.sql:244-245). */
export const PARTIDA_DIGIT = { clave: "DIGITALIZACIO", talla: "N", sku: "DIGITALIZACION" } as const;

/** POSICIÓN COMPLETA DEL ERP (lin 2 + sublin 2 + posc 2) desde lo que guardó
 *  la elección. Las posiciones clásicas de la plataforma (`POSICIONES_PREVIA`,
 *  bordado.ts) guardan sólo la clave corta («U4», «NX»): la misma clave corta
 *  existe en varias sublíneas (0803U4 bordado, 0801U4 texto, 0805U4 impreso),
 *  así que se busca en el catálogo REAL de ESA prenda (matriz-posiciones.json,
 *  por genérico) y, si queda más de una, la de la técnica (bordado = fuera de
 *  05/09, impreso = 05, vinil = 09). Sin candidato o con empate: null + motivo. */
/** UNA CLAVE COMPLETA DE OTRA PRENDA NO VIAJA (Diego, 2026-10-20: «las
 *  posiciones que se mandan hacia el NT no son las correctas»).
 *
 *  Evidencia: PB 10572 (14-oct) llevó a pvPedKitLog las claves de CAMISA
 *  (`08012C`, `08017F`, `0803O2`, `0803Q9`) en una bata, una playera, una
 *  gorra, un overol y una filipina; PB 10559/10566, las de la POLO (`080195`,
 *  `0803A0`, `0803B5`) en camisas y blusas. Las copiaba «Aplicar logotipo a
 *  todas las familias» antes de 77f8cd8, y nada en la cadena revisaba que la
 *  clave de 6 existiera para ESE modelo: `Usp_InsPedidoPv` la inserta tal cual
 *  (docs/erp/Usp_InsPedidoPv.vivo.sql:238,248-250). El NT sólo ofrece las de la
 *  clase y el tipo de la prenda (`Spu_RegionesPrendaPosic_Sel`, `pt.Id_Clase =
 *  @pClase AND pt.Id_TipoPrenda = @pIdTipoPrenda`).
 *
 *  Sólo se frena lo PROBADO: la copia local del catálogo (matriz-posiciones,
 *  por genérico) conoce esta prenda, la clave no está en su catálogo y sí es
 *  de otras. Si la copia no conoce la prenda, no se juzga aquí (el bridge la
 *  revisa contra el ERP vivo antes de escribir). */
export function claveDeOtraPrenda(
  completa: string,
  modelo: string,
): { motivo: string; tipo: TipoDePendiente } | null {
  const gen = genericoDeSku(modelo);
  const deEsta = POSICIONES.filter((x) => x.genericos.includes(gen));
  if (deEsta.length === 0) return null;
  const esta = (x: PosicionDelCatalogo) => clavePosicion(x) === completa;
  if (deEsta.some((x) => esta(x) && x.estatus !== 2)) return null;
  /* Es de ESTA prenda pero el ERP la tiene dada de baja: se dice así, no
   * «de otra prenda» (2026-10-28, 0803O9 en CAEJSMLB5502C). */
  const deBajaAqui = deEsta.find(esta);
  if (deBajaAqui)
    return {
      motivo: `La posición ${completa} (${deBajaAqui.descripcion.replace(/\s+/g, " ").trim().toLowerCase()}) está dada de baja en el ERP para ${modelo}: elige otra en el estudio de bordado`,
      tipo: "captura",
    };
  const deOtra = POSICIONES.find((x) => esta(x) && !x.genericos.includes(gen));
  if (!deOtra) return null;
  const que = deOtra
    ? ` (${deOtra.descripcion.replace(/\s+/g, " ").trim().toLowerCase()}, de otra prenda)`
    : "";
  return {
    motivo: `La posición ${completa}${que} no está dada de alta en el ERP para ${modelo}: vuelve a elegirla en el estudio de bordado`,
    tipo: "captura",
  };
}

export function posicionCompletaDe(
  posicion: string,
  modelo: string,
  tecnica: string,
):
  | { linea: string; sublinea: string; clave: string; confirmar?: string }
  | { motivo: string; tipo?: TipoDePendiente } {
  const p = posicion.trim().toUpperCase();
  const larga = POSICION.exec(p);
  if (larga) {
    const fuera = claveDeOtraPrenda(p, modelo);
    if (fuera) return fuera;
    return { linea: larga[1]!, sublinea: larga[2]!, clave: larga[3]! };
  }
  if (!/^[A-Z0-9Ñ]{2}$/u.test(p))
    return { motivo: `la posición «${posicion}» no es una clave del ERP (lin+sublin+posc)` };
  const gen = genericoDeSku(modelo);
  const delaPrenda = POSICIONES.filter(
    (x) => x.clave === p && x.genericos.includes(gen) && x.estatus !== 2,
  );
  const distintas = (xs: readonly PosicionDelCatalogo[]) => [
    ...new Map(xs.map((x) => [clavePosicion(x), x])).values(),
  ];
  const t = tecnica.toLowerCase();
  const subDeTecnica = /impres|dtf/.test(t) ? ["05"] : /vinil/.test(t) ? ["09"] : null;
  const deLaTecnica = (x: PosicionDelCatalogo) =>
    subDeTecnica ? subDeTecnica.includes(x.sublinea) : !["05", "09"].includes(x.sublinea);
  const cands = distintas(delaPrenda).filter(deLaTecnica);
  if (cands.length === 0) {
    /* LAS CLÁSICAS («98», «NX», «EX», «U4»…) son la clave representativa de un
     * ENCUADRE (Espalda, Pecho derecho, Manga…) tomada del catálogo plano
     * (POSICIONES_PREVIA, bordado.ts), no una posición de ESTA prenda: «98»
     * sólo existe en 0801/0805, «NX» en 0809/0801/0210 y «EX» en 0801/0805
     * (pvuPosicionPrenda, SELECT del 2026-10-08). Se traduce al encuadre que la
     * vendedora eligió, en el catálogo real de la prenda y de la técnica: la
     * más usada (num_usos), y en empate la de clave menor.
     *
     * SÓLO RESPALDO DE DATOS VIEJOS (Diego, 2026-10-08): desde ese día el
     * estudio ofrece sólo posiciones del ERP y guarda la clave completa; una
     * clave corta sólo llega en un pedido guardado antes. La traducción ya no
     * se aplica en silencio: viaja como sugerencia y el cierre la marca como
     * pendiente de captura («Confirma la posición: …»). */
    const previa = POSICIONES_PREVIA.find((x) => x.clave === p);
    if (previa) {
      const sub = subDeTecnica ?? ["01", "03"];
      const equivalentes = distintas(
        POSICIONES.filter(
          (x) =>
            x.genericos.includes(gen) &&
            x.estatus !== 2 &&
            sub.includes(x.sublinea) &&
            !/NO USAR|TEXTO|NOMBRE/i.test(x.descripcion) &&
            encuadreDe(x.descripcion).nombre === previa.nombre,
        ),
      ).sort(
        (x, y) =>
          (usosDeClave(y.sublinea + y.clave) ?? 0) - (usosDeClave(x.sublinea + x.clave) ?? 0) ||
          clavePosicion(x).localeCompare(clavePosicion(y)),
      );
      const c = equivalentes[0];
      if (c)
        return {
          linea: c.linea,
          sublinea: c.sublinea,
          clave: c.clave,
          confirmar:
            `Confirma la posición: ${enMostrador(previa.nombre)} se guardó con la clave de antes «${p}»; ` +
            `en esta prenda (${modelo}) con «${tecnica}» la del ERP es ${clavePosicion(c)} ` +
            `(${c.descripcion.replace(/\s+/g, " ").trim().toLowerCase()}). Vuelve a elegirla en «Personalizar logotipo»`,
        };
    }
    const nombre = previa ? `${enMostrador(previa.nombre)} (${p})` : p;
    return {
      motivo: `La posición ${nombre} no está dada de alta en el ERP para esta prenda (${modelo}) con la técnica «${tecnica}»: elige otra`,
      tipo: "captura",
    };
  }
  if (cands.length !== 1)
    return {
      motivo: `la posición ${p} de ${modelo} es ambigua en el catálogo del ERP (${cands.map(clavePosicion).join(", ")})`,
    };
  const c = cands[0]!;
  return { linea: c.linea, sublinea: c.sublinea, clave: c.clave };
}

export function seccionPartidas(
  entrada: EntradaPedidoPv,
  existencia?: Existencias,
): Seccion<DatosPartidas> {
  const { registro } = entrada;
  const claves = entrada.claves ?? {};
  const sol = registro.solicitud;
  const m = registro.calculado.montos;
  /* PEDIDO FAST (Diego, 2026-11-24): el NT no tiene renglón de Fast; el
   * recargo SuperFast (pvPrecioSF, sin IVA) va DENTRO del precio unitario de
   * cada bordado de logotipo (+34.48) y de la digitalización (+43.10), como
   * `spu_Pedidos_Precios_Logos_SuperFast` / `spu_Pedidos_ObtenerListaPreciosSF`
   * y como lo guardó el NT en sus pedidos 'S' (LG001A MENUDEO 73.27 = 38.79 +
   * 34.48; DIGITALIZACIO 181.03 = 137.93 + 43.10; SELECT 2026-11-24). Textos,
   * cintas, prendas y recodificaciones, sin recargo. Es el mismo monto que
   * `cargoFastDelPedido` suma al subtotal del servidor. */
  const fast = partidasDelServidor(sol.partidas).some((p) => p.express);
  const recargoLogo = fast && sol.opciones.incluirLogo ? RECARGO_FAST_LOGOTIPO : 0;
  const recargoDigit = fast ? RECARGO_FAST_DIGITALIZACION : 0;
  let fastEnKit = 0;
  /* Desde el 2026-10-09 Usp_InsPedidoPv inserta pvpedmod y pvPedKitLog
   * (definición viva; antes esas secciones estaban comentadas). */
  const pendientes: Pendiente[] = [];
  const falta = (campo: string, motivo: string, tipo: TipoDePendiente = "plataforma") => {
    if (!pendientes.some((x) => x.campo === campo && x.motivo === motivo))
      pendientes.push({ campo, motivo, tipo });
  };
  /* Logo NUEVO de este JSON → `ref_logo` (la misma que pone `logotipos.ts` en
   * `pvcatlogotipos[].ref_logo`); existente → su clave del NT en `logo`. */
  const ligaDe = (
    b: Parameters<typeof llaveDeLogo>[0] & {
      recodificar?:
        | {
            deSucursal: string;
            cveLogo: string;
            claveExistente?: string | null | undefined;
            claveExistenteEn?: string | null | undefined;
            contorno?: SegmentoNt[] | undefined;
            deCompra?: unknown;
            porCambio?: unknown;
          }
        | null
        | undefined;
      logoDeSucursal?: { clave: string; sucursal: string } | null | undefined;
    },
    /** `false`: la digitalización suelta, que no anota sucursal. */
    juzgarSucursal = true,
  ) => {
    const llave = llaveDeLogo(b);
    /* Recodificación (recodificacion.ts): si la sucursal ya tiene su copia
     * (`claveExistente`) se usa ésa y no se recodifica; si no, viaja el
     * original con la marca y el SP v4 llama Spu_SolLogGeneraRecodificacion. */
    /* La marca de Comprar otra vez (deCompra) sólo fija la medida: viaja el
     * mismo LN… sin pedir recodificación al SP (2026-11-12). */
    const rec =
      !b.arteDelCliente && b.recodificar && !(b.recodificar.deCompra && !b.recodificar.porCambio)
        ? b.recodificar
        : null;
    /* SE DERIVA AQUÍ, CON LA SUCURSAL DEL PEDIDO DE HOY (2026-12-09,
     * `recodificacionAlArmar`): la marca se puso al elegir el logotipo y la
     * sucursal pudo cambiar después. La de «por cambio» nace en esta sucursal
     * y sigue como estaba. */
    /* LOGOTIPO DEL CATÁLOGO SIN MARCA DE RECODIFICAR (2026-12-09): se eligió
     * cuando era «de esta sucursal» (`logoDeSucursal`), o viene de «Comprar
     * otra vez» (`deCompra`, que dice en qué sucursal se compró). Si el pedido
     * de hoy queda en OTRA sucursal, se recodifica desde la suya; si es la
     * misma, viaja su clave. Sin el dato (borrador viejo) no se sabe: fuera de
     * PRUEBAS no se manda a ciegas, se pide volver a elegirlo. */
    const suyo = b.logo?.trim() || "";
    const dueña =
      rec || b.arteDelCliente || !suyo || claves[llave]
        ? null
        : b.recodificar?.deCompra && !b.recodificar.porCambio
          ? b.recodificar.deSucursal.trim().toUpperCase() || ""
          : b.logoDeSucursal && b.logoDeSucursal.clave.trim().toUpperCase() === suyo.toUpperCase()
            ? b.logoDeSucursal.sucursal.trim().toUpperCase()
            : "";
    const deOtra =
      dueña && dueña !== SUC().trim().toUpperCase()
        ? recodificacionAlArmar({ deSucursal: dueña, cveLogo: suyo }, SUC())
        : null;
    /* SIN EL DATO NO SE FRENA AQUÍ: viaja su clave tal cual, como siempre. No
     * todos los caminos que ponen un logotipo anotan su sucursal, y frenar
     * aquí dejaría sin salida un pedido bueno. El candado es del bridge, que
     * pregunta al ERP ANTES de cobrar si ese logotipo es de la sucursal del
     * pedido (`logotiposFueraDeSucursal`, 422 «vuelve a elegirlo»). */
    void juzgarSucursal;
    if (deOtra?.recodificar)
      return {
        llave,
        logo: deOtra.clave,
        ref_logo: null,
        recodificar: 1 as const,
        sucursal_logo: deOtra.deSucursal,
        contorno: undefined,
      };
    const hoy = rec && !rec.porCambio ? recodificacionAlArmar(rec, SUC()) : null;
    const existente = hoy
      ? hoy.recodificar
        ? null
        : hoy.clave || null
      : rec?.claveExistente?.trim() || null;
    const clave =
      claves[llave] ??
      existente ??
      (b.arteDelCliente ? null : rec?.cveLogo.trim() || b.logo || null);
    const ref = !clave && b.arteDelCliente ? refLogoDe(llave) : null;
    const recodificar: 0 | 1 = rec && !existente && !claves[llave] ? 1 : 0;
    return {
      llave,
      logo: clave,
      ref_logo: ref,
      recodificar,
      /* La «por cambio» nace en la sucursal del pedido DE HOY (2026-12-15): la
       * marca guardó la del momento en que se cambió el hilo o el tamaño y la
       * sucursal pudo cambiar después; con la vieja el bridge buscaba el
       * original donde no está. */
      sucursal_logo: recodificar
        ? (hoy?.deSucursal ??
          (rec!.porCambio ? SUC().trim().toUpperCase() : rec!.deSucursal.trim().toUpperCase()))
        : "",
      contorno: recodificar && (rec?.contorno?.length ?? 0) >= 3 ? rec!.contorno : undefined,
    };
  };

  /* ── LA PARTIDA DEL NT (num_part) ─────────────────────────────────────
   * En el NT la partida agrupa las tallas del MISMO modelo, MISMO precio y
   * misma lista; una talla extendida con otro precio es otra partida, y los
   * bordados llevan la partida de su prenda (pvpedmod / pvPedKitLog de
   * N- 110526, NORTE). "001", "002"… en orden de aparición. */
  const partidasDelNt = new Map<string, string>();
  const numPartDe = (llave: string): string => {
    let n = partidasDelNt.get(llave);
    if (!n) {
      n = String(partidasDelNt.size + 1).padStart(3, "0");
      partidasDelNt.set(llave, n);
    }
    return n;
  };
  /* GRUPOS DE PIEZAS (2026-12-09): la misma SKU repetida en una partida son
   * grupos con otra personalización; cada una va en su `num_part`
   * (`sufijosDeSubpartida`). Sin SKU repetida el sufijo es "": nada cambia. */
  /* MANGA POR GRUPO (comentario 17, 2026-12-21): dos grupos de la misma SKU
   * que sólo difieren en la manga tampoco comparten `num_part`
   * (`variantesDeManga`: "" si la SKU no viaja con mangas distintas, así que
   * un pedido sin manga por grupo conserva sus sufijos byte a byte). */
  const renDe = (rc: { partidaOrdinal: number; renglonOrdinal: number }) =>
    sol.partidas[rc.partidaOrdinal - 1]?.renglones[rc.renglonOrdinal - 1];
  const conManga = registro.calculado.renglones.map((rc) => ({
    partidaOrdinal: rc.partidaOrdinal,
    sku: rc.sku,
    manga: renDe(rc)?.manga ?? "Original",
    recorte: renDe(rc)?.recorte ?? false,
  }));
  const varianteDe = variantesDeManga(conManga);
  const subpartida = sufijosDeSubpartida(
    registro.calculado.renglones,
    (rc) => renDe(rc)?.bordados ?? [],
    (rc) => {
      const i = registro.calculado.renglones.indexOf(rc);
      return i >= 0 ? varianteDe(conManga[i]!) : "";
    },
  );
  /* COMBINACIONES DE HILO (comentario 8, 2026-12-21): dos TALLAS de la misma
   * partida con combinaciones distintas del mismo logotipo tampoco comparten
   * `num_part` (el kit del NT es de la partida, sin talla: juntas, las dos
   * claves de logotipo quedarían en todas sus piezas). "" cuando la partida
   * no lleva ninguna combinación con id: un pedido de antes no cambia. */
  const combinacionesDe = (rc: { partidaOrdinal: number; renglonOrdinal: number }) =>
    (renDe(rc)?.bordados ?? [])
      .filter((b) => b.combinacionId)
      .map((b) => `${b.posicion}=${b.combinacionId}`)
      .sort()
      .join(",");
  const conCombinacion = new Set(
    registro.calculado.renglones.filter((rc) => combinacionesDe(rc)).map((rc) => rc.partidaOrdinal),
  );
  const sufijoDeCombinacion = (rc: { partidaOrdinal: number; renglonOrdinal: number }) =>
    conCombinacion.has(rc.partidaOrdinal) ? `|c:${combinacionesDe(rc)}` : "";
  const llaveBase = (rc: (typeof registro.calculado.renglones)[number]) =>
    `${rc.modelo}|${r2(rc.precioUnitario)}|${listaDelErp(rc.lista)}${subpartida(rc)}${sufijoDeCombinacion(rc)}`;
  /* EL MISMO MODELO EN DOS PARTIDAS DEL CARRITO CON OTROS BORDADOS (2026-12-21,
   * C47): mismo modelo, precio y lista caían en el mismo `num_part`, y el kit
   * del NT es de la partida: los logotipos de las dos quedaban en TODAS sus
   * piezas (y desde C47 el bridge lo rechaza: «trae dos»). Se compara QUÉ va
   * en cada posición (posición · logotipo o texto) por partida DEL CARRITO,
   * no por talla: las tallas de una misma partida siguen juntas aunque su aro
   * o su medida cambien. Si las partidas que comparten llave llevan lo mismo
   * —el caso de siempre— la llave no cambia: un pedido sin esto sale byte a
   * byte igual. */
  const firmaDePartida = new Map<number, string>();
  for (const rc of registro.calculado.renglones) {
    const ya = firmaDePartida.get(rc.partidaOrdinal);
    const propias = (renDe(rc)?.bordados ?? []).map(
      (b) => `${b.posicion}|${b.modo}|${b.logo}|${b.texto?.texto ?? ""}`,
    );
    const todas = new Set([...(ya ? (JSON.parse(ya) as string[]) : []), ...propias]);
    firmaDePartida.set(rc.partidaOrdinal, JSON.stringify([...todas].sort()));
  }
  const firmasPorLlave = new Map<string, Set<string>>();
  for (const rc of registro.calculado.renglones) {
    const k = llaveBase(rc);
    const s = firmasPorLlave.get(k) ?? new Set<string>();
    s.add(firmaDePartida.get(rc.partidaOrdinal) ?? "");
    firmasPorLlave.set(k, s);
  }
  const llavePartida = (rc: (typeof registro.calculado.renglones)[number]) => {
    const k = llaveBase(rc);
    return (firmasPorLlave.get(k)?.size ?? 0) > 1
      ? `${k}|b:${firmaDePartida.get(rc.partidaOrdinal) ?? ""}`
      : k;
  };

  /* ── pvpedmod: un renglón por talla ─────────────────────────────────── */
  const pvpedmod: RenglonPvpedmod[] = [];
  let sinExistencia = 0;
  /* La existencia de tienda se consume entre renglones del mismo SKU. */
  const tiendaUsada = new Map<string, number>();
  const pideDeMas: string[] = [];
  const sinComprobar: string[] = [];
  const yaNoAlcanza: string[] = [];
  for (const rc of registro.calculado.renglones) {
    if (!skuDelNt(rc.modelo, rc.sku, rc.talla))
      falta("pvpedmod.clave", `«${rc.sku}» no tiene la forma clave(13)+talla(2) del NT`);
    if (!PRENDAS.some((x) => x.sku === rc.modelo))
      falta("pvpedmod.clave", `el modelo ${rc.modelo} no está en el catálogo oficial`);
    if (!Number.isInteger(rc.cantidad) || rc.cantidad <= 0)
      falta("pvpedmod.cantidad", `cantidad no entera en ${rc.sku}: ${rc.cantidad}`);
    const sku15 = `${rc.modelo}${rc.talla}`;
    const ex = existencia?.(sku15);
    const ren = sol.partidas[rc.partidaOrdinal - 1]?.renglones[rc.renglonOrdinal - 1];
    /* Logotipo O texto: los dos dejan renglón en pvpedkitlog. */
    const conBordado = sol.opciones.incluirLogo && (ren?.bordados ?? []).length > 0;
    const soloAlmPt = soloDeAlmPt(conBordado, sol.opciones.incluirCinta);
    const elegida = soloAlmPt ? undefined : ren?.deTienda;
    /* NUNCA NULL (Diego, 2026-10-13: cant_tienda es la venta de mostrador y
     * cant_almpt la de pedido). Sin existencia conocida, todo se pide a ALM PT:
     * la plataforma levanta pedidos, y prometer piezas de tienda que nadie
     * contó sería falso. En el ERP, 0 de los últimos 5 000 renglones traen null. */
    let reparto: { cant_tienda: number; cant_almpt: number } = {
      cant_tienda: 0,
      cant_almpt: rc.cantidad,
    };
    if (ex == null) {
      sinExistencia += 1;
      /* La elección se hizo con la existencia a la vista: si ahora el ERP no
       * contesta, se respeta en vez de cambiarla en silencio. */
      if (elegida) {
        const r = repartir(rc.cantidad, elegida, null);
        reparto = { cant_tienda: r.tienda, cant_almpt: r.almacen };
        sinComprobar.push(`${sku15} (${r.tienda})`);
      }
    } else {
      const usada = tiendaUsada.get(sku15) ?? 0;
      const r = repartoTiendaAlmPt(rc.cantidad, ex.tienda - usada, soloAlmPt, elegida);
      if (elegida != null && r.cant_tienda < Math.min(elegida, rc.cantidad))
        yaNoAlcanza.push(`${sku15} (${r.cant_tienda} de ${elegida})`);
      tiendaUsada.set(sku15, usada + r.cant_tienda);
      if (r.cant_almpt > Math.max(0, ex.almacen))
        pideDeMas.push(`${sku15} (${r.cant_almpt} de ${Math.max(0, ex.almacen)})`);
      reparto = r;
    }
    pvpedmod.push({
      cve_sucursal: SUC(),
      clave: rc.modelo,
      talla: rc.talla,
      cantidad: rc.cantidad,
      preciou: r2(rc.precioUnitario),
      cve_lp: listaDelErp(rc.lista),
      xsurtir: rc.cantidad,
      ...reparto,
      num_part: numPartDe(llavePartida(rc)),
    });
  }
  if (sinExistencia > 0)
    falta(
      "pvpedmod.cant_tienda",
      `no se conoce la existencia de tienda y ALM PT de ${sinExistencia} renglón(es) (spu_ConsultaArticulo): se mandan completos a ALM PT (cant_tienda 0), salvo lo elegido de tienda`,
      "erp",
    );
  if (sinComprobar.length > 0)
    falta(
      "pvpedmod.cant_tienda",
      `el ERP no contestó la existencia: estas piezas van de tienda como se eligió, sin volver a comprobarlas: ${sinComprobar.join(", ")}`,
      "erp",
    );
  if (yaNoAlcanza.length > 0)
    falta(
      "pvpedmod.cant_tienda",
      `la tienda ya no tiene todas las piezas que se eligieron; lo que falta se pide a ALM PT: ${yaNoAlcanza.join(", ")}`,
      "erp",
    );
  if (pideDeMas.length > 0)
    falta(
      "pvpedmod.cant_almpt",
      `se piden a ALM PT más piezas de las que tiene: ${pideDeMas.join(", ")}. En mostrador el excedente va a producción (cant_aprod), que Usp_InsPedidoPv deja en 0`,
      "sistemas",
    );
  const sumaPrendas = r2(pvpedmod.reduce((a, x) => a + x.cantidad * (x.preciou ?? 0), 0));
  if (Math.abs(sumaPrendas - m.subtotalPrendas) > 0.01)
    falta(
      "pvpedmod.preciou",
      `Σ cantidad × preciou (${sumaPrendas}) no es el subtotal de prendas del servidor (${m.subtotalPrendas})`,
    );

  /* ── pvPedKitLog: un renglón por partida y bordado ───────────────────── */
  type Grupo = RenglonKitLog & { precios: Set<number> };
  const grupos = new Map<string, Grupo>();
  /* TEXTO BORDADO · su cobro es un renglón de pvPedKitLog como en el NT
   * (spu_Pedidos_Ins_Upd :1310-1326: logo = Clave, cve_logotipo = Tamanio,
   * ruta = Texto). Filas reales (pvpedkitlog, 2026-10-21; N- 110656 NORTE):
   * logo = cve_logotipo = LG006A «1 BORDADO TEXTO» o LG007A «2 BORDADO TEXTO
   * 1 Y TEXTO 2», posición y línea/sublínea de la posición, y `ruta` = los
   * renglones de pvpednombre que cubre («1», «2», «3», «12», «13», «23»).
   * El texto mismo viaja en pvpednombre (textos-entrega.ts). */
  const textoAlKit = (
    rc: (typeof registro.calculado.renglones)[number],
    par: (typeof sol.partidas)[number] | undefined,
    posicion: string,
    texto: string,
    precioServidor: number | undefined,
    asignado: AsignacionDeTexto | null = null,
  ) => {
    /* La regla ÚNICA del cobro (texto-bordado.ts `cuantosTextosDeRuta` →
     * textos-bordados.ts `articuloDeRuta`), la misma de calculo.ts y del NT.
     * Con reparto (texto-reparto.ts, R9): la clave ELEGIDA y su ruta. */
    const ruta = asignado ? asignado.ruta : rutaDelTexto(texto);
    const cuantos: CuantosTextos = asignado
      ? renglonesDeClave(asignado.clave)
      : cuantosTextosDeRuta(ruta, posicion);
    const tamanio = cuantos === 2 ? SKU_TEXTO_2 : SKU_TEXTO_1;
    if (ruta.length > 2) falta("pvPedKitLog.ruta", HUECO_RUTA_123, "sistemas");
    const pos = posicionCompletaDe(posicion, rc.modelo, "Bordado");
    const partes = "motivo" in pos ? null : pos;
    if ("motivo" in pos) falta("pvPedKitLog.cve_posic", pos.motivo, pos.tipo);
    else if (pos.confirmar) falta("pvPedKitLog.cve_posic", pos.confirmar, "captura");
    const listaKit = listaDelErp(par?.listaBordado ?? rc.lista);
    const precio = precioServidor == null ? null : r2(precioServidor);
    if (precio == null)
      falta(
        "pvPedKitLog.preciou",
        `el servidor no guardó precio para el texto en ${posicion} (partida ${rc.partidaOrdinal})`,
      );
    else {
      const iv = precioTexto(cuantos, (par?.listaBordado ?? rc.lista) as Lista);
      if (iv != null && Math.abs(iv - precio) > 0.005)
        falta(
          "pvPedKitLog.preciou",
          `el precio del texto del servidor (${precio}) no es el de ${tamanio} en ${listaKit} (${iv})`,
        );
    }
    const num_part = numPartDe(llavePartida(rc));
    const id = [num_part, rc.modelo, posicion, tamanio, listaKit, "TEXTO", ruta].join("|");
    const g = grupos.get(id);
    if (g) {
      g.cantidad += rc.cantidad;
      if (precio != null) g.precios.add(precio);
      return;
    }
    grupos.set(id, {
      cve_sucursal: SUC(),
      clave: rc.modelo,
      cantidad: rc.cantidad,
      cve_lp: listaKit,
      preciou: precio,
      total: null,
      ref_logo: null,
      logo: tamanio,
      cve_logotipo: tamanio,
      cve_posic: partes ? partes.clave : null,
      cve_linea: partes ? partes.linea : null,
      cve_sublinea: partes ? partes.sublinea : null,
      num_part,
      recodificar: 0,
      sucursal_logo: "",
      ruta,
      precios: new Set(precio == null ? [] : [precio]),
    });
  };
  for (const rc of registro.calculado.renglones) {
    const par = sol.partidas[rc.partidaOrdinal - 1];
    const ren = par?.renglones[rc.renglonOrdinal - 1];
    const prendaT = textosDeLaPrenda(ren?.bordados ?? [], (p) => cuantosTextosDeClave(p) === 2);
    for (const b of ren?.bordados ?? []) {
      const delServidor = rc.bordados?.find((x) => x.posicion === b.posicion);
      if (b.modo !== "imagen") {
        if (b.modo === "texto" && b.texto.texto.trim() !== "") {
          const asignado = prendaT.modo === "reparto" ? prendaT.rutaDe(b.posicion) : null;
          /* Sin lugar en el reparto (excede 3 renglones): su motivo ya va en
           * pvpednombre (textos-entrega.ts); no se cobra a escondidas. */
          if (prendaT.modo !== "reparto" || asignado)
            textoAlKit(rc, par, b.posicion, b.texto.texto, delServidor?.precioUnitario, asignado);
        }
        continue;
      }
      /* La clave del kit con el escalón COBRADO (la medida con la regla del NT,
       * `escalonCobrado`), el mismo que puso el precio en el servidor y el
       * que lleva el alta: si no, IV00108 no cuadra y el bridge lo rechaza. */
      const cobrado = escalonCobrado({ ...b, arte: b.medidaCm ?? null });
      const tamanio = claveLgDelBordado(b.tipo, cobrado);
      if (!tamanio)
        falta("pvPedKitLog.cve_logotipo", `sin clave LG00xx única para ${b.tipo} ${cobrado}`);
      const pos = posicionCompletaDe(b.posicion, rc.modelo, b.tipo);
      const partes = "motivo" in pos ? null : pos;
      if ("motivo" in pos) falta("pvPedKitLog.cve_posic", pos.motivo, pos.tipo);
      else if (pos.confirmar) falta("pvPedKitLog.cve_posic", pos.confirmar, "captura");
      const listaKit = listaDelErp(par?.listaBordado ?? rc.lista);
      const precio = delServidor ? r2(delServidor.precioUnitario) : null;
      if (precio == null)
        falta(
          "pvPedKitLog.preciou",
          `el servidor no guardó precio para el bordado en ${b.posicion} (partida ${rc.partidaOrdinal})`,
        );
      if (precio != null && tamanio) {
        const iv = precioDeLogotipoEnErp(tamanio, listaKit);
        if (iv == null)
          falta(
            "pvPedKitLog.preciou",
            `${tamanio} no tiene precio en IV00108 para la lista ${listaKit}`,
          );
        else if (Math.abs(iv - precio) > 0.005)
          falta(
            "pvPedKitLog.preciou",
            `el precio del servidor (${precio}) no es el de IV00108 para ${tamanio} en ${listaKit} (${iv})`,
          );
      }
      const liga = ligaDe(b);
      if (!liga.logo && !liga.ref_logo)
        falta(
          "pvPedKitLog.ref_logo",
          `el logotipo «${b.logoNombre || liga.llave}» no tiene clave ni ref de alta`,
        );
      /* Logotipo existente: viaja en Pedlogos.logo y el SP lo toma desde el
       * 2026-10-12 (LEFT JOIN + COALESCE, docs/erp/Usp_InsPedidoPv.vivo.sql). */
      /* Un renglón por PARTIDA DEL NT y bordado: dos tallas de distinto
       * precio son dos partidas, y cada una lleva su renglón de kit. */
      const num_part = numPartDe(llavePartida(rc));
      const id = [num_part, rc.modelo, b.posicion, tamanio, listaKit, liga.llave].join("|");
      /* El precio que viaja: lista (ya comparada con IV00108) + recargo Fast. */
      const precioKit = precio == null ? null : r2(precio + recargoLogo);
      if (precioKit != null) fastEnKit += rc.cantidad * recargoLogo;
      const g = grupos.get(id);
      if (g) {
        g.cantidad += rc.cantidad;
        if (precioKit != null) g.precios.add(precioKit);
        continue;
      }
      grupos.set(id, {
        cve_sucursal: SUC(),
        clave: rc.modelo,
        cantidad: rc.cantidad,
        cve_lp: listaKit,
        preciou: precioKit,
        total: null,
        ref_logo: liga.ref_logo,
        logo: liga.logo,
        cve_logotipo: tamanio,
        cve_posic: partes ? partes.clave : null,
        cve_linea: partes ? partes.linea : null,
        cve_sublinea: partes ? partes.sublinea : null,
        num_part,
        recodificar: liga.recodificar,
        sucursal_logo: liga.sucursal_logo,
        ...(liga.contorno ? { contorno: liga.contorno } : {}),
        ruta: "",
        precios: new Set(precioKit == null ? [] : [precioKit]),
      });
    }
  }
  const pvPedKitLog: RenglonKitLog[] = [...grupos.values()].map(({ precios, ...k }) => {
    if (precios.size > 1) {
      falta(
        "pvPedKitLog.preciou",
        `el bordado en ${k.cve_linea}${k.cve_sublinea}${k.cve_posic} de ${k.clave} tiene precios distintos entre tallas (${[...precios].join(", ")})`,
      );
      return { ...k, preciou: null, total: null };
    }
    return { ...k, total: k.preciou == null ? null : r2(k.cantidad * k.preciou) };
  });
  if (sol.opciones.incluirLogo) {
    const sumaKit = r2(pvPedKitLog.reduce((a, k) => a + (k.total ?? 0), 0));
    const esperado = r2(m.subtotalBordados + fastEnKit);
    if (Math.abs(sumaKit - esperado) > 0.01)
      falta(
        "pvPedKitLog.total",
        `Σ totales del kit (${sumaKit}) no es el subtotal de bordados del servidor (${r2(m.subtotalBordados)})${fastEnKit ? ` + Fast (${r2(fastEnKit)})` : ""}`,
      );
  }

  /* ── Digitalización: servicio en pvpedmod (cant_almpt 0) + pvpeddigit ── */
  const pvpeddigit: RenglonDigit[] = [];
  /* + la digitalización como producto (Diego, 2026-11-04): misma partida
   * DIGITALIZACIO; la pendiente no lleva pvpeddigit (no hay logotipo). */
  const digitales = digitalizacionesDe(
    partidasConBordado(partidasDelServidor(sol.partidas), sol.opciones.incluirLogo),
    "MENUDEO",
    sueltasDelServidor(sol.digitalizaciones),
  );
  const sueltaDe = (partida: string | undefined) =>
    partida?.startsWith("suelta:")
      ? sol.digitalizaciones?.find((x) => `suelta:${x.id}` === partida)
      : undefined;
  const precioDigit = (lista: string) =>
    SKUS_DIGIT.find((s) => s.sku === PARTIDA_DIGIT.sku)?.precios.find((p) => p.lista === lista)
      ?.precio ?? null;
  /* UNA SOLA PARTIDA DE DIGITALIZACIÓN (Sistemas, 2026-10-23). El NT registra
   * N logos por digitalizar como UN renglón DIGITALIZACIO en pvpedmod con
   * cantidad = N, y pvpeddigit lista cada logo (pvpeddigit no tiene num_part:
   * sus columnas son cve_sucursal, serie, folio, logo). SELECT del 2026-10-23
   * sobre los pedidos más recientes con ≥2 renglones en pvpeddigit: VR 6490
   * (2 logos → 1 renglón, cantidad 2), YO 7021 (3 → 1, 3), PC 3428 (4 → 1, 4),
   * NL 19981, Q- 77540, NA 41220, SN 22120, MO 60666: 8 de 8 igual.
   * Otra lista o precio sería otra partida (misma regla que las prendas). */
  const partidaDigit = new Map<string, RenglonPvpedmod>();
  const sumarDigit = (lista: string, iv: number | null): string => {
    const llave = `DIGIT|${lista}|${iv ?? ""}`;
    const ya = partidaDigit.get(llave);
    if (ya) {
      ya.cantidad += 1;
      ya.xsurtir += 1;
      ya.cant_tienda += 1;
      return ya.num_part;
    }
    const ren: RenglonPvpedmod = {
      cve_sucursal: SUC(),
      clave: PARTIDA_DIGIT.clave,
      talla: PARTIDA_DIGIT.talla,
      cantidad: 1,
      preciou: iv ?? null,
      cve_lp: lista,
      xsurtir: 1,
      /* El servicio se cobra en mostrador: así lo guarda el ERP en 113 831 de
       * sus partidas DIGITALIZACIO (cant_tienda = cantidad, cant_almpt 0; 2026-10-13). */
      cant_tienda: 1,
      cant_almpt: 0,
      num_part: numPartDe(llave),
    };
    partidaDigit.set(llave, ren);
    pvpedmod.push(ren);
    return ren.num_part;
  };
  for (const d of digitales) {
    const donde = d.donde[0];
    const par = sol.partidas.find((p) => p.id === donde?.partida);
    const b = par?.renglones.flatMap((r) => r.bordados).find((x) => x.posicion === donde?.posicion);
    const suelta = sueltaDe(donde?.partida);
    const lista = listaDelErp(suelta?.lista ?? par?.listaBordado ?? par?.lista ?? "MENUDEO");
    if (/3D|FOTO/i.test(d.tecnica))
      falta(
        "pvpedmod.clave",
        `la digitalización de ${d.tecnica} va con otro SKU DIGIT% (DIGITALIZAC3DST/DIGITALIZAFOTST)`,
      );
    const iv = precioDigit(lista);
    if (iv == null || iv === 0)
      falta("pvpedmod.preciou", `DIGITALIZACION no tiene precio en IV00108 para la lista ${lista}`);
    else if (d.monto != null && Math.abs(iv - d.monto) > 0.005)
      falta(
        "pvpedmod.preciou",
        `la digitalización cobrada (${d.monto}) no es DIGITALIZACION en ${lista} (${iv})`,
      );
    const numPartDigit = sumarDigit(lista, iv == null ? null : r2(iv + recargoDigit));
    if (suelta?.modo === "pendiente") continue;
    const liga = b
      ? ligaDe(b)
      : suelta?.logo
        ? ligaDe(
            {
              ...suelta.logo,
              modo: "imagen",
              tamano: suelta.tamano,
              tipo: suelta.tecnica,
              ...(suelta.medidaCm ? { medidaCm: suelta.medidaCm } : {}),
            },
            false,
          )
        : { logo: d.logo || null, ref_logo: null };
    if (!liga.logo && !liga.ref_logo)
      falta(
        "pvpeddigit.ref_logo",
        `la digitalización de «${d.logoNombre}» no se liga a un logotipo`,
      );
    pvpeddigit.push({
      cve_sucursal: SUC(),
      num_part: numPartDigit,
      ref_logo: liga.ref_logo,
      logo: liga.logo,
    });
  }

  /* ── Recodificación de otra sucursal: GRATIS SIEMPRE (Diego, 2026-11-24;
   *    sustituye el cobro como digitalización del 2026-10-16). No viaja
   *    partida DIGITALIZACIO ni pvpeddigit: la recodificación la pide el kit
   *    (`recodificar` 1 + `sucursal_logo`, SP v4 → Spu_SolLogGeneraRecodificacion)
   *    y el NT nunca la trata como cobrable (digitalizacion.md regla 10). */

  return {
    datos: { pvpedmod, pvPedKitLog, ...(pvpeddigit.length > 0 ? { pvpeddigit } : {}) },
    pendientes,
  };
}
