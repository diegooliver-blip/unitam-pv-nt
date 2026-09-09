import camisa from "@/assets/camisa-industrial.jpg";
import filipina from "@/assets/filipina-chef.jpg";
import bata from "@/assets/bata-medica.jpg";
import pantalon from "@/assets/pantalon-cargo.jpg";

export type Talla = "CH" | "M" | "G" | "XG" | "2XL" | "3XL";

export const TALLAS: Talla[] = ["CH", "M", "G", "XG", "2XL", "3XL"];

/** Tallas extra que llevan sobreprecio (regla de negocio actual). */
export const SOBREPRECIO_TALLA: Record<string, number> = {
  "2XL": 35,
  "3XL": 55,
};

export type Producto = {
  sku: string;
  nombre: string;
  categoria: string;
  precio: number;
  precioEstimado: boolean;
  foto: string;
  fotoGenerica: boolean;
  colores: string[];
};

export const PRODUCTOS: Producto[] = [
  {
    sku: "CAM-IND-01",
    nombre: "Camisa industrial manga larga",
    categoria: "Industrial",
    precio: 389,
    precioEstimado: false,
    foto: camisa,
    fotoGenerica: false,
    colores: ["Marino", "Gris", "Beige"],
  },
  {
    sku: "FIL-CHEF-02",
    nombre: "Filipina de chef premium",
    categoria: "Cocina",
    precio: 469,
    precioEstimado: false,
    foto: filipina,
    fotoGenerica: false,
    colores: ["Blanco", "Negro"],
  },
  {
    sku: "BAT-MED-03",
    nombre: "Bata médica clásica",
    categoria: "Salud",
    precio: 529,
    precioEstimado: true,
    foto: bata,
    fotoGenerica: false,
    colores: ["Blanco", "Azul cielo"],
  },
  {
    sku: "PAN-CAR-04",
    nombre: "Pantalón cargo de trabajo",
    categoria: "Industrial",
    precio: 449,
    precioEstimado: false,
    foto: pantalon,
    fotoGenerica: false,
    colores: ["Marino", "Caqui", "Negro"],
  },
  {
    sku: "PLY-EMP-05",
    nombre: "Playera polo empresarial",
    categoria: "Oficina",
    precio: 279,
    precioEstimado: false,
    foto: camisa,
    fotoGenerica: true,
    colores: ["Marino", "Blanco", "Rojo"],
  },
  {
    sku: "CHA-SEG-06",
    nombre: "Chaleco de seguridad reflejante",
    categoria: "Seguridad",
    precio: 219,
    precioEstimado: true,
    foto: pantalon,
    fotoGenerica: true,
    colores: ["Naranja", "Amarillo"],
  },
  {
    sku: "MAN-COC-07",
    nombre: "Mandil de cocina reforzado",
    categoria: "Cocina",
    precio: 199,
    precioEstimado: false,
    foto: filipina,
    fotoGenerica: true,
    colores: ["Negro", "Blanco", "Vino"],
  },
  {
    sku: "PIJ-QUI-08",
    nombre: "Pijama quirúrgica antifluidos",
    categoria: "Salud",
    precio: 579,
    precioEstimado: false,
    foto: bata,
    fotoGenerica: false,
    colores: ["Azul quirúrgico", "Verde", "Vino"],
  },
];

export type LogoBordado = {
  clave: string;
  nombre: string;
  medidaPendiente: boolean;
};

export const LOGOS: LogoBordado[] = [
  { clave: "LG-1042", nombre: "Grupo Aurora", medidaPendiente: false },
  { clave: "LG-2210", nombre: "Hospital San Rafael", medidaPendiente: true },
  { clave: "LG-3381", nombre: "Panadería La Espiga", medidaPendiente: false },
  { clave: "LG-4477", nombre: "Transportes del Bajío", medidaPendiente: false },
  { clave: "LG-5590", nombre: "Restaurante Casa Nogal", medidaPendiente: true },
  { clave: "LG-6612", nombre: "Constructora Miralta", medidaPendiente: false },
  { clave: "LG-7734", nombre: "Farmacias Vitalis", medidaPendiente: false },
  { clave: "LG-8856", nombre: "Colegio Montecarlo", medidaPendiente: false },
];

export const POSICIONES = [
  { id: "pecho-izq", nombre: "Pecho izquierdo", x: 33, y: 30 },
  { id: "pecho-der", nombre: "Pecho derecho", x: 67, y: 30 },
  { id: "espalda", nombre: "Espalda alta", x: 50, y: 22 },
  { id: "manga", nombre: "Manga derecha", x: 84, y: 46 },
] as const;

export const TAMANOS = [
  { id: "chico", nombre: "Chico", cm: "5 cm", precio: 25 },
  { id: "mediano", nombre: "Mediano", cm: "8 cm", precio: 40 },
  { id: "grande", nombre: "Grande", cm: "12 cm", precio: 65 },
] as const;

export const CARGO_DIGITALIZACION = 180;
export const CARGO_EXPRESS = 250;
export const COSTO_ENVIO_DOMICILIO = 149;

export const SUCURSALES = [
  "Sucursal Centro",
  "Sucursal Industrial Norte",
  "Sucursal Plaza Sur",
];

export const formatoMXN = (n: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
