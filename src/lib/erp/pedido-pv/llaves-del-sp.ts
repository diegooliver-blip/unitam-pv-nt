/* LAS LLAVES DEL JSON COMO LAS LEE EL SP VIVO (Sistemas, 2026-10-13 15:50).
 *
 * Sistemas renombró las llaves de `Usp_InsPedidoPv` a camelCase (cveCte,
 * pedidoPartidas, precioU, cvePosic…); sólo `num_part` quedó igual. Con las
 * llaves viejas el SP leía todo en null: PB 10567 quedó con cabecera y sin
 * cliente, prendas ni bordados. Copia viva: docs/erp/Usp_InsPedidoPv.vivo.sql.
 *
 * La plataforma sigue armando y validando con sus nombres de siempre (los de
 * las tablas del NT); este traductor es la ÚNICA frontera: lo usan el bridge
 * justo antes del EXEC y «Simular envío» para el JSON que se copia. Si Sistemas
 * vuelve a renombrar, se cambia aquí y en ningún otro lado. Puro. */

type Mapa = Readonly<Record<string, string>>;

const GENERAL: Mapa = {
  cve_sucursal: "cveSucursal",
  cve_cte: "cveCte",
  agente: "agente",
  qgenera: "qGenera",
};
const LOGOTIPO: Mapa = {
  ref_logo: "refLogo",
  descripcion: "descripcion",
  ancho: "ancho",
  alto: "alto",
  tamano: "tamano",
  cve_tamano: "cveTamano",
  codigo_digit: "codigoDigit",
  cve_tipotela: "cveTipoTela",
  num_hilos: "numHilos",
  tipo_logo: "tipoLogo",
  ITEMNMBR: "itemNmbr",
  tieneImagen: "tieneImagen",
  /* SP v4.4: filas de pvuPuntContornoImgLogo, llaves tal cual (LinIniX…Aro). */
  contorno: "contorno",
  autorizacion: "autorizacion",
  hilos: "hilos",
  /* SP v4 (docs/erp/pedido-pv-contrato-v4.md §5). */
  observacion: "observacion",
};
const AUTORIZACION: Mapa = { Celular: "celular", Correo: "correo" };
const HILO: Mapa = { cve_color: "cveColor", num: "num" };
const ENCABEZADO: Mapa = {
  mc: "mc",
  plazo: "plazo",
  subtotal: "subtotal",
  iva: "iva",
  total: "total",
  id_direccion: "idDireccion",
  cve_lp: "cveLp",
  cve_iva: "cveIva",
  monto_apartado: "montoApartado",
  fechaent: "fechaEnt",
  cve_entrega: "cveEntrega",
  /* SP v4 §1 → pvpedidos.paquete. */
  super_fast: "superFast",
  /* SP v4.6 → pvpedidos.Id_Origen (pv_cat_origenes 6 = «PvIA»). */
  id_origen: "idOrigen",
  /* SP v4.7 → pvpedidos.Id_Prospecto y pvpedidos.EquipoGen. La v4.6 lee el
   * encabezado con JSON_VALUE llave por llave: dos llaves de más no le estorban. */
  id_prospecto: "idProspecto",
  equipo_gen: "equipoGen",
};
const PARTIDA: Mapa = {
  clave: "clave",
  talla: "talla",
  cantidad: "cantidad",
  preciou: "precioU",
  iva: "iva",
  total: "total",
  cve_lp: "cveLp",
  cant_tienda: "cantTienda",
  cant_almpt: "cantAlmpt",
  num_part: "num_part",
};
const PEDLOGO: Mapa = {
  clave: "clave",
  cantidad: "cantidad",
  cve_lp: "cveLp",
  preciou: "precioU",
  total: "total",
  iva: "iva",
  ref_logo: "refLogo",
  logo: "logo",
  cve_posic: "cvePosic",
  cve_linea: "cveLinea",
  cve_sublinea: "cveSublinea",
  cve_logotipo: "cveLogotipo",
  cve_gpo_gp: "cveGpoGp",
  num_part: "num_part",
  /* SP v4 §6: recodificación. */
  recodificar: "recodificar",
  sucursal_logo: "sucursalLogo",
  /* SP v4.5: contorno re-recortado del original de la recodificación. */
  contorno: "contorno",
  /* SP v4.2: renglones del texto bordado (pvPedKitLog.ruta). */
  ruta: "ruta",
};
/* SP v4 §2 → pvpedobserv (columna en camelCase: DDireccion1 → dDireccion1). */
const OBSERV: Mapa = {
  observaciones: "observaciones",
  dir_entrega: "dirEntrega",
  codigo_postal: "codigoPostal",
  DDireccion1: "dDireccion1",
  DDireccion2: "dDireccion2",
  DNumExterior: "dNumExterior",
  DNumInterior: "dNumInterior",
  DCiudad: "dCiudad",
  DColonia: "dColonia",
  DEstado: "dEstado",
  Telefono: "telefono",
  Celular: "celular",
  AtencionA: "atencionA",
  Id_Paqueteria: "idPaqueteria",
  Sucursal: "sucursal",
  RecogerEnSucursal: "recogerEnSucursal",
  FletesCalculados: "fletesCalculados",
};
/* SP v4 §3 → pvpednombre. */
const NOMBRE: Mapa = {
  num_part: "num_part",
  nombre: "nombre",
  depto: "depto",
  cve_colorn: "cveColorn",
  cve_letran: "cveLetran",
  cve_colord: "cveColord",
  cve_letrad: "cveLetrad",
  texto3: "texto3",
  cve_colort3: "cveColort3",
  cve_letrat3: "cveLetrat3",
};
/* SP v4.3 → pvpednommod (las columnas ya son camelCase). */
const NOMBRE_PARTIDA: Mapa = {
  num_part: "num_part",
  kit: "kit",
  clave: "clave",
  talla: "talla",
  cantidad: "cantidad",
  mc: "mc",
};
/* SP v4 §4 → pvpeddigit. */
const DIGIT: Mapa = { num_part: "num_part", ref_logo: "refLogo", logo: "logo" };

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Renombra las llaves de un objeto; una llave fuera del mapa se conserva. */
function renombrar(o: unknown, m: Mapa, hijos: Record<string, (v: unknown) => unknown> = {}): Obj {
  if (!esObj(o)) return {};
  const out: Obj = {};
  for (const [k, v] of Object.entries(o)) out[m[k] ?? k] = hijos[k] ? hijos[k]!(v) : v;
  return out;
}
const lista = (v: unknown, f: (x: unknown) => Obj): Obj[] => (Array.isArray(v) ? v.map(f) : []);

/** El JSON interno de la plataforma (nombres del NT) con las llaves que lee el SP vivo. */
export function aLlavesDelSp(json: unknown): Obj {
  const j = esObj(json) ? json : {};
  return {
    general: renombrar(j["general"], GENERAL),
    logotipos: lista(j["logotipos"], (l) =>
      renombrar(l, LOGOTIPO, {
        autorizacion: (a) => renombrar(a, AUTORIZACION),
        hilos: (h) => lista(h, (x) => renombrar(x, HILO)),
      }),
    ),
    pedidoEnc: renombrar(j["pedidoEnc"], ENCABEZADO),
    pedidoPartidas: lista(j["PedidoPartidas"], (x) => renombrar(x, PARTIDA)),
    pedidoLogos: lista(j["Pedlogos"], (x) => renombrar(x, PEDLOGO)),
    /* SP v4: opcionales; sin ellos el SP escribe lo de siempre. */
    ...(esObj(j["PedidoObserv"]) ? { pedidoObserv: renombrar(j["PedidoObserv"], OBSERV) } : {}),
    ...(Array.isArray(j["PedidoNombres"])
      ? { pedidoNombres: lista(j["PedidoNombres"], (x) => renombrar(x, NOMBRE)) }
      : {}),
    ...(Array.isArray(j["PedidoNombresPartidas"])
      ? {
          pedidoNombresPartidas: lista(j["PedidoNombresPartidas"], (x) =>
            renombrar(x, NOMBRE_PARTIDA),
          ),
        }
      : {}),
    ...(Array.isArray(j["PedidoDigit"])
      ? { pedidoDigit: lista(j["PedidoDigit"], (x) => renombrar(x, DIGIT)) }
      : {}),
  };
}

/** El mapa ref_logo → cve_logotipo del segundo resultado del SP (antes
 *  `ref_logo`, desde 2026-10-13 `refLogo`). */
export function refDelResultado(fila: Obj): string {
  return String(fila["refLogo"] ?? fila["ref_logo"] ?? "").trim();
}

const invertir = (m: Mapa): Mapa => Object.fromEntries(Object.entries(m).map(([a, b]) => [b, a]));

/** El camino de vuelta: un JSON ya en llaves del SP (el que se copia de
 *  «Simular envío») a los nombres internos con que valida el bridge. Si ya
 *  viene con los nombres internos, se queda igual. Puro. */
export function deLlavesDelSp(json: unknown): Obj {
  /* Desde el 2026-10-23 cada nodo del JSON copiado trae su `_explicacion`
   * (explicacion-del-plan.ts); aquí se quita a cualquier profundidad, para
   * que nunca llegue al bridge ni al SP aunque nadie llame `sinExplicaciones`. */
  const quitar = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(quitar)
      : esObj(v)
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k]) => k !== "_explicacion")
              .map(([k, x]) => [k, quitar(x)]),
          )
        : v;
  const limpio = quitar(json);
  const j = esObj(limpio) ? limpio : {};
  if (!("pedidoPartidas" in j) && !("pedidoLogos" in j)) return j;
  return {
    general: renombrar(j["general"], invertir(GENERAL)),
    logotipos: lista(j["logotipos"], (l) =>
      renombrar(l, invertir(LOGOTIPO), {
        autorizacion: (a) => renombrar(a, invertir(AUTORIZACION)),
        hilos: (h) => lista(h, (x) => renombrar(x, invertir(HILO))),
      }),
    ),
    pedidoEnc: renombrar(j["pedidoEnc"], invertir(ENCABEZADO)),
    PedidoPartidas: lista(j["pedidoPartidas"], (x) => renombrar(x, invertir(PARTIDA))),
    Pedlogos: lista(j["pedidoLogos"], (x) => renombrar(x, invertir(PEDLOGO))),
    ...(esObj(j["pedidoObserv"])
      ? { PedidoObserv: renombrar(j["pedidoObserv"], invertir(OBSERV)) }
      : {}),
    ...(Array.isArray(j["pedidoNombres"])
      ? { PedidoNombres: lista(j["pedidoNombres"], (x) => renombrar(x, invertir(NOMBRE))) }
      : {}),
    ...(Array.isArray(j["pedidoNombresPartidas"])
      ? {
          PedidoNombresPartidas: lista(j["pedidoNombresPartidas"], (x) =>
            renombrar(x, invertir(NOMBRE_PARTIDA)),
          ),
        }
      : {}),
    ...(Array.isArray(j["pedidoDigit"])
      ? { PedidoDigit: lista(j["pedidoDigit"], (x) => renombrar(x, invertir(DIGIT))) }
      : {}),
  };
}
