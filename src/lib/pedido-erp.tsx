import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ivaDeSucursal, SKUS, TAMANOS_LOGOTIPO } from "@/lib/datos-reales";

/* ── Modelo de datos ──────────────────────────────────────────────────────────
 * Espeja la pantalla Nuevo Pedido del ERP actual: una partida comercial por
 * modelo + color + lista de precios, con un renglon por talla adentro (la
 * fabrica necesita el desglose y el precio cambia por talla).
 */

export type RenglonTalla = {
  sku: string;
  talla: string;
  cantidad: number;
  precio: number;
};

export type Partida = {
  id: string;
  modelo: string;
  descripcion: string;
  color: string;
  genero: string;
  lista: string;
  /** Multi-color / mano de obra. Bandera del ERP cuyo calculo exacto esta pendiente. */
  mc: boolean;
  grupo: string;
  renglones: RenglonTalla[];
  costoBordado: number;
  costoCintas: number;
  expandida: boolean;
};

export type Bordado = {
  id: string;
  clave: string;
  descripcion: string;
  estilo: string;
  texto: string;
  cantidad: number;
  lista: string;
  precio: number;
  /** Claves de linea / sublinea / posicion del catalogo interno de bordado. */
  cveLin: string;
  cveSlin: string;
  cvePos: string;
  logo: string;
};

export type Opciones = {
  surtirParcial: boolean;
  prendasDanadas: boolean;
  todoMC: boolean;
  recuperar: boolean;
  ivaDesglosado: boolean;
  incluirLogo: boolean;
  incluirCinta: boolean;
};

export type DireccionEntrega = {
  direccion: string;
  numExt: string;
  numInt: string;
  calle: string;
  codigoPostal: string;
  colonia: string;
  atencionA: string;
  telefono: string;
  celular: string;
  municipio: string;
  estado: string;
  paqueteria: string;
  sucursalDespacho: string;
};

export type Encabezado = {
  cliente: string;
  clienteClave: string;
  rfc: string;
  prospecto: string;
  ordenCompra: string;
  entrega: string;
  paqueteria: string;
  agente: string;
  estatus: string;
  sucursal: string;
  lista: string;
  condicionPago: string;
  tipoDocumento: string;
  montoApartado: number;
};

export const OBSERVACIONES_DEFAULT = [
  "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.",
  "Es obligatorio presentar este comprobante para la entrega del pedido.",
  "Favor de firmar de conformidad este apartado.",
].join("\n");

const DIRECCION_VACIA: DireccionEntrega = {
  direccion: "",
  numExt: "",
  numInt: "",
  calle: "",
  codigoPostal: "",
  colonia: "",
  atencionA: "",
  telefono: "",
  celular: "",
  municipio: "",
  estado: "",
  paqueteria: "TIENDA",
  sucursalDespacho: "PRUEBAS",
};

/* ── Totales ────────────────────────────────────────────────────────────────── */

export type Totales = {
  prendas: number;
  subtotalPrendas: number;
  subtotalBordados: number;
  subtotalCintas: number;
  subtotal: number;
  tasaIva: number;
  iva: number;
  total: number;
  totalLogotipos: number;
  totalMC: number;
  /** Peso en Kg: pendiente. No existe peso por SKU en ninguna fuente real. */
  pesoKg: number | null;
};

export function calcularTotales(
  partidas: Partida[],
  bordados: Bordado[],
  opciones: Opciones,
  sucursal: string,
): Totales {
  let prendas = 0;
  let subtotalPrendas = 0;
  let subtotalCintas = 0;
  let totalMC = 0;

  for (const p of partidas) {
    for (const r of p.renglones) {
      prendas += r.cantidad;
      subtotalPrendas += r.cantidad * r.precio;
    }
    if (opciones.incluirCinta) subtotalCintas += p.costoCintas;
    if (p.mc || opciones.todoMC) totalMC += 1;
  }

  const subtotalBordados = opciones.incluirLogo
    ? bordados.reduce((acc, b) => acc + b.cantidad * b.precio, 0)
    : 0;

  const subtotal = subtotalPrendas + subtotalBordados + subtotalCintas;
  const tasaIva = ivaDeSucursal(sucursal);
  const iva = subtotal * tasaIva;

  return {
    prendas,
    subtotalPrendas,
    subtotalBordados,
    subtotalCintas,
    subtotal,
    tasaIva,
    iva,
    total: subtotal + iva,
    totalLogotipos: bordados.reduce((acc, b) => acc + b.cantidad, 0),
    totalMC,
    pesoKg: null,
  };
}

export function importeDePartida(p: Partida, opciones: Opciones): number {
  const base = p.renglones.reduce((acc, r) => acc + r.cantidad * r.precio, 0);
  return base + (opciones.incluirCinta ? p.costoCintas : 0);
}

export function cantidadDePartida(p: Partida): number {
  return p.renglones.reduce((acc, r) => acc + r.cantidad, 0);
}

/** Folio con el formato real del ERP: serie de la sucursal + 15 dígitos. */
export function folioSugerido(serie: string, consecutivo: number): string {
  return serie + String(consecutivo).padStart(15, "0");
}

/* ── Store ──────────────────────────────────────────────────────────────────── */

type Ctx = {
  encabezado: Encabezado;
  setEncabezado: (parche: Partial<Encabezado>) => void;
  opciones: Opciones;
  toggle: (k: keyof Opciones) => void;
  partidas: Partida[];
  bordados: Bordado[];
  observaciones: string;
  setObservaciones: (v: string) => void;
  direccion: DireccionEntrega;
  setDireccion: (parche: Partial<DireccionEntrega>) => void;
  seleccion: string[];
  setSeleccion: (ids: string[]) => void;
  totales: Totales;
  agregarPartida: (p: Omit<Partida, "id" | "grupo" | "expandida">) => void;
  eliminarPartidas: (ids: string[]) => void;
  duplicarPartidas: (ids: string[]) => void;
  expandirTodas: (v: boolean) => void;
  actualizarPartida: (id: string, parche: Partial<Partida>) => void;
  actualizarRenglon: (id: string, sku: string, cantidad: number) => void;
  agregarBordado: (b?: Partial<Bordado>) => void;
  actualizarBordado: (id: string, parche: Partial<Bordado>) => void;
  eliminarBordado: (id: string) => void;
  cambiarListaGlobal: (lista: string) => void;
  reiniciar: () => void;
};

const PedidoErpContext = createContext<Ctx | null>(null);

let contador = 0;
const nuevoId = (pre: string) => `${pre}-${++contador}-${Date.now().toString(36)}`;

const ENCABEZADO_INICIAL: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  prospecto: "",
  ordenCompra: "",
  entrega: "TIENDA",
  paqueteria: "NA",
  agente: "",
  estatus: "A1",
  sucursal: "PRUEBAS",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
};

const OPCIONES_INICIALES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  recuperar: false,
  ivaDesglosado: true,
  incluirLogo: false,
  incluirCinta: false,
};

export function PedidoErpProvider({ children }: { children: ReactNode }) {
  const [encabezado, setEnc] = useState<Encabezado>(ENCABEZADO_INICIAL);
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_INICIALES);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [bordados, setBordados] = useState<Bordado[]>([]);
  const [observaciones, setObservaciones] = useState(OBSERVACIONES_DEFAULT);
  const [direccion, setDir] = useState<DireccionEntrega>(DIRECCION_VACIA);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [papelera, setPapelera] = useState<Partida[]>([]);

  const setEncabezado = useCallback(
    (parche: Partial<Encabezado>) => setEnc((e) => ({ ...e, ...parche })),
    [],
  );
  const setDireccion = useCallback(
    (parche: Partial<DireccionEntrega>) => setDir((d) => ({ ...d, ...parche })),
    [],
  );

  const toggle = useCallback((k: keyof Opciones) => {
    setOpciones((o) => {
      const siguiente = { ...o, [k]: !o[k] };
      // "Recuperar" no es una opcion persistente: es la accion de devolver
      // las partidas eliminadas, igual que en el ERP.
      if (k === "recuperar" && siguiente.recuperar) {
        setPartidas((ps) => {
          setPapelera([]);
          return [...ps, ...papelera];
        });
        siguiente.recuperar = false;
      }
      return siguiente;
    });
  }, [papelera]);

  const agregarPartida = useCallback((p: Omit<Partida, "id" | "grupo" | "expandida">) => {
    const id = nuevoId("par");
    setPartidas((ps) => [...ps, { ...p, id, grupo: id, expandida: false }]);
  }, []);

  const eliminarPartidas = useCallback((ids: string[]) => {
    setPartidas((ps) => {
      setPapelera((pp) => [...pp, ...ps.filter((p) => ids.includes(p.id))]);
      return ps.filter((p) => !ids.includes(p.id));
    });
    setSeleccion([]);
  }, []);

  const duplicarPartidas = useCallback((ids: string[]) => {
    setPartidas((ps) => {
      const copias = ps
        .filter((p) => ids.includes(p.id))
        .map((p) => {
          const id = nuevoId("par");
          return { ...p, id, grupo: id, renglones: p.renglones.map((r) => ({ ...r })) };
        });
      return [...ps, ...copias];
    });
  }, []);

  const expandirTodas = useCallback((v: boolean) => {
    setPartidas((ps) => ps.map((p) => ({ ...p, expandida: v })));
  }, []);

  const actualizarPartida = useCallback((id: string, parche: Partial<Partida>) => {
    setPartidas((ps) => ps.map((p) => (p.id === id ? { ...p, ...parche } : p)));
  }, []);

  const actualizarRenglon = useCallback((id: string, sku: string, cantidad: number) => {
    setPartidas((ps) =>
      ps.map((p) =>
        p.id === id
          ? {
              ...p,
              renglones: p.renglones.map((r) =>
                r.sku === sku ? { ...r, cantidad: Math.max(0, Math.min(99, cantidad)) } : r,
              ),
            }
          : p,
      ),
    );
  }, []);

  const agregarBordado = useCallback((b?: Partial<Bordado>) => {
    const base = TAMANOS_LOGOTIPO[0];
    setBordados((bs) => [
      ...bs,
      {
        id: nuevoId("bor"),
        clave: base.clave,
        descripcion: base.descripcion,
        estilo: base.tipo,
        texto: "",
        cantidad: 1,
        lista: base.lista,
        precio: base.precio,
        cveLin: "08",
        cveSlin: "01",
        cvePos: "",
        logo: "",
        ...b,
      },
    ]);
  }, []);

  const actualizarBordado = useCallback((id: string, parche: Partial<Bordado>) => {
    setBordados((bs) => bs.map((b) => (b.id === id ? { ...b, ...parche } : b)));
  }, []);

  const eliminarBordado = useCallback((id: string) => {
    setBordados((bs) => bs.filter((b) => b.id !== id));
  }, []);

  /** Reaplica una lista de precios a todo el pedido, como el boton del ERP. */
  const cambiarListaGlobal = useCallback((lista: string) => {
    setEnc((e) => ({ ...e, lista }));
    setPartidas((ps) =>
      ps.map((p) => ({
        ...p,
        lista,
        renglones: p.renglones.map((r) => {
          const alt = SKUS.find((s) => s.sku === r.sku && s.lista === lista);
          return alt ? { ...r, precio: alt.precio } : r;
        }),
      })),
    );
  }, []);

  const reiniciar = useCallback(() => {
    setEnc(ENCABEZADO_INICIAL);
    setOpciones(OPCIONES_INICIALES);
    setPartidas([]);
    setBordados([]);
    setObservaciones(OBSERVACIONES_DEFAULT);
    setDir(DIRECCION_VACIA);
    setSeleccion([]);
    setPapelera([]);
  }, []);

  const totales = useMemo(
    () => calcularTotales(partidas, bordados, opciones, encabezado.sucursal),
    [partidas, bordados, opciones, encabezado.sucursal],
  );

  const valor: Ctx = {
    encabezado,
    setEncabezado,
    opciones,
    toggle,
    partidas,
    bordados,
    observaciones,
    setObservaciones,
    direccion,
    setDireccion,
    seleccion,
    setSeleccion,
    totales,
    agregarPartida,
    eliminarPartidas,
    duplicarPartidas,
    expandirTodas,
    actualizarPartida,
    actualizarRenglon,
    agregarBordado,
    actualizarBordado,
    eliminarBordado,
    cambiarListaGlobal,
    reiniciar,
  };

  return <PedidoErpContext.Provider value={valor}>{children}</PedidoErpContext.Provider>;
}

export function usePedidoErp(): Ctx {
  const ctx = useContext(PedidoErpContext);
  if (!ctx) throw new Error("usePedidoErp debe usarse dentro de <PedidoErpProvider>");
  return ctx;
}
