# Las tres medidas del bordado (Chico ≤ 13 · Mediano ≤ 20 · Grande ≤ 28)

Orden de Diego, 2026-11-25 (noche): «Los logotipos sólo tienen 3 medidas: CHICO que es máximo
hasta 13 cm, MEDIANO de 13 a 20 cm y GRANDE hasta 28 cm… para pecho izquierdo o derecho sólo
existe técnicamente BORDADO CHICO, porque su aro llega máximo a 13 cm.»

## Lo que dice el código del NT

| # | Hecho | Evidencia | Estado |
| - | ----- | --------- | ------ |
| 1 | El tamaño se **deriva** de `tamanoMayor = max(Ancho, Alto)`; no se captura | `ManualMedidasEditor.cs:1831` | VERIFICADO |
| 2 | Bordado y familia (TipoLogotipo 1, 2, 5, 7): `≤ 13` → IdTamaño 4 Chico; `> 13 && ≤ 20` → 3 Mediano; `> 20` → 2 Grande. **Sin techo** para Grande y sin Extra Grande | `ManualMedidasEditor.cs:1832-1850` | VERIFICADO |
| 3 | Ojo: el Chico de bordado compara `Ancho <= 13` (no el lado mayor), pero como los tres `if` no son `else if` el último que cumple gana: neto, lado mayor ≤ 13 | `ManualMedidasEditor.cs:1834` | VERIFICADO |
| 4 | Impreso (3) y vinil (8) sí tienen techo por renglón (36×38 / 38×58 impreso; 27×22 vinil); no aplica a bordado | `ManualMedidasEditor.cs:1851-1886` | VERIFICADO |
| 5 | Los aros del ERP son lista cerrada **5.5, 8.5, 11, 13 y 28 cm**: 28 es el aro más grande | `BD/Stored Procedures/spu_MedidasAros_Lkp.sql` | VERIFICADO |
| 6 | `ObtieneAroPorMedida`: toda medida de más de 28 cm se asigna al aro de 28 (no se rechaza) | `ManualMedidasEditor.cs:849-876` (`:870-872`) | VERIFICADO |
| 7 | El combo de tamaño sólo valida a mano «No puede Exceder de 13 CM … para el tamaño Chico» | `AccionesLogotipos.cs:3010-3030` | VERIFICADO |
| 8 | Precio y artículo por tamaño: `LG001A` Chico, `LG001C` Mediano, `LG001B` Grande (bordado) | `datos-reales/catalogo-bordado/tamanos_logotipos.csv` | VERIFICADO en datos |

## Conclusión

- **13 y 20 son del ERP** (umbrales de `CalculaTamanoLogotipo`).
- **28 como tope del Grande NO está en `CalculaTamanoLogotipo`** (ahí Grande es `> 20` sin techo).
  El número 28 sí existe en el ERP, pero como **el aro más grande** (#5, #6). Como regla de
  tamaño —«nada de bordado arriba de 28»— **es orden de Diego del 2026-11-25**, coherente con
  que no hay bastidor de más de 28.
- El tamaño que **existe en una posición** depende de su máximo (aro/medida de esa posición,
  talla y modelo, `ValidaMedidaPosicionTalla`, `ManualMedidasEditor.cs:2797-2869`): pecho con aro
  13 → sólo Chico; máximo 18 → Chico y Mediano (Mediano hasta 18); 28 o más → los tres
  (Grande hasta 28). Esto es la consecuencia de #2 + la medida de la posición; el ERP no tiene
  un catálogo «tamaños por posición».

## Dónde vive en la plataforma

- `src/lib/bordado.ts`: `RANGO_DE_TAMANO`, `tamanoPorLadoMayor`, `tamanosQueCaben`,
  `cmDeTamano` (= `min(maxCm, hasta)` o null si el tamaño no existe ahí), `cmQueSePinta`.
- `src/lib/medida-libre.ts`: `tamanoPorTarjetas`/`medidaSugerida` con las tarjetas de rango.
- `src/components/flujo/paso3/MenuDeTamano.tsx`: sólo ofrece los tamaños que existen.
- El cobro (escalón, artículo `LG001A/C/B`) sigue saliendo de `clasificarMedida`
  (`CalculaTamanoLogotipo`); no cambió.
- Reglas: `evals/datos/reglas-medida-libre.ts`, `reglas-menu-de-tamano.ts`,
  `reglas-escala-del-bordado.ts`.

Sustituye: las tarjetas escaladas `maxCm × 0.65 / 0.82 / 1` (pecho 13: Chico 8.5 · Mediano 10.7 ·
Grande 13), que ofrecían Mediano y Grande en el pecho.
