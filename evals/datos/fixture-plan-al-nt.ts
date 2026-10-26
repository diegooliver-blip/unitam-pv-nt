import {
  ELECCION_INICIAL,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { altasDeLasPartidas, type EntradaDelPlan } from "@/lib/erp/plan-json";

/* Pedido de ejemplo para el plan al NT: 2 partidas (2 tallas cada una), un
 * logotipo NUEVO bordado mediano y uno de catálogo chico. Sin datos reales de
 * clientes. Lo comparten reglas-plan-json y reglas-transacciones-del-pedido. */

export const nuevo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "arte-cliente-1",
  logoNombre: "Logo nuevo de ejemplo",
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "mediano",
  descripcion: "EJEMPLO LOGO NUEVO",
  generado: true,
};
export const deCatalogo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "L000123",
  logoNombre: "Logo de catálogo de ejemplo",
  arteDelCliente: false,
  tipo: "Bordado",
  tamano: "chico",
  generado: true,
};

const partida = (id: string, sku: string, e: Eleccion, lista: string): Partida =>
  ({
    id,
    grupo: "",
    modelo: sku,
    descripcion: "prenda de ejemplo",
    color: "",
    lista,
    mc: false,
    express: false,
    renglones: [
      {
        sku: `${sku}32`,
        talla: "32",
        cantidad: 2,
        precio: 300,
        manga: "Original",
        recorte: false,
        elecciones: { "0101PI": e },
      },
      {
        sku: `${sku}34`,
        talla: "34",
        cantidad: 1,
        precio: 300,
        manga: "Original",
        recorte: false,
        elecciones: { "0101PI": e },
      },
    ],
  }) as unknown as Partida;

export const partidas: Partida[] = [
  partida("p1", "CAMISA0000001", nuevo, "MENUDEO"),
  partida("p2", "PLAYERA000002", deCatalogo, "MEDIO MAYOREO"),
];
export const opciones: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
export const encabezado = {
  cliente: "CLIENTE DE EJEMPLO",
  clienteClave: "C-EJEMPLO",
  rfc: "",
  correo: "cliente@ejemplo.com",
  telefono: "8331234567",
  ordenCompra: "",
  agente: "QUIEN ATIENDE",
  sucursal: "NORTE",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "PEDIDO",
  montoApartado: 0,
  registrado: true,
  factura: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "fisica",
} as unknown as Encabezado;
export const entrega: Entrega = {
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
  paqueteria: "",
  fechaEntrega: "",
  fechaAceptada: false,
};

export function entradaDelPlan(enc: Encabezado = encabezado): EntradaDelPlan {
  return {
    estado: {
      encabezado: enc,
      partidas,
      opciones,
      entrega,
      observaciones: "",
      pagos: [],
      totalMostrado: 0,
    },
    altas: altasDeLasPartidas(enc, partidas, () => 1),
  };
}
