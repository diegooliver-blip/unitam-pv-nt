/* Eval pura del «Historial de pedidos» (2026-11-24). Datos sintéticos: ningún
 * cliente, folio ni logotipo real. Corre: npx tsx evals/datos/reglas-historial-de-pedidos.ts */
import { PedidoEnLista, type PedidoDelErp } from "@/lib/erp/contrato-bridge";
import {
  agruparPorAnio,
  filtrarHistorial,
  resumirPedido,
  tonoDeEstatus,
} from "@/lib/historial-de-pedidos";
import { generarHojaDePedidoErp, importeConLetra } from "@/lib/pdf/hoja-de-pedido-erp";

let fallas = 0;
const ok = (c: boolean, que: string) => {
  if (!c) fallas++;
  console.log(`${c ? "ok  " : "FALLA"} ${que}`);
};

const lista = [
  {
    serie: "ZZ",
    folio: "000120",
    sucursal: "SUC-A",
    fecha: "2026-10-03T10:00:00.000Z",
    total: 1500,
  },
  {
    serie: "ZZ",
    folio: "000099",
    sucursal: "SUC-A",
    fecha: "2026-02-11T10:00:00.000Z",
    total: 800,
  },
  {
    serie: "YY",
    folio: "000007",
    sucursal: "SUC-B",
    fecha: "2025-12-20T10:00:00.000Z",
    total: 300,
  },
];

ok(filtrarHistorial(lista, "").length === 3, "vacío = todos");
ok(filtrarHistorial(lista, "zz000120").length === 1, "busca por serie+folio");
ok(filtrarHistorial(lista, "suc-b").length === 1, "busca por sucursal sin importar mayúsculas");
ok(filtrarHistorial(lista, "2026").length === 2, "busca por año");
ok(filtrarHistorial(lista, "zz 2025").length === 0, "todas las palabras deben coincidir");
const g = agruparPorAnio(lista);
ok(g.length === 2 && g[0]?.anio === "2026" && g[0].pedidos.length === 2, "agrupa por año, desc");

/* Un bridge viejo manda CompraAnterior (superconjunto): el esquema ligero lo acepta. */
const viejo = { ...lista[0], status: "1", estatus: "X", piezas: 3, modelos: [] };
ok(PedidoEnLista.safeParse(viejo).success, "PedidoEnLista acepta la respuesta de un bridge viejo");

const pedido: PedidoDelErp = {
  serie: "ZZ",
  folio: "000120",
  sucursal: "SUC-A",
  fecha: "2026-10-03T10:00:00.000Z",
  total: 1500,
  status: "2",
  estatus: "Entregado",
  paquete: "S",
  observaciones: null,
  partidas: [
    {
      numPart: "001",
      clave: "MODELO0000001",
      descripcion: "Camisa de prueba",
      talla: "M",
      cantidad: 3,
      lista: "MENUDEO",
      clase: "PT_CAMISA",
      logos: [
        {
          logo: "LNPRUEBA1",
          descripcion: "LOGO DE PRUEBA",
          posicion: "1",
          linea: "",
          sublinea: "",
          descripcionPosicion: "PECHO IZQUIERDO",
          claveTamano: "LG001A",
          cantidad: 3,
          conNombre: false,
        },
      ],
      textos: [{ renglones: [{ texto: "TEXTO UNO", letra: "A", color: "1" }], cantidad: 3 }],
    },
    {
      numPart: "002",
      clave: "MODELO0000001",
      descripcion: "Camisa de prueba",
      talla: "G",
      cantidad: 2,
      lista: "MENUDEO",
      clase: "PT_CAMISA",
      logos: [
        {
          logo: "LNPRUEBA1",
          descripcion: "LOGO DE PRUEBA",
          posicion: "1",
          linea: "",
          sublinea: "",
          descripcionPosicion: "PECHO IZQUIERDO",
          claveTamano: "LG001A",
          cantidad: 2,
          conNombre: false,
        },
      ],
      textos: [],
    },
    {
      numPart: "003",
      clave: "DIGITALIZACIO",
      descripcion: "Digitalización",
      talla: "",
      cantidad: 1,
      lista: "MENUDEO",
      clase: "PT_CONCEPT",
      logos: [],
      textos: [],
    },
  ],
};
const r = resumirPedido(pedido);
ok(r.prendas === 2 && r.piezas === 5, "piezas = sólo prendas (sin el concepto)");
ok(r.logos.length === 1 && r.logos[0]?.piezas === 5, "un logotipo, sin repetir, con sus piezas");
ok(r.logos[0]?.posiciones.join() === "PECHO IZQUIERDO", "posiciones del logotipo sin repetir");
ok(r.servicios.length === 1, "la digitalización va como servicio");
ok(r.fast === true, "paquete 'S' = FAST");
ok(
  resumirPedido({ ...pedido, paquete: undefined }).fast === null,
  "sin paquete = sin dato (no se supone)",
);
ok(
  tonoDeEstatus("Cancelado") === "cancelado" && tonoDeEstatus("") === "sin-dato",
  "tono del estatus",
);

const pdf = await generarHojaDePedidoErp(
  pedido,
  { clave: "C000", nombre: "" },
  new Map([["LNPRUEBA1", null]]),
);
const cabeza = new TextDecoder().decode(pdf.slice(0, 5));
ok(
  cabeza === "%PDF-" && pdf.length > 1500,
  `la hoja es un PDF (${pdf.length} bytes) aun sin imagen del logo`,
);

/* La hoja OFICIAL (RptPedido del NT, 24-nov): importe con letra como el pie. */
ok(
  importeConLetra(1886.26) === "MIL OCHOCIENTOS OCHENTA Y SEIS PESOS 26/100 M.N." &&
    importeConLetra(1) === "UN PESO 00/100 M.N." &&
    importeConLetra(21100.5) === "VEINTIUN MIL CIEN PESOS 50/100 M.N.",
  "importe con letra del pie de RptPedido",
);

console.log(fallas ? `\n${fallas} FALLAS` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
