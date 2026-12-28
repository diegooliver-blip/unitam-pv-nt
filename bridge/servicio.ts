import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  ArticuloDelErp,
  ClienteDelErp,
  FichaClienteDelErp,
  FamiliaDelErp,
  PosicionesDelErp,
  ProductoDelErp,
  ReglaDeMangas,
  SaludDelErp,
  SucursalDelErp,
  TipoPrendaDelErp,
  TipoPrendaDeSku,
  VistaDelErp,
  respuesta,
} from "@/lib/erp/contrato-bridge";
import {
  POSICIONES_BORDADO3D_POR_OMISION,
  POSICIONES_GIRADO_POR_OMISION,
  POSICIONES_ID_TIPO_LOGO_POR_OMISION,
  POSICIONES_TIPO_MEDIANO_POR_OMISION,
  SUCURSAL_DE_CONSULTA,
  VISTAS_BORDADO3D_POR_OMISION,
  VISTAS_GIRADO_POR_OMISION,
} from "@/lib/erp/hardcodes";
import {
  adaptarArticulo,
  adaptarCliente,
  adaptarClienteSel,
  adaptarDomicilio,
  adaptarFichaCliente,
  adaptarFamilia,
  adaptarPosiciones,
  adaptarProducto,
  adaptarReglaDeMangas,
  adaptarSucursales,
  adaptarTipoPrenda,
  adaptarVista,
  LARGO_SKU_PADRE,
  tablaCon,
  tipoPrendaDeSku,
} from "./adaptadores";
import { timingSafeEqual } from "node:crypto";
import { registrarSecreto, sanearMensaje } from "./config";
import { ErrorDeGuarda, ErrorDeParametro, ErrorDeRed, type Ejecutor } from "./sql";
import { TamanoLogoDelErp } from "@/lib/erp/contrato-bridge";
import { adaptarTamanoLogo, adaptarPosicionAgregada } from "./adaptadores";
import { PosicionAgregadaDelErp, LogotipoDelCliente } from "@/lib/erp/contrato-bridge";
import { adaptarLogotipos } from "./adaptadores";
import { UsoDeLogotipo } from "@/lib/erp/contrato-bridge";
import { adaptarUsoDeLogotipos } from "@/lib/erp/historial-de-logotipos";
import { consultorCatalogo, type Consultor } from "./consultar-catalogo";
import {
  iniciarSesion,
  MAX_CONTRASENA_TECLEADA,
  MAX_USUARIO,
  spConSucursalReal,
  vendedoresDe,
} from "./sesion";
import {
  SQL_CLIENTE_LKP_POR_CLAVE,
  SQL_CLIENTES_CONTIENE,
  SQL_CLIENTES_PREFIJO,
  SQL_DOMICILIOS_DEL_CLIENTE,
  escaparLikeCliente,
} from "./clientes-rapido";
import { Circuito, Metricas, ejecutorResiliente } from "./resiliencia";
import {
  CompraAnterior,
  PedidoDelErp,
  PedidoEnLista,
  PrendaCompradaDelErp,
  VentasAcumuladasDelCliente,
} from "@/lib/erp/contrato-bridge";
import { USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";
import {
  adaptarListaDePedidos,
  adaptarPedido,
  adaptarPrendasCompradas,
  adaptarSeries,
  resumirPedido,
  SQL_PRENDAS_DEL_CLIENTE,
} from "./historial";
import { adaptarHilosDeTexto, SQL_HILOS_DE_TEXTO_DEL_CLIENTE } from "./hilos-de-texto-del-cliente";
import {
  ALCANCE_DE_LA_RAMA,
  armarVentasAcumuladas,
  leerClienteParaVentas,
  ramaDeVentas,
  SQL_RAMA_DE_VENTAS,
  SQL_VENTAS_POR_RAMA,
} from "./ventas-del-cliente";
import { HiloDeTextoDelCliente } from "@/lib/erp/contrato-bridge";
import { leerHojaRpt } from "./hoja-rpt-lectura";
import { armarHojaRpt, HojaDelPedidoRpt } from "@/lib/erp/hoja-rpt";

/* EL SERVICIO DEL BRIDGE (v41 · 7-A) · un manejador por endpoint.
 *
 * Camino de cada respuesta: caché → SP (vía el ejecutor: SQL o simulado) →
 * adaptador → envoltura `respuesta(...)` del contrato → Zod → sale. Si el ERP
 * no responde, la última respuesta buena del disco (`snapshot`) con aviso; si
 * no hay, 503. Si una fila llega torcida, 502 con el campo exacto: el bridge
 * no manda nada que no cumpla el contrato.
 *
 * Los clientes NO se guardan en snapshot: son datos personales y no deben
 * quedar en disco (CLAUDE.md, «Datos personales fuera del repo»).
 */

export interface Salida {
  status: number;
  cuerpo: unknown;
  /** Va en el encabezado `X-Erp-Aviso` (p. ej. «sirviendo snapshot»). */
  aviso: string | null;
}

export class ErrorDeContrato extends Error {}

/** Parámetros de query de /erp/vistas y /erp/posiciones (crudos, como llegan). */
export type Consulta = Record<string, string | undefined>;

/** Entero de la query; ausente o vacío = el valor por omisión. Lo que no sea
 *  un entero se rechaza (400), no se convierte. */
function entero(q: Consulta, nombre: string, porOmision: number): number {
  const v = (q[nombre] ?? "").trim();
  if (v === "") return porOmision;
  if (!/^-?\d{1,9}$/.test(v)) throw new ErrorDeParametro(`?${nombre}= debe ser un entero`);
  return Number(v);
}
function textoReq(q: Consulta, nombre: string): string {
  const v = (q[nombre] ?? "").trim();
  if (!v) throw new ErrorDeParametro(`Falta ?${nombre}=`);
  return v;
}
const malo = (e: ErrorDeParametro): Salida => ({
  status: 400,
  cuerpo: { error: e.message },
  aviso: null,
});

/** Mensaje claro de un fallo de Zod: «datos[0].sku: Expected string…». */
export function explicarZod(e: z.ZodError): string {
  return e.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`)
    .join("; ");
}

const MIN = 60_000;
/** Tope de la lista TOTAL del historial (un cliente de mostrador tiene decenas). */
const MAX_HISTORIAL = 500;
/** FRESCURA (v44) · cuánto vive cada tipo en la caché del bridge.
 *  - existencias/precios (`articulo`): 15 s; `?fresco=1` la salta.
 *  - productos (altas, descontinuados): 5 min; `?fresco=1` la salta.
 *  - clientes: 1 min y nunca en disco.
 *  - catálogos (familias, sucursales, tipos de prenda): 10 min.
 *  - geometría (vistas, posiciones, tamaños de logo): 60 min; casi no cambia y
 *    Spu_RegionesPrendaPosic_Sel es la consulta más pesada del bridge. */
/** Máximo de coincidencias de `/erp/clientes?q=`; la tablet muestra 8. */
export const TOPE_CLIENTES = 50;
/** Los que pinta la lista de búsqueda de la tablet. */
const CLIENTES_A_LA_VISTA = 8;

export const TTL = {
  catalogo: 10 * MIN,
  productos: 5 * MIN,
  geometria: 60 * MIN,
  clientes: MIN,
  articulo: 15_000,
} as const;

/** `?talla=M,XL` → solo esas medidas (vacío = todas). */
export function filtrarTallas(salida: Salida, tallasCrudas: string | undefined): Salida {
  const tallas = (tallasCrudas ?? "")
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  if (!tallas.length || salida.status !== 200) return salida;
  const c = salida.cuerpo as { datos: PosicionesDelErp };
  const set = new Set(tallas);
  return {
    ...salida,
    cuerpo: {
      ...c,
      datos: {
        ...c.datos,
        medidas: c.datos.medidas.filter((m) => set.has(m.talla.trim().toUpperCase())),
      },
    },
  };
}

const NO_DISPONIBLE = "ERP no disponible (¿VPN conectada?)";

interface Opciones {
  ejecutor: Ejecutor;
  simulado: boolean;
  dirSnapshot: string;
  ahora?: () => Date;
  /** Inyectables para pruebas; por omisión, umbral 3 y 30 s de enfriamiento. */
  circuito?: Circuito;
  metricas?: Metricas;
  /** SELECT parametrizados (historial de logotipos); por omisión, el del catálogo. */
  consultor?: Consultor;
  /** Búsqueda y ficha de cliente con SELECT rápidos (clientes-rapido.ts) en vez
   *  de `spu_pvuClientes_Lkp`. Lo enciende el servidor real; las pruebas que
   *  simulan el SP lo dejan apagado. */
  clientesRapido?: boolean;
}

/** 2026-10-15 · Historial de logotipos del cliente. Solo lectura, TOP 200,
 *  parámetro @cte. pvPedKitLog.logo = cve_logo (transacciones-del-pedido.md
 *  T17/W7) ⋈ pvpedidos por sucursal+serie+folio; fecha = pvpedidos.fechagen.
 *  Medido en vivo (VPN, 2026-10-15): < 2 s con un cliente de 12 logotipos. */
export const SQL_USO_DE_LOGOTIPOS = `SELECT TOP 200 RTRIM(k.logo) AS logo,
  MAX(p.fechagen) AS ultimoUso, MIN(p.fechagen) AS primerUso,
  COUNT(DISTINCT p.cve_sucursal + '|' + p.serie + '|' + p.folio) AS pedidos
FROM pvpedidos p
INNER JOIN pvpedkitlog k ON k.cve_sucursal = p.cve_sucursal AND k.serie = p.serie AND k.folio = p.folio
WHERE p.cve_cte = @cte AND k.logo IS NOT NULL AND RTRIM(k.logo) <> ''
GROUP BY RTRIM(k.logo)
ORDER BY MAX(p.fechagen) DESC`;

/** 2026-11-13 · FAST y observaciones de un pedido (solo lectura).
 *  spu_Pedidos_Sel no trae `pvpedidos.paquete` ni `pvpedobserv`: se leen aquí.
 *  De pvpedobserv sólo `observaciones` (sus otras columnas son el domicilio). */
export const SQL_PAQUETE_Y_OBSERVACIONES = `SELECT TOP 1 RTRIM(p.paquete) AS paquete,
  CAST(o.observaciones AS varchar(max)) AS observaciones
FROM pvpedidos p
LEFT JOIN pvpedobserv o ON o.cve_sucursal = p.cve_sucursal AND o.serie = p.serie AND o.folio = p.folio
WHERE p.cve_sucursal = @suc AND p.serie = @serie AND p.folio = @folio`;

/** 2026-11-24 · Encabezado de la hoja OFICIAL: el primer SELECT de
 *  spu_Pedidos_Rpt.sql:28-99 en solo lectura (sin los datos del cliente).
 *  Consulta aparte: si falla, el FAST y las observaciones no se pierden. */
export const SQL_ENCABEZADO_HOJA = `SELECT TOP 1
  RTRIM(s.sucursal) AS nombreSucursal, RTRIM(s.telefono1) AS tel1, RTRIM(s.telefono2) AS tel2,
  p.fechagen, p.fechaent, p.fechavigencia, RTRIM(p.ord_compra) AS ordCompra,
  RTRIM(p.surtir_parcial) AS surtirParcial, RTRIM(u.nombre) AS vendedor,
  p.monto_apartado AS apartado,
  CASE WHEN p.ivaincluido = 'S' THEN p.total ELSE p.subtotal END AS subtotal,
  CASE WHEN p.ivaincluido = 'S' THEN 0 ELSE p.iva END AS iva,
  p.total AS totalEnc, p.cve_iva AS pctIva, RTRIM(paq.Paqueteria) AS paqueteria,
  RTRIM(a.sucursal) AS sucursalEnvio,
  CASE WHEN p.PrendasD = 'S' THEN 'PRENDAS DAÑADAS' END AS prendasD,
  CASE WHEN p.cve_entrega = '04' THEN 'PRODUCCION' END AS produccion,
  CAST(p.ID AS varchar(60)) AS rastreo,
  (SELECT STUFF((SELECT '. ' + c.Comentario FROM pvComentarios c
     WHERE c.Pedido = 'S' AND GETDATE() BETWEEN c.FInicio AND c.FFin FOR XML PATH(''), TYPE).value('.', 'varchar(max)'), 1, 2, '')) AS comentarios
FROM pvpedidos p
LEFT JOIN pvpedobserv o ON o.cve_sucursal = p.cve_sucursal AND o.serie = p.serie AND o.folio = p.folio
LEFT JOIN pvCatSucursal s ON s.cve_sucursal = p.cve_sucursal
LEFT JOIN pvCatUsuarios u ON u.cve_usuario = p.agente
LEFT JOIN pvuPaqueterias paq ON paq.Id_Paqueteria = o.Id_Paqueteria
LEFT JOIN pvCatSucursal a ON a.cve_sucursal = o.Sucursal
WHERE p.cve_sucursal = @suc AND p.serie = @serie AND p.folio = @folio`;

/** 2026-11-24 · Detalle de la hoja oficial, SELECT puro copiado de
 *  spu_Pedidos_Rpt.sql:280-307 (partidas: precio, importe, surtido; una partida
 *  con logotipo o cinta va «personalizada» y el SP deja sus cantidades en blanco)
 *  y :139-150 + :353-357 (precio de cada logotipo de pvPedKitLog, en 0 si el
 *  pedido trae el logo incluido, concostologo = 'S'). */
export const SQL_PARTIDAS_HOJA = `SELECT TOP 500 RTRIM(m.num_part) AS numPart,
  CASE WHEN p.ivaincluido = 'S' THEN m.preciociva ELSE m.preciou END AS precio,
  m.cantidad * CASE WHEN p.ivaincluido = 'S' THEN m.preciociva ELSE m.preciou END AS importe,
  CASE WHEN EXISTS (SELECT 1 FROM pvPedKitLog k WHERE k.cve_sucursal = m.cve_sucursal AND k.serie = m.serie AND k.folio = m.folio AND k.num_part = m.num_part)
         OR EXISTS (SELECT 1 FROM pvpedcintas c WHERE c.cve_sucursal = m.cve_sucursal AND c.serie = m.serie AND c.folio = m.folio AND c.num_part = m.num_part)
       THEN 1 ELSE 0 END AS personalizada,
  CASE WHEN m.cant_tienda > 0 THEN CASE WHEN ISNULL(m.csurtida,0) > m.cant_tienda THEN m.cant_tienda ELSE CASE WHEN ISNULL(m.csurtida,0) = 0 THEN m.cant_tienda ELSE ISNULL(m.csurtida,0) END END ELSE 0 END AS surtida,
  CASE WHEN m.cant_tienda > 0 THEN CASE WHEN ISNULL(m.csurtida,0) > m.cant_tienda THEN m.cantidad - m.cant_tienda ELSE CASE WHEN ISNULL(m.csurtida,0) = 0 THEN m.cantidad - m.cant_tienda ELSE m.cantidad - m.csurtida END END ELSE m.cantidad END AS porSurtir
FROM pvPedMod m
JOIN pvpedidos p ON p.cve_sucursal = m.cve_sucursal AND p.serie = m.serie AND p.folio = m.folio
WHERE m.cve_sucursal = @suc AND m.serie = @serie AND m.folio = @folio`;

export const SQL_LOGOS_HOJA = `SELECT TOP 500 RTRIM(k.num_part) AS numPart, RTRIM(k.logo) AS logo, RTRIM(k.cve_logotipo) AS claveTamano,
  CASE WHEN (SELECT MAX(ISNULL(concostologo, 'N')) FROM pvpedmod x WHERE x.cve_sucursal = k.cve_sucursal AND x.serie = k.serie AND x.folio = k.folio) = 'S' THEN 0
       WHEN p.ivaincluido = 'S' THEN k.preciociva ELSE k.preciou END AS precio
FROM pvPedKitLog k
JOIN pvpedidos p ON p.cve_sucursal = k.cve_sucursal AND p.serie = k.serie AND p.folio = k.folio
WHERE k.cve_sucursal = @suc AND k.serie = @serie AND k.folio = @folio`;

/** 2026-11-24 · El encabezado de la hoja OFICIAL del pedido (RptPedido del NT).
 *  Es el primer SELECT de spu_Pedidos_Rpt.sql:28-99 copiado en solo lectura:
 *  el SP no se llama porque al final INSERTA en HistCotPedImp (:426). Sin RFC,
 *  domicilio, teléfono ni correos del cliente (el adaptador no los copia). */
const encabezadoDeLaHoja = (
  f: Record<string, unknown> | undefined,
): NonNullable<PedidoDelErp["hoja"]> | undefined => {
  if (!f) return undefined;
  const t = (v: unknown) => (v == null ? null : String(v).trim() || null);
  const n = (v: unknown) =>
    v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
  const d = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : t(v));
  return {
    sucursal: t(f["nombreSucursal"]),
    telefonos: [t(f["tel1"]), t(f["tel2"])].filter(Boolean).join(" y ") || null,
    fechaCaptura: d(f["fechagen"]),
    fechaEntrega: d(f["fechaent"]),
    fechaVigencia: d(f["fechavigencia"]),
    ordenCompra: t(f["ordCompra"]),
    surtirParcial: t(f["surtirParcial"]),
    vendedor: t(f["vendedor"]),
    apartado: n(f["apartado"]),
    subtotal: n(f["subtotal"]),
    iva: n(f["iva"]),
    total: n(f["totalEnc"]),
    pctIva: n(f["pctIva"]),
    paqueteria: t(f["paqueteria"]),
    sucursalEnvio: t(f["sucursalEnvio"]),
    prendasDaniadas: t(f["prendasD"]),
    produccion: t(f["produccion"]),
    rastreo: t(f["rastreo"]),
    comentarios: t(f["comentarios"]),
  };
};

/** pvlogoobserv (`text`) de los logotipos del pedido, ≤ 20 claves como
 *  parámetros @l0..@lN (nunca concatenadas). */
export const sqlObservacionesDeLogos = (n: number): string =>
  `SELECT TOP 50 RTRIM(cve_logotipo) AS logo, CAST(observaciones AS varchar(max)) AS observaciones
FROM pvlogoobserv
WHERE cve_logotipo IN (${Array.from({ length: n }, (_, i) => `@l${i}`).join(", ")})`;

/** Folio del pedido como lo guarda el ERP: 15 caracteres con ceros a la
 *  izquierda («10651» → «000000000010651»). Uno con letras queda igual. */
export const folioDelErp = (folio: string): string =>
  /^\d{1,15}$/.test(folio) ? folio.padStart(15, "0") : folio;

/** La sucursal con que se consulta: la que pide la tablet (la de quien inició
 *  sesión, 2026-12-07) o, si no viene o viene torcida, la del piloto. */
export function sucursalDeLaConsulta(pedida: string | null | undefined): string {
  const s = (pedida ?? "").trim().toUpperCase();
  return /^[A-Z0-9 _.-]{1,15}$/.test(s) ? s : SUCURSAL_DE_CONSULTA;
}
/** Sufijo de llave de caché: vacío para la sucursal de siempre. */
const deSucursal = (suc: string) => (suc === SUCURSAL_DE_CONSULTA ? "" : `@${suc}`);

export function crearServicio(op: Opciones) {
  const ahora = op.ahora ?? (() => new Date());
  const cache = new Map<string, { vence: number; valor: unknown }>();
  const origen = op.simulado ? "simulado" : "vivo";

  /** FAST y observaciones del pedido (2026-11-13). Si la lectura falla, el
   *  detalle sale sin estos campos (ausente = «no se leyó»), nunca con 'N'. */
  const fastYObservaciones = async (
    suc: string,
    serie: string,
    folio: string,
    det: PedidoDelErp,
  ): Promise<Pick<PedidoDelErp, "paquete" | "observaciones" | "observacionesDeLogos">> => {
    try {
      const consultar = op.consultor ?? (await consultorCatalogo());
      const txt = (v: unknown) => (v == null ? null : String(v));
      const [enc] = await consultar({
        nombre: "pedido_paquete_observaciones",
        texto: SQL_PAQUETE_Y_OBSERVACIONES,
        parametros: [
          { nombre: "suc", tipo: "varchar", largo: 15, valor: suc },
          { nombre: "serie", tipo: "varchar", largo: 2, valor: serie },
          { nombre: "folio", tipo: "varchar", largo: 15, valor: folio },
        ],
        timeoutMs: 15_000,
      });
      const logos = [
        ...new Set(det.partidas.flatMap((p) => p.logos.map((l) => l.logo)).filter(Boolean)),
      ].slice(0, 20);
      const filas = logos.length
        ? await consultar({
            nombre: "pedido_logo_observaciones",
            texto: sqlObservacionesDeLogos(logos.length),
            parametros: logos.map((l, i) => ({
              nombre: `l${i}`,
              tipo: "varchar" as const,
              largo: 15,
              valor: l,
            })),
            timeoutMs: 15_000,
          })
        : [];
      return {
        paquete: txt(enc?.["paquete"])?.trim() || null,
        observaciones: txt(enc?.["observaciones"]),
        observacionesDeLogos: filas
          .map((f) => ({
            logo: (txt(f["logo"]) ?? "").trim(),
            observaciones: txt(f["observaciones"]) ?? "",
          }))
          .filter((x) => x.logo !== "" && x.observaciones.trim() !== ""),
      };
    } catch {
      return {};
    }
  };
  /** La hoja oficial (2026-11-24): su propia lectura; si falla, `hoja` ausente. */
  const encabezadoHoja = async (
    suc: string,
    serie: string,
    folio: string,
  ): Promise<Pick<PedidoDelErp, "hoja">> => {
    try {
      const consultar = op.consultor ?? (await consultorCatalogo());
      const [enc] = await consultar({
        nombre: "pedido_encabezado_hoja",
        texto: SQL_ENCABEZADO_HOJA,
        parametros: [
          { nombre: "suc", tipo: "varchar", largo: 15, valor: suc },
          { nombre: "serie", tipo: "varchar", largo: 2, valor: serie },
          { nombre: "folio", tipo: "varchar", largo: 15, valor: folio },
        ],
        timeoutMs: 15_000,
      });
      const hoja = encabezadoDeLaHoja(enc);
      if (!hoja) return {};
      const params = [
        { nombre: "suc", tipo: "varchar" as const, largo: 15, valor: suc },
        { nombre: "serie", tipo: "varchar" as const, largo: 2, valor: serie },
        { nombre: "folio", tipo: "varchar" as const, largo: 15, valor: folio },
      ];
      try {
        const [parts, logos] = await Promise.all([
          consultar({
            nombre: "pedido_partidas_hoja",
            texto: SQL_PARTIDAS_HOJA,
            parametros: params,
            timeoutMs: 15_000,
          }),
          consultar({
            nombre: "pedido_logos_hoja",
            texto: SQL_LOGOS_HOJA,
            parametros: params,
            timeoutMs: 15_000,
          }),
        ]);
        const num = (v: unknown) => Number(v ?? 0) || 0;
        const txt = (v: unknown) => String(v ?? "").trim();
        hoja.partidas = parts.map((f) => ({
          numPart: txt(f["numPart"]),
          precio: num(f["precio"]),
          importe: num(f["importe"]),
          personalizada: num(f["personalizada"]) === 1,
          surtida: num(f["surtida"]),
          porSurtir: num(f["porSurtir"]),
        }));
        hoja.logos = logos.map((f) => ({
          numPart: txt(f["numPart"]),
          logo: txt(f["logo"]),
          claveTamano: txt(f["claveTamano"]),
          precio: num(f["precio"]),
        }));
      } catch {
        /* sin detalle: la hoja dice «Sin dato» en precio e importes */
      }
      return { hoja };
    } catch {
      return {};
    }
  };
  const circuito = op.circuito ?? new Circuito();
  const metricas = op.metricas ?? new Metricas(ahora);
  const ejecutor = ejecutorResiliente(op.ejecutor, metricas, circuito);

  function rutaSnapshot(clave: string) {
    return join(op.dirSnapshot, `${clave.replace(/[^\w.-]+/g, "_")}.json`);
  }
  function guardarSnapshot(clave: string, valor: unknown) {
    try {
      mkdirSync(op.dirSnapshot, { recursive: true });
      const ruta = rutaSnapshot(clave);
      writeFileSync(`${ruta}.tmp`, JSON.stringify(valor));
      renameSync(`${ruta}.tmp`, ruta);
    } catch (e) {
      console.error(`[bridge] no se pudo guardar el snapshot ${clave}: ${(e as Error).message}`);
    }
  }
  function leerSnapshot(clave: string): unknown | null {
    const ruta = rutaSnapshot(clave);
    if (!existsSync(ruta)) return null;
    try {
      return JSON.parse(readFileSync(ruta, "utf8"));
    } catch {
      return null;
    }
  }

  const enVuelo = new Map<string, Promise<unknown>>();

  async function servir<T extends z.ZodTypeAny>(
    clave: string,
    ttl: number,
    conSnapshot: boolean,
    esquema: T,
    obtener: () => Promise<z.input<T>>,
    fresco = false,
  ): Promise<Salida> {
    const previo = cache.get(clave);
    if (!fresco && previo && previo.vence > Date.now())
      return { status: 200, cuerpo: previo.valor, aviso: null };

    const sobre = respuesta(esquema);
    try {
      /* UNA SOLA LLAMADA EN VUELO POR CLAVE (V8). Si el ERP va lento, la tablet
       * corta a su tiempo y reintenta; el bridge no se entera del corte y antes
       * lanzaba OTRO procedimiento igual encima (hasta 4 por vista y tablet,
       * justo cuando el SQL ya iba lento). Quien llega mientras hay una en
       * camino espera esa misma respuesta. */
      let vuelo = enVuelo.get(clave) as Promise<z.input<T>> | undefined;
      if (!vuelo) {
        vuelo = obtener();
        enVuelo.set(clave, vuelo);
        const soltar = () => {
          if (enVuelo.get(clave) === vuelo) enVuelo.delete(clave);
        };
        vuelo.then(soltar, soltar);
      }
      const datos = await vuelo;
      const r = sobre.safeParse({ datos, origen, al: ahora().toISOString() });
      if (!r.success) throw new ErrorDeContrato(explicarZod(r.error));
      cache.set(clave, { vence: Date.now() + ttl, valor: r.data });
      if (conSnapshot && !op.simulado) guardarSnapshot(clave, r.data);
      return { status: 200, cuerpo: r.data, aviso: null };
    } catch (e) {
      if (e instanceof ErrorDeParametro)
        return { status: 400, cuerpo: { error: e.message }, aviso: null };
      if (e instanceof ErrorDeContrato) {
        const msg = sanearMensaje(e.message, null);
        console.error(`[bridge] ${clave}: respuesta fuera de contrato: ${msg}`);
        return {
          status: 502,
          cuerpo: { error: `El ERP devolvió datos fuera del contrato: ${msg}` },
          aviso: null,
        };
      }
      if (e instanceof ErrorDeGuarda) {
        return { status: 500, cuerpo: { error: sanearMensaje(e.message, null) }, aviso: null };
      }
      // Red, credenciales o SQL caído: el snapshot, si lo hay.
      const snap = conSnapshot ? leerSnapshot(clave) : null;
      const valido = snap ? sobre.safeParse(snap) : null;
      if (valido?.success) {
        const datosSnap = valido.data as { al: string };
        const aviso = `${NO_DISPONIBLE}: se sirve la última copia buena, del ${datosSnap.al}`;
        return { status: 200, cuerpo: { ...(valido.data as object), origen: "snapshot" }, aviso };
      }
      const detalle =
        e instanceof ErrorDeRed ? "" : " (error del servidor SQL; ver el log del bridge)";
      return { status: 503, cuerpo: { error: `${NO_DISPONIBLE}${detalle}` }, aviso: NO_DISPONIBLE };
    }
  }

  /* Modulo=0 es el que carga la pantalla de PEDIDOS del NT
   * (Unitam.Core/Pedidos/Models/EditorPedido.cs:660); 2 son los productos
   * «propuesta cliente» (:661) y cualquier otro valor cae en la rama con Tela y
   * sin PermiteMC (spu_Productos_Pedidos_Grd.sql:62-84). */
  /** serie → sucursal (spu_pvCatSucursal_Usuario_Lkp), con TTL de catálogo. */
  let series: { vence: number; m: Map<string, string> } | null = null;
  const leerSeries = async (): Promise<Map<string, string>> => {
    if (series && series.vence > Date.now()) return series.m;
    const m = adaptarSeries(
      tablaCon(
        await ejecutor.ejecutar("spu_pvCatSucursal_Usuario_Lkp", { pCve_Usuario: USUARIO_DEL_ERP }),
        "serie",
      ),
    );
    series = { vence: Date.now() + TTL.catalogo, m };
    return m;
  };

  const leerFamilias = async () => {
    const rs = await ejecutor.ejecutar("spu_FamiliasDisponibles_Grd", {});
    return tablaCon(rs, "ITMCLSCD").map(adaptarFamilia);
  };

  const familias = () =>
    servir("familias", TTL.catalogo, true, z.array(FamiliaDelErp), leerFamilias);

  const productos = (fresco = false) =>
    servir(
      "productos",
      TTL.productos,
      true,
      z.array(ProductoDelErp),
      async () => {
        const rs = await ejecutor.ejecutar("spu_Productos_Pedidos_Grd", { Modulo: 0 });
        // Los nombres son un extra: si su SP falla, los productos salen igual con
        // nombreClase null (la pantalla enseña el código), nunca se inventa.
        const nombres = new Map<string, string>();
        try {
          for (const f of await leerFamilias()) if (f.nombre) nombres.set(f.clase, f.nombre);
        } catch {
          /* hueco declarado: nombreClase null */
        }
        return tablaCon(rs, "SKUaux").map((f) => adaptarProducto(f, nombres));
      },
      fresco,
    );

  const tiposPrenda = () =>
    servir("tipos-prenda", TTL.catalogo, true, z.array(TipoPrendaDelErp), async () => {
      const rs = await ejecutor.ejecutar("Spu_Tipos_Productos_Pedidos_Grd", {});
      return tablaCon(rs, "Id_TipoPrenda").map(adaptarTipoPrenda);
    });

  return {
    cache,
    circuito,
    metricas,
    /** Expuesto para las pruebas del camino Zod → 502. */
    servir,

    async salud(): Promise<Salida> {
      const inicio = Date.now();
      let version: string | null = null;
      let aviso: string | null = null;
      try {
        version = await ejecutor.version();
      } catch (e) {
        /* El texto del error del SQL no sale en la salud (es pública). */
        if (!(e instanceof ErrorDeRed))
          console.error(`[bridge] salud: ${sanearMensaje((e as Error).message, null)}`);
        aviso = NO_DISPONIBLE;
      }
      const sql = version !== null;
      const desdeSnapshot = !sql && existsSync(op.dirSnapshot);
      const datos = SaludDelErp.parse({
        ok: sql,
        sql,
        version,
        latenciaMs: sql ? Date.now() - inicio : null,
        desdeSnapshot,
        revisado: ahora().toISOString(),
        aviso: aviso ?? (op.simulado ? "Modo simulado: datos de ejemplo, no del ERP" : null),
        circuito: circuito.estado(),
        porSp: metricas.resumen(),
      });
      const cuerpo = respuesta(SaludDelErp).parse({ datos, origen, al: ahora().toISOString() });
      return { status: 200, cuerpo, aviso };
    },

    clientes(q: string, clave?: string, sucursalPedida?: string | null): Promise<Salida> {
      const suc = sucursalDeLaConsulta(sucursalPedida);
      if (clave) {
        return servir(`cliente-${clave}`, TTL.clientes, false, z.array(ClienteDelErp), async () => {
          const rs = await ejecutor.ejecutar("spu_pvuClientes_Sel", { pCUSTNMBR: clave });
          return tablaCon(rs, "CUSTNMBR").map(adaptarClienteSel);
        });
      }
      const t = q.trim();
      if (t.length < 2) {
        return Promise.resolve({
          status: 400,
          cuerpo: { error: "Escribe al menos 2 letras para buscar un cliente (?q=)" },
          aviso: null,
        });
      }
      return servir(
        `clientes-${t.toUpperCase()}${deSucursal(suc)}`,
        TTL.clientes,
        false,
        z.array(ClienteDelErp),
        async () => {
          /* RÁPIDO (2026-11-30): el SP tardaba p50 1.5 s / p95 12 s en el
           * servidor de IIS (clientes-rapido.ts). Prefijo + clave exacta con
           * índice; «contiene» sólo si no llega al tope. En simulado, el SP. */
          if (op.clientesRapido && !op.simulado) {
            const consultar = op.consultor ?? (await consultorCatalogo());
            const T = t.toUpperCase();
            const base = [
              { nombre: "q", tipo: "varchar" as const, largo: 60, valor: T },
              {
                nombre: "prefijo",
                tipo: "varchar" as const,
                largo: 110,
                valor: `${escaparLikeCliente(T)}%`,
              },
              { nombre: "suc", tipo: "varchar" as const, largo: 20, valor: suc },
            ];
            const filas = await consultar({
              nombre: "clientes_prefijo",
              texto: SQL_CLIENTES_PREFIJO,
              parametros: base,
              timeoutMs: 8_000,
            });
            /* La lista enseña 8: con 8 del prefijo, «contiene» (1.4–2.7 s) sobra. */
            if (filas.length < CLIENTES_A_LA_VISTA) {
              try {
                filas.push(
                  ...(await consultar({
                    nombre: "clientes_contiene",
                    texto: SQL_CLIENTES_CONTIENE,
                    parametros: [
                      ...base,
                      {
                        nombre: "contiene",
                        tipo: "varchar",
                        largo: 120,
                        valor: `%${escaparLikeCliente(T)}%`,
                      },
                    ],
                    timeoutMs: 8_000,
                  })),
                );
              } catch {
                /* «contiene» es respaldo: si tarda, se queda lo del prefijo. */
                if (filas.length === 0) throw new Error("búsqueda de clientes sin respuesta");
              }
            }
            return tablaCon([filas], "CUSTNMBR").slice(0, TOPE_CLIENTES).map(adaptarCliente);
          }
          const rs = await ejecutor.ejecutar("spu_pvuClientes_Lkp", {
            pTextoBusqueda: t,
            pSucursal: suc,
          });
          // El SP no tiene tope: «garcia» devuelve 22,576 filas (3.1 MB). La
          // tablet sólo pinta 8 (Paso1Cliente.tsx); se cortan aquí, en el
          // orden del SP, para no mandar ni validar lo que nadie ve.
          return tablaCon(rs, "CUSTNMBR").slice(0, TOPE_CLIENTES).map(adaptarCliente);
        },
      );
    },

    /** Ficha del cliente elegido: `_Sel` (banderas exactas, fiscal, hold) + la
     *  fila del `_Lkp` con la misma clave (lista, dirección, contacto). Nunca
     *  en snapshot: datos personales. 404 si el `_Sel` no lo encuentra. */
    async cliente(
      claveCruda: string,
      fresco = false,
      sucursalPedida?: string | null,
    ): Promise<Salida> {
      const suc = sucursalDeLaConsulta(sucursalPedida);
      const clave = claveCruda.trim().toUpperCase();
      if (!clave || clave.length > 15)
        return { status: 400, cuerpo: { error: "Clave de cliente inválida" }, aviso: null };
      let noExiste = false;
      const salida = await servir(
        `cliente-ficha-${clave}${deSucursal(suc)}`,
        TTL.clientes,
        false,
        FichaClienteDelErp,
        async () => {
          const sel = tablaCon(
            await ejecutor.ejecutar("spu_pvuClientes_Sel", { pCUSTNMBR: clave }),
            "CUSTNMBR",
          );
          const fila = sel[0];
          if (!fila) {
            noExiste = true;
            throw new Error("sin cliente");
          }
          /* La fila del _Lkp por su CLAVE (llave primaria), no LIKE '%clave%'
           * sobre los 830 000 clientes (clientes-rapido.ts, 2026-11-30). */
          const lkp =
            !op.clientesRapido || op.simulado
              ? tablaCon(
                  await ejecutor.ejecutar("spu_pvuClientes_Lkp", {
                    pTextoBusqueda: clave,
                    pSucursal: suc,
                  }),
                  "CUSTNMBR",
                )
              : tablaCon(
                  [
                    await (op.consultor ?? (await consultorCatalogo()))({
                      nombre: "cliente_lkp_por_clave",
                      texto: SQL_CLIENTE_LKP_POR_CLAVE,
                      parametros: [
                        { nombre: "clave", tipo: "varchar", largo: 15, valor: clave },
                        { nombre: "suc", tipo: "varchar", largo: 20, valor: suc },
                      ],
                      timeoutMs: 8_000,
                    }),
                  ],
                  "CUSTNMBR",
                );
          const igual =
            lkp.find((f) => String(f["CUSTNMBR"]).trim().toUpperCase() === clave) ?? null;
          const ficha = adaptarFichaCliente(fila, igual);
          /* 2026-12-28 (Diego) · Las direcciones registradas (RM00102), para
           * que la colaboradora reconozca a su cliente. Si la consulta falla,
           * `null` («no pude leerlas»), nunca [] («no tiene»): la ficha sigue. */
          if (op.clientesRapido && !op.simulado) {
            try {
              const filas = await (op.consultor ?? (await consultorCatalogo()))({
                nombre: "cliente_domicilios",
                texto: SQL_DOMICILIOS_DEL_CLIENTE,
                parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: clave }],
                timeoutMs: 5_000,
              });
              ficha.domicilios = filas.slice(0, 20).map(adaptarDomicilio);
              ficha.masDomicilios = filas.length > 20;
            } catch {
              ficha.domicilios = null;
            }
          }
          return ficha;
        },
        fresco,
      );
      if (noExiste)
        return { status: 404, cuerpo: { error: `No hay cliente ${clave} en el ERP` }, aviso: null };
      return salida;
    },

    sucursales: () =>
      servir("sucursales", TTL.catalogo, true, z.array(SucursalDelErp), async () => {
        const rs = await ejecutor.ejecutar("spu_pvCatSucursal_Lkp", {});
        return adaptarSucursales(tablaCon(rs, "cve_sucursal"));
      }),

    /** Autorización de pedido SIN partida de paquetería (EditorPedido.cs:2558,
     *  `Password == PassOrig`). La contraseña tecleada llega por POST; la
     *  de la sucursal se lee de spu_pvCatSucursal_Lkp y se compara AQUÍ con
     *  timingSafeEqual. Al navegador sólo vuelve `{ autorizado }`. Nunca se
     *  cachea, nunca se loguea, nunca se devuelve. */
    async autorizarFlete(sucursal: string, tecleada: string): Promise<Salida> {
      if (!sucursal || !tecleada || tecleada.length > 64)
        return { status: 400, cuerpo: { error: "Faltan sucursal o contraseña" }, aviso: null };
      if (op.simulado) return { status: 200, cuerpo: { autorizado: false }, aviso: "simulado" };
      const rs = await ejecutor.ejecutar("spu_pvCatSucursal_Lkp", {});
      const fila = tablaCon(rs, "cve_sucursal").find(
        (f) =>
          String(f["cve_sucursal"] ?? "")
            .trim()
            .toUpperCase() === sucursal.trim().toUpperCase(),
      );
      const real = fila ? String(fila["PassOrig"] ?? "") : "";
      registrarSecreto(real);
      const a = Buffer.from(tecleada);
      const b = Buffer.from(real);
      const autorizado = real !== "" && a.length === b.length && timingSafeEqual(a, b);
      return { status: 200, cuerpo: { autorizado }, aviso: null };
    },

    /** ¿El ERP ya guarda pedidos en la sucursal que se le manda? (v4.8) */
    async capacidades(): Promise<Salida> {
      if (op.simulado) return { status: 200, cuerpo: { envioReal: false }, aviso: "simulado" };
      /* Sin respuesta del ERP se contesta 503, nunca `envioReal: false`: la
       * tablet conserva lo que sabía en vez de pasarse a PRUEBAS. */
      try {
        const consultar = op.consultor ?? (await consultorCatalogo());
        return {
          status: 200,
          cuerpo: { envioReal: await spConSucursalReal(consultar) },
          aviso: null,
        };
      } catch {
        return {
          status: 503,
          cuerpo: { error: "No se pudo preguntar al ERP si ya guarda pedidos en la sucursal real" },
          aviso: null,
        };
      }
    },

    /** Los vendedores de una sucursal, para quien inicia sesión sin ser
     *  vendedor (`bridge/sesion.ts`, `SQL_VENDEDORES`). Sólo lectura. */
    async vendedores(sucursal: string): Promise<Salida> {
      if (op.simulado) return { status: 200, cuerpo: { vendedores: [] }, aviso: "simulado" };
      const consultar = op.consultor ?? (await consultorCatalogo());
      return {
        status: 200,
        cuerpo: { vendedores: await vendedoresDe(consultar, sucursalDeLaConsulta(sucursal)) },
        aviso: null,
      };
    },

    /** INICIO DE SESIÓN (2026-12-07, `bridge/sesion.ts`). Sólo LEE: usuario,
     *  perfil y sucursales con SELECT y `spu_pvCatSucursal_Usuario_Lkp`; la
     *  contraseña se compara en el bridge. Nunca se cachea ni se loguea.
     *  `sucursal` vacía = sólo la lista de sucursales del usuario. */
    async iniciarSesion(d: {
      usuario: string;
      contrasena: string;
      sucursal: string;
    }): Promise<Salida> {
      const usuario = d.usuario.trim();
      if (
        !usuario ||
        usuario.length > MAX_USUARIO ||
        !d.contrasena ||
        d.contrasena.length > MAX_CONTRASENA_TECLEADA
      )
        return { status: 400, cuerpo: { error: "Faltan usuario o contraseña" }, aviso: null };
      if (op.simulado)
        return { status: 200, cuerpo: { ok: false, motivo: "credenciales" }, aviso: "simulado" };
      try {
        const consultar = op.consultor ?? (await consultorCatalogo());
        const cuerpo = await iniciarSesion(
          {
            consultar,
            sucursalesDe: async (u) =>
              tablaCon(
                await ejecutor.ejecutar("spu_pvCatSucursal_Usuario_Lkp", { pCve_Usuario: u }),
                "cve_sucursal",
              ),
          },
          { usuario, contrasena: d.contrasena, sucursal: d.sucursal },
        );
        return { status: 200, cuerpo, aviso: null };
      } catch (e) {
        if (e instanceof ErrorDeRed)
          return {
            status: 503,
            cuerpo: { error: "No se pudo consultar el ERP para validar el acceso" },
            aviso: null,
          };
        throw e;
      }
    },

    productos,

    /** `fresco`: «Actualizar precios» — salta la caché y vuelve a leer el ERP. */
    articulo(skuCrudo: string, fresco = false, sucursalPedida?: string | null): Promise<Salida> {
      const suc = sucursalDeLaConsulta(sucursalPedida);
      const sku = skuCrudo.trim().toUpperCase();
      if (sku.length < 13 || sku.length > 15) {
        return Promise.resolve({
          status: 400,
          cuerpo: { error: "El SKU debe ser el modelo de 13 caracteres o el SKU de 15 con talla" },
          aviso: null,
        });
      }
      return servir(
        `articulo-${sku}${deSucursal(suc)}`,
        TTL.articulo,
        true,
        ArticuloDelErp,
        async () => {
          const exi = await ejecutor.ejecutar("spu_ConsultaArticulo", {
            Articulo: sku,
            Sucursal: suc,
          });
          const pre = await ejecutor.ejecutar("spu_PedidoPartida_Sel", {
            pCve_Sucursal: suc,
            pITEMNMBR: sku,
          });
          return adaptarArticulo(
            sku,
            suc,
            tablaCon(exi, "ExiTienda"),
            tablaCon(pre, "lpPrecio"),
            ahora().toISOString(),
            tablaCon(exi, "OP"),
            tablaCon(pre, "Traspasos"),
          );
        },
        fresco,
      );
    },

    familias,
    tiposPrenda,

    /** El tipo de prenda de un SKU: se consume el catálogo completo (el SP no
     *  filtra) y se busca por los primeros 10 caracteres. */
    async tipoPrenda(skuCrudo: string): Promise<Salida> {
      const sku = skuCrudo.trim().toUpperCase();
      if (sku.length < LARGO_SKU_PADRE || sku.length > 15) {
        return {
          status: 400,
          cuerpo: { error: "El SKU debe tener de 10 (padre) a 15 caracteres (completo)" },
          aviso: null,
        };
      }
      const cat = await tiposPrenda();
      if (cat.status !== 200) return cat;
      const lista = (cat.cuerpo as { datos: TipoPrendaDelErp[] }).datos;
      const r = await servir(`tipo-prenda-${sku}`, TTL.catalogo, false, TipoPrendaDeSku, async () =>
        tipoPrendaDeSku(sku, lista),
      );
      // Si el catálogo salió de snapshot, la respuesta también.
      if (cat.aviso && r.status === 200) {
        cache.delete(`tipo-prenda-${sku}`);
        return { ...r, cuerpo: { ...(r.cuerpo as object), origen: "snapshot" }, aviso: cat.aviso };
      }
      return r;
    },

    vistas(q: Consulta): Promise<Salida> {
      let v: Record<string, string | number>;
      try {
        v = {
          pClase: textoReq(q, "clase").toUpperCase(),
          pIdTipoPrenda: entero(q, "idTipoPrenda", Number.NaN),
          pGirado: entero(q, "girado", VISTAS_GIRADO_POR_OMISION),
          pBordado3D: entero(q, "bordado3d", VISTAS_BORDADO3D_POR_OMISION),
        };
        if (Number.isNaN(v["pIdTipoPrenda"])) throw new ErrorDeParametro("Falta ?idTipoPrenda=");
      } catch (e) {
        if (e instanceof ErrorDeParametro) return Promise.resolve(malo(e));
        throw e;
      }
      const clave = `vistas-${Object.values(v).join("-")}`;
      return servir(clave, TTL.geometria, true, z.array(VistaDelErp), async () => {
        const rs = await ejecutor.ejecutar("Spu_VistasClase_Lkp", v);
        return tablaCon(rs, "NombreArchivoVista").map(adaptarVista);
      });
    },

    posiciones(q: Consulta): Promise<Salida> {
      let v: Record<string, string | number>;
      try {
        const idTipoPrenda = entero(q, "idTipoPrenda", Number.NaN);
        if (Number.isNaN(idTipoPrenda)) throw new ErrorDeParametro("Falta ?idTipoPrenda=");
        v = {
          pVista_Nombre: textoReq(q, "vista"),
          pClase: textoReq(q, "clase").toUpperCase(),
          pIdTipoPrenda: idTipoPrenda,
          pTipoMediano: entero(q, "tipoMediano", POSICIONES_TIPO_MEDIANO_POR_OMISION),
          pIdTipoLogo: entero(q, "idTipoLogo", POSICIONES_ID_TIPO_LOGO_POR_OMISION),
          // VARCHAR(1) en el SP: viaja como texto; validarValores rechaza > 1.
          pGirado: (q["girado"] ?? "").trim() || POSICIONES_GIRADO_POR_OMISION,
          pBordado3D: entero(q, "bordado3d", POSICIONES_BORDADO3D_POR_OMISION),
        };
      } catch (e) {
        if (e instanceof ErrorDeParametro) return Promise.resolve(malo(e));
        throw e;
      }
      const clave = `posiciones-${Object.values(v).join("-")}`;
      // La caché guarda la vista completa; `?talla=` se filtra a la salida.
      return servir(clave, TTL.geometria, true, PosicionesDelErp, async () =>
        adaptarPosiciones(await ejecutor.ejecutar("Spu_RegionesPrendaPosic_Sel", v)),
      ).then((s) => filtrarTallas(s, q["talla"]));
    },

    /** /erp/posiciones-agregadas?clase=PT_CAMISA · spu_Posiciones_Grd, rs0 (el
     *  que trae `Agregado`). El XML se arma aquí con una clase validada: nunca
     *  texto libre del cliente dentro del XML. */
    posicionesAgregadas(q: Consulta): Promise<Salida> {
      let clase: string;
      try {
        clase = textoReq(q, "clase").toUpperCase();
        if (!/^PT_[A-Z0-9]{1,12}$/.test(clase))
          throw new ErrorDeParametro("?clase= debe ser una clase PT_*");
      } catch (e) {
        if (e instanceof ErrorDeParametro) return Promise.resolve(malo(e));
        throw e;
      }
      return servir(
        `posiciones-agregadas-${clase}`,
        TTL.geometria,
        true,
        z.array(PosicionAgregadaDelErp),
        async () => {
          const rs = await ejecutor.ejecutar("spu_Posiciones_Grd", {
            pGrupos: `<Partidas><Partida ID="${clase}"/></Partidas>`,
          });
          return tablaCon(rs, "Agregado").map(adaptarPosicionAgregada);
        },
      );
    },

    /** /erp/tamano-logo?tamano=&bordado=&bordado3d= · Spu_SolLogObtieneTamanoLogo.
     *  `tamano` = IdTamaño (4 Chico, 3 Mediano, 2 Grande, 1 Extra Grande);
     *  `bordado` = 1.ª letra del tipo («N» si es Pin); `bordado3d` 1/0, y 3
     *  (el default del SP) = no filtrar (`AccionesLogotipos.cs:1331-1357`). */
    tamanoLogo(q: Consulta): Promise<Salida> {
      let v: Record<string, string | number>;
      try {
        const tamano = entero(q, "tamano", Number.NaN);
        if (Number.isNaN(tamano)) throw new ErrorDeParametro("Falta ?tamano=");
        const bordado = textoReq(q, "bordado").toUpperCase();
        if (!/^[A-Z]$/.test(bordado)) throw new ErrorDeParametro("?bordado= es una sola letra");
        v = { tamano, bordado, bordado3D: entero(q, "bordado3d", 3) };
      } catch (e) {
        if (e instanceof ErrorDeParametro) return Promise.resolve(malo(e));
        throw e;
      }
      const clave = `tamano-logo-${Object.values(v).join("-")}`;
      return servir(clave, TTL.geometria, true, z.array(TamanoLogoDelErp), async () =>
        tablaCon(await ejecutor.ejecutar("Spu_SolLogObtieneTamanoLogo", v), "cve_logotipo").map(
          adaptarTamanoLogo,
        ),
      );
    },

    /** /erp/cliente-logotipos?cliente=&q= · spu_pvCatLogotipos_Grd. Datos del
     *  cliente: TTL de clientes, sin snapshot, y la ruta empieza con
     *  «/erp/cliente» para que la tablet nunca la copie. Sin sucursal: el
     *  logotipo del cliente se busca en todas (el SP lo permite con ''). */
    logotiposDelCliente(q: Consulta): Promise<Salida> {
      const cliente = (q["cliente"] ?? "").trim().toUpperCase();
      const busqueda = (q["q"] ?? "").trim();
      if (!cliente && busqueda.length < 3)
        return Promise.resolve(malo(new ErrorDeParametro("Falta ?cliente= o ?q= (3+ letras)")));
      if (cliente.length > 15 || busqueda.length > 58)
        return Promise.resolve(malo(new ErrorDeParametro("?cliente= ≤ 15, ?q= ≤ 58")));
      return servir(
        `cliente-logotipos-${cliente}-${busqueda}`,
        TTL.clientes,
        false,
        z.array(LogotipoDelCliente),
        async () =>
          adaptarLogotipos(
            await ejecutor.ejecutar("spu_pvCatLogotipos_Grd", {
              pCve_Sucursal: "",
              pCve_Cte: cliente,
              pBusqueda: busqueda,
            }),
          ),
      );
    },

    /** /erp/cliente-logotipos-uso?cliente= · 2026-10-15. En qué pedidos viajó
     *  cada logotipo del cliente y cuándo (SQL_USO_DE_LOGOTIPOS). Datos del
     *  cliente: TTL de clientes, sin snapshot. */
    usoDeLogotiposDelCliente(q: Consulta): Promise<Salida> {
      const cliente = (q["cliente"] ?? "").trim().toUpperCase();
      if (!cliente || cliente.length > 15)
        return Promise.resolve(malo(new ErrorDeParametro("Falta ?cliente= (≤ 15)")));
      return servir(
        `cliente-logotipos-uso-${cliente}`,
        TTL.clientes,
        false,
        z.array(UsoDeLogotipo),
        async () => {
          const consultar = op.consultor ?? (await consultorCatalogo());
          return adaptarUsoDeLogotipos(
            await consultar({
              nombre: "cliente_logotipos_uso",
              texto: SQL_USO_DE_LOGOTIPOS,
              parametros: [{ nombre: "cte", tipo: "varchar", largo: 15, valor: cliente }],
              timeoutMs: 15_000,
            }),
          );
        },
      );
    },

    /** v45 · Las últimas N compras del cliente (1-5). Spu_Pedidos_Lkp +
     *  serie→sucursal + un spu_Pedidos_Sel por compra (≈0.7 s cada uno en
     *  vivo). Datos personales: TTL de clientes, nunca en snapshot. */
    pedidosDelCliente(claveCruda: string, q: Consulta): Promise<Salida> {
      const clave = claveCruda.trim().toUpperCase();
      if (!clave || clave.length > 15)
        return Promise.resolve(malo(new ErrorDeParametro("Clave de cliente inválida")));
      /* 2026-11-24 · «Historial de pedidos» (Diego): `todos=1` devuelve la
       * lista TOTAL, ligera (sólo Spu_Pedidos_Lkp + serie→sucursal: folio,
       * fecha, total). El detalle de cada uno se lee al abrirlo (`pedido`). */
      if (q["todos"] === "1")
        return servir(
          `cliente-historial-${clave}`,
          TTL.clientes,
          false,
          z.array(PedidoEnLista),
          async () => {
            const lista = adaptarListaDePedidos(
              tablaCon(
                await ejecutor.ejecutar("Spu_Pedidos_Lkp", {
                  TextoBusqueda: null,
                  Cliente: clave,
                  Usuario: USUARIO_DEL_ERP,
                }),
                "ID",
              ),
            );
            const series = await leerSeries();
            return lista.slice(0, MAX_HISTORIAL).flatMap((p) => {
              const sucursal = series.get(p.serie);
              return sucursal ? [{ ...p, sucursal }] : [];
            });
          },
        );
      let cuantos: number;
      try {
        cuantos = Math.max(1, Math.min(5, entero(q, "n", 5)));
      } catch (e) {
        return Promise.resolve(malo(e as ErrorDeParametro));
      }
      return servir(
        `cliente-pedidos-${clave}-${cuantos}`,
        TTL.clientes,
        false,
        z.array(CompraAnterior),
        async () => {
          const lista = adaptarListaDePedidos(
            tablaCon(
              await ejecutor.ejecutar("Spu_Pedidos_Lkp", {
                TextoBusqueda: null,
                Cliente: clave,
                Usuario: USUARIO_DEL_ERP,
              }),
              "ID",
            ),
          );
          const series = await leerSeries();
          const salida: z.input<typeof CompraAnterior>[] = [];
          for (const p of lista) {
            if (salida.length >= cuantos) break;
            const sucursal = series.get(p.serie);
            if (!sucursal) continue;
            const det = adaptarPedido(
              await ejecutor.ejecutar("spu_Pedidos_Sel", {
                pCve_Sucursal: sucursal,
                pSerie: p.serie,
                pFolio: p.folio,
              }),
            );
            if (det) salida.push(resumirPedido(det));
          }
          return salida;
        },
      );
    },

    /** v44 · «Lo que suele comprar» (Diego, 2026-11-30). Lo que el cliente
     *  compró en los últimos `meses` (24 por omisión, 1-60), por modelo de 13
     *  y talla, sin cancelados ni servicios (SQL_PRENDAS_DEL_CLIENTE, una sola
     *  consulta de solo lectura). Datos del cliente: TTL de clientes, nunca
     *  en snapshot. */
    prendasDelCliente(claveCruda: string, q: Consulta): Promise<Salida> {
      const clave = claveCruda.trim().toUpperCase();
      if (!clave || clave.length > 15)
        return Promise.resolve(malo(new ErrorDeParametro("Clave de cliente inválida")));
      let meses: number;
      try {
        meses = entero(q, "meses", 24);
      } catch (e) {
        return Promise.resolve(malo(e as ErrorDeParametro));
      }
      if (meses < 1 || meses > 60)
        return Promise.resolve(malo(new ErrorDeParametro("?meses= va de 1 a 60")));
      return servir(
        `cliente-prendas-${clave}-${meses}`,
        TTL.clientes,
        false,
        z.array(PrendaCompradaDelErp),
        async () => {
          const consultar = op.consultor ?? (await consultorCatalogo());
          return adaptarPrendasCompradas(
            await consultar({
              nombre: "cliente_prendas",
              texto: SQL_PRENDAS_DEL_CLIENTE,
              parametros: [
                { nombre: "cte", tipo: "varchar", largo: 15, valor: clave },
                { nombre: "meses", tipo: "int", valor: meses },
              ],
              timeoutMs: 15_000,
            }),
          );
        },
      );
    },

    /** 2026-12-09 · «Hilos que más usa este cliente» (Diego): los colores de
     *  sus textos bordados en los últimos `meses` (24 por omisión, 1-60), por
     *  `cve_color`. Una consulta de solo lectura; nunca en snapshot. */
    hilosDeTextoDelCliente(claveCruda: string, q: Consulta): Promise<Salida> {
      const clave = claveCruda.trim().toUpperCase();
      if (!clave || clave.length > 15)
        return Promise.resolve(malo(new ErrorDeParametro("Clave de cliente inválida")));
      let meses: number;
      try {
        meses = entero(q, "meses", 24);
      } catch (e) {
        return Promise.resolve(malo(e as ErrorDeParametro));
      }
      if (meses < 1 || meses > 60)
        return Promise.resolve(malo(new ErrorDeParametro("?meses= va de 1 a 60")));
      return servir(
        `cliente-hilos-de-texto-${clave}-${meses}`,
        TTL.clientes,
        false,
        z.array(HiloDeTextoDelCliente),
        async () => {
          const consultar = op.consultor ?? (await consultorCatalogo());
          return adaptarHilosDeTexto(
            await consultar({
              nombre: "cliente_hilos_de_texto",
              texto: SQL_HILOS_DE_TEXTO_DEL_CLIENTE,
              parametros: [
                { nombre: "cte", tipo: "varchar", largo: 15, valor: clave },
                { nombre: "meses", tipo: "int", valor: meses },
              ],
              timeoutMs: 15_000,
            }),
          );
        },
      );
    },

    /** 2026-12-09 · «Ventas acumuladas» (Diego): las ventas del cliente por
     *  mes en los últimos 6 meses, como `spu_VentasRFC`. Dos SELECT de solo
     *  lectura (rama y ventas); el RFC no sale. Nunca en snapshot. */
    ventasAcumuladasDelCliente(claveCruda: string): Promise<Salida> {
      const clave = claveCruda.trim().toUpperCase();
      if (!clave || clave.length > 15)
        return Promise.resolve(malo(new ErrorDeParametro("Clave de cliente inválida")));
      return servir(
        `cliente-ventas-acumuladas-${clave}`,
        TTL.clientes,
        false,
        VentasAcumuladasDelCliente,
        async () => {
          const consultar = op.consultor ?? (await consultorCatalogo());
          const cte = { nombre: "cte", tipo: "varchar", largo: 15, valor: clave } as const;
          const cliente = leerClienteParaVentas(
            await consultar({
              nombre: "cliente_ventas_rama",
              texto: SQL_RAMA_DE_VENTAS,
              parametros: [cte],
              timeoutMs: 15_000,
            }),
          );
          if (!cliente) throw new Error("cliente_ventas_rama: el ERP no devolvió la fecha");
          const rama = ramaDeVentas(cliente);
          const filas = await consultar({
            nombre: `cliente_ventas_${rama}`,
            texto: SQL_VENTAS_POR_RAMA[rama],
            parametros:
              rama === "rfc"
                ? [{ nombre: "rfc", tipo: "varchar", largo: 25, valor: cliente.rfc }]
                : [cte],
            timeoutMs: 15_000,
          });
          return armarVentasAcumuladas(filas, cliente.hoy, ALCANCE_DE_LA_RAMA[rama]);
        },
      );
    },

    /** v45 · El detalle de una compra para «Comprar otra vez». */
    async pedido(serieCruda: string, folioCrudo: string): Promise<Salida> {
      const serie = serieCruda.trim().toUpperCase();
      const folio = folioDelErp(folioCrudo.trim().toUpperCase());
      if (serie.length !== 2 || !folio || folio.length > 15)
        return malo(new ErrorDeParametro("Serie (2) y folio (≤ 15) inválidos"));
      let noExiste = false;
      const salida = await servir(
        `pedido-${serie}${folio}`,
        TTL.clientes,
        false,
        PedidoDelErp,
        async () => {
          const sucursal = (await leerSeries()).get(serie);
          const det = sucursal
            ? adaptarPedido(
                await ejecutor.ejecutar("spu_Pedidos_Sel", {
                  pCve_Sucursal: sucursal,
                  pSerie: serie,
                  pFolio: folio,
                }),
              )
            : null;
          if (!det || !sucursal) {
            noExiste = true;
            throw new Error("sin pedido");
          }
          const [extra, hoja] = await Promise.all([
            fastYObservaciones(sucursal, serie, folio, det),
            encabezadoHoja(sucursal, serie, folio),
          ]);
          return { ...det, ...extra, ...hoja };
        },
      );
      if (noExiste)
        return { status: 404, cuerpo: { error: `No hay pedido ${serie}${folio}` }, aviso: null };
      return salida;
    },

    /** 2026-11-25 · La hoja del pedido como «Vista previa» del NT: los SELECT de
     *  spu_Pedidos_Rpt en solo lectura (bridge/hoja-rpt-lectura.ts) armados como
     *  el SP y su repositorio (src/lib/erp/hoja-rpt.ts). Lleva datos personales
     *  del cliente: TTL de clientes en memoria, NUNCA snapshot. */
    async hojaDelPedido(serieCruda: string, folioCrudo: string): Promise<Salida> {
      const serie = serieCruda.trim().toUpperCase();
      const folio = folioDelErp(folioCrudo.trim().toUpperCase());
      if (serie.length !== 2 || !folio || folio.length > 15)
        return malo(new ErrorDeParametro("Serie (2) y folio (≤ 15) inválidos"));
      let noExiste = false;
      const salida = await servir(
        `hoja-${serie}${folio}`,
        TTL.clientes,
        false,
        HojaDelPedidoRpt,
        async () => {
          const sucursal = (await leerSeries()).get(serie);
          const consultar = op.consultor ?? (await consultorCatalogo());
          const lectura = sucursal ? await leerHojaRpt(consultar, sucursal, serie, folio) : null;
          if (!lectura) {
            noExiste = true;
            throw new Error("sin pedido");
          }
          return armarHojaRpt(lectura);
        },
      );
      if (noExiste)
        return { status: 404, cuerpo: { error: `No hay pedido ${serie}${folio}` }, aviso: null };
      return salida;
    },

    async reglasMangas(skuCrudo: string): Promise<Salida> {
      const sku = skuCrudo.trim().toUpperCase().slice(0, 13);
      if (sku.length < 13) {
        return {
          status: 400,
          cuerpo: { error: "Falta ?sku= (modelo de 13 caracteres)" },
          aviso: null,
        };
      }
      const cat = await productos();
      if (cat.status !== 200) return cat;
      const lista = (cat.cuerpo as { datos: ProductoDelErp[]; origen: string }).datos;
      const r = await servir(`mangas-${sku}`, TTL.catalogo, false, ReglaDeMangas, async () =>
        adaptarReglaDeMangas(
          sku,
          lista.find((p) => p.sku.toUpperCase() === sku),
        ),
      );
      // Si el catálogo salió de snapshot, la regla también.
      if (cat.aviso && r.status === 200) {
        cache.delete(`mangas-${sku}`);
        return { ...r, cuerpo: { ...(r.cuerpo as object), origen: "snapshot" }, aviso: cat.aviso };
      }
      return r;
    },
  };
}

export type Servicio = ReturnType<typeof crearServicio>;
