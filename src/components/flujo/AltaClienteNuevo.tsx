import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AtSign,
  Building2,
  Check,
  MapPin,
  Pencil,
  Phone,
  ReceiptText,
  Store,
  Tag,
  UserPlus,
} from "lucide-react";
import { ivaDeSucursal, SUCURSALES } from "@/lib/datos-reales";
import { LISTAS } from "@/lib/precios";
import { usePedido } from "@/lib/pedido-erp";
import { motivoClave, revisarClave, sugerirClave, MAX_CLAVE } from "@/lib/clave-cliente";
import { CLIENTES_SIN_CLAVE_POR_EL_RFC } from "@/lib/rfc-de-cliente";
import {
  correoInterno,
  correoValido,
  CP_VALIDO,
  etiqueta,
  formatoTelefono,
  nombrePersona,
  personaDeRfc,
  regimenesPara,
  rfcValido,
  soloDigitos,
  telefonoCompleto,
  RFC_MOSTRADOR,
  USO_CFDI_DEFAULT,
  USOS_CFDI,
} from "@/lib/sat";

/* Alta de cliente nuevo.
 *
 * En mostrador el alta compite con la fila: cada campo que se ve de más es un
 * segundo perdido y una duda ("¿esto hay que llenarlo?"). Por eso la pantalla
 * hace UNA pregunta a la vez y lo ya contestado se encoge a un renglón con
 * palomita, que sigue siendo tocable para corregir.
 *
 * Lo indispensable son tres datos: NOMBRE, WHATSAPP y --opcional-- CORREO.
 * Con eso el pedido se levanta. Lo fiscal solo aparece si el cliente dice que
 * va a facturar, porque es el único caso en que el SAT lo exige, y entonces sí
 * es obligatorio: sin RFC, régimen, uso de CFDI y código postal no hay CFDI
 * 4.0 que se timbre.
 */

type Seccion = "nombre" | "tel" | "contacto" | "fiscal";

export function AltaClienteNuevo({ onContinuar }: { onContinuar: () => void }) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();
  /** Sección que la trabajadora abrió a mano para corregir algo ya contestado. */
  const [editando, setEditando] = useState<Seccion | null>(null);
  /* null = todavía no se pregunta. Se deduce del RFC al volver al paso: si ya
   * hay datos fiscales capturados, es que dijo que sí. */
  const [factura, setFactura] = useState<boolean | null>(() => (e.rfc ? true : null));
  const [cambiarCondiciones, setCambiarCondiciones] = useState(false);
  /* Las 4 329 claves reales se traen en diferido: pesan, y solo hacen falta
   * cuando ya hay nombre que convertir en clave. */
  const [claves, setClaves] = useState<string[]>([]);
  const [tocoClave, setTocoClave] = useState(false);

  const refNombre = useRef<HTMLInputElement | null>(null);
  const refTel = useRef<HTMLInputElement | null>(null);
  const refCorreo = useRef<HTMLInputElement | null>(null);
  const refRfc = useRef<HTMLInputElement | null>(null);

  const nombre = e.cliente.trim();
  const nombreOk = nombre.length > 1;
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = correoValido(e.correo);
  const persona = personaDeRfc(e.rfc);
  const fiscalOk =
    rfcValido(e.rfc) && CP_VALIDO(entrega.codigoPostal) && !!e.regimenFiscal && !!e.usoCfdi;
  const estadoClave = revisarClave(e.clienteClave, claves);
  const listo =
    nombreOk &&
    telOk &&
    correoOk &&
    estadoClave === "ok" &&
    (factura === false || (factura === true && fiscalOk));

  /* La sección abierta se deduce del avance: nadie tiene que decidir dónde
   * escribir. Solo se sobreescribe cuando se toca "Cambiar". */
  const paso: Seccion | "cierre" = editando
    ? editando
    : !nombreOk
      ? "nombre"
      : !telOk
        ? "tel"
        : factura === null
          ? "contacto"
          : factura
            ? "fiscal"
            : "cierre";

  /* La clave del cliente es su identidad en el ERP: por ahi se le cuelgan los
   * logotipos, los pedidos y el historial. Se propone sola desde el nombre --lo
   * que hoy se hace a mano-- y se comprueba contra las que ya existen. */
  useEffect(() => {
    if (!nombreOk) return;
    let vivo = true;
    void import("@/lib/clientes").then((m) => {
      if (vivo) setClaves(m.CLIENTES.map((c) => c[1]).filter(Boolean));
    });
    return () => {
      vivo = false;
    };
  }, [nombreOk]);

  useEffect(() => {
    if (tocoClave || !nombreOk || claves.length === 0) return;
    const propuesta = sugerirClave(nombre, claves);
    if (propuesta && propuesta !== e.clienteClave) setEncabezado({ clienteClave: propuesta });
    // Solo al cambiar el nombre: si ya la editaron a mano, no se pisa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nombre, claves, tocoClave]);

  /* El cursor viaja solo al campo que toca: en tablet, abrir el teclado en el
   * lugar correcto ahorra un toque por campo. */
  useEffect(() => {
    const destino =
      paso === "nombre"
        ? refNombre
        : paso === "tel"
          ? refTel
          : paso === "contacto"
            ? refCorreo
            : paso === "fiscal"
              ? refRfc
              : null;
    if (destino) requestAnimationFrame(() => destino.current?.focus());
  }, [paso]);

  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = ivaDeSucursal(e.sucursal);
  const regimenes = regimenesPara(e.rfc);

  /* Si el RFC cambia de persona física a moral, el régimen elegido puede dejar
   * de ser válido para ese RFC. Se limpia en vez de mandar al ERP una
   * combinación que el SAT rechaza. */
  function cambiarRfc(v: string) {
    const rfc = v.toUpperCase().replace(/\s/g, "").slice(0, 13);
    const p = personaDeRfc(rfc);
    const sigueValido =
      !e.regimenFiscal || !p || regimenesPara(rfc).some((r) => etiqueta(r) === e.regimenFiscal);
    setEncabezado({
      rfc,
      tipoPersona: nombrePersona(p),
      ...(sigueValido ? {} : { regimenFiscal: "" }),
    });
  }

  function responder(quiere: boolean) {
    setFactura(quiere);
    setEditando(null);
    if (quiere) {
      // Uniformes es compra de mercancía: se ofrece G01 puesto, no en blanco.
      if (!e.usoCfdi) setEncabezado({ usoCfdi: USO_CFDI_DEFAULT });
    } else {
      // Dijo que no factura: no se guardan datos fiscales a medias.
      setEncabezado({ rfc: "", regimenFiscal: "", usoCfdi: "", tipoPersona: "" });
    }
  }

  /** Enter avanza en vez de enviar: el pedido no se cierra desde un campo. */
  function avanzar(ev: React.KeyboardEvent, puede: boolean) {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    if (puede) setEditando(null);
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (listo) onContinuar();
      }}
      className="aurora mx-auto w-full max-w-2xl"
    >
      <div className="flex flex-col items-start">
        <img
          src="/logo-unitam.png"
          alt="UNITAM Uniformes"
          width={168}
          height={54}
          className="h-9 w-auto animate-pop"
        />
        <p className="mt-2 text-[10px] font-bold text-muted-foreground uppercase">
          Uniformando a México desde 1956
        </p>
      </div>

      <header className="mt-7">
        <h2 className="mt-2 flex items-center gap-2 font-display text-2xl leading-tight font-semibold text-foreground">
          <UserPlus className="size-6 text-primary" strokeWidth={2} />
          Cliente nuevo
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Una pregunta a la vez. Con nombre y WhatsApp ya se puede levantar el pedido.
        </p>
      </header>

      <div className="mt-6 space-y-2.5">
        {/* ── 1 · Nombre ─────────────────────────────────────────────────── */}
        <Bloque
          abierto={paso === "nombre"}
          hecho={nombreOk}
          icono={<UserPlus className="size-4" />}
          rotulo="Nombre"
          valor={e.clienteClave ? `${nombre} · ${e.clienteClave}` : nombre}
          onEditar={() => setEditando("nombre")}
        >
          <input
            ref={refNombre}
            autoComplete="off"
            value={e.cliente}
            onChange={(ev) => setEncabezado({ cliente: ev.target.value })}
            onKeyDown={(ev) => avanzar(ev, nombreOk)}
            placeholder="Nombre, empresa o escuela"
            className={campo}
          />
          <p className={pista}>Así se va a imprimir en el pedido y en la factura.</p>

          {/* La clave del cliente: su identidad en el ERP. Se propone sola desde
           * el nombre y se comprueba contra los 4 329 clientes que ya existen,
           * porque el ERP rechaza las repetidas. */}
          {nombreOk && (
            <div className="mt-3 flex flex-wrap items-end gap-2.5">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold text-foreground">
                  Clave del cliente
                </span>
                <input
                  value={e.clienteClave}
                  maxLength={MAX_CLAVE}
                  onChange={(ev) => {
                    setTocoClave(true);
                    setEncabezado({ clienteClave: ev.target.value.toUpperCase() });
                  }}
                  className={`min-h-12 w-44 rounded-xl border bg-card px-3 font-mono text-sm tracking-wide uppercase outline-none focus:ring-4 focus:ring-ring/20 ${
                    estadoClave === "ok"
                      ? "border-success/50 focus:border-primary"
                      : "border-warning"
                  }`}
                />
              </label>
              <p className="flex-1 text-[11px] leading-snug text-muted-foreground">
                {estadoClave === "ok" ? (
                  <>
                    Es con la que queda registrado.{" "}
                    {!tocoClave && <span className="font-semibold">La propusimos nosotros.</span>}
                  </>
                ) : (
                  <span className="font-semibold text-warning-foreground">
                    {motivoClave(estadoClave, e.clienteClave) ||
                      "Falta la clave con la que queda registrado."}
                  </span>
                )}
              </p>
              {/* HUECO DECLARADO. La comprobación contra "las que ya existen"
               * dejó de alcanzar a todas: al sacar los RFC del repo se fueron
               * con ellos las claves de 2 725 clientes que tenían su RFC COMO
               * clave. Quedan 1 604 de 4 329, así que "libre aquí" ya no
               * significa "libre en el ERP". Se dice, no se tapa. */}
              <p className="w-full text-[11px] leading-snug text-muted-foreground">
                Solo se compara contra {claves.length.toLocaleString("es-MX").replace(/,/g, " ")}{" "}
                claves de las 4 329 del ERP: a{" "}
                {CLIENTES_SIN_CLAVE_POR_EL_RFC.toLocaleString("es-MX").replace(/,/g, " ")} clientes
                su clave les llegaba con el RFC, que ya no se guarda aquí.{" "}
                <span className="font-semibold text-foreground">Confírmala en el ERP</span> antes de
                dar de alta.
              </p>
            </div>
          )}
        </Bloque>

        {/* ── 2 · WhatsApp ───────────────────────────────────────────────── */}
        {nombreOk && (
          <Bloque
            abierto={paso === "tel"}
            hecho={telOk}
            icono={<Phone className="size-4" />}
            rotulo="WhatsApp"
            valor={formatoTelefono(e.telefono)}
            onEditar={() => setEditando("tel")}
          >
            <input
              ref={refTel}
              inputMode="numeric"
              autoComplete="tel"
              value={formatoTelefono(e.telefono)}
              onChange={(ev) => setEncabezado({ telefono: soloDigitos(ev.target.value) })}
              onKeyDown={(ev) => avanzar(ev, telOk)}
              placeholder="833 123 4567"
              className={`${campo} tabular-nums`}
            />
            <p className={pista}>Por aquí se le avisa cuando el pedido está listo. Diez dígitos.</p>
          </Bloque>
        )}

        {/* ── 3 · Correo opcional y la pregunta de la factura ─────────────── */}
        {telOk && (
          <Bloque
            abierto={paso === "contacto"}
            hecho={factura !== null}
            icono={<AtSign className="size-4" />}
            rotulo="Correo y factura"
            valor={`${e.correo.trim() || "sin correo"} · ${factura ? "factura" : "sin factura"}`}
            onEditar={() => setEditando("contacto")}
          >
            <input
              ref={refCorreo}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={e.correo}
              onChange={(ev) => setEncabezado({ correo: ev.target.value })}
              onKeyDown={(ev) => avanzar(ev, correoOk && factura !== null)}
              placeholder="Correo (opcional)"
              className={campo}
            />
            {!correoOk && (
              <p className="mt-1.5 text-[11px] font-semibold text-warning-foreground">
                {correoInterno(e.correo)
                  ? "Ese es un correo de UNITAM. Aquí va el del cliente: por ahí se le manda la autorización del logotipo."
                  : "Ese correo no se ve completo. Déjalo en blanco si no lo tienes."}
              </p>
            )}

            <p className="mt-4 text-sm font-bold text-foreground">¿Va a facturar?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => responder(false)}
                className={`touch press rounded-xl border-2 px-4 text-sm font-bold ${
                  factura === false
                    ? "border-primary bg-brand-50 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                No, solo el pedido
              </button>
              <button
                type="button"
                onClick={() => responder(true)}
                className={`touch press rounded-xl border-2 px-4 text-sm font-bold ${
                  factura === true
                    ? "border-primary bg-brand-50 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Sí, con factura
              </button>
            </div>
          </Bloque>
        )}

        {/* ── 4 · Datos fiscales · solo si dijo que sí ────────────────────── */}
        <div className="disclose" data-abierto={factura === true}>
          <div className="pt-px">
            <section className="rounded-2xl border-2 border-primary/25 bg-card p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
                <ReceiptText className="size-3.5" />
                Datos para facturar
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                El nombre de arriba se usa tal cual como razón social: tiene que coincidir con la
                constancia de situación fiscal.
              </p>

              {/* Venta de mostrador: el ERP escribe solo el RFC generico del SAT
               * para publico en general y exige que sea exactamente ese. */}
              <button
                type="button"
                onClick={() =>
                  setEncabezado({
                    rfc: RFC_MOSTRADOR,
                    tipoPersona: "Venta mostrador",
                    regimenFiscal: "616 · Sin obligaciones fiscales",
                  })
                }
                className={`touch press mt-3 w-full rounded-xl border-2 px-3.5 text-xs font-bold ${
                  e.rfc === RFC_MOSTRADOR
                    ? "border-primary bg-brand-50 text-primary"
                    : "border-dashed border-border bg-card text-muted-foreground"
                }`}
              >
                Venta de mostrador · sin datos fiscales del cliente
              </button>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={rotulo}>
                    <Tag className="size-3.5 text-muted-foreground" />
                    RFC
                    {persona && (
                      <span className="ml-auto rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-primary">
                        {nombrePersona(persona)}
                      </span>
                    )}
                  </span>
                  <input
                    ref={refRfc}
                    autoComplete="off"
                    value={e.rfc}
                    onChange={(ev) => cambiarRfc(ev.target.value)}
                    placeholder="XAXX010101000"
                    className={`${campoChico} font-mono tracking-wider uppercase ${
                      e.rfc && !rfcValido(e.rfc) ? "border-warning" : ""
                    }`}
                  />
                </label>

                <label className="block">
                  <span className={rotulo}>
                    <MapPin className="size-3.5 text-muted-foreground" />
                    CP del domicilio fiscal
                  </span>
                  <input
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={entrega.codigoPostal}
                    onChange={(ev) =>
                      setEntrega({ codigoPostal: ev.target.value.replace(/\D/g, "").slice(0, 5) })
                    }
                    placeholder="89000"
                    className={`${campoChico} tabular-nums`}
                  />
                </label>

                <label className="block">
                  <span className={rotulo}>
                    <ReceiptText className="size-3.5 text-muted-foreground" />
                    Régimen fiscal
                  </span>
                  <select
                    value={e.regimenFiscal}
                    onChange={(ev) => setEncabezado({ regimenFiscal: ev.target.value })}
                    className={selector}
                  >
                    <option value="">Sin definir</option>
                    {regimenes.map((r) => (
                      <option key={r.clave} value={etiqueta(r)}>
                        {etiqueta(r)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className={rotulo}>
                    <ReceiptText className="size-3.5 text-muted-foreground" />
                    Uso de CFDI
                  </span>
                  <select
                    value={e.usoCfdi}
                    onChange={(ev) => setEncabezado({ usoCfdi: ev.target.value })}
                    className={selector}
                  >
                    <option value="">Sin definir</option>
                    {USOS_CFDI.map((u) => (
                      <option key={u.clave} value={etiqueta(u)}>
                        {etiqueta(u)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <p className="mt-2.5 text-[11px] leading-snug text-warning-foreground">
                {persona
                  ? "Solo se ofrecen los regímenes que el SAT permite para ese RFC."
                  : "Se ofrecen las claves que más se usan en mostrador."}{" "}
                El catálogo completo llega del ERP y está declarado como pendiente.
              </p>
            </section>
          </div>
        </div>

        {/* ── Condiciones de la tablet · dato, no decisión ────────────────── */}
        <div className="rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground">
              <Store className="size-3.5 text-muted-foreground" />
              {suc?.clave}
            </span>
            <span className="text-muted-foreground">IVA {(iva * 100).toFixed(0)} %</span>
            {iva === 0.08 && (
              <span className="rounded bg-warning/20 px-1.5 font-semibold text-warning-foreground">
                frontera
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <Building2 className="size-3.5" />
              {e.lista}
            </span>
            <button
              type="button"
              onClick={() => setCambiarCondiciones((v) => !v)}
              className="ml-auto font-semibold text-azure underline decoration-dotted"
            >
              {cambiarCondiciones ? "Listo" : "Cambiar"}
            </button>
          </div>
          <div className="disclose" data-abierto={cambiarCondiciones}>
            <div className="pt-2.5">
              <select
                value={e.sucursal}
                onChange={(ev) => setEncabezado({ sucursal: ev.target.value })}
                aria-label="Cambiar sucursal"
                className="w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm outline-none"
              >
                {SUCURSALES.map((sx) => (
                  <option key={sx.clave} value={sx.clave}>
                    {sx.clave}
                  </option>
                ))}
              </select>
              <div className="mt-2 flex flex-wrap gap-1.5">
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
        </div>
      </div>

      <div className="mt-7">
        {/* MISMO CTA QUE EL RESTO DEL FLUJO: rounded-xl y con `press`, para no
         * tener un radio y una respuesta táctil distintos al CTA de Paso1Cliente
         * y de los pasos siguientes. */}
        <button
          key={listo ? "listo" : "espera"}
          type="submit"
          disabled={!listo}
          className={`touch press cta-primario inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none ${
            listo ? "sheen-once" : ""
          }`}
        >
          Elegir prendas
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          {!nombreOk
            ? "Empieza por el nombre."
            : !telOk
              ? "Falta el WhatsApp, diez dígitos."
              : factura === null
                ? "Contesta si va a facturar."
                : factura && !fiscalOk
                  ? "Para facturar faltan RFC, código postal, régimen y uso de CFDI."
                  : "Todo listo. Presiona Enter."}
        </p>
      </div>
    </form>
  );
}

/* ── Bloque: pregunta abierta, o un renglón con palomita ya contestado ──── */

function Bloque({
  abierto,
  hecho,
  icono,
  rotulo: nombre,
  valor,
  onEditar,
  children,
}: {
  abierto: boolean;
  hecho: boolean;
  icono: React.ReactNode;
  rotulo: string;
  valor: string;
  onEditar: () => void;
  children: React.ReactNode;
}) {
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={onEditar}
        className="press flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left"
      >
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-full ${
            hecho ? "bg-success text-white" : "bg-secondary text-muted-foreground"
          }`}
        >
          {hecho ? <Check className="size-3.5" strokeWidth={3} /> : icono}
        </span>
        <span className="w-24 shrink-0 text-[11px] font-bold text-muted-foreground">{nombre}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {valor || "por capturar"}
        </span>
        <Pencil className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
    );
  }
  return (
    <section className="animate-rise rounded-2xl border-2 border-primary/30 bg-card p-4 shadow-[var(--shadow-soft)]">
      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
        {icono}
        {nombre}
      </p>
      <div className="mt-2">{children}</div>
    </section>
  );
}

const campo =
  "w-full rounded-xl border-2 border-input bg-card px-4 py-3.5 text-lg font-semibold outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-ring/20";
const campoChico =
  "w-full rounded-xl border border-input bg-card px-3.5 py-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20";
const selector =
  "min-h-12 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20";
const rotulo = "mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground";
const pista = "mt-1.5 text-[11px] leading-snug text-muted-foreground";
