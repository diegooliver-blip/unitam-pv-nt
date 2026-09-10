import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ivaDeSucursal } from "@/lib/datos-reales";
import { precioPrenda } from "@/lib/catalogo-oficial";
import { listaValida } from "@/lib/precios";
import {
  CARGO_DIGITALIZACION,
  CARGO_EXPRESS,
  leerSucursal,
  precioBordado,
  guardarSucursal,
  TEXTO_INICIAL,
  type ModoBordado,
  type TamanoBordado,
  type TextoBordado,
} from "@/lib/bordado";

/* Estado único del pedido. Los cuatro pasos leen y escriben aquí.
 *
 * Decisión de modelo: el bordado vive en el RENGLÓN DE TALLA, no en la
 * partida. El caso real que lo obliga: 5 polos M con IMSS, PEMEX y TELCEL, y
 * 8 XL del mismo modelo con Alpura, CFE y Telmex. Con el bordado colgado de la
 * partida esos dos grupos no se pueden distinguir sin duplicar la prenda.
 * Los cargos (digitalización, express) siguen siendo UNA VEZ POR PARTIDA.
 */

/** Recorte de manga larga a corta: mano de obra por pieza. */
export const CARGO_RECORTE_MANGA = 120;

export type Manga = "Original" | "Larga" | "Corta";

export type Eleccion = {
  modo: ModoBordado;
  logo: string;
  logoNombre: string;
  /** true cuando el arte lo sube el cliente: dispara la digitalización. */
  arteDelCliente: boolean;
  tamano: TamanoBordado;
  tipo: string;
  texto: TextoBordado;
  generado: boolean;
};

export type RenglonTalla = {
  sku: string;
  talla: string;
  cantidad: number;
  precio: number;
  /** Manga pedida. "Original" respeta la de fábrica; "Corta" sobre una prenda
   * de manga larga implica recorte y su mano de obra por pieza. */
  manga: Manga;
  recorte: boolean;
  /** posición → elección. Cada talla puede llevar su propio juego de logos. */
  elecciones: Record<string, Eleccion>;
};

export type Partida = {
  id: string;
  grupo: string;
  modelo: string;
  descripcion: string;
  color: string;
  genero: string;
  material: string;
  mangaBase: string;
  lista: string;
  mc: boolean;
  renglones: RenglonTalla[];
  express: boolean;
  costoCintas: number;
};

export type Opciones = {
  surtirParcial: boolean;
  prendasDanadas: boolean;
  todoMC: boolean;
  ivaDesglosado: boolean;
  incluirLogo: boolean;
  incluirCinta: boolean;
};

export type Entrega = {
  tipo: "TIENDA" | "DOMICILIO";
  calle: string;
  numExt: string;
  numInt: string;
  colonia: string;
  codigoPostal: string;
  municipio: string;
  estado: string;
  atencionA: string;
  telefono: string;
  paqueteria: string;
};

export type Encabezado = {
  cliente: string;
  clienteClave: string;
  rfc: string;
  correo: string;
  telefono: string;
  ordenCompra: string;
  agente: string;
  sucursal: string;
  lista: string;
  condicionPago: string;
  tipoDocumento: string;
  montoApartado: number;
  /** El cliente venía de la base: sus logotipos ya están digitalizados. */
  registrado: boolean;
  regimenFiscal: string;
  usoCfdi: string;
  tipoPersona: string;
};

export const OBSERVACIONES_DEFAULT = [
  "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.",
  "Es obligatorio presentar este comprobante para la entrega del pedido.",
  "Favor de firmar de conformidad este apartado.",
].join("\n");

export const ELECCION_INICIAL: Eleccion = {
  modo: "imagen",
  logo: "",
  logoNombre: "",
  arteDelCliente: false,
  tamano: "chico",
  tipo: "Bordado",
  texto: TEXTO_INICIAL,
  generado: false,
};

/* ── Cálculo ─────────────────────────────────────────────────────────────── */

export function piezasDe(p: Partida): number {
  return p.renglones.reduce((a, r) => a + r.cantidad, 0);
}

export function bordadosDeRenglon(r: RenglonTalla): Eleccion[] {
  return Object.values(r.elecciones).filter((e) => e.logo || e.texto.texto.trim());
}

export function bordadosDe(p: Partida): Eleccion[] {
  return p.renglones.flatMap(bordadosDeRenglon);
}

/** Bordado: precio real por técnica y tamaño, multiplicado por las piezas de
 * ESE renglón — no por las de toda la partida. */
export function costoBordadoDe(p: Partida): number {
  const lista = listaValida(p.lista);
  return p.renglones.reduce(
    (a, r) =>
      a +
      bordadosDeRenglon(r).reduce(
        (b, e) => b + precioBordado(e.tipo, e.tamano, lista) * r.cantidad,
        0,
      ),
    0,
  );
}

export function costoRecorteDe(p: Partida): number {
  return p.renglones.reduce((a, r) => a + (r.recorte ? CARGO_RECORTE_MANGA * r.cantidad : 0), 0);
}

/** Cargos derivados, nunca guardados como bandera: una vez por partida. */
export function cargosDe(p: Partida): { concepto: string; monto: number }[] {
  const out: { concepto: string; monto: number }[] = [];
  const recorte = costoRecorteDe(p);
  if (recorte > 0) {
    const piezas = p.renglones.reduce((a, r) => a + (r.recorte ? r.cantidad : 0), 0);
    out.push({ concepto: `Recorte de manga (${piezas} pzas)`, monto: recorte });
  }
  if (bordadosDe(p).some((e) => e.arteDelCliente)) {
    out.push({ concepto: "Digitalización de logotipo", monto: CARGO_DIGITALIZACION });
  }
  if (p.express) out.push({ concepto: "Bordado express", monto: CARGO_EXPRESS });
  return out;
}

export function importeDe(p: Partida, o: Opciones): number {
  const prendas = p.renglones.reduce((a, r) => a + r.cantidad * r.precio, 0);
  const bordado = o.incluirLogo ? costoBordadoDe(p) : 0;
  const cintas = o.incluirCinta ? p.costoCintas : 0;
  return prendas + bordado + cintas + cargosDe(p).reduce((a, c) => a + c.monto, 0);
}

export type Totales = {
  prendas: number;
  partidas: number;
  subtotalPrendas: number;
  subtotalBordados: number;
  cargos: number;
  subtotalCintas: number;
  subtotal: number;
  tasaIva: number;
  iva: number;
  total: number;
  totalLogotipos: number;
  totalMC: number;
  /** Pendiente: no existe peso por SKU en ninguna fuente real. No se estima. */
  pesoKg: number | null;
};

export function calcularTotales(
  partidas: Partida[],
  opciones: Opciones,
  sucursal: string,
): Totales {
  let prendas = 0;
  let subtotalPrendas = 0;
  let bordados = 0;
  let subtotalCintas = 0;
  let cargos = 0;
  let totalLogotipos = 0;
  let totalMC = 0;

  for (const p of partidas) {
    prendas += piezasDe(p);
    subtotalPrendas += p.renglones.reduce((a, r) => a + r.cantidad * r.precio, 0);
    bordados += costoBordadoDe(p);
    totalLogotipos += bordadosDe(p).length;
    cargos += cargosDe(p).reduce((a, c) => a + c.monto, 0);
    if (opciones.incluirCinta) subtotalCintas += p.costoCintas;
    if (p.mc || opciones.todoMC) totalMC += 1;
  }

  const subtotalBordados = opciones.incluirLogo ? bordados : 0;
  const subtotal = subtotalPrendas + subtotalBordados + subtotalCintas + cargos;
  const tasaIva = ivaDeSucursal(sucursal);
  const iva = subtotal * tasaIva;

  return {
    prendas,
    partidas: partidas.length,
    subtotalPrendas,
    subtotalBordados,
    cargos,
    subtotalCintas,
    subtotal,
    tasaIva,
    iva,
    total: subtotal + iva,
    totalLogotipos,
    totalMC,
    pesoKg: null,
  };
}

/** Folio con el formato real del ERP: serie de la sucursal + 15 dígitos. */
export function folioSugerido(serie: string): string {
  return serie + String(Number(String(Date.now()).slice(-9))).padStart(15, "0");
}

/* ── Store ───────────────────────────────────────────────────────────────── */

type Ctx = {
  encabezado: Encabezado;
  setEncabezado: (p: Partial<Encabezado>) => void;
  opciones: Opciones;
  toggle: (k: keyof Opciones) => void;
  partidas: Partida[];
  entrega: Entrega;
  setEntrega: (p: Partial<Entrega>) => void;
  observaciones: string;
  setObservaciones: (v: string) => void;
  firma: string | null;
  setFirma: (v: string | null) => void;
  folio: string | null;
  confirmar: () => string;
  totales: Totales;
  agregarPartida: (p: Omit<Partida, "id" | "grupo" | "express">) => string;
  eliminarPartida: (id: string) => void;
  actualizarPartida: (id: string, p: Partial<Partida>) => void;
  actualizarRenglon: (id: string, sku: string, p: Partial<RenglonTalla>) => void;
  setEleccion: (
    id: string,
    sku: string,
    posicion: string,
    p: Partial<Eleccion>,
    soloEsta?: boolean,
  ) => void;
  quitarPosicion: (id: string, sku: string, posicion: string, soloEsta?: boolean) => void;
  /** Copia el juego de bordados de una talla al resto de la partida. */
  copiarBordadosA: (id: string, desdeSku: string, haciaSkus: string[]) => void;
  marcarGenerado: () => void;
  cambiarListaGlobal: (lista: string) => void;
  reiniciar: () => void;
};

const Contexto = createContext<Ctx | null>(null);

let contador = 0;
const nuevoId = (pre: string) => `${pre}${++contador}${Date.now().toString(36).slice(-4)}`;

const ENCABEZADO_INICIAL: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: "",
  sucursal: "PRUEBAS",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};

const OPCIONES_INICIALES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

const ENTREGA_INICIAL: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: "TIENDA",
};

export function PedidoProvider({ children }: { children: ReactNode }) {
  const [encabezado, setEnc] = useState<Encabezado>(() => ({
    ...ENCABEZADO_INICIAL,
    sucursal: leerSucursal(ENCABEZADO_INICIAL.sucursal),
  }));
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_INICIALES);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [entrega, setEnt] = useState<Entrega>(ENTREGA_INICIAL);
  const [observaciones, setObservaciones] = useState(OBSERVACIONES_DEFAULT);
  const [firma, setFirma] = useState<string | null>(null);
  const [folio, setFolio] = useState<string | null>(null);

  const setEncabezado = useCallback((p: Partial<Encabezado>) => {
    setEnc((e) => {
      if (p.sucursal && p.sucursal !== e.sucursal) guardarSucursal(p.sucursal);
      return { ...e, ...p };
    });
  }, []);

  const setEntrega = useCallback((p: Partial<Entrega>) => setEnt((e) => ({ ...e, ...p })), []);
  const toggle = useCallback(
    (k: keyof Opciones) => setOpciones((o) => ({ ...o, [k]: !o[k] })),
    [],
  );

  const agregarPartida = useCallback((p: Omit<Partida, "id" | "grupo" | "express">) => {
    const id = nuevoId("par");
    setPartidas((ps) => [...ps, { ...p, id, grupo: id, express: false }]);
    return id;
  }, []);

  const eliminarPartida = useCallback((id: string) => {
    setPartidas((ps) => ps.filter((p) => p.id !== id));
  }, []);

  const actualizarPartida = useCallback((id: string, parche: Partial<Partida>) => {
    setPartidas((ps) => ps.map((p) => (p.id === id ? { ...p, ...parche } : p)));
    if ("express" in parche) setFirma(null);
  }, []);

  const actualizarRenglon = useCallback(
    (id: string, sku: string, parche: Partial<RenglonTalla>) => {
      setPartidas((ps) =>
        ps.map((p) =>
          p.id === id
            ? {
                ...p,
                renglones: p.renglones.map((r) =>
                  r.sku === sku
                    ? {
                        ...r,
                        ...parche,
                        ...(parche.cantidad != null
                          ? { cantidad: Math.max(0, Math.min(99, parche.cantidad)) }
                          : {}),
                      }
                    : r,
                ),
              }
            : p,
        ),
      );
    },
    [],
  );

  /** Cambiar logo, tamaño, texto, técnica o modo invalida la vista previa de
   * ESA posición y tira la firma: una firma aprueba un diseño concreto. */
  /** Por omisión el bordado va en TODAS las tallas de la partida: es lo que
   * pide el 90 % de los pedidos. `soloEsta` abre el caso especial de una
   * talla con su propio juego de logotipos. */
  const setEleccion = useCallback(
    (id: string, sku: string, posicion: string, parche: Partial<Eleccion>, soloEsta = false) => {
      const invalida =
        "logo" in parche || "tamano" in parche || "texto" in parche ||
        "tipo" in parche || "modo" in parche;
      setPartidas((ps) =>
        ps.map((p) => {
          if (p.id !== id) return p;
          return {
            ...p,
            renglones: p.renglones.map((r) => {
              if (soloEsta && r.sku !== sku) return r;
              if (r.cantidad === 0) return r;
              const base = soloEsta || r.sku === sku ? r.elecciones[posicion] : undefined;
              const espejo = p.renglones.find((x) => x.sku === sku)?.elecciones[posicion];
              const previa = base ?? espejo ?? r.elecciones[posicion] ?? ELECCION_INICIAL;
              const siguiente: Eleccion = { ...previa, ...parche };
              if (invalida) siguiente.generado = false;
              return { ...r, elecciones: { ...r.elecciones, [posicion]: siguiente } };
            }),
          };
        }),
      );
      if (invalida) setFirma(null);
    },
    [],
  );

  const quitarPosicion = useCallback((id: string, sku: string, posicion: string, soloEsta = false) => {
    setPartidas((ps) =>
      ps.map((p) =>
        p.id === id
          ? {
              ...p,
              renglones: p.renglones.map((r) => {
                if (soloEsta && r.sku !== sku) return r;
                const copia = { ...r.elecciones };
                delete copia[posicion];
                return { ...r, elecciones: copia };
              }),
            }
          : p,
      ),
    );
    setFirma(null);
  }, []);

  const copiarBordadosA = useCallback((id: string, desdeSku: string, haciaSkus: string[]) => {
    setPartidas((ps) =>
      ps.map((p) => {
        if (p.id !== id) return p;
        const origen = p.renglones.find((r) => r.sku === desdeSku);
        if (!origen) return p;
        const copia = Object.fromEntries(
          Object.entries(origen.elecciones).map(([k, v]) => [k, { ...v, generado: false }]),
        );
        return {
          ...p,
          renglones: p.renglones.map((r) =>
            haciaSkus.includes(r.sku) ? { ...r, elecciones: { ...copia } } : r,
          ),
        };
      }),
    );
    setFirma(null);
  }, []);

  /** «Generar mi bordado»: produce la vista previa que el cliente ve ANTES de
   * firmar. Es un paso propio y no se fusiona con confirmar. */
  const marcarGenerado = useCallback(() => {
    setPartidas((ps) =>
      ps.map((p) => ({
        ...p,
        renglones: p.renglones.map((r) => ({
          ...r,
          elecciones: Object.fromEntries(
            Object.entries(r.elecciones).map(([k, v]) => [k, { ...v, generado: true }]),
          ),
        })),
      })),
    );
  }, []);

  const cambiarListaGlobal = useCallback((lista: string) => {
    setEnc((e) => ({ ...e, lista }));
    setPartidas((ps) =>
      ps.map((p) => ({
        ...p,
        lista,
        renglones: p.renglones.map((r) => {
          // El precio se recalcula con el tramo de talla de la lista nueva.
          const nuevo = precioPrenda(p.modelo, r.talla, listaValida(lista));
          return nuevo != null ? { ...r, precio: nuevo } : r;
        }),
      })),
    );
  }, []);

  const totales = useMemo(
    () => calcularTotales(partidas, opciones, encabezado.sucursal),
    [partidas, opciones, encabezado.sucursal],
  );

  const confirmar = useCallback(() => {
    const f = folioSugerido("PB");
    setFolio(f);
    return f;
  }, []);

  const reiniciar = useCallback(() => {
    setEnc((e) => ({ ...ENCABEZADO_INICIAL, sucursal: e.sucursal, agente: e.agente }));
    setOpciones(OPCIONES_INICIALES);
    setPartidas([]);
    setEnt(ENTREGA_INICIAL);
    setObservaciones(OBSERVACIONES_DEFAULT);
    setFirma(null);
    setFolio(null);
  }, []);

  const valor: Ctx = {
    encabezado, setEncabezado, opciones, toggle, partidas, entrega, setEntrega,
    observaciones, setObservaciones, firma, setFirma, folio, confirmar, totales,
    agregarPartida, eliminarPartida, actualizarPartida, actualizarRenglon,
    setEleccion, quitarPosicion, copiarBordadosA, marcarGenerado,
    cambiarListaGlobal, reiniciar,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePedido(): Ctx {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("usePedido debe usarse dentro de <PedidoProvider>");
  return ctx;
}
