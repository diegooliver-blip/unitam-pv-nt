import { Fragment, useState } from "react";
import {
  Save, Eye, Mail, MessageSquare, XCircle, Zap, Shirt, Wrench, FilePlus, FileText,
  Pencil, Copy, Recycle, ChevronsDownUp, ChevronsUpDown, Trash2, Plus, Search,
  UserPlus, IdCard, Truck, ListOrdered, ChevronDown, ChevronRight, Lock, Sparkles,
} from "lucide-react";
import {
  CONDICIONES_PAGO, ESTATUS, LISTAS_PRECIOS, POSICIONES_BORDADO, SUCURSALES,
  TAMANOS_LOGOTIPO, TIPOS_DOCUMENTO, TIPOS_PERSONALIZACION, formatoMXN,
} from "@/lib/datos-reales";
import {
  cantidadDePartida, importeDePartida, usePedidoErp, type Opciones,
} from "@/lib/pedido-erp";
import { SelectorProductos } from "./SelectorProductos";
import { ModalObservaciones } from "./ModalObservaciones";

/* Menú real del ERP: los 24 ítems de Ventas más las tres secciones pendientes. */
export const MENU_VENTAS = [
  ["Cotizaciones", "Pedidos", "Facturas", "Consulta de Pedido", "Pedidos Mensuales", "Pedidos PickUp"],
  ["Solicitud de Logotipos", "Autorizaciones de Logotipos"],
  ["Diario Ventas", "Cierre Diario", "Centralizador de Ventas", "Venta por Sucursal",
   "Vendedor Personalizado", "Comisiones", "Venta Concentrado"],
  ["Top 10 CEDIS", "Top Ventas Domicilio", "Top Ciudad en $", "Top Ciudad en Pzas.",
   "Top Supervisor", "Calendario de Ventas", "Cancelaciones por Supervisor",
   "Liquidaciones por Supervisor", "Venta por Lista"],
] as const;

const ETAPA_COLOR: Record<string, string> = {
  Administrativo: "bg-brand-100 text-brand-950",
  Almacen: "bg-azure/15 text-azure",
  Produccion: "bg-accent/30 text-accent-foreground",
  Calidad: "bg-warning/25 text-warning-foreground",
  Distribucion: "bg-azure/15 text-azure",
  Logistica: "bg-azure/20 text-azure",
  Entrega: "bg-success/20 text-success",
  Fin: "bg-success/20 text-success",
  Excepcion: "bg-destructive/15 text-destructive",
  Sin_clasificar: "bg-muted text-muted-foreground",
};

const OPCIONES_ETIQUETA: ReadonlyArray<readonly [keyof Opciones, string]> = [
  ["surtirParcial", "Surtir Parcial"],
  ["prendasDanadas", "P. Dañadas"],
  ["todoMC", "Todo MC"],
  ["ivaDesglosado", "IVA Desglosado"],
  ["incluirLogo", "Incluir $ logotipo"],
  ["incluirCinta", "Incluir $ cinta"],
];

const COLS_PARTIDA = ["POS", "SKU / Modelo", "MC", "Grupo", "Lista de Precios", "Cant.",
  "P. Unitario", "Prendas", "Bordado", "Cintas", "Importe", "IVA", "Subtotal"] as const;

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-r border-border px-3 last:border-r-0">
      <div className="flex flex-wrap items-center gap-1">{children}</div>
      <p className="text-center text-[9px] font-bold tracking-wider text-muted-foreground uppercase">
        {titulo}
      </p>
    </div>
  );
}

function Accion({
  icono: Icono, children, onClick, tono = "normal", disabled,
}: {
  icono: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  children: string; onClick?: () => void; tono?: "normal" | "primario" | "peligro";
  disabled?: boolean;
}) {
  const estilo =
    tono === "primario"
      ? "border-primary bg-primary text-primary-foreground"
      : tono === "peligro"
        ? "border-border bg-card text-destructive"
        : "border-border bg-card text-foreground";
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} title={children}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${estilo}`}
    >
      <Icono className="size-4 shrink-0" strokeWidth={2.2} />
      <span className="hidden sm:inline">{children}</span>
    </button>
  );
}

function Campo({
  etiqueta, valor, onChange, placeholder, bloqueado, ancho, icono: Icono, acciones,
}: {
  etiqueta: string; valor: string; onChange?: (v: string) => void; placeholder?: string;
  bloqueado?: boolean; ancho?: boolean;
  icono?: React.ComponentType<{ className?: string }>; acciones?: React.ReactNode;
}) {
  return (
    <label className={ancho ? "sm:col-span-2" : undefined}>
      <span className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
        {bloqueado && <Lock className="size-2.5" />}
        {etiqueta}
      </span>
      <span className="flex gap-1">
        <span className="relative min-w-0 flex-1">
          {Icono && (
            <Icono className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          )}
          <input
            value={valor} readOnly={bloqueado} placeholder={placeholder ?? "Sin capturar"}
            onChange={(e) => onChange?.(e.target.value)}
            className={`w-full rounded-lg border px-2.5 py-2 text-sm outline-none ${Icono ? "pl-8" : ""} ${
              bloqueado
                ? "cursor-default border-border bg-secondary text-muted-foreground"
                : "border-input bg-background focus:border-primary focus:ring-2 focus:ring-ring/25"
            }`}
          />
        </span>
        {acciones}
      </span>
    </label>
  );
}

export function NuevoPedido() {
  const p = usePedidoErp();
  const [modal, setModal] = useState<null | "productos" | "observaciones" | "lista">(null);
  const [tab, setTab] = useState<"resumen" | "cintas" | "entregas">("resumen");
  const [bordadoSel, setBordadoSel] = useState<string | null>(null);

  const { encabezado: e, opciones, partidas, bordados, totales: t, seleccion } = p;
  const estatus = ESTATUS.find((x) => x.codigo === e.estatus);
  const sucursal = SUCURSALES.find((s) => s.clave === e.sucursal);
  const bordado = bordados.find((b) => b.id === bordadoSel) ?? bordados[0];

  const alternar = (id: string) =>
    p.setSeleccion(seleccion.includes(id) ? seleccion.filter((x) => x !== id) : [...seleccion, id]);

  return (
    <div className="flex min-h-0 flex-col">
      {/* ── Ribbon ─────────────────────────────────────────────────────────── */}
      <div className="shrink-0 overflow-x-auto border-b border-border bg-secondary/70">
        <div className="flex w-max items-stretch py-2">
          <Grupo titulo="Pedido">
            <Accion icono={Save} tono="primario">Guardar</Accion>
            <Accion icono={Eye}>Vista Previa</Accion>
            <Accion icono={Mail}>Enviar Correo</Accion>
            <Accion icono={MessageSquare} onClick={() => setModal("observaciones")}>Observ.</Accion>
            <Accion icono={XCircle} tono="peligro" onClick={p.reiniciar}>Cancelar</Accion>
          </Grupo>
          <Grupo titulo="Partidas">
            <Accion icono={Zap}>Super Fast</Accion>
            <Accion icono={Shirt} tono="primario" onClick={() => setModal("productos")}>
              Agregar Prenda
            </Accion>
            <Accion icono={Wrench}>Agregar Servicio</Accion>
            <Accion icono={FilePlus}>Complemento</Accion>
            <Accion icono={FileText}>Cotización</Accion>
            <Accion icono={Pencil} disabled={seleccion.length !== 1}>Editar</Accion>
            <Accion icono={Copy} disabled={!seleccion.length} onClick={() => p.duplicarPartidas(seleccion)}>
              Duplicar
            </Accion>
            <Accion icono={Recycle} disabled={!seleccion.length} onClick={() => p.duplicarPartidas(seleccion)}>
              Reutilizar
            </Accion>
            <Accion icono={ChevronsUpDown} onClick={() => p.expandirTodas(true)}>Expander</Accion>
            <Accion icono={ChevronsDownUp} onClick={() => p.expandirTodas(false)}>Contraer</Accion>
            <Accion icono={Trash2} tono="peligro" disabled={!seleccion.length}
              onClick={() => p.eliminarPartidas(seleccion)}>Eliminar</Accion>
          </Grupo>
          <Grupo titulo="Opciones">
            {OPCIONES_ETIQUETA.map(([k, etiqueta]) => (
              <label key={k}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold">
                <input type="checkbox" checked={opciones[k]} onChange={() => p.toggle(k)}
                  className="size-3.5 accent-[var(--primary)]" />
                {etiqueta}
              </label>
            ))}
            <Accion icono={Recycle} onClick={() => p.toggle("recuperar")}>Recuperar</Accion>
            <Accion icono={ListOrdered} onClick={() => setModal("lista")}>Cambiar Lista</Accion>
          </Grupo>
        </div>
      </div>

      {/* ── Encabezado + totales ───────────────────────────────────────────── */}
      <div className="grid gap-4 border-b border-border px-4 py-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Campo etiqueta="Cliente" valor={e.cliente} icono={Search} ancho
            onChange={(v) => p.setEncabezado({ cliente: v })}
            placeholder="Buscar cliente por nombre o clave"
            acciones={
              <>
                <button type="button" title="Nuevo cliente"
                  className="grid w-10 shrink-0 place-items-center rounded-lg border border-primary bg-primary text-primary-foreground">
                  <UserPlus className="size-4" />
                </button>
                <button type="button" title="Ver perfil del cliente"
                  className="grid w-10 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground">
                  <IdCard className="size-4" />
                </button>
              </>
            } />
          <Campo etiqueta="RFC" valor={e.rfc} onChange={(v) => p.setEncabezado({ rfc: v.toUpperCase() })}
            placeholder="RFC-RETIRADO" />
          <Campo etiqueta="Prospecto" valor={e.prospecto} icono={Search}
            onChange={(v) => p.setEncabezado({ prospecto: v })} />
          <Campo etiqueta="Ord. Compra" valor={e.ordenCompra}
            onChange={(v) => p.setEncabezado({ ordenCompra: v })} />

          <label>
            <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Entrega
            </span>
            <span className="flex gap-1">
              <select value={e.entrega} onChange={(ev) => p.setEncabezado({ entrega: ev.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary">
                <option value="TIENDA">Recoger en tienda</option>
                <option value="DOMICILIO">Envío a domicilio</option>
              </select>
              <button type="button" title="Detalle de entrega y fletes" onClick={() => setModal("observaciones")}
                className="grid w-10 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground">
                <Truck className="size-4" />
              </button>
            </span>
          </label>

          <Campo etiqueta="Paquetería" valor={p.direccion.paqueteria || "NA"} bloqueado />

          <label>
            <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Agente
            </span>
            <input value={e.agente} onChange={(ev) => p.setEncabezado({ agente: ev.target.value })}
              placeholder="Catálogo de agentes pendiente"
              className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary" />
          </label>

          <label>
            <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Condición de pago
            </span>
            <select value={e.condicionPago} onChange={(ev) => p.setEncabezado({ condicionPago: ev.target.value })}
              className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary">
              {CONDICIONES_PAGO.map((c) => <option key={c.valor} value={c.valor}>{c.valor}</option>)}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Tipo de documento
            </span>
            <select value={e.tipoDocumento} onChange={(ev) => p.setEncabezado({ tipoDocumento: ev.target.value })}
              className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary">
              {TIPOS_DOCUMENTO.map((d) => <option key={d.valor} value={d.valor}>{d.valor}</option>)}
            </select>
          </label>

          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              <Lock className="size-2.5" /> Estatus
            </p>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold ${ETAPA_COLOR[estatus?.etapa ?? ""] ?? "bg-muted"}`}>
              {estatus?.nombre ?? "—"}
              <span className="font-mono text-[10px] opacity-70">{estatus?.codigo}</span>
            </span>
          </div>
        </div>

        {/* Panel de totales — el "caja registradora" del ERP */}
        <aside className="rounded-2xl border border-border bg-brand-950 p-4 text-white">
          <div className="flex items-baseline justify-between">
            <p className="text-[10px] font-bold tracking-wider text-white/55 uppercase">Fecha</p>
            <p className="text-xs font-semibold tabular-nums">
              {new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })}
            </p>
          </div>
          <dl className="mt-3 space-y-1.5 border-t border-white/12 pt-3 text-xs">
            {(
              [
                ["Sub Total", formatoMXN(t.subtotal)],
                ["Monto Apartado", formatoMXN(e.montoApartado)],
                [`IVA ${(t.tasaIva * 100).toFixed(0)} %`, opciones.ivaDesglosado ? formatoMXN(t.iva) : "incluido"],
                ["Total Prendas", String(t.prendas)],
                ["Peso Kg", t.pesoKg === null ? "—" : String(t.pesoKg)],
                ["Total Logotipos", String(t.totalLogotipos)],
                ["Total MC", String(t.totalMC)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-2">
                <dt className="text-white/60">{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 rounded-xl bg-black/45 px-3 py-3 text-right">
            <p className="text-[10px] font-bold tracking-wider text-success uppercase">Total</p>
            <p className="font-display text-3xl leading-tight font-bold tabular-nums text-success">
              {formatoMXN(t.total)}
            </p>
          </div>
          {t.pesoKg === null && (
            <p className="mt-2 text-[10px] leading-snug text-warning">
              Peso en «—»: falta el peso por prenda. No se estima.
            </p>
          )}
        </aside>
      </div>

      {/* ── Tabs ───────────────────────────────────────────────────────────── */}
      <div className="flex shrink-0 gap-1 border-b border-border px-4 sm:px-6">
        {(
          [
            ["resumen", "Resumen del Pedido"],
            ["cintas", "Cintas"],
            ["entregas", "Entregas"],
          ] as const
        ).map(([k, etiqueta]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold ${
              tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground"
            }`}>
            {etiqueta}
          </button>
        ))}
      </div>

      {tab !== "resumen" ? (
        <div className="px-4 py-10 text-center sm:px-6">
          <p className="font-display text-base font-semibold text-foreground">
            {tab === "cintas" ? "Cintas" : "Entregas"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Pantalla no construida a propósito: no existe captura del ERP de este tab, y el
            proyecto no inventa funcionalidad. Pendiente de screenshot.
          </p>
        </div>
      ) : (
        <>
          {/* ── Partidas ─────────────────────────────────────────────────── */}
          <div className="min-w-0 px-4 py-4 sm:px-6">
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[1100px] border-collapse text-xs">
                <thead className="bg-secondary">
                  <tr>
                    <th className="w-9 px-2 py-2" />
                    <th className="w-7 px-1 py-2" />
                    {COLS_PARTIDA.map((c) => (
                      <th key={c}
                        className={`px-2 py-2 font-bold whitespace-nowrap ${
                          ["Cant.", "P. Unitario", "Prendas", "Bordado", "Cintas", "Importe", "IVA", "Subtotal"].includes(c)
                            ? "text-right" : "text-left"
                        }`}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {partidas.length === 0 && (
                    <tr>
                      <td colSpan={COLS_PARTIDA.length + 2} className="px-4 py-10 text-center">
                        <p className="text-sm font-semibold text-foreground">Pedido sin partidas</p>
                        <button type="button" onClick={() => setModal("productos")}
                          className="touch mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground">
                          <Plus className="size-4" strokeWidth={3} />
                          Agregar Prenda
                        </button>
                      </td>
                    </tr>
                  )}
                  {partidas.map((par, i) => {
                    const cant = cantidadDePartida(par);
                    const importe = importeDePartida(par, opciones);
                    const iva = importe * t.tasaIva;
                    const unit = cant ? importe / cant : 0;
                    return (
                      <Fragment key={par.id}>
                        <tr className="border-t border-border">
                          <td className="px-2 py-2 text-center">
                            <input type="checkbox" checked={seleccion.includes(par.id)}
                              onChange={() => alternar(par.id)} aria-label={`Seleccionar partida ${i + 1}`}
                              className="size-4 accent-[var(--primary)]" />
                          </td>
                          <td className="px-1 py-2">
                            <button type="button" aria-label="Expandir tallas"
                              onClick={() => p.actualizarPartida(par.id, { expandida: !par.expandida })}
                              className="grid size-6 place-items-center rounded text-muted-foreground">
                              {par.expandida ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                            </button>
                          </td>
                          <td className="px-2 py-2 font-semibold tabular-nums">{i + 1}</td>
                          <td className="max-w-[280px] px-2 py-2">
                            <p className="font-mono text-[11px] font-bold text-primary">{par.modelo}</p>
                            <p className="truncate text-muted-foreground">{par.descripcion}</p>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <input type="checkbox" checked={par.mc || opciones.todoMC}
                              onChange={() => p.actualizarPartida(par.id, { mc: !par.mc })}
                              aria-label="Marcar MC" className="size-3.5 accent-[var(--primary)]" />
                          </td>
                          <td className="px-2 py-2 font-mono text-[10px] text-muted-foreground">
                            {par.grupo.slice(0, 8)}
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap">{par.lista}</td>
                          <td className="px-2 py-2 text-right font-bold tabular-nums">{cant}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{formatoMXN(unit)}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{cant}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                            {formatoMXN(par.costoBordado)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                            {formatoMXN(par.costoCintas)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">{formatoMXN(importe)}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                            {formatoMXN(iva)}
                          </td>
                          <td className="px-2 py-2 text-right font-bold tabular-nums">
                            {formatoMXN(importe + iva)}
                          </td>
                        </tr>
                        {par.expandida &&
                          par.renglones.map((r) => (
                            <tr key={r.sku} className="border-t border-border bg-secondary/50">
                              <td colSpan={3} />
                              <td className="px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                                {r.sku}
                              </td>
                              <td colSpan={2} className="px-2 py-1.5 font-bold">Talla {r.talla}</td>
                              <td className="px-2 py-1.5 text-muted-foreground">{par.color}</td>
                              <td className="px-2 py-1.5 text-right">
                                <input inputMode="numeric" value={r.cantidad}
                                  onChange={(ev) =>
                                    p.actualizarRenglon(par.id, r.sku, Number(ev.target.value.replace(/\D/g, "")) || 0)
                                  }
                                  aria-label={`Cantidad talla ${r.talla}`}
                                  className="w-12 rounded border border-input bg-background py-1 text-center font-bold tabular-nums outline-none focus:border-primary" />
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{formatoMXN(r.precio)}</td>
                              <td colSpan={4} />
                              <td className="px-2 py-1.5 text-right tabular-nums">
                                {formatoMXN(r.cantidad * r.precio)}
                              </td>
                              <td colSpan={2} />
                            </tr>
                          ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Bordados e Impresiones ───────────────────────────────────── */}
          <div className="grid gap-4 border-t border-border px-4 py-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="mr-auto font-display text-sm font-semibold text-foreground">
                  Bordados e Impresiones
                </h3>
                <Accion icono={Plus} tono="primario" onClick={() => p.agregarBordado()}>Agregar</Accion>
                <Accion icono={Pencil} disabled={!bordado}>Editar</Accion>
                <Accion icono={Trash2} tono="peligro" disabled={!bordado}
                  onClick={() => bordado && p.eliminarBordado(bordado.id)}>Eliminar</Accion>
                <Accion icono={Sparkles} disabled={!bordado}>Convertir en estilo</Accion>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[900px] border-collapse text-xs">
                  <thead className="bg-secondary">
                    <tr>
                      {["Clave", "Descripción", "Estilo", "Texto", "Cant.", "Lista de Precios",
                        "P. Unitario", "Importe", "IVA", "Subtotal"].map((c) => (
                        <th key={c} className="px-2 py-2 text-left font-bold whitespace-nowrap">{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bordados.length === 0 && (
                      <tr>
                        <td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">
                          Sin bordados. {TAMANOS_LOGOTIPO.length} combinaciones reales de
                          tipo/tamaño disponibles.
                        </td>
                      </tr>
                    )}
                    {bordados.map((b) => {
                      const imp = b.cantidad * b.precio;
                      const iva = imp * t.tasaIva;
                      return (
                        <tr key={b.id} onClick={() => setBordadoSel(b.id)}
                          className={`cursor-pointer border-t border-border ${bordado?.id === b.id ? "bg-brand-50" : ""}`}>
                          <td className="px-2 py-2 font-mono font-bold text-primary">{b.clave}</td>
                          <td className="max-w-[240px] truncate px-2 py-2">{b.descripcion}</td>
                          <td className="px-2 py-2">
                            <select value={b.estilo} onClick={(ev) => ev.stopPropagation()}
                              onChange={(ev) => p.actualizarBordado(b.id, { estilo: ev.target.value })}
                              aria-label="Estilo de personalización"
                              className="rounded border border-input bg-background px-1.5 py-1 text-xs outline-none">
                              {TIPOS_PERSONALIZACION.map((tp) => <option key={tp}>{tp}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input value={b.texto} placeholder="Texto a bordar"
                              onClick={(ev) => ev.stopPropagation()}
                              onChange={(ev) => p.actualizarBordado(b.id, { texto: ev.target.value })}
                              aria-label="Texto a bordar"
                              className="w-28 rounded border border-input bg-background px-1.5 py-1 text-xs outline-none focus:border-primary" />
                          </td>
                          <td className="px-2 py-2">
                            <input inputMode="numeric" value={b.cantidad}
                              onClick={(ev) => ev.stopPropagation()}
                              onChange={(ev) =>
                                p.actualizarBordado(b.id, {
                                  cantidad: Number(ev.target.value.replace(/\D/g, "")) || 0,
                                })
                              }
                              aria-label="Cantidad de bordados"
                              className="w-12 rounded border border-input bg-background py-1 text-center font-bold tabular-nums outline-none focus:border-primary" />
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap">{b.lista}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{formatoMXN(b.precio)}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{formatoMXN(imp)}</td>
                          <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                            {formatoMXN(iva)}
                          </td>
                          <td className="px-2 py-2 text-right font-bold tabular-nums">
                            {formatoMXN(imp + iva)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!opciones.incluirLogo && bordados.length > 0 && (
                <p className="mt-2 rounded-lg border border-warning bg-warning/12 px-3 py-2 text-[11px] text-warning-foreground">
                  «Incluir $ logotipo» está apagado: el costo del bordado no suma al total.
                </p>
              )}
            </div>

            {/* Logotipo + Posición */}
            <aside className="space-y-4">
              <div>
                <p className="mb-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Logotipo
                </p>
                <div className="grid h-24 place-items-center rounded-xl border border-dashed border-border bg-secondary/60 px-3 text-center">
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    26 859 logotipos en el índice de Sucursal Norte
                    <br />
                    <span className="text-warning-foreground">Buscador pendiente de conectar</span>
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Posición
                </p>
                {bordado ? (
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["Cve lin", bordado.cveLin, "cveLin"],
                          ["Cve slin", bordado.cveSlin, "cveSlin"],
                          ["Cve pos", bordado.cvePos, "cvePos"],
                        ] as const
                      ).map(([et, val, key]) => (
                        <label key={key}>
                          <span className="mb-1 block text-[9px] font-bold text-muted-foreground uppercase">
                            {et}
                          </span>
                          <input value={val} placeholder="—"
                            onChange={(ev) => p.actualizarBordado(bordado.id, { [key]: ev.target.value })}
                            className="w-full rounded border border-input bg-background px-1.5 py-1.5 text-center font-mono text-xs outline-none focus:border-primary" />
                        </label>
                      ))}
                    </div>
                    <label className="block">
                      <span className="mb-1 block text-[9px] font-bold text-muted-foreground uppercase">
                        Posición del catálogo
                      </span>
                      <select value={bordado.cvePos}
                        onChange={(ev) => p.actualizarBordado(bordado.id, { cvePos: ev.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-2 py-2 text-xs outline-none focus:border-primary">
                        <option value="">Selecciona una posición</option>
                        {POSICIONES_BORDADO.slice(0, 60).map((pos) => (
                          <option key={pos.clave} value={pos.clave}>
                            {pos.clave} · {pos.descripcion.slice(0, 52)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(() => {
                      const pos = POSICIONES_BORDADO.find((x) => x.clave === bordado.cvePos);
                      if (!pos) return null;
                      return (
                        <p className="rounded-lg bg-secondary px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
                          Máximo real:{" "}
                          {pos.diametro
                            ? `${pos.diametro} cm de diámetro`
                            : `${pos.ancho ?? "—"} × ${pos.alto ?? "—"} cm`}
                          . El bordado no escala con la talla.
                        </p>
                      );
                    })()}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-[11px] text-muted-foreground">
                    Agrega un bordado para definir su posición
                  </p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}

      {/* ── Barra de estado ────────────────────────────────────────────────── */}
      <div className="mt-auto flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-secondary/70 px-4 py-2 text-[11px] text-muted-foreground sm:px-6">
        <span className="font-semibold text-foreground">
          {sucursal?.clave} · serie {sucursal?.serie}
        </span>
        <span>IVA {(t.tasaIva * 100).toFixed(0)} %</span>
        <span>Lista {e.lista}</span>
        <span className="rounded-full bg-warning/25 px-2 py-0.5 font-semibold text-warning-foreground">
          Aut Logos 9
        </span>
        <span className="rounded-full bg-azure/15 px-2 py-0.5 font-semibold text-azure">
          Prospectos 15
        </span>
        <span className="ml-auto">Captura: USUARIO DE PRUEBAS</span>
      </div>

      {modal === "productos" && <SelectorProductos onCerrar={() => setModal(null)} />}
      {modal === "observaciones" && <ModalObservaciones onCerrar={() => setModal(null)} />}
      {modal === "lista" && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <h3 className="font-display text-base font-semibold text-foreground">
              Cambiar lista de precios
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Se reaplica a todas las partidas del pedido.
            </p>
            <div className="mt-4 space-y-2">
              {LISTAS_PRECIOS.map((l) => (
                <button key={l.valor} type="button"
                  onClick={() => {
                    p.cambiarListaGlobal(l.valor);
                    setModal(null);
                  }}
                  className={`touch flex w-full items-center justify-between rounded-lg border px-3 text-sm font-semibold ${
                    e.lista === l.valor ? "border-primary bg-brand-50" : "border-border bg-card"
                  }`}>
                  {l.valor}
                  <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                    {l.n.toLocaleString("es-MX")} renglones
                  </span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setModal(null)}
              className="mt-4 w-full py-2 text-sm font-semibold text-muted-foreground">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
