import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, AtSign, BadgeCheck, Building2, CreditCard, Loader2, MapPin, Phone,
  Store, Tag, Tags, UserCheck,
} from "lucide-react";
import { ivaDeSucursal, LISTAS_PRECIOS, SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import type { FilaCliente } from "@/lib/clientes";

const RFC_MOSTRADOR = "RFC-RETIRADO";
const CONTACTO_KEY = "unitam:contacto-clientes";

type Contacto = { telefono?: string; correo?: string };

/** El indice del ERP no trae telefono ni correo. Lo que si podemos es
 * recordar el contacto por tablet: la segunda vez que vuelve el mismo
 * cliente, ya viene lleno. */
function leerContacto(nombre: string): Contacto {
  try {
    const raw = localStorage.getItem(CONTACTO_KEY);
    return raw ? ((JSON.parse(raw) as Record<string, Contacto>)[nombre] ?? {}) : {};
  } catch {
    return {};
  }
}

function guardarContacto(nombre: string, parche: Contacto): void {
  try {
    const raw = localStorage.getItem(CONTACTO_KEY);
    const todos = raw ? (JSON.parse(raw) as Record<string, Contacto>) : {};
    todos[nombre] = { ...todos[nombre], ...parche };
    localStorage.setItem(CONTACTO_KEY, JSON.stringify(todos));
  } catch {
    /* sin persistencia: el contacto se pide otra vez */
  }
}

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
    // El indice del ERP no trae contacto, asi que el WhatsApp y el correo se
    // recuerdan por tablet: la segunda vez que vuelve el mismo cliente ya no
    // hay que volver a preguntarlos. Nada se inventa.
    const contacto = leerContacto(c[0]);
    setEncabezado({
      cliente: c[0],
      rfc: c[1] || e.rfc,
      clienteClave: c[2] || c[1],
      registrado: true,
      ...(contacto.telefono ? { telefono: contacto.telefono } : {}),
      ...(contacto.correo ? { correo: contacto.correo } : {}),
    });
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
  }

  function limpiarCliente() {
    setReconocido(false);
    setEncabezado({ cliente: "", rfc: "", clienteClave: "", registrado: false });
    requestAnimationFrame(() => campoNombre.current?.focus());
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (listo) onContinuar();
      }}
      className="aurora mx-auto w-full max-w-2xl"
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
        <p
          className="mt-2 text-[10px] font-bold text-muted-foreground uppercase"
          style={{
            animation: "fade var(--duration-slower) var(--ease-out-expo) both, abre-track var(--duration-slower) var(--ease-out-expo) both",
          }}
        >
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
          NUEVO PEDIDO
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Escribe el nombre: si ya está registrado, se completa solo.
        </p>
      </header>

      <div className="mt-8 space-y-4 [&>*]:stagger">
        {/* ── Nombre con búsqueda en la base real ────────────────────────── */}
        <div className="relative z-30">
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground">Nombre del cliente</span>
              {total != null && !reconocido && (
                <span className="animate-rise text-[10px] font-semibold text-muted-foreground tabular-nums">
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
            <ul className="animate-fade absolute z-40 mt-1.5 max-h-[min(18rem,45vh)] w-full divide-y divide-border overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card shadow-2xl">
              {sugerencias.map((c) => (
                <li key={c[0] + c[1]}>
                  <button
                    type="button"
                    onClick={() => elegir(c)}
                    className="press flex w-full items-center gap-3 px-4 py-3 text-left active:bg-brand-50"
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
            <article className="animate-rise mt-3 overflow-hidden rounded-2xl border border-success/45 bg-card shadow-[var(--shadow-soft)]">
              {/* Identidad: iniciales, nombre y sello de registrado */}
              <header className="flex items-center gap-3 border-b border-border bg-success/8 px-4 py-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy font-display text-sm font-bold text-white">
                  {e.cliente
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0] ?? "")
                    .join("")
                    .toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-display text-base leading-tight font-semibold text-foreground">
                    {e.cliente}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-success">
                    <BadgeCheck className="size-3.5" strokeWidth={2.5} />
                    Cliente registrado · datos cargados
                  </p>
                </div>
                <button
                  type="button"
                  onClick={limpiarCliente}
                  className="press shrink-0 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-muted-foreground"
                >
                  Es otro
                </button>
              </header>

              {/* Lo fiscal es lo que más pesa aquí: va grande y solo */}
              <div className="grid gap-px bg-border sm:grid-cols-[1.4fr_1fr]">
                <div className="bg-card px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    <Tag className="size-3" />
                    RFC
                  </p>
                  <p
                    className={`mt-1 font-mono text-lg leading-none font-bold tracking-wide ${
                      e.rfc ? "text-foreground" : "text-warning-foreground"
                    }`}
                  >
                    {e.rfc || "Sin RFC registrado"}
                  </p>
                </div>
                <div className="bg-card px-4 py-3">
                  <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    Clave de cliente
                  </p>
                  <p className="mt-1 truncate font-mono text-sm leading-none font-bold text-foreground">
                    {e.clienteClave || "—"}
                  </p>
                </div>
              </div>

              {/* Contacto: lo que falta se ve que falta */}
              <div className="grid gap-px border-t border-border bg-border sm:grid-cols-2">
                {(
                  [
                    ["WhatsApp", e.telefono, Phone],
                    ["Correo", e.correo, AtSign],
                  ] as const
                ).map(([k, v, Icono]) => (
                  <div key={k} className="flex items-center gap-2.5 bg-card px-4 py-2.5">
                    <Icono
                      className={`size-4 shrink-0 ${v ? "text-primary" : "text-muted-foreground/60"}`}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                        {k}
                      </p>
                      <p
                        className={`truncate text-sm font-semibold ${
                          v ? "text-foreground" : "text-muted-foreground italic"
                        }`}
                      >
                        {v || "por capturar"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Condiciones comerciales, como etiquetas */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-primary">
                  <Tags className="size-3" />
                  {e.lista}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-foreground">
                  <CreditCard className="size-3" />
                  {e.condicionPago}
                </span>
                <span className="ml-auto text-[10px] text-muted-foreground">
                  Corregible al facturar
                </span>
              </div>
            </article>
          )}
        </div>

        {/* ── RFC · WhatsApp · Correo ─────────────────────────────────────── */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Phone className="size-3.5 text-muted-foreground" />
              WhatsApp
            </span>
            <input
              inputMode="tel"
              value={e.telefono}
              onChange={(ev) => {
                setEncabezado({ telefono: ev.target.value });
                if (reconocido) guardarContacto(e.cliente, { telefono: ev.target.value });
              }}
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
              onChange={(ev) => {
                setEncabezado({ correo: ev.target.value });
                if (reconocido) guardarContacto(e.cliente, { correo: ev.target.value });
              }}
              placeholder="para enviarle el pedido"
              className="w-full rounded-xl border border-input bg-card px-3.5 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </label>
        </div>

        <div className="disclose" data-abierto={!reconocido && e.cliente.trim().length > 1}>
          <label className="block rounded-xl border border-dashed border-border bg-card px-3.5 py-3">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Tag className="size-3.5 text-muted-foreground" />
              Cliente nuevo · RFC (opcional)
            </span>
            <span className="flex gap-2">
              <input
                value={e.rfc}
                onChange={(ev) => setEncabezado({ rfc: ev.target.value.toUpperCase() })}
                placeholder={RFC_MOSTRADOR}
                className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2.5 font-mono text-sm tracking-wide uppercase outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setEncabezado({ rfc: RFC_MOSTRADOR })}
                className="shrink-0 rounded-lg border border-border bg-card px-3 text-xs font-bold text-muted-foreground"
              >
                Genérico
              </button>
            </span>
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

      <div className="mt-8">
        <button
          key={listo ? "listo" : "espera"}
          type="submit"
          disabled={!listo}
          className={`touch cta-primario inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none ${
            listo ? "sheen-once" : ""
          }`}
        >
          Elegir prendas
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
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
