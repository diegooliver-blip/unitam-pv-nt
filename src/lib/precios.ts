/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: datos-reales/excel/ListadePrecios OFICIAL.xlsx
 * Regenerar con:
 *   python datos-reales/derivados/generar-precios-oficiales.py
 *
 * Cada SKU trae TRAMOS de precio por talla: el tramo "XL" cubre todas las
 * tallas hasta XL, el "2L" de ahi para arriba. Asi es como el ERP cobra las
 * tallas extendidas, y por eso no existe un precio unico por modelo.
 *
 * Siete listas de precios reales. La lista sin precio en un SKU significa
 * que ese producto no se vende en esa lista — no que valga cero.
 */

export const LISTAS = [
  "MENUDEO",
  "MEDIO MAYOREO",
  "MAYOREO",
  "DISTRIBUIDOR",
  "FL DISTRIBUIDOR",
  "PLATINO",
  "APROMOCION",
] as const;
export type Lista = (typeof LISTAS)[number];

export type Tramo = { talla: string; precios: Partial<Record<Lista, number>> };
export type Articulo = {
  sku: string;
  clase: string;
  descripcion: string;
  tramos: readonly Tramo[];
};
export type Producto = Articulo & { genero: string; foto: string };
export type Servicio = Articulo & {
  tipo: string;
  tamano: string;
  anchoCm?: number;
  altoCm?: number;
};

/** 212 prendas del catalogo oficial. */
export const PRODUCTOS: readonly Producto[] = [
  {
    sku: "CLISRG0J64",
    clase: "PT_ACCESOR",
    descripcion: "CHALECO RESCATISTA GAB",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 293.1, "MEDIO MAYOREO": 285.34, MAYOREO: 279.31, DISTRIBUIDOR: 273.28 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "SECSP25D06",
    clase: "PT_ACCESOR",
    descripcion: "SERVILLETAS PAQ. C/25 53X53 CM",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 775.0, "MEDIO MAYOREO": 714.66, MAYOREO: 662.93, DISTRIBUIDOR: 611.21 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISMC0C42",
    clase: "PT_BATA",
    descripcion: "BATA CORTA MC GAB 80/20 POL/ALG NIBCO",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 267.24,
          "MEDIO MAYOREO": 239.66,
          MAYOREO: 219.83,
          DISTRIBUIDOR: 210.34,
        },
      },
      {
        talla: "44",
        precios: {
          MENUDEO: 267.24,
          "MEDIO MAYOREO": 239.66,
          MAYOREO: 219.83,
          DISTRIBUIDOR: 210.34,
          APROMOCION: 168.1,
        },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 284.48,
          "MEDIO MAYOREO": 256.9,
          MAYOREO: 237.07,
          DISTRIBUIDOR: 227.59,
          APROMOCION: 168.1,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 284.48, "MEDIO MAYOREO": 256.9, MAYOREO: 237.07, DISTRIBUIDOR: 227.59 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISMCMD08",
    clase: "PT_BATA",
    descripcion: "BATA CORTA MC MAQUILADORA 100% POL",
    tramos: [
      {
        talla: "34",
        precios: {
          MENUDEO: 175.86,
          "MEDIO MAYOREO": 168.1,
          MAYOREO: 159.48,
          DISTRIBUIDOR: 139.66,
          APROMOCION: 128.45,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 193.1,
          "MEDIO MAYOREO": 185.34,
          MAYOREO: 176.72,
          DISTRIBUIDOR: 156.9,
          APROMOCION: 128.45,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISML0A20",
    clase: "PT_BATA",
    descripcion: "BATA LAB ML GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 338.79,
          "MEDIO MAYOREO": 315.52,
          MAYOREO: 298.28,
          DISTRIBUIDOR: 290.52,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 356.03,
          "MEDIO MAYOREO": 332.76,
          MAYOREO: 315.52,
          DISTRIBUIDOR: 307.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISML0A38",
    clase: "PT_BATA",
    descripcion: "BATA LAB ML GAB TEXAS 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 319.83,
          "MEDIO MAYOREO": 297.41,
          MAYOREO: 291.38,
          DISTRIBUIDOR: 283.62,
          APROMOCION: 257.76,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 337.07,
          "MEDIO MAYOREO": 314.66,
          MAYOREO: 308.62,
          DISTRIBUIDOR: 300.86,
          APROMOCION: 257.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISTC0A38",
    clase: "PT_BATA",
    descripcion: "BATA 3/4 IND ML GAB TEXAS 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 338.79, "MEDIO MAYOREO": 306.9, MAYOREO: 298.28, DISTRIBUIDOR: 290.52 },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 356.03,
          "MEDIO MAYOREO": 324.14,
          MAYOREO: 315.52,
          DISTRIBUIDOR: 307.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAISTCBA68",
    clase: "PT_BATA",
    descripcion: "BATA 3/4 IND ML GAB CONTRATISTA 100%ALG BOT OCULT",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 344.83, "MEDIO MAYOREO": 326.72, MAYOREO: 318.1, DISTRIBUIDOR: 311.21 },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 362.07,
          "MEDIO MAYOREO": 343.97,
          MAYOREO: 335.34,
          DISTRIBUIDOR: 328.45,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BECS000A19",
    clase: "PT_BERMUDA",
    descripcion: "BERMUDA DE CABALLERO GAB LND 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 295.69,
          "MEDIO MAYOREO": 267.24,
          MAYOREO: 257.76,
          DISTRIBUIDOR: 246.55,
        },
      },
      {
        talla: "46",
        precios: { MENUDEO: 312.93, "MEDIO MAYOREO": 284.48, MAYOREO: 275.0, DISTRIBUIDOR: 263.79 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "BECSBL0A19",
    clase: "PT_BERMUDA",
    descripcion: "BERMUDA DE CAB GAB USA IMPORTACION 65P/35A C/BOL LAT",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 360.34,
          "MEDIO MAYOREO": 319.83,
          MAYOREO: 307.76,
          DISTRIBUIDOR: 293.97,
        },
      },
      {
        talla: "46",
        precios: { MENUDEO: 377.59, "MEDIO MAYOREO": 337.07, MAYOREO: 325.0, DISTRIBUIDOR: 311.21 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "BECSD00A19",
    clase: "PT_BERMUDA",
    descripcion: "BERMUDA DE DAMA GAB LND 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 295.69,
          "MEDIO MAYOREO": 267.24,
          MAYOREO: 257.76,
          DISTRIBUIDOR: 246.55,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "BLCSKR0D03",
    clase: "PT_BLUSA",
    descripcion: "BLUSA KING RANCH FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 771.55, "FL DISTRIBUIDOR": 642.24, PLATINO: 599.14 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMC0A22",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL MC GAB LIGERA BR 100% ALG",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 264.66,
        },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 352.59, "MEDIO MAYOREO": 313.79, MAYOREO: 301.72, DISTRIBUIDOR: 281.9 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMC0A29",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL MC OXFORD1 100% ALG",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 390.52,
          "MEDIO MAYOREO": 354.31,
          MAYOREO: 317.24,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 407.76,
          "MEDIO MAYOREO": 371.55,
          MAYOREO: 334.48,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMCID03",
    clase: "PT_BLUSA",
    descripcion: "BLUSA PESCADOR MC FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 685.34, "FL DISTRIBUIDOR": 599.14, PLATINO: 556.03 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSML0A20",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 315.52,
          "MEDIO MAYOREO": 287.07,
          MAYOREO: 256.03,
          DISTRIBUIDOR: 247.41,
          APROMOCION: 206.9,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 332.76,
          "MEDIO MAYOREO": 304.31,
          MAYOREO: 273.28,
          DISTRIBUIDOR: 264.66,
          APROMOCION: 206.9,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSML0A22",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML GAB LIGERA BR 100% ALG",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSML0A24",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML MEZCLILLA 7.5",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSML0A29",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML OXFORD1 100%  ALG",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 402.59,
          "MEDIO MAYOREO": 365.52,
          MAYOREO: 341.38,
          DISTRIBUIDOR: 326.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 419.83,
          "MEDIO MAYOREO": 382.76,
          MAYOREO: 358.62,
          DISTRIBUIDOR: 343.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSML0B55",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML GAB LIGERA PAL",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMLID03",
    clase: "PT_BLUSA",
    descripcion: "BLUSA PESCADOR ML FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 737.07, "FL DISTRIBUIDOR": 650.86, PLATINO: 607.76 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMLPB55",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML GAB LIGERA PAL 65P/35A C/PUÑO INT",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSMLPK16",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML POLY OXFORD",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 402.59,
          "MEDIO MAYOREO": 365.52,
          MAYOREO: 341.38,
          DISTRIBUIDOR: 326.72,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 419.83,
          "MEDIO MAYOREO": 382.76,
          MAYOREO: 358.62,
          DISTRIBUIDOR: 343.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLCSPMLB55",
    clase: "PT_BLUSA",
    descripcion: "BLUSA CASUAL ML PESCADOR",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 531.9, "MEDIO MAYOREO": 487.07, MAYOREO: 468.97, DISTRIBUIDOR: 437.93 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 549.14,
          "MEDIO MAYOREO": 504.31,
          MAYOREO: 486.21,
          DISTRIBUIDOR: 455.17,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLEJSCBS67",
    clase: "PT_BLUSA",
    descripcion: "BLUSA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSLBS66",
    clase: "PT_BLUSA",
    descripcion: "BLUSA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLB55",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML LIGERA PAL 65P/35A",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLE05",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML NET 60A/40P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLE06",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML A RAYAS 60A/40P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLE07",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML CHEKERS 60A/40P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLE62",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML SYDNEY",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLJ65",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML CUADRO MANHATTAN 50A/50P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLJ66",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML CUADRO CALIFORNIA 50A/50P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLJ67",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML CUADROS TAMPICO 50A/50P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSMLJ68",
    clase: "PT_BLUSA",
    descripcion: "BLUSA LINEA EJEC ML CUADROS GINGHAM 50A/50P",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLEJSRBS68",
    clase: "PT_BLUSA",
    descripcion: "BLUSA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "BLVSML0F43",
    clase: "PT_BLUSA",
    descripcion: "BLUSA DE VESTIR LINEA DE ORO",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 389.66,
          "MEDIO MAYOREO": 336.21,
          MAYOREO: 310.34,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 406.9, "MEDIO MAYOREO": 353.45, MAYOREO: 327.59, DISTRIBUIDOR: 312.07 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BLVSTC0F43",
    clase: "PT_BLUSA",
    descripcion: "BLUSA DE VESTIR 3/4 LINEA DE ORO",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 389.66,
          "MEDIO MAYOREO": 336.21,
          MAYOREO: 310.34,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 406.9, "MEDIO MAYOREO": 353.45, MAYOREO: 327.59, DISTRIBUIDOR: 312.07 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "ZA00080EVA",
    clase: "PT_CALZADO",
    descripcion: "CALZADO LIGERO CERRADO MOD UNI080",
    tramos: [{ talla: "28", precios: { MENUDEO: 568.97, MAYOREO: 525.86, DISTRIBUIDOR: 513.79 } }],
    genero: "",
    foto: "",
  },
  {
    sku: "ZA00114EVA",
    clase: "PT_CALZADO",
    descripcion: "CALZADO LIGERO ABIERTO MOD UNI114",
    tramos: [{ talla: "28", precios: { MENUDEO: 568.97, MAYOREO: 525.86, DISTRIBUIDOR: 513.79 } }],
    genero: "",
    foto: "",
  },
  {
    sku: "ZA238B0CRU",
    clase: "PT_CALZADO",
    descripcion: "BOTA PETROLERA C/CASQUILLO METALICO CRU",
    tramos: [
      { talla: "30", precios: { MENUDEO: 1087.93, MAYOREO: 1014.66, DISTRIBUIDOR: 1001.72 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "ZAEPSILCRU",
    clase: "PT_CALZADO",
    descripcion: "BOTA INDUSTRIAL NAVY",
    tramos: [{ talla: "30", precios: { MENUDEO: 912.93, MAYOREO: 844.83, DISTRIBUIDOR: 822.41 } }],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "ZAFIR00CRU",
    clase: "PT_CALZADO",
    descripcion: "BORCEGUI C/PUNTERA POLICARBONATO DIELECTRICO",
    tramos: [
      {
        talla: "28",
        precios: { MENUDEO: 949.14, MAYOREO: 860.34, DISTRIBUIDOR: 839.66, APROMOCION: 672.41 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "ZANAVYOCRU",
    clase: "PT_CALZADO",
    descripcion: "BOTA DE TRABAJO ORANGESTONE",
    tramos: [{ talla: "30", precios: { MENUDEO: 1006.03, MAYOREO: 907.76, DISTRIBUIDOR: 881.9 } }],
    genero: "",
    foto: "",
  },
  {
    sku: "ZANR1NOCRU",
    clase: "PT_CALZADO",
    descripcion: "BOTA DE TRABAJO MONTANA SKY",
    tramos: [{ talla: "30", precios: { MENUDEO: 912.93, MAYOREO: 844.83, DISTRIBUIDOR: 822.41 } }],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSKR0D03",
    clase: "PT_CAMISA",
    descripcion: "CAMISA KING RANCH FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 771.55, "FL DISTRIBUIDOR": 642.24, PLATINO: 599.14 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMC0A22",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL MC GAB LIGERA BR 100% ALG 1 BOL",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 264.66,
        },
      },
      {
        talla: "50",
        precios: { MENUDEO: 352.59, "MEDIO MAYOREO": 313.79, MAYOREO: 301.72, DISTRIBUIDOR: 281.9 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMC0A29",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL MC OXFORD1 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 390.52,
          "MEDIO MAYOREO": 354.31,
          MAYOREO: 317.24,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 407.76,
          "MEDIO MAYOREO": 371.55,
          MAYOREO: 334.48,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMCID03",
    clase: "PT_CAMISA",
    descripcion: "CAMISA PESCADOR MC FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 737.07, "FL DISTRIBUIDOR": 607.76, PLATINO: 564.65 } },
      { talla: "XS", precios: { MENUDEO: 737.07, "FL DISTRIBUIDOR": 607.76, PLATINO: 670.38 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSML0A20",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "34",
        precios: {
          MENUDEO: 315.52,
          "MEDIO MAYOREO": 287.07,
          MAYOREO: 256.03,
          DISTRIBUIDOR: 247.41,
          APROMOCION: 206.9,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSML0A22",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML GAB LIGERA BR 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSML0A24",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML MEZCLILLA 7.5",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSML0A29",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML OXFORD1 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 402.59,
          "MEDIO MAYOREO": 365.52,
          MAYOREO: 341.38,
          DISTRIBUIDOR: 326.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 419.83,
          "MEDIO MAYOREO": 382.76,
          MAYOREO: 358.62,
          DISTRIBUIDOR: 343.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSML0B55",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML GAB LIGERA PAL",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMLID03",
    clase: "PT_CAMISA",
    descripcion: "CAMISA PESCADOR ML FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 771.55, "FL DISTRIBUIDOR": 642.24, PLATINO: 599.14 } },
      {
        talla: "XS",
        precios: {
          MENUDEO: 771.55,
          DISTRIBUIDOR: 771.55,
          "FL DISTRIBUIDOR": 642.24,
          PLATINO: 599.14,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMLIE66",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML OXFORD USA IMPORTACION 60A/40P",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 422.41,
          "MEDIO MAYOREO": 379.31,
          MAYOREO: 353.45,
          DISTRIBUIDOR: 336.21,
          APROMOCION: 309.48,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 439.66,
          "MEDIO MAYOREO": 396.55,
          MAYOREO: 370.69,
          DISTRIBUIDOR: 353.45,
          APROMOCION: 309.48,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMLPB55",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML GAB LIGERA PAL 65P/35A C/PUÑO INT",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSMLPK16",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML POLY OXFORD",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 402.59,
          "MEDIO MAYOREO": 365.52,
          MAYOREO: 341.38,
          DISTRIBUIDOR: 326.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 419.83,
          "MEDIO MAYOREO": 382.76,
          MAYOREO: 358.62,
          DISTRIBUIDOR: 343.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSPMLB55",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML PESCADOR",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 531.9, "MEDIO MAYOREO": 487.07, MAYOREO: 468.97, DISTRIBUIDOR: 437.93 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 549.14,
          "MEDIO MAYOREO": 504.31,
          MAYOREO: 486.21,
          DISTRIBUIDOR: 455.17,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSPMLE07",
    clase: "PT_CAMISA",
    descripcion: "CAMISA CASUAL ML PESCADOR",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 531.9, "MEDIO MAYOREO": 487.07, MAYOREO: 468.97, DISTRIBUIDOR: 437.93 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 549.14,
          "MEDIO MAYOREO": 504.31,
          MAYOREO: 486.21,
          DISTRIBUIDOR: 455.17,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CACSPULD03",
    clase: "PT_CAMISA",
    descripcion: "CAMISA PESCADOR ULTRA LIGHT FORT LAUDER",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 771.55, "FL DISTRIBUIDOR": 642.24, PLATINO: 599.14 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAEJSCBS67",
    clase: "PT_CAMISA",
    descripcion: "CAMISA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSLBS66",
    clase: "PT_CAMISA",
    descripcion: "CAMISA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLB55",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML LIGERA PAL 65P/35A",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLE05",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML NET 60A/40P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLE06",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML A RAYAS 60A/40P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLE07",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CHEKERS 60A/40P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLE62",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML SYDNEY",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLJ65",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CUADRO MANHATTAN 50A/50P",
    tramos: [
      {
        talla: "36",
        precios: {
          MENUDEO: 356.03,
          "MEDIO MAYOREO": 318.1,
          MAYOREO: 310.34,
          DISTRIBUIDOR: 294.83,
          APROMOCION: 231.9,
        },
      },
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
          APROMOCION: 231.9,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLJ66",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CUADRO CALIFORNIA 50A/50P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLJ67",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CUADROS TAMPICO 50A/50P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLJ68",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CUADROS GINGHAM 50A/50P",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 356.03, "MEDIO MAYOREO": 318.1, MAYOREO: 310.34, DISTRIBUIDOR: 294.83 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSMLJ69",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA EJEC ML CUADROS NEW YORK",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 356.03,
          "MEDIO MAYOREO": 318.1,
          MAYOREO: 310.34,
          DISTRIBUIDOR: 294.83,
          APROMOCION: 249.14,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 373.28,
          "MEDIO MAYOREO": 335.34,
          MAYOREO: 327.59,
          DISTRIBUIDOR: 312.07,
          APROMOCION: 249.14,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAEJSRBS68",
    clase: "PT_CAMISA",
    descripcion: "CAMISA ML BAMBÚ STRETCH",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 447.41,
          "MEDIO MAYOREO": 421.55,
          MAYOREO: 404.31,
          DISTRIBUIDOR: 387.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "CAIS1BTA23",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML MEZCLILLA 12.OZ 1BOL C/TAP",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 383.62,
          "MEDIO MAYOREO": 334.48,
          MAYOREO: 312.07,
          DISTRIBUIDOR: 292.24,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 400.86,
          "MEDIO MAYOREO": 351.72,
          MAYOREO: 329.31,
          DISTRIBUIDOR: 309.48,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAIS2BTA35",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML MEZCLILLA 13.75 OZ 2BOL C/TAP C/BOT OCULT",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 422.41,
          "MEDIO MAYOREO": 366.38,
          MAYOREO: 344.83,
          DISTRIBUIDOR: 320.69,
        },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 439.66,
          "MEDIO MAYOREO": 383.62,
          MAYOREO: 362.07,
          DISTRIBUIDOR: 337.93,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISML0A20",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 296.55, "MEDIO MAYOREO": 274.14, MAYOREO: 265.52, DISTRIBUIDOR: 256.9 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 282.76,
          DISTRIBUIDOR: 274.14,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISML0A30",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML GAB EUROPA 100% ALG C/BOT OCULT",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 296.55, "MEDIO MAYOREO": 274.14, MAYOREO: 265.52, DISTRIBUIDOR: 256.9 },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 282.76,
          DISTRIBUIDOR: 274.14,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISML0A38",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML GAB TEXAS 100% ALG",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 296.55, "MEDIO MAYOREO": 274.14, MAYOREO: 265.52, DISTRIBUIDOR: 256.9 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 282.76,
          DISTRIBUIDOR: 274.14,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISML0A40",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML MEZCLILLA 10.5 OZ",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 378.45,
          "MEDIO MAYOREO": 326.72,
          MAYOREO: 307.76,
          DISTRIBUIDOR: 288.79,
        },
      },
      {
        talla: "50",
        precios: { MENUDEO: 395.69, "MEDIO MAYOREO": 343.97, MAYOREO: 325.0, DISTRIBUIDOR: 306.03 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISML0B53",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND ML GAB 65P/35A",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 321.55,
          "MEDIO MAYOREO": 289.66,
          MAYOREO: 271.55,
          DISTRIBUIDOR: 258.62,
        },
      },
      {
        talla: "50",
        precios: { MENUDEO: 338.79, "MEDIO MAYOREO": 306.9, MAYOREO: 288.79, DISTRIBUIDOR: 275.86 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAISMLSB55",
    clase: "PT_CAMISA",
    descripcion: "CAMISA IND TIPO VIGILANTE",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 381.9, "MEDIO MAYOREO": 344.83, MAYOREO: 328.45, DISTRIBUIDOR: 291.38 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 399.14,
          "MEDIO MAYOREO": 362.07,
          MAYOREO: 345.69,
          DISTRIBUIDOR: 308.62,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAVSML0E04",
    clase: "PT_CAMISA",
    descripcion: "CAMISA LINEA DE ORO NEVADA",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 320.69,
          MAYOREO: 306.9,
          DISTRIBUIDOR: 295.69,
          APROMOCION: 240.52,
        },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 369.83,
          "MEDIO MAYOREO": 337.93,
          MAYOREO: 324.14,
          DISTRIBUIDOR: 312.93,
          APROMOCION: 240.52,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CAVSML0F43",
    clase: "PT_CAMISA",
    descripcion: "CAMISA DE VESTIR LINEA DE ORO",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 389.66,
          "MEDIO MAYOREO": 336.21,
          MAYOREO: 310.34,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "50",
        precios: { MENUDEO: 406.9, "MEDIO MAYOREO": 353.45, MAYOREO: 327.59, DISTRIBUIDOR: 312.07 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHCSDP0G03",
    clase: "PT_CHAMARR",
    descripcion: "CHALECO CASUAL PLASTIFICADO DE DAMA",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 609.48,
          "MEDIO MAYOREO": 598.28,
          MAYOREO: 576.72,
          DISTRIBUIDOR: 530.17,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "CHCSJAKG03",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA CASUAL PLASTIFICADA 100% POL",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 726.72, "MEDIO MAYOREO": 703.45, MAYOREO: 679.31, DISTRIBUIDOR: 625.0 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHCSVESG03",
    clase: "PT_CHAMARR",
    descripcion: "CHALECO CASUAL PLASTIFICADO 100% POL",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 609.48,
          "MEDIO MAYOREO": 598.28,
          MAYOREO: 576.72,
          DISTRIBUIDOR: 530.17,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHIS000A40",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA MEZCLILLA C/KAKI C/FORRO DE FELPA",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 681.03,
          "MEDIO MAYOREO": 646.55,
          MAYOREO: 588.79,
          DISTRIBUIDOR: 572.41,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHIS209D03",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA CAPITONEADA C/GORRO",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 797.41,
          "MEDIO MAYOREO": 771.55,
          MAYOREO: 746.55,
          DISTRIBUIDOR: 686.21,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHIS214G03",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA PLASTIFICADA C/CINTA REFLEJANTE",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 807.76, "MEDIO MAYOREO": 783.62, MAYOREO: 756.9, DISTRIBUIDOR: 696.55 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHISCAZI65",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA CAZADORA 65/35 POL/ALG",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 645.69,
          "MEDIO MAYOREO": 600.86,
          MAYOREO: 578.45,
          DISTRIBUIDOR: 562.93,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 662.93, "MEDIO MAYOREO": 618.1, MAYOREO: 595.69, DISTRIBUIDOR: 580.17 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "CHISDK5D03",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA DE ALTA VISIBILIDAD C/ CINT REF",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 835.34, "MEDIO MAYOREO": 800.86, MAYOREO: 775.0, DISTRIBUIDOR: 749.14 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "CHISDM1S62",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA RESISTENTE AL AGUA POLIÉSTER/ELASTANO 96%/4%",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 807.76, "MEDIO MAYOREO": 783.62, MAYOREO: 756.9, DISTRIBUIDOR: 696.55 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "CHISFC0B12",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA UNION C/FORRO INT CAPIT",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 617.24,
          "MEDIO MAYOREO": 585.34,
          MAYOREO: 553.45,
          DISTRIBUIDOR: 537.07,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 634.48,
          "MEDIO MAYOREO": 602.59,
          MAYOREO: 570.69,
          DISTRIBUIDOR: 554.31,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHISNP0G03",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA ROMPEVIENTOS C/GORRO",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 602.59, "MEDIO MAYOREO": 568.1, MAYOREO: 550.86, DISTRIBUIDOR: 533.62 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHISPK2G02",
    clase: "PT_CHAMARR",
    descripcion: "CHALECO PLASTIFICADO",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 609.48,
          "MEDIO MAYOREO": 598.28,
          MAYOREO: 576.72,
          DISTRIBUIDOR: 530.17,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "CHISR00G45",
    clase: "PT_CHAMARR",
    descripcion: "CHAMARRA TELA ROMPEVIENTOS NYLON C/FORRO",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 512.07,
          "MEDIO MAYOREO": 486.21,
          MAYOREO: 445.69,
          DISTRIBUIDOR: 435.34,
        },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 529.31,
          "MEDIO MAYOREO": 503.45,
          MAYOREO: 462.93,
          DISTRIBUIDOR: 452.59,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "SUCS702J48",
    clase: "PT_CHAMARR",
    descripcion: "SUDADERA C/GORRO,CANGURERA Y CIERRE",
    tramos: [
      { talla: "XL", precios: { MENUDEO: 353.45, "MEDIO MAYOREO": 350.0, MAYOREO: 338.79 } },
      { talla: "2L", precios: { MENUDEO: 383.62, "MEDIO MAYOREO": 380.17, MAYOREO: 368.97 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "SUCSCC0J48",
    clase: "PT_CHAMARR",
    descripcion: "SUDADERA C/CIERRE",
    tramos: [
      { talla: "XL", precios: { MENUDEO: 375.0, "MEDIO MAYOREO": 364.66, MAYOREO: 356.03 } },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "SUCSSCCJ48",
    clase: "PT_CHAMARR",
    descripcion: "SUDADERA",
    tramos: [
      { talla: "XL", precios: { MENUDEO: 362.07, "MEDIO MAYOREO": 353.45, MAYOREO: 343.97 } },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "GOCS322D03",
    clase: "PT_GORRA",
    descripcion: "GORRA DEPORTIVA",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 100.86, "MEDIO MAYOREO": 94.83, MAYOREO: 91.38, DISTRIBUIDOR: 88.79 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCS528D03",
    clase: "PT_GORRA",
    descripcion: "GORRA TIPO FOAMY CON MALLA",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 73.28,
          "MEDIO MAYOREO": 71.55,
          MAYOREO: 68.1,
          DISTRIBUIDOR: 66.38,
          APROMOCION: 56.03,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCS638J63",
    clase: "PT_GORRA",
    descripcion: "GORRA TIPO POLO CON MALLA",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 87.93, "MEDIO MAYOREO": 81.9, MAYOREO: 76.72, DISTRIBUIDOR: 75.0 },
      },
      {
        talla: "UN",
        precios: { MENUDEO: 93.97, "MEDIO MAYOREO": 87.93, MAYOREO: 85.34, DISTRIBUIDOR: 82.76 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCSFDXD03",
    clase: "PT_GORRA",
    descripcion: "GORRA FLAT DELUXE",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 87.07, MAYOREO: 83.62, DISTRIBUIDOR: 81.03 },
      },
      {
        talla: "UN",
        precios: {
          MENUDEO: 93.1,
          "MEDIO MAYOREO": 87.07,
          MAYOREO: 83.62,
          DISTRIBUIDOR: 81.03,
          APROMOCION: 58.62,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCSFL0A28",
    clase: "PT_GORRA",
    descripcion: "GORRA FORT LAUDER",
    tramos: [
      { talla: "UN", precios: { MENUDEO: 206.03, "FL DISTRIBUIDOR": 248.28, PLATINO: 214.66 } },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCSPESD03",
    clase: "PT_GORRA",
    descripcion: "GORRA TIPO PESCADOR",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 127.59,
          "MEDIO MAYOREO": 122.41,
          MAYOREO: 117.24,
          DISTRIBUIDOR: 112.93,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GOCSSPTD03",
    clase: "PT_GORRA",
    descripcion: "GORRA SPORT",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 107.76, "MEDIO MAYOREO": 100.86, MAYOREO: 96.55, DISTRIBUIDOR: 93.97 },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "GOCSSTSA28",
    clase: "PT_GORRA",
    descripcion: "SOMBRERO TIPO SAFARI",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 178.45,
          "MEDIO MAYOREO": 174.14,
          MAYOREO: 167.24,
          DISTRIBUIDOR: 162.07,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "GOCSTP0A28",
    clase: "PT_GORRA",
    descripcion: "GORRA TIPO POLO",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 89.66, MAYOREO: 86.21, DISTRIBUIDOR: 82.76 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAHSCCFC42",
    clase: "PT_HOSPITA",
    descripcion: "BATA CORTA MC FARMACIA CAB GAB 80/20 POL/ALG C/CIERRE",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 300.0, "MEDIO MAYOREO": 282.76, MAYOREO: 260.34, DISTRIBUIDOR: 246.55 },
      },
      {
        talla: "46",
        precios: { MENUDEO: 317.24, "MEDIO MAYOREO": 300.0, MAYOREO: 277.59, DISTRIBUIDOR: 263.79 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "BAHSDD0I65",
    clase: "PT_HOSPITA",
    descripcion: "BATA LARGA PARA DRA IMPORTACION 65P/35A",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 518.1, "MEDIO MAYOREO": 463.79, MAYOREO: 435.34, DISTRIBUIDOR: 402.59 },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 535.34,
          "MEDIO MAYOREO": 481.03,
          MAYOREO: 452.59,
          DISTRIBUIDOR: 419.83,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "BAHSECCD06",
    clase: "PT_HOSPITA",
    descripcion: "BATA CORTA P/ENFERMERA C/CIERRE",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 331.03, "MEDIO MAYOREO": 319.83, MAYOREO: 309.48, DISTRIBUIDOR: 293.1 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAHSLD0I65",
    clase: "PT_HOSPITA",
    descripcion: "BATA LARGA PARA DR IMPORTACION 65P/35A",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 518.1, "MEDIO MAYOREO": 463.79, MAYOREO: 435.34, DISTRIBUIDOR: 402.59 },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 535.34,
          "MEDIO MAYOREO": 481.03,
          MAYOREO: 452.59,
          DISTRIBUIDOR: 419.83,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "BAHSMCCC42",
    clase: "PT_HOSPITA",
    descripcion: "BATA CORTA MC DAMA GAB 80/20 POL/ALG C/CIERRE",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 300.0, "MEDIO MAYOREO": 282.76, MAYOREO: 260.34, DISTRIBUIDOR: 246.55 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQCSDCPB55",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRURGICO VENUS DAMA",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 599.14, "MEDIO MAYOREO": 581.03, MAYOREO: 562.07 } },
      { talla: "4L", precios: { MENUDEO: 616.38, "MEDIO MAYOREO": 598.28, MAYOREO: 579.31 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSBCOB55",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRURGICO COSMO DAMA C/BOLSAS",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 599.14, "MEDIO MAYOREO": 581.03, MAYOREO: 562.07 } },
      { talla: "4L", precios: { MENUDEO: 616.38, "MEDIO MAYOREO": 598.28, MAYOREO: 579.31 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSBLCB55",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRURGICO BASICO CAB C/BOLSAS",
    tramos: [
      { talla: "44", precios: { MENUDEO: 586.21, "MEDIO MAYOREO": 562.93, MAYOREO: 552.59 } },
      { talla: "48", precios: { MENUDEO: 603.45, "MEDIO MAYOREO": 580.17, MAYOREO: 569.83 } },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JQHSBSDB55",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRURGICO BASICO DAMA C/BOLSAS",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 586.21, "MEDIO MAYOREO": 562.93, MAYOREO: 552.59 } },
      {
        talla: "CH",
        precios: {
          MENUDEO: 586.21,
          "MEDIO MAYOREO": 562.93,
          MAYOREO: 552.59,
          DISTRIBUIDOR: 552.59,
        },
      },
      {
        talla: "XL",
        precios: {
          MENUDEO: 586.21,
          "MEDIO MAYOREO": 562.93,
          MAYOREO: 552.59,
          DISTRIBUIDOR: 500.86,
        },
      },
      { talla: "4L", precios: { MENUDEO: 603.45, "MEDIO MAYOREO": 580.17, MAYOREO: 569.83 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSCFWS63",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO FOUR-WAY STRETCH CON ABSORCIÓN A LA HUMEDAD CAB",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 685.34, "MEDIO MAYOREO": 675.0, MAYOREO: 664.66 } },
      { talla: "4L", precios: { MENUDEO: 702.59, "MEDIO MAYOREO": 692.24, MAYOREO: 681.9 } },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JQHSCJFS63",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO FOUR-WAY STRETCH JOGGER CON ANTIFLUIDO CAB",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 685.34, "MEDIO MAYOREO": 675.0, MAYOREO: 664.66 } },
      { talla: "4L", precios: { MENUDEO: 702.59, "MEDIO MAYOREO": 692.24, MAYOREO: 681.9 } },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JQHSCODB55",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRURGICO COSMO DAMA 65P/35A",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 476.72, "MEDIO MAYOREO": 471.55, MAYOREO: 461.21, APROMOCION: 266.38 },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 493.97, "MEDIO MAYOREO": 488.79, MAYOREO: 478.45, APROMOCION: 266.38 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSCPAS65",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO UNITAM PERFORMANCE CON ABSORCIÓN A LA HUMEDAD CAB",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 814.66, "MEDIO MAYOREO": 804.31, MAYOREO: 793.97 } },
      { talla: "4L", precios: { MENUDEO: 831.9, "MEDIO MAYOREO": 821.55, MAYOREO: 811.21 } },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JQHSDFWS63",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO FOUR-WAY STRETCH CON ABSORCIÓN A LA HUMEDAD DAMA",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 685.34, "MEDIO MAYOREO": 675.0, MAYOREO: 664.66 } },
      { talla: "4L", precios: { MENUDEO: 702.59, "MEDIO MAYOREO": 692.24, MAYOREO: 681.9 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSDJFS63",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO FOUR-WAY STRETCH JOGGER CON ANTIFLUIDO DAMA",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 685.34, "MEDIO MAYOREO": 675.0, MAYOREO: 664.66 } },
      { talla: "4L", precios: { MENUDEO: 702.59, "MEDIO MAYOREO": 692.24, MAYOREO: 681.9 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "JQHSDPAS65",
    clase: "PT_HOSPITA",
    descripcion: "JUEGO QUIRÚRGICO UNITAM PERFORMANCE CON ABSORCIÓN A LA HUMEDAD DAMA",
    tramos: [
      { talla: "XS", precios: { MENUDEO: 814.66, "MEDIO MAYOREO": 804.31, MAYOREO: 793.97 } },
      { talla: "4L", precios: { MENUDEO: 831.9, "MEDIO MAYOREO": 821.55, MAYOREO: 811.21 } },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PAHS000D06",
    clase: "PT_HOSPITA",
    descripcion: "PANT P/ENFERMERA TERGAL 100%POL C/ELAST",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 263.79,
          "MEDIO MAYOREO": 261.21,
          MAYOREO: 255.17,
          DISTRIBUIDOR: 250.86,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVIMLRCA27",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB IGNIFUGA 100% ALG C/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 1603.45,
          "MEDIO MAYOREO": 1512.07,
          MAYOREO: 1476.72,
          DISTRIBUIDOR: 1443.1,
        },
      },
      {
        talla: "44",
        precios: {
          MENUDEO: 1718.1,
          "MEDIO MAYOREO": 1637.93,
          MAYOREO: 1590.52,
          DISTRIBUIDOR: 1545.69,
        },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 1620.69,
          "MEDIO MAYOREO": 1529.31,
          MAYOREO: 1493.97,
          DISTRIBUIDOR: 1460.34,
        },
      },
      {
        talla: "50",
        precios: {
          MENUDEO: 1735.34,
          "MEDIO MAYOREO": 1655.17,
          MAYOREO: 1607.76,
          DISTRIBUIDOR: 1562.93,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISCMLB17",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML CONTRATISTA C/CINT REF 2",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 565.52,
          "MEDIO MAYOREO": 544.83,
          MAYOREO: 521.55,
          DISTRIBUIDOR: 496.55,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 582.76,
          "MEDIO MAYOREO": 562.07,
          MAYOREO: 538.79,
          DISTRIBUIDOR: 513.79,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "OVISMLCA20",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB QUERETARO 100% ALG C/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 600.0, "MEDIO MAYOREO": 562.93, MAYOREO: 529.31, DISTRIBUIDOR: 518.1 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 617.24,
          "MEDIO MAYOREO": 580.17,
          MAYOREO: 546.55,
          DISTRIBUIDOR: 535.34,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLCA38",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB TEXAS 100%ALG C/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 573.28,
          "MEDIO MAYOREO": 516.38,
          MAYOREO: 501.72,
          DISTRIBUIDOR: 490.52,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 590.52,
          "MEDIO MAYOREO": 533.62,
          MAYOREO: 518.97,
          DISTRIBUIDOR: 507.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLCA68",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB  CONTRATISTA 100%ALG C/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 520.69,
          "MEDIO MAYOREO": 491.38,
          MAYOREO: 477.59,
          DISTRIBUIDOR: 465.52,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 537.93,
          "MEDIO MAYOREO": 508.62,
          MAYOREO: 494.83,
          DISTRIBUIDOR: 482.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLSA20",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB QUERETARO 100% ALG S/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 561.21,
          "MEDIO MAYOREO": 524.14,
          MAYOREO: 489.66,
          DISTRIBUIDOR: 481.03,
        },
      },
      {
        talla: "52",
        precios: { MENUDEO: 578.45, "MEDIO MAYOREO": 541.38, MAYOREO: 506.9, DISTRIBUIDOR: 498.28 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLSA30",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB EUROPA 100%ALG S/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 563.79,
          "MEDIO MAYOREO": 527.59,
          MAYOREO: 491.38,
          DISTRIBUIDOR: 482.76,
        },
      },
      {
        talla: "50",
        precios: { MENUDEO: 581.03, "MEDIO MAYOREO": 544.83, MAYOREO: 508.62, DISTRIBUIDOR: 500.0 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLSA38",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB TEXAS 100% ALG S/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: { MENUDEO: 543.1, "MEDIO MAYOREO": 496.55, MAYOREO: 490.52, DISTRIBUIDOR: 478.45 },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 560.34,
          "MEDIO MAYOREO": 513.79,
          MAYOREO: 507.76,
          DISTRIBUIDOR: 495.69,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISMLSB17",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB 65P/35A S/CINT REF",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 587.07,
          "MEDIO MAYOREO": 549.14,
          MAYOREO: 512.07,
          DISTRIBUIDOR: 501.72,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 604.31,
          "MEDIO MAYOREO": 566.38,
          MAYOREO: 529.31,
          DISTRIBUIDOR: 518.97,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "OVISSNPA38",
    clase: "PT_OVEROL",
    descripcion: "OVEROL IND ML GAB TEXAS S/NORMA C/CINT REF FRENT/CUELL/PUÑOS/PIER",
    tramos: [
      {
        talla: "44",
        precios: {
          MENUDEO: 790.52,
          "MEDIO MAYOREO": 737.93,
          MAYOREO: 692.24,
          DISTRIBUIDOR: 674.14,
        },
      },
      {
        talla: "52",
        precios: {
          MENUDEO: 807.76,
          "MEDIO MAYOREO": 755.17,
          MAYOREO: 709.48,
          DISTRIBUIDOR: 691.38,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "PACSCP0A19",
    clase: "PT_PANTALN",
    descripcion: "PANT CASUAL GAB LND 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: { MENUDEO: 325.86, "MEDIO MAYOREO": 293.1, MAYOREO: 284.48, DISTRIBUIDOR: 276.72 },
      },
      {
        talla: "48",
        precios: { MENUDEO: 343.1, "MEDIO MAYOREO": 310.34, MAYOREO: 301.72, DISTRIBUIDOR: 293.97 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PACSCR0U02",
    clase: "PT_PANTALN",
    descripcion: "PANT MEZCLILLA STRETCH DAMA",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 400.86,
          "MEDIO MAYOREO": 365.52,
          MAYOREO: 353.45,
          DISTRIBUIDOR: 341.38,
        },
      },
      {
        talla: "44",
        precios: { MENUDEO: 418.1, "MEDIO MAYOREO": 382.76, MAYOREO: 370.69, DISTRIBUIDOR: 358.62 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PACSCREU01",
    clase: "PT_PANTALN",
    descripcion: "PANT CASUAL C.RECTO STRETCH DAMA",
    tramos: [
      {
        talla: "42",
        precios: { MENUDEO: 453.45, "MEDIO MAYOREO": 412.07, MAYOREO: 400.0, DISTRIBUIDOR: 383.62 },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 470.69,
          "MEDIO MAYOREO": 429.31,
          MAYOREO: 417.24,
          DISTRIBUIDOR: 400.86,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PACSSP0B53",
    clase: "PT_PANTALN",
    descripcion: "PANT CASUAL C.RECTO GAB MKT 65P/35A",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 355.17,
          "MEDIO MAYOREO": 311.21,
          MAYOREO: 292.24,
          DISTRIBUIDOR: 271.55,
        },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 372.41,
          "MEDIO MAYOREO": 328.45,
          MAYOREO: 309.48,
          DISTRIBUIDOR: 288.79,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "PACSSPII65",
    clase: "PT_PANTALN",
    descripcion: "PANT CASUAL C.RECTO GAB USA IMPORTACION 65P/35A",
    tramos: [
      {
        talla: "42",
        precios: { MENUDEO: 366.38, "MEDIO MAYOREO": 333.62, MAYOREO: 318.1, DISTRIBUIDOR: 306.9 },
      },
      {
        talla: "46",
        precios: {
          MENUDEO: 383.62,
          "MEDIO MAYOREO": 350.86,
          MAYOREO: 335.34,
          DISTRIBUIDOR: 324.14,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "PAISBL0A20",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB QUERETARO 100% ALG C/BOL LAT",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 375.86,
          "MEDIO MAYOREO": 330.17,
          MAYOREO: 308.62,
          DISTRIBUIDOR: 301.72,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 393.1, "MEDIO MAYOREO": 347.41, MAYOREO: 325.86, DISTRIBUIDOR: 318.97 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PAISBL0B17",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB 65P/35A C/BOL LAT",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 375.86,
          "MEDIO MAYOREO": 330.17,
          MAYOREO: 308.62,
          DISTRIBUIDOR: 301.72,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 393.1, "MEDIO MAYOREO": 347.41, MAYOREO: 325.86, DISTRIBUIDOR: 318.97 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PAISBL0B53",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB MKT 65P/35A C/BOL LAT",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 375.86,
          "MEDIO MAYOREO": 330.17,
          MAYOREO: 308.62,
          DISTRIBUIDOR: 301.72,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 393.1, "MEDIO MAYOREO": 347.41, MAYOREO: 325.86, DISTRIBUIDOR: 318.97 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PAISBL0B54",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB 65P/35A IMPORTACION C/  BOL LAT",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 375.86,
          "MEDIO MAYOREO": 330.17,
          MAYOREO: 308.62,
          DISTRIBUIDOR: 301.72,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PAISCR0A19",
    clase: "PT_PANTALN",
    descripcion: "PANT C.RECTO DAMA GAB LND 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 325.86,
          "MEDIO MAYOREO": 289.66,
          MAYOREO: 264.66,
          DISTRIBUIDOR: 256.03,
        },
      },
      {
        talla: "44",
        precios: { MENUDEO: 343.1, "MEDIO MAYOREO": 306.9, MAYOREO: 281.9, DISTRIBUIDOR: 273.28 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PAISCR0A20",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 296.55,
          "MEDIO MAYOREO": 274.14,
          MAYOREO: 258.62,
          DISTRIBUIDOR: 251.72,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 275.86,
          DISTRIBUIDOR: 268.97,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISCR0A23",
    clase: "PT_PANTALN",
    descripcion: "PANT VAQUERO MEZCLILLA",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 292.24,
          "MEDIO MAYOREO": 267.24,
          MAYOREO: 254.31,
          DISTRIBUIDOR: 237.93,
        },
      },
      {
        talla: "42",
        precios: {
          MENUDEO: 306.03,
          "MEDIO MAYOREO": 282.76,
          MAYOREO: 264.66,
          DISTRIBUIDOR: 239.66,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 309.48,
          "MEDIO MAYOREO": 284.48,
          MAYOREO: 271.55,
          DISTRIBUIDOR: 255.17,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 323.28, "MEDIO MAYOREO": 300.0, MAYOREO: 281.9, DISTRIBUIDOR: 256.9 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISCR0A30",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB EUROPA 100%ALG",
    tramos: [
      {
        talla: "42",
        precios: { MENUDEO: 296.55, "MEDIO MAYOREO": 274.14, MAYOREO: 265.52, DISTRIBUIDOR: 256.9 },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 282.76,
          DISTRIBUIDOR: 274.14,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISCR0A35",
    clase: "PT_PANTALN",
    descripcion: "PANT VAQUERO MEZCLILLA 13.75 OZ",
    tramos: [
      {
        talla: "42",
        precios: { MENUDEO: 317.24, "MEDIO MAYOREO": 292.24, MAYOREO: 275.0, DISTRIBUIDOR: 263.79 },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 334.48,
          "MEDIO MAYOREO": 309.48,
          MAYOREO: 292.24,
          DISTRIBUIDOR: 281.03,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISCR0A38",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB TEXAS 100% ALG",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 296.55,
          "MEDIO MAYOREO": 274.14,
          MAYOREO: 258.62,
          DISTRIBUIDOR: 251.72,
        },
      },
      {
        talla: "48",
        precios: {
          MENUDEO: 313.79,
          "MEDIO MAYOREO": 291.38,
          MAYOREO: 275.86,
          DISTRIBUIDOR: 268.97,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISCR0B53",
    clase: "PT_PANTALN",
    descripcion: "PANT IND C.RECTO GAB 65P/35A",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 301.72,
          "MEDIO MAYOREO": 275.86,
          MAYOREO: 264.66,
          DISTRIBUIDOR: 251.72,
        },
      },
      {
        talla: "48",
        precios: { MENUDEO: 318.97, "MEDIO MAYOREO": 293.1, MAYOREO: 281.9, DISTRIBUIDOR: 268.97 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PAISDIMI65",
    clase: "PT_PANTALN",
    descripcion: "PANT C.RECTO DAMA GAB USA IMPORTACION 65P/35A",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 356.03,
          "MEDIO MAYOREO": 325.86,
          MAYOREO: 312.93,
          DISTRIBUIDOR: 301.72,
        },
      },
      {
        talla: "44",
        precios: { MENUDEO: 373.28, "MEDIO MAYOREO": 343.1, MAYOREO: 330.17, DISTRIBUIDOR: 318.97 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PAVSSP0B06",
    clase: "PT_PANTALN",
    descripcion: "PANTALON DE VESTIR DAMA LINEA DE ORO",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 420.69,
          "MEDIO MAYOREO": 375.86,
          MAYOREO: 363.79,
          DISTRIBUIDOR: 348.28,
        },
      },
      {
        talla: "44",
        precios: { MENUDEO: 437.93, "MEDIO MAYOREO": 393.1, MAYOREO: 381.03, DISTRIBUIDOR: 365.52 },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PAVSSPCB06",
    clase: "PT_PANTALN",
    descripcion: "PANT DE VESTIR S/PINZAS CAB LINEA DE ORO",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 443.97,
          "MEDIO MAYOREO": 402.59,
          MAYOREO: 389.66,
          DISTRIBUIDOR: 374.14,
        },
      },
      {
        talla: "46",
        precios: { MENUDEO: 461.21, "MEDIO MAYOREO": 419.83, MAYOREO: 406.9, DISTRIBUIDOR: 391.38 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PLCCRMLA37",
    clase: "PT_PLAYERA",
    descripcion: "PLAY C/RED ML YAZBEK 100% ALG S/LOG.",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 131.9, "MEDIO MAYOREO": 130.17, MAYOREO: 125.86, DISTRIBUIDOR: 116.38 },
      },
      {
        talla: "2L",
        precios: { MENUDEO: 149.14, "MEDIO MAYOREO": 147.41, MAYOREO: 143.1, DISTRIBUIDOR: 133.62 },
      },
    ],
    genero: "",
    foto: "PLCCRMLA3710U",
  },
  {
    sku: "PLCSCCHD10",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA DRY ACTION CAB.",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 170.69,
          "MEDIO MAYOREO": 166.38,
          MAYOREO: 160.34,
          DISTRIBUIDOR: 153.45,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 187.93,
          "MEDIO MAYOREO": 183.62,
          MAYOREO: 177.59,
          DISTRIBUIDOR: 170.69,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSCCHD1001C",
  },
  {
    sku: "PLCSCFLS64",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA POLO FORT LAUDER CAB",
    tramos: [
      { talla: "XL", precios: { MENUDEO: 688.79, "FL DISTRIBUIDOR": 559.48, PLATINO: 516.38 } },
      { talla: "2L", precios: { MENUDEO: 706.03, "FL DISTRIBUIDOR": 559.48, PLATINO: 516.38 } },
    ],
    genero: "Caballero",
    foto: "PLCSCFLS6401C",
  },
  {
    sku: "PLCSCPPJ62",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA COMFORT SUPER SOFT 50P/50A CAB",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 163.79,
          "MEDIO MAYOREO": 161.21,
          MAYOREO: 155.17,
          DISTRIBUIDOR: 150.86,
        },
      },
      {
        talla: "2L",
        precios: { MENUDEO: 181.03, "MEDIO MAYOREO": 178.45, MAYOREO: 172.41, DISTRIBUIDOR: 168.1 },
      },
    ],
    genero: "Caballero",
    foto: "PLCSCPPJ6201C",
  },
  {
    sku: "PLCSCR0A37",
    clase: "PT_PLAYERA",
    descripcion: "PLAY C/RED MC YAZBEK 100% ALG S/LOG",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 88.79, "MEDIO MAYOREO": 87.07, MAYOREO: 84.48, DISTRIBUIDOR: 81.9 },
      },
      {
        talla: "2L",
        precios: { MENUDEO: 106.03, "MEDIO MAYOREO": 104.31, MAYOREO: 101.72, DISTRIBUIDOR: 99.14 },
      },
    ],
    genero: "Caballero",
    foto: "PLCSCR0A3701U",
  },
  {
    sku: "PLCSCRGB05",
    clase: "PT_PLAYERA",
    descripcion: "PLAY C/RED MC ULTRA SUAVE",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 101.72, "MEDIO MAYOREO": 100.0, MAYOREO: 97.41, DISTRIBUIDOR: 93.1 },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 118.97,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 114.66,
          DISTRIBUIDOR: 110.34,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSCRGB0501U",
  },
  {
    sku: "PLCSCTPS64",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA TIPO POLO UNITAM PERFORMANCE CAB",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSCTPS6409C",
  },
  {
    sku: "PLCSDCHD10",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA DRY ACTION  DAMA.",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 170.69,
          "MEDIO MAYOREO": 166.38,
          MAYOREO: 160.34,
          DISTRIBUIDOR: 153.45,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 187.93,
          "MEDIO MAYOREO": 183.62,
          MAYOREO: 177.59,
          DISTRIBUIDOR: 170.69,
        },
      },
    ],
    genero: "Dama",
    foto: "PLCSDCHD1001D",
  },
  {
    sku: "PLCSDFLS64",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA POLO FORT LAUDER DAMA",
    tramos: [
      { talla: "XL", precios: { MENUDEO: 688.79, "FL DISTRIBUIDOR": 559.48, PLATINO: 516.38 } },
      { talla: "2L", precios: { MENUDEO: 706.03, "FL DISTRIBUIDOR": 559.48, PLATINO: 516.38 } },
    ],
    genero: "Dama",
    foto: "PLCSDFLS6410D",
  },
  {
    sku: "PLCSDPPJ62",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA COMFORT SUPER SOFT 50P/50A DAMA",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 163.79,
          "MEDIO MAYOREO": 161.21,
          MAYOREO: 155.17,
          DISTRIBUIDOR: 150.86,
        },
      },
      {
        talla: "2L",
        precios: { MENUDEO: 181.03, "MEDIO MAYOREO": 178.45, MAYOREO: 172.41, DISTRIBUIDOR: 168.1 },
      },
    ],
    genero: "Dama",
    foto: "PLCSDPPJ6201D",
  },
  {
    sku: "PLCSDTPS64",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA TIPO POLO UNITAM PERFORMANCE DAMA",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 284.48,
          DISTRIBUIDOR: 276.72,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 352.59,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 301.72,
          DISTRIBUIDOR: 293.97,
        },
      },
    ],
    genero: "Dama",
    foto: "PLCSDTPS6409D",
  },
  {
    sku: "PLCSMCRD10",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA C/RED MC DRY ACTION",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 150.0, "MEDIO MAYOREO": 143.97, MAYOREO: 138.79, DISTRIBUIDOR: 133.62 },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 167.24,
          "MEDIO MAYOREO": 161.21,
          MAYOREO: 156.03,
          DISTRIBUIDOR: 150.86,
        },
      },
    ],
    genero: "",
    foto: "PLCSMCRD1001U",
  },
  {
    sku: "PLCSML0D10",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA C/RED ML DRY ACTION.",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 193.1, "MEDIO MAYOREO": 182.76, MAYOREO: 175.0, DISTRIBUIDOR: 168.1 },
      },
      {
        talla: "2L",
        precios: { MENUDEO: 210.34, "MEDIO MAYOREO": 200.0, MAYOREO: 192.24, DISTRIBUIDOR: 185.34 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PLCSMLCJ63",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA TIPO POLO ML UNITAM 50P/50A CAB",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 203.45,
          "MEDIO MAYOREO": 195.69,
          MAYOREO: 187.93,
          DISTRIBUIDOR: 182.76,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSMLCJ6301C",
  },
  {
    sku: "PLCSMLPJ62",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA ML COMFORT SUPER SOFT 50P/50A",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 217.24,
          "MEDIO MAYOREO": 209.48,
          MAYOREO: 201.72,
          DISTRIBUIDOR: 196.55,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 234.48,
          "MEDIO MAYOREO": 226.72,
          MAYOREO: 218.97,
          DISTRIBUIDOR: 213.79,
        },
      },
    ],
    genero: "",
    foto: "PLCSMLPJ6210C",
  },
  {
    sku: "PLCSPCPD09",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA PRIME TIPO POLO 100% POL CAB",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 199.14,
          "MEDIO MAYOREO": 194.83,
          MAYOREO: 187.07,
          DISTRIBUIDOR: 180.17,
        },
      },
      {
        talla: "3L",
        precios: {
          MENUDEO: 216.38,
          "MEDIO MAYOREO": 212.07,
          MAYOREO: 204.31,
          DISTRIBUIDOR: 197.41,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSPCPD0901C",
  },
  {
    sku: "PLCSPDPD09",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA PRIME TIPO POLO 100% POL DAMA",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 199.14,
          "MEDIO MAYOREO": 194.83,
          MAYOREO: 187.07,
          DISTRIBUIDOR: 180.17,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 216.38,
          "MEDIO MAYOREO": 212.07,
          MAYOREO: 204.31,
          DISTRIBUIDOR: 197.41,
        },
      },
    ],
    genero: "Dama",
    foto: "PLCSPDPD0901D",
  },
  {
    sku: "PLCSTPCJ63",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA TIPO POLO UNITAM 50P/50A CAB",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 148.28,
          "MEDIO MAYOREO": 147.41,
          MAYOREO: 142.24,
          DISTRIBUIDOR: 137.93,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 165.52,
          "MEDIO MAYOREO": 164.66,
          MAYOREO: 159.48,
          DISTRIBUIDOR: 155.17,
        },
      },
    ],
    genero: "Caballero",
    foto: "PLCSTPCJ6301C",
  },
  {
    sku: "PLCSTPDJ63",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA TIPO POLO UNITAM 50P/50A DAMA",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 148.28,
          "MEDIO MAYOREO": 147.41,
          MAYOREO: 142.24,
          DISTRIBUIDOR: 137.93,
        },
      },
      {
        talla: "2L",
        precios: {
          MENUDEO: 165.52,
          "MEDIO MAYOREO": 164.66,
          MAYOREO: 159.48,
          DISTRIBUIDOR: 155.17,
        },
      },
    ],
    genero: "Dama",
    foto: "PLCSTPDJ6301D",
  },
  {
    sku: "BACSCC0D03",
    clase: "PT_RESTAUR",
    descripcion: "BATA CAMARISTA C/CIERRE",
    tramos: [
      {
        talla: "XL",
        precios: { MENUDEO: 318.1, "MEDIO MAYOREO": 296.55, MAYOREO: 287.93, DISTRIBUIDOR: 277.59 },
      },
      {
        talla: "XL",
        precios: {
          MENUDEO: 318.1,
          "MEDIO MAYOREO": 296.55,
          MAYOREO: 287.93,
          DISTRIBUIDOR: 277.59,
          APROMOCION: 257.76,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 305.17,
          DISTRIBUIDOR: 294.83,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 335.34,
          "MEDIO MAYOREO": 313.79,
          MAYOREO: 305.17,
          DISTRIBUIDOR: 294.83,
          APROMOCION: 257.76,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "CSCS000C42",
    clase: "PT_RESTAUR",
    descripcion: "CASACA DAMA GAB",
    tramos: [
      {
        talla: "42",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 121.55,
          MAYOREO: 118.97,
          DISTRIBUIDOR: 116.38,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "FICB000L28",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA BASICA UNISEX MANGA LARGA",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 485.34,
          "MEDIO MAYOREO": 431.03,
          MAYOREO: 417.24,
          DISTRIBUIDOR: 403.45,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "FICBU00L28",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA BASICA UNISEX MANGA LARGA",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 503.45,
          "MEDIO MAYOREO": 443.97,
          MAYOREO: 429.31,
          DISTRIBUIDOR: 415.52,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "FICS000B55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA COOL",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 606.9, "MEDIO MAYOREO": 537.93, MAYOREO: 523.28, DISTRIBUIDOR: 504.31 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "FICSAIRB55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA AIR",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 606.9, "MEDIO MAYOREO": 537.93, MAYOREO: 523.28, DISTRIBUIDOR: 504.31 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "FICSCP0B55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA PARIS CAB",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 637.93,
          "MEDIO MAYOREO": 589.66,
          MAYOREO: 567.24,
          DISTRIBUIDOR: 545.69,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "FICSCV0L28",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA CLASICA CABALLERO C/VIVOS",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 526.72,
          "MEDIO MAYOREO": 467.24,
          MAYOREO: 452.59,
          DISTRIBUIDOR: 434.48,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "FICSDB0B55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA BASICA DAMA",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 523.28,
          "MEDIO MAYOREO": 464.66,
          MAYOREO: 452.59,
          DISTRIBUIDOR: 436.21,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "FICSMCUB55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA ULTRA LIGHT",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 606.9, "MEDIO MAYOREO": 537.93, MAYOREO: 523.28, DISTRIBUIDOR: 504.31 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "FICSMCVE08",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA MANGA CORTA UNISEX C/VIVOS",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 526.72,
          "MEDIO MAYOREO": 467.24,
          MAYOREO: 452.59,
          DISTRIBUIDOR: 434.48,
        },
      },
    ],
    genero: "Unisex",
    foto: "",
  },
  {
    sku: "FICSPD0B55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA PARIS DAMA",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 637.93,
          "MEDIO MAYOREO": 589.66,
          MAYOREO: 567.24,
          DISTRIBUIDOR: 545.69,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "FICSTP0B55",
    clase: "PT_RESTAUR",
    descripcion: "FILIPINA CHEF MAHI MAHI",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 606.9, "MEDIO MAYOREO": 537.93, MAYOREO: 523.28, DISTRIBUIDOR: 504.31 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GCCSMOCB55",
    clase: "PT_RESTAUR",
    descripcion: "GORRO CHEF CON MALLA GAB 65P/35A",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 168.1, "MEDIO MAYOREO": 162.07, MAYOREO: 144.83, DISTRIBUIDOR: 141.38 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GCCSOM0E08",
    clase: "PT_RESTAUR",
    descripcion: "GORRO CHEF CON MALLA",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 168.1, "MEDIO MAYOREO": 162.07, MAYOREO: 144.83, DISTRIBUIDOR: 141.38 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GCCSTCOB55",
    clase: "PT_RESTAUR",
    descripcion: "TURBANTE P/CHEF MOD COR GAB 65P/35A",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 168.1, "MEDIO MAYOREO": 162.07, MAYOREO: 144.83, DISTRIBUIDOR: 141.38 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GCCSTCOJ52",
    clase: "PT_RESTAUR",
    descripcion: "TURBANTE P/CHEF MOD COR",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 168.1, "MEDIO MAYOREO": 162.07, MAYOREO: 144.83, DISTRIBUIDOR: 141.38 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "GCCSTO0J52",
    clase: "PT_RESTAUR",
    descripcion: "GORRO CHEF ORIENTAL",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 168.1, "MEDIO MAYOREO": 162.07, MAYOREO: 144.83, DISTRIBUIDOR: 141.38 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "JCCSCC0D03",
    clase: "PT_RESTAUR",
    descripcion: "JUEGO CAMARISTA C/CIERRE",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 549.14,
          "MEDIO MAYOREO": 512.07,
          MAYOREO: 494.83,
          DISTRIBUIDOR: 481.03,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 566.38,
          "MEDIO MAYOREO": 529.31,
          MAYOREO: 512.07,
          DISTRIBUIDOR: 498.28,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JCCSCV0D06",
    clase: "PT_RESTAUR",
    descripcion: "JUEGO CAMARISTA C/VIVOS",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 475.86,
          "MEDIO MAYOREO": 438.79,
          MAYOREO: 424.14,
          DISTRIBUIDOR: 404.31,
        },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 493.1, "MEDIO MAYOREO": 456.03, MAYOREO: 441.38, DISTRIBUIDOR: 421.55 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "JCCSVAPE06",
    clase: "PT_RESTAUR",
    descripcion: "JUEGO CAMARISTA C/VIVOS 60A/40P",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 475.86,
          "MEDIO MAYOREO": 438.79,
          MAYOREO: 424.14,
          DISTRIBUIDOR: 404.31,
        },
      },
      {
        talla: "4L",
        precios: { MENUDEO: 493.1, "MEDIO MAYOREO": 456.03, MAYOREO: 441.38, DISTRIBUIDOR: 421.55 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACS000A20",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL DE COCINERO GAB QUERETARO 100% ALG",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 111.21,
          "MEDIO MAYOREO": 108.62,
          MAYOREO: 106.03,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACS000B17",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL DE COCINERO GAB 65P/35A",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 139.66,
          "MEDIO MAYOREO": 136.21,
          MAYOREO: 132.76,
          DISTRIBUIDOR: 121.55,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACSAJ0E13",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL REGIO",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 326.72,
          "MEDIO MAYOREO": 308.62,
          MAYOREO: 299.14,
          DISTRIBUIDOR: 287.07,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACSBAJE13",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL TEXANO",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 326.72,
          "MEDIO MAYOREO": 308.62,
          MAYOREO: 299.14,
          DISTRIBUIDOR: 287.07,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACSCH0E11",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL MESERO CHICAGO",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 318.1, "MEDIO MAYOREO": 300.0, MAYOREO: 290.52, DISTRIBUIDOR: 278.45 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "MACSCOMB17",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL MESERO COMBINADO",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 286.21, "MEDIO MAYOREO": 248.28, MAYOREO: 236.21, DISTRIBUIDOR: 225.0 },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "MACSCV0E08",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL CUELLO V TIPO MESERO",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 217.24,
          "MEDIO MAYOREO": 191.38,
          MAYOREO: 186.21,
          DISTRIBUIDOR: 177.59,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "MACSPM0E08",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL DE PECHERA P/MESERO C/DOBLE BOL C/CUELLO AJUSTABLE",
    tramos: [
      {
        talla: "UN",
        precios: { MENUDEO: 193.1, "MEDIO MAYOREO": 168.1, MAYOREO: 162.07, DISTRIBUIDOR: 158.62 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MACSTM0B05",
    clase: "PT_RESTAUR",
    descripcion: "MANDIL TIPO MESERO C/BOLSAS DE PARCHE",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 265.52,
          "MEDIO MAYOREO": 229.31,
          MAYOREO: 218.97,
          DISTRIBUIDOR: 214.66,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "MMCSR00E08",
    clase: "PT_RESTAUR",
    descripcion: "MEDIO MANDIL REVERSIBLE",
    tramos: [
      {
        talla: "UN",
        precios: {
          MENUDEO: 186.21,
          "MEDIO MAYOREO": 164.66,
          MAYOREO: 160.34,
          DISTRIBUIDOR: 152.59,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PACS000L04",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF PATA DE GALLO",
    tramos: [
      {
        talla: "XS",
        precios: { MENUDEO: 415.52, "MEDIO MAYOREO": 360.34, MAYOREO: 350.0, DISTRIBUIDOR: 337.07 },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PACS0RYB05",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 392.24,
          "MEDIO MAYOREO": 339.66,
          MAYOREO: 336.21,
          DISTRIBUIDOR: 331.9,
          APROMOCION: 257.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PACSCM0D03",
    clase: "PT_RESTAUR",
    descripcion: "PANTALON CAMARISTA",
    tramos: [
      {
        talla: "XL",
        precios: {
          MENUDEO: 298.28,
          "MEDIO MAYOREO": 280.17,
          MAYOREO: 270.69,
          DISTRIBUIDOR: 259.48,
        },
      },
      {
        talla: "4L",
        precios: {
          MENUDEO: 315.52,
          "MEDIO MAYOREO": 297.41,
          MAYOREO: 287.93,
          DISTRIBUIDOR: 276.72,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PACSCR0L28",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 365.52,
          "MEDIO MAYOREO": 317.24,
          MAYOREO: 305.17,
          DISTRIBUIDOR: 296.55,
        },
      },
    ],
    genero: "Caballero",
    foto: "",
  },
  {
    sku: "PACSDRBB05",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 415.52,
          "MEDIO MAYOREO": 360.34,
          MAYOREO: 354.31,
          DISTRIBUIDOR: 348.28,
        },
      },
    ],
    genero: "Dama",
    foto: "",
  },
  {
    sku: "PACSRDCB05",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 415.52,
          "MEDIO MAYOREO": 360.34,
          MAYOREO: 354.31,
          DISTRIBUIDOR: 348.28,
          APROMOCION: 257.76,
        },
      },
    ],
    genero: "",
    foto: "",
  },
  {
    sku: "PACSRY0B05",
    clase: "PT_RESTAUR",
    descripcion: "PANT CASUAL PARA CHEF",
    tramos: [
      {
        talla: "XS",
        precios: {
          MENUDEO: 415.52,
          "MEDIO MAYOREO": 360.34,
          MAYOREO: 354.31,
          DISTRIBUIDOR: 348.28,
        },
      },
    ],
    genero: "",
    foto: "",
  },
];

/** 25 logotipos, bordados, impresos, parches y vinil. */
export const SERVICIOS: readonly Servicio[] = [
  {
    sku: "LG001A",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO CHICO",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 38.79,
          "MEDIO MAYOREO": 34.48,
          MAYOREO: 31.9,
          DISTRIBUIDOR: 29.31,
          PLATINO: 29.31,
        },
      },
    ],
    tipo: "Bordado dry action",
    tamano: "Chico",
  },
  {
    sku: "LG001B",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO GRANDE",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 111.21, "MEDIO MAYOREO": 105.17, MAYOREO: 96.55, DISTRIBUIDOR: 91.38 },
      },
    ],
    tipo: "Bordado dry action",
    tamano: "Grande",
  },
  {
    sku: "LG001C",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO MEDIANO PÁGINA  INTERNET (O) R/SOCIAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 51.72, MAYOREO: 49.14, DISTRIBUIDOR: 47.41 },
      },
    ],
    tipo: "Bordado dry action",
    tamano: "Mediano",
  },
  {
    sku: "LG001D",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO PARCHE FRANQUICIA CHICO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 45.69, "MEDIO MAYOREO": 42.24, MAYOREO: 40.52, DISTRIBUIDOR: 38.79 },
      },
    ],
    tipo: "Parche",
    tamano: "Chico",
  },
  {
    sku: "LG002A",
    clase: "LOGOS",
    descripcion: "2 LOGOTIPO BORDADO CHICO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 48.28, "MEDIO MAYOREO": 46.55, MAYOREO: 44.83, DISTRIBUIDOR: 43.1 },
      },
    ],
    tipo: "Bordado",
    tamano: "Chico",
  },
  {
    sku: "LG002B",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO GRANDE DE 50,000 A 75,000 PUNTADAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 153.45,
          "MEDIO MAYOREO": 149.14,
          MAYOREO: 139.66,
          DISTRIBUIDOR: 135.34,
        },
      },
    ],
    tipo: "Bordado",
    tamano: "Grande",
  },
  {
    sku: "LG002D",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO PARCHE FRANQUICIA GRANDE",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 122.41,
          MAYOREO: 117.24,
          DISTRIBUIDOR: 116.38,
        },
      },
    ],
    tipo: "Parche",
    tamano: "Grande",
  },
  {
    sku: "LG003A",
    clase: "LOGOS",
    descripcion: "3 LOGOTIPO BORDADO CHICO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 116.38, "MEDIO MAYOREO": 103.45, MAYOREO: 95.69, DISTRIBUIDOR: 87.93 },
      },
    ],
    tipo: "Bordado",
    tamano: "Chico",
  },
  {
    sku: "LG003D",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO PARCHE CHICO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 45.69, "MEDIO MAYOREO": 42.24, MAYOREO: 40.52, DISTRIBUIDOR: 38.79 },
      },
    ],
    tipo: "Parche",
    tamano: "Chico",
  },
  {
    sku: "LG004A",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO  PARCHE MEDIANO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 85.34, "MEDIO MAYOREO": 84.48, MAYOREO: 83.62, DISTRIBUIDOR: 82.76 },
      },
    ],
    tipo: "Parche",
    tamano: "Mediano",
  },
  {
    sku: "LG004D",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO PARCHE GRANDE",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 122.41,
          MAYOREO: 117.24,
          DISTRIBUIDOR: 116.38,
        },
      },
    ],
    tipo: "Parche",
    tamano: "Grande",
  },
  {
    sku: "LG005B",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO IMPRESO GRANDE",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 37.93, "MEDIO MAYOREO": 36.21, MAYOREO: 35.34, DISTRIBUIDOR: 33.62 },
      },
    ],
    tipo: "Impreso",
    tamano: "Grande",
  },
  {
    sku: "LG005D",
    clase: "LOGOS",
    descripcion: "LOGOTIPO BORDADO PARCHE GRANDE DE 50 A 75 MIL PUNTADAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 163.79,
          "MEDIO MAYOREO": 163.36,
          MAYOREO: 158.62,
          DISTRIBUIDOR: 158.19,
        },
      },
    ],
    tipo: "Parche",
    tamano: "Grande",
  },
  {
    sku: "LG006A",
    clase: "LOGOS",
    descripcion: "1 BORDADO TEXTO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.9, "MEDIO MAYOREO": 31.9, MAYOREO: 31.9, DISTRIBUIDOR: 31.9 },
      },
    ],
    tipo: "Bordado",
    tamano: "",
  },
  {
    sku: "LG007A",
    clase: "LOGOS",
    descripcion: "2 BORDADO TEXTO 1 Y TEXTO 2",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 50.0, "MEDIO MAYOREO": 50.0, MAYOREO: 50.0, DISTRIBUIDOR: 50.0 },
      },
    ],
    tipo: "Bordado",
    tamano: "",
  },
  {
    sku: "LG007B",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO GORRA MEDIANO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 51.72, MAYOREO: 49.14, DISTRIBUIDOR: 47.41 },
      },
    ],
    tipo: "Gorra",
    tamano: "Mediano",
  },
  {
    sku: "LG008A",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO IMPRESO CHICO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 24.14, "MEDIO MAYOREO": 23.28, MAYOREO: 22.41, DISTRIBUIDOR: 20.69 },
      },
    ],
    tipo: "Impreso",
    tamano: "Chico",
  },
  {
    sku: "LG009A",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO IMPRESO MEDIANO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 33.62, "MEDIO MAYOREO": 31.9, MAYOREO: 29.31, DISTRIBUIDOR: 26.72 },
      },
    ],
    tipo: "Impreso",
    tamano: "Mediano",
  },
  {
    sku: "LG011A",
    clase: "LOGOS",
    descripcion: "NO USAR",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.65, "MEDIO MAYOREO": 36.21, MAYOREO: 32.76, DISTRIBUIDOR: 21.55 },
      },
    ],
    tipo: "Bordado",
    tamano: "",
  },
  {
    sku: "LG012A",
    clase: "LOGOS",
    descripcion: "DIGITALIZACIÒN LOGOTIPO BORDADO",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 137.93,
          "MEDIO MAYOREO": 137.93,
          MAYOREO: 137.93,
          DISTRIBUIDOR: 137.93,
        },
      },
    ],
    tipo: "Digitalizacion",
    tamano: "",
  },
  {
    sku: "LG013A",
    clase: "LOGOS",
    descripcion: "DIGITALIZACIÒN LOGOTIPO IMPRESO",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 137.93,
          "MEDIO MAYOREO": 137.93,
          MAYOREO: 137.93,
          DISTRIBUIDOR: 137.93,
        },
      },
    ],
    tipo: "Impreso",
    tamano: "",
  },
  {
    sku: "LG014A",
    clase: "LOGOS",
    descripcion: "1 LOGOTIPO BORDADO GORRA CHICA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 38.79, "MEDIO MAYOREO": 34.48, MAYOREO: 31.9, DISTRIBUIDOR: 29.31 },
      },
    ],
    tipo: "Gorra",
    tamano: "Chico",
  },
  {
    sku: "VINR0G",
    clase: "LOGOS",
    descripcion: "VINIL REFLEJANTE GRANDE 27X22",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 60.34, "MEDIO MAYOREO": 58.62, MAYOREO: 56.9, DISTRIBUIDOR: 55.17 },
      },
    ],
    tipo: "Vinil",
    tamano: "Grande",
    anchoCm: 27,
    altoCm: 22,
  },
  {
    sku: "VINR0M",
    clase: "LOGOS",
    descripcion: "VINIL REFLEJANTE MEDIANO 20X20",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 48.28, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 43.1 },
      },
    ],
    tipo: "Vinil",
    tamano: "Mediano",
    anchoCm: 20,
    altoCm: 20,
  },
  {
    sku: "VINRCH",
    clase: "LOGOS",
    descripcion: "VINIL REFLEJANTE CHICO 13X13",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 26.72, DISTRIBUIDOR: 25.86 },
      },
    ],
    tipo: "Vinil",
    tamano: "Chico",
    anchoCm: 13,
    altoCm: 13,
  },
];

/** 271 cintas reflejantes y accesorios de cinta. */
export const CINTAS: readonly Articulo[] = [
  {
    sku: "CR1A1BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1A1CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR1A1HSB",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 CINTA HORIZONTAL FRENTE PARTE  SUPERIOR  BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR1A1IB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR1A1M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR1A1MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 84.48, MAYOREO: 81.03, DISTRIBUIDOR: 78.45 },
      },
    ],
  },
  {
    sku: "CR1A1P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR1A1RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR1A1VF0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 AMARILLO VERTICAL  FRENTE AL INICIO DE LA BOL Y ESPALDA HASTA LA ALT FINAL BOL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 60.34, MAYOREO: 56.9, DISTRIBUIDOR: 54.31 },
      },
    ],
  },
  {
    sku: "CR1A1XE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 63.79, MAYOREO: 60.34, DISTRIBUIDOR: 56.03 },
      },
    ],
  },
  {
    sku: "CR1A2BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR1A2CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 AROS EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR1A2M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR1A2MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 AROS MANGAS/2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 172.41, "MEDIO MAYOREO": 168.97, MAYOREO: 162.07, DISTRIBUIDOR: 156.9 },
      },
    ],
  },
  {
    sku: "CR1A2P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 91.38, MAYOREO: 87.07, DISTRIBUIDOR: 85.34 },
      },
    ],
  },
  {
    sku: "CR1A2RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 AMARILLO 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR1G1BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1G1BEI",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 1 CINTA DE BAJO  BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1G1BT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA SUP. BOLSA TRASERAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 13.79, "MEDIO MAYOREO": 12.93, MAYOREO: 12.07, DISTRIBUIDOR: 11.21 },
      },
    ],
  },
  {
    sku: "CR1G1CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 43.1, "MEDIO MAYOREO": 41.38, MAYOREO: 39.66, DISTRIBUIDOR: 37.93 },
      },
    ],
  },
  {
    sku: "CR1G1CPI",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 74.14, "MEDIO MAYOREO": 72.41, MAYOREO: 69.83, DISTRIBUIDOR: 68.1 },
      },
    ],
  },
  {
    sku: "CR1G1E00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA  1 CINTA  TRASERA ALTURA ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.1, "MEDIO MAYOREO": 17.24, MAYOREO: 16.38, DISTRIBUIDOR: 15.52 },
      },
    ],
  },
  {
    sku: "CR1G1ES0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA ESPALDA ALTURA DE SISA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.1, "MEDIO MAYOREO": 17.24, MAYOREO: 16.38, DISTRIBUIDOR: 15.52 },
      },
    ],
  },
  {
    sku: "CR1G1FV0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA  1 CINTA CENTRADO VERTICAL BOLSAS A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR1G1H00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINT HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1G1HFB",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA HORIZONTAL FRENTE PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1G1HSB",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA HORIZONTAL FRENTE PARTE  SUPERIOR  BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1G1IB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 14.66, "MEDIO MAYOREO": 13.79, MAYOREO: 12.93, DISTRIBUIDOR: 12.07 },
      },
    ],
  },
  {
    sku: "CR1G1M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1G1MCP",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO EN MANGAS/CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 74.14, "MEDIO MAYOREO": 70.69, MAYOREO: 67.24, DISTRIBUIDOR: 63.79 },
      },
    ],
  },
  {
    sku: "CR1G1MEP",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO MANGAS/2 CINTAS ESPALDA/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 89.66, "MEDIO MAYOREO": 87.93, MAYOREO: 85.34, DISTRIBUIDOR: 83.62 },
      },
    ],
  },
  {
    sku: "CR1G1MI0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 52.59, MAYOREO: 50.86, DISTRIBUIDOR: 50.0 },
      },
    ],
  },
  {
    sku: "CR1G1MM0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA 1 ARO MANGAS,MUÑECAS,RODILLAS /1 CINT CUELLO/FRENTE PARTE  SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR1G1MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 65.52, "MEDIO MAYOREO": 62.07, MAYOREO: 58.62, DISTRIBUIDOR: 55.17 },
      },
    ],
  },
  {
    sku: "CR1G1MPI",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 112.93,
          DISTRIBUIDOR: 108.62,
        },
      },
    ],
  },
  {
    sku: "CR1G1P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 34.48, "MEDIO MAYOREO": 32.76, MAYOREO: 31.03, DISTRIBUIDOR: 29.31 },
      },
    ],
  },
  {
    sku: "CR1G1PI0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 68.97, "MEDIO MAYOREO": 64.66, MAYOREO: 62.07, DISTRIBUIDOR: 58.62 },
      },
    ],
  },
  {
    sku: "CR1G1PÑ0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO EN PUÑOS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 23.28, "MEDIO MAYOREO": 21.55, MAYOREO: 20.69, DISTRIBUIDOR: 19.83 },
      },
    ],
  },
  {
    sku: "CR1G1RA0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO RODILLA 30 CM HACIA ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1G1RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1G1SB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA PARTE SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 13.79, "MEDIO MAYOREO": 12.93, MAYOREO: 12.07, DISTRIBUIDOR: 11.21 },
      },
    ],
  },
  {
    sku: "CR1G1T00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA HORIZONTAL TRASERA ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.1, "MEDIO MAYOREO": 17.24, MAYOREO: 16.38, DISTRIBUIDOR: 15.52 },
      },
    ],
  },
  {
    sku: "CR1G1VF0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA FORMA VERTICAL FRENTE AL INICIO DE LA BOLSA Y ESPALDA HASTA ALT FINAL DE BOLS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR1G1VFI",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 IGNIFUGA GRIS PLATA FORMA VERTICAL FRENTE AL INICIO DE BOLSA Y ESPALDA HASTA ALT FINAL B",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 78.45, MAYOREO: 75.86, DISTRIBUIDOR: 74.14 },
      },
    ],
  },
  {
    sku: "CR1G1XE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 43.1, "MEDIO MAYOREO": 41.38, MAYOREO: 39.66, DISTRIBUIDOR: 37.93 },
      },
    ],
  },
  {
    sku: "CR1G1XEI",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 88.79, "MEDIO MAYOREO": 85.34, MAYOREO: 80.17, DISTRIBUIDOR: 76.72 },
      },
    ],
  },
  {
    sku: "CR1G2BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1G2CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 AROS CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 82.76, MAYOREO: 79.31, DISTRIBUIDOR: 75.86 },
      },
    ],
  },
  {
    sku: "CR1G2E00",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA 2 CINTAS ESPALDA( PRIMERA CINTA BATA HACIA ABAJO 20 CM,SEPARACION DE 10 CM)",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 34.48, "MEDIO MAYOREO": 32.76, MAYOREO: 31.03, DISTRIBUIDOR: 29.31 },
      },
    ],
  },
  {
    sku: "CR1G2EM0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 CINTAS ESPALDA/1 CINTA VERTICAL MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR1G2HB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CINTA VERTICAL CENTRADO  BOLSAS DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 43.1, "MEDIO MAYOREO": 41.38, MAYOREO: 39.66, DISTRIBUIDOR: 37.93 },
      },
    ],
  },
  {
    sku: "CR1G2HV0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CINTA ESPALDA 2 LINEAS  HORIZONTAL Y VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 66.38, MAYOREO: 63.79, DISTRIBUIDOR: 62.07 },
      },
    ],
  },
  {
    sku: "CR1G2M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR1G2MI0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 108.62, "MEDIO MAYOREO": 105.17, MAYOREO: 101.72, DISTRIBUIDOR: 100.0 },
      },
    ],
  },
  {
    sku: "CR1G2MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 AROS MANGAS /2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 131.03,
          "MEDIO MAYOREO": 124.14,
          MAYOREO: 117.24,
          DISTRIBUIDOR: 110.34,
        },
      },
    ],
  },
  {
    sku: "CR1G2MPI",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 2 AROS MANGAS /2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 246.55,
          "MEDIO MAYOREO": 234.48,
          MAYOREO: 225.86,
          DISTRIBUIDOR: 217.24,
        },
      },
    ],
  },
  {
    sku: "CR1G2P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 68.97, "MEDIO MAYOREO": 65.52, MAYOREO: 62.07, DISTRIBUIDOR: 58.62 },
      },
    ],
  },
  {
    sku: "CR1G2PI0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 IGNIFUGA GRIS PLATA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 137.93,
          "MEDIO MAYOREO": 129.31,
          MAYOREO: 124.14,
          DISTRIBUIDOR: 117.24,
        },
      },
    ],
  },
  {
    sku: "CR1G2RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 52.59, MAYOREO: 50.86, DISTRIBUIDOR: 50.0 },
      },
    ],
  },
  {
    sku: "CR1GBL00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA BOLSAS LATERALES",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1GBP00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA BRAZO /CONTORNO ALTURA COSTURA PECHO 1 CM ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 66.38, MAYOREO: 63.79, DISTRIBUIDOR: 62.07 },
      },
    ],
  },
  {
    sku: "CR1GBS00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA BATA  ESPALDA SUPERIOR COSTURA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1GC000",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CUELLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 14.66, "MEDIO MAYOREO": 13.79, MAYOREO: 12.93, DISTRIBUIDOR: 12.07 },
      },
    ],
  },
  {
    sku: "CR1GCF00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CUELLO Y FRENTE VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR1GCMFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA  1 CINT CUELLO,MUÑECAS,FRENTE Y 2 CINT ESPALDA /1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 109.48,
          "MEDIO MAYOREO": 107.76,
          MAYOREO: 103.45,
          DISTRIBUIDOR: 101.72,
        },
      },
    ],
  },
  {
    sku: "CR1GDHB0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA 1 CINTA VERTICAL CENTRADO  BOLSA DERECHO DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 23.28, "MEDIO MAYOREO": 21.55, MAYOREO: 20.69, DISTRIBUIDOR: 19.83 },
      },
    ],
  },
  {
    sku: "CR1GDIF0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA  VERTICAL FRENTE DER. CONSECUTIVO E IZQ. SIN SELLAR BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 38.79, "MEDIO MAYOREO": 37.07, MAYOREO: 36.21, DISTRIBUIDOR: 35.34 },
      },
    ],
  },
  {
    sku: "CR1GDP00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO PIERNA DERECHA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR1GEV00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CINTA VERTICAL ESPALDA 10 CM",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 7.76, "MEDIO MAYOREO": 6.9, MAYOREO: 6.03, DISTRIBUIDOR: 5.17 },
      },
    ],
  },
  {
    sku: "CR1GFEB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CINTA VERTICAL FRENTE Y TRASERA ALTURA BATA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 19.83, "MEDIO MAYOREO": 18.97, MAYOREO: 18.1, DISTRIBUIDOR: 17.24 },
      },
    ],
  },
  {
    sku: "CR1GHA00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINT ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1GHFD0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 CINTA HORIZONTAL FRENTE DERECHO PARTE SUPR BOL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1GHP00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CINTA HORIZONTAL FRENTE ALTURA INICIO DE ALETILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1GIB00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA CENTRADO VERTICAL BOLSA IZQ A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR1GIP00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO PIERNA IZQUIERDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR1GPD00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA  2 AROS ENTRE RODILLA Y TOBILLO DERECHO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1GRFE0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 GRIS PLATA 1 ARO EN MANGAS/1ARO RODILLA/HORIZONTAL FRENTE SUP. BOL/ESPALDA VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 106.03, "MEDIO MAYOREO": 100.86, MAYOREO: 95.69, DISTRIBUIDOR: 90.52 },
      },
    ],
  },
  {
    sku: "CR1GTB00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 1 ARO ANTEBRAZO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 31.03, "MEDIO MAYOREO": 29.31, MAYOREO: 27.59, DISTRIBUIDOR: 25.86 },
      },
    ],
  },
  {
    sku: "CR1GVCH0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA VERTICAL CENTRADO BOLSAS A HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.1, "MEDIO MAYOREO": 17.24, MAYOREO: 16.38, DISTRIBUIDOR: 15.52 },
      },
    ],
  },
  {
    sku: "CR1GVE00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA VERTICAL ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 37.07, "MEDIO MAYOREO": 36.21, MAYOREO: 35.34, DISTRIBUIDOR: 34.48 },
      },
    ],
  },
  {
    sku: "CR1GVFB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA 2 VERTICAL FRENTE SIN SELLAR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 52.59, "MEDIO MAYOREO": 50.86, MAYOREO: 48.28, DISTRIBUIDOR: 45.69 },
      },
    ],
  },
  {
    sku: "CR1GVFE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA VERTICAL FRENTE Y ESPALDA CENTRADO BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 81.03, "MEDIO MAYOREO": 79.31, MAYOREO: 77.59, DISTRIBUIDOR: 75.0 },
      },
    ],
  },
  {
    sku: "CR1GXE00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 GRIS PLATA FORMA X ESPALDA A PARTIR ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 35.34, "MEDIO MAYOREO": 34.48, MAYOREO: 32.76, DISTRIBUIDOR: 31.9 },
      },
    ],
  },
  {
    sku: "CR1N1BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR1N1CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR1N1HSB",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 CINTA HORIZONTAL FRENTE PARTE  SUPERIOR  BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR1N1IB0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR1N1M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR1N1MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 84.48, MAYOREO: 81.03, DISTRIBUIDOR: 78.45 },
      },
    ],
  },
  {
    sku: "CR1N1P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR1N1RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR1N1VF0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 1 NARANJA FORMA VERTICAL  FRENTE AL INICIO DE LA BOLSA Y ESPALDA HASTA LA ALT FINAL BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 60.34, MAYOREO: 56.9, DISTRIBUIDOR: 54.31 },
      },
    ],
  },
  {
    sku: "CR1N1XE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 63.79, MAYOREO: 60.34, DISTRIBUIDOR: 56.03 },
      },
    ],
  },
  {
    sku: "CR1N2BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR1N2CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 AROS EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR1N2M00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR1N2MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 AROS MANGAS/2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 172.41, "MEDIO MAYOREO": 168.97, MAYOREO: 162.07, DISTRIBUIDOR: 156.9 },
      },
    ],
  },
  {
    sku: "CR1N2P00",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 91.38, MAYOREO: 87.07, DISTRIBUIDOR: 85.34 },
      },
    ],
  },
  {
    sku: "CR1N2RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 1 NARANJA 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2AG1BE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2AG1BT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA SUP. BOLSA TRASERAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR2AG1CP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR2AG1E0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINTA TRASERA ALTURA ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2AG1ES",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA ESPALDA ALTURA DE SISA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2AG1FV",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINTA CENTRADO VERTICAL BOLSAS A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2AG1H0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINT HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2AG1HF",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA HORIZONTAL FRENTE PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2AG1IB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2AG1M0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2AG1MM",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA 1 ARO MANGAS,MUÑECAS,RODILLAS /1 CINT CUELLO/FRENTE PARTE  SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 166.38,
          "MEDIO MAYOREO": 162.93,
          MAYOREO: 157.76,
          DISTRIBUIDOR: 154.31,
        },
      },
    ],
  },
  {
    sku: "CR2AG1MP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 84.48, MAYOREO: 81.03, DISTRIBUIDOR: 78.45 },
      },
    ],
  },
  {
    sku: "CR2AG1P0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR2AG1PÑ",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO EN PUÑOS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2AG1RA",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO RODILLA 30 CM HACIA ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2AG1RT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2AG1SB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA PARTE SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2AG1T0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA  CINTA HORIZONTAL TRASERA ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2AG1VF",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA FORMA VERTICAL FRENTE AL INICIO DE LA BOLSA Y ESPALDA HASTA ALT FIN BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 60.34, MAYOREO: 56.9, DISTRIBUIDOR: 54.31 },
      },
    ],
  },
  {
    sku: "CR2AG1XE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 63.79, MAYOREO: 60.34, DISTRIBUIDOR: 56.03 },
      },
    ],
  },
  {
    sku: "CR2AG2BE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA PLATA 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2AG2CP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 AROS EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR2AG2E0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA 2 CINTAS ESPALDA( PRIMER  CINTA BATA HACIA ABAJO 20 CM,SEP DE 10 CM)",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 45.69, "MEDIO MAYOREO": 44.83, MAYOREO: 43.1, DISTRIBUIDOR: 41.38 },
      },
    ],
  },
  {
    sku: "CR2AG2EM",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 CINTAS ESPALDA/1 CINTA VERTICAL MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 66.38, "MEDIO MAYOREO": 65.52, MAYOREO: 62.93, DISTRIBUIDOR: 61.21 },
      },
    ],
  },
  {
    sku: "CR2AG2HB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA VERTICAL CENTRADO  BOLSAS DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 57.76, "MEDIO MAYOREO": 56.9, MAYOREO: 53.45, DISTRIBUIDOR: 52.59 },
      },
    ],
  },
  {
    sku: "CR2AG2HV",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA ESPALDA 2 LINEAS  HORIZONTAL Y VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 100.0, "MEDIO MAYOREO": 97.41, MAYOREO: 93.97, DISTRIBUIDOR: 91.38 },
      },
    ],
  },
  {
    sku: "CR2AG2M0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2AG2MP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 AROS MANGAS/2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 172.41, "MEDIO MAYOREO": 168.97, MAYOREO: 162.07, DISTRIBUIDOR: 156.9 },
      },
    ],
  },
  {
    sku: "CR2AG2P0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 91.38, MAYOREO: 87.93, DISTRIBUIDOR: 84.48 },
      },
    ],
  },
  {
    sku: "CR2AG2PI",
    clase: "CINTAS",
    descripcion: "CINT REF 2 IGNIFUGA AMARILLO/PLATA (ESPECIAL) 2 AROS PIERNAS",
    tramos: [{ talla: "", precios: { MAYOREO: 275.0 } }],
  },
  {
    sku: "CR2AG2RT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2AGBL0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA BOLSAS LATERALES",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2AGBP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA  BRAZO /CONTORNO ALTURA COSTURA PECHO 1 CM ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2AGBS0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINTA BATA  ESPALDA SUPERIOR COSTURA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2AGC00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CUELLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 19.83, "MEDIO MAYOREO": 18.97, MAYOREO: 18.1, DISTRIBUIDOR: 17.24 },
      },
    ],
  },
  {
    sku: "CR2AGCF0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CUELLO Y FRENTE VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 35.34, "MEDIO MAYOREO": 34.48, MAYOREO: 32.76, DISTRIBUIDOR: 31.9 },
      },
    ],
  },
  {
    sku: "CR2AGDHB",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA 1 CINTA VERTICAL CENTRADO  BOLSA DERECHO DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2AGDIF",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA  VERTICAL FRENTE DER. CONSECUTIVO E IZQ. SIN SELLAR BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 52.59, MAYOREO: 50.86, DISTRIBUIDOR: 50.0 },
      },
    ],
  },
  {
    sku: "CR2AGDP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO PIERNA DERECHA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2AGEV0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA VERTICAL ESPALDA 10 CM",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 8.62, "MEDIO MAYOREO": 7.76, MAYOREO: 6.9, DISTRIBUIDOR: 6.03 },
      },
    ],
  },
  {
    sku: "CR2AGFEB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA VERTICAL FRENTE Y TRASERA ALTURA BATA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 27.59, "MEDIO MAYOREO": 26.72, MAYOREO: 25.86, DISTRIBUIDOR: 25.0 },
      },
    ],
  },
  {
    sku: "CR2AGHA0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINT ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2AGHP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CINTA HORIZONTAL FRENTE ALTURA INICIO DE ALETILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2AGHSB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 CINTA HORIZONTAL FRENTE PARTE  SUPERIOR  BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2AGIB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA CENTRADO VERTICAL BOLSA IZQ A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2AGIP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO PIERNA IZQUIERDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2AGMBI",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 IGNIFUGA AMARILLO/PLATA (ESPECIAL) 1 ARO EN MANGAS/1 CINTA BATA ESPALDA",
    tramos: [{ talla: "", precios: { MAYOREO: 184.0 } }],
  },
  {
    sku: "CR2AGMCP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO EN MANGAS/CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2AGMEP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO MANGAS/2 CINTAS ESPALDA/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 131.03,
          "MEDIO MAYOREO": 127.59,
          MAYOREO: 123.28,
          DISTRIBUIDOR: 120.69,
        },
      },
    ],
  },
  {
    sku: "CR2AGMFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA 1 CINT CUELLO,MUÑECAS,FRENTE Y 2 CINT ESPALDA /1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 158.62, "MEDIO MAYOREO": 155.17, MAYOREO: 150.0, DISTRIBUIDOR: 146.55 },
      },
    ],
  },
  {
    sku: "CR2AGPD0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA  2 AROS ENTRE RODILLA Y TOBILLO DERECHO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2AGRFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 AMARILLO PLATA 1 ARO EN MANGAS/1 ARO RODILLA/HORIZONTAL FRENTE SUP. BOL/ESPALDA VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 139.66, "MEDIO MAYOREO": 137.07, MAYOREO: 131.9, DISTRIBUIDOR: 128.45 },
      },
    ],
  },
  {
    sku: "CR2AGTB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 1 ARO ANTEBRAZO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2AGVCH",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA VERTICAL CENTRADO  BOLSAS A HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 24.14, "MEDIO MAYOREO": 23.28, MAYOREO: 22.41, DISTRIBUIDOR: 21.55 },
      },
    ],
  },
  {
    sku: "CR2AGVE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA VERTICAL ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 56.03, "MEDIO MAYOREO": 55.17, MAYOREO: 51.72, DISTRIBUIDOR: 50.86 },
      },
    ],
  },
  {
    sku: "CR2AGVFB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA 2 VERTICAL FRENTE SIN SELLAR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 62.07, MAYOREO: 60.34, DISTRIBUIDOR: 57.76 },
      },
    ],
  },
  {
    sku: "CR2AGVFE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA VERTICAL FRENTE Y ESPALDA CENTRADO BOLSA",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 112.93,
          DISTRIBUIDOR: 108.62,
        },
      },
    ],
  },
  {
    sku: "CR2AGXE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 AMARILLO PLATA FORMA X ESPALDA A PARTIR ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 55.17, "MEDIO MAYOREO": 52.59, MAYOREO: 50.0, DISTRIBUIDOR: 47.41 },
      },
    ],
  },
  {
    sku: "CR2G1BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2G1BT0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA PLATA SUP. BOLSA TRASERAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR2G1CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR2G1E00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA TRASERA ALTURA ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2G1ES0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA ESPALDA ALTURA DE SISA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2G1FV0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA CENTRADO VERTICAL BOLSAS A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2G1H00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINT HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2G1HFB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA HORIZONTAL FRENTE PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2G1HSB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA HORIZONTAL FRENTE PARTE SUPERIOR  BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2G1IB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2G1M00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2G1MCP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO EN MANGAS/CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2G1MEP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO MANGAS/2 CINTAS ESPALDA/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 131.03,
          "MEDIO MAYOREO": 127.59,
          MAYOREO: 123.28,
          DISTRIBUIDOR: 120.69,
        },
      },
    ],
  },
  {
    sku: "CR2G1MM0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA 1 ARO MANGAS,MUÑECAS,RODILLAS /1 CINT CUELLO/FRENTE PARTE  SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 166.38,
          "MEDIO MAYOREO": 162.93,
          MAYOREO: 157.76,
          DISTRIBUIDOR: 154.31,
        },
      },
    ],
  },
  {
    sku: "CR2G1MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 84.48, MAYOREO: 81.03, DISTRIBUIDOR: 78.45 },
      },
    ],
  },
  {
    sku: "CR2G1P00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR2G1PÑ0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO EN PUÑOS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2G1RA0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO RODILLA 30 CM HACIA ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2G1RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2G1SB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA PARTE SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2G1T00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA  TRASERA ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2G1VF0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA FORMA VERTICAL FRENTE AL INICIO DE LA BOLSA Y ESPALDA HASTA ALT FINAL DE BOLS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 60.34, MAYOREO: 56.9, DISTRIBUIDOR: 54.31 },
      },
    ],
  },
  {
    sku: "CR2G1XE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 63.79, MAYOREO: 60.34, DISTRIBUIDOR: 56.03 },
      },
    ],
  },
  {
    sku: "CR2G2BE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2G2CP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 AROS EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR2G2E00",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA 2 CINTAS ESPALDA( PRIMERA CINTA BATA HACIA ABAJO 20 CM,SEPARACION DE 10 CM)",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 45.69, "MEDIO MAYOREO": 44.83, MAYOREO: 43.1, DISTRIBUIDOR: 41.38 },
      },
    ],
  },
  {
    sku: "CR2G2EM0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 CINTAS ESPALDA/1 CINTA VERTICAL MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 66.38, "MEDIO MAYOREO": 65.52, MAYOREO: 62.93, DISTRIBUIDOR: 61.21 },
      },
    ],
  },
  {
    sku: "CR2G2HB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA VERTICAL CENTRADO  BOLSAS DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 57.76, "MEDIO MAYOREO": 56.9, MAYOREO: 53.45, DISTRIBUIDOR: 52.59 },
      },
    ],
  },
  {
    sku: "CR2G2HV0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA ESPALDA 2 LINEAS  HORIZONTAL Y VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 100.0, "MEDIO MAYOREO": 97.41, MAYOREO: 93.97, DISTRIBUIDOR: 91.38 },
      },
    ],
  },
  {
    sku: "CR2G2M00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2G2MP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 AROS MANGAS/2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 172.41, "MEDIO MAYOREO": 168.97, MAYOREO: 162.07, DISTRIBUIDOR: 156.9 },
      },
    ],
  },
  {
    sku: "CR2G2P00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 91.38, MAYOREO: 87.93, DISTRIBUIDOR: 84.48 },
      },
    ],
  },
  {
    sku: "CR2G2RT0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2GBL00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA BOLSAS LATERALES",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2GBP00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA BRAZO /CONTORNO ALTURA COSTURA PECHO 1 CM ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2GBS00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA BATA  ESPALDA SUPERIOR COSTURA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2GC000",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CUELLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 19.83, "MEDIO MAYOREO": 18.97, MAYOREO: 18.1, DISTRIBUIDOR: 17.24 },
      },
    ],
  },
  {
    sku: "CR2GCF00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CUELLO Y FRENTE VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 35.34, "MEDIO MAYOREO": 34.48, MAYOREO: 32.76, DISTRIBUIDOR: 31.9 },
      },
    ],
  },
  {
    sku: "CR2GCMFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA  1 CINT CUELLO,MUÑECAS,FRENTE Y 2 CINT ESPALDA /1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 158.62, "MEDIO MAYOREO": 155.17, MAYOREO: 150.0, DISTRIBUIDOR: 146.55 },
      },
    ],
  },
  {
    sku: "CR2GDHB0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA 1 CINTA VERTICAL CENTRADO  BOLSA DERECHO DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2GDIF0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA  VERTICAL FRENTE DER. CONSECUTIVO E IZQ. SIN SELLAR BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 52.59, MAYOREO: 50.86, DISTRIBUIDOR: 50.0 },
      },
    ],
  },
  {
    sku: "CR2GDP00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO PIERNA DERECHA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2GEV00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA VERTICAL ESPALDA 10 CM",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 8.62, "MEDIO MAYOREO": 7.76, MAYOREO: 6.9, DISTRIBUIDOR: 6.03 },
      },
    ],
  },
  {
    sku: "CR2GFEB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA VERTICAL FRENTE Y TRASERA ALTURA BATA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 27.59, "MEDIO MAYOREO": 26.72, MAYOREO: 25.86, DISTRIBUIDOR: 25.0 },
      },
    ],
  },
  {
    sku: "CR2GHA00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINT ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2GHFD0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 CINTA HORIZONTAL FRENTE DERECHO PARTE SUPERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2GHP00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CINTA HORIZONTAL FRENTE ALTURA INICIO DE ALETILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2GIB00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA CENTRADO VERTICAL BOLSA IZQ A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2GIP00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO PIERNA IZQUIERDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2GPD00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA  2 AROS ENTRE RODILLA Y TOBILLO DERECHO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2GRFE0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 GRIS PLATA 1 ARO EN MANGAS/1 ARO RODILLA/HORIZONTAL FRENTE SUP. BOL/ESPALDA VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 139.66, "MEDIO MAYOREO": 137.07, MAYOREO: 131.9, DISTRIBUIDOR: 128.45 },
      },
    ],
  },
  {
    sku: "CR2GTB00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA 1 ARO ANTEBRAZO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2GVCH0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA  VERTICAL CENTRADO  BOLSAS A HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 24.14, "MEDIO MAYOREO": 23.28, MAYOREO: 22.41, DISTRIBUIDOR: 21.55 },
      },
    ],
  },
  {
    sku: "CR2GVE00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA VERTICAL ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 56.03, "MEDIO MAYOREO": 55.17, MAYOREO: 51.72, DISTRIBUIDOR: 50.86 },
      },
    ],
  },
  {
    sku: "CR2GVFB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA PLATA 2 VERTICAL FRENTE SIN SELLAR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 62.07, MAYOREO: 60.34, DISTRIBUIDOR: 57.76 },
      },
    ],
  },
  {
    sku: "CR2GVFE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA VERTICAL FRENTE Y ESPALDA CENTRADO BOLSA",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 112.93,
          DISTRIBUIDOR: 108.62,
        },
      },
    ],
  },
  {
    sku: "CR2GXE00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 GRIS PLATA FORMA X ESPALDA A PARTIR ALTURA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 55.17, "MEDIO MAYOREO": 52.59, MAYOREO: 50.0, DISTRIBUIDOR: 47.41 },
      },
    ],
  },
  {
    sku: "CR2NG1BE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINTA DE BAJO BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2NG1BT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA SUP. BOLSA TRASERAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 15.52, "MEDIO MAYOREO": 14.66, MAYOREO: 13.79, DISTRIBUIDOR: 12.93 },
      },
    ],
  },
  {
    sku: "CR2NG1CP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 62.07, "MEDIO MAYOREO": 58.62, MAYOREO: 55.17, DISTRIBUIDOR: 51.72 },
      },
    ],
  },
  {
    sku: "CR2NG1E0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINT TRASERA ALTURA ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2NG1ES",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA ESPALDA ALTURA DE SISA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2NG1FV",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINTA CENTRADO VERTICAL BOLSAS A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2NG1H0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINT HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2NG1HF",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA HORIZONTAL FRENTE PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2NG1IB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2NG1M0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO EN MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2NG1MM",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA 1 ARO MANGAS,MUÑECAS,RODILLAS /1 CINT CUELLO/FRENTE PARTE  SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 166.38,
          "MEDIO MAYOREO": 162.93,
          MAYOREO: 157.76,
          DISTRIBUIDOR: 154.31,
        },
      },
    ],
  },
  {
    sku: "CR2NG1MP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO EN MANGAS/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 86.21, "MEDIO MAYOREO": 84.48, MAYOREO: 81.03, DISTRIBUIDOR: 78.45 },
      },
    ],
  },
  {
    sku: "CR2NG1P0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 46.55, "MEDIO MAYOREO": 45.69, MAYOREO: 43.97, DISTRIBUIDOR: 42.24 },
      },
    ],
  },
  {
    sku: "CR2NG1PÑ",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA/PLATA 1 ARO EN PUÑOS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2NG1RA",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO RODILLA 30 CM HACIA ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2NG1RT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA/PLATA 1 ARO ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2NG1SB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA PARTE SUP. BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 17.24, "MEDIO MAYOREO": 16.38, MAYOREO: 15.52, DISTRIBUIDOR: 14.66 },
      },
    ],
  },
  {
    sku: "CR2NG1T0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA  CINTA HORIZONTAL TRASERA ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 25.86, "MEDIO MAYOREO": 25.0, MAYOREO: 24.14, DISTRIBUIDOR: 23.28 },
      },
    ],
  },
  {
    sku: "CR2NG1VF",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA FORMA VERTICAL FRENTE AL INICIO DE LA BOLSA Y ESPALDA HASTA  ALT FINAL BOL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 60.34, MAYOREO: 56.9, DISTRIBUIDOR: 54.31 },
      },
    ],
  },
  {
    sku: "CR2NG1XE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA FORMA X ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 67.24, "MEDIO MAYOREO": 63.79, MAYOREO: 60.34, DISTRIBUIDOR: 56.03 },
      },
    ],
  },
  {
    sku: "CR2NG2BE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA PLATA 2 CINTAS BATA ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 40.52, "MEDIO MAYOREO": 39.66, MAYOREO: 37.93, DISTRIBUIDOR: 37.07 },
      },
    ],
  },
  {
    sku: "CR2NG2CP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 AROS EN CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 124.14,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 110.34,
          DISTRIBUIDOR: 103.45,
        },
      },
    ],
  },
  {
    sku: "CR2NG2E0",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA 2 CINTAS ESPALDA( PRIMER  CINTA BATA HACIA ABAJO 20 CM,SEP DE 10 CM)",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 45.69, "MEDIO MAYOREO": 44.83, MAYOREO: 43.1, DISTRIBUIDOR: 41.38 },
      },
    ],
  },
  {
    sku: "CR2NG2EM",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 CINTAS ESPALDA/1 CINTA VERTICAL MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 66.38, "MEDIO MAYOREO": 65.52, MAYOREO: 62.93, DISTRIBUIDOR: 61.21 },
      },
    ],
  },
  {
    sku: "CR2NG2HB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA VERTICAL CENTRADO  BOLSAS DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 57.76, "MEDIO MAYOREO": 56.9, MAYOREO: 53.45, DISTRIBUIDOR: 52.59 },
      },
    ],
  },
  {
    sku: "CR2NG2HV",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA ESPALDA 2 LINEAS  HORIZONTAL Y VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 100.0, "MEDIO MAYOREO": 97.41, MAYOREO: 93.97, DISTRIBUIDOR: 91.38 },
      },
    ],
  },
  {
    sku: "CR2NG2M0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 AROS MANGAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2NG2MP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 AROS MANGAS/2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 172.41, "MEDIO MAYOREO": 168.97, MAYOREO: 162.07, DISTRIBUIDOR: 156.9 },
      },
    ],
  },
  {
    sku: "CR2NG2P0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 AROS PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 93.1, "MEDIO MAYOREO": 91.38, MAYOREO: 87.07, DISTRIBUIDOR: 85.34 },
      },
    ],
  },
  {
    sku: "CR2NG2RT",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 AROS ENTRE RODILLA Y TOBILLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 79.31, "MEDIO MAYOREO": 77.59, MAYOREO: 74.14, DISTRIBUIDOR: 72.41 },
      },
    ],
  },
  {
    sku: "CR2NGBL0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA BOLSAS LATERALES",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2NGBP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA  BRAZO /CONTORNO ALTURA COSTURA PECHO 1 CM ABAJO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2NGBS0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINTA BATA  ESPALDA SUPERIOR COSTURA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2NGC00",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CUELLO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 19.83, "MEDIO MAYOREO": 18.97, MAYOREO: 18.1, DISTRIBUIDOR: 17.24 },
      },
    ],
  },
  {
    sku: "CR2NGCF0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CUELLO Y FRENTE VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 35.34, "MEDIO MAYOREO": 34.48, MAYOREO: 32.76, DISTRIBUIDOR: 31.9 },
      },
    ],
  },
  {
    sku: "CR2NGDHB",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA 1 CINTA VERTICAL CENTRADO  BOLSA DERECHO DE HOMBRO A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 32.76, "MEDIO MAYOREO": 31.03, MAYOREO: 29.31, DISTRIBUIDOR: 27.59 },
      },
    ],
  },
  {
    sku: "CR2NGDIF",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA  VERTICAL FRENTE DER. CONSECUTIVO E IZQ. SIN SELLAR BOLSA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 54.31, "MEDIO MAYOREO": 52.59, MAYOREO: 50.86, DISTRIBUIDOR: 50.0 },
      },
    ],
  },
  {
    sku: "CR2NGDP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO PIERNA DERECHA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2NGEV0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA VERTICAL  ESPALDA 10 CM",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 8.62, "MEDIO MAYOREO": 7.76, MAYOREO: 6.9, DISTRIBUIDOR: 6.03 },
      },
    ],
  },
  {
    sku: "CR2NGFEB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA VERTICAL FRENTE Y TRASERA ALTURA BATA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 27.59, "MEDIO MAYOREO": 26.72, MAYOREO: 25.86, DISTRIBUIDOR: 25.0 },
      },
    ],
  },
  {
    sku: "CR2NGHA0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINT ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2NGHFD",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINTA HORIZONTAL FRENTE DERECHO PARTE SUPERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 18.97, "MEDIO MAYOREO": 18.1, MAYOREO: 17.24, DISTRIBUIDOR: 16.38 },
      },
    ],
  },
  {
    sku: "CR2NGHP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CINTA HORIZONTAL FRENTE ALTURA INICIO DE ALETILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2NGHSB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 CINTA HORIZONTAL FRENTE PARTE SUPERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 29.31, "MEDIO MAYOREO": 28.45, MAYOREO: 27.59, DISTRIBUIDOR: 26.72 },
      },
    ],
  },
  {
    sku: "CR2NGIB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA CENTRADO VERTICAL BOLSA IZQ A BASTILLA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 21.55, "MEDIO MAYOREO": 20.69, MAYOREO: 19.83, DISTRIBUIDOR: 18.97 },
      },
    ],
  },
  {
    sku: "CR2NGIP0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO PIERNA IZQUIERDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 28.45, "MEDIO MAYOREO": 26.72, MAYOREO: 24.14, DISTRIBUIDOR: 22.41 },
      },
    ],
  },
  {
    sku: "CR2NGMCP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO EN MANGAS/CONTORNO ABDOMEN",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 95.69, "MEDIO MAYOREO": 93.97, MAYOREO: 89.66, DISTRIBUIDOR: 87.93 },
      },
    ],
  },
  {
    sku: "CR2NGMEP",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO MANGAS/2 CINTAS ESPALDA/1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 131.03,
          "MEDIO MAYOREO": 127.59,
          MAYOREO: 123.28,
          DISTRIBUIDOR: 120.69,
        },
      },
    ],
  },
  {
    sku: "CR2NGMFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA 1 CINT CUELLO,MUÑECAS,FRENTE Y 2 CINT ESPALDA /1 ARO PIERNAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 158.62, "MEDIO MAYOREO": 155.17, MAYOREO: 150.0, DISTRIBUIDOR: 146.55 },
      },
    ],
  },
  {
    sku: "CR2NGPD0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA  2 AROS ENTRE RODILLA Y TOBILLO DERECHO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2NGRFE",
    clase: "CINTAS",
    descripcion:
      "CINT REF 2 NARANJA PLATA 1 ARO EN MANGAS/1 ARO RODILLA/HORIZONTAL FRENTE SUP. BOL/ESPALDA VERTICAL",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 139.66, "MEDIO MAYOREO": 137.07, MAYOREO: 131.9, DISTRIBUIDOR: 128.45 },
      },
    ],
  },
  {
    sku: "CR2NGTB0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 1 ARO ANTEBRAZO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 39.66, "MEDIO MAYOREO": 38.79, MAYOREO: 37.07, DISTRIBUIDOR: 36.21 },
      },
    ],
  },
  {
    sku: "CR2NGVCH",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA VERTICAL CENTRADO  BOLSAS A HOMBRO",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 24.14, "MEDIO MAYOREO": 23.28, MAYOREO: 22.41, DISTRIBUIDOR: 21.55 },
      },
    ],
  },
  {
    sku: "CR2NGVE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA  VERTICAL ESPALDA",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 56.03, "MEDIO MAYOREO": 55.17, MAYOREO: 51.72, DISTRIBUIDOR: 50.86 },
      },
    ],
  },
  {
    sku: "CR2NGVFB",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA 2 VERTICAL FRENTE SIN SELLAR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 63.79, "MEDIO MAYOREO": 62.07, MAYOREO: 60.34, DISTRIBUIDOR: 57.76 },
      },
    ],
  },
  {
    sku: "CR2NGVFE",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA  VERTICAL FRENTE Y ESPALDA CENTRADO BOLSA",
    tramos: [
      {
        talla: "",
        precios: {
          MENUDEO: 123.28,
          "MEDIO MAYOREO": 117.24,
          MAYOREO: 112.93,
          DISTRIBUIDOR: 108.62,
        },
      },
    ],
  },
  {
    sku: "CR2NGXE0",
    clase: "CINTAS",
    descripcion: "CINT REF 2 NARANJA PLATA FORMA X ESPALDA A PARTIR ALTURA  PARTE INFERIOR BOLSAS",
    tramos: [
      {
        talla: "",
        precios: { MENUDEO: 55.17, "MEDIO MAYOREO": 52.59, MAYOREO: 50.0, DISTRIBUIDOR: 47.41 },
      },
    ],
  },
];

export const CLASES = [
  "PT_ACCESOR",
  "PT_BATA",
  "PT_BERMUDA",
  "PT_BLUSA",
  "PT_CALZADO",
  "PT_CAMISA",
  "PT_CHAMARR",
  "PT_GORRA",
  "PT_HOSPITA",
  "PT_OVEROL",
  "PT_PANTALN",
  "PT_PLAYERA",
  "PT_RESTAUR",
] as const;

const ORDEN_TALLA: Record<string, number> = {
  XS: 1,
  "0S": 2,
  CH: 3,
  S: 3,
  "0M": 4,
  M: 4,
  "0L": 5,
  L: 5,
  XL: 6,
  "2L": 7,
  "2XL": 7,
  "3L": 8,
  "3XL": 8,
  "4L": 9,
  UN: 0,
};

export function ordenTalla(t: string): number {
  const k = (t || "").trim().toUpperCase();
  if (k in ORDEN_TALLA) return ORDEN_TALLA[k]!;
  const n = /^(\d{2,3})$/.exec(k);
  return n ? 100 + Number(n[1]) : 50;
}

/** Precio de un artículo para una talla y una lista. Devuelve el tramo que
 * cubre esa talla: el primero cuyo tope la alcanza, y si la talla es más
 * grande que todos los tramos, el último. `null` cuando ese artículo no se
 * vende en esa lista. */
export function precioDe(a: Articulo, talla: string, lista: Lista): number | null {
  if (a.tramos.length === 0) return null;
  const o = ordenTalla(talla);
  const tramo = a.tramos.find((t) => ordenTalla(t.talla) >= o) ?? a.tramos[a.tramos.length - 1]!;
  return tramo.precios[lista] ?? null;
}

/** Tallas que el artículo cotiza, expandidas del catálogo real de tallas. */
export function tallasDe(a: Articulo): string[] {
  return a.tramos.map((t) => t.talla).filter(Boolean);
}

/** Rango de precio de un artículo en una lista, para pintar "desde–hasta". */
export function rangoDe(a: Articulo, lista: Lista): { min: number; max: number } | null {
  const vs = a.tramos.map((t) => t.precios[lista]).filter((v): v is number => v != null);
  if (vs.length === 0) return null;
  return { min: Math.min(...vs), max: Math.max(...vs) };
}

const porSku = new Map<string, Articulo>(
  [...PRODUCTOS, ...SERVICIOS, ...CINTAS].map((a) => [a.sku, a]),
);
export const articuloPorSku = (sku: string): Articulo | null => porSku.get(sku) ?? null;

/** Digitalización real del ERP: LG012A para bordado, LG013A para impreso. */
export function cargoDigitalizacion(lista: Lista, impreso = false): number {
  const a = porSku.get(impreso ? "LG013A" : "LG012A");
  return (a && precioDe(a, "UN", lista)) ?? 137.93;
}

export const formatoMXN = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

/* Nombres viejos del ERP que ya no coinciden con la lista oficial. El CSV de
 * pedidos los escribe truncados a diez caracteres; el Excel oficial los trae
 * completos. Sin esta traduccion, una lista con nombre viejo deja TODAS las
 * prendas sin precio y el catalogo aparece vacio. */
const ALIAS: Record<string, Lista> = {
  DISTRIBUID: "DISTRIBUIDOR",
  "MED MAYORE": "MEDIO MAYOREO",
  "MEDIO MAYORE": "MEDIO MAYOREO",
  "FL DISTRIBUID": "FL DISTRIBUIDOR",
  /* El ID real del ERP es `FLDISTRIBU`, sin espacio (`spu_PedidoPartida_Sel.sql:94`,
   * `spu_ListaPrecio_Lkp.sql:13`). Faltaba, y caía EN SILENCIO a MENUDEO
   * (v41, mapa-erp.md R2). */
  FLDISTRIBU: "FL DISTRIBUIDOR",
  APROMOCIÓN: "APROMOCION",
};

/** El ID de 10 caracteres con que el ERP nombra cada lista (`IV00108.PRCLEVEL`).
 *  Al mandar el pedido al NT hay que escribir ESTE, no el nombre del Excel: el
 *  SP compara literal (`ListaPrecios = 'DISTRIBUID'`, `spu_Pedidos_Ins_Upd.sql`). */
export const ID_DE_LISTA_EN_ERP: Record<Lista, string> = {
  MENUDEO: "MENUDEO",
  "MEDIO MAYOREO": "MED MAYORE",
  MAYOREO: "MAYOREO",
  DISTRIBUIDOR: "DISTRIBUID",
  "FL DISTRIBUIDOR": "FLDISTRIBU",
  PLATINO: "PLATINO",
  APROMOCION: "APROMOCION",
};

/** Devuelve una lista valida siempre. Ante un nombre desconocido cae a
 * MENUDEO, que es la lista de venta mostrador y existe para todo el
 * catalogo, en vez de dejar la pantalla sin nada. */
export function listaValida(x: string | null | undefined): Lista {
  if (!x) return "MENUDEO";
  const t = x.trim().toUpperCase();
  if ((LISTAS as readonly string[]).includes(t)) return t as Lista;
  return ALIAS[t] ?? "MENUDEO";
}
