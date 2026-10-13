import { cargosDe } from "@/lib/calculo";
import { redondear4 } from "@/lib/centavos";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { idDireccionDelPedido } from "@/lib/erp/entrega-domicilio";
import { IVA_FIJO, SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import {
  CVE_ENTREGA_DE_PRUEBAS,
  motivoCveEntrega,
  plazosDeSucursal,
} from "@/lib/erp/plazos-de-entrega";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import { seccionEncabezado } from "./encabezado";
import { seccionLogotipos } from "./logotipos";
import { seccionPartidas, type ExistenciaDelSku, type Existencias } from "./partidas";
import { seccionTextosEntrega } from "./textos-entrega";
import {
  bloqueaElEnvio,
  JsonPedidoPvZ,
  type EntradaPedidoPv,
  type JsonInternoPv,
  type JsonPedidoPv,
  type Pendiente,
  type TipoDePendiente,
} from "./tipos";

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
  /** Por qué no hay existencias (el ERP no respondió, sin bridge…). */
  motivoSinExistencias?: string;
  /** El plazo (cve_entrega) que eligió quien atiende; sin él, el de PRUEBAS. */
  cveEntrega?: string | null;
};

export type PedidoPvArmado = {
  json: JsonPedidoPv;
  pendientes: Pendiente[];
  /** Sin pendientes de captura ni de plataforma (sistemas/erp son avisos). */
  listoParaEnviar: boolean;
};

const r2 = (n: number): number => Math.round(n * 100) / 100;

export const MOTIVO_CARGO_SIN_SKU = (concepto: string, monto: number) =>
  `«${concepto}» ($${monto.toFixed(2)}) no tiene artículo de servicio en el ERP (IV00101 sin SKU de express ni de recorte de manga, consultado 2026-10-08): no viaja como partida de pvpedmod y su monto es de demostración`;

export function armarPedidoPv(
  entrada: EntradaPedidoPv,
  extras: ExtrasPedidoPv = {},
): PedidoPvArmado {
  const { registro } = entrada;
  const m = registro.calculado.montos;
  const ex = extras.existencias;
  const existencia: Existencias | undefined =
    typeof ex === "function" ? ex : ex ? (sku) => ex[sku] : undefined;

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

  /* ── Textos bordados: el servidor los cobra dentro de los bordados, pero
   *    pvpednombre no lleva precio. ──────────────────────────────────── */
  let textos = 0;
  if (registro.solicitud.opciones.incluirLogo)
    for (const rc of registro.calculado.renglones) {
      const ren =
        registro.solicitud.partidas[rc.partidaOrdinal - 1]?.renglones[rc.renglonOrdinal - 1];
      for (const b of ren?.bordados ?? [])
        if (b.modo !== "imagen") {
          const s = rc.bordados?.find((x) => x.posicion === b.posicion);
          if (s) textos += s.precioUnitario * rc.cantidad;
        }
    }
  textos = r2(textos);
  if (textos > 0)
    falta(
      "pvpednombre.precio",
      `el texto bordado se cobra ($${textos.toFixed(2)} en el subtotal) y pvpednombre no lleva precio: falta confirmar con Sistemas en qué renglón del NT viaja ese monto`,
      "sistemas",
    );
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

  /* ── A LA ESTRUCTURA DE SALIDA (Diego, 2026-10-09; tipos.ts) ─────────── */
  const sol = registro.solicitud;
  const fecha = sol.entrega.fechaEntrega.trim();
  const fechaent = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.replaceAll("-", "") : null;
  if (!fechaent) falta("pedidoEnc.fechaent", "Sin fecha de entrega capturada.", "captura");
  /* El NT no tiene plazo por omisión (plazos-de-entrega.ts). En PRUEBAS sale
   * con el que eligió quien atiende o, si no eligió, «01» (Diego, 2026-10-12);
   * un plazo que la sucursal no tiene vuelve a ser pendiente. */
  const cveEntrega =
    extras.cveEntrega ?? (SUCURSAL_DEL_ENVIO === "PRUEBAS" ? CVE_ENTREGA_DE_PRUEBAS : null);
  const plazoValido =
    cveEntrega != null && plazosDeSucursal(SUCURSAL_DEL_ENVIO).some((p) => p.clave === cveEntrega);
  if (!plazoValido) falta("pedidoEnc.cve_entrega", motivoCveEntrega(SUCURSAL_DEL_ENVIO));
  const claseDe = (modelo: string) => PRENDAS.find((p) => p.sku === modelo)?.clase || null;
  const salida: JsonPedidoPv = {
    general: json.general,
    logotipos: json.pvcatlogotipos.map(
      ({ pvlogoautorizacion, pvcatlogohil, tieneImagen, ...l }) => ({
        ...l,
        autorizacion: pvlogoautorizacion[0],
        hilos: pvcatlogohil.map((h) => ({ cve_color: h.cve_color, num: String(h.num) })),
        tieneImagen,
      }),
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
      cve_iva: String(Math.round(IVA_FIJO * 100)),
      monto_apartado: json.pvpedidos.monto_apartado,
      fechaent,
      cve_entrega: plazoValido ? cveEntrega : null,
    },
    PedidoPartidas: json.pvpedmod.map((x) => {
      const total = x.preciou == null ? null : r2(x.cantidad * x.preciou);
      return {
        clave: x.clave,
        talla: x.talla,
        cantidad: x.cantidad,
        preciou: x.preciou,
        iva: total == null ? null : redondear4(total * IVA_FIJO),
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
      iva: k.total == null ? null : redondear4(k.total * IVA_FIJO),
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
    })),
  };
  for (const [i, k] of salida.Pedlogos.entries())
    if (!k.cve_gpo_gp)
      falta(
        `Pedlogos[${i}].cve_gpo_gp`,
        `el modelo ${k.clave} no tiene clase en el catálogo oficial`,
      );

  /* Lo que la estructura nueva no lleva: sus pendientes ya no aplican y, si
   * el pedido trae ese dato, se avisa (no bloquea) para que no se pierda en
   * silencio. */
  const FUERA = ["pvpedobserv", "pvpednombre", "pvpeddigit"];
  const finales = pendientes.filter((p) => !FUERA.some((s) => p.campo.startsWith(s)));
  const aviso = (campo: string, motivo: string) =>
    finales.push({ campo, motivo, tipo: "sistemas" });
  if (sol.entrega.tipo === "DOMICILIO")
    aviso(
      "pedidoEnc.id_direccion",
      "Entrega a domicilio: la estructura de salida no lleva el domicilio (antes pvpedobserv)",
    );
  if (json.pvpednombre.length > 0)
    aviso(
      "PedidoPartidas.textos",
      `${json.pvpednombre.length} texto(s) bordado(s) sin sección en la estructura de salida (antes pvpednombre)`,
    );
  if (json.pvpeddigit.length > 0)
    aviso(
      "PedidoPartidas.DIGITALIZACIO",
      "La digitalización viaja como partida, pero su liga al logotipo no tiene sección en la estructura de salida (antes pvpeddigit)",
    );
  const finalesRenombrados = finales.map((p) => ({ ...p, campo: campoDeSalida(p.campo) }));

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
    pendientes: finalesRenombrados,
    listoParaEnviar: z.success && !finalesRenombrados.some(bloqueaElEnvio),
  };
}

/** El campo de un pendiente con los nombres de la estructura de salida. */
export function campoDeSalida(campo: string): string {
  return campo
    .replace(/^pvcatlogotipos/, "logotipos")
    .replace(/\.?pvlogoautorizacion/, (m) => (m.startsWith(".") ? ".autorizacion" : "autorizacion"))
    .replace(/\.?pvcatlogohil/, (m) => (m.startsWith(".") ? ".hilos" : "hilos"))
    .replace(/^pvpedidos/, "pedidoEnc")
    .replace(/^pvpedmod/, "PedidoPartidas")
    .replace(/^pvPedKitLog/, "Pedlogos");
}

/** Un pendiente en palabras de mostrador: «Campo — motivo». */
export function pendienteEnClaro(p: Pendiente): string {
  return `${p.campo} — ${p.motivo}`;
}
