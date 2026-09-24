/* Clientes de demostración con expediente completo.
 *
 * El índice real del ERP solo trae nombre, clave y RFC — no tiene contacto,
 * ni régimen fiscal, ni dirección, ni historial. Para poder mostrar el camino
 * de "cliente ya identificado" de punta a punta, aquí viven unos pocos
 * expedientes FICTICIOS y declarados como tales.
 *
 * Cuando llegue el export real de clientes, este archivo se borra y la ficha
 * se llena desde ahí sin tocar la interfaz: los nombres de campo son los
 * mismos que usa el ERP.
 */

export type FichaCliente = {
  nombre: string;
  clave: string;
  rfc: string;
  tipoPersona: "Persona Física" | "Persona Moral" | "Venta mostrador";
  regimenFiscal: string;
  usoCfdi: string;
  whatsapp: string;
  correo: string;
  calle: string;
  numExt: string;
  colonia: string;
  codigoPostal: string;
  municipio: string;
  estado: string;
  lista: string;
  condicionPago: string;
  agente: string;
  /** Historial: da contexto de mostrador ("¿es cliente frecuente?"). */
  pedidos: number;
  ultimoPedido: string;
  saldo: number;
  limiteCredito: number;
};

export const CLIENTES_DEMO: readonly FichaCliente[] = [
  {
    nombre: "DIEGO CARTAGENA",
    clave: "DICA-0417",
    rfc: "CADI850312H45",
    tipoPersona: "Persona Física",
    regimenFiscal: "612 · Personas Físicas con Actividades Empresariales",
    usoCfdi: "G03 · Gastos en general",
    whatsapp: "8331249067",
    correo: "diego.cartagena@grupocartagena.mx",
    calle: "Av. Hidalgo",
    numExt: "2418",
    colonia: "Guadalupe",
    codigoPostal: "89120",
    municipio: "Tampico",
    estado: "Tamaulipas",
    lista: "DISTRIBUIDOR",
    condicionPago: "30 DIAS",
    agente: "PMARTINEZ",
    pedidos: 27,
    ultimoPedido: "2026-08-21",
    saldo: 18450.32,
    limiteCredito: 120000,
  },
];

const porNombre = new Map(CLIENTES_DEMO.map((c) => [c.nombre.toUpperCase(), c]));

export function fichaDemo(nombre: string): FichaCliente | null {
  return porNombre.get(nombre.trim().toUpperCase()) ?? null;
}

/** Coincidencias de demo en el formato del índice real, para poder mezclarlas
 * con los resultados de búsqueda sin ramificar la interfaz. */
export function buscarDemo(q: string): Array<readonly [string, string, string]> {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  return CLIENTES_DEMO.filter((c) => c.nombre.toLowerCase().includes(t)).map(
    (c) => [c.nombre, c.rfc, c.clave] as const,
  );
}
