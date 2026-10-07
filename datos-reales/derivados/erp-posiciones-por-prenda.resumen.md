# Posiciones de bordado por prenda: resumen

Fuente: `erp-posiciones-por-prenda.json` (2026-10-07), generado por `exportar-posiciones-por-prenda.mjs` desde la base viva (solo SELECT). Estado REAL. SP: spu_RegionesPrendaPosic_Sel (rama bordado, @pIdTipoLogo <> 2,3,8; @pGirado = 3; @pBordado3D = 0); Spu_Tipos_Productos_Pedidos_Grd; Spu_VistasClase_Lkp (@pGirado = 3).

**Conteo:** 120 tipos de prenda, 4307 posiciones colocadas en vista/región + 30 sin vista = 4337 activas de bordado (Estatus = 1, sin impreso 05 ni vinil 09). 41272 filas de medida (889 series distintas). 799 SKU padre. Tela en 78 de 120 tipos.

## Regiones de espalda por tipo (regiones de espalda con al menos una posición)

- **PT_ACCESOR · ACCESORIOS**
  - 24 Chaleco Rescatista: **1** — Bajo de la Bata Espalda
  - 72 Mascada: **0**
  - 73 Chaleco de Malla: **0**
  - 110 Servilleta: **0**
- **PT_BATA · BATA**
  - 20 Nibco: **1** — Cuello Espalda
  - 21 Maquiladora: **1** — Cuello Espalda
  - 22 Laboratorio: **1** — Cuello Espalda
- **PT_BERMUDA · BERMUDA**
  - 65 Bermuda: **0**
- **PT_BLUSA · BLUSA**
  - 1 Casual: **0**
  - 2 Ejecutiva: **0**
  - 3 Línea de oro: **0**
  - 82 Pescador: **0**
  - 102 Pescador Fortlauder Manga Larga: **1** — Espalda
  - 103 Pescador Fortlauder Manga Corta: **1** — Espalda
  - 117 Fortlauder King Ranch ML: **1** — Espalda
- **PT_CAMISA · CAMISA**
  - 13 Casual: **2** — Cuello espalda, Bajo de la Bata Espalda · varía por talla: 28=2 30=2 32=2 34=2 36=2 38=2 40=2 42=2 44=2 46=2 48=2 50=2 52=2 54=2 56=1 58=1 60=1
  - 14 Ejecutiva: **2** — Cuello espalda, Bajo de la Bata Espalda
  - 15 Caribe: **2** — Cuello espalda, Bajo de la Bata Espalda
  - 16 Industrial: **2** — Cuello espalda, Bajo de la Bata Espalda · varía por talla: 28=2 30=2 32=2 34=2 36=2 38=2 40=2 42=2 44=2 46=2 48=2 50=2 52=2 54=1 56=1 58=1 60=1
  - 17 Mezclilla: **2** — Cuello espalda, Bajo de la Bata Espalda
  - 18 Vigilancia: **2** — Cuello espalda, Bajo de la Bata Espalda
  - 19 Pescador: **2** — Bajo de la Bata Espalda, Cuello espalda · varía por talla: 28=2 30=2 32=2 33=1 34=2 36=2 38=2 40=2 42=2 44=2 46=2 48=2 50=2 52=2 54=1 56=1 58=1 60=1
  - 81 Guayabera: **2** — Cuello espalda, Bajo de la Bata Espalda · varía por talla: XS=1 CH=2 0M=2 0L=2 XL=2 2L=2 3L=1 4L=1
  - 93 Linea de Oro: **1** — Cuello espalda
  - 98 Pescador Fortlauder ML: **2** — Bajo de la Bata Espalda, Cuello espalda · varía por talla: 0S=2 XS=2 CH=2 0M=2 0L=2 XL=2 2L=2 3L=2 4L=1
  - 99 Pescador Fortlauder MC: **2** — Cuello espalda, Bajo de la Bata Espalda
  - 111 Pescador Fortlauder King Ranch ML: **2** — Bajo de la Bata Espalda, Cuello espalda · varía por talla: 0S=2 XS=2 CH=2 0M=2 0L=2 XL=2 2L=2 3L=2 4L=2 5L=1
- **PT_CHAMARR · CHAMARRA**
  - 23 Chaleco Plastificado: **3** — Cuello espalda, Bajo de la Bata Espalda, Inferior Espalda
  - 25 Chamarra Plastificado: **3** — Cuello espalda, Inferior Espalda, Bajo de la Bata Espalda · varía por talla: XS=3 CH=3 0M=3 0L=3 XL=3 2L=3 3L=3 4L=3 0S=1
  - 26 Chamarra Plastificado con Cinta: **1** — Bajo de la Bata Espalda
  - 32 Mezclilla: **1** — Bajo de la Bata Espalda
  - 33 Polar Combinada: **1** — Espalda
  - 34 Rompevientos: **0**
  - 35 Sudadera: **1** — Bajo de la Bata Espalda
  - 36 Cazadora: **1** — Bajo de la Bata Espalda
  - 38 Chamarra Capitoneada con Gorro: **1** — Bajo de la Bata Espalda
  - 80 Chaleco Plastificado Dama (mujer): **1** — Bajo de la Bata Espalda
  - 92 Gabardina: **0**
  - 94 Polar: **1** — Espalda
  - 96 Chamarra Alta Visibilidad: **0**
  - 104 Rain Shield: **1** — Espalda
  - 105 Rompevientos con Gorro: **1** — Espalda
  - 120 Chaleco Rain: **0**
- **PT_CONCEPT · PIN**
  - 85 Pin: **0**
- **PT_GORRA · GORRA**
  - 27 Foamy con Malla: **1** — Espalda
  - 28 Polo con Malla: **1** — Espalda
  - 29 Polo: **1** — Espalda
  - 30 Pescador: **1** — Espalda
  - 47 Safari: **2** — Espalda, Espalda Visera
  - 100 Sombrero Tipo Safari: **2** — Espalda Visera, Espalda
  - 106 Fort Lauder: **0**
  - 116 Sport: **1** — Espalda
- **PT_HOSPITA · HOSPITAL**
  - 8 Quirurgico Basico Caballero (hombre): **0**
  - 10 Quirurgico Venus: **0**
  - 11 Quirurgico Cosmo: **0**
  - 31 Cubreboca: **0**
  - 37 Bata Larga Para Doctor: **2** — Bajo de la Bata Espalda, Cuello espalda
  - 40 Bata Corta Dama (mujer): **2** — Cuello espalda, Bajo de la Bata Espalda · varía por talla: 28=1 29=1 30=2 31=1 32=2 33=1 34=2 36=2 38=2 40=2 42=2 44=2 46=2 48=1 50=1 52=1
  - 63 Pantalon Quirúrgico: **0**
  - 64 Pantalon Enfermera: **0**
  - 76 Quirurgico Jogger: **0**
  - 86 Quirurgico Basico Dama (mujer): **0**
  - 87 Bata Larga Para Doctora: **0**
  - 95 Bata Corta Caballero (hombre): **2** — Cuello espalda, Bajo de la Bata Espalda
  - 107 Quirurgico FOUR-WAY Cab: **1** — Espalda
  - 108 Quirurgico FOUR-WAY Dama (mujer): **1** — Espalda
  - 114 Quirurgico Performance Dama (mujer): **1** — Espalda
  - 115 Quirurgico Performance Cab: **1** — Espalda
- **PT_OVEROL · OVEROL**
  - 9 Overol: **5** — Cuello espalda, Pierna Izquierda Espalda, Arriba Bolsa Izquierda Espalda, Arriba Bolsa Derecha Espalda, Bolsa Derecha Espalda · varía por talla: 34=5 36=5 38=5 40=5 42=5 44=5 46=5 48=5 50=5 52=5 54=1
- **PT_PANTALN · PANTALON**
  - 52 Bolsa Lateral: **0**
  - 55 Casual Stretch Dama (mujer): **0**
  - 56 Mezclilla Stretch Dama (mujer): **0**
  - 57 Mezclilla Dama (mujer): **1** — Pretina Espalda Derecho
  - 58 Mezclilla Caballero (hombre): **1** — Pretina Espalda Derecho
  - 59 Casual Dama (mujer): **0**
  - 60 Industrial Dama (mujer): **0**
  - 61 Casual Caballero (hombre): **0**
  - 62 Industrial Caballero (hombre): **0**
- **PT_PLAYERA · PLAYERA**
  - 4 Dry Action Dama (mujer): **3** — Cuello Espalda, Bata Espalda, Bajo de la Bata Espalda · varía por talla: CH=3 0M=3 0L=3 XL=3 2L=3 XS=3 3L=2 4L=2 0S=2
  - 5 Polo Dama (mujer): **3** — Cuello Espalda, Bata Espalda, Bajo de la Bata Espalda · varía por talla: CH=3 0M=3 0L=3 XL=3 2L=3 3L=2 4L=2 XS=2 0S=2
  - 6 Dry Action Caballero (hombre): **3** — Cuello Espalda, Bata Espalda, Bajo de la Bata Espalda · varía por talla: CH=3 0M=3 0L=3 XL=3 2L=3 XS=3 3L=3 4L=3 0S=2
  - 7 Polo Caballero (hombre): **3** — Cuello Espalda, Bata Espalda, Bajo de la Bata Espalda · varía por talla: CH=3 0M=3 0L=3 XL=3 2L=3 XS=2 3L=2 4L=2 0S=2
  - 39 Cuello Redondo: **1** — Bajo de la Bata Espalda
  - 83 Polo Prime Caballero (hombre): **1** — Cuello Espalda
  - 84 Polo Prime Dama (mujer): **1** — Cuello Espalda
  - 91 Polo Manga Larga: **0**
  - 97 Cuello Redondo Manga Larga: **0**
  - 118 Polo Fort Lauder Caballero (hombre): **0**
  - 119 Polo Fort Lauder Dama (mujer): **0**
- **PT_RESTAUR · RESTAURANTE**
  - 12 Bata Camarista: **1** — Bajo de la Bata Espalda
  - 41 Mandil Doble: **0**
  - 42 Mandil Chicago: **0**
  - 43 Mandil Combinado: **0**
  - 44 Mandil Deluxe: **0**
  - 45 Mandil Cuello V: **0**
  - 46 Filipina Basica: **1** — Bajo de la Bata Espalda
  - 48 Mandil Cocinero: **0**
  - 49 Mandil Pechera: **0**
  - 50 Mandil Reversible: **0**
  - 51 Mandil Vintage: **0**
  - 53 Filipina Air: **1** — Inferior Espalda
  - 54 Filipina Cool: **0**
  - 66 Casaca: **0**
  - 67 Pantalon Camarista: **0**
  - 68 Pantalon Chef: **0**
  - 69 Turbante: **2** — Espalda Arriba, Espalda Abajo
  - 70 Gorro Chef Alforzado: **0**
  - 71 Gorro Chef Oriental: **0**
  - 74 Filipina Ultra Light: **2** — Espalda Abajo, Bajo de la Bata Espalda · varía por talla: XS=2 CH=2 0M=2 0L=2 XL=2 2L=2 3L=1 4L=1 0S=1
  - 75 Filipina Mahi: **1** — Espalda
  - 77 Filipina Paris Dama (mujer): **1** — Bajo de la Bata Espalda
  - 78 Filipina Basica Dama (mujer): **1** — Bajo de la Bata Espalda
  - 79 Filipina Lady: **0**
  - 88 Chaleco Mesero: **1** — Espalda
  - 89 Filipina Manga Corta: **1** — Bajo de la Bata Espalda
  - 90 Mandil Tipo Mesero: **0**
  - 101 Filipina Paris Caballero (hombre): **0**
  - 109 Gorro con Visera: **1** — Espalda
  - 112 Mandil Regio: **0**
  - 113 Mandil Texano: **0**

Distribución: 54 tipos con 0, 41 tipos con 1, 18 tipos con 2, 6 tipos con 3, 1 tipos con 5.

## Tipos sin espalda

1 Casual (PT_BLUSA); 2 Ejecutiva (PT_BLUSA); 3 Línea de oro (PT_BLUSA); 8 Quirurgico Basico Caballero (PT_HOSPITA); 10 Quirurgico Venus (PT_HOSPITA); 11 Quirurgico Cosmo (PT_HOSPITA); 31 Cubreboca (PT_HOSPITA); 34 Rompevientos (PT_CHAMARR); 41 Mandil Doble (PT_RESTAUR); 42 Mandil Chicago (PT_RESTAUR); 43 Mandil Combinado (PT_RESTAUR); 44 Mandil Deluxe (PT_RESTAUR); 45 Mandil Cuello V (PT_RESTAUR); 48 Mandil Cocinero (PT_RESTAUR); 49 Mandil Pechera (PT_RESTAUR); 50 Mandil Reversible (PT_RESTAUR); 51 Mandil Vintage (PT_RESTAUR); 52 Bolsa Lateral (PT_PANTALN); 54 Filipina Cool (PT_RESTAUR); 55 Casual Stretch Dama (PT_PANTALN); 56 Mezclilla Stretch Dama (PT_PANTALN); 59 Casual Dama (PT_PANTALN); 60 Industrial Dama (PT_PANTALN); 61 Casual Caballero (PT_PANTALN); 62 Industrial Caballero (PT_PANTALN); 63 Pantalon Quirúrgico (PT_HOSPITA); 64 Pantalon Enfermera (PT_HOSPITA); 65 Bermuda (PT_BERMUDA); 66 Casaca (PT_RESTAUR); 67 Pantalon Camarista (PT_RESTAUR); 68 Pantalon Chef (PT_RESTAUR); 70 Gorro Chef Alforzado (PT_RESTAUR); 71 Gorro Chef Oriental (PT_RESTAUR); 72 Mascada (PT_ACCESOR); 73 Chaleco de Malla (PT_ACCESOR); 76 Quirurgico Jogger (PT_HOSPITA); 79 Filipina Lady (PT_RESTAUR); 82 Pescador (PT_BLUSA); 85 Pin (PT_CONCEPT); 86 Quirurgico Basico Dama (PT_HOSPITA); 87 Bata Larga Para Doctora (PT_HOSPITA); 90 Mandil Tipo Mesero (PT_RESTAUR); 91 Polo Manga Larga (PT_PLAYERA); 92 Gabardina (PT_CHAMARR); 96 Chamarra Alta Visibilidad (PT_CHAMARR); 97 Cuello Redondo Manga Larga (PT_PLAYERA); 101 Filipina Paris Caballero (PT_RESTAUR); 106 Fort Lauder (PT_GORRA); 110 Servilleta (PT_ACCESOR); 112 Mandil Regio (PT_RESTAUR); 113 Mandil Texano (PT_RESTAUR); 118 Polo Fort Lauder Caballero (PT_PLAYERA); 119 Polo Fort Lauder Dama (PT_PLAYERA); 120 Chaleco Rain (PT_CHAMARR).

## La misma posición en CH y en 0L

- Tipo 1 Casual (PT_BLUSA), Manga Izquierda, `08011Y` «LOGO MANGA IZQUIERDA»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).
- Tipo 4 Dry Action Dama (PT_PLAYERA), Manga Izquierda, `0801EU` «BORDADO LOGO MANGA IZQUIERDA»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).
- Tipo 8 Quirurgico Basico Caballero (PT_HOSPITA), Manga Derecha, `0801J4` «BORDAR LOGOTIPO MANGA DERECHA AL COSTADO IZQUIERDO»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).
- Tipo 14 Ejecutiva (PT_CAMISA), Bata, `0803R1` «PARTE INFERIOR DE LA BATA A 1CM DE LA COSTURA»: CH 23/6.5/ → 0L 26/6.5/ (ancho/alto/diámetro, cm; mide por anchoAlto).
- Tipo 21 Maquiladora (PT_BATA), Manga Izquierda, `0801QV` «LOGOTIPO MANGA  IZQ ARRIBA»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).
- Tipo 25 Chamarra Plastificado (PT_CHAMARR), Manga Izquierda, `08016W` «LOGOTIPO BORDADO MANGA IZQUIERDA A 3 CM DE LA COSTURA DEL HOMBRO HACIA ABAJO»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).
- Tipo 46 Filipina Basica (PT_RESTAUR), Manga Izquierda, `080785` «TEXTO EN MANGA IZQUIERDA ARRIBA DE LA BOLSA»: CH //8.5 → 0L //11 (ancho/alto/diámetro, cm; mide por diametro).

De 2259 posiciones con CH y 0L, 289 cambian de medida entre esas dos tallas.

## ¿La talla manda?

- Datos: 3573 de 4307 posiciones no traen fila para alguna talla que sí tienen otras posiciones del mismo tipo (p. ej. tipo 1 pos 65 `0801FA` sin 0S,5L,6L; tipo 1 pos 71 `0803FH` sin 0S,5L,6L; tipo 1 pos 110 `0803Q5` sin 0S,5L,6L; tipo 1 pos 152 `0801WL` sin 0S,5L,6L).
- Código del NT: `ManualMedidasEditor.cs:2824` busca la medida con `IdTipoPrenda` + `Talla1 == talla`; si no la encuentra (líneas 2851-2853) sólo la anota en `tallasNoEnc`, y el aviso «no se encuentran registradas en la posición» está **comentado** (2857-2861). `UscImagenPrendaPosicion.cs:317` sólo quita la posición del menú cuando la medida **excede**. Conclusión: una talla sin fila **no prohíbe** la posición en el NT; deja la medida sin validar. En el archivo, talla ausente = medida desconocida, no posición prohibida.
- Lo que sí decide: la posición existe para el tipo (pvuPosicionPrenda.Estatus = 1) y la medida del logo no excede la de esa talla.

## Talla vacía ('')

- 2197 filas, todas de la posición 4914 (PT_CHAMARR tipo 104 Rain Shield, `0806CU` «BORDAR TEXTO LADO IZQUIERDO A 0.5CM…»), Orden 14-26, Ancho/Alto/Diámetro nulos, una sola carga del 2025-10-30 15:02. Esa misma posición tiene además 9 tallas reales, también sin medida. Es basura de captura (inserción repetida), no una talla: se excluye.

## Género, tela, existencia

- Género: de pvuTiposPrenda.Descripcion: DAMA -> mujer, CABALLERO -> hombre, UNISEX -> unisex; si no lo dice, cadena vacía (hueco declarado, no se adivina). Resultado: {"sinDato":94,"mujer":16,"hombre":10}. 94 tipos no lo dicen en su descripción: hueco declarado.
- Tela: tela.porSku[skuPadre] = [[claveTela, nombreTela, articulosConEsaTela]] de viTelasArticulo (consumo de tela por artículo terminado); varias telas por SKU = variantes de color o forros. Sin artículos -> tela.pendiente con motivo. 42 tipos quedan con `tela.pendiente`.
- Existencia: NO se congela aquí. En existencia vs cotizar se decide en vivo por artículo y sucursal con spu_ConsultaArticulo (existencia > 0 -> en existencia; si no, cotizar). Lado plataforma: Prenda.cotizable/motivoSinPrecio en src/lib/catalogo-oficial.ts.
