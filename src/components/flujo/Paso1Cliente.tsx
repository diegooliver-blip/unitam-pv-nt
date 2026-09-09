import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, AtSign, Building2, Check, Loader2, MapPin, Phone, Store, Tag, UserCheck,
} from "lucide-react";
import { ivaDeSucursal, LISTAS_PRECIOS, SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import type { FilaCliente } from "@/lib/clientes";

const RFC_MOSTRADOR = "RFC-RETIRADO";

export function Paso1Cliente({ onContinuar }: { onContinuar: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  const [sugerencias, setSugerencias] = useState<FilaCliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [reconocido, setReconocido] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const campoNombre = useRef<HTMLInputElement | null>(null);

  const listo = e.cliente.trim().length > 1;
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = ivaDeSucursal(e.sucursal);

  /* La base de clientes real se consulta de forma diferida mientras se
   * escribe: 4 329 clientes no deben pesar en el primer render. */
  useEffect(() => {
    const q = e.cliente;
    if (reconocido || q.trim().length < 3) {
      setSugerencias([]);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const id = setTimeout(() => {
      import("@/lib/clientes")
        .then((m) => {
          if (!vivo) return;
          setTotal(m.TOTAL_CLIENTES);
          setSugerencias(m.buscarClientes(q));
          setAbierto(true);
        })
        .finally(() => vivo && setBuscando(false));
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.cliente, reconocido]);

  function elegir(c: FilaCliente) {
    setEncabezado({ cliente: c[0], rfc: c[1] || e.rfc, clienteClave: c[2] || c[1] });
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
  }

  function limpiarCliente() {
    setReconocido(false);
    setEncabezado({ cliente: "", rfc: "", clienteClave: "" });
    requestAnimationFrame(() => campoNombre.current?.focus());
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (listo) onContinuar();
      }}
      className="mx-auto w-full max-w-2xl"
    >
      {/* Marca centrada, arriba del paso */}
      <div className="flex flex-col items-center text-center">
        <img
          src="/logo-unitam.png"
          alt="UNITAM Uniformes"
          width={168}
          height={54}
          className="h-12 w-auto animate-pop sm:h-14"
        />
        <p className="mt-2 text-[10px] font-bold tracking-[0.28em] text-muted-foreground uppercase">
          Uniformando a México desde 1956
        </p>
      </div>

      <header className="mt-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          <span className="grid size-4 place-items-center rounded-full bg-primary text-[9px] text-primary-foreground">
            1
          </span>
          Paso 1 de 4
        </span>
        <h2 className="mt-3 font-display text-3xl leading-tight font-semibold text-foreground sm:text-[2.6rem]">
          ¿Quién es el cliente?
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Escribe el nombre: si ya está registrado, se completa solo.
        </p>
      </header>

      <div className="mt-8 space-y-4">
        {/* ── Nombre con búsqueda en la base real ────────────────────────── */}
        <div className="relative">
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground">Nombre del cliente</span>
              {total != null && !reconocido && (
                <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                  {total.toLocaleString("es-MX")} clientes registrados
                </span>
              )}
            </span>
            <span className="relative block">
              <input
                ref={campoNombre}
                autoFocus
                autoComplete="off"
                value={e.cliente}
                onChange={(ev) => {
                  setReconocido(false);
                  setEncabezado({ cliente: ev.target.value });
                }}
                onFocus={() => sugerencias.length > 0 && setAbierto(true)}
                placeholder="Nombre, empresa o escuela"
                className={`w-full rounded-2xl border-2 bg-card px-4 py-4 pr-12 text-lg font-semibold outline-none transition-colors ${
                  reconocido
                    ? "border-success bg-success/6"
                    : "border-input focus:border-primary focus:ring-4 focus:ring-ring/20"
                }`}
              />
              <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2">
                {buscando ? (
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                ) : reconocido ? (
                  <UserCheck className="size-5 text-success" strokeWidth={2.5} />
                ) : null}
              </span>
            </span>
          </label>

          {/* Sugerencias de la base real */}
          {abierto && sugerencias.length > 0 && (
            <ul className="animate-fade absolute z-20 mt-1.5 max-h-72 w-full divide-y divide-border overflow-y-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
              {sugerencias.map((c) => (
                <li key={c[0] + c[1]}>
                  <button
                    type="button"
                    onClick={() => elegir(c)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-brand-50"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-[11px] font-bold text-primary">
                      {c[0].slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 block text-sm font-bold text-foreground">
                        {c[0]}
                      </span>
                      <span className="block font-mono text-[11px] text-muted-foreground">
                        {c[1] || c[2] || "Sin RFC registrado"}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {reconocido && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 font-bold text-success">
                <Check className="size-3" strokeWidth={3.5} />
                Cliente ya registrado
              </span>
              <button
                type="button"
                onClick={limpiarCliente}
                className="font-bold text-muted-foreground underline"
              >
                Es otro cliente
              </button>
            </p>
          )}
        </div>

        {/* ── RFC · WhatsApp · Correo ─────────────────────────────────────── */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Tag className="size-3.5 text-muted-foreground" />
              RFC
            </span>
            <span className="flex gap-2">
              <input
                value={e.rfc}
                onChange={(ev) => setEncabezado({ rfc: ev.target.value.toUpperCase() })}
                placeholder={RFC_MOSTRADOR}
                className="min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 py-3 font-mono text-sm tracking-wide uppercase outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
              />
              <button
                type="button"
                onClick={() => setEncabezado({ rfc: RFC_MOSTRADOR })}
                className="touch shrink-0 rounded-xl border border-border bg-card px-3.5 text-xs font-bold text-muted-foreground"
              >
                Genérico
              </button>
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Phone className="size-3.5 text-muted-foreground" />
              WhatsApp
            </span>
            <input
              inputMode="tel"
              value={e.telefono}
              onChange={(ev) => setEncabezado({ telefono: ev.target.value })}
              placeholder="10 dígitos"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-3 text-sm tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <AtSign className="size-3.5 text-muted-foreground" />
              Correo electrónico
            </span>
            <input
              type="email"
              inputMode="email"
              value={e.correo}
              onChange={(ev) => setEncabezado({ correo: ev.target.value })}
              placeholder="para enviarle el pedido"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>
        </div>

        {/* ── Sucursal de la tablet · lista de precios ────────────────────── */}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary/60 px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-navy text-white">
              <Store className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Esta tablet
              </p>
              <p className="truncate text-sm font-bold text-foreground">{suc?.clave}</p>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <MapPin className="size-3" />
                serie {suc?.serie} · IVA {(iva * 100).toFixed(0)} %
                {iva === 0.08 && (
                  <span className="ml-1 rounded bg-warning/25 px-1.5 font-bold text-warning-foreground">
                    frontera
                  </span>
                )}
              </p>
            </div>
            <select
              value={e.sucursal}
              onChange={(ev) => setEncabezado({ sucursal: ev.target.value })}
              aria-label="Cambiar sucursal"
              className="max-w-[7.5rem] rounded-lg border border-input bg-card px-2 py-2 text-xs font-semibold outline-none focus:border-primary"
            >
              {SUCURSALES.map((s) => (
                <option key={s.clave} value={s.clave}>
                  {s.clave}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-col sm:items-start sm:gap-1.5">
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              <Building2 className="size-3" />
              Lista de precios
            </span>
            <select
              value={e.lista}
              onChange={(ev) => setEncabezado({ lista: ev.target.value })}
              className="ml-auto rounded-lg border border-input bg-background px-2.5 py-2 text-sm font-bold outline-none focus:border-primary sm:ml-0"
            >
              {LISTAS_PRECIOS.map((l) => (
                <option key={l.valor} value={l.valor}>
                  {l.valor}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!listo}
          className="touch inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
        >
          Elegir prendas
          <ArrowRight className="size-5" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={() => {
            setEncabezado({ cliente: "Cliente de mostrador", rfc: RFC_MOSTRADOR });
            setReconocido(true);
            setAbierto(false);
          }}
          className="touch inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <Store className="size-4" />
          Venta de mostrador
        </button>
      </div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        Con el nombre basta para seguir. Presiona{" "}
        <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-semibold">
          Enter
        </kbd>
        .
      </p>
    </form>
  );
}
