# v44 · Posición principal por zona (generado)

Generado por `scripts/inventario-principales.ts` con `posicionPrincipal` (`src/lib/posicion-principal.ts`)
sobre los datos reales (`erp-posiciones-por-prenda.json`, rs1 de `spu_RegionesPrendaPosic_Sel`; uso real
`uso-por-prenda-6m.json`). 3887 zonas de prenda (SKU × zona) agrupadas en 646 combinaciones tipo × zona × principal.

- Con marca `EnListado` del ERP: **137**
- Por default (sin marca: la no variante de más uso): **501** — para que Diseño las valide
- Sin principal (la zona no tiene posición de logotipo): **8**

## Para validar por Diseño (principal por default)

| Tipo de prenda (ERP) | Vista | Zona | Posiciones en la zona | Principal | Descripción del ERP | Criterio · desempate | SKUs |
|---|---|---|---:|---|---|---|---:|
| 1 Casual | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 46 |
| 1 Casual | Frente | Cuello derecho | 3 | 0801I8 | Logo lado derecho en pico del cuello | no-variante · uso-de-la-prenda | 5 |
| 1 Casual | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 47 |
| 1 Casual | Frente | Cuello izquierdo | 3 | 0803GS | Logo lado izquierdo en pico del cuello | no-variante · uso-de-la-prenda | 4 |
| 10 Quirurgico Venus | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 6 |
| 10 Quirurgico Venus | Espalda | Espalda | 6 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 3 |
| 10 Quirurgico Venus | Espalda | Espalda | 6 | 08013G | Bordar logo en la espalda centrado | no-variante · uso-de-la-prenda | 3 |
| 10 Quirurgico Venus | Frente | Frente centrado | 1 | 08013F | Bordar logo pecho a 3cm de la costura hacia abajo | no-variante · unica | 6 |
| 10 Quirurgico Venus | Lateral derecho | Manga derecha | 3 | 08013I | Bordar logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 10 Quirurgico Venus | Lateral izquierdo | Manga izquierda | 2 | 08013H | Bordar logo manga izquierdo | no-variante · unica | 6 |
| 10 Quirurgico Venus | Frente | Pecho derecho | 6 | 08013E | Bordar logo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 10 Quirurgico Venus | Frente | Pecho izquierdo | 8 | 08013D | Bordar logo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 100 Sombrero Tipo Safari | Espalda | Espalda | 6 | 0801VF | Logotipo en la capa trasera centrado | no-variante · uso-de-la-prenda | 1 |
| 100 Sombrero Tipo Safari | Frente | Frente centrado | 2 | 0801X2 | Logotipo frente centrado | no-variante · unica | 1 |
| 100 Sombrero Tipo Safari | Frente | Pecho derecho | 2 | 0801J2 | Logotipo lado derecho con el sombrero puesto | no-variante · unica | 1 |
| 100 Sombrero Tipo Safari | Frente | Pecho izquierdo | 2 | 0801C2 | Logotipo lado izquierdo con el sombrero puesto | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Cuello derecho | 1 | 080126 | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Cuello izquierdo | 1 | 08014D | Bordar logotipo cuello lado izquierdo | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Espalda | Espalda | 5 | 0801A1 | Bordar logotipo espalda centrado a 6cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Lateral derecho | Manga derecha | 4 | 080177 | Bordar logotipo manga derecha sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Lateral izquierdo | Manga izquierda | 4 | 0801HB | Bordar logotipo manga izquierda sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Frente | Pecho derecho | 3 | 0801JU | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Pecho izquierdo | 7 | 08034Y | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Espalda | Espalda | 5 | 0801PI | Bordar logotipo espalda centrado a 4cm del cuello hacia abajo sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Lateral derecho | Manga derecha | 3 | 08017C | Bordar logotipo manga derecha 3 cm arriba del boton y centrado al mismo. | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Lateral izquierdo | Manga izquierda | 8 | 0803ZM | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Frente | Pecho derecho | 5 | 0801DA | Bordar logotipo lado derecho centrado a la etiqueta del lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Frente | Pecho izquierdo | 2 | 0801VH | Bordar logotipo frente izquierdo centrado a 1cm de la etiqueta y centrado | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Espalda | Espalda | 4 | 080176 | Bordar logotipo espalda centrado a 4cm del cuello hacia abajo sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 103 Pescador Fortlauder Manga Corta | Lateral derecho | Manga derecha | 1 | 0801VL | Bordar logotipo manga derecha 1cm arriba de la abertura hacia arriba y cetrado en la misma | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Lateral izquierdo | Manga izquierda | 1 | 0801N6 | Bordar logotipo manga izquierda 1 cm arriba de la abertura hacia arriba y centrado en la misma | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Frente | Pecho derecho | 5 | 0801DA | Bordar logotipo lado derecho centrado a la etiqueta del lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 103 Pescador Fortlauder Manga Corta | Frente | Pecho izquierdo | 3 | 08010N | Bordar logotipo frente izquierdo a 1cm de la etiqueta centrado | no-variante · unica | 1 |
| 104 Rain Shield | Frente | Cuello derecho | 1 | 0801VM | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 104 Rain Shield | Frente | Cuello izquierdo | 1 | 08015E | Bordar logotipo en cuello lado izquierdo | no-variante · unica | 1 |
| 104 Rain Shield | Espalda | Espalda | 4 | 0801DR | Bordar logotipo en espalda centrado a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Lateral derecho | Manga derecha | 3 | 08017R | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Lateral izquierdo | Manga izquierda | 3 | 080190 | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Frente | Pecho derecho | 5 | 0801NR | Bordar logotipo lado derecho arriba del cierre de la bolsa centrado | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Frente | Pecho izquierdo | 8 | 0801KS | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 105 Rompevientos con Gorro | Espalda | Espalda | 3 | 0801C0 | Bordar logo tipo en espalda a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 105 Rompevientos con Gorro | Lateral derecho | Manga derecha | 1 | 08016P | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Lateral izquierdo | Manga izquierda | 1 | 0801A4 | Bordar logotipo en manga izquierda | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Frente | Pecho derecho | 2 | 0801XX | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Frente | Pecho izquierdo | 3 | 0801IU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 106 Fort Lauder | Frente | Frente centrado | 2 | 0803MO | Bordar en 2°gajo izquierdo logotipo centrado agarrando la cinta sudor | no-variante · unica | 1 |
| 106 Fort Lauder | Frente | Pecho derecho | 3 | 0803M7 | Bordar logotipo lado derecho | no-variante · uso-general | 1 |
| 106 Fort Lauder | Frente | Pecho izquierdo | 2 | 0803M8 | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 107 Quirurgico FOUR-WAY Cab | Espalda | Espalda | 6 | 0803CR | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 107 Quirurgico FOUR-WAY Cab | Lateral derecho | Manga derecha | 5 | 08031Q | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Lateral izquierdo | Manga izquierda | 3 | 0803UW | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 108 Quirurgico FOUR-WAY Dama | Lateral derecho | Manga derecha | 5 | 08031Q | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Lateral izquierdo | Manga izquierda | 2 | 0803UW | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Pecho derecho | 6 | 08031N | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Pecho izquierdo | 6 | 0803GJ | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 11 Quirurgico Cosmo | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 3 |
| 11 Quirurgico Cosmo | Espalda | Espalda | 6 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 2 |
| 11 Quirurgico Cosmo | Espalda | Espalda | 6 | 0801OX | Espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 11 Quirurgico Cosmo | Lateral derecho | Manga derecha | 3 | 08017I | Bordar logotipo manga derecha | no-variante · uso-general | 3 |
| 11 Quirurgico Cosmo | Lateral izquierdo | Manga izquierda | 4 | 0801QS | Bordar logotipo manga izquierda | no-variante · uso-general | 3 |
| 11 Quirurgico Cosmo | Frente | Pecho derecho | 6 | 0803YX | Bordar logotipo lado derecho frente a 30cm de la pretina hacia abajo | no-variante · uso-general | 2 |
| 11 Quirurgico Cosmo | Frente | Pecho derecho | 6 | 08014R | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 11 Quirurgico Cosmo | Frente | Pecho izquierdo | 7 | 0801V2 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Cuello derecho | 1 | 0801YE | Bordar logotipo cuello derecho | no-variante · unica | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Cuello izquierdo | 1 | 0801XO | Bordar logotipo cuello izquierdo | no-variante · unica | 2 |
| 111 Pescador Fortlauder King Ranch ML | Espalda | Espalda | 10 | 0803KE | Bordar logotipo en la bata centrado selando la solapa | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Lateral derecho | Manga derecha | 2 | 08036X | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Lateral izquierdo | Manga izquierda | 3 | 08031L | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Pecho derecho | 5 | 0803IW | Bordar logotipo frente lado derecho centrado en la bolsa | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Pecho izquierdo | 4 | 080313 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 112 Mandil Regio | Frente | Frente centrado | 3 | 08035U | Bordar logotipo centrado entre la bastilla superior y la bolsa | no-variante · uso-de-la-prenda | 1 |
| 112 Mandil Regio | Frente | Pecho derecho | 1 | 0803BR | Bordar logotipo en la bolsa derecha sellandola | no-variante · unica | 1 |
| 112 Mandil Regio | Frente | Pecho izquierdo | 1 | 080328 | Bordar logotipo en la bolsa izquierda sellandola | no-variante · unica | 1 |
| 113 Mandil Texano | Frente | Frente centrado | 6 | 0803DE | Bordar logotipo en el pecho centrado | no-variante · uso-de-la-prenda | 1 |
| 113 Mandil Texano | Frente | Pecho derecho | 1 | 0803RW | Bordar logotipo bolsa derecha sellandola | no-variante · unica | 1 |
| 113 Mandil Texano | Frente | Pecho izquierdo | 1 | 080352 | Bordar logotipo bolsa izquierda sellandola | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Espalda | Espalda | 6 | 0803IH | Bordar logotipo espalda centrado a 6cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 114 Quirurgico Performance Dama | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 114 Quirurgico Performance Dama | Lateral derecho | Manga derecha | 1 | 0803YV | Bordar logotipó en manga derecha | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Lateral izquierdo | Manga izquierda | 1 | 0803LJ | Bordar logotipó en manga izquierda | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Frente | Pecho derecho | 3 | 0803J0 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 114 Quirurgico Performance Dama | Frente | Pecho izquierdo | 2 | 08036J | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 115 Quirurgico Performance Cab | Espalda | Espalda | 5 | 0803IS | Bordar logotipo centrado en la bata a 1cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 115 Quirurgico Performance Cab | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 115 Quirurgico Performance Cab | Lateral derecho | Manga derecha | 4 | 0803ZE | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 115 Quirurgico Performance Cab | Frente | Pecho derecho | 3 | 08035S | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 115 Quirurgico Performance Cab | Frente | Pecho izquierdo | 2 | 08036H | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 116 Sport | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 117 Fortlauder King Ranch ML | Espalda | Espalda | 3 | 0803DS | Bordar logotipo en la bata centrado sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Lateral derecho | Manga derecha | 2 | 0803OH | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Lateral izquierdo | Manga izquierda | 1 | 0803VX | Bordar logotipo manga izquierda | no-variante · unica | 1 |
| 117 Fortlauder King Ranch ML | Frente | Pecho derecho | 3 | 08038K | Bordar logotipo frente lado derecho centrado arriba de la bolsa | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Frente | Pecho izquierdo | 2 | 0803TE | Bordar logotipo frente lado izquierdo | no-variante · unica | 1 |
| 118 Polo Fort Lauder Caballero | Espalda | Espalda | 2 | 0803H6 | Bordar logotipo centrado en espalda sellando la solapa. | no-variante · uso-de-la-prenda | 2 |
| 118 Polo Fort Lauder Caballero | Lateral derecho | Manga derecha | 1 | 0803UV | Bordar logotipo manga derecha | no-variante · unica | 2 |
| 118 Polo Fort Lauder Caballero | Lateral izquierdo | Manga izquierda | 2 | 0803RR | Bordar logotipo manga izquierda | no-variante · unica | 2 |
| 118 Polo Fort Lauder Caballero | Frente | Pecho derecho | 2 | 0803Y5 | Bordar logotipo frente derecho | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Espalda | Espalda | 1 | 0803KH | Bordar logotipo espalda centrado sellando la solapa | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Lateral derecho | Manga derecha | 1 | 0803IO | Bordar logotipo manga derecha | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Lateral izquierdo | Manga izquierda | 2 | 0803IC | Bordar logotipo manga izquierda | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Frente | Pecho derecho | 1 | 080300 | Bordar logotipo lado derecho | no-variante · unica | 2 |
| 12 Bata Camarista | Frente | Cuello derecho | 1 | 0801NU | Logotipo lado der pico del cuello | no-variante · unica | 11 |
| 12 Bata Camarista | Frente | Cuello izquierdo | 1 | 0801NS | Logotipo lado izq. pico del cuello | no-variante · unica | 11 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801V5 | Camarista: bordar logotipo centrado en la bata. | no-variante · uso-de-la-prenda | 7 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801NT | Bordar logo en espalda a 11 cm de cuello | no-variante · uso-general | 3 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801QZ | Logotipo espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 12 Bata Camarista | Lateral derecho | Manga derecha | 4 | 0801SA | Logotipo manga derecha | no-variante · uso-de-la-prenda | 11 |
| 12 Bata Camarista | Lateral izquierdo | Manga izquierda | 2 | 0801SB | Logotipo manga izquierda | no-variante · unica | 11 |
| 12 Bata Camarista | Frente | Pecho derecho | 5 | 0801ZJ | Logotipo bordado lado derecho | no-variante · uso-de-la-prenda | 11 |
| 12 Bata Camarista | Frente | Pecho izquierdo | 8 | 0801Z3 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 11 |
| 13 Casual | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 38 |
| 13 Casual | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 6 |
| 13 Casual | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 38 |
| 13 Casual | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 6 |
| 14 Ejecutiva | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 20 |
| 14 Ejecutiva | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 23 |
| 14 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 38 |
| 14 Ejecutiva | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 5 |
| 15 Caribe | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 3 |
| 15 Caribe | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 3 |
| 16 Industrial | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 15 |
| 16 Industrial | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 2 |
| 16 Industrial | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 17 |
| 18 Vigilancia | Frente | Cuello derecho | 2 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 1 |
| 18 Vigilancia | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 1 |
| 19 Pescador | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 7 |
| 19 Pescador | Frente | Cuello izquierdo | 3 | 0801FT | Bordar logo cuello izquierdo | no-variante · uso-de-la-prenda | 4 |
| 19 Pescador | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 3 |
| 2 Ejecutiva | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 38 |
| 2 Ejecutiva | Frente | Cuello derecho | 3 | 0801I8 | Logo lado derecho en pico del cuello | no-variante · uso-de-la-prenda | 4 |
| 2 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 34 |
| 2 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803GS | Logo lado izquierdo en pico del cuello | no-variante · uso-de-la-prenda | 8 |
| 20 Nibco | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 5 |
| 20 Nibco | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 5 |
| 20 Nibco | Lateral derecho | Manga derecha | 2 | 0801MQ | Bordara logotipo en manga derecha | no-variante · unica | 5 |
| 20 Nibco | Frente | Pecho derecho | 9 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 5 |
| 20 Nibco | Frente | Pecho izquierdo | 7 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 5 |
| 21 Maquiladora | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 4 |
| 21 Maquiladora | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 4 |
| 21 Maquiladora | Lateral derecho | Manga derecha | 1 | 0801QU | Logotipo manga der arriba | no-variante · unica | 4 |
| 21 Maquiladora | Lateral izquierdo | Manga izquierda | 1 | 0801QV | Logotipo manga izq arriba | no-variante · unica | 4 |
| 21 Maquiladora | Frente | Pecho derecho | 6 | 0801MT | Logotipo lado derecho | no-variante · uso-general | 4 |
| 21 Maquiladora | Frente | Pecho izquierdo | 7 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 22 Laboratorio | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 10 |
| 22 Laboratorio | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 10 |
| 22 Laboratorio | Lateral derecho | Manga derecha | 4 | 0803Y0 | Bordadar logotipo en manga derecha | no-variante · uso-general | 10 |
| 22 Laboratorio | Lateral izquierdo | Manga izquierda | 3 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-general | 10 |
| 22 Laboratorio | Frente | Pecho derecho | 8 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 10 |
| 22 Laboratorio | Frente | Pecho izquierdo | 8 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 10 |
| 23 Chaleco Plastificado | Frente | Cuello derecho | 1 | 0801GZ | Bordar logotipo en cuello lado derecho a 3 cm del cierre | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Frente | Cuello izquierdo | 1 | 0801OO | Bordar logotipo en cuello lado izquierdo a 3 cm del cierre | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Frente | Frente centrado | 1 | 08011C | Bordar logotipo centrado costado derecho en segundo gajo | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Frente | Pecho derecho | 5 | 0803H3 | Bordar logotipo lado derecho lado derecho. | no-variante · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Frente | Pecho derecho | 5 | 0801HY | Bordar logotipo lado derecho bordado centrado en el gajo | no-variante · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Frente | Pecho izquierdo | 12 | 0801KV | Bordar logotipo lado izquierdo centrado en el gajo | no-variante · uso-de-la-prenda | 2 |
| 24 Chaleco Rescatista | Frente | Pecho derecho | 6 | 0801GL | Chaleco rescatista: bordar logo frente der arriba de la cinta. | no-variante · uso-de-la-prenda | 3 |
| 24 Chaleco Rescatista | Frente | Pecho izquierdo | 6 | 0801GK | Chaleco rescatista: bordar log frente izq arriba de la cinta. | no-variante · uso-de-la-prenda | 3 |
| 25 Chamarra Plastificado | Frente | Cuello derecho | 2 | 0801M7 | Bordar logotipo en lado derecho del cuello | no-variante · clave-mas-baja | 1 |
| 25 Chamarra Plastificado | Frente | Cuello izquierdo | 1 | 0803NA | Cham plast: bordar logo en lado izquierdo del cuello (2do gajo). | no-variante · unica | 1 |
| 25 Chamarra Plastificado | Espalda | Espalda | 12 | 0801WH | Bordar logotipo en 2do gajo | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Lateral derecho | Manga derecha | 4 | 0801YH | Bordar logotipo manga derecha a 12 cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Lateral izquierdo | Manga izquierda | 3 | 0801IP | Bordar logotipo manga izquierda a 12 cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Frente | Pecho izquierdo | 7 | 0801OT | Bordar logotipo frente izquierdo en el tercer gajo centrado entre las dos costuras | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Espalda | Espalda | 6 | 08013M | Bordar logo en la bata a 1cm de la cinta | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Lateral derecho | Manga derecha | 3 | 0801MK | Logo manga der a 1cm arriba de cinta ref. | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Lateral izquierdo | Manga izquierda | 2 | 08016Q | Logo bordado manga izq a 1cm abajo de cinta ref | no-variante · clave-mas-baja | 1 |
| 26 Chamarra Plastificado con Cinta | Frente | Pecho derecho | 6 | 0801NP | Bordar logo lado der a 1cm de ci | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Frente | Pecho izquierdo | 4 | 0801NO | Bordar logo lado izq a 1cm de cinta | no-variante · uso-de-la-prenda | 1 |
| 27 Foamy con Malla | Espalda | Espalda | 3 | 0803CB | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 28 Polo con Malla | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 28 Polo con Malla | Frente | Frente centrado | 7 | 0803M0 | Bordar logotipo enfrente centrado | no-variante · uso-de-la-prenda | 1 |
| 29 Polo | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 4 |
| 3 Línea de oro | Frente | Cuello derecho | 2 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · unica | 14 |
| 3 Línea de oro | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 14 |
| 3 Línea de oro | Frente | Pecho izquierdo | 15 | 08012O | Logo lado izquierdo | no-variante · uso-de-la-prenda | 14 |
| 30 Pescador | Frente | Frente centrado | 5 | 0803M0 | Bordar logotipo enfrente centrado | no-variante · uso-de-la-prenda | 1 |
| 30 Pescador | Frente | Pecho derecho | 4 | 0801D5 | Gorra pescador gajo : bordar logotipo gajo lateral derecho a3 .5 cm de la orilla de la gorra | no-variante · uso-de-la-prenda | 1 |
| 30 Pescador | Frente | Pecho izquierdo | 4 | 0801D4 | Gorra pescador gajo : bordar logotipo gajo lateral izquierdo a3 .5 cm de la orilla | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Espalda | Espalda | 2 | 0801BJ | Bordar logotipo centrado en la espalda | no-variante · uso-general | 1 |
| 32 Mezclilla | Lateral derecho | Manga derecha | 2 | 08016A | Logo bordado en manga derecha | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Lateral izquierdo | Manga izquierda | 2 | 08016C | Logo bordado en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Frente | Pecho derecho | 4 | 0801NM | Bordar logotipo frente lado derecho a 14 cm de la costura del hombro hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Frente | Pecho izquierdo | 4 | 0801XE | Bordar logotipo frente lado izquierdo a 14 cm de la costura del hombro hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 34 Rompevientos | Espalda | Espalda | 3 | 0801BJ | Bordar logotipo centrado en la espalda | no-variante · uso-general | 2 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801UC | Bordar logotipo en espalda centrado a 15 cm del cuello hacia abajo | no-variante · uso-general | 3 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801EZ | Bordar logo centrado en espalda a 18cm del cuello . | no-variante · uso-de-la-prenda | 1 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801AG | Espalda centrado | no-variante · uso-general | 2 |
| 35 Sudadera | Frente | Frente centrado | 3 | 0801LD | Bordar logotipo en el pecho centrado | no-variante · uso-general | 6 |
| 35 Sudadera | Lateral derecho | Manga derecha | 4 | 08016A | Logo bordado en manga derecha | no-variante · uso-de-la-prenda | 6 |
| 35 Sudadera | Lateral izquierdo | Manga izquierda | 4 | 08016C | Logo bordado en manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 35 Sudadera | Frente | Pecho derecho | 7 | 0801L4 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 36 Cazadora | Espalda | Espalda | 5 | 0801G6 | Bordar logotipo espalda centrado a 2cm de la costura | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Lateral derecho | Manga derecha | 2 | 0801RG | Logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Lateral izquierdo | Manga izquierda | 3 | 0801RH | Logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Frente | Pecho derecho | 4 | 0801B6 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Frente | Cuello derecho | 5 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 2 |
| 37 Bata Larga Para Doctor | Lateral derecho | Manga derecha | 7 | 0803Y0 | Logotipo bordado manga derecha | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Lateral izquierdo | Manga izquierda | 4 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Frente | Pecho derecho | 6 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Frente | Pecho izquierdo | 9 | 0803Y1 | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 38 Chamarra Capitoneada con Gorro | Lateral izquierdo | Manga izquierda | 2 | 0803X6 | Logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Frente | Pecho derecho | 3 | 0801EE | Logo lado derecho sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Frente | Pecho izquierdo | 5 | 0803KJ | Logotipo bordado lado izquierdo del cierre hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-general | 3 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803V9 | Bordar logotipo en espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 7 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803V5 | Logotipo bordado centrado espalda | no-variante · uso-general | 6 |
| 39 Cuello Redondo | Frente | Frente centrado | 3 | 0803W0 | Logotipo bordado pecho. | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Lateral derecho | Manga derecha | 3 | 0803V2 | Logotipo bordado manga derecha | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Lateral izquierdo | Manga izquierda | 4 | 0803V1 | Logotipo bordado manga izquierda | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Frente | Pecho derecho | 10 | 08039F | Bordar logotipo lado derecho centrado al logotipo del lado izquierdo | no-variante · uso-general | 3 |
| 39 Cuello Redondo | Frente | Pecho derecho | 10 | 0803U5 | Logotipo bordado lado derecho. | no-variante · uso-de-la-prenda | 13 |
| 39 Cuello Redondo | Frente | Pecho izquierdo | 9 | 0803U4 | Logotipo bordado lado izquierdo | no-variante · uso-general | 16 |
| 4 Dry Action Dama | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 4 Dry Action Dama | Frente | Frente centrado | 4 | 0803NU | Bordar logotipo a 5cm hacia abajo de la plaqueta como la imagen | no-variante · uso-de-la-prenda | 1 |
| 4 Dry Action Dama | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Lateral izquierdo | Manga izquierda | 9 | 0801EU | Bordado logo manga izquierda | no-variante · uso-general | 19 |
| 40 Bata Corta Dama | Frente | Cuello derecho | 2 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 4 |
| 40 Bata Corta Dama | Espalda | Espalda | 9 | 0803BW | Logotipo bordado espalda a 8 cm | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Lateral derecho | Manga derecha | 3 | 0801QU | Manga derecha logotipo bordado centrado en la manga | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Lateral izquierdo | Manga izquierda | 3 | 0801MR | Manga izquierda logotipo centrado a lo largo de la manga | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Frente | Pecho izquierdo | 7 | 0803Y1 | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 42 Mandil Chicago | Frente | Pecho derecho | 7 | 080192 | Bordar logotipo en la bastilla superior | no-variante · uso-de-la-prenda | 1 |
| 42 Mandil Chicago | Frente | Pecho izquierdo | 5 | 0801ZA | Bordar logotipo centrado abajo de la bolsa superior | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Frente centrado | 11 | 08019M | Bordar logotipo en el pecho a 7 cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Pecho derecho | 2 | 0801X5 | Bordar logotipo en la bastilla superior | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Pecho izquierdo | 2 | 0801QI | Bordar logo en la bastilla superior lado izquierdo a un 1cm de la bastilla del costado hacia adentro | no-variante · unica | 1 |
| 45 Mandil Cuello V | Lateral derecho | Costado derecho | 1 | 0803Z6 | Bordar logotipo en la esquina inferior derecha a 1cm de la costura del costado y a 1cm de la bastilla inferior hacia arriba | no-variante · unica | 1 |
| 45 Mandil Cuello V | Lateral izquierdo | Costado izquierdo | 1 | 0801O6 | Bordar logotipo en la esquina inferior izquierda a 1cm de la costura del costado y a 1cm de la bastilla inferior hacia arrib | no-variante · unica | 1 |
| 45 Mandil Cuello V | Frente | Cuello derecho | 1 | 0803XQ | : bordar logotipo lado derecho 2cm haci abajo del pico v | no-variante · unica | 1 |
| 45 Mandil Cuello V | Frente | Cuello izquierdo | 2 | 0801MW | Bordar logotipo lado izquierdo 2cm haci abajo del pico v | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Frente centrado | 6 | 08012B | Bordar logo a 3pulg del inicio de la v | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Pecho derecho | 5 | 0801RD | Bordar logo lado der a un costado | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Pecho izquierdo | 3 | 08012Y | Logotipo bordado lado izqquierdo | no-variante · uso-de-la-prenda | 1 |
| 46 Filipina Basica | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 9 |
| 46 Filipina Basica | Frente | Cuello izquierdo | 2 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 9 |
| 46 Filipina Basica | Frente | Frente centrado | 1 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 9 |
| 46 Filipina Basica | Lateral derecho | Manga derecha | 6 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Lateral izquierdo | Manga izquierda | 3 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Frente | Pecho izquierdo | 10 | 0803QQ | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 9 |
| 48 Mandil Cocinero | Lateral izquierdo | Costado izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 48 Mandil Cocinero | Frente | Frente centrado | 7 | 0803LK | Bordado logotipo en pecho centrado. | no-variante · uso-de-la-prenda | 2 |
| 48 Mandil Cocinero | Frente | Pecho derecho | 2 | 0803T1 | Bordar logotipo lado derecho. | no-variante · unica | 2 |
| 48 Mandil Cocinero | Frente | Pecho izquierdo | 3 | 0803T0 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 49 Mandil Pechera | Lateral izquierdo | Costado izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 49 Mandil Pechera | Frente | Frente centrado | 8 | 0801TE | Bordar logo en el pecho 7cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 49 Mandil Pechera | Frente | Pecho derecho | 3 | 0801IB | Bordar logotipo frente lado derecho superior a10cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 49 Mandil Pechera | Frente | Pecho izquierdo | 3 | 0801SJ | Bordar logotipo lado izquierdo superior a 10cm de la costura de ahi para arriba | no-variante · uso-de-la-prenda | 1 |
| 5 Polo Dama | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-de-la-prenda | 17 |
| 5 Polo Dama | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 5 Polo Dama | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 18 |
| 5 Polo Dama | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 5 Polo Dama | Lateral derecho | Manga derecha | 12 | 0803B2 | Logotipo manga derecha | no-variante · uso-de-la-prenda | 16 |
| 5 Polo Dama | Lateral derecho | Manga derecha | 12 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 2 |
| 5 Polo Dama | Lateral izquierdo | Manga izquierda | 10 | 0803B1 | Logotipo manga izquierda | no-variante · uso-de-la-prenda | 15 |
| 5 Polo Dama | Lateral izquierdo | Manga izquierda | 10 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 50 Mandil Reversible | Frente | Frente centrado | 5 | 0803N6 | Bordar logo centrado arriba de la bolsa | no-variante · uso-de-la-prenda | 1 |
| 50 Mandil Reversible | Frente | Pecho derecho | 4 | 0801HK | Bordar logotipo lado derecho al ras | no-variante · uso-general | 1 |
| 50 Mandil Reversible | Frente | Pecho izquierdo | 11 | 0801SM | Bordar logotipo centrado arriba de la bolsa izquieda vista principal | no-variante · uso-de-la-prenda | 1 |
| 52 Bolsa Lateral | Espalda | Espalda | 11 | 0801VU | Bordar logotipo lado derecho arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 4 |
| 52 Bolsa Lateral | Frente | Pecho izquierdo | 4 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 52 Bolsa Lateral | Frente | Pecho izquierdo | 4 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 3 |
| 53 Filipina Air | Frente | Cuello izquierdo | 2 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 3 |
| 53 Filipina Air | Espalda | Espalda | 6 | 0803Z1 | Bordar logotipo centrado en bata a 5 cm de la costura hacia abajo | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Frente centrado | 2 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 3 |
| 53 Filipina Air | Lateral derecho | Manga derecha | 9 | 08010A | Bordar logotipo manga derecha arriba | no-variante · uso-de-la-prenda | 1 |
| 53 Filipina Air | Lateral derecho | Manga derecha | 9 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-general | 2 |
| 53 Filipina Air | Lateral izquierdo | Manga izquierda | 1 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · unica | 3 |
| 53 Filipina Air | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Pecho izquierdo | 9 | 08019X | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 54 Filipina Cool | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 4 |
| 54 Filipina Cool | Frente | Cuello izquierdo | 1 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 4 |
| 54 Filipina Cool | Espalda | Espalda | 2 | 0801N2 | Bordar logotipo centrado en bata entre el boton y la costura de la bata | no-variante · uso-de-la-prenda | 1 |
| 54 Filipina Cool | Espalda | Espalda | 2 | 08030H | Bordar logotipo espalda | no-variante · uso-de-la-prenda | 3 |
| 54 Filipina Cool | Frente | Frente centrado | 2 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 4 |
| 54 Filipina Cool | Lateral derecho | Manga derecha | 10 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-de-la-prenda | 4 |
| 54 Filipina Cool | Lateral izquierdo | Manga izquierda | 2 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · unica | 4 |
| 54 Filipina Cool | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 4 |
| 54 Filipina Cool | Frente | Pecho izquierdo | 5 | 08019X | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 55 Casual Stretch Dama | Espalda | Espalda | 10 | 08012E | Bordar logotipo parte trasera lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 55 Casual Stretch Dama | Frente | Pecho derecho | 6 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 1 |
| 55 Casual Stretch Dama | Frente | Pecho izquierdo | 3 | 0803GP | Bordar logotipo en lado izquierdo a 2 cm de la costura lateral y a 23 cm de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Espalda | Espalda | 13 | 0803K3 | Logotipo lado derecho entre la costura y la pretina | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Frente | Pecho derecho | 7 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Frente | Pecho izquierdo | 9 | 0801SO | Lado izquierdo de la bolsa para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Lateral izquierdo | Costado izquierdo | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 58 Mezclilla Caballero | Espalda | Espalda | 2 | 0803K7 | Pantalon logotipo en pretina trasera lado derecho trasera | no-variante · unica | 2 |
| 58 Mezclilla Caballero | Frente | Frente centrado | 9 | 08011T | Bordar logotipo lado izquierdo centrado a 26 cm. de la pretina, de ahi para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Frente centrado | 9 | 0801XS | Lado derecho centrado a 20 cm de la pretina y a 5 del csotado de ahi para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Pecho derecho | 6 | 0803K3 | Logotipo lado derecho entre la costura y la pretina | no-variante · uso-de-la-prenda | 2 |
| 58 Mezclilla Caballero | Frente | Pecho izquierdo | 13 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Pecho izquierdo | 13 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 1 |
| 59 Casual Dama | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 3 |
| 59 Casual Dama | Frente | Frente centrado | 2 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · clave-mas-baja | 3 |
| 59 Casual Dama | Frente | Pecho derecho | 9 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-de-la-prenda | 1 |
| 59 Casual Dama | Frente | Pecho derecho | 9 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 2 |
| 59 Casual Dama | Frente | Pecho izquierdo | 6 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-general | 2 |
| 59 Casual Dama | Frente | Pecho izquierdo | 6 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 1 |
| 6 Dry Action Caballero | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 18 |
| 6 Dry Action Caballero | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 6 Dry Action Caballero | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 19 |
| 6 Dry Action Caballero | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 19 |
| 6 Dry Action Caballero | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 19 |
| 6 Dry Action Caballero | Lateral izquierdo | Manga izquierda | 11 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 19 |
| 61 Casual Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 4 |
| 61 Casual Caballero | Frente | Frente centrado | 1 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · unica | 4 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 0803I1 | Bordar logotipo lado derecho centrado en el frente , a 25cm, de la pretina para abajo | no-variante · uso-de-la-prenda | 2 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-general | 1 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 1 |
| 61 Casual Caballero | Frente | Pecho izquierdo | 8 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-general | 3 |
| 61 Casual Caballero | Frente | Pecho izquierdo | 8 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-general | 1 |
| 62 Industrial Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 4 |
| 62 Industrial Caballero | Frente | Frente centrado | 2 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · clave-mas-baja | 4 |
| 62 Industrial Caballero | Frente | Pecho derecho | 11 | 0803I1 | Bordar logotipo lado derecho centrado en el frente , a 25cm, de la pretina para abajo | no-variante · uso-de-la-prenda | 2 |
| 62 Industrial Caballero | Frente | Pecho derecho | 11 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-general | 2 |
| 64 Pantalon Enfermera | Espalda | Espalda | 1 | 0803FG | Logo trasero lado der. abajo de elastico | no-variante · unica | 1 |
| 65 Bermuda | Espalda | Espalda | 6 | 08017L | Bordar logotipo lado izquierdo arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 1 |
| 65 Bermuda | Espalda | Espalda | 6 | 0803KA | Bordar logotipo lado derecho arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 2 |
| 65 Bermuda | Frente | Pecho derecho | 2 | 0801LH | Bordar logotipo lado derecho centrado en el frente , de la bolsa para abajo. | no-variante · uso-de-la-prenda | 3 |
| 65 Bermuda | Frente | Pecho izquierdo | 3 | 0803LQ | Logotipo lado izquierdo frente bolsa | no-variante · unica | 3 |
| 66 Casaca | Espalda | Espalda | 7 | 0803S6 | Logotipo bordado espalda centrado a 10cm del cuello | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Frente centrado | 4 | 0803R7 | Bordar logotipo en pecho | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Pecho derecho | 5 | 0803S2 | Logotipo bordado lado derecho | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Pecho izquierdo | 4 | 0803S0 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 67 Pantalon Camarista | Espalda | Espalda | 1 | 0801EQ | Bordar logotipo lado derecho, parte trasera a 6cm de la pretina | no-variante · unica | 1 |
| 67 Pantalon Camarista | Frente | Pecho derecho | 1 | 08030U | Bordar logotipo en lado derecho a 2 cm de la costura laterial y a 23 cm de la pretina hacia abajo | no-variante · unica | 1 |
| 67 Pantalon Camarista | Frente | Pecho izquierdo | 2 | 0801SF | Bordar frente izq del tiro | no-variante · uso-de-la-prenda | 1 |
| 68 Pantalon Chef | Espalda | Espalda | 5 | 0801QG | Bordar logo parte trasera izquerda | no-variante · uso-de-la-prenda | 5 |
| 68 Pantalon Chef | Espalda | Espalda | 5 | 0801HL | Bordar lado izquierdo a 5 cm del elastico | no-variante · uso-de-la-prenda | 1 |
| 68 Pantalon Chef | Frente | Pecho derecho | 2 | 0801GB | Logotipo lado derecho frente bol | no-variante · unica | 6 |
| 68 Pantalon Chef | Frente | Pecho izquierdo | 3 | 08019H | Bordar logotipo lado izquierdo centrado a 32cm de la pretinapara arriba | no-variante · uso-de-la-prenda | 5 |
| 68 Pantalon Chef | Frente | Pecho izquierdo | 3 | 08017M | Logotipo lado izquierdo frente bol | no-variante · uso-de-la-prenda | 1 |
| 69 Turbante | Espalda | Espalda | 2 | 0801Q8 | Turbante: bordar logotipo en la parte trasera del inicio de la pinza hacia arriba. | no-variante · clave-mas-baja | 2 |
| 69 Turbante | Frente | Frente centrado | 2 | 0801TU | Logotipo enfrente centrado | no-variante · unica | 2 |
| 69 Turbante | Frente | Pecho derecho | 6 | 0801KX | Logo en la bastilla enfrente | no-variante · uso-de-la-prenda | 2 |
| 69 Turbante | Frente | Pecho izquierdo | 3 | 0801TS | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 7 Polo Caballero | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 17 |
| 7 Polo Caballero | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 7 Polo Caballero | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 18 |
| 7 Polo Caballero | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 7 Polo Caballero | Lateral derecho | Manga derecha | 13 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 1 |
| 7 Polo Caballero | Lateral derecho | Manga derecha | 13 | 0803B2 | Logotipo manga derecha | no-variante · uso-de-la-prenda | 17 |
| 71 Gorro Chef Oriental | Frente | Frente centrado | 2 | 0801BB | Logotipo enfrente centrado | no-variante · unica | 3 |
| 71 Gorro Chef Oriental | Frente | Pecho derecho | 3 | 0801YN | Logotipo lado derecho | no-variante · unica | 3 |
| 71 Gorro Chef Oriental | Frente | Pecho izquierdo | 2 | 0801KU | Logotipo lado izquierdo | no-variante · unica | 3 |
| 74 Filipina Ultra Light | Frente | Cuello derecho | 3 | 08016U | Cuello lado derecho | no-variante · unica | 4 |
| 74 Filipina Ultra Light | Frente | Cuello izquierdo | 1 | 0801Z0 | Bordar logotipo en el cuello lado izquierdo | no-variante · unica | 4 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801AP | Espalda centrado | no-variante · uso-de-la-prenda | 2 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801N9 | Bordar logotipo en bata a 7 cm del cuello hacia abajo centrado | no-variante · uso-de-la-prenda | 1 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801I3 | Bordar logotipo en espalda a 3 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 74 Filipina Ultra Light | Frente | Frente centrado | 2 | 0801V7 | Filipina ultra light. bordar logotipo centrado en el pecho de la solapa izquierda. | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Lateral derecho | Manga derecha | 7 | 0801L6 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Lateral izquierdo | Manga izquierda | 4 | 0801XP | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Frente | Pecho derecho | 5 | 0801PS | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Frente | Pecho izquierdo | 6 | 08013Z | Bordar logotipo frente izquierdo | no-variante · uso-de-la-prenda | 4 |
| 75 Filipina Mahi | Frente | Cuello derecho | 2 | 0801JH | Bordar logotipo lado derecho del cuello | no-variante · unica | 1 |
| 75 Filipina Mahi | Frente | Cuello izquierdo | 1 | 0801G3 | Bordar logotipo en el cuello lado izquerdo | no-variante · unica | 1 |
| 75 Filipina Mahi | Espalda | Espalda | 7 | 0801OB | Bordar logotipo en espalda centrado a 10 cm del cuello hacia abajo sellando | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Frente centrado | 2 | 0803DH | Bordar logotipo lado izquierdo a 5cm de la costura del hombro y centrado en el espacio de la vista y la sisa | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Lateral derecho | Manga derecha | 6 | 0801VA | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Lateral izquierdo | Manga izquierda | 2 | 0801WR | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Pecho derecho | 7 | 08013A | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Pecho izquierdo | 2 | 0801RV | Bordar logotipo frente lado izquierdo | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Frente | Cuello derecho | 2 | 08012R | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Frente | Cuello izquierdo | 1 | 08011A | Bordar logotipo cuello lado izquierdo | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Espalda | Espalda | 6 | 0801FW | Bordar logotipo en espalda centrado a 15 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Lateral derecho | Manga derecha | 3 | 0801KI | Bordar logotipo manga derecha sobre la bolsa sellandola | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Lateral izquierdo | Manga izquierda | 5 | 0801RB | Bordar logotipo manga izquierda sobre la bolsa sellandola | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Frente | Pecho derecho | 6 | 0801F8 | Bordar logottipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Frente | Pecho izquierdo | 3 | 080189 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 78 Filipina Basica Dama | Frente | Cuello derecho | 1 | 0801XR | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Frente | Cuello izquierdo | 1 | 08015I | Bordar logotipo en cuello lado izquierdo | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Espalda | Espalda | 2 | 0801ZY | Bordar logotipo en espalda centrado | no-variante · uso-general | 1 |
| 78 Filipina Basica Dama | Frente | Frente centrado | 1 | 0801PX | Bordar logotipo en pechera | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Lateral derecho | Manga derecha | 2 | 0801QO | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Lateral izquierdo | Manga izquierda | 2 | 0801PK | Bordar logotipo manga izquierda a 1cm de la costura hacia arriba sobre la bolsa sellandola. | no-variante · uso-general | 1 |
| 78 Filipina Basica Dama | Frente | Pecho derecho | 2 | 0801TV | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Frente | Pecho izquierdo | 2 | 0801O0 | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Cuello derecho | 1 | 0801VQ | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Cuello izquierdo | 1 | 0801EC | Bordar logo cuello izquierdo | no-variante · unica | 1 |
| 79 Filipina Lady | Espalda | Espalda | 2 | 0801FQ | Bordar logotipo en la bata centrado | no-variante · clave-mas-baja | 1 |
| 79 Filipina Lady | Frente | Frente centrado | 3 | 0801ED | Bordar logotipo en la pechera | no-variante · unica | 1 |
| 79 Filipina Lady | Lateral derecho | Manga derecha | 1 | 0801XC | Bordar logotipo manga derecha | no-variante · unica | 1 |
| 79 Filipina Lady | Lateral izquierdo | Manga izquierda | 2 | 08018O | Bordar logotipo manga izquierda en la bolsa | no-variante · clave-mas-baja | 1 |
| 79 Filipina Lady | Frente | Pecho derecho | 1 | 0801L7 | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Pecho izquierdo | 2 | 0801Y0 | Bordar logotipo lado izquierdo | no-variante · clave-mas-baja | 1 |
| 8 Quirurgico Basico Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 9 |
| 8 Quirurgico Basico Caballero | Espalda | Espalda | 9 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Frente centrado | 2 | 0801RX | Logotipo bordado centrado 1cm abajo de la bolsa lateral derecha | no-variante · clave-mas-baja | 9 |
| 8 Quirurgico Basico Caballero | Lateral derecho | Manga derecha | 5 | 0801HP | Logotipo manga derecha | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Lateral izquierdo | Manga izquierda | 6 | 0801HO | Logotipo manga izquierda | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Pecho derecho | 7 | 0801DT | Bordar logotipo lado derecho | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Pecho izquierdo | 10 | 0801HM | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 9 |
| 80 Chaleco Plastificado Dama | Frente | Cuello derecho | 1 | 0801GZ | Bordar logotipo en cuello lado derecho a 3 cm del cierre | no-variante · unica | 1 |
| 80 Chaleco Plastificado Dama | Espalda | Espalda | 8 | 08017D | Bordar logotipo en espalda 2do gajo | no-variante · uso-de-la-prenda | 1 |
| 80 Chaleco Plastificado Dama | Frente | Pecho derecho | 6 | 08010C | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 80 Chaleco Plastificado Dama | Frente | Pecho izquierdo | 8 | 0801IF | Bordar logotipo lado izquierdo centrado en el gajo | no-variante · uso-de-la-prenda | 1 |
| 82 Pescador | Frente | Cuello derecho | 3 | 080150 | Bordar logotipo lado derecho en el cuello | no-variante · uso-de-la-prenda | 2 |
| 82 Pescador | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 82 Pescador | Frente | Cuello izquierdo | 3 | 0801H6 | Bordar logotipo lado izq en el cuello | no-variante · uso-de-la-prenda | 2 |
| 82 Pescador | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 82 Pescador | Espalda | Espalda | 12 | 080138 | Bordar logotipo a 5 cm del cuello hacia abajo sellando la solapa. | no-variante · uso-de-la-prenda | 1 |
| 82 Pescador | Espalda | Espalda | 12 | 0801F3 | Bordar logotipo centrado en la bata sellandola | no-variante · uso-de-la-prenda | 3 |
| 82 Pescador | Lateral derecho | Manga derecha | 10 | 0801X1 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 4 |
| 82 Pescador | Lateral izquierdo | Manga izquierda | 10 | 0801DE | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 4 |
| 82 Pescador | Frente | Pecho derecho | 9 | 0801VK | Bordar logotipo lado derecho arriba de la etiqueta unitam | no-variante · uso-de-la-prenda | 4 |
| 83 Polo Prime Caballero | Frente | Cuello derecho | 3 | 0803XE | Bordar logotipo cuello lado derecho a 2cm del pico centrado | no-variante · uso-de-la-prenda | 4 |
| 83 Polo Prime Caballero | Frente | Cuello derecho | 3 | 080112 | Bordar logotipo cuello lado derecho | no-variante · uso-de-la-prenda | 2 |
| 83 Polo Prime Caballero | Frente | Cuello izquierdo | 3 | 08011R | Bordar logotipo cuello lado izquierdo | no-variante · uso-general | 6 |
| 83 Polo Prime Caballero | Espalda | Espalda | 18 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 5 |
| 83 Polo Prime Caballero | Espalda | Espalda | 18 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-de-la-prenda | 1 |
| 83 Polo Prime Caballero | Frente | Frente centrado | 3 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 6 |
| 83 Polo Prime Caballero | Lateral derecho | Manga derecha | 13 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Lateral izquierdo | Manga izquierda | 15 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Frente | Pecho derecho | 10 | 0801TB | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Frente | Pecho izquierdo | 16 | 0801KC | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Cuello derecho | 2 | 080112 | Bordar logotipo cuello lado derecho | no-variante · unica | 6 |
| 84 Polo Prime Dama | Frente | Cuello izquierdo | 2 | 08011R | Bordar logotipo cuello lado izquierdo | no-variante · unica | 6 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 4 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-general | 1 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0801HZ | Bordar logotipo espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 84 Polo Prime Dama | Frente | Frente centrado | 2 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 6 |
| 84 Polo Prime Dama | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Lateral izquierdo | Manga izquierda | 11 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Pecho derecho | 10 | 0801TB | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Pecho izquierdo | 15 | 0801KC | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 86 Quirurgico Basico Dama | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 5 |
| 86 Quirurgico Basico Dama | Frente | Frente centrado | 1 | 0801RX | Logotipo bordado centrado 1cm abajo de la bolsa lateral derecha | no-variante · unica | 5 |
| 86 Quirurgico Basico Dama | Lateral derecho | Manga derecha | 5 | 0801H3 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Lateral izquierdo | Manga izquierda | 6 | 0801JG | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Frente | Pecho derecho | 8 | 0801FZ | Bordar logo lado derecho | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Frente | Pecho izquierdo | 7 | 080199 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 5 |
| 87 Bata Larga Para Doctora | Frente | Cuello derecho | 2 | 0801X3 | Bordar logotipo cuello lado derecho | no-variante · unica | 2 |
| 87 Bata Larga Para Doctora | Frente | Cuello izquierdo | 2 | 0801FU | Bordar logotipo cuello lado izquierdo | no-variante · unica | 2 |
| 87 Bata Larga Para Doctora | Espalda | Espalda | 2 | 0801AM | Bordar logotipo espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Lateral derecho | Manga derecha | 6 | 0801NH | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Lateral izquierdo | Manga izquierda | 4 | 080121 | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Frente | Pecho derecho | 4 | 08018A | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Frente | Pecho izquierdo | 6 | 0801SL | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 89 Filipina Manga Corta | Frente | Cuello derecho | 1 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Frente | Cuello izquierdo | 1 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Espalda | Espalda | 4 | 0801J1 | Bordar lgogo en espalda | no-variante · uso-de-la-prenda | 3 |
| 89 Filipina Manga Corta | Frente | Frente centrado | 1 | 0801AS | Bordar logotipo centrado en el pecho de la solapa izquierda | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Lateral derecho | Manga derecha | 5 | 080149 | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 3 |
| 89 Filipina Manga Corta | Lateral izquierdo | Manga izquierda | 2 | 0801JE | Bordar logotipo manga izquierda arriba de la bolsa | no-variante · uso-general | 3 |
| 89 Filipina Manga Corta | Frente | Pecho derecho | 5 | 0801WA | Bordar logotipo frente lado derecho | no-variante · uso-general | 1 |
| 89 Filipina Manga Corta | Frente | Pecho derecho | 5 | 0801LX | Bordar logotipo frente lado derecho arriba | no-variante · uso-de-la-prenda | 2 |
| 89 Filipina Manga Corta | Frente | Pecho izquierdo | 4 | 0801FV | Bordar logotipo frente izquierdo arriba de la bolsa | no-variante · uso-de-la-prenda | 3 |
| 9 Overol | Frente | Cuello derecho | 1 | 0803F9 | Logotipo lado derecho cuello | no-variante · unica | 38 |
| 9 Overol | Frente | Cuello izquierdo | 1 | 0803G0 | Logotipo lado izquierdo cuello | no-variante · unica | 38 |
| 9 Overol | Espalda | Espalda | 18 | 0803G6 | Logotipo espalda centrado | no-variante · uso-de-la-prenda | 32 |
| 9 Overol | Espalda | Espalda | 18 | 0803G9 | Bordar logotipo en espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-general | 2 |
| 9 Overol | Espalda | Espalda | 18 | 0803G4 | Logotipo centrado 5 cms. cuello | no-variante · uso-de-la-prenda | 4 |
| 9 Overol | Frente | Frente centrado | 3 | 08017B | Bordar logo a 1cm abajo de la bolsa der. centrado | no-variante · unica | 38 |
| 90 Mandil Tipo Mesero | Frente | Frente centrado | 6 | 08019L | Bordar logotipo en el pecho a 7cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 90 Mandil Tipo Mesero | Frente | Pecho derecho | 1 | 08077O | Bordar logo en la bastilla superior lado derecho | no-variante · unica | 1 |
| 91 Polo Manga Larga | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801PA | Bordar logotipo centrado en espalda a 4 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-general | 2 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801NC | Bordar logotipo centrado a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801VS | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 2 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 080198 | Bordar logotipo centrado en espalda a 9 cm. del cuello | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Frente | Frente centrado | 1 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · unica | 7 |
| 91 Polo Manga Larga | Lateral derecho | Manga derecha | 6 | 0801LJ | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 7 |
| 91 Polo Manga Larga | Frente | Pecho derecho | 8 | 080109 | Bordar logotipo frente lado derecho | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Frente | Pecho izquierdo | 12 | 0801A2 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 7 |
| 92 Gabardina | Lateral derecho | Manga derecha | 3 | 08014A | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Lateral izquierdo | Manga izquierda | 3 | 08012N | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Frente | Pecho derecho | 7 | 0801K1 | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Frente | Pecho izquierdo | 7 | 0801YK | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 93 Linea de Oro | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 5 |
| 93 Linea de Oro | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 93 Linea de Oro | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 3 |
| 93 Linea de Oro | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 4 |
| 95 Bata Corta Caballero | Frente | Cuello derecho | 2 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 2 |
| 95 Bata Corta Caballero | Espalda | Espalda | 9 | 0803Y3 | Logotipo centrado espalda | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Lateral derecho | Manga derecha | 3 | 0803Y0 | Logotipo bordado manga derecha | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Lateral izquierdo | Manga izquierda | 4 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Frente | Pecho izquierdo | 5 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 96 Chamarra Alta Visibilidad | Lateral derecho | Manga derecha | 1 | 080144 | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 96 Chamarra Alta Visibilidad | Lateral izquierdo | Manga izquierda | 1 | 080178 | Bordar logotipo en manga izquierda | no-variante · unica | 1 |
| 96 Chamarra Alta Visibilidad | Frente | Pecho derecho | 4 | 080191 | Bordar logotipo lado derecho alineado a la bolsa izquierda | no-variante · uso-de-la-prenda | 1 |
| 96 Chamarra Alta Visibilidad | Frente | Pecho izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 97 Cuello Redondo Manga Larga | Espalda | Espalda | 7 | 0803B7 | Bordar logotipo en espalda a 10 cm del cuello de ahi para abajo | no-variante · uso-de-la-prenda | 2 |
| 97 Cuello Redondo Manga Larga | Espalda | Espalda | 7 | 0801VS | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 97 Cuello Redondo Manga Larga | Lateral derecho | Manga derecha | 6 | 0801LJ | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Lateral izquierdo | Manga izquierda | 6 | 0801XU | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Frente | Pecho derecho | 6 | 080109 | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Frente | Pecho izquierdo | 9 | 0801A2 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 98 Pescador Fortlauder ML | Frente | Cuello derecho | 2 | 0801YE | Bordar logotipo cuello derecho | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Cuello izquierdo | 3 | 08017P | Bordar logotipo cuello izquierdo | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Espalda | Espalda | 8 | 0801QQ | Bordar logotipo en espalda a 4cm del cuello sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Lateral derecho | Manga derecha | 7 | 0803XV | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Lateral izquierdo | Manga izquierda | 8 | 08034K | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Pecho derecho | 7 | 08013S | Bordar logotipo lado derecho centrado al boton de la bolsa y alineado a la parte de abajo de la etiqueta | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Pecho izquierdo | 5 | 08013R | Bordar logotipo lado izquierdo 1cm arriba de la etiqueta unitam centrado en la bolsa | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Cuello derecho | 2 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Espalda | Espalda | 9 | 0801QQ | Bordar logotipo en espalda a 4cm del cuello sellando la solapa | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Lateral derecho | Manga derecha | 4 | 0801UN | Fortlauder: bordar logotipo manga derecha. | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Lateral izquierdo | Manga izquierda | 5 | 08030Y | Bordar logotipo manga izquierda del ras de la costura de la bastilla hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Pecho derecho | 5 | 08013S | Bordar logotipo lado derecho centrado al boton de la bolsa y alineado a la parte de abajo de la etiqueta | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Pecho izquierdo | 5 | 08013R | Bordar logotipo lado izquierdo 1cm arriba de la etiqueta unitam centrado en la bolsa | no-variante · uso-de-la-prenda | 1 |

## Todas

| Tipo de prenda (ERP) | Vista | Zona | Posiciones en la zona | Principal | Descripción del ERP | Criterio · desempate | SKUs |
|---|---|---|---:|---|---|---|---:|
| 1 Casual | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 46 |
| 1 Casual | Frente | Cuello derecho | 3 | 0801I8 | Logo lado derecho en pico del cuello | no-variante · uso-de-la-prenda | 5 |
| 1 Casual | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 47 |
| 1 Casual | Frente | Cuello izquierdo | 3 | 0803GS | Logo lado izquierdo en pico del cuello | no-variante · uso-de-la-prenda | 4 |
| 1 Casual | Espalda | Espalda | 24 | 0803R2 | Logo en la espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 36 |
| 1 Casual | Espalda | Espalda | 24 | 0803RO | Bordar logotipo centrado a 1cm debajo de la bata | marcada-en-el-erp · uso-de-la-prenda | 11 |
| 1 Casual | Espalda | Espalda | 24 | 0803WK | Bordar logotipo centrado a 6cm de la bata | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 1 Casual | Espalda | Espalda | 24 | 0803R1 | Bordar logotipo parte inferior de la bata | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 1 Casual | Lateral derecho | Manga derecha | 17 | 0801WP | Logo manga dereha arriba | marcada-en-el-erp · uso-de-la-prenda | 45 |
| 1 Casual | Lateral derecho | Manga derecha | 17 | 0801KO | Bordar logo manga derecha centrado a la costura union delantero | marcada-en-el-erp · uso-de-la-prenda | 5 |
| 1 Casual | Lateral derecho | Manga derecha | 17 | 08015Y | Logo manga derecha cargado a la espalda | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 1 Casual | Lateral izquierdo | Manga izquierda | 19 | 08011Y | Logo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 51 |
| 1 Casual | Frente | Pecho derecho | 21 | 08034F | Bordar logotipo frente lado derecho alineado al logotipo del lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 51 |
| 1 Casual | Frente | Pecho izquierdo | 15 | 08012O | Logo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 51 |
| 10 Quirurgico Venus | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 6 |
| 10 Quirurgico Venus | Espalda | Espalda | 6 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 3 |
| 10 Quirurgico Venus | Espalda | Espalda | 6 | 08013G | Bordar logo en la espalda centrado | no-variante · uso-de-la-prenda | 3 |
| 10 Quirurgico Venus | Frente | Frente centrado | 1 | 08013F | Bordar logo pecho a 3cm de la costura hacia abajo | no-variante · unica | 6 |
| 10 Quirurgico Venus | Lateral derecho | Manga derecha | 3 | 08013I | Bordar logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 10 Quirurgico Venus | Lateral izquierdo | Manga izquierda | 2 | 08013H | Bordar logo manga izquierdo | no-variante · unica | 6 |
| 10 Quirurgico Venus | Frente | Pecho derecho | 6 | 08013E | Bordar logo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 10 Quirurgico Venus | Frente | Pecho izquierdo | 8 | 08013D | Bordar logo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 100 Sombrero Tipo Safari | Espalda | Espalda | 6 | 0801VF | Logotipo en la capa trasera centrado | no-variante · uso-de-la-prenda | 1 |
| 100 Sombrero Tipo Safari | Frente | Frente centrado | 2 | 0801X2 | Logotipo frente centrado | no-variante · unica | 1 |
| 100 Sombrero Tipo Safari | Frente | Pecho derecho | 2 | 0801J2 | Logotipo lado derecho con el sombrero puesto | no-variante · unica | 1 |
| 100 Sombrero Tipo Safari | Frente | Pecho izquierdo | 2 | 0801C2 | Logotipo lado izquierdo con el sombrero puesto | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Cuello derecho | 1 | 080126 | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Cuello izquierdo | 1 | 08014D | Bordar logotipo cuello lado izquierdo | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Espalda | Espalda | 5 | 0801A1 | Bordar logotipo espalda centrado a 6cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Lateral derecho | Manga derecha | 4 | 080177 | Bordar logotipo manga derecha sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Lateral izquierdo | Manga izquierda | 4 | 0801HB | Bordar logotipo manga izquierda sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 101 Filipina Paris Caballero | Frente | Pecho derecho | 3 | 0801JU | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 101 Filipina Paris Caballero | Frente | Pecho izquierdo | 7 | 08034Y | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Espalda | Espalda | 5 | 0801PI | Bordar logotipo espalda centrado a 4cm del cuello hacia abajo sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Lateral derecho | Manga derecha | 3 | 08017C | Bordar logotipo manga derecha 3 cm arriba del boton y centrado al mismo. | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Lateral izquierdo | Manga izquierda | 8 | 0803ZM | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Frente | Pecho derecho | 5 | 0801DA | Bordar logotipo lado derecho centrado a la etiqueta del lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 102 Pescador Fortlauder Manga Larga | Frente | Pecho izquierdo | 2 | 0801VH | Bordar logotipo frente izquierdo centrado a 1cm de la etiqueta y centrado | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Espalda | Espalda | 4 | 080176 | Bordar logotipo espalda centrado a 4cm del cuello hacia abajo sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 103 Pescador Fortlauder Manga Corta | Lateral derecho | Manga derecha | 1 | 0801VL | Bordar logotipo manga derecha 1cm arriba de la abertura hacia arriba y cetrado en la misma | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Lateral izquierdo | Manga izquierda | 1 | 0801N6 | Bordar logotipo manga izquierda 1 cm arriba de la abertura hacia arriba y centrado en la misma | no-variante · unica | 1 |
| 103 Pescador Fortlauder Manga Corta | Frente | Pecho derecho | 5 | 0801DA | Bordar logotipo lado derecho centrado a la etiqueta del lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 103 Pescador Fortlauder Manga Corta | Frente | Pecho izquierdo | 3 | 08010N | Bordar logotipo frente izquierdo a 1cm de la etiqueta centrado | no-variante · unica | 1 |
| 104 Rain Shield | Frente | Cuello derecho | 1 | 0801VM | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 104 Rain Shield | Frente | Cuello izquierdo | 1 | 08015E | Bordar logotipo en cuello lado izquierdo | no-variante · unica | 1 |
| 104 Rain Shield | Espalda | Espalda | 4 | 0801DR | Bordar logotipo en espalda centrado a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Lateral derecho | Manga derecha | 3 | 08017R | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Lateral izquierdo | Manga izquierda | 3 | 080190 | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Frente | Pecho derecho | 5 | 0801NR | Bordar logotipo lado derecho arriba del cierre de la bolsa centrado | no-variante · uso-de-la-prenda | 1 |
| 104 Rain Shield | Frente | Pecho izquierdo | 8 | 0801KS | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 105 Rompevientos con Gorro | Espalda | Espalda | 3 | 0801C0 | Bordar logo tipo en espalda a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 105 Rompevientos con Gorro | Lateral derecho | Manga derecha | 1 | 08016P | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Lateral izquierdo | Manga izquierda | 1 | 0801A4 | Bordar logotipo en manga izquierda | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Frente | Pecho derecho | 2 | 0801XX | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 105 Rompevientos con Gorro | Frente | Pecho izquierdo | 3 | 0801IU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 106 Fort Lauder | Frente | Frente centrado | 2 | 0803MO | Bordar en 2°gajo izquierdo logotipo centrado agarrando la cinta sudor | no-variante · unica | 1 |
| 106 Fort Lauder | Frente | Pecho derecho | 3 | 0803M7 | Bordar logotipo lado derecho | no-variante · uso-general | 1 |
| 106 Fort Lauder | Frente | Pecho izquierdo | 2 | 0803M8 | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 107 Quirurgico FOUR-WAY Cab | Espalda | Espalda | 6 | 0803CR | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 107 Quirurgico FOUR-WAY Cab | Lateral derecho | Manga derecha | 5 | 08031Q | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Lateral izquierdo | Manga izquierda | 3 | 0803UW | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Frente | Pecho derecho | 6 | 0803SW | Bordar logo lado der bolsa lateral | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 107 Quirurgico FOUR-WAY Cab | Frente | Pecho izquierdo | 8 | 080321 | Bordar logotipo lado izquierdo frente a 30cm de la pretina hacia abajo | marcada-en-el-erp · unica | 1 |
| 108 Quirurgico FOUR-WAY Dama | Espalda | Espalda | 5 | 08038S | Bordar logotipo en espalda centrado | marcada-en-el-erp · unica | 2 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 108 Quirurgico FOUR-WAY Dama | Lateral derecho | Manga derecha | 5 | 08031Q | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Lateral izquierdo | Manga izquierda | 2 | 0803UW | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Pecho derecho | 6 | 08031N | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 108 Quirurgico FOUR-WAY Dama | Frente | Pecho izquierdo | 6 | 0803GJ | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 11 Quirurgico Cosmo | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 3 |
| 11 Quirurgico Cosmo | Espalda | Espalda | 6 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 2 |
| 11 Quirurgico Cosmo | Espalda | Espalda | 6 | 0801OX | Espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 11 Quirurgico Cosmo | Lateral derecho | Manga derecha | 3 | 08017I | Bordar logotipo manga derecha | no-variante · uso-general | 3 |
| 11 Quirurgico Cosmo | Lateral izquierdo | Manga izquierda | 4 | 0801QS | Bordar logotipo manga izquierda | no-variante · uso-general | 3 |
| 11 Quirurgico Cosmo | Frente | Pecho derecho | 6 | 0803YX | Bordar logotipo lado derecho frente a 30cm de la pretina hacia abajo | no-variante · uso-general | 2 |
| 11 Quirurgico Cosmo | Frente | Pecho derecho | 6 | 08014R | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 11 Quirurgico Cosmo | Frente | Pecho izquierdo | 7 | 0801V2 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Cuello derecho | 1 | 0801YE | Bordar logotipo cuello derecho | no-variante · unica | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Cuello izquierdo | 1 | 0801XO | Bordar logotipo cuello izquierdo | no-variante · unica | 2 |
| 111 Pescador Fortlauder King Ranch ML | Espalda | Espalda | 10 | 0803KE | Bordar logotipo en la bata centrado selando la solapa | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Lateral derecho | Manga derecha | 2 | 08036X | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Lateral izquierdo | Manga izquierda | 3 | 08031L | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Pecho derecho | 5 | 0803IW | Bordar logotipo frente lado derecho centrado en la bolsa | no-variante · uso-de-la-prenda | 2 |
| 111 Pescador Fortlauder King Ranch ML | Frente | Pecho izquierdo | 4 | 080313 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 112 Mandil Regio | Frente | Frente centrado | 3 | 08035U | Bordar logotipo centrado entre la bastilla superior y la bolsa | no-variante · uso-de-la-prenda | 1 |
| 112 Mandil Regio | Frente | Pecho derecho | 1 | 0803BR | Bordar logotipo en la bolsa derecha sellandola | no-variante · unica | 1 |
| 112 Mandil Regio | Frente | Pecho izquierdo | 1 | 080328 | Bordar logotipo en la bolsa izquierda sellandola | no-variante · unica | 1 |
| 113 Mandil Texano | Frente | Frente centrado | 6 | 0803DE | Bordar logotipo en el pecho centrado | no-variante · uso-de-la-prenda | 1 |
| 113 Mandil Texano | Frente | Pecho derecho | 1 | 0803RW | Bordar logotipo bolsa derecha sellandola | no-variante · unica | 1 |
| 113 Mandil Texano | Frente | Pecho izquierdo | 1 | 080352 | Bordar logotipo bolsa izquierda sellandola | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Espalda | Espalda | 6 | 0803IH | Bordar logotipo espalda centrado a 6cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 114 Quirurgico Performance Dama | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 114 Quirurgico Performance Dama | Lateral derecho | Manga derecha | 1 | 0803YV | Bordar logotipó en manga derecha | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Lateral izquierdo | Manga izquierda | 1 | 0803LJ | Bordar logotipó en manga izquierda | no-variante · unica | 1 |
| 114 Quirurgico Performance Dama | Frente | Pecho derecho | 3 | 0803J0 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 114 Quirurgico Performance Dama | Frente | Pecho izquierdo | 2 | 08036J | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 115 Quirurgico Performance Cab | Espalda | Espalda | 5 | 0803IS | Bordar logotipo centrado en la bata a 1cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 115 Quirurgico Performance Cab | Frente | Frente centrado | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 115 Quirurgico Performance Cab | Lateral derecho | Manga derecha | 4 | 0803ZE | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 115 Quirurgico Performance Cab | Frente | Pecho derecho | 3 | 08035S | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 115 Quirurgico Performance Cab | Frente | Pecho izquierdo | 2 | 08036H | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 116 Sport | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 116 Sport | Frente | Frente centrado | 5 | 08019F | Bordar logotipo lado izquierdo centrado entre la costura del 1er y 2do gajo | marcada-en-el-erp · unica | 1 |
| 116 Sport | Frente | Pecho derecho | 9 | 0803M7 | Bordar logotipo lado derecho | marcada-en-el-erp · unica | 1 |
| 116 Sport | Frente | Pecho izquierdo | 6 | 0803M1 | Bordar logotipo enfrente lado izquierdo | marcada-en-el-erp · unica | 1 |
| 117 Fortlauder King Ranch ML | Espalda | Espalda | 3 | 0803DS | Bordar logotipo en la bata centrado sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Lateral derecho | Manga derecha | 2 | 0803OH | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Lateral izquierdo | Manga izquierda | 1 | 0803VX | Bordar logotipo manga izquierda | no-variante · unica | 1 |
| 117 Fortlauder King Ranch ML | Frente | Pecho derecho | 3 | 08038K | Bordar logotipo frente lado derecho centrado arriba de la bolsa | no-variante · uso-de-la-prenda | 1 |
| 117 Fortlauder King Ranch ML | Frente | Pecho izquierdo | 2 | 0803TE | Bordar logotipo frente lado izquierdo | no-variante · unica | 1 |
| 118 Polo Fort Lauder Caballero | Espalda | Espalda | 2 | 0803H6 | Bordar logotipo centrado en espalda sellando la solapa. | no-variante · uso-de-la-prenda | 2 |
| 118 Polo Fort Lauder Caballero | Lateral derecho | Manga derecha | 1 | 0803UV | Bordar logotipo manga derecha | no-variante · unica | 2 |
| 118 Polo Fort Lauder Caballero | Lateral izquierdo | Manga izquierda | 2 | 0803RR | Bordar logotipo manga izquierda | no-variante · unica | 2 |
| 118 Polo Fort Lauder Caballero | Frente | Pecho derecho | 2 | 0803Y5 | Bordar logotipo frente derecho | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Espalda | Espalda | 1 | 0803KH | Bordar logotipo espalda centrado sellando la solapa | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Lateral derecho | Manga derecha | 1 | 0803IO | Bordar logotipo manga derecha | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Lateral izquierdo | Manga izquierda | 2 | 0803IC | Bordar logotipo manga izquierda | no-variante · unica | 2 |
| 119 Polo Fort Lauder Dama | Frente | Pecho derecho | 1 | 080300 | Bordar logotipo lado derecho | no-variante · unica | 2 |
| 12 Bata Camarista | Frente | Cuello derecho | 1 | 0801NU | Logotipo lado der pico del cuello | no-variante · unica | 11 |
| 12 Bata Camarista | Frente | Cuello izquierdo | 1 | 0801NS | Logotipo lado izq. pico del cuello | no-variante · unica | 11 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801V5 | Camarista: bordar logotipo centrado en la bata. | no-variante · uso-de-la-prenda | 7 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801NT | Bordar logo en espalda a 11 cm de cuello | no-variante · uso-general | 3 |
| 12 Bata Camarista | Espalda | Espalda | 8 | 0801QZ | Logotipo espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 12 Bata Camarista | Lateral derecho | Manga derecha | 4 | 0801SA | Logotipo manga derecha | no-variante · uso-de-la-prenda | 11 |
| 12 Bata Camarista | Lateral izquierdo | Manga izquierda | 2 | 0801SB | Logotipo manga izquierda | no-variante · unica | 11 |
| 12 Bata Camarista | Frente | Pecho derecho | 5 | 0801ZJ | Logotipo bordado lado derecho | no-variante · uso-de-la-prenda | 11 |
| 12 Bata Camarista | Frente | Pecho izquierdo | 8 | 0801Z3 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 11 |
| 13 Casual | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 38 |
| 13 Casual | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 6 |
| 13 Casual | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 38 |
| 13 Casual | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 6 |
| 13 Casual | Espalda | Espalda | 31 | 0803R2 | Logotipo espalda centrado | marcada-en-el-erp · uso-general | 30 |
| 13 Casual | Espalda | Espalda | 31 | 0803R1 | Parte inferior de la bata a 1cm de la costura | marcada-en-el-erp · uso-de-la-prenda | 5 |
| 13 Casual | Espalda | Espalda | 31 | 0803NC | Bordar logotipo en la espalda a 1 cm debajo de la bata | marcada-en-el-erp · uso-de-la-prenda | 9 |
| 13 Casual | Lateral derecho | Manga derecha | 19 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 44 |
| 13 Casual | Lateral izquierdo | Manga izquierda | 19 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 44 |
| 13 Casual | Frente | Pecho derecho | 20 | 0803O2 | Logotipo lado derecho | marcada-en-el-erp · uso-general | 44 |
| 13 Casual | Frente | Pecho izquierdo | 24 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-general | 44 |
| 14 Ejecutiva | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 20 |
| 14 Ejecutiva | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 23 |
| 14 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 38 |
| 14 Ejecutiva | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 5 |
| 14 Ejecutiva | Espalda | Espalda | 31 | 0803Q9 | Bordar logotipo a 6 cm del cuello para abajo ( el logo quedara sobre la costura d ela bata) | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 14 Ejecutiva | Espalda | Espalda | 31 | 0803R2 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 27 |
| 14 Ejecutiva | Espalda | Espalda | 31 | 0803BP | Logotipo en la costura de la bata y la espalda | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 14 Ejecutiva | Espalda | Espalda | 31 | 0803WB | Bordar logotipo centrado a 3 cm de la costura de la bata hacia abajo | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 14 Ejecutiva | Lateral derecho | Manga derecha | 18 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 43 |
| 14 Ejecutiva | Lateral izquierdo | Manga izquierda | 18 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 43 |
| 14 Ejecutiva | Frente | Pecho derecho | 18 | 0803O2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 43 |
| 14 Ejecutiva | Frente | Pecho izquierdo | 21 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 43 |
| 15 Caribe | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 3 |
| 15 Caribe | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 3 |
| 15 Caribe | Espalda | Espalda | 23 | 0803R2 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 15 Caribe | Lateral derecho | Manga derecha | 18 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 15 Caribe | Lateral izquierdo | Manga izquierda | 15 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 15 Caribe | Frente | Pecho derecho | 18 | 0803O2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 15 Caribe | Frente | Pecho izquierdo | 21 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 16 Industrial | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 15 |
| 16 Industrial | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 2 |
| 16 Industrial | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-de-la-prenda | 17 |
| 16 Industrial | Espalda | Espalda | 29 | 0803R2 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 13 |
| 16 Industrial | Espalda | Espalda | 29 | 0803BP | Logotipo en la costura de la bata y la espalda | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 16 Industrial | Espalda | Espalda | 29 | 0803WB | Bordar logotipo centrado a 3 cm de la costura de la bata hacia abajo | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 16 Industrial | Lateral derecho | Manga derecha | 17 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 17 |
| 16 Industrial | Lateral izquierdo | Manga izquierda | 17 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 17 |
| 16 Industrial | Frente | Pecho derecho | 19 | 0803O2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 17 |
| 16 Industrial | Frente | Pecho izquierdo | 20 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 17 |
| 18 Vigilancia | Frente | Cuello derecho | 2 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 1 |
| 18 Vigilancia | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 1 |
| 18 Vigilancia | Espalda | Espalda | 25 | 0803WB | Bordar logotipo centrado a 3 cm de la costura de la bata hacia abajo | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 18 Vigilancia | Lateral derecho | Manga derecha | 17 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 18 Vigilancia | Lateral izquierdo | Manga izquierda | 16 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 18 Vigilancia | Frente | Pecho derecho | 15 | 0803O3 | Logotipo lado derecho arriba | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 18 Vigilancia | Frente | Pecho izquierdo | 20 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 19 Pescador | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 7 |
| 19 Pescador | Frente | Cuello izquierdo | 3 | 0801FT | Bordar logo cuello izquierdo | no-variante · uso-de-la-prenda | 4 |
| 19 Pescador | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 3 |
| 19 Pescador | Espalda | Espalda | 20 | 08013U | Bordar logotipo a 5 cm del cuello hacia abajo sellando la solapa. | marcada-en-el-erp · uso-de-la-prenda | 6 |
| 19 Pescador | Espalda | Espalda | 20 | 0801LQ | Bordar logo a 9 cm del cuello sellando solapa | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 19 Pescador | Lateral derecho | Manga derecha | 16 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 19 Pescador | Lateral izquierdo | Manga izquierda | 16 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 19 Pescador | Frente | Pecho derecho | 12 | 08013S | Bordar logotipo lado derecho centrado al boton de la bolsa y alineado a la parte de abajo de la etiqueta | marcada-en-el-erp · uso-de-la-prenda | 6 |
| 19 Pescador | Frente | Pecho derecho | 12 | 08014I | Logo lado derecho alineado al logo izquierdo centrado en la bolsa | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 19 Pescador | Frente | Pecho izquierdo | 14 | 08013Q | Sm: logotipo bordado a 1 cm al costado de etiqueta unitam y a 1cm de la bolsa | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 2 Ejecutiva | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 38 |
| 2 Ejecutiva | Frente | Cuello derecho | 3 | 0801I8 | Logo lado derecho en pico del cuello | no-variante · uso-de-la-prenda | 4 |
| 2 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-de-la-prenda | 34 |
| 2 Ejecutiva | Frente | Cuello izquierdo | 3 | 0803GS | Logo lado izquierdo en pico del cuello | no-variante · uso-de-la-prenda | 8 |
| 2 Ejecutiva | Espalda | Espalda | 26 | 08017J | Bordar logotipo centrado en la bata de la blusa | marcada-en-el-erp · uso-de-la-prenda | 37 |
| 2 Ejecutiva | Espalda | Espalda | 26 | 0803R2 | Logo en la espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 2 Ejecutiva | Espalda | Espalda | 26 | 0803RO | Bordar logotipo centrado a 1cm debajo de la bata | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 2 Ejecutiva | Lateral derecho | Manga derecha | 15 | 0801WP | Logo manga dereha arriba | marcada-en-el-erp · uso-de-la-prenda | 30 |
| 2 Ejecutiva | Lateral derecho | Manga derecha | 15 | 0801KO | Bordar logo manga derecha centrado a la costura union delantero | marcada-en-el-erp · uso-de-la-prenda | 12 |
| 2 Ejecutiva | Lateral izquierdo | Manga izquierda | 16 | 08011Y | Logo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 42 |
| 2 Ejecutiva | Frente | Pecho derecho | 20 | 08034F | Bordar logotipo frente lado derecho alineado al logotipo del lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 40 |
| 2 Ejecutiva | Frente | Pecho derecho | 20 | 08015C | Logo lado der de sisa p/arriba al costado derecho | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 2 Ejecutiva | Frente | Pecho izquierdo | 18 | 08012O | Logo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 42 |
| 20 Nibco | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 5 |
| 20 Nibco | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 5 |
| 20 Nibco | Espalda | Espalda | 11 | 0803Y3 | Logotipo centrado espalda | marcada-en-el-erp · uso-general | 5 |
| 20 Nibco | Lateral derecho | Manga derecha | 2 | 0801MQ | Bordara logotipo en manga derecha | no-variante · unica | 5 |
| 20 Nibco | Lateral izquierdo | Manga izquierda | 5 | 0801MR | Bordara logo manga izq | marcada-en-el-erp · uso-de-la-prenda | 5 |
| 20 Nibco | Frente | Pecho derecho | 9 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 5 |
| 20 Nibco | Frente | Pecho izquierdo | 7 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 5 |
| 21 Maquiladora | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 4 |
| 21 Maquiladora | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 4 |
| 21 Maquiladora | Espalda | Espalda | 10 | 0803Y3 | Logotipo centrado espalda | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 21 Maquiladora | Lateral derecho | Manga derecha | 1 | 0801QU | Logotipo manga der arriba | no-variante · unica | 4 |
| 21 Maquiladora | Lateral izquierdo | Manga izquierda | 1 | 0801QV | Logotipo manga izq arriba | no-variante · unica | 4 |
| 21 Maquiladora | Frente | Pecho derecho | 6 | 0801MT | Logotipo lado derecho | no-variante · uso-general | 4 |
| 21 Maquiladora | Frente | Pecho izquierdo | 7 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 22 Laboratorio | Frente | Cuello derecho | 2 | 0803RC | Logotipo lado derecho pico de | no-variante · unica | 10 |
| 22 Laboratorio | Frente | Cuello izquierdo | 2 | 0801U5 | Bata corta ind: bordar logotipo lado izquierdo en el cuello. | no-variante · uso-general | 10 |
| 22 Laboratorio | Espalda | Espalda | 11 | 0803Y3 | Logotipo centrado espalda | marcada-en-el-erp · uso-de-la-prenda | 9 |
| 22 Laboratorio | Espalda | Espalda | 11 | 0803BW | Logotipo bordado espalda a 5.5 cm del cuello | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 22 Laboratorio | Lateral derecho | Manga derecha | 4 | 0803Y0 | Bordadar logotipo en manga derecha | no-variante · uso-general | 10 |
| 22 Laboratorio | Lateral izquierdo | Manga izquierda | 3 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-general | 10 |
| 22 Laboratorio | Frente | Pecho derecho | 8 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 10 |
| 22 Laboratorio | Frente | Pecho izquierdo | 8 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 10 |
| 23 Chaleco Plastificado | Frente | Cuello derecho | 1 | 0801GZ | Bordar logotipo en cuello lado derecho a 3 cm del cierre | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Frente | Cuello izquierdo | 1 | 0801OO | Bordar logotipo en cuello lado izquierdo a 3 cm del cierre | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Espalda | Espalda | 13 | 08015R | Bordar logo centrado en la bata | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Espalda | Espalda | 13 | 0801RW | Espalda a 10 cm del cuello | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Frente | Frente centrado | 1 | 08011C | Bordar logotipo centrado costado derecho en segundo gajo | no-variante · unica | 2 |
| 23 Chaleco Plastificado | Frente | Pecho derecho | 5 | 0803H3 | Bordar logotipo lado derecho lado derecho. | no-variante · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Frente | Pecho derecho | 5 | 0801HY | Bordar logotipo lado derecho bordado centrado en el gajo | no-variante · uso-de-la-prenda | 1 |
| 23 Chaleco Plastificado | Frente | Pecho izquierdo | 12 | 0801KV | Bordar logotipo lado izquierdo centrado en el gajo | no-variante · uso-de-la-prenda | 2 |
| 24 Chaleco Rescatista | Espalda | Espalda | 14 | 0801GU | Chaleco rescatista: bordar logotipo centrado en la bata | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 24 Chaleco Rescatista | Frente | Pecho derecho | 6 | 0801GL | Chaleco rescatista: bordar logo frente der arriba de la cinta. | no-variante · uso-de-la-prenda | 3 |
| 24 Chaleco Rescatista | Frente | Pecho izquierdo | 6 | 0801GK | Chaleco rescatista: bordar log frente izq arriba de la cinta. | no-variante · uso-de-la-prenda | 3 |
| 25 Chamarra Plastificado | Frente | Cuello derecho | 2 | 0801M7 | Bordar logotipo en lado derecho del cuello | no-variante · clave-mas-baja | 1 |
| 25 Chamarra Plastificado | Frente | Cuello izquierdo | 1 | 0803NA | Cham plast: bordar logo en lado izquierdo del cuello (2do gajo). | no-variante · unica | 1 |
| 25 Chamarra Plastificado | Espalda | Espalda | 12 | 0801WH | Bordar logotipo en 2do gajo | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Lateral derecho | Manga derecha | 4 | 0801YH | Bordar logotipo manga derecha a 12 cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Lateral izquierdo | Manga izquierda | 3 | 0801IP | Bordar logotipo manga izquierda a 12 cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Frente | Pecho derecho | 6 | 08015V | Logo bordado centradoentre las dos costuras | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 25 Chamarra Plastificado | Frente | Pecho izquierdo | 7 | 0801OT | Bordar logotipo frente izquierdo en el tercer gajo centrado entre las dos costuras | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Espalda | Espalda | 6 | 08013M | Bordar logo en la bata a 1cm de la cinta | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Lateral derecho | Manga derecha | 3 | 0801MK | Logo manga der a 1cm arriba de cinta ref. | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Lateral izquierdo | Manga izquierda | 2 | 08016Q | Logo bordado manga izq a 1cm abajo de cinta ref | no-variante · clave-mas-baja | 1 |
| 26 Chamarra Plastificado con Cinta | Frente | Pecho derecho | 6 | 0801NP | Bordar logo lado der a 1cm de ci | no-variante · uso-de-la-prenda | 1 |
| 26 Chamarra Plastificado con Cinta | Frente | Pecho izquierdo | 4 | 0801NO | Bordar logo lado izq a 1cm de cinta | no-variante · uso-de-la-prenda | 1 |
| 27 Foamy con Malla | Espalda | Espalda | 3 | 0803CB | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 27 Foamy con Malla | Frente | Frente centrado | 6 | 0803MO | Bordar en 2°gajo izquierdo logotipo centrado agarrando la cinta sudor | marcada-en-el-erp · unica | 1 |
| 27 Foamy con Malla | Frente | Pecho derecho | 6 | 0803MP | Bordar logo lado der 2° gajo | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 27 Foamy con Malla | Frente | Pecho izquierdo | 5 | 0803Z8 | Logotipo lado izq 3er gajo | marcada-en-el-erp · unica | 1 |
| 28 Polo con Malla | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 1 |
| 28 Polo con Malla | Frente | Frente centrado | 7 | 0803M0 | Bordar logotipo enfrente centrado | no-variante · uso-de-la-prenda | 1 |
| 28 Polo con Malla | Frente | Pecho derecho | 7 | 0803MP | Bordar logo lado der 2° gajo | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 28 Polo con Malla | Frente | Pecho izquierdo | 6 | 0803M8 | Bordar logotipo lado izquierdo | marcada-en-el-erp · unica | 1 |
| 29 Polo | Espalda | Espalda | 3 | 0801K0 | Bordar logo en la parte de atras centrado | no-variante · unica | 4 |
| 29 Polo | Frente | Frente centrado | 11 | 08019F | Bordar logotipo lado izquierdo centrado entre la costura del 1er y 2do gajo | marcada-en-el-erp · unica | 4 |
| 29 Polo | Frente | Pecho derecho | 9 | 0803M7 | Bordar logotipo lado derecho | marcada-en-el-erp · unica | 4 |
| 29 Polo | Frente | Pecho izquierdo | 7 | 0803M1 | Bordar logotipo enfrente lado izquierdo | marcada-en-el-erp · unica | 4 |
| 3 Línea de oro | Frente | Cuello derecho | 2 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · unica | 14 |
| 3 Línea de oro | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 14 |
| 3 Línea de oro | Espalda | Espalda | 20 | 0803RO | Bordar logotipo centrado a 1cm debajo de la bata | marcada-en-el-erp · uso-general | 6 |
| 3 Línea de oro | Espalda | Espalda | 20 | 0803R2 | Logo en la espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 8 |
| 3 Línea de oro | Lateral derecho | Manga derecha | 15 | 0801KO | Bordar logo manga derecha centrado a la costura union delantero | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 3 Línea de oro | Lateral derecho | Manga derecha | 15 | 0801WP | Logo manga dereha arriba | marcada-en-el-erp · uso-general | 10 |
| 3 Línea de oro | Lateral izquierdo | Manga izquierda | 11 | 08011Y | Logo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 14 |
| 3 Línea de oro | Frente | Pecho derecho | 15 | 08034F | Bordar logotipo frente lado derecho alineado al logotipo del lado izquierdo | marcada-en-el-erp · uso-general | 14 |
| 3 Línea de oro | Frente | Pecho izquierdo | 15 | 08012O | Logo lado izquierdo | no-variante · uso-de-la-prenda | 14 |
| 30 Pescador | Espalda | Espalda | 8 | 0801D1 | Gorra pescador: bordar logotipo en la capa trasera | marcada-en-el-erp · clave-mas-baja | 1 |
| 30 Pescador | Frente | Frente centrado | 5 | 0803M0 | Bordar logotipo enfrente centrado | no-variante · uso-de-la-prenda | 1 |
| 30 Pescador | Frente | Pecho derecho | 4 | 0801D5 | Gorra pescador gajo : bordar logotipo gajo lateral derecho a3 .5 cm de la orilla de la gorra | no-variante · uso-de-la-prenda | 1 |
| 30 Pescador | Frente | Pecho izquierdo | 4 | 0801D4 | Gorra pescador gajo : bordar logotipo gajo lateral izquierdo a3 .5 cm de la orilla | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Espalda | Espalda | 2 | 0801BJ | Bordar logotipo centrado en la espalda | no-variante · uso-general | 1 |
| 32 Mezclilla | Lateral derecho | Manga derecha | 2 | 08016A | Logo bordado en manga derecha | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Lateral izquierdo | Manga izquierda | 2 | 08016C | Logo bordado en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Frente | Pecho derecho | 4 | 0801NM | Bordar logotipo frente lado derecho a 14 cm de la costura del hombro hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 32 Mezclilla | Frente | Pecho izquierdo | 4 | 0801XE | Bordar logotipo frente lado izquierdo a 14 cm de la costura del hombro hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 34 Rompevientos | Espalda | Espalda | 3 | 0801BJ | Bordar logotipo centrado en la espalda | no-variante · uso-general | 2 |
| 34 Rompevientos | Lateral derecho | Manga derecha | 4 | 0801AQ | Bordar logotipo manga derecha | marcada-en-el-erp · unica | 2 |
| 34 Rompevientos | Lateral izquierdo | Manga izquierda | 4 | 0801VP | Bordar logotipo manga izquerda | marcada-en-el-erp · unica | 2 |
| 34 Rompevientos | Frente | Pecho derecho | 7 | 080157 | Bordar logotipo lado derecho a 23 cm de la costura del hombro hacia arriba | marcada-en-el-erp · unica | 2 |
| 34 Rompevientos | Frente | Pecho izquierdo | 6 | 0801ID | Bordar logotipo lado izquierdo | marcada-en-el-erp · unica | 2 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801UC | Bordar logotipo en espalda centrado a 15 cm del cuello hacia abajo | no-variante · uso-general | 3 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801EZ | Bordar logo centrado en espalda a 18cm del cuello . | no-variante · uso-de-la-prenda | 1 |
| 35 Sudadera | Espalda | Espalda | 12 | 0801AG | Espalda centrado | no-variante · uso-general | 2 |
| 35 Sudadera | Frente | Frente centrado | 3 | 0801LD | Bordar logotipo en el pecho centrado | no-variante · uso-general | 6 |
| 35 Sudadera | Lateral derecho | Manga derecha | 4 | 08016A | Logo bordado en manga derecha | no-variante · uso-de-la-prenda | 6 |
| 35 Sudadera | Lateral izquierdo | Manga izquierda | 4 | 08016C | Logo bordado en manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 35 Sudadera | Frente | Pecho derecho | 7 | 0801L4 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 35 Sudadera | Frente | Pecho izquierdo | 7 | 0801LF | Bordar logotipo lado izquierdo | marcada-en-el-erp · unica | 6 |
| 36 Cazadora | Espalda | Espalda | 5 | 0801G6 | Bordar logotipo espalda centrado a 2cm de la costura | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Lateral derecho | Manga derecha | 2 | 0801RG | Logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Lateral izquierdo | Manga izquierda | 3 | 0801RH | Logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Frente | Pecho derecho | 4 | 0801B6 | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 36 Cazadora | Frente | Pecho izquierdo | 10 | 0803XI | Bordarlogotipo en cuello lado izquierdo | marcada-en-el-erp · unica | 2 |
| 37 Bata Larga Para Doctor | Frente | Cuello derecho | 5 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 2 |
| 37 Bata Larga Para Doctor | Espalda | Espalda | 10 | 0803D9 | Bordados razon social espalda | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Lateral derecho | Manga derecha | 7 | 0803Y0 | Logotipo bordado manga derecha | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Lateral izquierdo | Manga izquierda | 4 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Frente | Pecho derecho | 6 | 0801MT | Logotipo lado derecho | no-variante · uso-de-la-prenda | 2 |
| 37 Bata Larga Para Doctor | Frente | Pecho izquierdo | 9 | 0803Y1 | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 38 Chamarra Capitoneada con Gorro | Espalda | Espalda | 9 | 0803X1 | Bordar logotipo centrado en la espalda | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Lateral derecho | Manga derecha | 4 | 0803X5 | Logotipo en manga derecha | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Lateral izquierdo | Manga izquierda | 2 | 0803X6 | Logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Frente | Pecho derecho | 3 | 0801EE | Logo lado derecho sellando la bolsa | no-variante · uso-de-la-prenda | 1 |
| 38 Chamarra Capitoneada con Gorro | Frente | Pecho izquierdo | 5 | 0803KJ | Logotipo bordado lado izquierdo del cierre hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-general | 3 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803V9 | Bordar logotipo en espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 7 |
| 39 Cuello Redondo | Espalda | Espalda | 17 | 0803V5 | Logotipo bordado centrado espalda | no-variante · uso-general | 6 |
| 39 Cuello Redondo | Frente | Frente centrado | 3 | 0803W0 | Logotipo bordado pecho. | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Lateral derecho | Manga derecha | 3 | 0803V2 | Logotipo bordado manga derecha | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Lateral izquierdo | Manga izquierda | 4 | 0803V1 | Logotipo bordado manga izquierda | no-variante · uso-general | 16 |
| 39 Cuello Redondo | Frente | Pecho derecho | 10 | 08039F | Bordar logotipo lado derecho centrado al logotipo del lado izquierdo | no-variante · uso-general | 3 |
| 39 Cuello Redondo | Frente | Pecho derecho | 10 | 0803U5 | Logotipo bordado lado derecho. | no-variante · uso-de-la-prenda | 13 |
| 39 Cuello Redondo | Frente | Pecho izquierdo | 9 | 0803U4 | Logotipo bordado lado izquierdo | no-variante · uso-general | 16 |
| 4 Dry Action Dama | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Espalda | Espalda | 20 | 0803B8 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 4 Dry Action Dama | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 4 Dry Action Dama | Frente | Frente centrado | 4 | 0803NU | Bordar logotipo a 5cm hacia abajo de la plaqueta como la imagen | no-variante · uso-de-la-prenda | 1 |
| 4 Dry Action Dama | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Lateral izquierdo | Manga izquierda | 9 | 0801EU | Bordado logo manga izquierda | no-variante · uso-general | 19 |
| 4 Dry Action Dama | Frente | Pecho derecho | 12 | 0803A2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 4 Dry Action Dama | Frente | Pecho izquierdo | 13 | 0803A0 | Bordar logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 40 Bata Corta Dama | Frente | Cuello derecho | 2 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 4 |
| 40 Bata Corta Dama | Espalda | Espalda | 9 | 0803BW | Logotipo bordado espalda a 8 cm | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Lateral derecho | Manga derecha | 3 | 0801QU | Manga derecha logotipo bordado centrado en la manga | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Lateral izquierdo | Manga izquierda | 3 | 0801MR | Manga izquierda logotipo centrado a lo largo de la manga | no-variante · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Frente | Pecho derecho | 9 | 0801JW | Logotipo bordado lado derecho | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 40 Bata Corta Dama | Frente | Pecho izquierdo | 7 | 0803Y1 | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 42 Mandil Chicago | Frente | Frente centrado | 11 | 0801T5 | Mandil chicago: bordar logo centrado en la bolsa del pecho sellandola por completo. | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 42 Mandil Chicago | Frente | Pecho derecho | 7 | 080192 | Bordar logotipo en la bastilla superior | no-variante · uso-de-la-prenda | 1 |
| 42 Mandil Chicago | Frente | Pecho izquierdo | 5 | 0801ZA | Bordar logotipo centrado abajo de la bolsa superior | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Frente centrado | 11 | 08019M | Bordar logotipo en el pecho a 7 cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Pecho derecho | 2 | 0801X5 | Bordar logotipo en la bastilla superior | no-variante · uso-de-la-prenda | 1 |
| 43 Mandil Combinado | Frente | Pecho izquierdo | 2 | 0801QI | Bordar logo en la bastilla superior lado izquierdo a un 1cm de la bastilla del costado hacia adentro | no-variante · unica | 1 |
| 45 Mandil Cuello V | Lateral derecho | Costado derecho | 1 | 0803Z6 | Bordar logotipo en la esquina inferior derecha a 1cm de la costura del costado y a 1cm de la bastilla inferior hacia arriba | no-variante · unica | 1 |
| 45 Mandil Cuello V | Lateral izquierdo | Costado izquierdo | 1 | 0801O6 | Bordar logotipo en la esquina inferior izquierda a 1cm de la costura del costado y a 1cm de la bastilla inferior hacia arrib | no-variante · unica | 1 |
| 45 Mandil Cuello V | Frente | Cuello derecho | 1 | 0803XQ | : bordar logotipo lado derecho 2cm haci abajo del pico v | no-variante · unica | 1 |
| 45 Mandil Cuello V | Frente | Cuello izquierdo | 2 | 0801MW | Bordar logotipo lado izquierdo 2cm haci abajo del pico v | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Frente centrado | 6 | 08012B | Bordar logo a 3pulg del inicio de la v | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Pecho derecho | 5 | 0801RD | Bordar logo lado der a un costado | no-variante · uso-de-la-prenda | 1 |
| 45 Mandil Cuello V | Frente | Pecho izquierdo | 3 | 08012Y | Logotipo bordado lado izqquierdo | no-variante · uso-de-la-prenda | 1 |
| 46 Filipina Basica | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 9 |
| 46 Filipina Basica | Frente | Cuello izquierdo | 2 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 9 |
| 46 Filipina Basica | Espalda | Espalda | 11 | 0801ZN | Bordar logo bata 3.5 cm abajo de la costura | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 46 Filipina Basica | Espalda | Espalda | 11 | 08015B | Bordar logo en la espalda a 10cm del cuello | marcada-en-el-erp · uso-general | 2 |
| 46 Filipina Basica | Frente | Frente centrado | 1 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 9 |
| 46 Filipina Basica | Lateral derecho | Manga derecha | 6 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Lateral izquierdo | Manga izquierda | 3 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 9 |
| 46 Filipina Basica | Frente | Pecho izquierdo | 10 | 0803QQ | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 9 |
| 48 Mandil Cocinero | Lateral izquierdo | Costado izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 48 Mandil Cocinero | Frente | Frente centrado | 7 | 0803LK | Bordado logotipo en pecho centrado. | no-variante · uso-de-la-prenda | 2 |
| 48 Mandil Cocinero | Frente | Pecho derecho | 2 | 0803T1 | Bordar logotipo lado derecho. | no-variante · unica | 2 |
| 48 Mandil Cocinero | Frente | Pecho izquierdo | 3 | 0803T0 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 49 Mandil Pechera | Lateral izquierdo | Costado izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 49 Mandil Pechera | Frente | Frente centrado | 8 | 0801TE | Bordar logo en el pecho 7cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 49 Mandil Pechera | Frente | Pecho derecho | 3 | 0801IB | Bordar logotipo frente lado derecho superior a10cm de la costura hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 49 Mandil Pechera | Frente | Pecho izquierdo | 3 | 0801SJ | Bordar logotipo lado izquierdo superior a 10cm de la costura de ahi para arriba | no-variante · uso-de-la-prenda | 1 |
| 5 Polo Dama | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-de-la-prenda | 17 |
| 5 Polo Dama | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 5 Polo Dama | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 18 |
| 5 Polo Dama | Espalda | Espalda | 22 | 0803B8 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 13 |
| 5 Polo Dama | Espalda | Espalda | 22 | 0801G9 | Bordar logotipo centrado a 5 cm cuello hacia abajo | marcada-en-el-erp · uso-de-la-prenda | 5 |
| 5 Polo Dama | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 5 Polo Dama | Lateral derecho | Manga derecha | 12 | 0803B2 | Logotipo manga derecha | no-variante · uso-de-la-prenda | 16 |
| 5 Polo Dama | Lateral derecho | Manga derecha | 12 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 2 |
| 5 Polo Dama | Lateral izquierdo | Manga izquierda | 10 | 0803B1 | Logotipo manga izquierda | no-variante · uso-de-la-prenda | 15 |
| 5 Polo Dama | Lateral izquierdo | Manga izquierda | 10 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 5 Polo Dama | Frente | Pecho derecho | 12 | 0803A2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 18 |
| 5 Polo Dama | Frente | Pecho izquierdo | 11 | 0803A0 | Bordar logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 18 |
| 50 Mandil Reversible | Frente | Frente centrado | 5 | 0803N6 | Bordar logo centrado arriba de la bolsa | no-variante · uso-de-la-prenda | 1 |
| 50 Mandil Reversible | Frente | Pecho derecho | 4 | 0801HK | Bordar logotipo lado derecho al ras | no-variante · uso-general | 1 |
| 50 Mandil Reversible | Frente | Pecho izquierdo | 11 | 0801SM | Bordar logotipo centrado arriba de la bolsa izquieda vista principal | no-variante · uso-de-la-prenda | 1 |
| 52 Bolsa Lateral | Espalda | Espalda | 11 | 0801VU | Bordar logotipo lado derecho arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 4 |
| 52 Bolsa Lateral | Frente | Pecho derecho | 9 | 0803I1 | Bordar logotipo lado derecho centrado en el frente , a 25cm, de la pretina para abajo | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 52 Bolsa Lateral | Frente | Pecho derecho | 9 | 08014E | Bordar logo lado der a 21cm de la pretina | marcada-en-el-erp · uso-general | 2 |
| 52 Bolsa Lateral | Frente | Pecho izquierdo | 4 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 52 Bolsa Lateral | Frente | Pecho izquierdo | 4 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 3 |
| 53 Filipina Air | Frente | Cuello izquierdo | 2 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 3 |
| 53 Filipina Air | Espalda | Espalda | 6 | 0803Z1 | Bordar logotipo centrado en bata a 5 cm de la costura hacia abajo | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Frente centrado | 2 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 3 |
| 53 Filipina Air | Lateral derecho | Manga derecha | 9 | 08010A | Bordar logotipo manga derecha arriba | no-variante · uso-de-la-prenda | 1 |
| 53 Filipina Air | Lateral derecho | Manga derecha | 9 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-general | 2 |
| 53 Filipina Air | Lateral izquierdo | Manga izquierda | 1 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · unica | 3 |
| 53 Filipina Air | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 3 |
| 53 Filipina Air | Frente | Pecho izquierdo | 9 | 08019X | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 54 Filipina Cool | Frente | Cuello derecho | 2 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 4 |
| 54 Filipina Cool | Frente | Cuello izquierdo | 1 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 4 |
| 54 Filipina Cool | Espalda | Espalda | 2 | 0801N2 | Bordar logotipo centrado en bata entre el boton y la costura de la bata | no-variante · uso-de-la-prenda | 1 |
| 54 Filipina Cool | Espalda | Espalda | 2 | 08030H | Bordar logotipo espalda | no-variante · uso-de-la-prenda | 3 |
| 54 Filipina Cool | Frente | Frente centrado | 2 | 0801IE | Bordar logotipo en pechera | no-variante · unica | 4 |
| 54 Filipina Cool | Lateral derecho | Manga derecha | 10 | 0803W4 | Logotipo bordado manga derecha. | no-variante · uso-de-la-prenda | 4 |
| 54 Filipina Cool | Lateral izquierdo | Manga izquierda | 2 | 0803W3 | Logotipo bordar manda izquierda arriba de la bolsa | no-variante · unica | 4 |
| 54 Filipina Cool | Frente | Pecho derecho | 5 | 0803W2 | Logotipo bordadod lado derecho | no-variante · uso-de-la-prenda | 4 |
| 54 Filipina Cool | Frente | Pecho izquierdo | 5 | 08019X | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 55 Casual Stretch Dama | Espalda | Espalda | 10 | 08012E | Bordar logotipo parte trasera lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 55 Casual Stretch Dama | Frente | Pecho derecho | 6 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 1 |
| 55 Casual Stretch Dama | Frente | Pecho izquierdo | 3 | 0803GP | Bordar logotipo en lado izquierdo a 2 cm de la costura lateral y a 23 cm de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Espalda | Espalda | 13 | 0803K3 | Logotipo lado derecho entre la costura y la pretina | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Frente | Pecho derecho | 7 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-de-la-prenda | 1 |
| 56 Mezclilla Stretch Dama | Frente | Pecho izquierdo | 9 | 0801SO | Lado izquierdo de la bolsa para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Lateral izquierdo | Costado izquierdo | 0 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 2 |
| 58 Mezclilla Caballero | Espalda | Espalda | 2 | 0803K7 | Pantalon logotipo en pretina trasera lado derecho trasera | no-variante · unica | 2 |
| 58 Mezclilla Caballero | Frente | Frente centrado | 9 | 08011T | Bordar logotipo lado izquierdo centrado a 26 cm. de la pretina, de ahi para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Frente centrado | 9 | 0801XS | Lado derecho centrado a 20 cm de la pretina y a 5 del csotado de ahi para abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Pecho derecho | 6 | 0803K3 | Logotipo lado derecho entre la costura y la pretina | no-variante · uso-de-la-prenda | 2 |
| 58 Mezclilla Caballero | Frente | Pecho izquierdo | 13 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 58 Mezclilla Caballero | Frente | Pecho izquierdo | 13 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 1 |
| 59 Casual Dama | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 3 |
| 59 Casual Dama | Espalda | Espalda | 17 | 0803I3 | Logotipo lado derecho bolsa trasera | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 59 Casual Dama | Frente | Frente centrado | 2 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · clave-mas-baja | 3 |
| 59 Casual Dama | Frente | Pecho derecho | 9 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-de-la-prenda | 1 |
| 59 Casual Dama | Frente | Pecho derecho | 9 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 2 |
| 59 Casual Dama | Frente | Pecho izquierdo | 6 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-general | 2 |
| 59 Casual Dama | Frente | Pecho izquierdo | 6 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-de-la-prenda | 1 |
| 6 Dry Action Caballero | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 18 |
| 6 Dry Action Caballero | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 6 Dry Action Caballero | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 19 |
| 6 Dry Action Caballero | Espalda | Espalda | 22 | 0803B8 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 6 Dry Action Caballero | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 19 |
| 6 Dry Action Caballero | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 19 |
| 6 Dry Action Caballero | Lateral izquierdo | Manga izquierda | 11 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 19 |
| 6 Dry Action Caballero | Frente | Pecho derecho | 15 | 0803A2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 6 Dry Action Caballero | Frente | Pecho izquierdo | 13 | 0803A0 | Bordar logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 19 |
| 61 Casual Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 4 |
| 61 Casual Caballero | Espalda | Espalda | 17 | 0803I3 | Logotipo lado derecho bolsa trasera | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 61 Casual Caballero | Frente | Frente centrado | 1 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · unica | 4 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 0803I1 | Bordar logotipo lado derecho centrado en el frente , a 25cm, de la pretina para abajo | no-variante · uso-de-la-prenda | 2 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-general | 1 |
| 61 Casual Caballero | Frente | Pecho derecho | 12 | 0801Z9 | Bordar logotipo lado der. a 2 pul | no-variante · uso-de-la-prenda | 1 |
| 61 Casual Caballero | Frente | Pecho izquierdo | 8 | 08032R | Bordar frete izquierdo del tiro | no-variante · uso-general | 3 |
| 61 Casual Caballero | Frente | Pecho izquierdo | 8 | 0803I0 | Bordar logotipo lado izquierdo centrado a 25 cm de la parte de arriba de la pretina hacia abajo | no-variante · uso-general | 1 |
| 62 Industrial Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803RV | Bordar logotipo lado izquierdo a 10 cm de la costura de la bolsa y a 2cm de la costura del costado | no-variante · unica | 4 |
| 62 Industrial Caballero | Espalda | Espalda | 18 | 0803I3 | Logotipo lado derecho bolsa trasera | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 62 Industrial Caballero | Frente | Frente centrado | 2 | 0801S3 | Pantalon : bordar logo lado izq. a 35 cm. de la pretina, de ahi para abajo y la costura de afuera de la pierna sera el centro | no-variante · clave-mas-baja | 4 |
| 62 Industrial Caballero | Frente | Pecho derecho | 11 | 0803I1 | Bordar logotipo lado derecho centrado en el frente , a 25cm, de la pretina para abajo | no-variante · uso-de-la-prenda | 2 |
| 62 Industrial Caballero | Frente | Pecho derecho | 11 | 08014E | Bordar logo lado der a 21cm de la pretina | no-variante · uso-general | 2 |
| 62 Industrial Caballero | Frente | Pecho izquierdo | 10 | 0803IB | Bordar logotipo lado izquierdo del tiro para abajo | marcada-en-el-erp · unica | 4 |
| 64 Pantalon Enfermera | Espalda | Espalda | 1 | 0803FG | Logo trasero lado der. abajo de elastico | no-variante · unica | 1 |
| 65 Bermuda | Espalda | Espalda | 6 | 08017L | Bordar logotipo lado izquierdo arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 1 |
| 65 Bermuda | Espalda | Espalda | 6 | 0803KA | Bordar logotipo lado derecho arriba de la bolsa trasera centrado | no-variante · uso-de-la-prenda | 2 |
| 65 Bermuda | Frente | Pecho derecho | 2 | 0801LH | Bordar logotipo lado derecho centrado en el frente , de la bolsa para abajo. | no-variante · uso-de-la-prenda | 3 |
| 65 Bermuda | Frente | Pecho izquierdo | 3 | 0803LQ | Logotipo lado izquierdo frente bolsa | no-variante · unica | 3 |
| 66 Casaca | Espalda | Espalda | 7 | 0803S6 | Logotipo bordado espalda centrado a 10cm del cuello | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Frente centrado | 4 | 0803R7 | Bordar logotipo en pecho | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Pecho derecho | 5 | 0803S2 | Logotipo bordado lado derecho | no-variante · uso-general | 4 |
| 66 Casaca | Frente | Pecho izquierdo | 4 | 0803S0 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 4 |
| 67 Pantalon Camarista | Espalda | Espalda | 1 | 0801EQ | Bordar logotipo lado derecho, parte trasera a 6cm de la pretina | no-variante · unica | 1 |
| 67 Pantalon Camarista | Frente | Pecho derecho | 1 | 08030U | Bordar logotipo en lado derecho a 2 cm de la costura laterial y a 23 cm de la pretina hacia abajo | no-variante · unica | 1 |
| 67 Pantalon Camarista | Frente | Pecho izquierdo | 2 | 0801SF | Bordar frente izq del tiro | no-variante · uso-de-la-prenda | 1 |
| 68 Pantalon Chef | Espalda | Espalda | 5 | 0801QG | Bordar logo parte trasera izquerda | no-variante · uso-de-la-prenda | 5 |
| 68 Pantalon Chef | Espalda | Espalda | 5 | 0801HL | Bordar lado izquierdo a 5 cm del elastico | no-variante · uso-de-la-prenda | 1 |
| 68 Pantalon Chef | Frente | Pecho derecho | 2 | 0801GB | Logotipo lado derecho frente bol | no-variante · unica | 6 |
| 68 Pantalon Chef | Frente | Pecho izquierdo | 3 | 08019H | Bordar logotipo lado izquierdo centrado a 32cm de la pretinapara arriba | no-variante · uso-de-la-prenda | 5 |
| 68 Pantalon Chef | Frente | Pecho izquierdo | 3 | 08017M | Logotipo lado izquierdo frente bol | no-variante · uso-de-la-prenda | 1 |
| 69 Turbante | Espalda | Espalda | 2 | 0801Q8 | Turbante: bordar logotipo en la parte trasera del inicio de la pinza hacia arriba. | no-variante · clave-mas-baja | 2 |
| 69 Turbante | Frente | Frente centrado | 2 | 0801TU | Logotipo enfrente centrado | no-variante · unica | 2 |
| 69 Turbante | Frente | Pecho derecho | 6 | 0801KX | Logo en la bastilla enfrente | no-variante · uso-de-la-prenda | 2 |
| 69 Turbante | Frente | Pecho izquierdo | 3 | 0801TS | Logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 7 Polo Caballero | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 17 |
| 7 Polo Caballero | Frente | Cuello derecho | 3 | 08032V | Bordar logo lado der en el pico del cuello | no-variante · uso-de-la-prenda | 1 |
| 7 Polo Caballero | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 18 |
| 7 Polo Caballero | Espalda | Espalda | 20 | 0803B8 | Logotipo espalda centrado | marcada-en-el-erp · uso-general | 18 |
| 7 Polo Caballero | Frente | Frente centrado | 4 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 18 |
| 7 Polo Caballero | Lateral derecho | Manga derecha | 13 | 0801EX | Bordado logo manga derecha | no-variante · uso-general | 1 |
| 7 Polo Caballero | Lateral derecho | Manga derecha | 13 | 0803B2 | Logotipo manga derecha | no-variante · uso-de-la-prenda | 17 |
| 7 Polo Caballero | Lateral izquierdo | Manga izquierda | 10 | 0803B1 | Logotipo manga izquierda | marcada-en-el-erp · uso-general | 18 |
| 7 Polo Caballero | Frente | Pecho derecho | 15 | 0803A2 | Logotipo lado derecho | marcada-en-el-erp · uso-general | 18 |
| 7 Polo Caballero | Frente | Pecho izquierdo | 12 | 0803A0 | Bordar logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 18 |
| 71 Gorro Chef Oriental | Frente | Frente centrado | 2 | 0801BB | Logotipo enfrente centrado | no-variante · unica | 3 |
| 71 Gorro Chef Oriental | Frente | Pecho derecho | 3 | 0801YN | Logotipo lado derecho | no-variante · unica | 3 |
| 71 Gorro Chef Oriental | Frente | Pecho izquierdo | 2 | 0801KU | Logotipo lado izquierdo | no-variante · unica | 3 |
| 74 Filipina Ultra Light | Frente | Cuello derecho | 3 | 08016U | Cuello lado derecho | no-variante · unica | 4 |
| 74 Filipina Ultra Light | Frente | Cuello izquierdo | 1 | 0801Z0 | Bordar logotipo en el cuello lado izquierdo | no-variante · unica | 4 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801AP | Espalda centrado | no-variante · uso-de-la-prenda | 2 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801N9 | Bordar logotipo en bata a 7 cm del cuello hacia abajo centrado | no-variante · uso-de-la-prenda | 1 |
| 74 Filipina Ultra Light | Espalda | Espalda | 8 | 0801I3 | Bordar logotipo en espalda a 3 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 74 Filipina Ultra Light | Frente | Frente centrado | 2 | 0801V7 | Filipina ultra light. bordar logotipo centrado en el pecho de la solapa izquierda. | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Lateral derecho | Manga derecha | 7 | 0801L6 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Lateral izquierdo | Manga izquierda | 4 | 0801XP | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Frente | Pecho derecho | 5 | 0801PS | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 4 |
| 74 Filipina Ultra Light | Frente | Pecho izquierdo | 6 | 08013Z | Bordar logotipo frente izquierdo | no-variante · uso-de-la-prenda | 4 |
| 75 Filipina Mahi | Frente | Cuello derecho | 2 | 0801JH | Bordar logotipo lado derecho del cuello | no-variante · unica | 1 |
| 75 Filipina Mahi | Frente | Cuello izquierdo | 1 | 0801G3 | Bordar logotipo en el cuello lado izquerdo | no-variante · unica | 1 |
| 75 Filipina Mahi | Espalda | Espalda | 7 | 0801OB | Bordar logotipo en espalda centrado a 10 cm del cuello hacia abajo sellando | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Frente centrado | 2 | 0803DH | Bordar logotipo lado izquierdo a 5cm de la costura del hombro y centrado en el espacio de la vista y la sisa | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Lateral derecho | Manga derecha | 6 | 0801VA | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Lateral izquierdo | Manga izquierda | 2 | 0801WR | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Pecho derecho | 7 | 08013A | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 1 |
| 75 Filipina Mahi | Frente | Pecho izquierdo | 2 | 0801RV | Bordar logotipo frente lado izquierdo | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Frente | Cuello derecho | 2 | 08012R | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Frente | Cuello izquierdo | 1 | 08011A | Bordar logotipo cuello lado izquierdo | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Espalda | Espalda | 6 | 0801FW | Bordar logotipo en espalda centrado a 15 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Lateral derecho | Manga derecha | 3 | 0801KI | Bordar logotipo manga derecha sobre la bolsa sellandola | no-variante · unica | 1 |
| 77 Filipina Paris Dama | Lateral izquierdo | Manga izquierda | 5 | 0801RB | Bordar logotipo manga izquierda sobre la bolsa sellandola | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Frente | Pecho derecho | 6 | 0801F8 | Bordar logottipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 77 Filipina Paris Dama | Frente | Pecho izquierdo | 3 | 080189 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 1 |
| 78 Filipina Basica Dama | Frente | Cuello derecho | 1 | 0801XR | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Frente | Cuello izquierdo | 1 | 08015I | Bordar logotipo en cuello lado izquierdo | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Espalda | Espalda | 2 | 0801ZY | Bordar logotipo en espalda centrado | no-variante · uso-general | 1 |
| 78 Filipina Basica Dama | Frente | Frente centrado | 1 | 0801PX | Bordar logotipo en pechera | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Lateral derecho | Manga derecha | 2 | 0801QO | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Lateral izquierdo | Manga izquierda | 2 | 0801PK | Bordar logotipo manga izquierda a 1cm de la costura hacia arriba sobre la bolsa sellandola. | no-variante · uso-general | 1 |
| 78 Filipina Basica Dama | Frente | Pecho derecho | 2 | 0801TV | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 78 Filipina Basica Dama | Frente | Pecho izquierdo | 2 | 0801O0 | Bordar logotipo lado izquierdo | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Cuello derecho | 1 | 0801VQ | Bordar logotipo cuello lado derecho | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Cuello izquierdo | 1 | 0801EC | Bordar logo cuello izquierdo | no-variante · unica | 1 |
| 79 Filipina Lady | Espalda | Espalda | 2 | 0801FQ | Bordar logotipo en la bata centrado | no-variante · clave-mas-baja | 1 |
| 79 Filipina Lady | Frente | Frente centrado | 3 | 0801ED | Bordar logotipo en la pechera | no-variante · unica | 1 |
| 79 Filipina Lady | Lateral derecho | Manga derecha | 1 | 0801XC | Bordar logotipo manga derecha | no-variante · unica | 1 |
| 79 Filipina Lady | Lateral izquierdo | Manga izquierda | 2 | 08018O | Bordar logotipo manga izquierda en la bolsa | no-variante · clave-mas-baja | 1 |
| 79 Filipina Lady | Frente | Pecho derecho | 1 | 0801L7 | Bordar logotipo lado derecho | no-variante · unica | 1 |
| 79 Filipina Lady | Frente | Pecho izquierdo | 2 | 0801Y0 | Bordar logotipo lado izquierdo | no-variante · clave-mas-baja | 1 |
| 8 Quirurgico Basico Caballero | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 9 |
| 8 Quirurgico Basico Caballero | Espalda | Espalda | 9 | 0801JJ | Bordar logotipo centrado debajo de la bata a 6 cm del cuello. | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Frente centrado | 2 | 0801RX | Logotipo bordado centrado 1cm abajo de la bolsa lateral derecha | no-variante · clave-mas-baja | 9 |
| 8 Quirurgico Basico Caballero | Lateral derecho | Manga derecha | 5 | 0801HP | Logotipo manga derecha | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Lateral izquierdo | Manga izquierda | 6 | 0801HO | Logotipo manga izquierda | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Pecho derecho | 7 | 0801DT | Bordar logotipo lado derecho | no-variante · uso-general | 9 |
| 8 Quirurgico Basico Caballero | Frente | Pecho izquierdo | 10 | 0801HM | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 9 |
| 80 Chaleco Plastificado Dama | Frente | Cuello derecho | 1 | 0801GZ | Bordar logotipo en cuello lado derecho a 3 cm del cierre | no-variante · unica | 1 |
| 80 Chaleco Plastificado Dama | Espalda | Espalda | 8 | 08017D | Bordar logotipo en espalda 2do gajo | no-variante · uso-de-la-prenda | 1 |
| 80 Chaleco Plastificado Dama | Frente | Pecho derecho | 6 | 08010C | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 1 |
| 80 Chaleco Plastificado Dama | Frente | Pecho izquierdo | 8 | 0801IF | Bordar logotipo lado izquierdo centrado en el gajo | no-variante · uso-de-la-prenda | 1 |
| 82 Pescador | Frente | Cuello derecho | 3 | 080150 | Bordar logotipo lado derecho en el cuello | no-variante · uso-de-la-prenda | 2 |
| 82 Pescador | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 82 Pescador | Frente | Cuello izquierdo | 3 | 0801H6 | Bordar logotipo lado izq en el cuello | no-variante · uso-de-la-prenda | 2 |
| 82 Pescador | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 82 Pescador | Espalda | Espalda | 12 | 080138 | Bordar logotipo a 5 cm del cuello hacia abajo sellando la solapa. | no-variante · uso-de-la-prenda | 1 |
| 82 Pescador | Espalda | Espalda | 12 | 0801F3 | Bordar logotipo centrado en la bata sellandola | no-variante · uso-de-la-prenda | 3 |
| 82 Pescador | Lateral derecho | Manga derecha | 10 | 0801X1 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 4 |
| 82 Pescador | Lateral izquierdo | Manga izquierda | 10 | 0801DE | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 4 |
| 82 Pescador | Frente | Pecho derecho | 9 | 0801VK | Bordar logotipo lado derecho arriba de la etiqueta unitam | no-variante · uso-de-la-prenda | 4 |
| 82 Pescador | Frente | Pecho izquierdo | 11 | 0801B9 | Bordar logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 4 |
| 83 Polo Prime Caballero | Frente | Cuello derecho | 3 | 0803XE | Bordar logotipo cuello lado derecho a 2cm del pico centrado | no-variante · uso-de-la-prenda | 4 |
| 83 Polo Prime Caballero | Frente | Cuello derecho | 3 | 080112 | Bordar logotipo cuello lado derecho | no-variante · uso-de-la-prenda | 2 |
| 83 Polo Prime Caballero | Frente | Cuello izquierdo | 3 | 08011R | Bordar logotipo cuello lado izquierdo | no-variante · uso-general | 6 |
| 83 Polo Prime Caballero | Espalda | Espalda | 18 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 5 |
| 83 Polo Prime Caballero | Espalda | Espalda | 18 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-de-la-prenda | 1 |
| 83 Polo Prime Caballero | Frente | Frente centrado | 3 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 6 |
| 83 Polo Prime Caballero | Lateral derecho | Manga derecha | 13 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Lateral izquierdo | Manga izquierda | 15 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Frente | Pecho derecho | 10 | 0801TB | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 83 Polo Prime Caballero | Frente | Pecho izquierdo | 16 | 0801KC | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Cuello derecho | 2 | 080112 | Bordar logotipo cuello lado derecho | no-variante · unica | 6 |
| 84 Polo Prime Dama | Frente | Cuello izquierdo | 2 | 08011R | Bordar logotipo cuello lado izquierdo | no-variante · unica | 6 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 4 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0803B5 | Bordar logotipo centrado en espalda a 4 cm. del cuello de ahí para abajo. | no-variante · uso-general | 1 |
| 84 Polo Prime Dama | Espalda | Espalda | 18 | 0801HZ | Bordar logotipo espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 84 Polo Prime Dama | Frente | Frente centrado | 2 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · uso-general | 6 |
| 84 Polo Prime Dama | Lateral derecho | Manga derecha | 11 | 0801EX | Bordado logo manga derecha | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Lateral izquierdo | Manga izquierda | 11 | 0801EU | Bordado logo manga izquierda | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Pecho derecho | 10 | 0801TB | Bordar logotipo lado derecho | no-variante · uso-de-la-prenda | 6 |
| 84 Polo Prime Dama | Frente | Pecho izquierdo | 15 | 0801KC | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 6 |
| 86 Quirurgico Basico Dama | Lateral izquierdo | Costado izquierdo | 1 | 0803QC | Logotipo lado izq. 26 cm hacia arriba | no-variante · unica | 5 |
| 86 Quirurgico Basico Dama | Espalda | Espalda | 6 | 08010K | Bordar logotipo espalda centrado a 6 cm del cuello. | marcada-en-el-erp · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Frente | Frente centrado | 1 | 0801RX | Logotipo bordado centrado 1cm abajo de la bolsa lateral derecha | no-variante · unica | 5 |
| 86 Quirurgico Basico Dama | Lateral derecho | Manga derecha | 5 | 0801H3 | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Lateral izquierdo | Manga izquierda | 6 | 0801JG | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Frente | Pecho derecho | 8 | 0801FZ | Bordar logo lado derecho | no-variante · uso-de-la-prenda | 5 |
| 86 Quirurgico Basico Dama | Frente | Pecho izquierdo | 7 | 080199 | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 5 |
| 87 Bata Larga Para Doctora | Frente | Cuello derecho | 2 | 0801X3 | Bordar logotipo cuello lado derecho | no-variante · unica | 2 |
| 87 Bata Larga Para Doctora | Frente | Cuello izquierdo | 2 | 0801FU | Bordar logotipo cuello lado izquierdo | no-variante · unica | 2 |
| 87 Bata Larga Para Doctora | Espalda | Espalda | 2 | 0801AM | Bordar logotipo espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Lateral derecho | Manga derecha | 6 | 0801NH | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Lateral izquierdo | Manga izquierda | 4 | 080121 | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Frente | Pecho derecho | 4 | 08018A | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 2 |
| 87 Bata Larga Para Doctora | Frente | Pecho izquierdo | 6 | 0801SL | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 89 Filipina Manga Corta | Frente | Cuello derecho | 1 | 0803FZ | Logotipo en el cuello lado derecho | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Frente | Cuello izquierdo | 1 | 0803FY | Logotipo en el cuello lado izq | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Espalda | Espalda | 4 | 0801J1 | Bordar lgogo en espalda | no-variante · uso-de-la-prenda | 3 |
| 89 Filipina Manga Corta | Frente | Frente centrado | 1 | 0801AS | Bordar logotipo centrado en el pecho de la solapa izquierda | no-variante · unica | 3 |
| 89 Filipina Manga Corta | Lateral derecho | Manga derecha | 5 | 080149 | Bordar logotipo en manga derecha | no-variante · uso-de-la-prenda | 3 |
| 89 Filipina Manga Corta | Lateral izquierdo | Manga izquierda | 2 | 0801JE | Bordar logotipo manga izquierda arriba de la bolsa | no-variante · uso-general | 3 |
| 89 Filipina Manga Corta | Frente | Pecho derecho | 5 | 0801WA | Bordar logotipo frente lado derecho | no-variante · uso-general | 1 |
| 89 Filipina Manga Corta | Frente | Pecho derecho | 5 | 0801LX | Bordar logotipo frente lado derecho arriba | no-variante · uso-de-la-prenda | 2 |
| 89 Filipina Manga Corta | Frente | Pecho izquierdo | 4 | 0801FV | Bordar logotipo frente izquierdo arriba de la bolsa | no-variante · uso-de-la-prenda | 3 |
| 9 Overol | Frente | Cuello derecho | 1 | 0803F9 | Logotipo lado derecho cuello | no-variante · unica | 38 |
| 9 Overol | Frente | Cuello izquierdo | 1 | 0803G0 | Logotipo lado izquierdo cuello | no-variante · unica | 38 |
| 9 Overol | Espalda | Espalda | 18 | 0803G6 | Logotipo espalda centrado | no-variante · uso-de-la-prenda | 32 |
| 9 Overol | Espalda | Espalda | 18 | 0803G9 | Bordar logotipo en espalda centrado a 7cm del cuello hacia abajo | no-variante · uso-general | 2 |
| 9 Overol | Espalda | Espalda | 18 | 0803G4 | Logotipo centrado 5 cms. cuello | no-variante · uso-de-la-prenda | 4 |
| 9 Overol | Frente | Frente centrado | 3 | 08017B | Bordar logo a 1cm abajo de la bolsa der. centrado | no-variante · unica | 38 |
| 9 Overol | Lateral derecho | Manga derecha | 10 | 0803F0 | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 38 |
| 9 Overol | Lateral izquierdo | Manga izquierda | 10 | 0803E9 | Logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 38 |
| 9 Overol | Frente | Pecho derecho | 9 | 0803E2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 38 |
| 9 Overol | Frente | Pecho izquierdo | 10 | 0803E0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 38 |
| 90 Mandil Tipo Mesero | Frente | Frente centrado | 6 | 08019L | Bordar logotipo en el pecho a 7cm de la costura | no-variante · uso-de-la-prenda | 1 |
| 90 Mandil Tipo Mesero | Frente | Pecho derecho | 1 | 08077O | Bordar logo en la bastilla superior lado derecho | no-variante · unica | 1 |
| 91 Polo Manga Larga | Frente | Cuello derecho | 3 | 0803B4 | Logotipo en cuello lado derecho | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Frente | Cuello izquierdo | 3 | 0803B3 | Logotipo en cuello lado izquiero | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801PA | Bordar logotipo centrado en espalda a 4 cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801IW | Bordar logotipo esplada a 7cm del cuello hacia abajo | no-variante · uso-general | 2 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801NC | Bordar logotipo centrado a 20cm del cuello hacia abajo | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 0801VS | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 2 |
| 91 Polo Manga Larga | Espalda | Espalda | 13 | 080198 | Bordar logotipo centrado en espalda a 9 cm. del cuello | no-variante · uso-de-la-prenda | 1 |
| 91 Polo Manga Larga | Frente | Frente centrado | 1 | 0801BX | Bordar logotipo en pecho centrado a 3 cm de la plaqueta hacia abajo | no-variante · unica | 7 |
| 91 Polo Manga Larga | Lateral derecho | Manga derecha | 6 | 0801LJ | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 7 |
| 91 Polo Manga Larga | Lateral izquierdo | Manga izquierda | 7 | 0801XU | Bordar logotipo en manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 91 Polo Manga Larga | Frente | Pecho derecho | 8 | 080109 | Bordar logotipo frente lado derecho | no-variante · uso-general | 7 |
| 91 Polo Manga Larga | Frente | Pecho izquierdo | 12 | 0801A2 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 7 |
| 92 Gabardina | Espalda | Espalda | 9 | 0801AN | Bordar logotipo centrado en la bata | marcada-en-el-erp · uso-de-la-prenda | 3 |
| 92 Gabardina | Lateral derecho | Manga derecha | 3 | 08014A | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Lateral izquierdo | Manga izquierda | 3 | 08012N | Bordar logotipo manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Frente | Pecho derecho | 7 | 0801K1 | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 3 |
| 92 Gabardina | Frente | Pecho izquierdo | 7 | 0801YK | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 93 Linea de Oro | Frente | Cuello derecho | 3 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-de-la-prenda | 5 |
| 93 Linea de Oro | Frente | Cuello derecho | 3 | 0803Q2 | Bordar logotipo en cuello lado derecho a 2cm de la orilla y centrado en el mismo. | no-variante · uso-general | 2 |
| 93 Linea de Oro | Frente | Cuello izquierdo | 3 | 0803Q1 | Bordar logotipo en cuello lado izquierdo a 2cm de la orilla y centrado en el mismo | no-variante · uso-general | 3 |
| 93 Linea de Oro | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-de-la-prenda | 4 |
| 93 Linea de Oro | Espalda | Espalda | 27 | 0803R2 | Logotipo espalda centrado | marcada-en-el-erp · uso-de-la-prenda | 6 |
| 93 Linea de Oro | Espalda | Espalda | 27 | 0803R1 | Parte inferior de la bata a 1cm de la costura | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 93 Linea de Oro | Lateral derecho | Manga derecha | 15 | 0801YZ | Logotipo manga derecha | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 93 Linea de Oro | Lateral izquierdo | Manga izquierda | 16 | 0803P3 | :bordar logotipo manga izquierda | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 93 Linea de Oro | Frente | Pecho derecho | 15 | 0803O2 | Logotipo lado derecho | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 93 Linea de Oro | Frente | Pecho izquierdo | 18 | 0803O0 | Logotipo lado izquierdo | marcada-en-el-erp · uso-de-la-prenda | 7 |
| 95 Bata Corta Caballero | Frente | Cuello derecho | 2 | 0801SU | Logotipo lado derecho en cuello | no-variante · uso-general | 2 |
| 95 Bata Corta Caballero | Espalda | Espalda | 9 | 0803Y3 | Logotipo centrado espalda | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Lateral derecho | Manga derecha | 3 | 0803Y0 | Logotipo bordado manga derecha | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Lateral izquierdo | Manga izquierda | 4 | 0803C8 | Logotipo bordado manga izquierda | no-variante · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Frente | Pecho derecho | 10 | 0801JW | Logotipo bordado lado derecho | marcada-en-el-erp · uso-de-la-prenda | 2 |
| 95 Bata Corta Caballero | Frente | Pecho izquierdo | 5 | 0801MU | Bordar logotipo lado izquierdo | no-variante · uso-de-la-prenda | 2 |
| 96 Chamarra Alta Visibilidad | Espalda | Espalda | 4 | 08010D | Bordar logotipo centrado en en espalda | marcada-en-el-erp · uso-de-la-prenda | 1 |
| 96 Chamarra Alta Visibilidad | Lateral derecho | Manga derecha | 1 | 080144 | Bordar logotipo en manga derecha | no-variante · unica | 1 |
| 96 Chamarra Alta Visibilidad | Lateral izquierdo | Manga izquierda | 1 | 080178 | Bordar logotipo en manga izquierda | no-variante · unica | 1 |
| 96 Chamarra Alta Visibilidad | Frente | Pecho derecho | 4 | 080191 | Bordar logotipo lado derecho alineado a la bolsa izquierda | no-variante · uso-de-la-prenda | 1 |
| 96 Chamarra Alta Visibilidad | Frente | Pecho izquierdo | 1 | — |  | sin principal · El ERP no tiene una posición de logotipo en esta zona para esta prenda. | 1 |
| 97 Cuello Redondo Manga Larga | Espalda | Espalda | 7 | 0803B7 | Bordar logotipo en espalda a 10 cm del cuello de ahi para abajo | no-variante · uso-de-la-prenda | 2 |
| 97 Cuello Redondo Manga Larga | Espalda | Espalda | 7 | 0801VS | Bordar logotipo en espalda centrado | no-variante · uso-de-la-prenda | 1 |
| 97 Cuello Redondo Manga Larga | Lateral derecho | Manga derecha | 6 | 0801LJ | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Lateral izquierdo | Manga izquierda | 6 | 0801XU | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Frente | Pecho derecho | 6 | 080109 | Bordar logotipo frente lado derecho | no-variante · uso-de-la-prenda | 3 |
| 97 Cuello Redondo Manga Larga | Frente | Pecho izquierdo | 9 | 0801A2 | Bordar logotipo frente lado izquierdo | no-variante · uso-de-la-prenda | 3 |
| 98 Pescador Fortlauder ML | Frente | Cuello derecho | 2 | 0801YE | Bordar logotipo cuello derecho | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Cuello izquierdo | 3 | 08017P | Bordar logotipo cuello izquierdo | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Espalda | Espalda | 8 | 0801QQ | Bordar logotipo en espalda a 4cm del cuello sellando la solapa | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Lateral derecho | Manga derecha | 7 | 0803XV | Bordar logotipo manga derecha | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Lateral izquierdo | Manga izquierda | 8 | 08034K | Bordar logotipo en manga izquierda | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Pecho derecho | 7 | 08013S | Bordar logotipo lado derecho centrado al boton de la bolsa y alineado a la parte de abajo de la etiqueta | no-variante · uso-de-la-prenda | 1 |
| 98 Pescador Fortlauder ML | Frente | Pecho izquierdo | 5 | 08013R | Bordar logotipo lado izquierdo 1cm arriba de la etiqueta unitam centrado en la bolsa | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Cuello derecho | 2 | 08032W | Bordar logotipo en pico el cuello lado derecho | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Frente | Cuello izquierdo | 3 | 08038P | Logotipo lado izquierdo en el pico | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Espalda | Espalda | 9 | 0801QQ | Bordar logotipo en espalda a 4cm del cuello sellando la solapa | no-variante · uso-general | 1 |
| 99 Pescador Fortlauder MC | Lateral derecho | Manga derecha | 4 | 0801UN | Fortlauder: bordar logotipo manga derecha. | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Lateral izquierdo | Manga izquierda | 5 | 08030Y | Bordar logotipo manga izquierda del ras de la costura de la bastilla hacia arriba | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Pecho derecho | 5 | 08013S | Bordar logotipo lado derecho centrado al boton de la bolsa y alineado a la parte de abajo de la etiqueta | no-variante · uso-de-la-prenda | 1 |
| 99 Pescador Fortlauder MC | Frente | Pecho izquierdo | 5 | 08013R | Bordar logotipo lado izquierdo 1cm arriba de la etiqueta unitam centrado en la bolsa | no-variante · uso-de-la-prenda | 1 |
