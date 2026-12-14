/* Procedencia de los datos de negocio · la regla dura de v31.
 *
 * Ningún dato de negocio puede existir en esta plataforma sin que conste de
 * dónde salió. Este módulo es el censo en código de lo que el
 * datos-reales/REGISTRO-DE-DATOS.md dice en prosa, para que la app corriendo
 * pueda contestar "¿qué tan demo sigo siendo?" con un número verdadero y no con
 * una impresión.
 *
 * Si agregas o quitas un dato de negocio, se actualiza aquí Y en el registro.
 * Si las dos cuentas dejan de coincidir, una de las dos está mintiendo.
 */

export type Estado = "REAL" | "PENDIENTE" | "DEMO";

export type DatoDeNegocio = {
  dato: string;
  donde: string;
  estado: Estado;
  /** Documento y fecha. Obligatorio en REAL, vacío en los otros dos. */
  fuente: string;
  /** Qué no se puede dar por terminado mientras siga así. */
  bloquea: string;
};

export const CENSO: readonly DatoDeNegocio[] = [
  // ── REAL ────────────────────────────────────────────────────────────────
  {
    /* Dato de PRESENTACIÓN, no de negocio ni del ERP: dónde se dibuja cada
     * posición sobre la foto de su familia. Qué posición se elige sigue
     * saliendo del ERP (replicar-por-equivalencia.ts). */
    dato: "Calibración visual del dibujo por familia (gorra, camisa, blusa, bata)",
    donde: "src/lib/calibracion-de-dibujo.ts",
    estado: "REAL",
    fuente:
      "Medida sobre las fotos public/prendas/GOCS*-frente/-espalda.webp, 2026-10-15 · " +
      "camisa CACSML0B5501C/CAISML0A3810C, blusa BLCSML0B5501D/BLCSML0A2245D, " +
      "bata BAISTC0A3810U/BAISMC0C4210U (frente, espalda, lados) · " +
      "no viene del ERP · evals/datos/reglas-calibracion-por-familia.ts",
    bloquea: "",
  },
  {
    /* Dato de presentación: cuánto bajan bolsa / bajo la bolsa / inferior
     * desde «Arriba de la bolsa» en la fila «Pecho …» (sustituye los +6/+12/+26
     * a ojo de 090125d). */
    dato: "Sub-posiciones del pecho: bajada de bolsa, bajo la bolsa e inferior",
    donde: "src/lib/mapa-de-posiciones.ts (BAJADA_DEL_PECHO)",
    estado: "REAL",
    fuente:
      "Diferencias de los puntos medidos en src/lib/calibracion-de-dibujo.ts sobre " +
      "public/prendas/CACSML0B5501C, CAISML0A3810C, BLCSML0B5501D y BLCSML0A2245D " +
      "(-frente.webp), 2026-10-15: bolsa +14, bajo la bolsa +28, inferior +50 · " +
      "no viene del ERP · evals/datos/reglas-punto-de-la-posicion.ts",
    bloquea: "",
  },
  {
    /* Mismo dato de presentación, otras familias con foto. */
    dato: "Calibración visual del dibujo por familia (chamarra, overol, chaleco, filipina, playera)",
    donde: "src/lib/calibracion-de-dibujo.ts",
    estado: "REAL",
    fuente:
      "Medida sobre public/prendas/CHIS*/SUCS702J4801U, OVISMLCA6810C/OVIMLRCA2711C y " +
      "CLISRG0J64*, FICB000L2802U/FICSAIRB55M2U y PLCS*-frente/-espalda.webp, 2026-10-15 · " +
      "no viene del ERP · " +
      "evals/datos/reglas-calibracion-por-familia.ts",
    bloquea:
      "Pantalón y mandil sin foto propia en public/prendas/: no se pueden calibrar por la imagen",
  },
  {
    /* Mismo dato de presentación: familia hospital y regla única de mangas. */
    dato: "Calibración visual del dibujo por familia (hospital: bata y juego quirúrgico; mangas y puños)",
    donde: "src/lib/calibracion-de-dibujo.ts",
    estado: "REAL",
    fuente:
      "Medida sobre public/prendas/JQHSCBAB5510C y JQCSDCPB5546D (frente, espalda, lados), " +
      "laterales CHISCAZI6510U/OVISMLCA6810C/FICSAIRB55M2U, 2026-10-15 · " +
      "no viene del ERP · evals/datos/reglas-calibracion-por-familia.ts",
    bloquea:
      "Hospital sin calibrar: pantalón del juego (sin foto), puños de la bata médica (bata blanca), " +
      "regiones 31, 162, 200, 668, 379–381, 812, 813, 854, 855 (claves que dicen sitios distintos)",
  },
  {
    dato: "Catálogo de prendas",
    donde: "src/lib/datos-reales.ts",
    estado: "REAL",
    fuente: "Lista de Precios OFICIAL · MASTER §2",
    bloquea: "",
  },
  {
    dato: "Precio por lista × SKU × talla",
    donde: "src/lib/precios.ts",
    estado: "REAL",
    fuente: "Excel oficial · MASTER §2.3",
    bloquea: "",
  },
  {
    dato: "Las 7 listas de precios",
    donde: "src/lib/precios.ts",
    estado: "REAL",
    fuente: "ERP · MASTER §1.3",
    bloquea: "",
  },
  {
    dato: "Corrida de tallas por modelo",
    donde: "src/lib/catalogo-oficial.ts",
    estado: "REAL",
    fuente: "SKUs del ERP · MASTER §3",
    bloquea: "",
  },
  {
    dato: "Reglas de posición de bordado (131, CSV de PRUEBA 1)",
    donde: "datos-reales/catalogo-bordado/",
    estado: "REAL",
    fuente: "ERP · MASTER §3.1",
    bloquea: "Solo Polo Caballero; el ajuste ya usa el volcado completo (matriz-posiciones.json)",
  },
  {
    dato: "Tamaños y precios de logotipo (39)",
    donde: "derivados/tamanos-logotipos-precios.json",
    estado: "REAL",
    fuente: "ERP · MASTER §3.2",
    bloquea: "Solo lista MENUDEO",
  },
  {
    dato: "Índice de logotipos (26 859)",
    donde: "src/server/logotipos/indice.server.ts",
    estado: "REAL",
    fuente: "Sucursal Norte · MASTER §3.3",
    bloquea: "",
  },
  {
    dato: "Arte publicado de logotipos (5 085)",
    donde: "indices-logos/norte.json",
    estado: "REAL",
    fuente: "Azure · MASTER §3.3",
    bloquea: "21 774 logotipos sin arte",
  },
  {
    /* El índice es REAL y completo en NOMBRES: no se perdió ni un cliente al
     * sacar el RFC del repositorio el 2026-09-23. Lo que sí se perdió son las
     * claves de 2 847 de ellos, porque en el ERP su clave ES su RFC (o su
     * teléfono, que también se vacía desde el 2026-09-27); eso va abajo como
     * PENDIENTE, no disimulado aquí. Vive SOLO en el servidor: la pantalla
     * pregunta por `buscarClientesDelERP` y recibe ≤ 20 filas. */
    dato: "Índice de clientes (4 329 nombres, 1 482 con clave)",
    donde: "src/server/clientes/indice.server.ts · scripts/generar-clientes.mjs",
    estado: "REAL",
    fuente: "Volcado logos_norte del ERP · 2026-09-09 (el Excel vive fuera del repo)",
    bloquea:
      "2 847 clientes vienen sin clave: en el ERP su clave era su RFC o su teléfono, " +
      "y ninguno de los dos se guarda en el repositorio",
  },
  {
    dato: "Las 102 sucursales",
    donde: "src/lib/datos-reales.ts",
    estado: "REAL",
    fuente: "ERP · MASTER §1.1",
    bloquea: "",
  },
  {
    dato: "Condiciones de pago (14)",
    donde: "src/lib/datos-reales.ts",
    estado: "REAL",
    fuente: "ERP · MASTER §1.4",
    bloquea: "",
  },
  {
    dato: "Estatus del ciclo de pedido (27)",
    donde: "datos-reales/erp/",
    estado: "REAL",
    fuente: "ERP · MASTER §1.2",
    bloquea: "",
  },
  {
    dato: "Cargo de digitalización",
    donde: "src/lib/precios.ts",
    estado: "REAL",
    fuente: "SKU LG012A/LG013A, Excel oficial",
    bloquea: "No confirmado que sea el de mostrador",
  },
  {
    dato: "Matriz variante = técnica × tamaño (7 × 4, asimétrica)",
    donde: "src/lib/variantes-logo.ts",
    estado: "REAL",
    fuente: "SKUsPosicionesTamanosLogos.xlsx · MASTER §3.2",
    bloquea: "Hay combinaciones que existen y la lista de precios no cotiza",
  },
  {
    dato: "Catálogos SAT (régimen, uso de CFDI)",
    donde: "src/lib/sat.ts",
    estado: "REAL",
    fuente: "Catálogos oficiales del SAT vigentes",
    bloquea: "Subconjunto de mostrador",
  },
  {
    dato: "Talla caballero S = 36",
    donde: "datos-reales/negocio/tallas-equivalencias.json",
    estado: "REAL",
    fuente: "proceso-02, 2026-09-11",
    bloquea: "El resto de la tabla es PENDIENTE",
  },
  {
    dato: "Posición más común = lado izquierdo",
    donde: "src/lib/bordado.ts",
    estado: "REAL",
    fuente: "proceso-01, 2026-09-11",
    bloquea: "",
  },
  {
    dato: "Umbral de anticipo $3,000",
    donde: "src/lib/anticipo.ts",
    estado: "REAL",
    fuente: "proceso-01 + proceso-02, 2026-09-11",
    bloquea: "No hay paso de pago donde aplicarla",
  },

  // ── PENDIENTE ───────────────────────────────────────────────────────────
  {
    /* NO ESTABA EN EL CENSO, Y ES EL QUE MAS CARO SALE.
     *
     * Las dos TASAS son REAL y estan medidas (1 783 185 renglones al 16 % y
     * 264 070 al 8 %). Lo que no tiene fuente es el REPARTO: `MASTER §8 #3`
     * declara que el mapa oficial sucursal → tasa no existe y que la lista de
     * `SUCURSALES_FRONTERA` se infirio del nombre de la ciudad.
     *
     * Cotejada contra las 102 sucursales reales, la inferencia mete a `CABOS`
     * (Los Cabos, BCS — no es franja fronteriza) y a `FORTLAUDER` (Florida —
     * no causa IVA mexicano), y nombra dos claves que ni siquiera existen.
     * Ver `src/lib/iva-frontera.ts`, que lo marca sin cambiar ninguna tasa. */
    dato: "Mapa oficial de sucursal → tasa de IVA (el reparto, no las tasas)",
    donde: "src/lib/datos-reales.ts (SUCURSALES_FRONTERA) · marcado en src/lib/iva-frontera.ts",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "13 sucursales facturan al 8 % por inferencia geográfica, sin confirmar",
  },
  {
    dato: "Equivalencia de tallas (dama, unisex, resto)",
    donde: "negocio/tallas-equivalencias.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "Captura de talla de caballero",
  },
  {
    dato: "Lista completa de posiciones",
    donde: "negocio/posiciones-bordado.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "El paso 3 ofrece 5 encuadres sin fuente",
  },
  {
    dato: "Lista completa de técnicas y qué habilitan",
    donde: "negocio/tecnicas.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R15 no se puede aplicar de verdad",
  },
  {
    dato: "Tamaños de logotipo como los nombra la sucursal",
    donde: "negocio/tamanos-logotipo.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "La sucursal habló de 2 (chico/grande) y el catálogo trae 4",
  },
  {
    dato: "Catálogo de hilos IRIS: 301 claves y nombres",
    donde: "datos-reales/negocio/colores-hilo.json",
    estado: "REAL",
    fuente: "Carta de color física IRIS de UNITAM · Diego, 2026-09-15",
    bloquea: "",
  },
  {
    dato: "Valor de color (RGB), nombre en español y cve_color de 113 hilos IRIS",
    donde: "datos-reales/negocio/colores-hilo.json",
    estado: "REAL",
    fuente: "pvcatcolor · volcado del ERP 2026-10-02 (npm run datos:importar)",
    bloquea: "9 RGB sospechosos fuera del emparejamiento automático (criterioRgbSospechoso)",
  },
  {
    dato: "cve_color y RGB del ERP de los otros 188 hilos de la carta",
    donde: "datos-reales/negocio/colores-hilo.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "Pendiente #19 (parcial) — no están en pvcatcolor; no se emparejan solos y su alta al NT sale pendiente (sin cve_color)",
  },
  {
    dato: "ESTIMADO: RGB de 188 hilos (185 pedibles) estimado por Pantone o nombre (orden de Diego 2026-10-07), se confirma en el NT",
    donde: "datos-reales/negocio/colores-hilo.json (colorEstimado) · estimar-color-hilo.mjs",
    estado: "DEMO",
    fuente: "",
    bloquea:
      "Solo para ver el hilo: AVISO_COLOR_ESTIMADO en pantalla y fuera del emparejamiento automático; el color real lo confirma el NT",
  },
  {
    dato: "Catálogo de colores de hilo",
    donde: "negocio/colores-hilo.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "No se puede elegir hilo; R8 y R19 imposibles",
  },
  {
    dato: "Precio de la digitalización de mostrador",
    donde: "negocio/servicios.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "Se usa el del Excel",
  },
  {
    dato: "Si dos tamaños del mismo logo son dos digitalizaciones",
    donde: "negocio/servicios.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R25 queda a medias",
  },
  {
    dato: "Catálogo de plazos de entrega por sucursal",
    donde: "negocio/fechas-entrega.json (esquema del ERP)",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R9: la fecha se captura a mano porque no hay plazos que proponer",
  },
  {
    dato: "Existencia en almacén / tienda / traspaso",
    donde:
      "src/lib/existencia.ts (regla lista) · datos-reales/negocio/existencias.json (recipiente vacío)",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R1 y R2: la regla ya muerde, falta el feed de inventario del ERP",
  },
  {
    dato: "Mapa sucursal -> SucLib (puede surtir de piso)",
    donde: "src/lib/existencia.ts · datos-reales/negocio/existencias.json (sucursalesLibres)",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R2: sin esto no se sabe si la sucursal puede tomar de tienda",
  },
  {
    dato: "Prospecto y autorización de logotipo",
    donde: "— no hay concepto",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R6, R7, R21",
  },
  {
    dato: "Si los dias de plazo del ERP son naturales o habiles",
    donde: "negocio/fechas-entrega.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R9: cambia la fecha que se le promete al cliente",
  },
  {
    dato: "Compatibilidad de aplicar estilo",
    donde: "— no hay concepto",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "R22",
  },

  // ── DEMO ────────────────────────────────────────────────────────────────
  {
    dato: "Factores de escala del bordado",
    donde: "src/lib/bordado.ts:27-36",
    estado: "DEMO",
    fuente: "",
    bloquea: "De ellos depende de qué tamaño se ve el bordado",
  },
  {
    dato: "Tamaños de bordado (chico/mediano/grande)",
    donde: "src/lib/bordado.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "El ERP trae 4, la sucursal habló de 2",
  },
  {
    dato: "Coordenadas x/y de los 5 encuadres",
    donde: "src/lib/bordado.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "Son aproximaciones visuales, no medidas",
  },
  {
    dato: "Color de hilo por defecto",
    donde: "src/lib/bordado.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "El catálogo real es PENDIENTE",
  },
  {
    dato: "Cargo del pedido Fast $140 (hoy $0, sin artículo en el ERP)",
    donde: "src/lib/bordado.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "Es dinero, y no tiene fuente documentada",
  },
  {
    dato: "Recorte de manga gratis ($0 siempre)",
    donde: "src/lib/calculo.ts",
    estado: "REAL",
    fuente: "Diego, 2026-10-08 · «el corte de manga es gratis, no lleva costo NUNCA»",
    bloquea: "",
  },
  {
    dato: "Expedientes de cliente completos",
    donde: "src/lib/clientes-demo.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "Ya declarados como ficticios",
  },
  {
    dato: "Contacto recordado por tablet",
    donde: "Paso1Cliente.tsx (localStorage)",
    estado: "DEMO",
    fuente: "",
    /* ESTABA VACIO, Y UN DEMO SIN BLOQUEO NO SE PUEDE REVISAR: es justo el
     * renglon que se queda ahi para siempre porque nadie sabe que le falta.
     * Lo encontro `reglas-placeholder-honesto.ts`. */
    bloquea:
      "El contacto sale del localStorage de ESTA tablet, no del cliente del ERP: " +
      "otra tablet no lo ve y un cliente registrado puede traer otro dato distinto",
  },

  // ── v33 · leído del ERP el 2026-09-15 ───────────────────────────────────
  {
    dato: "Medida del logotipo chico: 8 × 7.6 cm",
    donde: "datos-reales/negocio/tamanos-logotipo.json",
    estado: "REAL",
    fuente: "Diego, 2026-09-15 · pvuMedidasLogo",
    bloquea: "",
  },
  {
    dato: "Claves por tamaño de logotipo (LG001A/C/B)",
    donde: "datos-reales/catalogo-bordado/tamanos_logotipos.csv",
    estado: "REAL",
    fuente: "pvcatborimp · Spu_SolLogObtieneTamanoLogo.sql",
    bloquea: "",
  },
  {
    dato: "Los cinco aros (5.5, 8.5, 11, 13, 28 cm)",
    donde: "datos-reales/negocio/limites-bordado.json",
    estado: "REAL",
    fuente: "spu_MedidasAros_Lkp.sql, 2026-09-15",
    bloquea: "",
  },
  {
    dato: "Áreas de medida por tipo de logotipo (impreso y vinil)",
    donde: "datos-reales/negocio/limites-bordado.json",
    estado: "REAL",
    fuente: "spu_MedidasAreas_Lkp.sql, 2026-09-15",
    bloquea: "",
  },
  {
    dato: "Tope de 8 puntos del manual de medidas",
    donde: "datos-reales/negocio/limites-bordado.json",
    estado: "REAL",
    fuente: "Spu_LimitePuntosManualMed_Sel.sql, 2026-09-15",
    bloquea: "",
  },
  {
    dato: "Las seis telas de muestra de bordado dry action",
    donde: "datos-reales/negocio/telas-muestra.json",
    estado: "REAL",
    fuente: "Spu_SolLogObtineTelaMuestra.sql, 2026-09-15",
    bloquea: "",
  },
  {
    dato: "Catálogo completo de telas de muestra (pvuTipoTela, 399, con clase)",
    donde: "datos-reales/negocio/telas-muestra.json",
    estado: "REAL",
    fuente: "pvuTipoTela + IV00101.ITMCLSCD · volcado del ERP 2026-10-02",
    bloquea: "",
  },
  {
    dato: "Regiones del dibujo por prenda con coordenadas (pvuRegionPrenda, 894 en 107 prendas)",
    donde: "datos-reales/derivados/regiones-por-prenda.json, negocio/limites-bordado.json",
    estado: "REAL",
    fuente: "pvuRegionPrenda + pvuVistasTiposPrenda · volcado del ERP 2026-10-02",
    bloquea: "El mapeo ranura → clave de posición del catálogo sigue pendiente (#21)",
  },
  {
    dato: "Catálogo de hilos de prueba para poder desarrollar",
    donde: "src/lib/hilos-demo.ts",
    estado: "DEMO",
    fuente: "",
    bloquea: "Declarado en pantalla y en la ficha impresa; se retira al cargar pvcatcolor",
  },
  {
    dato: "Máximo de bordado por posición y talla (5 897 posiciones, 56 175 combinaciones, 114 tipos)",
    donde: "datos-reales/derivados/matriz-posiciones.json",
    estado: "REAL",
    fuente:
      "pvuPosicionPrenda + pvuPosicionPrendaDetalle + pvuTiposPrendaDetalle · volcado del ERP 2026-10-02, medidas de la base viva 2026-12-14",
    bloquea: "",
  },
  {
    dato: "Posiciones de los tipos 17 Mezclilla, 57 Mezclilla Dama y 60 Industrial Dama (190)",
    donde: "datos-reales/derivados/matriz-posiciones.json → pendientes",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "Pendiente #30 (parcial) — su Id_TipoPrenda no tiene SKU en pvuTiposPrendaDetalle; no se ofrecen",
  },
  {
    dato: "Modo de medida por posición (C_Diametro / V_Diametro)",
    donde: "datos-reales/derivados/matriz-posiciones.json, src/lib/ajuste-logo.ts",
    estado: "REAL",
    fuente: "pvuPosicionPrenda.C_Diametro / V_Diametro · volcado del ERP 2026-10-02",
    bloquea:
      "14 posiciones incoherentes del ERP (13 N con diámetro, 1 S sin él) se declaran en el ajuste, sin corregir",
  },

  // ── Catálogos que el SP exigía · base viva 2026-10-06 ───────────────────
  {
    dato: "Telas de muestra por tipo de logotipo (1 689 pares art × clave, 8 tipos)",
    donde: "datos-reales/derivados/erp-telas-de-muestra.json",
    estado: "REAL",
    fuente: "pvuTipoTela + UNITA..IV00101 como Spu_SolLogObtineTelaMuestra · base viva 2026-10-06",
    bloquea: "El ERP filtra por tipo de logotipo, no por prenda; 3 filas con Cve_tela vacía",
  },
  {
    dato: "Posiciones por tipo de prenda (5 518 activas, 120 tipos)",
    donde: "datos-reales/derivados/erp-posiciones-por-tipo-prenda.json",
    estado: "REAL",
    fuente: "pvuPosicionPrenda (Estatus = 1) + pvcatloxlin · base viva 2026-10-06",
    bloquea: "27 posiciones sin descripción en pvcatloxlin",
  },
  {
    dato: "Plazos de entrega (6) con días por sucursal (537)",
    donde: "datos-reales/derivados/erp-plazos-de-entrega.json",
    estado: "REAL",
    fuente:
      "pvcatfecentrega + pvcatrelsucfecent como spu_PlazoEntregaPedido_Lkp · base viva 2026-10-06",
    bloquea: "",
  },
  {
    dato: "Plazo de entrega por omisión del mostrador",
    donde: "datos-reales/derivados/erp-plazos-de-entrega.json → omisionMostrador",
    estado: "PENDIENTE",
    fuente: "",
    bloquea: "El NT no tiene omisión (EditorPedido.cs:714): la decide Diego",
  },
  {
    dato: "Peso por SKU de los 512 modelos (2 521 SKU con peso)",
    donde: "datos-reales/derivados/erp-peso-por-sku.json",
    estado: "REAL",
    fuente: "UNITA..IV00101.ITEMSHWT (g) como spu_PesoArticulos · base viva 2026-10-06",
    bloquea: "193 modelos sin SKU PT_ en GP y 244 SKU en 0: peso null",
  },
  {
    dato: "Precios de logotipo LG* por lista (244 = 49 SKU × 6 listas)",
    donde: "datos-reales/derivados/erp-precios-logotipo.json",
    estado: "REAL",
    fuente: "UNITA..IV00108 MXP · base viva 2026-10-06",
    bloquea: "",
  },
  {
    dato: "Posiciones de bordado por prenda: 121 tipos, 4 398 posiciones activas, medida por talla (43 286 filas)",
    donde: "datos-reales/derivados/erp-posiciones-por-prenda.json",
    estado: "REAL",
    fuente:
      "spu_RegionesPrendaPosic_Sel (rama bordado) + Spu_VistasClase_Lkp + Spu_Tipos_Productos_Pedidos_Grd: pvuPosicionPrenda, pvuPosicionPrendaDetalle, pvuRegionPrenda, pvcatloxlin · base viva 2026-12-14",
    bloquea:
      "Género sólo en 26 de 120 tipos (el resto, del catálogo). 2 197 filas de talla vacía de la posición 4914 excluidas. Sin medida en una talla no bloquea (como el NT, ManualMedidasEditor.cs:2851-2861)",
  },
  {
    dato: "Textos bordados: 16 letras para prenda con su alto (7–22 mm) y el ancho de cada carácter (1 474 filas); colores de hilo de pvcatcolor",
    donde:
      "datos-reales/derivados/erp-catalogo-letras.json · src/lib/texto-bordado.ts §7 · bridge /textos/letras, /textos/ancho-posicion, /hilos",
    estado: "REAL",
    fuente:
      "spu_pvCatLetras_Lkp + Usp_ObtieneCatLetrasTam (pvcatletras, pvletrasTamanio) · Usp_ObtieneCaracteresTextosPrendas (Ancho ?? Diametro ?? 13 cm, 1 mm entre letras) · base viva 2026-10-06/16 · conocimiento/negocio/textos-bordados.md",
    bloquea: "",
  },
  {
    dato: "Cobro del texto bordado: LG006A $31.90 (1 texto) y LG007A $50.00 (textos 1 y 2) por pieza; FL DISTRIBUIDOR $0",
    donde: "src/lib/texto-bordado.ts cobroDeTexto · PRECIO_TEXTO_FL_DISTRIBUIDOR",
    estado: "REAL",
    fuente:
      "unita..IV00108 vivo 2026-10-16 (FLDISTRIBU = 0; el volcado precios.ts filtra UOMPRICE > 0 y no lo trae) · pvPedKitLog.Texto (UscEstilos.cs:259-330)",
    bloquea:
      "Texto 3: no hay artículo de tres textos; se cobra LG007A por 1 y 2 y el tercero queda SIN PRECIO (HUECO_TEXTO_3) hasta que Sistemas lo confirme. Sin digitalización de texto: ausencia de artículo, no confirmación. PLATINO/APROMOCION sin precio",
  },
  {
    dato: "Tipo de prenda y tela por SKU padre (798 SKU, 689 con tela, 120 tipos)",
    donde: "datos-reales/derivados/erp-tela-por-sku.json",
    estado: "REAL",
    fuente:
      "Recorte de erp-posiciones-por-prenda.json (pvuTiposPrenda + pvuTiposPrendaDetalle + viTelasArticulo) · base viva 2026-10-07",
    bloquea:
      "109 SKU sin tela y los de varias telas sin color que las distinga: «Tela por confirmar». PLCGTPMA44 está en dos tipos (5 y 7): se resuelve con el género",
  },
  {
    dato: "Contrato XML de digitalización y SKU DIGIT* con precios",
    donde: "datos-reales/derivados/erp-digitalizacion.json",
    estado: "REAL",
    fuente: "spu_Pedidos_Ins_Upd:468-495 + PedidosCRUDRepository.cs:425-433 + IV00108 · 2026-10-06",
    bloquea: "",
  },
  {
    dato: "Uso reciente 6 meses: 328 modelos más vendidos y usos de 1 997 posiciones exactas",
    donde: "datos-reales/derivados/uso-reciente-6m.json → src/lib/erp/uso-reciente.ts",
    estado: "REAL",
    fuente:
      "Base viva UNITAM 2026-10-21, ventana 2026-04-21..2026-10-21 sin PRUEBAS: " +
      "SUM(pvpedmod.cantidad) por pvpedmod.clave y COUNT(*) de pvPedKitLog por " +
      "cve_linea+cve_sublinea+cve_posic, unidos a pvpedidos.fechagen por sucursal+serie+folio",
    bloquea:
      "Sólo modelos que son SKU de 13 del catálogo (448 claves del ERP con 918 281 piezas quedan fuera, " +
      "entre ellas pantalones PAIS* agrupados en 10 y DIGITALIZACIO); 24 claves de posición con 49 usos no están en la matriz",
  },
  {
    dato: "Las 3 posiciones más usadas al arrastrar (y «Más» con las demás), por prenda",
    donde:
      "datos-reales/derivados/uso-por-prenda-talla-6m.json + uso-por-prenda-6m.json → src/lib/posiciones-mas-usadas.ts",
    estado: "REAL",
    fuente:
      "Base viva UNITAM 2026-10-26, ventana 2026-04-26..2026-10-26 sin PRUEBAS: COUNT(*) de pvPedKitLog " +
      "por modelo(+talla)/genérico y cve_linea+cve_sublinea+cve_posic (exportar-uso-por-prenda-6m.mjs, " +
      "parametrizable con --meses 24). Respaldo: clase del catálogo → orden del ERP; refuerzo: historial del cliente",
    bloquea:
      "La ventana de 24 meses está pendiente (script listo, sin credenciales del ERP en esta sesión); " +
      "pvPedKitLog.clave no trae talla, así que el nivel talla viene vacío y cae al modelo",
  },

  // ── v34 · recipientes abiertos el 2026-09-23 ────────────────────────────
  {
    /* El archivo SÍ trae los ocho umbrales, y salen de documentación publicada
     * de Wilcom y de guías de digitalizadores: fuente externa real, no
     * inventada. Lo que está PENDIENTE es la confirmación, y por eso `fuente`
     * va vacío: en este censo `fuente` significa fuente de UNITAM. El
     * documento externo de cada umbral vive en el propio archivo, renglón por
     * renglón, con `confirmadoConUnitam: false`. */
    dato: "Umbrales de bordabilidad confirmados con las máquinas de UNITAM",
    donde: "datos-reales/negocio/bordabilidad.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "Los 8 umbrales que advierten hoy (7 mm de letra block, 4 mm en small block, " +
      "1 mm de línea, 1.5 mm de satín, 12.5 mm de puntada, 8 colores, 1 mm² de área) " +
      "son de Wilcom y de guías de digitalizadores, no del área de Bordado de UNITAM: " +
      "advierten, nunca bloquean",
  },
  {
    /* CRITERIO PROPIO, NO DEL ERP. El 2026-10-02 Diego decidió que el logotipo
     * va siempre lo más grande posible dentro del tope de su posición, y que si
     * el origen es de baja resolución se agranda igual y se avisa. El "desde
     * cuánto es baja" no lo dio nadie: se derivó de la línea más fina bordable
     * (1 mm, `bordabilidad.json`, que a su vez es EXTERNO) y de que una foto
     * comprimida pide ~3 px por milímetro. Advierte, nunca bloquea. */
    dato: "Resolución mínima del arte de origen (30 px por cm bordado, ≈ 76 ppp)",
    donde: "src/lib/encajar.ts (PX_POR_CM_MINIMO_DE_ORIGEN)",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "El aviso de «puede verse borroso» al agrandar un logotipo sale de un umbral " +
      "propio, no del área de Bordado de UNITAM: avisa, nunca bloquea",
  },
  {
    dato: "Texto de consentimiento y aviso de trazo biométrico revisados por abogado",
    donde: "datos-reales/negocio/textos-legales.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "La pantalla de firma corre con un texto provisional marcado como no revisado. " +
      "Es la pieza legal de los 6 taps intocables: sin revisión de abogado, la evidencia " +
      "de firma acredita un texto que nadie aprobó",
  },
  {
    dato: "Catálogo de telas por tipo y color (simulador de prenda)",
    donde: "datos-reales/negocio/telas.json",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "No hay simulador de prenda sin él, y telas-muestra.json no lo sustituye: " +
      "son seis playeras de muestra, no un catálogo de telas",
  },
  {
    /* NO ES UN DATO QUE FALTE: ES UN DATO QUE SACAMOS A PROPÓSITO. El RFC de
     * persona física lleva la fecha de nacimiento embebida, así que el
     * 2026-09-23 salieron del repo los 2 770 RFC legibles de `clientes.ts`
     * —2 217 en su propia columna y 553 más escondidos como clave con sufijo,
     * tipo "<RFC> -1"— y los dos `logos_norte.xlsx`. `fuente` va vacío porque aquí `fuente`
     * significa "de dónde lo tomamos", y hoy no lo tomamos de ningún lado.
     * Lo vigila evals/datos/reglas-sin-rfc-en-el-repo.ts. */
    dato: "RFC del cliente y las 2 725 claves que eran un RFC",
    donde: "src/lib/rfc-de-cliente.ts (origen privado, sin conectar)",
    estado: "PENDIENTE",
    fuente: "",
    bloquea:
      "El alta y la facturación piden el RFC a mano, como con un cliente nuevo: " +
      "el autollenado por nombre sigue funcionando, pero no rellena el RFC ni la " +
      "clave de esos 2 725. cliente-alta.ts sigue validando lo que se capture",
  },
];

export const CONTEO: Record<Estado, number> = {
  REAL: CENSO.filter((d) => d.estado === "REAL").length,
  PENDIENTE: CENSO.filter((d) => d.estado === "PENDIENTE").length,
  DEMO: CENSO.filter((d) => d.estado === "DEMO").length,
};

/** Los tres valores que vinieron de las colaboradoras, no del ERP. */
export const DE_LAS_COLABORADORAS = CENSO.filter((d) => d.fuente.includes("proceso-0")).length;
