import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  CARGO_DIGITALIZACION,
  CARGO_EXPRESS,
  COSTO_ENVIO_DOMICILIO,
  PRODUCTOS,
  SOBREPRECIO_TALLA,
  SUCURSALES,
  TAMANOS,
  type LogoBordado,
  type Talla,
} from "./catalogo";

export type Renglon = {
  sku: string;
  color: string;
  tallas: Partial<Record<Talla, number>>;
};

export type Entrega = {
  tipo: "sucursal" | "domicilio";
  calle: string;
  colonia: string;
  ciudad: string;
  cp: string;
};

export type Bordado = {
  activo: boolean;
  logo: LogoBordado | null;
  posiciones: string[];
  tamano: (typeof TAMANOS)[number]["id"];
  generado: boolean;
  firma: string | null;
  confirmado: boolean;
  express: boolean;
};

export type Pedido = {
  nombre: string;
  whatsapp: string;
  consentimiento: boolean;
  sucursal: string;
  renglones: Renglon[];
  bordado: Bordado;
  entrega: Entrega;
};

const BORRADOR_KEY = "unitam:borrador-pedido";
const SUCURSAL_KEY = "unitam:sucursal";
const LOGOS_RECIENTES_KEY = "unitam:logos-recientes";

const pedidoInicial: Pedido = {
  nombre: "",
  whatsapp: "",
  consentimiento: false,
  sucursal: SUCURSALES[0]!,
  renglones: [],
  bordado: {
    activo: false,
    logo: null,
    posiciones: [],
    tamano: "mediano",
    generado: false,
    firma: null,
    confirmado: false,
    express: false,
  },
  entrega: { tipo: "sucursal", calle: "", colonia: "", ciudad: "", cp: "" },
};

type Ctx = {
  pedido: Pedido;
  set: (parcial: Partial<Pedido>) => void;
  setBordado: (parcial: Partial<Bordado>) => void;
  setEntrega: (parcial: Partial<Entrega>) => void;
  agregarPiezas: (sku: string, color: string, talla: Talla, cantidad: number) => void;
  quitarRenglon: (sku: string, color: string) => void;
  totalPiezas: number;
  desglose: {
    linea: { etiqueta: string; piezas: number; importe: number }[];
    prendas: number;
    bordadoTotal: number;
    digitalizacion: number;
    express: number;
    envio: number;
    total: number;
  };
  logosRecientes: string[];
  registrarLogo: (clave: string) => void;
  reiniciar: () => void;
};

const PedidoCtx = createContext<Ctx | null>(null);

export function PedidoProvider({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido>(pedidoInicial);
  const [logosRecientes, setLogosRecientes] = useState<string[]>([]);
  const [hidratado, setHidratado] = useState(false);

  useEffect(() => {
    try {
      const sucursal = localStorage.getItem(SUCURSAL_KEY);
      const borrador = localStorage.getItem(BORRADOR_KEY);
      const recientes = localStorage.getItem(LOGOS_RECIENTES_KEY);
      if (recientes) setLogosRecientes(JSON.parse(recientes) as string[]);
      if (borrador) {
        setPedido({ ...pedidoInicial, ...(JSON.parse(borrador) as Pedido) });
      } else if (sucursal) {
        setPedido((p) => ({ ...p, sucursal }));
      }
      if (!sucursal) localStorage.setItem(SUCURSAL_KEY, pedidoInicial.sucursal);
    } catch {
      /* borrador inválido: se ignora */
    }
    setHidratado(true);
  }, []);

  useEffect(() => {
    if (!hidratado) return;
    try {
      localStorage.setItem(BORRADOR_KEY, JSON.stringify(pedido));
      localStorage.setItem(SUCURSAL_KEY, pedido.sucursal);
    } catch {
      /* almacenamiento lleno */
    }
  }, [pedido, hidratado]);

  const set = useCallback((parcial: Partial<Pedido>) => {
    setPedido((p) => ({ ...p, ...parcial }));
  }, []);

  const setBordado = useCallback((parcial: Partial<Bordado>) => {
    setPedido((p) => ({ ...p, bordado: { ...p.bordado, ...parcial } }));
  }, []);

  const setEntrega = useCallback((parcial: Partial<Entrega>) => {
    setPedido((p) => ({ ...p, entrega: { ...p.entrega, ...parcial } }));
  }, []);

  const agregarPiezas = useCallback(
    (sku: string, color: string, talla: Talla, cantidad: number) => {
      setPedido((p) => {
        const renglones = [...p.renglones];
        const i = renglones.findIndex((r) => r.sku === sku && r.color === color);
        if (i === -1) {
          if (cantidad <= 0) return p;
          renglones.push({ sku, color, tallas: { [talla]: cantidad } });
        } else {
          const actual = renglones[i]!;
          const nuevas = { ...actual.tallas };
          const valor = Math.max(0, (nuevas[talla] ?? 0) + cantidad);
          if (valor === 0) delete nuevas[talla];
          else nuevas[talla] = valor;
          if (Object.keys(nuevas).length === 0) renglones.splice(i, 1);
          else renglones[i] = { ...actual, tallas: nuevas };
        }
        return { ...p, renglones };
      });
    },
    [],
  );

  const quitarRenglon = useCallback((sku: string, color: string) => {
    setPedido((p) => ({
      ...p,
      renglones: p.renglones.filter((r) => !(r.sku === sku && r.color === color)),
    }));
  }, []);

  const registrarLogo = useCallback((clave: string) => {
    setLogosRecientes((prev) => {
      const next = [clave, ...prev.filter((c) => c !== clave)].slice(0, 6);
      try {
        localStorage.setItem(LOGOS_RECIENTES_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const reiniciar = useCallback(() => {
    try {
      localStorage.removeItem(BORRADOR_KEY);
    } catch {
      /* ignore */
    }
    setPedido((p) => ({ ...pedidoInicial, sucursal: p.sucursal }));
  }, []);

  const totalPiezas = useMemo(
    () =>
      pedido.renglones.reduce(
        (acc, r) => acc + Object.values(r.tallas).reduce((a, b) => a + (b ?? 0), 0),
        0,
      ),
    [pedido.renglones],
  );

  const desglose = useMemo(() => {
    const linea: { etiqueta: string; piezas: number; importe: number }[] = [];
    let prendas = 0;
    for (const r of pedido.renglones) {
      const producto = PRODUCTOS.find((p) => p.sku === r.sku);
      if (!producto) continue;
      for (const [talla, cant] of Object.entries(r.tallas)) {
        const piezas = cant ?? 0;
        if (piezas <= 0) continue;
        const extra = SOBREPRECIO_TALLA[talla] ?? 0;
        const importe = (producto.precio + extra) * piezas;
        prendas += importe;
        linea.push({
          etiqueta: `${producto.nombre} · ${r.color} · ${talla}`,
          piezas,
          importe,
        });
      }
    }
    const tamano = TAMANOS.find((t) => t.id === pedido.bordado.tamano);
    const bordadoTotal =
      pedido.bordado.activo && pedido.bordado.logo
        ? (tamano?.precio ?? 0) * Math.max(1, pedido.bordado.posiciones.length) * totalPiezas
        : 0;
    const digitalizacion =
      pedido.bordado.activo && pedido.bordado.logo ? CARGO_DIGITALIZACION : 0;
    const express = pedido.bordado.express ? CARGO_EXPRESS : 0;
    const envio = pedido.entrega.tipo === "domicilio" ? COSTO_ENVIO_DOMICILIO : 0;
    return {
      linea,
      prendas,
      bordadoTotal,
      digitalizacion,
      express,
      envio,
      total: prendas + bordadoTotal + digitalizacion + express + envio,
    };
  }, [pedido, totalPiezas]);

  const value: Ctx = {
    pedido,
    set,
    setBordado,
    setEntrega,
    agregarPiezas,
    quitarRenglon,
    totalPiezas,
    desglose,
    logosRecientes,
    registrarLogo,
    reiniciar,
  };

  return <PedidoCtx.Provider value={value}>{children}</PedidoCtx.Provider>;
}

export function usePedido() {
  const ctx = useContext(PedidoCtx);
  if (!ctx) throw new Error("usePedido debe usarse dentro de PedidoProvider");
  return ctx;
}
