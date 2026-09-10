/* Motor de cálculo del pedido. Puro: sin React, sin estado, sin efectos.
 *
 * Vive aparte del store por una razón concreta: los montos no se calculan en
 * el cliente. Este módulo es el que corre también en el servidor (cotizar de
 * @/lib/reno/cotizar), así que el precio que ve el cliente y el que cotiza el
 * servidor salen del MISMO código y de la MISMA Lista de Precios OFICIAL. Si
 * alguien edita el DOM o el estado del navegador, la cotización del servidor
 * no cambia.
 *
 * Decisión de modelo (la que manda en todo lo demás): el bordado vive en el
 * RENGLÓN DE TALLA, no en la partida. El caso real que lo obliga: 5 polos M
 * con IMSS, PEMEX y TELCEL, y 8 XL del mismo modelo con Alpura, CFE y Telmex.
 * Con el bordado colgado de la partida esos dos grupos no se distinguen sin
 * duplicar la prenda. Los cargos (digitalización, express) siguen siendo UNA
 * VEZ POR PARTIDA.
 */
import { ivaDeSucursal } from "@/lib/datos-reales";
import { listaValida } from "@/lib/precios";
import {
  CARGO_DIGITALIZACION, CARGO_EXPRESS, precioBordado, TEXTO_INICIAL,
  type ModoBordado, type TamanoBordado, type TextoBordado,
} from "@/lib/bordado";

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
