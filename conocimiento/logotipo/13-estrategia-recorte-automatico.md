# 13 · Estrategia: recorte automático y preciso del logotipo hacia el NT

Pedido de Diego (2026-10-23), con lo que dijo Matías (Sistemas): el NT recibe sobre todo **ancho y
alto**; el recorte (contorno) que hacen las colaboradoras a veces es malo y Diseño trabaja doble.
Objetivo: mantener el contrato de ancho/alto y que la plataforma haga el recorte automático y
preciso (30–50 puntos si hace falta), para logos nuevos y recodificados.

Antecedente: `12-contorno-del-nt.md` (lienzo de 500, centro 250,250, px/cm por aro, tabla
`pvuPuntContornoImgLogo`, `_Ins` que propaga a raíz y hermanas).

---

## 1. Verificado (con fuente)

### 1.1 Ancho y alto salen del MISMO contorno

- Al capturar, el NT calcula ancho y alto de la caja de los vértices:
  `(máx − mín) / HolguraAro()`, truncado a 1 decimal
  (`Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:1335-1346` y `:1800-1810`).
  Holgura: aro 5.5→50, 8.5→35, 11→32, 13→32, 28→17 px/cm (`:1349-1357`).
- Al capturar el contorno desde el pedido, el NT exige que el alto del contorno coincida con el
  alto capturado ±0.5 cm; si no, «No es posible guardar. Los puntos deben de estar al contorno de la
  imagen» (`Unitam.UI/Pedidos/UscCalcMedidasLogotipo.cs:162-170`). También pide ≥3 puntos, polígono
  cerrado, ningún punto fuera del área de trabajo y la imagen recortada (`:131-160`).
- Datos (últimos 60 días, 17 704 logos con contorno): la caja del contorno coincide con
  `pvcatlogotipos.ancho/alto` en **75 %** (±0.15 cm); difiere >0.5 cm en **8.6 %** (1 519) y >1 cm en
  **3.9 %** (685). Error medio: 0.14 cm de ancho y 0.18 cm de alto.

### 1.2 Hay una SEGUNDA medida: AnchoX / AltoY (`pvlogoobserv2`)

- `pvlogoobserv2.AnchoX/AltoY` la escribe `spu_MedidasXYLogo_Upd` (pantalla «Logos sin contorno»,
  `Unitam.Core/LogosSinContorno/Models/LogosEditor.cs:27`).
- Es la medida que manda en la validación de la posición: `GetWH` usa AnchoX/AltoY y, si no hay,
  la saca de las observaciones «X: … Y: …» (`ManualMedidasEditor.cs:2597-2620`).
- Producción también la usa primero: `spTareaRender` hace `ISNULL(e.AnchoX, g.ancho)`.
- Diseño la recibe junto con ancho/alto (`Usp_ObtieneLogosDiseniador`), y **no** recibe el contorno.

### 1.3 Quién LEE el contorno y qué asume

- **Validación de que cabe en la posición** (diámetro): recorre TODOS los puntos y revisa que
  ninguno salga del círculo de radio `diámetro × holgura / 2` alrededor de (250,250)
  (`Unitam.UI/Pedidos/UscPedidosEdit.cs:2998-3050`). No asume 8 puntos: con N puntos funciona igual.
  Un polígono más ajustado da menos «no cabe» falsos que uno envolvente.
- **Pide recapturar los puntos** si el aro del contorno es mayor que el diámetro de la posición
  (`Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs:549-556`). El aro elegido importa.
- **Lectores en SQL:** `spu_pvuPuntContornoImgLogo_Sel`, `spu_Pedidos_Sel` (devuelve los segmentos
  con su aro), `spu_pvCatLogotiposContorno_Grd` (sólo si existe y quién lo hizo),
  `Usp_ReplicaModDeNvosRecod` y las altas/modificaciones de solicitud. Ninguno limita el número de
  renglones ni usa el contorno para Diseño o producción.
- **El límite de 8 es de la pantalla de captura,** no del sistema: `spu_LimitePuntosManualMed_Sel`
  devuelve `select 8` y se creó el **2024-04-22**.
  - Antes de esa fecha, el 45–60 % de los logos tenía más de 8 segmentos (promedio de 11 a 13 por
    logo, de 2023-06 a 2024-04).
  - Después, el promedio bajó a 5.5–7.
- **El NT sigue aceptando más de 8 hoy.**
  - De los 57 606 logos usados en pedidos desde el 2026-07-01, 988 tienen más de 8 segmentos:
    762 de 9 a 20, 206 de 21 a 50 y 20 de más de 50.
  - En los últimos 90 días, 389 contornos nuevos tienen más de 8.
  - El máximo en la tabla es de 203 segmentos.
- **Cuando Diseño corrige, usa más de 8.** En 2023 el usuario OUTSOURCING1 corrigió 324 contornos y
  275 de ellos (85 %) tienen más de 8 segmentos.

### 1.4 Recodificados

- Imagen: el original está en `\\serverapps\POS\logos\<SUC>\<CLAVE>.jpg`, que también se sirve por
  `http://172.16.0.17/POS/logos/...` y por el bridge. Se puede volver a recortar automáticamente.
  Ojo: es la foto completa, no la recortada (`12-contorno-del-nt.md`).
- Seguridad del `_Ins`: escribe en la clave, en su raíz y en las hermanas `raíz[A-Z]%` de la MISMA
  sucursal (`spu_pvuPuntContornoImgLogo_Ins`).
  - Una recodificación a otra sucursal crea una clave nueva sin hermanas, así que es seguro.
  - Una de la misma tienda (AC152 → AC152A) reescribe la figura de toda la familia; por diseño del
    NT la comparten.

## 2. Inferido (sin comprobar)

- El 37.5 % de los contornos de los últimos 60 días (6 639) se capturó más de 2 días después del
  alta del logo. Puede ser captura en el pedido (`UscCalcMedidasLogotipo`), la propagación a
  recodificados o recapturas por mal recorte. La tabla no guarda historial, así que no se pueden
  separar.
- El 8.6 % que no coincide con ancho/alto es el mejor indicador medible de «recorte malo», o de un
  ancho/alto corregido después por Diseño.
- **No medí el recorte automático contra el de las colaboradoras sobre imágenes reales.** Para
  hacerlo hay que saber cómo coloca el NT el JPG dentro del lienzo de 500 (zoom y desplazamiento al
  capturar), y eso no está verificado (`12-contorno-del-nt.md` §«Sin verificar»). Es el siguiente
  paso, con 20–30 logos.

## 3. Opciones

| | Qué se manda | A favor | En contra |
|---|---|---|---|
| **A** (hoy, v4.4) | ≤8 vértices envolventes | Respeta la regla de la pantalla de captura | Envolvente = más fondo; más «no cabe» falsos en posiciones con diámetro; Diseño sigue corrigiendo |
| **B** (recomendada) | Contorno preciso de N segmentos (tope 50), ancho/alto = caja de ESE contorno con la regla del NT | Lo que Diseño ya hace a mano (85 % >8); el NT lo lee sin cambios (1.3); validación de posición más justa; las colaboradoras ya no capturan | Rompe la «regla» de 8 de la pantalla: confirmarlo con Matías |
| **C** | N para Diseño/visualización y 8 para el NT | Por si algo exigiera ≤8 | Nada lo exige (1.3); dos verdades que pueden no coincidir |

## 4. Recomendación: B, con candados

**Contrato con el NT, sin cambiar SPs ni columnas:**
- `pvuPuntContornoImgLogo` por `spu_pvuPuntContornoImgLogo_Ins`, como hoy desde `Usp_InsPedidoPv`
  v4.4: N segmentos cerrados, 3 ≤ N ≤ 50, en el lienzo de 500, centro (250,250), con el aro.
- El aro es el más chico de {5.5, 8.5, 11, 13, 28} en el que el logo cabe, y nunca mayor que el
  diámetro de la posición (si no, el NT pide recapturar: `UscImagenPrendaPosicion.cs:551`).
- `pvcatlogotipos.ancho/alto` = (máx − mín) / holgura de ESE contorno, truncado a 1 decimal
  (`ManualMedidasEditor.cs:1349/1800`).
  - Se cumple solo el ±0.5 cm de `UscCalcMedidasLogotipo.cs:166`.
  - Ancho/alto no cambian de significado ni de formato.
  - El tamaño (LG00xx) sale de la misma medida, como hoy.
- AnchoX/AltoY no se tocan: es la medida de Diseño y la deciden ellos.

**Regla del recorte automático:**
- Máscara del logo → contorno exterior → simplificación con tolerancia de 1–2 px sin cortar tinta
  (Douglas-Peucker hacia afuera) → tope de 50 segmentos.
- Si no cabe en 50, se baja la tolerancia hasta que quepa. Se mide la cobertura de tinta (100 %) y
  el fondo incluido.
- En la plataforma son `contornoDe(mascara, N)` y `envolverEnOcho` en `src/lib/erp/contorno-nt.ts`.
  Hay que cambiar el tope `TOPE_DE_PUNTOS_DEL_NT` y el `max(8)` del esquema del bridge/tipos.

**Recodificados:**
- Se vuelve a recortar automáticamente desde la imagen del original SÓLO si el contorno original es
  malo por criterio medible:
  - menos de 4 segmentos;
  - su caja difiere más de 0.5 cm de ancho/alto;
  - o no hay contorno.
- Si no, se conserva el del original, que ya validó Diseño.
- Si se recorta de nuevo, la clave nueva lo recibe (`@xmlContorno` del `Spu_SolLogGeneraRecodificacion`).

**Prueba en PRUEBAS, sin tocar producción:**
1. Pedido PB con logo nuevo de 20–40 segmentos.
2. Revisar con SELECT que lleguen N renglones.
3. Abrir ese pedido en el NT de PRUEBAS: que no pida recapturar y que la validación de posición pase.
4. Repetir con un recodificado de otra sucursal.

**Pasos:**
1. Medir el recorte de las colaboradoras contra el automático en 20–30 logos reales. Antes, fijar
   la colocación del JPG en el lienzo.
2. Subir el tope a 50 (módulo, bridge y Zod) detrás de una bandera, y la regla del aro mínimo.
3. Agregar el criterio de recorte malo para recodificados.
4. Prueba PB y revisión en el NT.
5. Quitar la bandera cuando Matías lo apruebe.

## 5. Preguntas para Matías

1. ¿Por qué se creó el límite de 8 el 2024-04-22: rapidez de las colaboradoras o un problema
   técnico? Hoy el NT lee y valida con N segmentos, y Diseño corrige con más de 8.
2. ¿Algo fuera del NT (Wilcom, render, muestras, nube) lee `pvuPuntContornoImgLogo`? En SQL no
   encontré nada más que los lectores de §1.3.
3. ¿Ancho/alto deben seguir siendo la caja del contorno (regla del NT), o la medida real de
   puntadas (AnchoX/AltoY) cuando exista?
4. En recodificación de la misma tienda, ¿se permite que el contorno nuevo reescriba el de la raíz y
   sus hermanas?

## Respuestas de Diego (2026-10-23) y decisión

1. **El límite de 8** se puso porque las colaboradoras ponían muchísimos puntos, recortaban mal o tardaban. No es una restricción técnica.
2. **Diseño** aprueba y borda en Wilcom, pero **los puntos del contorno no llegan allá**.
3. **«Tú decídelo con base en las reglas del ERP»** → DECISIÓN:
   - Ancho/alto = caja del contorno con la regla del NT: (máx − mín) / px·cm del aro, truncado a 1 decimal (`ManualMedidasEditor.cs:1335/1800`).
   - AnchoX/AltoY (`pvlogoobserv2`, la medida de Diseño) **no se tocan**.
   - El aro sigue la regla bloqueada del 2026-10-02: con posición conocida, el aro más grande que admite la posición; nunca mayor.
4. **Sí se permite reescribir** el contorno del logo original al recodificar.
5. Orden: «hagamos la opción B, no esperes a Matías».

**Implementado** (`src/lib/erp/contorno-nt.ts`):
- `CONTORNO_PRECISO` (encendida): `contornoPreciso`, de 3 a 50 vértices. Sin cortar tinta, con la misma caja y la de menor área entre la silueta, el casco reducido y el envolvente de 8.
- `TOPE_DE_PUNTOS_DEL_NT` = 50 en el JSON y en el bridge; con la bandera apagada vuelve a 8.
- Recodificados:
  - `contornoDelOriginalEsMalo` decide: sin contorno, < 4 segmentos, o caja > 0.5 cm fuera del catálogo.
  - `recortarDeNuevo` re-recorta desde el JPG del original, escalado al ancho del catálogo. Viaja en `pedidoLogos[].contorno`.
  - `Usp_InsPedidoPv` v4.5 (`docs/erp/Usp_InsPedidoPv.v4.5.sql`, sin aplicar) usa ese contorno; si no viene, copia el del original como en v4.4.

## Comparación con logos reales (2026-10-23)

Los 7 JPG que son recorte. Polígono de la colaboradora escalado con la fórmula confirmada (12-contorno-del-nt.md) contra nuestro `contornoPreciso` sobre la máscara del mismo JPG:

| Logo | Puntos suyos / nuestros | Borde de tinta fuera, suyo / nuestro | Área suya ÷ nuestra | Ancho cm suyo / nuestro | Alto cm suyo / nuestro |
|---|---|---|---|---|---|
| EL3682 | 5 / 8 | 47.2 % / 0 % | 0.88 | 7.1 / 7.0 | 5.2 / 5.1 |
| HL5875 | 6 / 12 | 0.3 % / 0 % | 1.04 | 6.0 / 5.8 | 2.4 / 2.4 |
| KL3526 | 6 / 11 | 0.4 % / 0 % | 1.06 | 7.8 / 7.7 | 4.5 / 4.4 |
| LH26538 | 6 / 13 | 0.3 % / 0 % | 1.01 | 7.1 / 7.0 | 6.8 / 6.7 |
| LZ19691 | 7 / 49 | 7.3 % / 0 % | 1.04 | 6.9 / 6.5 | 7.4 / 7.3 |
| ML7836 | 8 / 48 | 0 % / 0 % | 1.15 | 6.0 / 5.5 | 6.1 / 5.4 |
| XA2383 | 6 / 16 | 0 % / 0 % | 1.07 | 9.6 / 9.5 | 3.2 / 3.0 |

Lectura:
- Nuestro recorte **nunca corta tinta**. El de sucursal la corta en 5 de 7; en LZ19691 deja fuera parte de «MÉXICO».
- En 6 de 7 el de sucursal encierra entre 1 % y 15 % más fondo.
- Nuestro ancho/alto sale 0.0–0.7 cm más ajustado.
- EL3682 (47 % fuera) es una foto con fondo no uniforme. La máscara pudo tomar fondo como tinta: revisarlo antes de usar el número.
