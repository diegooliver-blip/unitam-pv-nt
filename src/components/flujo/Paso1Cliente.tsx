import { useEffect, useRef, useState } from "react";
import { ArrowRight, Mail, Phone, Search, UserPlus, X } from "lucide-react";
import { Espera, Pregunta } from "@/components/tela";
import { listaValida } from "@/lib/precios";
import { usePedido } from "@/lib/pedido-erp";
import { buscarClientesDelERP, type FilaCliente } from "@/server/clientes/directorio";
import { buscarDemo, fichaDemo } from "@/lib/clientes-demo";
import { correoValido, formatoTelefono, telefonoCompleto } from "@/lib/sat";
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
    void cargarListasDelErp(c.clave, c.listaPreferida);
    /* v42 · La ficha del `_Sel` (+ su fila del `_Lkp`) trae la prioridad
     * exacta, régimen, uso CFDI y contacto: recalcula listas y prellena. Si
     * la colaboradora ya eligió otro cliente cuando llega, se descarta. */
    fichaPedida.current = c.clave;
    const sucursal = e.sucursal;
    setFichaEnCamino(true);
    void bridge
      .cliente(c.clave)
      .then((r) => {
        if (!r || fichaPedida.current !== c.clave) return;
        setEncabezado({ ...encabezadoDesdeFicha(r.datos, sucursal), buscandoCliente: false });
      })
      .catch(() => undefined)
      .finally(() => fichaPedida.current === c.clave && setFichaEnCamino(false));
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
    setFichaEnCamino(false);
    setReconocido(true);
    setAbierto(false);
    setSugerencias([]);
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
    fichaPedida.current = null;
    setFichaEnCamino(false);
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
      <div className="flex flex-col items-center gap-6 pt-2">
        <Pregunta
          id="pregunta-quien"
          texto="¿A nombre de quién?"
          /* Sin el número de clientes de la base (Diego, 2026-10-09). */
          ayuda="Escribe el nombre, apellido o razón social del cliente. Con tres letras ya aparecen sus coincidencias: toca la suya y aquí abajo salen sus datos."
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
              fichaPedida.current = null;
              setFichaEnCamino(false);
              setEncabezado({ cliente: ev.target.value, buscandoCliente: true });
            }}
            onFocus={() =>
              (coincidencias.length > 0 || intentoBusqueda) && !ocupado && setAbierto(true)
            }
            placeholder="Nombre, empresa o escuela"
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
                <button type="button" onClick={onClienteNuevo} className="tela-boton-hilo">
                  <UserPlus className="size-5" aria-hidden />
                  Darlo de alta como cliente nuevo
                </button>
              )}
            </div>
          )}

          {/* LA TARJETA DEL CLIENTE (Diego, 2026-11-06): nombre completo,
           * correo y teléfono. SOLO ESO. */}
          {reconocido && (
            <TarjetaDelCliente
              nombre={e.cliente}
              correo={e.correo}
              telefono={e.telefono}
              enCamino={fichaEnCamino}
            />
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

/** La tarjeta del cliente elegido: su nombre completo, su correo y su
 *  teléfono, con el papel y la tinta de la tela. Un dato que el ERP no trae se
 *  dice en cursiva tenue; nunca se rellena. */
function TarjetaDelCliente({
  nombre,
  correo,
  telefono,
  enCamino,
}: {
  nombre: string;
  correo: string;
  telefono: string;
  enCamino: boolean;
}) {
  const iniciales = nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join("")
    .toUpperCase();
  const correoLimpio = correo.trim();
  const correoOk = correoLimpio !== "" && correoValido(correoLimpio);
  const telOk = telefonoCompleto(telefono);
  const faltante = (texto: string) => (enCamino ? "Consultando el ERP…" : texto);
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
      className="mx-auto mt-2 w-full max-w-xl overflow-hidden rounded-[var(--tela-radio-l)] border border-[var(--tela-papel-borde)] bg-[var(--tela-papel)] shadow-[var(--tela-sombra-2)]"
    >
      <div className="flex items-center gap-4 px-6 pt-6 pb-5">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--tela-navy)] font-[family-name:var(--tela-letra-pregunta)] text-xl font-semibold text-white"
        >
          {iniciales}
        </span>
        <div className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold tracking-[0.18em] text-[var(--tela-azure)] uppercase">
            Nombre completo
          </span>
          <h3
            data-testid="tarjeta-nombre"
            className="font-[family-name:var(--tela-letra-pregunta)] text-[clamp(1.35rem,1rem+1vw,1.75rem)] leading-tight font-semibold break-words text-[var(--tela-tinta)]"
          >
            {nombre}
          </h3>
        </div>
      </div>
      <dl className="grid border-t border-dashed border-[var(--tela-borde)] sm:grid-cols-2">
        {renglones.map(({ Icono, rotulo, valor, falta }, i) => (
          <div
            key={rotulo}
            className={`flex items-start gap-3 px-6 py-4 ${
              i > 0
                ? "border-t border-dashed border-[var(--tela-borde)] sm:border-t-0 sm:border-l"
                : ""
            }`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--tela-azure-suave)] text-[var(--tela-navy)]">
              <Icono className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <dt className="text-xs font-semibold text-[var(--tela-texto-2)]">{rotulo}</dt>
              <dd
                className={
                  valor
                    ? "text-base font-semibold break-all text-[var(--tela-tinta)]"
                    : "text-sm text-[var(--tela-texto-2)] italic"
                }
              >
                {valor ?? falta}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </article>
  );
}
