import { cargosDe } from "@/lib/calculo";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import { seccionEncabezado } from "./encabezado";
import { seccionLogotipos } from "./logotipos";
import { seccionPartidas, type ExistenciaAlmPt } from "./partidas";
import { seccionTextosEntrega } from "./textos-entrega";
import {
  bloqueaElEnvio,
  JsonPedidoPvZ,
  type EntradaPedidoPv,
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
  /** Existencia disponible en ALM PT (NORTE) por SKU de 15. Un `Record` o
   *  una función; `null` = el ERP no respondió. */
  existenciasAlmPt?: Readonly<Record<string, number>> | ExistenciaAlmPt | null;
  /** Por qué no hay existencias (el ERP no respondió, sin bridge…). */
  motivoSinExistencias?: string;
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
  const ex = extras.existenciasAlmPt;
  const existencia: ExistenciaAlmPt | undefined =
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
    falta("pvpedmod.cant_almpt", extras.motivoSinExistencias, "erp");

  const json: JsonPedidoPv = {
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

  const z = JsonPedidoPvZ.safeParse(json);
  if (!z.success)
    for (const i of z.error.issues.slice(0, 10))
      falta(`json.${i.path.join(".")}`, `no cumple el contrato del SP: ${i.message}`);

  return {
    json,
    pendientes,
    listoParaEnviar: z.success && !pendientes.some(bloqueaElEnvio),
  };
}

/** Un pendiente en palabras de mostrador: «Campo — motivo». */
export function pendienteEnClaro(p: Pendiente): string {
  return `${p.campo} — ${p.motivo}`;
}
