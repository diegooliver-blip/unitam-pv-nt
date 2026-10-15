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
  UserPlus,
  UserRound,
} from "lucide-react";
import { Escena, Espera, Pregunta } from "@/components/tela";
import { SUCURSALES } from "@/lib/datos-reales";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { LISTAS, listaValida, type Lista } from "@/lib/precios";
import { usePedido } from "@/lib/pedido-erp";
import { correoValido, formatoTelefono, soloDigitos, telefonoCompleto } from "@/lib/sat";
import { buscarClientesDelERP, type FilaCliente } from "@/server/clientes/directorio";
import { buscarDemo, fichaDemo, type FichaCliente } from "@/lib/clientes-demo";
import { MOTIVO_SIN_RFC } from "@/lib/rfc-de-cliente";
import { bridge, useClientesDelErp } from "@/lib/erp/bridge-cliente";
import { encabezadoDesdeFicha } from "@/lib/erp/ficha-del-cliente";
import type { ClienteDelErp } from "@/lib/erp/contrato-bridge";
import {
  listaInicialDelCliente,
  listasDeBordadoDelEncabezado,
  listasDelEncabezado,
  listasDelCliente,
  motivosDeListasOcultas,
} from "@/lib/erp/listas-del-cliente";
import { ListasPorElemento } from "./ListasPorElemento";
import { useNivelAtras } from "@/lib/atras";
import { useMarcarPaso } from "./navegacion";
import { SUCURSAL_DE_LISTAS, SUCURSALES_DEL_PILOTO } from "@/lib/erp/hardcodes";
import { listasDelCliente as leerListasDelCliente } from "@/server/erp/clientes";
import { BitacoraDeListas, useAnotarCambioDeLista } from "@/components/BitacoraDeListas";

/* v41 · El piloto solo ofrece sus sucursales (`hardcodes.ts`). */
const SUCURSALES_OFRECIDAS = SUCURSALES.filter((s) => SUCURSALES_DEL_PILOTO.includes(s.clave));

/** Una coincidencia como la pinta la pantalla, venga del ERP o del índice. */
type Coincidencia = { nombre: string; clave: string; etiqueta: string | null; elegir: () => void };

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
 * 4 329 restantes —se dice que está por confirmar, que es la verdad—.
 * Y sólo se enseña si el cliente la tiene habilitada por su prioridad del ERP
 * (2026-10-14): un menudeo no «es» DISTRIBUIDOR aunque su expediente lo diga. */
function listaDe(nombre: string, prioridad: number | null): string | null {
  const l = fichaDemo(nombre)?.lista ?? null;
  if (!l) return null;
  return listasDelCliente(prioridad).includes(listaValida(l)) ? l : null;
}

/** Los tres dominios que de verdad se teclean en el mostrador. No es un
 * catálogo: es el atajo que evita doce letras en un teclado de vidrio. */
const DOMINIOS = ["@gmail.com", "@hotmail.com", "@outlook.com"] as const;

/* PASO 1 · CLIENTE YA REGISTRADO · «El pedido se cose».
 *
 * UN PASO = UNA PREGUNTA. La pantalla se parte en dos sub-pasos con `Escena`:
 *
 *   1. «¿A nombre de quién?» — un campo grande y nada más. Las coincidencias
 *      de la base aparecen como etiquetas al teclear (con `Espera` mientras
 *      el servidor busca); tocar una la «cose» al hilo y avanza.
 *   2. EL EXPEDIENTE y «¿Cómo le avisamos?» — lo que UNITAM ya sabe de él, el
 *      contacto (opcional) y, plegado en «Más opciones», lo que la tablet ya
 *      sabe: quién atiende, lista, sucursal. Sin agente se abre solo: el ERP
 *      no acepta un pedido sin vendedor (`UscClientesEdit.cs:455`).
 *
 * LO QUE NO CAMBIÓ. La búsqueda contra la base real, el expediente que llena
 * el pedido completo, el contacto recordado por tablet, `MOTIVO_SIN_RFC` y
 * el criterio de «listo». Cambió la piel y la secuencia, no el negocio.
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
  const anotarCambioDeLista = useAnotarCambioDeLista();
  /** Clave del cliente del ERP cuya ficha se espera (descarta respuestas viejas). */
  const fichaPedida = useRef<string | null>(null);
  const [sugerencias, setSugerencias] = useState<FilaCliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [reconocido, setReconocido] = useState(() => e.registrado && e.cliente.trim().length > 1);
  const [ficha, setFicha] = useState<FichaCliente | null>(() =>
    e.registrado ? fichaDemo(e.cliente) : null,
  );
  const [ajustes, setAjustes] = useState(false);
  const [abierto, setAbierto] = useState(false);
  /* El sub-paso visible. Volver con un cliente ya reconocido entra directo a
   * su expediente: la pregunta del nombre ya está contestada. */
  const [sub, setSub] = useState<"quien" | "datos">(() =>
    e.registrado && e.cliente.trim().length > 1 ? "datos" : "quien",
  );
  const campoNombre = useRef<HTMLInputElement | null>(null);
  /* 2 → 1 (Diego, 2026-10-15): de «Datos del cliente» atrás regresa a la
   * búsqueda, con el nombre puesto; ya no a la bienvenida. */
  useNivelAtras({
    profundidad: 2,
    puede: () => sub === "datos",
    volver: () => setSub("quien"),
  });
  useMarcarPaso(sub === "datos" ? "2" : "1");

  const listo = e.cliente.trim().length > 1;
  /* v43 · Solo las listas habilitadas; sin ficha del ERP, las de prioridad 0. */
  const listasOfrecidas = listasDelEncabezado(e);
  /* v44 · Las listas del cliente, del SQL (`GET /clientes/:clave/listas`:
   * spu_ListaPrecio_Lkp ∩ CUSTPRIORITY+fncClasifCli ∩ candados del guardado).
   * Mientras no llegan, o si el ERP no contesta, la regla local de v43. */
  const [listasErp, setListasErp] = useState<{
    clave: string;
    preferida: Lista | null;
    motivos: Partial<Record<Lista, string>>;
  } | null>(null);
  const deErp = listasErp && listasErp.clave === e.clienteClave ? listasErp : null;
  const listasOcultas = motivosDeListasOcultas({
    prioridad: e.prioridad ?? null,
    sucursal: SUCURSAL_DE_LISTAS,
  })
    .filter((x) => !listasOfrecidas.includes(x.lista))
    .map((x) => ({ ...x, motivo: deErp?.motivos[x.lista] ?? x.motivo }));
  const preferida = deErp?.preferida ?? null;
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = tasaIvaDeSucursal(e.sucursal).tasa;

  const telDigitos = soloDigitos(e.telefono);
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = e.correo.trim() !== "" && correoValido(e.correo);
  /* «Más opciones» no se puede cerrar sin agente: el ERP rechaza un pedido
   * sin vendedor, y esconderlo aquí es perderlo en la caja. */
  const faltaAgente = e.agente.trim() === "";
  const ajustesAbiertos = ajustes || faltaAgente;
  // Abierto por falta de agente, se queda abierto: si no, la primera letra
  // tecleada lo cerraba y se perdía el campo.
  useEffect(() => {
    if (faltaAgente) setAjustes(true);
  }, [faltaAgente]);

  /* v41 · 7-B. Si el bridge del ERP contesta, las coincidencias salen de
   * `/erp/clientes` (nombre, clave y tipo); si no, del índice de siempre. */
  const delErp = useClientesDelErp(reconocido ? "" : e.cliente);
  const clientesErp = delErp.r?.datos ?? null;
  const coincidencias: Coincidencia[] = clientesErp
    ? clientesErp.map((c) => ({
        nombre: c.nombre,
        clave: c.clave,
        etiqueta: c.tipo,
        elegir: () => elegirDelErp(c),
      }))
    : sugerencias.map((c) => ({
        nombre: c[0],
        clave: c[1],
        etiqueta: listaDe(c[0], c[2] ?? null),
        elegir: () => elegir(c),
      }));
  const ocupado = buscando || delErp.cargando;
  /* Las coincidencias del ERP abren la lista igual que las del índice. */
  useEffect(() => {
    if (clientesErp) setAbierto(true);
  }, [clientesErp]);

  /* La búsqueda real solo dispara a partir de tres letras. */
  const intentoBusqueda = !reconocido && e.cliente.trim().length >= 3;
  const mostrandoEsqueleto = ocupado && intentoBusqueda;
  const mostrandoResultados = abierto && !ocupado && coincidencias.length > 0;
  const sinResultados = abierto && !ocupado && intentoBusqueda && coincidencias.length === 0;
  const esUnico = coincidencias.length === 1;

  /* La base de clientes real se consulta EN EL SERVIDOR mientras se escribe
   * (`buscarClientesDelERP`): solo viajan las ≤ 8 coincidencias. Misma espera
   * de 200 ms y mismo umbral de tres letras que antes. */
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
          // Los clientes con expediente completo salen primero.
          setSugerencias([...buscarDemo(q), ...r.filas] as FilaCliente[]);
          setAbierto(true);
        })
        /* Sin servidor no hay directorio: se queda sin sugerencias. La
         * captura a mano sigue. */
        .catch(() => undefined)
        .finally(() => vivo && setBuscando(false));
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.cliente, reconocido]);

  /* v44 · Las listas que el SQL le habilita a ESTE cliente (2, 3, 4 o 5),
   * su preferida y el porqué de cada una que no. Si el ERP no contesta, se
   * queda la regla local ya aplicada: nada se inventa. */
  async function cargarListasDelErp(clave: string, preferidaFicha: string | null) {
    try {
      const r = await leerListasDelCliente({ data: { clave } });
      /* La server fn ya validó con `listasDelCliente` (api-v1/clientes.ts):
       * `r.datos` llega tipado; `null` = el cliente no existe en el ERP. */
      const datos = r?.datos;
      if (!datos) return;
      const v = { data: datos };
      const habilitadas = [...new Set(v.data.habilitadas.map((l) => listaValida(l)))];
      if (habilitadas.length === 0) return;
      const motivos: Partial<Record<Lista, string>> = {};
      for (const [l, m] of Object.entries(v.data.motivos)) motivos[listaValida(l)] = m;
      const pref = listaValida(v.data.preferida || preferidaFicha);
      setListasErp({ clave, preferida: habilitadas.includes(pref) ? pref : null, motivos });
      setEncabezado({
        listasHabilitadas: habilitadas,
        prioridad: v.data.prioridad,
        lista: listaInicialDelCliente(v.data.preferida || preferidaFicha, habilitadas),
      });
    } catch {
      /* ERP sin respuesta: se conserva la regla local. */
    }
  }

  /* v41 · Cliente del ERP: sus listas habilitadas (candado de
   * `spu_Pedidos_Ins_Upd`) y su lista preferida si está entre ellas. */
  function elegirDelErp(c: ClienteDelErp) {
    const habilitadas = listasDelCliente(c.prioridad);
    const contacto = leerContacto(c.nombre);
    setFicha(fichaDemo(c.nombre));
    setEncabezado({
      cliente: c.nombre,
      clienteClave: c.clave,
      rfc: c.rfc ?? e.rfc,
      registrado: true,
      lista: listaInicialDelCliente(c.listaPreferida, habilitadas),
      listasHabilitadas: habilitadas,
      prioridad: c.prioridad,
      ...(contacto.telefono ? { telefono: contacto.telefono } : {}),
      ...(contacto.correo ? { correo: contacto.correo } : {}),
    });
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
    setSub("datos");
    void cargarListasDelErp(c.clave, c.listaPreferida);
    /* v42 · La ficha del `_Sel` (+ su fila del `_Lkp`) trae la prioridad
     * exacta, régimen, uso CFDI y contacto: recalcula listas y prellena. Si
     * la colaboradora ya eligió otro cliente cuando llega, se descarta. */
    fichaPedida.current = c.clave;
    const sucursal = e.sucursal;
    void bridge.cliente(c.clave).then((r) => {
      if (!r || fichaPedida.current !== c.clave) return;
      setEncabezado(encabezadoDesdeFicha(r.datos, sucursal));
    });
  }

  /* Cambiar de sucursal cambia lo que el ERP permite (PLATINO): se recalcula
   * con la prioridad que ya trajo el cliente. */
  function cambiarSucursal(sucursal: string) {
    if (!e.listasHabilitadas) return setEncabezado({ sucursal });
    const habilitadas = listasDelCliente(e.prioridad ?? null);
    setEncabezado({
      sucursal,
      listasHabilitadas: habilitadas,
      lista: listaInicialDelCliente(e.lista, habilitadas),
    });
  }

  function elegir(c: FilaCliente) {
    fichaPedida.current = null;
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
        /* Sin ficha del ERP no hay prioridad: la lista del expediente solo
         * se aplica si la prioridad 0 la permite (`spu_Pedidos_Ins_Upd:439-451`). */
        lista: listaInicialDelCliente(exp.lista, listasDelCliente(c[2] ?? null)),
        condicionPago: exp.condicionPago,
        agente: exp.agente,
        regimenFiscal: exp.regimenFiscal,
        usoCfdi: exp.usoCfdi,
        tipoPersona: exp.tipoPersona,
        registrado: true,
        listasHabilitadas: undefined,
        /* La prioridad del ERP decide sus listas (copia de RM00101, 2026-10-14). */
        prioridad: c[2] ?? null,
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
        celular: exp.whatsapp,
      });
    } else {
      const contacto = leerContacto(c[0]);
      setEncabezado({
        cliente: c[0],
        rfc: e.rfc,
        clienteClave: c[1] || e.clienteClave,
        registrado: true,
        listasHabilitadas: undefined,
        /* La prioridad del ERP decide sus listas (copia de RM00101, 2026-10-14). */
        prioridad: c[2] ?? null,
        /* La lista que traía el pedido sólo se queda si este cliente la tiene. */
        lista: listaInicialDelCliente(e.lista, listasDelCliente(c[2] ?? null)),
        ...(contacto.telefono ? { telefono: contacto.telefono } : {}),
        ...(contacto.correo ? { correo: contacto.correo } : {}),
      });
    }
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
    setSub("datos");
  }

  function limpiarCliente() {
    setReconocido(false);
    setFicha(null);
    setEncabezado({
      cliente: "",
      rfc: "",
      clienteClave: "",
      registrado: false,
      listasHabilitadas: undefined,
      prioridad: undefined,
    });
    setSub("quien");
    window.setTimeout(() => campoNombre.current?.focus(), 650);
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!listo) return;
        if (sub === "quien") setSub("datos");
        else onContinuar();
      }}
      className="mx-auto w-full max-w-3xl px-4 min-[1600px]:max-w-6xl"
    >
      <Escena clave={sub} direccion={sub === "datos" ? "adelante" : "atras"}>
        {sub === "quien" ? (
          /* ═══ 1 · ¿A NOMBRE DE QUIÉN? ══════════════════════════════════ */
          <div className="flex flex-col items-center gap-6 pt-2">
            <Pregunta
              id="pregunta-quien"
              texto="¿A nombre de quién?"
              /* Sin el número de clientes de la base (Diego, 2026-10-09). */
              ayuda="Escribe el nombre, apellido o razón social del cliente. Con tres letras ya aparecen sus coincidencias: toca la suya para ver sus datos y confirmarlos."
            />
            <span className="relative block w-full max-w-xl min-[1600px]:max-w-3xl">
              <Search
                className="pointer-events-none absolute top-1/2 left-5 size-6 -translate-y-1/2 text-[var(--tela-texto-2)]"
                aria-hidden
              />
              <input
                ref={campoNombre}
                autoFocus
                autoComplete="off"
                aria-labelledby="pregunta-quien"
                value={e.cliente}
                onChange={(ev) => {
                  setReconocido(false);
                  setEncabezado({ cliente: ev.target.value });
                }}
                onFocus={() =>
                  (coincidencias.length > 0 || intentoBusqueda) && !ocupado && setAbierto(true)
                }
                placeholder="Nombre, empresa o escuela"
                className="tela-campo tela-campo--con-icono"
              />
            </span>

            <div className="w-full max-w-2xl min-[1600px]:max-w-6xl" aria-live="polite">
              {/* Mientras se consulta la base: la aguja cose y los huecos de
               * las etiquetas ya tienen la forma del resultado. */}
              {mostrandoEsqueleto && (
                <div className="flex flex-col items-center gap-3">
                  <Espera etapa="Buscando en la base de UNITAM…" />
                  <div className="grid w-full gap-3 sm:grid-cols-2 min-[1600px]:grid-cols-3">
                    {[0, 1].map((i) => (
                      <span key={i} className="skeleton block h-16 rounded-[18px]" />
                    ))}
                  </div>
                </div>
              )}

              {/* Las coincidencias, como etiquetas que se ofrecen. Cada una ya
               * dice lo que hace falta para decidir: clave y lista. */}
              {mostrandoResultados && (
                <ul className="grid gap-3 sm:grid-cols-2 min-[1600px]:grid-cols-3">
                  {esUnico && (
                    <li className="text-center text-sm font-semibold text-[var(--tela-azure)] sm:col-span-2">
                      Una sola coincidencia: es tu respuesta
                    </li>
                  )}
                  {coincidencias.slice(0, 8).map((c, i) => {
                    const lista = c.etiqueta;
                    return (
                      <li
                        key={c.nombre + c.clave}
                        className="stagger"
                        style={{ "--i": i } as React.CSSProperties}
                      >
                        <button
                          type="button"
                          onClick={c.elegir}
                          className={`press flex min-h-16 w-full items-center gap-3 rounded-[18px] border-[1.5px] bg-[var(--tela-fondo)] px-4 py-2.5 text-left shadow-[var(--tela-sombra-1)] ${
                            esUnico
                              ? "border-[var(--tela-azure)]"
                              : "border-[var(--tela-borde)] hover:border-[var(--tela-azure)]"
                          }`}
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--tela-navy-suave)] text-xs font-bold text-[var(--tela-navy)]">
                            {c.nombre.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-1 block text-[0.95rem] font-semibold text-[var(--tela-tinta)]">
                              {c.nombre}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs">
                              <span className="font-mono text-[var(--tela-texto-2)]">
                                {c.clave || "Sin clave registrada"}
                              </span>
                              <span
                                className={
                                  lista
                                    ? "font-semibold text-[var(--tela-azure)]"
                                    : "text-[var(--tela-texto-2)] italic"
                                }
                              >
                                {lista ?? "Lista por confirmar"}
                              </span>
                            </span>
                          </span>
                          <ArrowRight
                            className="size-4 shrink-0 text-[var(--tela-texto-2)]"
                            aria-hidden
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Sin resultado: se dice con todas sus letras y se ofrecen los
               * dos caminos ahí mismo. */}
              {sinResultados && (
                <div className="flex flex-col items-center gap-3 text-center">
                  <p className="text-base leading-relaxed text-[var(--tela-texto-2)]">
                    <strong className="font-semibold text-[var(--tela-tinta)]">
                      «{e.cliente.trim()}»
                    </strong>{" "}
                    no está en la base de clientes de UNITAM.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    {onClienteNuevo && (
                      <button type="button" onClick={onClienteNuevo} className="tela-boton-hilo">
                        <UserPlus className="size-5" aria-hidden />
                        Darlo de alta como cliente nuevo
                      </button>
                    )}
                    <button type="submit" className="tela-boton-hilo" data-variante="suave">
                      Seguir solo con el nombre
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ═══ 2 · EL EXPEDIENTE Y CÓMO LE AVISAMOS ══════════════════════ */
          <div className="flex flex-col gap-4 pt-1">
            {/* CONFIRMAR ANTES DE SEGUIR (Diego, 2026-10-09): elegir al cliente
             * ya no avanza solo al catálogo; aquí se revisa su resumen y se
             * confirma con «Sí, son sus datos». */}
            {reconocido && (
              <div className="text-center">
                <h2 className="font-[family-name:var(--tela-letra-pregunta)] text-[clamp(1.6rem,1.1rem+1.4vw,2.2rem)] leading-tight font-semibold text-[var(--tela-tinta)]">
                  ¿Son sus datos?
                </h2>
                <p className="mt-1 text-sm text-[var(--tela-texto-2)]">
                  Léele al cliente su nombre, RFC y dirección fiscal. Si algo no corresponde, toca
                  «No es él» y búscalo de nuevo.
                </p>
              </div>
            )}
            {reconocido ? (
              <article className="tela-tarjeta px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="font-[family-name:var(--tela-letra-pregunta)] text-2xl leading-tight font-semibold text-[var(--tela-tinta)]">
                    {e.cliente}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tela-azure-suave)] px-2.5 py-0.5 text-[13px] font-semibold text-[var(--tela-navy)]">
                    <BadgeCheck className="size-3.5" strokeWidth={2.6} aria-hidden />
                    Cliente UNITAM
                  </span>
                  {e.tipoPersona && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--tela-texto-2)]">
                      <UserRound className="size-3.5" aria-hidden />
                      {e.tipoPersona}
                    </span>
                  )}
                  <button type="button" onClick={limpiarCliente} className="tela-chip ml-auto">
                    No es él
                  </button>
                </div>

                <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {(
                    [
                      [Tag, "RFC", e.rfc, true, !e.rfc],
                      [ReceiptText, "Régimen fiscal", e.regimenFiscal, false, false],
                      [ReceiptText, "Uso de CFDI", e.usoCfdi, false, false],
                      [
                        MapPin,
                        "Dirección fiscal",
                        entrega.calle
                          ? `${entrega.calle} ${entrega.numExt}, ${entrega.colonia}, ${entrega.municipio} · CP ${entrega.codigoPostal}`
                          : "",
                        false,
                        false,
                      ],
                    ] as const
                  ).map(([Icono, k, v, mono, alerta]) => (
                    <div key={k} className="flex items-start gap-2">
                      <Icono
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--tela-texto-2)]"
                        aria-hidden
                      />
                      <dt className="w-24 shrink-0 text-xs font-semibold text-[var(--tela-texto-2)]">
                        {k}
                      </dt>
                      <dd
                        className={`line-clamp-1 min-w-0 flex-1 text-[13px] leading-snug font-semibold ${
                          mono ? "font-mono tracking-wide" : ""
                        } ${
                          v
                            ? "text-[var(--tela-tinta)]"
                            : alerta
                              ? "font-normal text-[var(--color-estimado-text)] italic"
                              : "font-normal text-[var(--tela-texto-2)] italic"
                        }`}
                      >
                        {v || "por capturar"}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* PLACEHOLDER HONESTO. El RFC salió del repositorio —lleva la
                 * fecha de nacimiento embebida—; aquí se dice el motivo. */}
                {!e.rfc && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs leading-snug text-[var(--tela-texto-2)]">
                    <Tag className="mt-px size-3 shrink-0" aria-hidden />
                    <span>{MOTIVO_SIN_RFC}</span>
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--tela-azure)]">
                    <CreditCard className="size-3.5" aria-hidden />
                    {e.lista} · {e.condicionPago}
                  </span>
                  {ficha && (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-[var(--tela-texto-2)]">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {ficha.pedidos} pedidos · último{" "}
                        {new Date(ficha.ultimoPedido).toLocaleDateString("es-MX", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                      <span className="ml-auto font-bold text-[var(--tela-tinta)] tabular-nums">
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

                {/* LISTAS HABILITADAS POR ELEMENTO (Diego, 2026-10-14): se
                 * deciden aquí, al elegir al cliente, con su prioridad del ERP.
                 * La prenda y el bordado pueden diferir: el bordado sólo se
                 * cobra en listas donde tiene precio. */}
                <ListasPorElemento
                  prenda={listasOfrecidas}
                  bordado={listasDeBordadoDelEncabezado(e)}
                  ocultas={listasOcultas}
                />
              </article>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <p className="font-display text-2xl font-semibold text-[var(--tela-tinta)]">
                  {e.cliente}
                </p>
                <span className="text-xs font-semibold text-[var(--color-estimado-text)]">
                  sin expediente en la base
                </span>
                <button type="button" onClick={limpiarCliente} className="tela-chip">
                  Cambiar nombre
                </button>
              </div>
            )}

            {/* ¿CÓMO LE AVISAMOS? — UNA pregunta con dos respuestas. El
             * teléfono se agrupa al teclear y se palomea al décimo dígito; el
             * correo se termina con un toque en el dominio. */}
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-3 w-full text-center font-[family-name:var(--tela-letra-pregunta)] text-[clamp(1.6rem,1.1rem+1.4vw,2.2rem)] leading-tight font-semibold text-[var(--tela-tinta)]">
                ¿Cómo le avisamos cuando esté listo?
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
                    <Phone className="size-4 text-[var(--tela-texto-2)]" aria-hidden />
                    WhatsApp
                    {telOk ? (
                      <span className="pop-in inline-flex items-center gap-0.5 text-xs font-bold text-[var(--tela-azure)]">
                        <Check className="size-3" strokeWidth={3.5} aria-hidden />
                        listo
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--tela-texto-2)] tabular-nums">
                        {telDigitos.length}/10 · opcional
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
                    className="tela-campo tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
                    <AtSign className="size-4 text-[var(--tela-texto-2)]" aria-hidden />
                    Correo
                    {correoOk ? (
                      <span className="pop-in inline-flex items-center gap-0.5 text-xs font-bold text-[var(--tela-azure)]">
                        <Check className="size-3" strokeWidth={3.5} aria-hidden />
                        listo
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--tela-texto-2)]">opcional</span>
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
                    className="tela-campo text-lg"
                  />
                  {/* El atajo del dominio: aparece en cuanto hay algo escrito y
                   * todavía no hay arroba, y se va solo al elegirlo. */}
                  {e.correo.length > 1 && !e.correo.includes("@") && (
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
                          className="tela-chip text-sm"
                        >
                          {d}
                        </button>
                      ))}
                    </span>
                  )}
                </label>
              </div>
            </fieldset>

            {/* MÁS OPCIONES · lo que la tablet ya sabe. Plegado; mientras falte
             * quién atiende se abre solo y no se puede cerrar. */}
            <div
              className={`rounded-[18px] border-[1.5px] ${
                faltaAgente
                  ? "border-[var(--tela-aviso)] bg-[var(--color-estimado-bg)]"
                  : "border-[var(--tela-borde)] bg-[var(--tela-fondo)]"
              }`}
            >
              <button
                type="button"
                onClick={() => !faltaAgente && setAjustes((v) => !v)}
                aria-expanded={ajustesAbiertos}
                className="press flex min-h-14 w-full flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-left"
              >
                <Store className="size-4 shrink-0 text-[var(--tela-texto-2)]" aria-hidden />
                <span className="text-[13px] font-semibold text-[var(--tela-tinta)]">
                  {suc?.clave} · IVA {(iva * 100).toFixed(0)} %{iva === 0.08 && " frontera"} · Lista{" "}
                  {e.lista}
                </span>
                {faltaAgente ? (
                  <span className="text-[13px] font-bold text-[var(--color-estimado-text)]">
                    · falta quién atiende
                  </span>
                ) : (
                  <span className="text-[13px] text-[var(--tela-texto-2)]">
                    · atiende {e.agente}
                  </span>
                )}
                {!faltaAgente && (
                  <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-bold text-[var(--tela-azure)]">
                    {ajustesAbiertos ? "Listo" : "Más opciones"}
                    <ChevronDown
                      className={`size-3.5 transition-transform ${ajustesAbiertos ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </span>
                )}
              </button>

              {/* Cerrado no existe (B26): solo se monta abierto. */}
              {ajustesAbiertos && (
                <div className="grid gap-3 px-4 pt-1 pb-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-[var(--tela-texto-2)]">
                      Quién atiende
                    </span>
                    {/* Fijo: JBARRIOS (DEFINIDO-POR-DIEGO, hardcodes.ts AGENTE_FIJO). */}
                    <input
                      value={e.agente}
                      readOnly
                      aria-label="Quién atiende"
                      className="tela-campo min-h-14 text-base"
                    />
                    {faltaAgente && (
                      <span className="mt-1 block text-xs font-semibold text-[var(--color-estimado-text)]">
                        Sin esto el pedido no se puede levantar: el sistema no acepta un pedido sin
                        vendedor.
                      </span>
                    )}
                  </label>
                  {/* Sin agente solo se pide el agente: sucursal y lista
                   * siguen plegadas hasta que alguien las pida. */}
                  {ajustes && (
                    <>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-[var(--tela-texto-2)]">
                          Sucursal de esta tablet
                        </span>
                        <select
                          value={e.sucursal}
                          onChange={(ev) => cambiarSucursal(ev.target.value)}
                          aria-label="Cambiar sucursal"
                          className="tela-campo min-h-14 text-base"
                        >
                          {SUCURSALES_OFRECIDAS.map((sx) => (
                            <option key={sx.clave} value={sx.clave}>
                              {sx.clave} · serie {sx.serie}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="sm:col-span-2">
                        <span className="mb-1 block text-xs font-semibold text-[var(--tela-texto-2)]">
                          Lista de precios
                        </span>
                        {/* v44 · Las listas de ESTE cliente, del SQL, como chips;
                         * la preferida marcada. Con una sola ya está aplicada. */}
                        <div className="flex flex-wrap gap-1.5" data-testid="listas-del-cliente">
                          {listasOfrecidas.map((l) => (
                            <button
                              key={l}
                              type="button"
                              onClick={() =>
                                setEncabezado({
                                  lista: l,
                                  ...anotarCambioDeLista({
                                    alcance: "pedido",
                                    anterior: e.lista,
                                    nueva: l,
                                  }),
                                })
                              }
                              aria-pressed={e.lista === l}
                              disabled={listasOfrecidas.length === 1}
                              className="tela-chip text-sm"
                            >
                              {l}
                              {preferida === l && (
                                <span className="ml-1.5 text-[11px] font-semibold text-[var(--tela-texto-2)]">
                                  · preferida
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                        <p className="mt-1 text-xs text-[var(--tela-texto-2)]">
                          {listasOfrecidas.length === 1
                            ? "La única que el ERP le permite a este cliente."
                            : `${listasOfrecidas.length} listas habilitadas para este cliente${deErp ? " · del ERP" : ""}.`}
                        </p>
                        <BitacoraDeListas />
                        {listasOcultas.length > 0 && (
                          <details className="mt-1.5 text-xs text-[var(--tela-texto-2)]">
                            <summary className="cursor-pointer">
                              Otras listas ({listasOcultas.length})
                            </summary>
                            <ul className="mt-1 space-y-0.5" data-testid="listas-ocultas">
                              {listasOcultas.map((x) => (
                                <li key={x.lista}>
                                  <span className="font-semibold">{x.lista}</span> · {x.motivo}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-2">
              <button type="submit" disabled={!listo} className="tela-boton-hilo min-w-[18rem]">
                {reconocido ? "Sí, son sus datos · Elegir prendas" : "Elegir prendas"}
                <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
              </button>
              <p className="text-center text-xs text-[var(--tela-texto-2)]">
                Con el nombre basta para seguir: el WhatsApp se puede completar después.
              </p>
            </div>
          </div>
        )}
      </Escena>
    </form>
  );
}
