import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AtSign,
  BadgeCheck,
  CalendarClock,
  Check,
  ChevronDown,
  CreditCard,
  MapPin,
  Phone,
  ReceiptText,
  Search,
  Store,
  Tag,
  UserRound,
} from "lucide-react";
import { ivaDeSucursal, SUCURSALES } from "@/lib/datos-reales";
import { LISTAS } from "@/lib/precios";
import { usePedido } from "@/lib/pedido-erp";
import { correoValido, formatoTelefono, soloDigitos, telefonoCompleto } from "@/lib/sat";
import { buscarClientesDelERP, type FilaCliente } from "@/server/clientes/directorio";
import { buscarDemo, fichaDemo, type FichaCliente } from "@/lib/clientes-demo";
import { MOTIVO_SIN_RFC } from "@/lib/rfc-de-cliente";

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

/** El índice real (`indice.server.ts`) no trae lista de precios por cliente: solo
 * los expedientes de demo la tienen. Nunca se inventa una lista para los
 * 4 329 restantes —se dice que está por confirmar, que es la verdad—. */
function listaDe(nombre: string): string | null {
  return fichaDemo(nombre)?.lista ?? null;
}

/** Los tres dominios que de verdad se teclean en el mostrador. No es un
 * catálogo: es el atajo que evita doce letras en un teclado de vidrio. */
const DOMINIOS = ["@gmail.com", "@hotmail.com", "@outlook.com"] as const;

/* PASO 1 · CLIENTE YA REGISTRADO.
 *
 * QUÉ CAMBIÓ EN ESTE REDISEÑO, Y POR QUÉ.
 *
 * Esta pantalla enseñaba SIETE bloques a la vez —marca, título, nombre,
 * WhatsApp, correo, sucursal, quién atiende y lista de precios—, todos del
 * mismo peso y todos desde el primer frame. Quien está enfrente no cuenta
 * campos: cuenta cuánto le van a preguntar, y siete cajas abiertas se leen
 * como siete preguntas aunque cinco ya vengan contestadas.
 *
 * Ahora la pantalla tiene UNA sola pregunta encendida a la vez:
 *
 *   1. EL NOMBRE, y nada más. Mientras no haya nombre no hay nada que ver: ni
 *      contacto, ni botón. Tres letras y un toque.
 *   2. EL CONTACTO se descubre cuando ya hay nombre, como UNA pregunta con
 *      dos respuestas —"¿cómo le avisamos?"— y no como dos campos sueltos.
 *   3. LO QUE LA TABLET YA SABE —sucursal, IVA, lista, quién atiende— se
 *      encoge a UN RENGLÓN que dice el estado completo y se abre solo si hay
 *      algo que corregir. No son preguntas: son datos, y un dato con marco de
 *      formulario miente sobre el trabajo que queda.
 *
 * LA MARCA Y EL TÍTULO SE FUERON. El logo se repetía tres veces en la misma
 * pantalla —encabezado, formulario, y otra vez en la ficha—, y "Nuevo pedido"
 * decía lo mismo que la pregunta grande que RENO ya hace arriba.
 *
 * LO QUE NO CAMBIÓ. La búsqueda contra la base real, el expediente que llena
 * el pedido completo, el contacto recordado por tablet, y que sin agente el
 * pedido no se levanta (`UscClientesEdit.cs:455`): ese renglón no se puede
 * cerrar mientras esté vacío.
 *
 * Y UNA FUGA QUE SE TAPÓ DE PASO: el contacto vivía tras `data-abierto=
 * {!reconocido}`, así que un cliente reconocido SIN teléfono en el índice
 * enseñaba "por capturar" y no daba dónde capturarlo. Ahora el contacto es
 * siempre el mismo sitio, venga de la base o se escriba a mano.
 */
export function Paso1Cliente({
  onContinuar,
  onClienteNuevo,
}: {
  onContinuar: () => void;
  /** Camino de alta cuando la búsqueda no encuentra a nadie. */
  onClienteNuevo?: () => void;
}) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();
  const [sugerencias, setSugerencias] = useState<FilaCliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [reconocido, setReconocido] = useState(false);
  const [ficha, setFicha] = useState<FichaCliente | null>(null);
  const [ajustes, setAjustes] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const campoNombre = useRef<HTMLInputElement | null>(null);

  const listo = e.cliente.trim().length > 1;
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = ivaDeSucursal(e.sucursal);

  const telDigitos = soloDigitos(e.telefono);
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = e.correo.trim() !== "" && correoValido(e.correo);
  /* El renglón de ajustes no se puede cerrar sin agente: el ERP rechaza un
   * pedido sin vendedor, y esconderlo aquí es perderlo en la caja. */
  const faltaAgente = e.agente.trim() === "";
  const ajustesAbiertos = ajustes || faltaAgente;

  /* La búsqueda real solo dispara a partir de tres letras. */
  const intentoBusqueda = !reconocido && e.cliente.trim().length >= 3;
  const mostrandoEsqueleto = buscando && intentoBusqueda;
  const mostrandoResultados = abierto && !buscando && sugerencias.length > 0;
  const sinResultados = abierto && !buscando && intentoBusqueda && sugerencias.length === 0;
  const esUnico = sugerencias.length === 1;

  /* La base de clientes real se consulta EN EL SERVIDOR mientras se escribe
   * (`buscarClientesDelERP`): el directorio de 4 329 clientes ya no viaja al
   * navegador, solo las ≤ 8 coincidencias de lo tecleado. Misma espera de
   * 200 ms y mismo umbral de tres letras que antes. */
  useEffect(() => {
    const q = e.cliente;
    if (reconocido || q.trim().length < 3) {
      setSugerencias([]);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const id = setTimeout(() => {
      buscarClientesDelERP({ data: { q } })
        .then((r) => {
          if (!vivo) return;
          setTotal(r.total);
          // Los clientes con expediente completo salen primero.
          setSugerencias([...buscarDemo(q), ...r.filas] as FilaCliente[]);
          setAbierto(true);
        })
        /* Sin servidor no hay directorio: se queda sin sugerencias, como
         * antes cuando el archivo no cargaba. La captura a mano sigue. */
        .catch(() => undefined)
        .finally(() => vivo && setBuscando(false));
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.cliente, reconocido]);

  function elegir(c: FilaCliente) {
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
        rfc: e.rfc,
        clienteClave: c[1] || e.clienteClave,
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

  /* CUÁNDO APARECE EL RESTO. No con el primer carácter —eso sería el mismo
   * formulario de siempre, solo que retrasado un segundo— sino cuando el
   * nombre ya es un nombre: reconocido en la base, o escrito entero. */
  const hayNombre = reconocido || e.cliente.trim().length > 1;

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (listo) onContinuar();
      }}
      className="mx-auto w-full max-w-2xl"
    >
      {/* ═══ 1 · EL NOMBRE ════════════════════════════════════════════════
       * Este campo ES la pantalla. Encontrar a alguien que ya existe tiene que
       * costar tres letras y un toque, así que se lleva todo el peso: alto de
       * dedo, tipografía grande, el foco puesto al entrar, y al lado el único
       * acompañamiento que hay —cuántos clientes tiene la base—. */}
      <div className="relative z-30">
        <label className="block">
          <span className="mb-2 flex items-end justify-between gap-2">
            <span className="font-display text-lg font-semibold text-foreground">
              ¿A nombre de quién?
            </span>
            {total != null && !reconocido && (
              <span className="animate-rise text-[11px] font-semibold text-muted-foreground tabular-nums">
                {total.toLocaleString("es-MX")} clientes
              </span>
            )}
          </span>
          <span className="relative block">
            <Search
              className={`pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 transition-colors ${
                reconocido ? "text-success" : "text-muted-foreground"
              }`}
              aria-hidden
            />
            <input
              ref={campoNombre}
              autoFocus
              autoComplete="off"
              value={e.cliente}
              onChange={(ev) => {
                setReconocido(false);
                setEncabezado({ cliente: ev.target.value });
              }}
              onFocus={() =>
                (sugerencias.length > 0 || intentoBusqueda) && !buscando && setAbierto(true)
              }
              placeholder="Tres letras bastan"
              className={`min-h-[4.25rem] w-full rounded-2xl border-2 bg-card pr-14 pl-12 text-xl font-semibold outline-none transition-colors ${
                reconocido
                  ? "border-success bg-success/6"
                  : "border-input focus:border-primary focus:ring-4 focus:ring-ring/15"
              }`}
            />
            {reconocido && (
              <span className="pop-in pointer-events-none absolute top-1/2 right-4 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-success text-white">
                <Check className="size-5" strokeWidth={3} />
              </span>
            )}
          </span>
        </label>

        {/* Mientras se consulta la base, esqueletos con la forma exacta del
         * resultado: dicen "esto ya viene" sin un giro suelto sin destino. */}
        {mostrandoEsqueleto && (
          <div className="absolute z-40 mt-1.5 w-full space-y-1.5 rounded-2xl bg-card p-1.5 shadow-lg">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex min-h-16 items-center gap-3 rounded-xl px-3 py-2.5">
                <span className="skeleton size-10 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1 space-y-2">
                  <span className="skeleton block h-3.5 w-2/3 rounded" />
                  <span className="skeleton block h-2.5 w-1/3 rounded" />
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Resultados de la base real: cada uno es un blanco de dedo que ya
         * dice lo que hace falta para decidir, sin abrir nada más. */}
        {mostrandoResultados && (
          <ul className="absolute z-40 mt-1.5 max-h-[min(20rem,50vh)] w-full space-y-1.5 overflow-y-auto overscroll-contain rounded-2xl bg-card p-1.5 shadow-lg">
            {esUnico && (
              <li className="px-2.5 pt-0.5 pb-1 text-[11px] font-bold tracking-wide text-primary uppercase">
                Una sola coincidencia: es tu respuesta
              </li>
            )}
            {sugerencias.map((c, i) => {
              const lista = listaDe(c[0]);
              return (
                <li
                  key={c[0] + c[1]}
                  className="stagger"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={() => elegir(c)}
                    className={`press flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
                      esUnico ? "bg-primary/6 ring-2 ring-primary/50" : "active:bg-brand-50"
                    }`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-xs font-bold text-primary">
                      {c[0].slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 block text-sm font-bold text-foreground">
                        {c[0]}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[11px]">
                        <span className="font-mono text-muted-foreground">
                          {c[1] || "Sin clave registrada"}
                        </span>
                        <span
                          className={
                            lista ? "font-semibold text-primary" : "text-muted-foreground italic"
                          }
                        >
                          {lista ?? "Lista por confirmar"}
                        </span>
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Sin resultado: se dice con todas sus letras, no con un silencio ni
         * con un modal de disculpa, y se ofrece el otro camino ahí mismo. */}
        {sinResultados && (
          <p className="absolute z-40 mt-1.5 w-full rounded-2xl bg-card px-4 py-3.5 text-sm leading-relaxed text-muted-foreground shadow-lg">
            <strong className="font-bold text-foreground">"{e.cliente.trim()}"</strong> no está en
            la base de {total != null ? total.toLocaleString("es-MX") : "los"} clientes de UNITAM.{" "}
            {onClienteNuevo ? (
              <button
                type="button"
                onClick={onClienteNuevo}
                className="font-bold text-primary underline decoration-dotted"
              >
                Darlo de alta como cliente nuevo
              </button>
            ) : (
              "Hay que darlo de alta como cliente nuevo."
            )}
          </p>
        )}
      </div>

      {/* ═══ EL EXPEDIENTE ════════════════════════════════════════════════
       * Lo que UNITAM ya sabe de él: no es un formulario, es la prueba de que
       * eso ya no hay que preguntarlo. El contacto NO vive aquí —vive abajo,
       * donde se puede corregir— para que exista un solo sitio donde tocarlo. */}
      {reconocido && (
        <article className="animate-rise mt-4 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-[var(--shadow-soft)]">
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
              className="press ml-auto min-h-11 rounded-lg px-2 text-[11px] font-bold text-primary underline decoration-dotted"
            >
              No es él
            </button>
          </div>

          <dl className="mt-3 space-y-px overflow-hidden rounded-xl border border-border">
            {(
              [
                [Tag, "RFC", e.rfc, true, !e.rfc],
                [ReceiptText, "Régimen fiscal", e.regimenFiscal, false, false],
                [ReceiptText, "Uso de CFDI", e.usoCfdi, false, false],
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
            ).map(([Icono, k, v, mono, alerta]) => (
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

          {/* PLACEHOLDER HONESTO. El RFC salió del repositorio —lleva la fecha
           * de nacimiento embebida—, así que reconocer al cliente ya no lo
           * trae. El renglón de arriba diría "por capturar" sin explicar por
           * qué, y eso parece un campo olvidado. Aquí se dice el motivo, sin
           * frenar: cliente-alta.ts valida lo que se escriba. */}
          {!e.rfc && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
              <Tag className="mt-px size-3 shrink-0" />
              <span>{MOTIVO_SIN_RFC}</span>
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-primary">
              <CreditCard className="size-3.5" />
              {e.lista} · {e.condicionPago}
            </span>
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
                  {ficha.saldo.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} de{" "}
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

      {/* ═══ 2 · CÓMO LE AVISAMOS ═════════════════════════════════════════
       * Solo aparece cuando ya hay nombre, y se presenta como UNA pregunta con
       * dos respuestas, no como dos campos de un formulario. El teléfono se
       * escribe agrupado mientras se teclea y se palomea solo al décimo
       * dígito; el correo se termina con un toque en el dominio. */}
      {hayNombre && (
        <div className="mt-5">
          <div className="pb-px">
            <p className="font-display text-lg font-semibold text-foreground">
              ¿Cómo le avisamos cuando esté listo?
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5">
                  <Phone className="size-3.5 text-muted-foreground" />
                  <span className="text-xs font-bold text-foreground">WhatsApp</span>
                  {telOk ? (
                    <span className="pop-in inline-flex items-center gap-0.5 rounded-full bg-success/15 px-1.5 text-[10px] font-bold text-success">
                      <Check className="size-2.5" strokeWidth={3.5} />
                      listo
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                      {telDigitos.length}/10
                    </span>
                  )}
                </span>
                <input
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={formatoTelefono(e.telefono)}
                  onChange={(ev) => {
                    const d = soloDigitos(ev.target.value);
                    setEncabezado({ telefono: d });
                    if (reconocido) guardarContacto(e.cliente, { telefono: d });
                  }}
                  placeholder="833 123 4567"
                  className={`min-h-14 w-full rounded-xl border-2 bg-card px-3.5 text-lg font-semibold tabular-nums outline-none transition-colors ${
                    telOk ? "border-success bg-success/5" : "border-input focus:border-primary"
                  }`}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5">
                  <AtSign className="size-3.5 text-muted-foreground" />
                  <span className="text-xs font-bold text-foreground">Correo</span>
                  {correoOk ? (
                    <span className="pop-in inline-flex items-center gap-0.5 rounded-full bg-success/15 px-1.5 text-[10px] font-bold text-success">
                      <Check className="size-2.5" strokeWidth={3.5} />
                      listo
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      opcional
                    </span>
                  )}
                </span>
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={e.correo}
                  onChange={(ev) => {
                    setEncabezado({ correo: ev.target.value });
                    if (reconocido) guardarContacto(e.cliente, { correo: ev.target.value });
                  }}
                  placeholder="para enviarle el pedido"
                  className={`min-h-14 w-full rounded-xl border-2 bg-card px-3.5 text-base outline-none transition-colors ${
                    correoOk ? "border-success bg-success/5" : "border-input focus:border-primary"
                  }`}
                />
                {/* El atajo del dominio: aparece en cuanto hay algo escrito y
                 * todavía no hay arroba, y se va solo al elegirlo. */}
                {e.correo.length > 1 && !e.correo.includes("@") && (
                  <span>
                    <span className="block">
                      <span className="flex flex-wrap gap-1.5 pt-2">
                        {DOMINIOS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              const v = e.correo + d;
                              setEncabezado({ correo: v });
                              if (reconocido) guardarContacto(e.cliente, { correo: v });
                            }}
                            className="press min-h-11 rounded-lg border border-border bg-secondary px-2.5 text-xs font-semibold text-foreground"
                          >
                            {d}
                          </button>
                        ))}
                      </span>
                    </span>
                  </span>
                )}
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ═══ 3 · LO QUE LA TABLET YA SABE ═════════════════════════════════
       * Sucursal, IVA, lista de precios y quién atiende: cuatro datos que no
       * cambian entre un pedido y el siguiente, en un renglón que los dice
       * todos y se abre solo si hay algo que corregir.
       *
       * Mientras falte el agente el renglón no se puede cerrar —sin vendedor
       * el ERP rechaza el pedido (`UscClientesEdit.cs:455`)— y se pinta en
       * ámbar: es la única de las cuatro que todavía es una pregunta. */}
      <div
        className={`mt-5 overflow-hidden rounded-2xl border ${
          faltaAgente ? "border-warning bg-warning/10" : "border-border bg-secondary/50"
        }`}
      >
        <button
          type="button"
          onClick={() => !faltaAgente && setAjustes((v) => !v)}
          aria-expanded={ajustesAbiertos}
          className="press flex min-h-14 w-full flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5 text-left"
        >
          <Store className="size-4 shrink-0 text-muted-foreground" />
          <span className="text-[13px] font-semibold text-foreground">
            {suc?.clave} · IVA {(iva * 100).toFixed(0)} %{iva === 0.08 && " frontera"} · Lista{" "}
            {e.lista}
          </span>
          {faltaAgente ? (
            <span className="text-[12px] font-bold text-warning-foreground">
              · falta quién atiende
            </span>
          ) : (
            <span className="text-[12px] text-muted-foreground">· atiende {e.agente}</span>
          )}
          {!faltaAgente && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-azure">
              {ajustesAbiertos ? "Listo" : "Ajustar"}
              <ChevronDown
                className={`size-3.5 transition-transform ${ajustesAbiertos ? "rotate-180" : ""}`}
              />
            </span>
          )}
        </button>

        {/* CERRADO NO EXISTE (B26). Con `.disclose` la fila cerraba a 0fr, pero
         * el relleno del hijo le dejaba altura y el campo seguía en el DOM:
         * «Quién atiende» asomaba bajo el renglón y se podía llenar sin verlo.
         * Ahora solo se monta abierto. */}
        {ajustesAbiertos && (
          <div>
            <div>
              <div className="space-y-3 px-4 pt-1 pb-4">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                    Quién atiende
                  </span>
                  <input
                    value={e.agente}
                    onChange={(ev) => setEncabezado({ agente: ev.target.value.toUpperCase() })}
                    placeholder="Tu nombre o número de nómina"
                    aria-label="Quién atiende"
                    className={`min-h-12 w-full rounded-xl border-2 bg-card px-3 text-sm font-semibold outline-none ${
                      faltaAgente ? "border-warning" : "border-input focus:border-primary"
                    }`}
                  />
                  {faltaAgente && (
                    <span className="mt-1 block text-[11px] font-semibold text-warning-foreground">
                      Sin esto el pedido no se puede levantar: el sistema no acepta un pedido sin
                      vendedor.
                    </span>
                  )}
                </label>

                <div>
                  <span className="mb-1 block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                    Lista de precios
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {LISTAS.map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setEncabezado({ lista: l })}
                        className={`press min-h-11 rounded-lg border-2 px-3 text-xs font-bold ${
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

                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                    Sucursal de esta tablet
                  </span>
                  <select
                    value={e.sucursal}
                    onChange={(ev) => setEncabezado({ sucursal: ev.target.value })}
                    aria-label="Cambiar sucursal"
                    className="min-h-12 w-full rounded-xl border-2 border-input bg-card px-3 text-sm font-semibold outline-none"
                  >
                    {SUCURSALES.map((sx) => (
                      <option key={sx.clave} value={sx.clave}>
                        {sx.clave} · serie {sx.serie}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ═══ SEGUIR ═══════════════════════════════════════════════════════
       * El botón tampoco está desde el primer frame: mientras no haya nombre
       * no hay nada que confirmar, y un botón apagado esperando es una
       * pregunta más en la pantalla. */}
      {hayNombre && (
        <div className="mt-6">
          <div className="pb-px">
            <button
              key={listo ? "listo" : "espera"}
              type="submit"
              disabled={!listo}
              className="touch press cta-primario inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
            >
              Elegir prendas
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
            <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
              Con el nombre basta para seguir: el WhatsApp se puede completar después.
            </p>
          </div>
        </div>
      )}
    </form>
  );
}
