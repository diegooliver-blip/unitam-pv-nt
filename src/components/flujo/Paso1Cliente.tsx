import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AtSign,
  BadgeCheck,
  Building2,
  CalendarClock,
  CreditCard,
  Loader2,
  MapPin,
  Phone,
  ReceiptText,
  Store,
  Tag,
  UserCheck,
  UserRound,
} from "lucide-react";
import { ivaDeSucursal, SUCURSALES } from "@/lib/datos-reales";
import { LISTAS } from "@/lib/precios";
import { usePedido } from "@/lib/pedido-erp";
import type { FilaCliente } from "@/lib/clientes";
import { buscarDemo, fichaDemo, type FichaCliente } from "@/lib/clientes-demo";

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

/** Cliente ya registrado: se busca contra la base real del ERP. El alta del
 * cliente nuevo vive en AltaClienteNuevo, que pregunta de uno en uno. */
export function Paso1Cliente({ onContinuar }: { onContinuar: () => void }) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();
  const [sugerencias, setSugerencias] = useState<FilaCliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [reconocido, setReconocido] = useState(false);
  const [ficha, setFicha] = useState<FichaCliente | null>(null);
  const [cambiarSuc, setCambiarSuc] = useState(false);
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
          // Los clientes con expediente completo salen primero.
          setSugerencias([...buscarDemo(q), ...m.buscarClientes(q)] as FilaCliente[]);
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
    const exp = fichaDemo(c[0]);
    setFicha(exp);
    if (exp) {
      // Cliente ya identificado por UNITAM: su expediente llena el pedido
      // completo, incluida la dirección de envío.
      setEncabezado({
        cliente: exp.nombre,
        clienteClave: exp.clave,
        rfc: exp.rfc,
        telefono: exp.whatsapp,
        correo: exp.correo,
        lista: exp.lista,
        condicionPago: exp.condicionPago,
        agente: exp.agente,
        regimenFiscal: exp.regimenFiscal,
        usoCfdi: exp.usoCfdi,
        tipoPersona: exp.tipoPersona,
        registrado: true,
      });
      setEntrega({
        calle: exp.calle,
        numExt: exp.numExt,
        colonia: exp.colonia,
        codigoPostal: exp.codigoPostal,
        municipio: exp.municipio,
        estado: exp.estado,
        atencionA: exp.nombre,
        telefono: exp.whatsapp,
      });
    } else {
      const contacto = leerContacto(c[0]);
      setEncabezado({
        cliente: c[0],
        rfc: c[1] || e.rfc,
        clienteClave: c[2] || c[1],
        registrado: true,
        ...(contacto.telefono ? { telefono: contacto.telefono } : {}),
        ...(contacto.correo ? { correo: contacto.correo } : {}),
      });
    }
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
  }

  function limpiarCliente() {
    setReconocido(false);
    setFicha(null);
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
      <div className="flex flex-col items-start">
        <img
          src="/logo-unitam.png"
          alt="UNITAM Uniformes"
          width={168}
          height={54}
          className="h-9 w-auto animate-pop"
        />
        <p
          className="mt-2 text-[10px] font-bold text-muted-foreground uppercase"
          style={{
            animation:
              "fade var(--duration-slower) var(--ease-out-expo) both, abre-track var(--duration-slower) var(--ease-out-expo) both",
          }}
        >
          Uniformando a México desde 1956
        </p>
      </div>

      <header className="mt-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          <span className="grid size-4 place-items-center rounded-full bg-primary text-[9px] text-primary-foreground">
            1
          </span>
          Paso 1 de 4
        </span>
        <h2 className="mt-2 font-display text-2xl leading-tight font-semibold text-foreground">
          Nuevo pedido
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Escribe tres letras del nombre y tócalo en la lista: se completa solo con su lista de
          precios y su crédito.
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
            <article className="animate-rise mt-3 rounded-2xl border-l-4 border-l-navy border-y border-r border-y-border border-r-border bg-card px-4 py-3.5 shadow-[var(--shadow-soft)]">
              {/* Renglón de identidad */}
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-display text-lg leading-tight font-semibold text-foreground">
                  {e.cliente}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-success uppercase">
                  <BadgeCheck className="size-3" strokeWidth={2.8} />
                  Cliente UNITAM
                </span>
                {e.tipoPersona && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                    <UserRound className="size-3" />
                    {e.tipoPersona}
                  </span>
                )}
                <button
                  type="button"
                  onClick={limpiarCliente}
                  className="ml-auto text-[11px] font-bold text-primary underline decoration-dotted"
                >
                  Buscar otro cliente
                </button>
              </div>

              {/* Datos, en renglones de etiqueta angosta y valor fuerte */}
              <dl className="mt-3 space-y-px overflow-hidden rounded-xl border border-border">
                {(
                  [
                    [Tag, "RFC", e.rfc, true, !e.rfc],
                    [ReceiptText, "Régimen fiscal", e.regimenFiscal, false, false],
                    [ReceiptText, "Uso de CFDI", e.usoCfdi, false, false],
                    [Phone, "WhatsApp", e.telefono, true, false],
                    [AtSign, "Correo", e.correo, false, false],
                    [
                      MapPin,
                      "Dirección fiscal",
                      entrega.calle
                        ? `${entrega.calle} ${entrega.numExt}, ${entrega.colonia}, ${entrega.municipio}, ${entrega.estado} · CP ${entrega.codigoPostal}`
                        : "",
                      false,
                      false,
                    ],
                  ] as const
                )
                  .filter(([, , v]) => v !== "" || true)
                  .map(([Icono, k, v, mono, alerta]) => (
                    <div
                      key={k}
                      className="flex items-start gap-2.5 bg-secondary/40 px-3 py-2 odd:bg-card"
                    >
                      <Icono className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                      <dt className="w-28 shrink-0 text-[11px] font-semibold text-muted-foreground">
                        {k}
                      </dt>
                      <dd
                        className={`min-w-0 flex-1 text-[13px] leading-snug font-semibold ${
                          mono ? "font-mono tracking-wide" : ""
                        } ${
                          v
                            ? "text-foreground"
                            : alerta
                              ? "font-normal text-warning-foreground italic"
                              : "font-normal text-muted-foreground italic"
                        }`}
                      >
                        {v || "por capturar"}
                      </dd>
                    </div>
                  ))}
              </dl>

              {/* Condiciones comerciales e historial */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-primary">
                  <CreditCard className="size-3.5" />
                  {e.lista} · {e.condicionPago}
                </span>
                {e.agente && (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Building2 className="size-3.5" />
                    Agente {e.agente}
                  </span>
                )}
                {ficha && (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <CalendarClock className="size-3.5" />
                      {ficha.pedidos} pedidos · último{" "}
                      {new Date(ficha.ultimoPedido).toLocaleDateString("es-MX", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                    <span
                      className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-bold ${
                        ficha.saldo > 0
                          ? "bg-warning/20 text-warning-foreground"
                          : "bg-success/15 text-success"
                      }`}
                    >
                      Saldo{" "}
                      {ficha.saldo.toLocaleString("es-MX", {
                        style: "currency",
                        currency: "MXN",
                      })}{" "}
                      de{" "}
                      {ficha.limiteCredito.toLocaleString("es-MX", {
                        style: "currency",
                        currency: "MXN",
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </>
                )}
              </div>
            </article>
          )}
        </div>

        {/* ── RFC · WhatsApp · Correo ─────────────────────────────────────── */}
        {/* Contacto: solo para capturar. Con el cliente identificado ya vive en
         * su ficha de arriba, y repetirlo dos veces solo estorba. */}
        <div className="disclose" data-abierto={!reconocido}>
          <div className="grid gap-3 pb-px sm:grid-cols-2">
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
        </div>

        {/* ── Sucursal de la tablet · lista de precios ────────────────────── */}
        {/* La sucursal la trae la tablet: es dato, no decisión. */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-secondary/60 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-white">
            <Store className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Esta tablet
            </p>
            <p className="font-mono text-sm font-semibold text-foreground">
              {suc?.clave} · serie {suc?.serie}
            </p>
          </div>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3" />
            IVA {(iva * 100).toFixed(0)} %
            {iva === 0.08 && (
              <span className="ml-1 rounded bg-warning/20 px-1.5 font-semibold text-warning-foreground">
                frontera
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setCambiarSuc((v) => !v)}
            className="ml-auto text-[11px] font-semibold text-azure underline decoration-dotted"
          >
            {cambiarSuc ? "Cancelar" : "Cambiar"}
          </button>
          <div className="disclose w-full" data-abierto={cambiarSuc}>
            <div className="pt-2">
              <select
                value={e.sucursal}
                onChange={(ev) => {
                  setEncabezado({ sucursal: ev.target.value });
                  setCambiarSuc(false);
                }}
                aria-label="Cambiar sucursal"
                className="w-full rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-none"
              >
                {SUCURSALES.map((sx) => (
                  <option key={sx.clave} value={sx.clave}>
                    {sx.clave}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* ── Quién atiende ──────────────────────────────────────────────
         * El ERP no guarda un cliente sin vendedor (UscClientesEdit.cs:455) ni
         * factura sin agente (UscVentaMostrador.cs:699). Hasta hoy la
         * plataforma no lo capturaba en ninguna pantalla: todo pedido levantado
         * en tablet habria sido rechazado al llegar al ERP.
         *
         * Se pregunta UNA VEZ por tablet, como la sucursal, y se recuerda: la
         * misma persona levanta veinte pedidos seguidos. */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-secondary/60 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-white">
            <UserRound className="size-4" />
          </span>
          <label className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Quién atiende
            </span>
            <input
              value={e.agente}
              onChange={(ev) => setEncabezado({ agente: ev.target.value.toUpperCase() })}
              placeholder="Tu nombre o número de nómina"
              aria-label="Quién atiende"
              className={`mt-0.5 w-full rounded-md border bg-card px-3 py-2 text-sm font-semibold outline-none focus:ring-4 focus:ring-ring/20 ${
                e.agente.trim() ? "border-input focus:border-primary" : "border-warning"
              }`}
            />
          </label>
          {!e.agente.trim() && (
            <p className="w-full text-[11px] font-semibold text-warning-foreground">
              Sin esto el pedido no se puede levantar: el sistema no acepta un pedido sin vendedor.
            </p>
          )}
        </div>

        {/* La lista de precios es la decisión de mayor impacto del pedido:
         * segmentada y visible, no un desplegable gris. */}
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Building2 className="size-3.5 text-muted-foreground" />
            Lista de precios
          </p>
          <div className="flex flex-wrap gap-1.5">
            {LISTAS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setEncabezado({ lista: l })}
                className={`press min-h-11 rounded-md border px-3 text-xs font-semibold ${
                  e.lista === l
                    ? "border-azure bg-azure-soft text-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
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
