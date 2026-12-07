import { aCentavos, redondear, redondear4 } from "@/lib/centavos";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { agenteDeLaSesion, usuarioDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import { listaDelErp } from "@/lib/erp/pedido-nt/armar";
import { claveDelPedido, PLAZO_CLIENTE_NUEVO } from "@/lib/erp/pedido-pv/alta-cliente";
import type {
  EntradaPedidoPv,
  Pendiente,
  Seccion,
  TipoDePendiente,
} from "@/lib/erp/pedido-pv/tipos";

/* EL ENCABEZADO DEL PEDIDO · llave `pvpedidos` de `Usp_InsPedidoPv`.
 *
 * Contrato y decisiones: `docs/erp/pedido-pv-contrato.md` (Diego, 2026-10-08).
 * El SP hace `JSON_VALUE(@json,'$.pvpedidos.<campo>')` campo por campo (bloque
 * 2.1, hoy comentado en la definición viva): no declara tipos en un WITH y NO
 * recalcula nada —ni plazo, ni lista, ni montos—; inserta lo que llega. Por eso
 * cada monto se valida aquí contra lo que calculó el servidor
 * (`registro.calculado`), nunca contra la tablet.
 *
 *   cve_sucursal  PRUEBAS fijo (`SUCURSAL_DEL_ENVIO`).
 *   cve_cte       clave del cliente en el NT; sin alta → pendiente.
 *   agente/qgenera JBARRIOS (`AGENTE_FIJO` / `USUARIO_DEL_ERP`).
 *   mc            'S' con «todo manga corta» o cualquier renglón con manga
 *                 corta o corte; misma regla que `pedido-nt/armar.ts:355,409`
 *                 (bloqueada por Diego).
 *   plazo         condición de pago del cliente (GP `RM00101.PYMTRMID`, la
 *                 trae la ficha: `ficha-del-cliente.ts` → `condicionPago`).
 *   subtotal      2 decimales; iva = redondear4(subtotal × tasa), con la tasa
 *                 del ERP de la sucursal DEL PEDIDO (`tasaIvaDeSucursal`,
 *                 Diego 2026-12-07; ya no 16 % fijo);
 *   total         redondear2(subtotal + iva).
 *   cve_lp        ID de lista del ERP (`listaDelErp`) de las PRENDAS; la del
 *                 bordado (`listaBordado`) no decide el encabezado.
 *   facturado     null (lo llena el ERP al facturar).
 *   monto_apartado 2 decimales; > 0 y ≤ total. */

export type PvPedidos = {
  cve_sucursal: string;
  cve_cte: string | null;
  agente: string;
  qgenera: string;
  mc: "S" | "N";
  plazo: string | null;
  subtotal: number;
  iva: number;
  total: number;
  cve_lp: string | null;
  facturado: null;
  monto_apartado: number;
};

/** ¿Tiene a lo más `n` decimales? (sin ruido de coma flotante) */
const conDecimales = (x: number, n: number): boolean =>
  Number.isFinite(x) && Math.abs(x * 10 ** n - Math.round(x * 10 ** n)) < 1e-6;

export function seccionEncabezado(entrada: EntradaPedidoPv): Seccion<PvPedidos> {
  const { registro } = entrada;
  const sol = registro.solicitud;
  const m = registro.calculado.montos;
  const pendientes: Pendiente[] = [];
  const falta = (campo: string, motivo: string, tipo: TipoDePendiente = "plataforma") =>
    pendientes.push({ campo, motivo, tipo });

  /* ── Cliente ── */
  /* Cliente nuevo: la clave del alta (spu_GuardaCliente, `alta-cliente.ts`),
   * que el bridge da de alta antes del pedido. */
  const cve_cte = claveDelPedido(sol.cliente);
  if (!cve_cte)
    falta(
      "pvpedidos.cve_cte",
      "El cliente no tiene clave en el NT: hay que darlo de alta primero.",
      "captura",
    );

  /* ── Plazo: el SP no lo recalcula; viaja la condición de pago del cliente. */
  /* Cliente nuevo: el alta le pone PYMTRMID 'CONTADO' (spu_GuardaCliente.sql:113). */
  const plazo = sol.condicionPago.trim() || (sol.cliente.registrado ? null : PLAZO_CLIENTE_NUEVO);
  if (!plazo)
    falta(
      "pvpedidos.plazo",
      "Sin condición de pago del cliente (RM00101.PYMTRMID): la ficha del ERP no la trajo.",
      "erp",
    );

  /* ── Manga corta (pedido-nt/armar.ts:355,409) ── */
  const hayMangaCorta = sol.partidas.some((p) =>
    p.renglones.some((x) => x.manga === "Corta" || x.recorte),
  );
  const mc = sol.opciones.todoMC || hayMangaCorta ? "S" : "N";

  /* ── Lista del encabezado: la del PEDIDO (la del cliente) ──
   * Cada partida guarda la suya en pvpedmod.cve_lp. Medido en el NT vivo
   * (pedidos desde 2026-09-01): con todas las partidas en DISTRIBUID el
   * encabezado dice MENUDEO en 2,459 de 2,494 pedidos, y con listas mezcladas
   * igual (entrenamiento de pedidos, 2026-10-27). Sin lista del pedido, la de
   * las prendas si es una sola. */
  const listas = [...new Set(registro.calculado.renglones.map((r) => listaDelErp(r.lista)))];
  let cve_lp: string | null = null;
  if (sol.lista) cve_lp = listaDelErp(sol.lista);
  else if (listas.length === 1) cve_lp = listas[0] ?? null;
  else if (listas.length === 0)
    falta("pvpedidos.cve_lp", "El pedido no tiene renglones de prenda.", "captura");
  else
    falta(
      "pvpedidos.cve_lp",
      `Las prendas vienen en ${listas.length} listas (${listas.join(", ")}) y el pedido no trae la lista del cliente para el encabezado.`,
    );

  /* ── Montos: del servidor, y validados entre sí ── */
  const subtotal = redondear(m.subtotal);
  const tasa = tasaIvaDeSucursal(sol.sucursal || sucursalDelEnvio()).tasa;
  const iva = redondear4(subtotal * tasa);
  const total = redondear(subtotal + iva);
  const monto_apartado = redondear(m.apartado);

  if (m.ivaNt !== undefined && Math.round(m.ivaNt * 1e4) !== Math.round(iva * 1e4))
    falta(
      "pvpedidos.iva",
      `El IVA a 4 decimales del servidor (${m.ivaNt}) no es redondear4(${subtotal} × ${tasa}) = ${iva}.`,
    );
  if (m.tasaIva !== tasa)
    falta(
      "pvpedidos.iva",
      `La tasa del servidor (${m.tasaIva}) no es la que el ERP le tiene a la sucursal ${sol.sucursal} (${tasa}).`,
    );
  if (aCentavos(total) !== aCentavos(m.total))
    falta(
      "pvpedidos.total",
      `subtotal + IVA a 4 decimales da ${total} y el servidor cobró ${m.total}.`,
    );

  /* subtotal = Σ prendas + Σ bordados cobrados (+ cargos), renglón por renglón. */
  const centavosPrendas = registro.calculado.renglones.reduce(
    (a, r) => a + aCentavos(r.precioUnitario * r.cantidad),
    0,
  );
  const sinPrecioDeBordado = registro.calculado.renglones.some(
    (r) =>
      !r.bordados &&
      (sol.partidas[r.partidaOrdinal - 1]?.renglones[r.renglonOrdinal - 1]?.bordados.length ?? 0) >
        0,
  );
  const centavosBordados = sol.opciones.incluirLogo
    ? registro.calculado.renglones.reduce(
        (a, r) =>
          a + (r.bordados ?? []).reduce((b, x) => b + aCentavos(x.precioUnitario * r.cantidad), 0),
        0,
      )
    : 0;
  const centavosCargos = aCentavos(m.cargos);
  if (sinPrecioDeBordado)
    falta(
      "pvpedidos.subtotal",
      "Hay renglones guardados sin el precio de sus bordados (registro anterior al 2026-10-06): el subtotal no se puede cuadrar.",
    );
  else if (centavosPrendas + centavosBordados + centavosCargos !== aCentavos(subtotal))
    falta(
      "pvpedidos.subtotal",
      `El subtotal del servidor (${subtotal}) no es Σ prendas (${centavosPrendas / 100}) + Σ bordados (${centavosBordados / 100}) + cargos (${centavosCargos / 100}).`,
    );
  /* Los cargos (m.cargos) son digitalización + express + recorte. La
   * digitalización SÍ viaja (partida DIGITALIZACION de pvpedmod); express y
   * recorte no tienen artículo en el ERP y `armar.ts` los declara uno por uno
   * con su monto (MOTIVO_CARGO_SIN_SKU). La conciliación Σ renglones = subtotal
   * vive en `armar.ts`, que ve las cuatro secciones. */

  /* Apartado: reglas del ERP, > 0 y ≤ total. */
  if (!(monto_apartado > 0))
    falta(
      "pvpedidos.monto_apartado",
      "El apartado es $0: el ERP exige un anticipo mayor a cero.",
      "captura",
    );
  else if (aCentavos(monto_apartado) > aCentavos(total))
    falta(
      "pvpedidos.monto_apartado",
      `El apartado (${monto_apartado}) es mayor que el total (${total}).`,
      "captura",
    );

  for (const [campo, x, n] of [
    ["subtotal", subtotal, 2],
    ["iva", iva, 4],
    ["total", total, 2],
    ["monto_apartado", monto_apartado, 2],
  ] as const)
    if (!conDecimales(x, n)) falta(`pvpedidos.${campo}`, `${x} no cabe en ${n} decimales exactos.`);

  return {
    datos: {
      cve_sucursal: sucursalDelEnvio(),
      cve_cte,
      agente: agenteDeLaSesion(),
      qgenera: usuarioDeLaSesion(),
      mc,
      plazo,
      subtotal,
      iva,
      total,
      cve_lp,
      facturado: null,
      monto_apartado,
    },
    pendientes,
  };
}
