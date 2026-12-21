import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { calcularPedido } from "@/server/pedidos/calcular";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";

/* EL JUEGO FIJO DE SOLICITUDES de `reglas-listas-sin-restriccion.ts`: lista de
 * prenda × lista de bordado × con/sin bordado × con/sin express, sobre el mismo
 * modelo real de `reglas-levantar-pedido.ts`. Sólo usa el motor de cobro, que el
 * comentario 13 no toca: sirve para congelar los importes ANTES del cambio
 * (`npx tsx evals/datos/importes-de-listas.ts` los imprime). */

export const LISTAS_DE_LA_MATRIZ = ["MENUDEO", "MEDIO MAYOREO", "MAYOREO", "DISTRIBUIDOR"] as const;
const MODELO = "BAISTCBA6830U";
const TALLA = "44";
const OPCIONES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const ENTREGA: Entrega = {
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
  fechaEntrega: "2026-12-24",
  fechaAceptada: true,
};
const ENCABEZADO: Encabezado = {
  cliente: "CLIENTE DE PRUEBA",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "8331234567",
  ordenCompra: "",
  agente: "AGENTE PRUEBA",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};

export type Caso = { prenda: string; bordado: string; conBordado: boolean; express: boolean };

export const CASOS: Caso[] = LISTAS_DE_LA_MATRIZ.flatMap((prenda) =>
  LISTAS_DE_LA_MATRIZ.flatMap((bordado) =>
    [true, false].flatMap((conBordado) =>
      [false, true].map((express) => ({ prenda, bordado, conBordado, express })),
    ),
  ),
);

export const llaveDelCaso = (c: Caso) =>
  `${c.prenda}|${c.bordado}|${c.conBordado ? "bordado" : "liso"}|${c.express ? "express" : "normal"}`;

export async function solicitudDelCaso(c: Caso) {
  const partida: Partida = {
    id: "par1",
    grupo: "par1",
    modelo: MODELO,
    descripcion: "PRENDA REAL",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: c.prenda as Partida["lista"],
    listaBordado: c.bordado,
    mc: false,
    express: c.express,
    costoCintas: 0,
    renglones: [
      {
        sku: `${MODELO}-${TALLA}`,
        talla: TALLA,
        cantidad: 10,
        precio: precioOficialDe(MODELO, TALLA, c.prenda as Partida["lista"]),
        manga: "Original",
        recorte: false,
        elecciones: c.conBordado
          ? {
              PECHOIZQ: {
                ...ELECCION_INICIAL,
                logo: "LG-PRUEBA",
                logoNombre: "LOGO DE PRUEBA",
                tamano: "chico",
                tipo: "Bordado dry action",
                texto: { ...TEXTO_INICIAL },
                generado: true,
              },
            }
          : {},
      },
    ],
  };
  const tablet = calcularTotales([partida], OPCIONES, ENCABEZADO.sucursal);
  const sol = await armarSolicitud(
    {
      encabezado: { ...ENCABEZADO, lista: c.prenda as Encabezado["lista"] },
      opciones: OPCIONES,
      partidas: [partida],
      entrega: ENTREGA,
      observaciones: "",
      pagos: [
        {
          id: "p0",
          clave: "EF",
          importe: anticipoDe(tablet.total).montoMinimo,
          referencia: "",
          autorizacion: "",
        },
      ],
      firma: null,
      evidencia: null,
      consentimiento: null,
      totalMostrado: tablet.total,
    },
    "11111111-1111-4111-8111-111111111111",
  );
  return SolicitudLevantarPedido.parse(sol);
}

export async function importesDeLaMatriz(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const c of CASOS) {
    const sol = await solicitudDelCaso(c);
    const calc = calcularPedido(sol);
    out[llaveDelCaso(c)] = JSON.stringify(calc.montos);
  }
  return out;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("importes-de-listas.ts"))
  console.log(JSON.stringify(await importesDeLaMatriz(), null, 1));
