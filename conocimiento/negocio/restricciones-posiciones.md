# Restricciones de posiciones y vistas («¿Dónde va?»)

Leído el 2026-10-05 del código del NT (`NT-ventas`) y de la base viva (`sys.sql_modules`,
solo SELECT). Código: `src/lib/erp/restricciones-posiciones.ts`. Prueba:
`evals/datos/reglas-restricciones-posiciones.ts`.

## Matriz

| # | Regla | Fuente | Antes | Ahora | UI |
|---|---|---|---|---|---|
| 1 | Posición con `Estatus = 2` (BAJA) nunca se ofrece | `spu_RegionesPrendaPosic_Sel`, rama bordado: `pt.Estatus = 1`; medidas: `pp.Estatus=1` | El SP ya filtraba; las medidas de BAJA se colaban si venían de copia | `medidasDeLaPrenda` descarta `estatus ≠ 1` | No aparece |
| 2 | Sublíneas 05 (impreso) y 09 (vinil) fuera del bordado | mismo SP: `lin.sblin NOT IN ('05','09')` | Solo 05 vía `SUBLINEAS_QUE_NO_SE_BORDAN` | `seOfrece` cubre 05 y 09 | No aparece |
| 3 | La medida máxima es por **tipo de prenda**, talla y giro | 3.er result set del SP: join por clase+lín+sublín+clave, **sin** `Id_TipoPrenda` ni `Girado` (camisa 13 recibe 13 632 renglones) | `medidaDelErp` tomaba el mayor de TODA la clase: tope inflado con medidas de otras camisas | `use-mapa-del-erp` filtra por `idTipoPrenda`, activa y mismo giro antes de medir | El tope/aro de la posición es el de esa prenda |
| 4 | `@pIdTipoLogo` = tipo del logo | `UscImagenPrendaPosicion.cs:276`; catálogo `pvuCatTipoLogotipo` (1 Bordado, 2 Aplicación, 3 Impreso, 4 Parche, 5 Gorra, 6 Pin, 7 Dry action, 8 Vinil) | Default fijo **6 = Pin** | Default 1 (Bordado); el hook manda el del logo (`LogoDelPedido`) | — |
| 5 | `@pGirado` (posiciones, VARCHAR) | `UscImagenPrendaPosicion.cs:255-266` | «2» fijo | «3» impreso/vinil, «1» girado, «2» no | — |
| 6 | `@pBordado3D` (posiciones) | `UscImagenPrendaPosicion.cs:269-273`; SP: 1 = solo `obs LIKE '%3D%'`, 2 = solo no-3D, 0 = todas | 2 fijo | 1 si el tamaño dice «3D», si no 2 | Un logo 3D ve solo posiciones 3D |
| 7 | `@pTipoMediano` | `UscImagenPrendaPosicion.cs:276` (pasa 0 literal) | 0 | 0 (confirmado) | — |
| 8 | Vistas: `@pGirado` 0/1/3 y `@pBordado3D` 0/1 | `UscImagenPrendaPosicion.cs:125-162`; `spu_VistasClase_Lkp` (3 = todas las vistas; si no, solo vistas con posiciones `Estatus<>2`) | 0 / 0 fijos | `parametrosDeVistas(logo)` | Solo vistas con lugares bordables |
| 9 | Una posición no se repite en la misma partida (lín+sublín+clave) | `PedidoItem.cs:1019-1031` `ExistePersonalizacion`; aviso `UscLogotipoEdit.cs:844` | Sin regla explícita | `yaOcupada(ocupadas, clave)` | Pendiente de enganchar: el «+posiciones» debe atenuar la ocupada |
| 10 | Máximo de posiciones por prenda | Buscado en NT y base: **no existe** | — | `SIN_REGLA_EN_EL_NT` lo declara | Sin tope inventado |
| 11 | Regiones incompatibles | Buscado: **no existe** (salvo aplicación, id 2: sin Cuello/Bastilla y sin Manga fuera de camisa/blusa/overol, en el SP) | — | Declarado | — |
| 12 | Regiones que la foto no sabe dibujar se dicen | Prueba viva (abajo) | Se omitían en silencio (`regionesSinFila` solo para depurar) | `avisoDeRegionesSinVista` | Pendiente: renglón corto «Sin vista para: …» |

## Vistas por prenda (en vivo, bordado plano, girado «2», 3D 2)

Todas las prendas probadas tienen 2 vistas, salvo gorra (4); `VISTAS_MAXIMAS = 4` alcanza.

| Prenda (clase, tipo) | Vistas | Regiones sin fila en la foto |
|---|---|---|
| Camisa casual (PT_CAMISA, 13) | frente, espalda | Puño izq./der. |
| Polo caballero (PT_PLAYERA, 7) | frente, espalda | — |
| Cuello redondo (PT_PLAYERA, 39) | frente, espalda | — |
| Pantalón casual cab. (PT_PANTALN, 61) | frente, espalda | Costados, Pretina. **Mal mapeo:** «Lado Derecho/Izquierdo» cae en «Pecho»; 5 regiones de la espalda se funden en «Espalda» |
| Gorra polo (PT_GORRA, 29) | frente, espalda, derecho, izquierdo | **Frente, Frente der./izq., Derecho, Izquierdo**: la gorra solo conserva «Espalda» del ERP |
| Bata laboratorio (PT_BATA, 22) | frente, espalda | — |
| Overol (PT_OVEROL, 9) | frente, espalda | Puños, Piernas, Bajo bolsa derecha |

## Pendiente (no cerrado en esta pasada)

- `topeDeLaPosicion` / `topeDeLaPosicionElegida` (`aro-posicion`) y `posicionesMarcadas` /
  `posicionDeClave` (resumen, PDF) siguen resolviendo desde la copia: una clave que solo
  existe en el ERP no encuentra tope ni nombre. Necesitan recibir `medidaDe` del hook.
- `filaDeRegionDelErp` necesita filas para pantalón (pierna, costado, pretina) y gorra
  (frente, lados); hasta entonces el aviso de la fila 12 es lo honesto.
- Que el editor pase el `LogoDelPedido` real a `useMapaDelErp` (hoy usa el default).
