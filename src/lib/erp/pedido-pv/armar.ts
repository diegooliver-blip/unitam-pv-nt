import { cargosDe, OBSERVACIONES_DEFAULT } from "@/lib/calculo";
import { redondear4 } from "@/lib/centavos";
import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  direccionDelErp,
  fletesCalculados,
  ID_PAQUETERIA_ENTREGA_LOCAL,
  idDireccionDelPedido,
  recogeEnSucursal,
  sucursalDelEnvioLocal,
} from "@/lib/erp/entrega-domicilio";
import { superFastDelPedido } from "@/lib/erp/marca-super-fast";
import { aplicarTemporada, type FechaConTemporada } from "@/lib/entrega/temporada";
import { baseDeProduccion } from "@/lib/entrega/plazo-de-produccion";
import type { EntregaEnVivo } from "@/lib/entrega/en-vivo";
import { ID_ORIGEN_PLATAFORMA } from "@/lib/erp/hardcodes";
import { cveIvaDeSucursal, tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import {
  plazoPorOmisionDeSucursal,
  motivoCveEntrega,
  plazosDeSucursal,
} from "@/lib/erp/plazos-de-entrega";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import { observacionesConPendienteDeLogo } from "@/lib/digitalizacion-suelta";
import { observacionesDeSeparacion } from "@/lib/texto-separacion";
import { observacionesDeAvisos } from "@/lib/avisos-prenda/registro";
import { seccionEncabezado } from "./encabezado";
import { seccionLogotipos } from "./logotipos";
import { seccionPartidas, type ExistenciaDelSku, type Existencias } from "./partidas";
import { filasDeMangaCorta, seccionTextosEntrega } from "./textos-entrega";
import {
  bloqueaElEnvio,
  JsonPedidoPvZ,
  type EntradaPedidoPv,
  type JsonInternoPv,
  type JsonPedidoPv,
  type Pendiente,
  type TipoDePendiente,
} from "./tipos";
import { sucursalDelEnvio } from "@/lib/erp/identidad";
import { consultaDeLaSucursal } from "@/lib/erp/sucursal-de-consulta";

/* EL PEDIDO COMPLETO PARA `Usp_InsPedidoPv` · compone las cuatro secciones.
 *
 *   general + pvcatlogotipos   logotipos.ts
 *   pvpedidos                  encabezado.ts
 *   pvpedmod + pvPedKitLog
 *     + pvpeddigit             partidas.ts
 *   pvpednombre + pvpedobserv  textos-entrega.ts
 *
 * Y revisa lo que ninguna sección ve sola:
 *   · cada `ref_logo` del kit y de la digitalización existe en pvcatlogotipos
 *     (el SP los liga por JOIN interno con @mapLogos: uno huérfano se pierde);
 *   · Σ pvpedmod + Σ pvPedKitLog + textos + cintas + cargos = pvpedidos.subtotal.
 *
 * CARGOS (express, recorte de manga). Buscado en el ERP el 2026-10-08 (sólo
 * SELECT): IV00101 no tiene ningún artículo de servicio EXPRESS/URGENTE ni de
 * RECORTE DE MANGA; los arreglos `ARR*` (PT_CONCEPT) son otros (bastillas,
 * refuerzos, botones) y en NT-ventas no hay «express» ni «recorte» en el
 * levantamiento (sólo el tracking de DHL). Sin SKU real NO viajan como
 * partida: quedan Pendiente con su monto, que además es de demostración.
 *
 * Nunca envía nada: devuelve el JSON, los pendientes y si está listo. */

export type ExtrasPedidoPv = {
  /** Existencia disponible de tienda (NORTE) y ALM PT por SKU de 15. Un
   *  `Record` o una función; `null` = el ERP no respondió. */
  existencias?: Readonly<Record<string, ExistenciaDelSku>> | Existencias | null;
  /** En qué sucursal se consultó `existencias` (2026-12-09). Si no es la que
   *  corresponde a la sucursal del pedido, la existencia de TIENDA no se usa:
   *  `cant_tienda` 0 y todo a ALM PT. Sin declarar = no se revisa (lo que arma
   *  quien ya consultó en la sucursal correcta: reglas, matriz). */
  sucursalDeLasExistencias?: string;
  /** Por qué no hay existencias (el ERP no respondió, sin bridge…). */
  motivoSinExistencias?: string;
  /** El plazo (cve_entrega) que eligió quien atiende; sin él, el de PRUEBAS. */
  cveEntrega?: string | null;
  /** «Hoy» para calcular fechaent cuando no se capturó; sin él, la fecha en
   *  que se levantó el pedido (`registro.levantadoEn`). */
  hoy?: Date;
  /** La respuesta del servicio de entrega (v44 · P8B, `src/server/entrega/`).
   *  Con fecha (ERP en vivo o rayito capturado a mano) MANDA sobre el plazo:
   *  la fecha del panel, la del comprobante y `fechaent` son la misma. */
  entregaEnVivo?: EntregaEnVivo | null;
  /** El equipo que genera el pedido (pvpedidos.EquipoGen, SP v4.7). Lo pone
   *  quien llama: `armar.ts` es puro y no sabe en qué equipo corre. */
  equipoGen?: string | null;
};

/** pvpedidos.Id_Prospecto de un pedido de la plataforma: 0, sin prospecto, lo
 *  mismo que manda el ERP de escritorio (spu_Pedidos_Ins_Upd :985). La
 *  plataforma no maneja prospectos. Bitácora del 3-dic-2026, Prueba 1 · CIE-01. */
export const ID_PROSPECTO_DEL_PEDIDO = 0 as const;

/** pvpedidos.EquipoGen es varchar(25) (INFORMATION_SCHEMA, 4-dic-2026). */
export const LARGO_EQUIPO_GEN = 25;

/** El nombre del equipo como cabe en pvpedidos.EquipoGen: sin espacios a los
 *  lados y a 25 caracteres. Sin nombre viaja "" (no se inventa uno). Puro. */
export const equipoGenDelPedido = (nombre: string | null | undefined): string =>
  (nombre ?? "").trim().slice(0, LARGO_EQUIPO_GEN);

/** Hora de Tampico (UTC-6 todo el año desde 2022: México quitó el horario de verano). */
const DESFASE_MX_MS = -6 * 3600 * 1000;

/** EditorPedido.ObtenerFechaDiasHabiles (EditorPedido.cs:1387-1402), copia
 *  exacta: cuenta desde HOY (i = 0) y salta sábado y domingo; con `dias` 2 un
 *  miércoles da el jueves. Devuelve yyyymmdd. Puro. */
export function fechaDiasHabiles(hoy: Date, dias: number): string {
  const base = new Date(hoy.getTime() + DESFASE_MX_MS);
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth();
  const d = base.getUTCDate();
  let fin = new Date(Date.UTC(y, m, d));
  let cont = 0;
  let i = 0;
  while (cont < dias) {
    fin = new Date(Date.UTC(y, m, d + i++));
    const dow = fin.getUTCDay();
    if (dow !== 0 && dow !== 6) cont++;
  }
  return fin.toISOString().slice(0, 10).replaceAll("-", "");
}

/** La fecha de entrega con su desglose (v44 · 8A): de dónde sale y qué se le
 *  sumó. `null` cuando no hay fecha (sin plazo válido ni captura). */
export type EntregaDelPedido = FechaConTemporada & {
  /** «erp-en-vivo» y «rayito-a-mano» vienen del servicio de entrega (P8B). */
  origen: "plazo" | "capturada" | "erp-en-vivo" | "rayito-a-mano";
  plazo: { clave: string; descripcion: string; dias: number } | null;
  /** Super Fast o normal, sólo cuando viene del servicio. */
  modalidad?: "super-fast" | "normal";
  /** La fecha aún no suma un tiempo que no se sabe (traspaso). */
  fechaMinima?: boolean;
  /** "HH:mm" de la revisión en vivo. */
  revisadoA?: string;
  /** Cómo salió la fecha base: «Super Fast con bordado: 3 días hábiles…». */
  procedimiento?: string;
};

/** La entrega del pedido desde el servicio de entrega en vivo, o `null` si
 *  el servicio no dio fecha (ERP caído sin captura): entonces manda el plazo. */
export function entregaDesdeElServicio(
  v: EntregaEnVivo | null | undefined,
): EntregaDelPedido | null {
  if (!v || v.estado === "por-confirmar" || !v.fechaBase || !v.fechaFinal) return null;
  return {
    origen: v.estado === "capturada-a-mano" ? "rayito-a-mano" : "erp-en-vivo",
    plazo: v.plazo,
    modalidad: v.modalidad,
    fechaBase: v.fechaBase,
    fechaFinal: v.fechaFinal,
    ajustes: v.ajustes,
    fechaMinima: v.fechaMinima,
    revisadoA: v.revisadoA,
    ...(v.procedimiento ? { procedimiento: v.procedimiento } : {}),
  };
}

/** yyyymmdd de un instante, en la hora de Tampico. */
export const diaEnTampico = (d: Date): string =>
  new Date(d.getTime() + DESFASE_MX_MS).toISOString().slice(0, 10).replaceAll("-", "");

export type PedidoPvArmado = {
  json: JsonPedidoPv;
  entrega: EntregaDelPedido | null;
  pendientes: Pendiente[];
  /** Sin pendientes de captura ni de plataforma (sistemas/erp son avisos). */
  listoParaEnviar: boolean;
};

const r2 = (n: number): number => Math.round(n * 100) / 100;

export const MOTIVO_CARGO_SIN_SKU = (concepto: string, monto: number) =>
  `«${concepto}» ($${monto.toFixed(2)}) no tiene artículo de servicio en el ERP (IV00101 sin SKU de Super Fast ni de recorte de manga, consultado 2026-10-08): no viaja como partida de pvpedmod y su monto está por confirmar`;

/** El plazo con que sale el pedido si quien atiende no eligió otro: «01»
 *  (Diego, 2026-10-12, entonces sólo para PRUEBAS) cuando la sucursal lo tiene;
 *  si no, el primero de los suyos; sin plazos, pendiente. */
export function plazoPorOmision(sucursal: string): string | null {
  return plazoPorOmisionDeSucursal(sucursal);
}

export function armarPedidoPv(
  entrada: EntradaPedidoPv,
  extras: ExtrasPedidoPv = {},
): PedidoPvArmado {
  const { registro } = entrada;
  const m = registro.calculado.montos;
  const ex = extras.existencias;
  const cruda: Existencias | undefined =
    typeof ex === "function" ? ex : ex ? (sku) => ex[sku] : undefined;
  /* LA TIENDA ES LA DE LA SUCURSAL DEL PEDIDO (2026-12-09): una existencia
   * leída en otra sucursal no surte este pedido de mostrador. */
  const consultadaEn = extras.sucursalDeLasExistencias?.trim().toUpperCase();
  const debeSer = consultaDeLaSucursal(sucursalDelEnvio());
  const tiendaAjena = cruda != null && consultadaEn !== undefined && consultadaEn !== debeSer;
  const existencia: Existencias | undefined =
    cruda && tiendaAjena
      ? (sku) => {
          const e = cruda(sku);
          return e ? { ...e, tienda: 0 } : e;
        }
      : cruda;

  const logos = seccionLogotipos(entrada);
  const enc = seccionEncabezado(entrada);
  const par = seccionPartidas(entrada, existencia);
  const txt = seccionTextosEntrega(entrada);

  const pendientes: Pendiente[] = [];
  const falta = (campo: string, motivo: string, tipo: TipoDePendiente = "plataforma") => {
    if (!pendientes.some((x) => x.campo === campo && x.motivo === motivo))
      pendientes.push({ campo, motivo, tipo });
  };
  for (const p of [...logos.pendientes, ...enc.pendientes, ...par.pendientes, ...txt.pendientes])
    falta(p.campo, p.motivo, p.tipo);
  if (ex == null && extras.motivoSinExistencias)
    falta("pvpedmod.cant_tienda", extras.motivoSinExistencias, "erp");
  if (tiendaAjena)
    falta(
      "pvpedmod.cant_tienda",
      `la existencia de tienda se consultó en ${consultadaEn || "una sucursal sin nombre"} y el pedido es de ${sucursalDelEnvio()} (le corresponde ${debeSer}): cant_tienda queda en 0 y todo se pide a ALM PT`,
      "erp",
    );

  const json: JsonInternoPv = {
    general: logos.datos.general,
    pvcatlogotipos: logos.datos.pvcatlogotipos,
    pvpedidos: enc.datos,
    pvpedobserv: txt.datos.pvpedobserv,
    pvpedmod: par.datos.pvpedmod,
    pvPedKitLog: par.datos.pvPedKitLog,
    pvpednombre: txt.datos.pvpednombre,
    pvpeddigit: par.datos.pvpeddigit ?? [],
  };

  /* ── MANGA CORTA POR GRUPO (comentario 17, 2026-12-21) ────────────────
   * Sólo si la misma SKU viaja con mangas distintas: el renglón «MANGA CORTA»
   * dice la partida del NT, las piezas y la talla (`filasDeMangaCorta`: es
   * texto porque el contrato no tiene campo). pvpedmod[i] es el renglón
   * calculado i. Sin manga por grupo no entra aquí y nada cambia. */
  if (txt.datos.cortesDeManga.length > 0)
    json.pvpednombre = [
      ...json.pvpednombre,
      ...filasDeMangaCorta(
        txt.datos.cortesDeManga.flatMap((c) => {
          const i = registro.calculado.renglones.findIndex(
            (r) => r.partidaOrdinal === c.partidaOrdinal && r.renglonOrdinal === c.renglonOrdinal,
          );
          const mod = i >= 0 ? json.pvpedmod[i] : undefined;
          return mod ? [{ numPart: mod.num_part, talla: c.talla, cantidad: c.cantidad }] : [];
        }),
      ),
    ];

  /* ── Coherencia: ref_logo ligados ───────────────────────────────────── */
  const refs = new Set(json.pvcatlogotipos.map((l) => l.ref_logo));
  for (const k of json.pvPedKitLog)
    if (k.ref_logo && !refs.has(k.ref_logo))
      falta(
        "pvPedKitLog.ref_logo",
        `${k.ref_logo} no está en pvcatlogotipos: el SP lo descartaría en el JOIN con @mapLogos`,
      );
  for (const d of json.pvpeddigit)
    if (d.ref_logo && !refs.has(d.ref_logo))
      falta(
        "pvpeddigit.ref_logo",
        `${d.ref_logo} no está en pvcatlogotipos: el SP lo descartaría en el JOIN con @mapLogos`,
      );

  /* ── Cargos sin SKU (express, recorte) ──────────────────────────────── */
  const cargos = partidasDelServidor(registro.solicitud.partidas).flatMap(cargosDe);
  let sinSku = 0;
  for (const c of cargos) {
    if (!(c.monto > 0)) continue;
    sinSku += c.monto;
    falta("pvpedmod.cargo", MOTIVO_CARGO_SIN_SKU(c.concepto, c.monto));
  }

  /* SUPER FAST (Diego, 2026-11-24): NO es cargo sin SKU. El recargo
   * (`cargoFastDelPedido`, pvPrecioSF) va DENTRO del precio unitario de cada
   * bordado de logotipo y de la digitalización (partidas.ts), como lo graba el
   * NT; por eso Σ pvPedKitLog + Σ pvpedmod ya lo traen y cuadran con el
   * subtotal del servidor, que lo suma en `cargos`. */

  /* Textos bordados: desde el 21-oct su cobro es un renglón de pvPedKitLog
   *  (LG006A/LG007A con su `ruta`, partidas.ts) y suma dentro de Σ kit. */
  const textos = 0;
  /* Las cintas no tienen campo propio en los montos del servidor: son lo que
   *  queda del subtotal fuera de prendas, bordados y cargos. */
  const cintas = r2(m.subtotal - m.subtotalPrendas - m.subtotalBordados - m.cargos);
  if (cintas > 0)
    falta(
      "pvpedmod.cintas",
      `las cintas ($${cintas.toFixed(2)}) se cobran y no tienen renglón en el JSON de Usp_InsPedidoPv`,
      "sistemas",
    );

  /* ── Coherencia: Σ renglones = subtotal ─────────────────────────────────
   * Σ pvpedmod INCLUYE la partida DIGITALIZACION (la digitalización cobrada
   * viaja como renglón: `PARTIDA_DIGIT`), así que de los cargos del servidor
   * sólo quedan fuera los que no tienen artículo en el ERP. */
  const esDigit = (x: { clave: string }) => x.clave.startsWith("DIGITALIZ");
  const sumaDigit = r2(
    json.pvpedmod.filter(esDigit).reduce((a, x) => a + x.cantidad * (x.preciou ?? 0), 0),
  );
  const sumaMod = r2(json.pvpedmod.reduce((a, x) => a + x.cantidad * (x.preciou ?? 0), 0));
  const sumaKit = r2(json.pvPedKitLog.reduce((a, k) => a + (k.total ?? 0), 0));
  const suma = r2(sumaMod + sumaKit + textos + cintas + r2(sinSku));
  if (Math.abs(suma - json.pvpedidos.subtotal) > 0.01)
    falta(
      "pvpedidos.subtotal",
      `Σ pvpedmod (${sumaMod}, de ellos ${sumaDigit} de digitalización) + Σ pvPedKitLog (${sumaKit}) + textos (${textos}) + cintas (${cintas}) + cargos sin SKU (${r2(sinSku)}) = ${suma}, y pvpedidos.subtotal es ${json.pvpedidos.subtotal}`,
    );

  /* ── pvpednommod: liga nombre ↔ partida ──────────────────────────────
   * pvpedmod[i] es el renglón calculado i (partidas.ts, uno por talla). */
  const numNombre = (n: number) => String(n).padStart(4, "0");
  const nombresPartidas: JsonPedidoPv["PedidoNombresPartidas"] = [];
  for (const l of txt.datos.ligasNombre) {
    const i = registro.calculado.renglones.findIndex(
      (r) => r.partidaOrdinal === l.partidaOrdinal && r.renglonOrdinal === l.renglonOrdinal,
    );
    const mod = i >= 0 ? json.pvpedmod[i] : undefined;
    if (!mod) {
      falta(
        "pvpednombre.liga",
        `el nombre ${numNombre(l.nombre)} no encontró su renglón (partida ${l.partidaOrdinal}, talla ${l.renglonOrdinal})`,
      );
      continue;
    }
    const ya = nombresPartidas.find(
      (x) =>
        x.num_part === numNombre(l.nombre) &&
        x.kit === mod.num_part &&
        x.clave === mod.clave &&
        x.talla === mod.talla,
    );
    /* Nombre por pieza: la liga trae sus piezas; sin ella, el renglón entero. */
    const piezas = l.cantidad ?? mod.cantidad;
    if (ya) ya.cantidad += piezas;
    else
      nombresPartidas.push({
        num_part: numNombre(l.nombre),
        kit: mod.num_part,
        clave: mod.clave,
        talla: mod.talla,
        cantidad: piezas,
        mc: "N",
      });
  }

  /* ── A LA ESTRUCTURA DE SALIDA (Diego, 2026-10-09; tipos.ts) ─────────── */
  const sol = registro.solicitud;
  /* IVA: la tasa del ERP de la sucursal DEL PEDIDO (Diego, 2026-12-07). */
  const tasaIva = tasaIvaDeSucursal(sol.sucursal || sucursalDelEnvio()).tasa;
  /* El NT no tiene plazo por omisión (plazos-de-entrega.ts). En PRUEBAS sale
   * con el que eligió quien atiende o, si no eligió, «01» (Diego, 2026-10-12);
   * un plazo que la sucursal no tiene vuelve a ser pendiente. */
  const cveEntrega = extras.cveEntrega ?? plazoPorOmision(sucursalDelEnvio());
  const plazoValido =
    cveEntrega != null && plazosDeSucursal(sucursalDelEnvio()).some((p) => p.clave === cveEntrega);
  if (!plazoValido) falta("pedidoEnc.cve_entrega", motivoCveEntrega(sucursalDelEnvio()));
  /* fechaent: la capturada; si no, la que el NT pone sola al elegir el plazo,
   * hoy + sus días HÁBILES (EditorPedido.cs:1387-1402, `fechaDiasHabiles`). */
  const fecha = sol.entrega.fechaEntrega.trim();
  const hoy = extras.hoy ?? new Date(registro.levantadoEn);
  /* v44 · 8A: a la fecha del plazo se le suma la temporada (diciembre +5 días
   * hábiles, Diego 30-nov-2026, `entrega/temporada.ts`). Una fecha CAPTURADA a
   * mano es la que se acordó con el cliente y no se toca. */
  const plazoElegido = plazoValido
    ? (plazosDeSucursal(sucursalDelEnvio()).find((p) => p.clave === cveEntrega) ?? null)
    : null;
  const delServicio = entregaDesdeElServicio(extras.entregaEnVivo);
  /* La base es el plazo REAL de producción (Diego, 30-nov-2026,
   * plazo-de-produccion.ts), no los días del plazo del NT. Sin el servicio en
   * vivo no se sabe el cupo Super Fast de hoy: se supone que entra hoy antes de
   * las 16:00. */
  const modalidadDelPedido = superFastDelPedido(sol.partidas) === "S" ? "super-fast" : "normal";
  const enTampico = new Date(hoy.getTime() + DESFASE_MX_MS);
  const produccion = Number.isNaN(hoy.getTime())
    ? null
    : baseDeProduccion({
        hoy: diaEnTampico(hoy),
        hora: enTampico.getUTCHours(),
        modalidad: modalidadDelPedido,
        personalizado: sol.partidas.some((p) => p.renglones.some((r) => r.bordados.length > 0)),
      });
  const entrega: EntregaDelPedido | null = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ? {
        origen: "capturada",
        plazo: null,
        fechaBase: fecha.replaceAll("-", ""),
        fechaFinal: fecha.replaceAll("-", ""),
        ajustes: [],
      }
    : delServicio
      ? delServicio
      : plazoElegido && produccion
        ? {
            origen: "plazo",
            plazo: {
              clave: plazoElegido.clave,
              descripcion: plazoElegido.descripcion,
              dias: produccion.dias,
            },
            procedimiento: produccion.procedimiento,
            ...aplicarTemporada({
              fechaBase: produccion.fechaBase,
              levantadoEl: diaEnTampico(hoy),
              modalidad: modalidadDelPedido,
            }),
          }
        : null;
  const fechaent = entrega?.fechaFinal ?? null;
  if (!fechaent) falta("pedidoEnc.fechaent", "Sin fecha de entrega capturada.", "captura");

  /* ── Notas para el taller (MenuDeTamano.tsx, `nota` del bordado) ───────
   * La de un logotipo NUEVO va en su observación (pvlogoobserv); la de un
   * logotipo existente o de un texto no tiene columna propia en el NT: va en
   * las observaciones del pedido, con la posición para que el taller la ubique. */
  const notasDeAlta = new Map<string, { donde: string; nota: string }[]>();
  /** Dónde va cada logo nuevo (modelo + posición), con nota o sin ella. */
  const usosDeAlta = new Map<string, Set<string>>();
  const notasDelPedido: string[] = [];
  const llavesConAlta = new Set((entrada.altas ?? []).map((a) => a.llaveDeLogo ?? ""));
  for (const p of sol.partidas)
    for (const ren of p.renglones)
      for (const b of ren.bordados) {
        const nota = (b.nota ?? "").trim();
        const llave = b.modo === "imagen" ? llaveDeLogo(b) : "";
        const donde = `${p.modelo} ${b.posicion}`;
        const esAlta = llave !== "" && llavesConAlta.has(llave);
        if (esAlta) usosDeAlta.set(llave, (usosDeAlta.get(llave) ?? new Set()).add(donde));
        if (!nota) continue;
        if (esAlta) {
          const l = notasDeAlta.get(llave) ?? [];
          if (!l.some((x) => x.donde === donde && x.nota === nota)) l.push({ donde, nota });
          notasDeAlta.set(llave, l);
        } else {
          const quien = b.modo === "imagen" ? b.logo || b.logoNombre : "texto";
          const linea = conSangria(`Taller ${donde} (${quien}): `, nota);
          if (!notasDelPedido.includes(linea)) notasDelPedido.push(linea);
        }
      }
  /* D3 · lado y separación del texto respecto al logotipo: la clave ERP no
   * cambia; Bordados lo lee aquí (texto-separacion.ts). */
  for (const l of observacionesDeSeparacion(sol.partidas))
    if (!notasDelPedido.includes(l)) notasDelPedido.push(l);
  /* v44 P7 · avisos por prenda que la colaboradora confirmó al cliente
   * («Ya se lo dije al cliente», `avisos-prenda/registro.ts`): una línea cada
   * uno, recortada a `TOPE_LINEA_DE_AVISO`. */
  for (const l of observacionesDeAvisos(sol.avisosConfirmados ?? []))
    if (!notasDelPedido.includes(l)) notasDelPedido.push(l);
  /* Digitalización pendiente de logotipo (Diego, 2026-11-04): la leyenda
   * «PENDIENTE DE SUBIR LOGOTIPO» se SUMA a lo que ya haya en pvpedobserv. */
  const observaciones = observacionesComoElNt(
    sol.observaciones,
    observacionesConPendienteDeLogo(notasDelPedido, sol.digitalizaciones ?? []),
  );
  const claseDe = (modelo: string) => PRENDAS.find((p) => p.sku === modelo)?.clase || null;
  const salida: JsonPedidoPv = {
    general: json.general,
    logotipos: json.pvcatlogotipos.map(
      ({ pvlogoautorizacion, pvcatlogohil, tieneImagen, ...l }, i) => {
        const alta = entrada.altas?.[i];
        /* pvlogoobserv es `text` y el NT la pinta en un TextBox de Windows: un
         * salto de la caja «¿Algo más específico?» viaja como CRLF, igual que
         * pvpedobserv (`observacionesComoElNt`); con LF solo se ve pegado. */
        const llave = alta?.llaveDeLogo ?? "";
        const observacion = [
          (alta?.observacion ?? "").trim(),
          ...notasDelLogoNuevo(notasDeAlta.get(llave) ?? [], usosDeAlta.get(llave)?.size ?? 0),
        ]
          .filter((x) => x !== "")
          .join("\n")
          .replace(/\r?\n/g, "\r\n");
        return {
          ...l,
          autorizacion: pvlogoautorizacion[0],
          hilos: pvcatlogohil.map((h) => ({ cve_color: h.cve_color, num: String(h.num) })),
          observacion,
          tieneImagen,
        };
      },
    ),
    pedidoEnc: {
      mc: json.pvpedidos.mc,
      plazo: json.pvpedidos.plazo,
      subtotal: json.pvpedidos.subtotal,
      iva: json.pvpedidos.iva,
      total: json.pvpedidos.total,
      /* spu_Pedidos_Ins_Upd:1342-1379 (definición viva, 2026-10-09): BO si
       * hay renglones en pvpedkitlog, BC con cinta; DE sin logo, EC con cinta. */
      id_direccion: idDireccionDelPedido(json.pvPedKitLog.length > 0, sol.opciones.incluirCinta),
      cve_lp: json.pvpedidos.cve_lp,
      cve_iva: cveIvaDeSucursal(sol.sucursal || sucursalDelEnvio()),
      monto_apartado: json.pvpedidos.monto_apartado,
      fechaent,
      cve_entrega: plazoValido ? cveEntrega : null,
      super_fast: superFastDelPedido(sol.partidas),
      id_origen: ID_ORIGEN_PLATAFORMA,
      id_prospecto: ID_PROSPECTO_DEL_PEDIDO,
      equipo_gen: equipoGenDelPedido(extras.equipoGen),
    },
    PedidoPartidas: json.pvpedmod.map((x) => {
      const total = x.preciou == null ? null : r2(x.cantidad * x.preciou);
      return {
        clave: x.clave,
        talla: x.talla,
        cantidad: x.cantidad,
        preciou: x.preciou,
        iva: total == null ? null : redondear4(total * tasaIva),
        total,
        cve_lp: x.cve_lp,
        cant_tienda: x.cant_tienda,
        cant_almpt: x.cant_almpt,
        num_part: x.num_part,
      };
    }),
    Pedlogos: json.pvPedKitLog.map((k) => ({
      clave: k.clave,
      cantidad: k.cantidad,
      cve_lp: k.cve_lp,
      preciou: k.preciou,
      total: k.total,
      iva: k.total == null ? null : redondear4(k.total * tasaIva),
      ref_logo: k.ref_logo,
      /* Logotipo YA dado de alta (LNxxxxx): el SP lo toma cuando no hay
       * ref_logo (LEFT JOIN + COALESCE, docs/erp/Usp_InsPedidoPv.vivo.sql;
       * Diego 2026-10-12). */
      logo: k.logo,
      cve_posic: k.cve_posic,
      cve_linea: k.cve_linea,
      cve_sublinea: k.cve_sublinea,
      cve_logotipo: k.cve_logotipo,
      cve_gpo_gp: claseDe(k.clave),
      num_part: k.num_part,
      recodificar: k.recodificar,
      sucursal_logo: k.sucursal_logo,
      ...(k.contorno ? { contorno: k.contorno } : {}),
      ruta: k.ruta ?? "",
    })),
    /* SP v4 · pvpedobserv. En tienda sólo las observaciones; a domicilio el
     * domicilio ya validado (textos-entrega.ts) y dir_entrega con el formato de
     * PedidoDireccion.ToString(). Paquetería siempre 3 (la tablet sólo ofrece
     * Entrega Local, como pedido-nt/armar.ts). */
    PedidoObserv: {
      observaciones,
      dir_entrega: sol.entrega.tipo === "DOMICILIO" ? direccionDelErp(sol.entrega) : null,
      codigo_postal: json.pvpedobserv?.codigo_postal ?? null,
      DDireccion1: json.pvpedobserv?.DDireccion1 ?? null,
      DDireccion2: json.pvpedobserv?.DDireccion2 ?? null,
      DNumExterior: json.pvpedobserv?.DNumExterior ?? null,
      DNumInterior: json.pvpedobserv?.DNumInterior ?? null,
      DCiudad: json.pvpedobserv?.DCiudad ?? null,
      DColonia: json.pvpedobserv?.DColonia ?? null,
      DEstado: json.pvpedobserv?.DEstado ?? null,
      Telefono: json.pvpedobserv?.Telefono ?? null,
      Celular: json.pvpedobserv?.Celular ?? null,
      AtencionA: json.pvpedobserv?.AtencionA ?? null,
      Id_Paqueteria: ID_PAQUETERIA_ENTREGA_LOCAL,
      Sucursal: sucursalDelEnvioLocal(),
      RecogerEnSucursal: recogeEnSucursal(sol.entrega),
      FletesCalculados: fletesCalculados(ID_PAQUETERIA_ENTREGA_LOCAL) ?? 0,
    },
    /* SP v4 · pvpednombre: num_part es el consecutivo del nombre (contrato §3). */
    /* 4 dígitos como el NT (spu_Pedidos_Ins_Upd :1276; «0001» en N- 110656). */
    PedidoNombres: json.pvpednombre.map(({ cve_sucursal: _s, ...n }, i) => ({
      num_part: numNombre(i + 1),
      ...n,
    })),
    /* SP v4.3 · pvpednommod: cada nombre con la partida (kit) y talla que lo
     *  llevan, cantidad = piezas (spu_Pedidos_Ins_Upd :1264-1305). */
    PedidoNombresPartidas: nombresPartidas,
    /* SP v4 · pvpeddigit: la partida DIGITALIZACIO y su logotipo. */
    PedidoDigit: json.pvpeddigit.map((d) => ({
      num_part: d.num_part,
      ref_logo: d.ref_logo,
      logo: d.logo,
    })),
  };
  for (const [i, k] of salida.Pedlogos.entries())
    if (!k.cve_gpo_gp)
      falta(
        `Pedlogos[${i}].cve_gpo_gp`,
        `el modelo ${k.clave} no tiene clase en el catálogo oficial`,
      );

  /* Desde el SP v4 (21-oct) domicilio, textos bordados y liga de la
   * digitalización SÍ viajan (PedidoObserv, PedidoNombres, PedidoDigit): sus
   * pendientes cuentan igual que los demás. */
  const finalesRenombrados = [
    ...pendientes.map((p) => ({ ...p, campo: campoDeSalida(p.campo) })),
    ...cortesDelSp(salida),
  ];

  const z = JsonPedidoPvZ.safeParse(salida);
  if (!z.success)
    for (const i of z.error.issues.slice(0, 10))
      finalesRenombrados.push({
        campo: `json.${i.path.join(".")}`,
        motivo: `no cumple la estructura de salida: ${i.message}`,
        tipo: "plataforma",
      });

  return {
    json: salida,
    entrega,
    pendientes: finalesRenombrados,
    listoParaEnviar: z.success && !finalesRenombrados.some(bloqueaElEnvio),
  };
}

/** SANGRÍA DE UNA NOTA DE VARIOS RENGLONES (2026-11-13, PB 10651). En el
 *  TextBox del NT el renglón que sigue a un salto queda pegado al margen y se
 *  lee como otra nota suelta: los renglones 2..n llevan sangría, para que se
 *  vea que son de la nota cuyo encabezado (modelo y posición) está arriba. */
export const SANGRIA_DE_NOTA = "    ";
export function conSangria(encabezado: string, nota: string): string {
  const [primero = "", ...resto] = nota.trim().split(/\r?\n/);
  return [encabezado + primero.trim(), ...resto.map((r) => SANGRIA_DE_NOTA + r.trim())].join("\n");
}

/** Las notas de UN logotipo nuevo para su pvlogoobserv (2026-11-13, PB537).
 *  Antes se juntaban con « · » y Diseño no sabía de qué posición era cada una.
 *  Logo en un solo lugar con una sola nota: viaja tal cual (así quedó PB537).
 *  Logo en más de un lugar o con más de una nota: cada nota abre con
 *  «<modelo> <posición>: », en su propio renglón, y sus renglones siguientes
 *  van con sangría. */
export function notasDelLogoNuevo(
  notas: readonly { donde: string; nota: string }[],
  lugares: number,
): string[] {
  if (notas.length === 0) return [];
  if (notas.length === 1 && lugares <= 1) return [notas[0]!.nota];
  return notas.map((x) => conSangria(`${x.donde}: `, x.nota));
}

/** pvpedobserv.observaciones COMO LA GUARDA EL NT (2026-10-23).
 *  SELECT sobre pvpedobserv real: un solo renglón por pedido; en MO (folio >
 *  59000) 1 660 de 1 680 empiezan con la leyenda «Una vez facturado…» en
 *  renglones CRLF y 0 la llevan después de otra nota; las notas de la
 *  vendedora van DESPUÉS, separadas por una línea en blanco (N- 110751:
 *  «…este apartado.\r\n\r\nSOLO SE LE DEBEN LAS BORDADAS.»).
 *  Antes: si la vendedora borraba la leyenda pero había nota del estudio, la
 *  leyenda se perdía (el SP sólo la pone cuando llega vacío, vivo.sql:425-427),
 *  y los bloques iban con un solo LF. */
export function observacionesComoElNt(
  capturadas: string,
  notasDelPedido: readonly string[],
): string | null {
  const crlf = (s: string) => s.replace(/\r?\n/g, "\r\n");
  const propias = capturadas.trim();
  if (propias === "" && notasDelPedido.length === 0) return null;
  const leyenda = propias === "" ? OBSERVACIONES_DEFAULT : propias;
  return [leyenda, notasDelPedido.join("\n")]
    .filter((x) => x !== "")
    .map(crlf)
    .join("\r\n\r\n");
}

/** RIESGOS DE CORTE DEL SP, VALIDADOS AQUÍ (Sistemas 2026-10-23: el SP no se
 *  toca). Ancho real de la columna destino (INFORMATION_SCHEMA, 23-oct):
 *  pvpedidos.agente 15 (el SP lo lee con 45: el INSERT falla y se deshace
 *  todo), refLogo 10 (el SP lo corta en silencio y dos refs pueden chocar),
 *  pvpedidos.cve_iva 2 y cve_entrega 2 (sin ancho en el SP: el INSERT falla). */
export function cortesDelSp(json: {
  general: { agente: string };
  logotipos: readonly { ref_logo: string }[];
  pedidoEnc: { cve_iva: string | null; cve_entrega: string | null };
}): Pendiente[] {
  const p: Pendiente[] = [];
  const largo = (campo: string, v: string | null | undefined, max: number, efecto: string) => {
    if (v != null && v.length > max)
      p.push({
        campo,
        motivo: `«${v}» mide ${v.length} caracteres y el NT admite ${max}: ${efecto}`,
        tipo: "plataforma",
      });
  };
  largo("general.agente", json.general.agente, 15, "el SP fallaría al escribir el pedido");
  for (const l of json.logotipos)
    largo(
      "logotipos.ref_logo",
      l.ref_logo,
      10,
      "el SP lo cortaría y podría ligarlo a otro logotipo",
    );
  largo("pedidoEnc.cve_iva", json.pedidoEnc.cve_iva, 2, "el SP fallaría al escribir el pedido");
  largo(
    "pedidoEnc.cve_entrega",
    json.pedidoEnc.cve_entrega,
    2,
    "el SP fallaría al escribir el pedido",
  );
  return p;
}

/** El campo de un pendiente con los nombres de la estructura de salida. */
export function campoDeSalida(campo: string): string {
  return campo
    .replace(/^pvcatlogotipos/, "logotipos")
    .replace(/\.?pvlogoautorizacion/, (m) => (m.startsWith(".") ? ".autorizacion" : "autorizacion"))
    .replace(/\.?pvcatlogohil/, (m) => (m.startsWith(".") ? ".hilos" : "hilos"))
    .replace(/^pvpedidos/, "pedidoEnc")
    .replace(/^pvpedmod/, "PedidoPartidas")
    .replace(/^pvPedKitLog/, "Pedlogos")
    .replace(/^pvpedobserv/, "PedidoObserv")
    .replace(/^pvpednombre/, "PedidoNombres")
    .replace(/^pvpeddigit/, "PedidoDigit");
}

/** Un pendiente en palabras de mostrador: «Campo — motivo». */
export function pendienteEnClaro(p: Pendiente): string {
  return `${p.campo} — ${p.motivo}`;
}
