import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CircleCheck,
  Hash,
  Landmark,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Store,
  UserPlus,
  X,
} from "lucide-react";
import {
  reconocerCliente,
  SIN_CONSULTAR,
  SIN_DATO,
  textoDeSucursal,
  type ReconocimientoDelCliente,
} from "@/lib/erp/reconocer-cliente";

/** El renglón del índice local no sabe dónde se registró el cliente. */
const SUCURSAL_SIN_CONSULTAR = "Sucursal sin consultar";
import { Espera, Pregunta } from "@/components/tela";
import { usePedido } from "@/lib/pedido-erp";
import { buscarClientesDelERP, type FilaCliente } from "@/server/clientes/directorio";
import { correoValido, formatoTelefono, telefonoCompleto } from "@/lib/sat";
import { leerContacto } from "@/lib/contacto-de-cliente";
import { bridge, useClientesDelErp, useEstadoDelBridge } from "@/lib/erp/bridge-cliente";
import { encabezadoDesdeFicha, encabezadoSinCliente } from "@/lib/erp/ficha-del-cliente";
import { listasDelCliente as FormaListasDelCliente } from "@/lib/erp/api-v1/clientes";
import type { ClienteDelErp } from "@/lib/erp/contrato-bridge";
import { listaInicialDelCliente, listasDelCliente } from "@/lib/erp/listas-del-cliente";
import { fichaSinPisarListas, parcheDeListasVivas, type ListasVivas } from "@/lib/erp/listas-vivas";
import { useNivelAtras } from "@/lib/atras";
import { useMarcarPaso } from "./navegacion";
import { PrecargaDelCliente } from "./ComprasAnteriores";
import { BotonVentasAcumuladas } from "./VentasAcumuladas";
import { nombrePropio } from "@/lib/nombre-propio";
import "./cliente-tela.css";

/** Lo más que el esqueleto espera al ERP antes de soltar lo que ya hay. */
const ESPERA_DEL_ERP_MS = 3000;
/** Lo más que se espera al directorio del servidor. */
const TOPE_DEL_DIRECTORIO_MS = 8000;

/** Una coincidencia como la pinta la pantalla, venga del ERP o del índice. */
type Coincidencia = {
  nombre: string;
  clave: string;
  etiqueta: string | null;
  /** Sucursal donde se registró, legible (2026-12-28); null = la fuente no la trae. */
  sucursal: string | null;
  elegir: () => void;
};

/* El índice real (`indice.server.ts`) no trae lista de precios por cliente:
 * nunca se inventa una —se dice que está por confirmar, que es la verdad—.
 * El expediente FICTICIO de demo (`clientes-demo.ts`) ya no sale en la
 * búsqueda (auditoría, 2026-11-12): llegaba primero, con el RFC en el lugar de
 * la clave y sin marca de demo, y un pedido real podía salir con sus datos. */

/* PASO 1 · CLIENTE YA REGISTRADO · «El pedido se cose».
 *
 * BUSCAR Y RECONOCER EN UNA SOLA PANTALLA (Diego, 2026-11-06: «ese paso y el
 * de buscar el cliente, se hicieran en un solo paso o pantalla […] ahí mismo
 * abajo, se despliegue en UN NUEVO FORMATO, el correo electrónico, número de
 * teléfono y nombre completo, SOLO ESO»). Sustituye la credencial del
 * 2026-10-28 y el sub-paso «¿Son sus datos?» del 2026-10-09.
 *
 *   · «¿A nombre de quién?» — el campo; con tres letras salen las
 *     coincidencias de la base (ERP vía bridge, o el índice si no contesta).
 *   · Al tocar una, debajo aparece la tarjeta del cliente: nombre completo,
 *     correo y teléfono. Lo que el ERP no trae se dice («Sin correo
 *     registrado»), nunca se rellena. «Sí, son sus datos · Elegir prendas»
 *     queda en esta misma pantalla.
 *
 * LO QUE NO CAMBIÓ. La búsqueda contra la base real, la ficha del ERP que
 * llena el pedido completo (RFC, régimen, uso, listas: siguen en el
 * encabezado aunque ya no se pinten aquí) y el contacto recordado por tablet.
 */
/** Clave del cliente del ERP cuya ficha se espera (descarta respuestas viejas).
 *  De MÓDULO, no `useRef`: al pasar a «¿Son sus datos?» el componente se vuelve a
 *  montar, el ref nacía en null y la ficha (régimen, uso CFDI, correo) llegaba y
 *  se tiraba como «de otro cliente» (entrenamiento de pedidos, 2026-10-27). */
const fichaPedida: { current: string | null } = { current: null };
/** Las listas vivas (`fncClasifCli`) del cliente elegido: la ficha no las pisa. */
const listasVivas: { current: ListasVivas | null } = { current: null };
/** 2026-12-28 · Lo que la tarjeta enseña para reconocer al cliente (sucursal
 *  del alta, RFC, C.P. fiscal, régimen, direcciones). De módulo por la misma
 *  razón que `fichaPedida`: al volver con la flecha el componente se remonta. */
const reconocimiento: { clave: string | null; vista: ReconocimientoDelCliente | null } = {
  clave: null,
  vista: null,
};

/** La ayuda de «¿A nombre de quién?» mientras se busca. */
const AYUDA_BUSQUEDA =
  "Escribe el nombre, apellido o razón social del cliente. Con tres letras ya aparecen sus coincidencias: toca la suya y aquí abajo salen sus datos.";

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
  const [abierto, setAbierto] = useState(false);
  /* Mientras la ficha del ERP (correo, teléfono) viene en camino. */
  const [fichaEnCamino, setFichaEnCamino] = useState(false);
  /* La ficha no se pudo leer: la tarjeta dice «no pude consultar», no «sin
   * correo registrado» (eso afirmaría que el ERP no lo tiene). */
  const [fichaFallo, setFichaFallo] = useState<ClienteDelErp | null>(null);
  const [vista, setVista] = useState<ReconocimientoDelCliente | null>(() =>
    reconocimiento.clave && reconocimiento.clave === e.clienteClave ? reconocimiento.vista : null,
  );
  const ponerVista = (clave: string | null, v: ReconocimientoDelCliente | null) => {
    reconocimiento.clave = clave;
    reconocimiento.vista = v;
    setVista(v);
  };
  /* La búsqueda en el servidor falló: no es «no está en la base». */
  const [errorBusqueda, setErrorBusqueda] = useState(false);
  const [reintento, setReintento] = useState(0);
  /* El renglón del índice que no trae clave: no se elige a ciegas. */
  const [avisoSinClave, setAvisoSinClave] = useState<string | null>(null);
  const campoNombre = useRef<HTMLInputElement | null>(null);
  /* Atrás con un cliente ya elegido: se quita la tarjeta y vuelven sus
   * coincidencias, con el nombre puesto (Diego, 2026-10-15: no a la
   * bienvenida). Sin cliente elegido, atrás va a la bienvenida. */
  useNivelAtras({
    profundidad: 2,
    puede: () => reconocido,
    volver: () => setReconocido(false),
  });
  /* El hilo sigue diciendo 1 mientras se busca y 2 con el cliente elegido. */
  useMarcarPaso(reconocido ? "2" : "1");

  /* El ERP rechaza un pedido sin vendedor (`UscClientesEdit.cs:455`). Es fijo
   * (AGENTE_FIJO), así que esto sólo se ve si alguien lo quitara. */
  const faltaAgente = e.agente.trim() === "";
  const listo = reconocido && e.cliente.trim().length > 1 && !faltaAgente;
  const motivoNoSigue = !reconocido
    ? "Busca al cliente y tócalo para ver sus datos."
    : faltaAgente
      ? "Falta quién atiende: el ERP no acepta un pedido sin vendedor."
      : null;

  /* v41 · 7-B. Si el bridge del ERP contesta, las coincidencias salen de
   * `/erp/clientes` (nombre, clave y tipo); si no, del índice de siempre. */
  const delErp = useClientesDelErp(reconocido ? "" : e.cliente);
  const clientesErp = delErp.r?.datos ?? null;
  const coincidencias: Coincidencia[] = clientesErp
    ? clientesErp.map((c) => ({
        nombre: c.nombre,
        clave: c.clave,
        etiqueta: c.tipo,
        sucursal: textoDeSucursal(c.sucursalAlta),
        elegir: () => elegirDelErp(c),
      }))
    : sugerencias.map((c) => ({
        nombre: c[0],
        clave: c[1],
        etiqueta: null,
        /* La copia local no sabe la sucursal: se dice, no se omite. */
        sucursal: SUCURSAL_SIN_CONSULTAR,
        elegir: () => elegir(c),
      }));
  /* EL ESQUELETO TIENE TOPE (auditoría 2026-11-14): con el bridge colgado,
   * «Buscando en la base de UNITAM…» se quedaba hasta el corte de 7,5 s y,
   * al caer, decía «no está en la base» —falso: no se pudo revisar—. Ahora a
   * los `ESPERA_DEL_ERP_MS` el esqueleto suelta lo que ya dio el índice y
   * dice que el ERP sigue en camino; si el ERP cae, lo dice con su nombre. */
  const [erpTarda, setErpTarda] = useState(false);
  useEffect(() => {
    setErpTarda(false);
    if (!delErp.cargando) return;
    const id = setTimeout(() => setErpTarda(true), ESPERA_DEL_ERP_MS);
    return () => clearTimeout(id);
  }, [delErp.cargando, e.cliente]);
  const estadoDelErp = useEstadoDelBridge();
  const ocupado = buscando || (delErp.cargando && !erpTarda);
  /* Las coincidencias del ERP abren la lista igual que las del índice. */
  useEffect(() => {
    if (clientesErp) setAbierto(true);
  }, [clientesErp]);

  /* La búsqueda real solo dispara a partir de tres letras. */
  const intentoBusqueda = !reconocido && e.cliente.trim().length >= 3;
  const mostrandoEsqueleto = ocupado && intentoBusqueda;
  const mostrandoResultados = abierto && !ocupado && coincidencias.length > 0;
  /* Un error del servidor NO es «no está en la base»: eso empujaba a dar de
   * alta otra vez a un cliente que sí existe. Sólo cuenta si el ERP tampoco
   * dio coincidencias (sin él, la lista sale del índice que falló). */
  const fallaLaBusqueda = errorBusqueda && !clientesErp && !ocupado && intentoBusqueda;
  const sinCoincidencias =
    !ocupado && intentoBusqueda && coincidencias.length === 0 && !fallaLaBusqueda;
  /* El ERP no contestó (o sigue sin contestar): «no está» no se puede decir. */
  const erpEnCamino = sinCoincidencias && delErp.cargando;
  const erpSinConexion =
    sinCoincidencias &&
    !delErp.cargando &&
    !clientesErp &&
    (estadoDelErp.modo === "caido" || estadoDelErp.modo === "copia");
  const sinResultados = abierto && sinCoincidencias && !erpEnCamino && !erpSinConexion;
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
    setErrorBusqueda(false);
    const id = setTimeout(() => {
      /* Con tope: un servidor que no contesta no deja el esqueleto colgado. */
      let tope = 0;
      Promise.race([
        buscarClientesDelERP({ data: { q } }),
        new Promise<never>((_, rechazar) => {
          tope = window.setTimeout(
            () => rechazar(new Error("tiempo agotado")),
            TOPE_DEL_DIRECTORIO_MS,
          );
        }),
      ])
        .finally(() => window.clearTimeout(tope))
        .then((r) => {
          if (!vivo) return;
          setSugerencias(r.filas);
          setAbierto(true);
        })
        /* Sin servidor no hay directorio: se borran las sugerencias de la
         * búsqueda anterior (ya no son de lo tecleado) y se dice que falló. */
        .catch(() => {
          if (!vivo) return;
          setSugerencias([]);
          setErrorBusqueda(true);
        })
        .finally(() => vivo && setBuscando(false));
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.cliente, reconocido, reintento]);

  /* v44 · Las listas que el SQL le habilita a ESTE cliente (2, 3, 4 o 5),
   * su preferida y el porqué de cada una que no. Si el ERP no contesta, se
   * queda la regla local ya aplicada: nada se inventa. */
  async function cargarListasDelErp(clave: string, preferidaFicha: string | null) {
    try {
      /* Por el bridge (alias `/erp/v1/*` en directo), igual que la ficha. La
       * server fn de la API v1 daba 503 SERVICIO_NO_CONFIGURADO en cada
       * cliente: en producción no hay ERP_API_URL porque el túnel del modo
       * `servidor` no existe todavía (docs/erp/puente-remoto.md). Sin bridge,
       * `bridge` devuelve null callado y se queda la regla local. */
      const r = await bridge.listasDelCliente(clave);
      const v = FormaListasDelCliente.safeParse(r?.datos);
      if (!v.success) return;
      /* La colaboradora ya eligió a otro: la respuesta vieja se tira. */
      if (fichaPedida.current !== clave) return;
      const parche = parcheDeListasVivas(v.data, preferidaFicha);
      if (!parche) return;
      /* Lo vivo gana a la ficha, llegue en el orden que llegue (`listas-vivas.ts`). */
      listasVivas.current = { clave, parche };
      setEncabezado(parche);
    } catch {
      /* ERP sin respuesta: se conserva la regla local. */
    }
  }

  /** Lee la ficha del `_Sel` (+ su fila del `_Lkp`): prioridad exacta,
   *  régimen, uso CFDI y contacto. Si ya se eligió a otro cuando llega, se
   *  tira. Si no se pudo leer, la tarjeta lo dice y ofrece reintentar. */
  function pedirFicha(c: ClienteDelErp) {
    fichaPedida.current = c.clave;
    const sucursal = e.sucursal;
    setFichaFallo(null);
    setFichaEnCamino(true);
    ponerVista(null, null);
    void bridge
      .cliente(c.clave)
      .then((r) => {
        if (fichaPedida.current !== c.clave) return;
        if (!r?.datos) {
          setFichaFallo(c);
          return;
        }
        ponerVista(c.clave, reconocerCliente(r.datos));
        setEncabezado({
          ...fichaSinPisarListas(
            encabezadoDesdeFicha(r.datos, sucursal),
            listasVivas.current,
            c.clave,
          ),
          buscandoCliente: false,
        });
      })
      .catch(() => {
        if (fichaPedida.current === c.clave) setFichaFallo(c);
      })
      .finally(() => fichaPedida.current === c.clave && setFichaEnCamino(false));
  }

  /* v41 · Cliente del ERP: sus listas habilitadas (candado de
   * `spu_Pedidos_Ins_Upd`) y su lista preferida si está entre ellas. */
  function elegirDelErp(c: ClienteDelErp) {
    const habilitadas = listasDelCliente(c.prioridad);
    const contacto = leerContacto(c.nombre);
    /* Primero en blanco todo lo del cliente anterior; encima, lo de éste. */
    setEncabezado({
      ...encabezadoSinCliente(),
      cliente: c.nombre,
      clienteClave: c.clave,
      rfc: c.rfc ?? "",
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
    setAvisoSinClave(null);
    /* v42 · La ficha recalcula listas y prellena; las listas del SQL, aparte.
     * Las dos se descartan si para entonces ya es otro cliente. */
    pedirFicha(c);
    void cargarListasDelErp(c.clave, c.listaPreferida);
  }

  /** Renglón del índice local (el ERP no contestó). */
  function elegir(c: FilaCliente) {
    fichaPedida.current = null;
    setFichaFallo(null);
    ponerVista(null, null);
    /* Sin clave en la copia local no se puede colgar el pedido de nadie:
     * antes se quedaba la clave del cliente anterior (o vacía, y el envío
     * quedaba pendiente hasta el final). */
    if (!c[1]) {
      setAvisoSinClave(c[0]);
      return;
    }
    setAvisoSinClave(null);
    const contacto = leerContacto(c[0]);
    setEncabezado({
      ...encabezadoSinCliente(),
      cliente: c[0],
      clienteClave: c[1],
      registrado: true,
      buscandoCliente: false,
      /* Estar en el ERP no dice si HOY factura: se pregunta en el cobro. */
      factura: null,
      /* La prioridad del ERP decide sus listas (copia de RM00101, 2026-10-14). */
      prioridad: c[2] ?? null,
      /* La lista que traía el pedido sólo se queda si este cliente la tiene. */
      lista: listaInicialDelCliente(e.lista, listasDelCliente(c[2] ?? null)),
      ...(contacto.telefono ? { telefono: contacto.telefono } : {}),
      ...(contacto.correo ? { correo: contacto.correo } : {}),
    });
    setFichaEnCamino(false);
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
  }

  /** Suelta al cliente elegido. Conserva sólo el nombre que se indique. */
  function soltarCliente(cliente: string) {
    setEncabezado({ ...encabezadoSinCliente(), cliente, buscandoCliente: cliente !== "" });
    fichaPedida.current = null;
    setFichaEnCamino(false);
    setFichaFallo(null);
    ponerVista(null, null);
  }

  function limpiarCliente() {
    setReconocido(false);
    setAvisoSinClave(null);
    soltarCliente("");
    window.setTimeout(() => campoNombre.current?.focus(), 50);
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!listo) return;
        setEncabezado({ buscandoCliente: false });
        onContinuar();
      }}
      className="mx-auto w-full max-w-3xl px-4 min-[1600px]:max-w-6xl"
    >
      {/* PANTALLA BAJA (1536×730, auditoría 2026-11-14): los blancos se
       * cierran y la pregunta baja un escalón, para que «Repetir último
       * pedido» y «Sí, son sus datos» queden a la vista (`.cliente-quien`,
       * styles-tela.css). La ayuda de búsqueda se queda siempre (DEFINIDO
       * 2026-10-09). */}
      <div className="flex flex-col items-center gap-6 pt-2 [@media(max-height:780px)]:gap-3 [@media(max-height:780px)]:pt-0 cliente-quien">
        <Pregunta
          id="pregunta-quien"
          texto="¿A nombre de quién?"
          /* Sin el número de clientes de la base (Diego, 2026-10-09). */
          ayuda={AYUDA_BUSQUEDA}
        />
        <span className="relative block w-full max-w-xl min-[1600px]:max-w-3xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-5 size-6 -translate-y-1/2 text-[var(--tela-texto-2)]"
            aria-hidden
          />
          <input
            ref={campoNombre}
            autoFocus={!reconocido}
            autoComplete="off"
            aria-labelledby="pregunta-quien"
            value={e.cliente}
            onChange={(ev) => {
              setReconocido(false);
              setAvisoSinClave(null);
              /* Reescribir el nombre de un cliente ya elegido lo suelta
               * completo: su clave, RFC y contacto no se quedan para otro. */
              if (e.registrado || e.clienteClave) soltarCliente(ev.target.value);
              else {
                fichaPedida.current = null;
                setFichaEnCamino(false);
                setEncabezado({ cliente: ev.target.value, buscandoCliente: true });
              }
            }}
            onFocus={() =>
              (coincidencias.length > 0 || intentoBusqueda) && !ocupado && setAbierto(true)
            }
            placeholder="Nombre, empresa o escuela"
            enterKeyHint="search"
            className={`tela-campo tela-campo--con-icono ${e.cliente ? "pr-14" : ""}`}
          />
          {e.cliente && (
            <button
              type="button"
              onClick={limpiarCliente}
              aria-label="Borrar y buscar otro cliente"
              className="press absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-full text-[var(--tela-texto-2)] hover:text-[var(--tela-tinta)]"
            >
              <X className="size-5" aria-hidden />
            </button>
          )}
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
                      data-unico={esUnico ? "" : undefined}
                      className="cliente-resultado"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="cliente-resultado__nombre">{nombrePropio(c.nombre)}</span>
                        <span className="cliente-resultado__meta">
                          <span
                            className="cliente-resultado__chip"
                            data-tipo="clave"
                            data-falta={c.clave ? undefined : ""}
                          >
                            {c.clave || "Sin clave registrada"}
                          </span>
                          <span
                            className="cliente-resultado__chip"
                            data-tipo="lista"
                            data-falta={lista ? undefined : ""}
                          >
                            {lista ?? "Lista por confirmar"}
                          </span>
                          {/* 2026-12-28 (Diego): dónde se registró el cliente. */}
                          {c.sucursal && (
                            <span
                              className="cliente-resultado__chip"
                              data-tipo="sucursal"
                              data-falta={
                                c.sucursal === SIN_DATO || c.sucursal === SUCURSAL_SIN_CONSULTAR
                                  ? ""
                                  : undefined
                              }
                            >
                              <Store className="size-3" aria-hidden />
                              {c.sucursal === SIN_DATO
                                ? "Sucursal: sin dato en el ERP"
                                : c.sucursal === SUCURSAL_SIN_CONSULTAR
                                  ? c.sucursal
                                  : `Registrado en ${c.sucursal}`}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="cliente-resultado__ir" aria-hidden>
                        <ArrowRight className="size-4" strokeWidth={2.5} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Sin resultado: se dice con todas sus letras y se ofrece el alta.
           * Ya no hay «Seguir solo con el nombre» (Diego, 2026-11-06): un
           * cliente que no está en la base es cliente nuevo y da nombre,
           * correo y teléfono. */}
          {sinResultados && (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-base leading-relaxed text-[var(--tela-texto-2)]">
                <strong className="font-semibold text-[var(--tela-tinta)]">
                  «{e.cliente.trim()}»
                </strong>{" "}
                no está en la base de clientes de UNITAM.
              </p>
              {onClienteNuevo && (
                <button
                  type="button"
                  onClick={() => {
                    /* El alta empieza en blanco: sólo se queda el nombre
                     * tecleado (antes seguía «registrado» con la clave y los
                     * datos del cliente anterior y el alta no se mandaba). */
                    soltarCliente(e.cliente);
                    onClienteNuevo();
                  }}
                  className="tela-boton-hilo"
                >
                  <UserPlus className="size-5" aria-hidden />
                  Darlo de alta como cliente nuevo
                </button>
              )}
            </div>
          )}

          {/* El ERP tarda o no contestó: se dice tal cual, sin «no está en la
           * base» (podría estar) y con el alta a la mano por si es nuevo. */}
          {(erpEnCamino || erpSinConexion) && (
            <div
              data-testid={erpEnCamino ? "busqueda-erp-tarda" : "busqueda-erp-sin-conexion"}
              className="flex flex-col items-center gap-3 text-center"
            >
              <p className="text-base leading-relaxed text-[var(--tela-texto-2)]">
                {erpEnCamino ? (
                  <>
                    El ERP está tardando en contestar; sigo buscando{" "}
                    <strong className="font-semibold text-[var(--tela-tinta)]">
                      «{e.cliente.trim()}»
                    </strong>
                    …
                  </>
                ) : (
                  <>
                    ERP sin conexión: no pude revisar si{" "}
                    <strong className="font-semibold text-[var(--tela-tinta)]">
                      «{e.cliente.trim()}»
                    </strong>{" "}
                    ya es cliente.
                  </>
                )}
              </p>
              {erpSinConexion && (
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void bridge.salud().catch(() => undefined);
                      setReintento((n) => n + 1);
                    }}
                    className="tela-boton-hilo"
                  >
                    <RotateCcw className="size-5" aria-hidden />
                    Buscar otra vez
                  </button>
                  {onClienteNuevo && (
                    <button
                      type="button"
                      onClick={() => {
                        soltarCliente(e.cliente);
                        onClienteNuevo();
                      }}
                      className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--tela-borde)] bg-[var(--tela-fondo)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
                    >
                      <UserPlus className="size-4" aria-hidden />
                      Es nuevo: darlo de alta
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* La búsqueda falló: se dice que no se pudo buscar y se ofrece
           * reintentar. No se ofrece el alta: el cliente puede existir. */}
          {fallaLaBusqueda && (
            <div
              data-testid="busqueda-fallo"
              className="flex flex-col items-center gap-3 text-center"
            >
              <p className="text-base leading-relaxed text-[var(--tela-texto-2)]">
                No pude buscar en la base de clientes. Revisa la conexión e intenta de nuevo.
              </p>
              <button
                type="button"
                onClick={() => setReintento((n) => n + 1)}
                className="tela-boton-hilo"
              >
                <RotateCcw className="size-5" aria-hidden />
                Buscar otra vez
              </button>
            </div>
          )}

          {avisoSinClave && (
            <p
              data-testid="aviso-sin-clave"
              className="mt-3 text-center text-base leading-relaxed text-[var(--tela-texto-2)]"
            >
              <strong className="font-semibold text-[var(--tela-tinta)]">«{avisoSinClave}»</strong>{" "}
              no tiene clave en la copia de la base que hay en esta tablet. Espera a que conteste el
              sistema de UNITAM y búscalo otra vez.
            </p>
          )}

          {/* LA TARJETA DEL CLIENTE (Diego, 2026-11-06): nombre completo,
           * correo y teléfono. SOLO ESO. */}
          {reconocido && (
            <TarjetaDelCliente
              nombre={e.cliente}
              clave={e.clienteClave}
              lista={e.lista}
              correo={e.correo}
              telefono={e.telefono}
              enCamino={fichaEnCamino}
              sinConsultar={fichaFallo !== null}
              reconocimiento={vista}
              /* Del índice local no hay ficha que leer: se dice. */
              sinFicha={!fichaEnCamino && fichaFallo === null && vista === null}
            />
          )}
          {/* v49 (Diego 2026-12-02): aquí ya no se enseña la última compra ni
           * las anteriores; sólo la tarjeta con «Cliente identificado». El
           * historial y «Lo que suele comprar» se precargan en silencio para
           * el catálogo (Paso 2), donde siguen viviendo. */}
          {reconocido && <PrecargaDelCliente />}
          {reconocido && fichaFallo && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                data-testid="reintentar-ficha"
                onClick={() => pedirFicha(fichaFallo)}
                className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--tela-borde)] bg-[var(--tela-fondo)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
              >
                <RotateCcw className="size-4" aria-hidden />
                Consultar sus datos otra vez
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button type="submit" disabled={!listo} className="tela-boton-hilo min-w-[18rem]">
            Sí, son sus datos · Elegir prendas
            <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
          </button>
          {motivoNoSigue && (
            <p
              data-testid="motivo-no-sigue"
              className="text-center text-sm text-[var(--tela-texto-2)]"
            >
              {motivoNoSigue}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

/** La tarjeta del cliente elegido (Diego, 2026-11-23: sin círculo de
 *  iniciales y sin la letra de pregunta en el nombre). Franja de hilo azure a
 *  la izquierda, el nombre en la sans de los tokens como nombre propio (sólo
 *  presentación), y correo y teléfono como metadatos: nombre, correo y
 *  teléfono, SOLO ESO (DEFINIDO 2026-11-06). Un dato que el ERP no trae se
 *  dice en cursiva tenue; nunca se rellena. `clave` y `lista` se reciben pero
 *  no se pintan. */
function TarjetaDelCliente({
  nombre,
  clave,
  correo,
  telefono,
  enCamino,
  sinConsultar = false,
  reconocimiento = null,
  sinFicha = false,
}: {
  nombre: string;
  clave: string;
  lista: string;
  correo: string;
  telefono: string;
  enCamino: boolean;
  /** La ficha del ERP no se pudo leer: lo que falta no es «sin registrar». */
  sinConsultar?: boolean;
  /** 2026-12-28 · Sucursal del alta, RFC, C.P. fiscal, régimen y direcciones. */
  reconocimiento?: ReconocimientoDelCliente | null;
  /** No hay ficha del ERP que leer (cliente del índice local). */
  sinFicha?: boolean;
}) {
  const correoLimpio = correo.trim();
  const correoOk = correoLimpio !== "" && correoValido(correoLimpio);
  const telOk = telefonoCompleto(telefono);
  const faltante = (texto: string) =>
    enCamino ? "Consultando el ERP…" : sinConsultar ? "No pude consultar el ERP" : texto;
  const renglones = [
    {
      Icono: Mail,
      rotulo: "Correo electrónico",
      valor: correoOk ? correoLimpio : null,
      falta: faltante(correoLimpio ? "Correo no válido en el ERP" : "Sin correo registrado"),
    },
    {
      Icono: Phone,
      rotulo: "Teléfono",
      valor: telOk ? formatoTelefono(telefono) : null,
      falta: faltante(
        telefono.trim() ? "Teléfono incompleto en el ERP" : "Sin teléfono registrado",
      ),
    },
  ];
  return (
    <article
      data-testid="tarjeta-del-cliente"
      aria-label="Datos del cliente"
      className="cliente-ficha mx-auto mt-2 w-full max-w-2xl"
    >
      <div className="cliente-ficha__cabeza">
        <p data-testid="cliente-identificado" role="status" className="cliente-ficha__identificado">
          <CircleCheck className="size-4" strokeWidth={2.5} aria-hidden />
          Cliente identificado
        </p>
        <h3 data-testid="tarjeta-nombre" className="cliente-ficha__nombre" title={nombre}>
          {nombrePropio(nombre)}
        </h3>
      </div>
      <dl className="cliente-ficha__datos">
        {renglones.map(({ Icono, rotulo, valor, falta }) => (
          <div key={rotulo} className="cliente-ficha__dato">
            <Icono className="cliente-ficha__icono" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="cliente-ficha__rotulo">{rotulo}</dt>
              <dd
                className="cliente-ficha__valor"
                data-falta={valor ? undefined : ""}
                title={valor ?? undefined}
              >
                {valor ?? falta}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <ReconocerCliente
        vista={reconocimiento}
        estado={enCamino ? "en-camino" : sinConsultar || sinFicha ? "sin-consultar" : "listo"}
      />
      {/* 2026-12-09 (Diego): «Ventas acumuladas», sólo con cliente del ERP. */}
      {clave.trim() !== "" && (
        <div className="flex border-t border-[var(--tela-borde)] py-2 pl-7 pr-5">
          <BotonVentasAcumuladas clave={clave} nombre={nombre} />
        </div>
      )}
    </article>
  );
}

/** 2026-12-28 (Diego: «para que las compañeras en sucursal puedan ver si ese sí
 *  es su cliente o no, antes de armar el pedido»). Dónde se registró, RFC, C.P.
 *  fiscal, régimen y las direcciones registradas (`reconocer-cliente.ts`). Lo
 *  que el ERP no trae dice «Sin dato en el ERP»; si la ficha no se pudo leer,
 *  dice eso. La primera dirección se ve; las demás, al tocar «Ver …». */
function ReconocerCliente({
  vista,
  estado,
}: {
  vista: ReconocimientoDelCliente | null;
  estado: "en-camino" | "sin-consultar" | "listo";
}) {
  const hueco = estado === "en-camino" ? "Consultando el ERP…" : SIN_CONSULTAR;
  const valor = (v: string | undefined) => (vista ? (v ?? null) : null);
  const datos = [
    {
      Icono: Store,
      rotulo: "Registrado en",
      valor: valor(vista ? vista.sucursal + (vista.desde ? ` · desde ${vista.desde}` : "") : ""),
      falta: vista?.sucursal === SIN_DATO,
    },
    { Icono: Hash, rotulo: "RFC", valor: valor(vista?.rfc), falta: vista?.rfc === SIN_DATO },
    {
      Icono: MapPin,
      rotulo: "C.P. fiscal",
      valor: valor(vista?.codigoPostal),
      falta: vista?.codigoPostal === SIN_DATO,
    },
    {
      Icono: Landmark,
      rotulo: "Régimen fiscal",
      valor: valor(vista?.regimen),
      falta: vista?.regimen === SIN_DATO,
    },
  ];
  const domicilios = vista?.domicilios ?? null;
  const [primera, ...resto] = domicilios ?? [];
  return (
    <section
      data-testid="reconocer-cliente"
      aria-label="¿Es su cliente?"
      className="cliente-reconoce"
    >
      <dl className="cliente-reconoce__datos">
        {datos.map(({ Icono, rotulo, valor: v, falta }) => (
          <div key={rotulo} className="cliente-reconoce__dato">
            <Icono className="cliente-ficha__icono" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="cliente-ficha__rotulo">{rotulo}</dt>
              <dd
                className="cliente-reconoce__valor"
                data-falta={v === null || falta ? "" : undefined}
                title={v ?? undefined}
              >
                {v ?? hueco}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <div data-testid="domicilios-del-cliente" className="cliente-reconoce__domicilios">
        <p className="cliente-ficha__rotulo">
          Direcciones registradas
          {domicilios && domicilios.length > 0 && (
            <span className="cliente-reconoce__cuenta">
              {domicilios.length}
              {vista?.masDomicilios ? "+" : ""}
            </span>
          )}
        </p>
        {!domicilios ? (
          <p className="cliente-reconoce__valor" data-falta="">
            {vista ? "No pude leer sus direcciones en el ERP" : hueco}
          </p>
        ) : !primera ? (
          <p className="cliente-reconoce__valor" data-falta="">
            Sin direcciones registradas en el ERP
          </p>
        ) : (
          <>
            <Domicilio d={primera} />
            {resto.length > 0 && (
              <details className="cliente-reconoce__mas">
                <summary className="press">
                  Ver {resto.length === 1 ? "la otra dirección" : `las otras ${resto.length}`}
                  {vista?.masDomicilios ? " (hay más en el ERP)" : ""}
                </summary>
                <ul>
                  {resto.map((d) => (
                    <li key={d.alias}>
                      <Domicilio d={d} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Domicilio({ d }: { d: NonNullable<ReconocimientoDelCliente["domicilios"]>[number] }) {
  return (
    <div className="cliente-reconoce__domicilio">
      <span className="cliente-reconoce__alias" data-principal={d.principal ? "" : undefined}>
        {d.principal ? "Fiscal · PRINCIPAL" : d.alias}
      </span>
      <span className="cliente-reconoce__linea">{d.renglon1}</span>
      <span className="cliente-reconoce__linea cliente-reconoce__linea--tenue">
        {d.renglon2}
        {d.sucursal && d.sucursal !== SIN_DATO ? ` · capturada en ${d.sucursal}` : ""}
      </span>
    </div>
  );
}
