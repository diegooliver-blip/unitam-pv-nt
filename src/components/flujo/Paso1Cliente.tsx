import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  CreditCard,
  MapPin,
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
import { buscarClientesDelERP, type FilaCliente } from "@/server/clientes/directorio";
import { buscarDemo, fichaDemo } from "@/lib/clientes-demo";
import { MOTIVO_SIN_RFC } from "@/lib/rfc-de-cliente";
import { leerContacto } from "@/lib/contacto-de-cliente";
import { bridge, useClientesDelErp } from "@/lib/erp/bridge-cliente";
import { encabezadoDesdeFicha } from "@/lib/erp/ficha-del-cliente";
import type { ClienteDelErp } from "@/lib/erp/contrato-bridge";
import { listaInicialDelCliente, listasDelCliente } from "@/lib/erp/listas-del-cliente";
import { useNivelAtras } from "@/lib/atras";
import { useMarcarPaso } from "./navegacion";
import { listasDelCliente as leerListasDelCliente } from "@/server/erp/clientes";

/** Una coincidencia como la pinta la pantalla, venga del ERP o del índice. */
type Coincidencia = { nombre: string; clave: string; etiqueta: string | null; elegir: () => void };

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
/** Clave del cliente del ERP cuya ficha se espera (descarta respuestas viejas).
 *  De MÓDULO, no `useRef`: al pasar a «¿Son sus datos?» el componente se vuelve a
 *  montar, el ref nacía en null y la ficha (régimen, uso CFDI, correo) llegaba y
 *  se tiraba como «de otro cliente» (entrenamiento de pedidos, 2026-10-27). */
const fichaPedida: { current: string | null } = { current: null };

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
  const [reconocido, setReconocido] = useState(() => e.registrado && e.cliente.trim().length > 1);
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
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = tasaIvaDeSucursal(e.sucursal).tasa;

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
    setEncabezado({
      cliente: c.nombre,
      clienteClave: c.clave,
      rfc: c.rfc ?? e.rfc,
      registrado: true,
      buscandoCliente: false,
      /* Estar en el ERP no dice si HOY factura: se pregunta en el cobro. */
      factura: null,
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
      setEncabezado({ ...encabezadoDesdeFicha(r.datos, sucursal), buscandoCliente: false });
    });
  }

  function elegir(c: FilaCliente) {
    fichaPedida.current = null;
    const exp = fichaDemo(c[0]);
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
        buscandoCliente: false,
        /* Estar en el ERP no dice si HOY factura: se pregunta en el cobro. */
        factura: null,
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
        buscandoCliente: false,
        /* Estar en el ERP no dice si HOY factura: se pregunta en el cobro. */
        factura: null,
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
    setEncabezado({
      cliente: "",
      rfc: "",
      clienteClave: "",
      registrado: false,
      buscandoCliente: false,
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
        setEncabezado({ buscandoCliente: false });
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
                  setEncabezado({ cliente: ev.target.value, buscandoCliente: true });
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
              /* CREDENCIAL DEL CLIENTE (Diego, 2026-10-28): una ficha tipo
               * credencial para reconocerlo de un vistazo. Mismos datos que
               * antes, sin las listas habilitadas. */
              <article
                data-testid="credencial-cliente"
                className="mx-auto w-full max-w-2xl overflow-hidden rounded-[var(--tela-radio-l)] border border-[var(--tela-papel-borde)] bg-[var(--tela-papel)] shadow-[var(--tela-sombra-2)]"
              >
                <div className="flex items-center gap-3 bg-[var(--tela-navy)] px-5 py-2.5 text-white">
                  <span className="text-[11px] font-bold tracking-[0.18em] uppercase opacity-90">
                    Cliente UNITAM
                  </span>
                  {e.clienteClave && (
                    <span className="ml-auto rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-xs font-semibold tracking-wider">
                      {e.clienteClave}
                    </span>
                  )}
                </div>

                <div className="flex items-start gap-4 px-5 pt-4">
                  <span
                    aria-hidden
                    className="grid size-16 shrink-0 place-items-center rounded-full bg-[var(--tela-azure-suave)] font-[family-name:var(--tela-letra-pregunta)] text-2xl font-semibold text-[var(--tela-navy)] ring-2 ring-[var(--tela-azure)] ring-offset-2 ring-offset-[var(--tela-papel)]"
                  >
                    {e.cliente
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p.charAt(0))
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-[family-name:var(--tela-letra-pregunta)] text-2xl leading-tight font-semibold text-[var(--tela-tinta)]">
                      {e.cliente}
                    </h2>
                    {e.tipoPersona && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--tela-navy-suave)] px-2 py-0.5 text-xs font-semibold text-[var(--tela-navy)]">
                        <UserRound className="size-3.5" aria-hidden />
                        {e.tipoPersona}
                      </span>
                    )}
                  </div>
                  <button type="button" onClick={limpiarCliente} className="tela-chip shrink-0">
                    No es él
                  </button>
                </div>

                <dl className="mx-5 mt-4 grid gap-x-6 gap-y-2 border-t border-dashed border-[var(--tela-borde)] pt-3 sm:grid-cols-2">
                  {(
                    [
                      [Tag, "RFC", e.rfc, true, !e.rfc],
                      [ReceiptText, "Uso de CFDI", e.usoCfdi, false, false],
                      [ReceiptText, "Régimen fiscal", e.regimenFiscal, false, false],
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
                    <div
                      key={k}
                      className={`flex items-start gap-2 ${k === "RFC" || k === "Uso de CFDI" ? "" : "sm:col-span-2"}`}
                    >
                      <Icono
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--tela-texto-2)]"
                        aria-hidden
                      />
                      <dt className="w-24 shrink-0 text-xs font-semibold text-[var(--tela-texto-2)]">
                        {k}
                      </dt>
                      <dd
                        className={`line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug font-semibold ${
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
                  <p className="mx-5 mt-2 flex items-start gap-1.5 text-xs leading-snug text-[var(--tela-texto-2)]">
                    <Tag className="mt-px size-3 shrink-0" aria-hidden />
                    <span>{MOTIVO_SIN_RFC}</span>
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 bg-[var(--tela-azure-suave)] px-5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--tela-navy)]">
                    <CreditCard className="size-3.5" aria-hidden />
                    {e.lista} · {e.condicionPago}
                  </span>
                </div>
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
                  </label>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-2">
              <button type="submit" disabled={!listo} className="tela-boton-hilo min-w-[18rem]">
                {reconocido ? "Sí, son sus datos · Elegir prendas" : "Elegir prendas"}
                <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
              </button>
            </div>
          </div>
        )}
      </Escena>
    </form>
  );
}
