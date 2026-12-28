# V12 · retroalimentación de sucursal del 21-dic-2026 (comentarios 1–26) · paquete de entrega

Rama `v12/retro-sucursal-21dic`, construida encima de lo que corre en el servidor de UNITAM.
Lo decidido por Diego está en `docs/DEFINIDO-POR-DIEGO.md`, secciones «2026-12-21 · V12» y «tanda 2».

## Línea base

- Etiqueta `linea-base-servidor-21dic` = `5ef9793e`. Su `src/` es idéntico al de `84659f89`, que es el sitio que
  sirve el servidor (`index-DCAg9Ffz.js`, comprobado por red el 21-dic). El bridge del servidor sale de `c3c85e64`
  (V11.3) o de `84659f89`: desde la red no se distingue, y para la reversa da igual porque los dos están en la
  etiqueta.
- Copia del build que coincide con el servidor: `Documents\UNITAM PV-NT LINEA-BASE-21dic\output-del-servidor-84659f89`.
- Regresión de la línea base (21-dic, misma máquina):

  | Prueba | Pasan | Fallan |
  |---|---|---|
  | Reglas | 298 aserciones | `clase-de-arte`, `svg-seguro`, `vector-entrenamiento-recorte` |
  | RENO | — | «pantalones de gabardina», «bermudas caqui» |
  | e2e iPad | 530 | 1: `v51-menu-tamano-adaptable` |
  | e2e 1920×1080 | 529 | 5: `flujo` 44 px, `momentos` 44 px, `v52` cinco logos, `v58` subir bordado, `v98` barrido |

  Esas fallas ya estaban en el servidor; la V12 se mide contra ellas.

### Regresión de la V12 (28-dic, madrugada; compilación de `9cd65c17`)

| Prueba | Pasan | Fallan en la corrida completa | Fallan repetidas sin carga |
|---|---|---|---|
| Reglas | todas menos 5 | `bordado-realista`, `combinaciones-de-hilo-en-pantalla`, `motor-bordado-hd` (tiempo), `probador-telas`, `vector-entrenamiento-recorte` | sólo `vector-entrenamiento-recorte` (conocida; las 3 de tiempo pasan solas; `probador-telas` tenía el índice viejo, regenerado en `7d2efcc1`) |
| RENO | 106 de 108 | las mismas 2 de la línea base | — |
| e2e iPad | 558 | 12 | 2: `v51` 1536×730 (ya fallaba en la línea base), `v72` «zona arriba del dedo» |
| e2e 1920×1080 | 556 | 17 | 2: `v58` (ya fallaba en la línea base; ver abajo), `v125` «10 idas y vueltas» (intermitente: 6 de 6 al repetirla) |

Contra la línea base: `flujo` y `momentos` 44 px, `v52` cinco logos y `v98` barrido, que fallaban en el servidor,
ya pasan. `tiempo-4-1` sola: 3 de 3, logotipo en pantalla en ~1.6 s (meta 3 s).

Pendientes con causa a la vista:
- **`v51` · hoja del tamaño a 1536×730:** ~440 px de contenido para ~271 de alto. No se arregla apretando márgenes:
  pide rediseñar la columna (decisión de diseño).
- **`v72` · el nombre de la zona bajo el dedo:** la cámara se mueve mientras se arrastra y los puntos verdes se
  quedan con la medida de antes («Cuello izquierdo» con el dedo en el pecho derecho). Volver a medir durante el
  arrastre arregla esta prueba y rompe «espalda: cada región cae en su principal». Hace falta decidir si la
  cámara se queda quieta mientras se arrastra.
- **`v58` · subir otro bordado (1920):** causa hallada el 28-dic: cuando la imagen del logotipo 1 mejoraba (HD,
  recorte) después de subir el 2, cambiaba de huella, se iba al final de la tira y pasaba a llamarse «· 2».
  Lo mismo le pasaba al logotipo «tomado»: se guarda por huella y se soltaba solo. Arreglado en `Editor.tsx`
  («LA IMAGEN QUE MEJORA NO CAMBIA EL NÚMERO»): la huella nueva hereda el lugar y el «tomado» de la vieja. v58 pasa
  4 de 4 (iPad y 1920), v67 4 de 4.

Regresión final sobre `cd7af5c0` (28-dic, 06:35): bajo carga iPad 555/15 y 1920 553/20 (las mismas familias de
siempre: relevo del QR, tiempos, v125); repetidas sin carga queda **1 real: `v51`** (de la línea base). v125 «salir
con cambios» pasó 3 de 3 al repetirla; v58 y v72 pasaron. Reglas solas: sólo `vector-entrenamiento-recorte`.

Laboratorio del logotipo (banco de 330 casos, 28-dic): **«útil para bordar» 18.0 %** (14.3 % el 2-nov; el mandato
es 100 %); 35.3 % donde el banco tiene máscara verdadera para juzgar. Detección correcta 72.7 % (meta 97 %),
determinismo 100 %, p95 14.7 s por caso (meta 20 s).

## Notas de versión por comentario

| # | Qué cambia | Dónde vive | Dónde se prueba | Pendiente |
|---|---|---|---|---|
| 1 | Carrito centrado; renglón talla · cantidad · c/u · importe | `CarritoHoja.tsx`, `carrito-tabla.css`, `importeDeRenglon` | `reglas-carrito-importe-por-talla`, e2e v128 | en dispositivo |
| 2 | Sin «Ver en talla»; tope de la talla más restrictiva | `MenuDeTamano.tsx` | `reglas-menu-de-tamano`, e2e v126 | — |
| 3 | Una pantalla de envío del toque al folio; sin caja técnica de pasada | `PantallaDeEnvio.tsx`, `lib/pantalla-de-envio.ts`, `EnvioAlPuntoDeVenta.tsx` | `reglas-pantalla-de-envio`, e2e v122 | foto de lo que vio sucursal; en dispositivo |
| 4 | Buscador único (motor + componente); telas, textos, sucursal, logotipos | `lib/buscador/`, `BuscadorDeLista.tsx`, `ElegirDeLista.tsx` | `reglas-buscador-universal`, e2e v124 | posición, vendedor, modelo·color |
| 5 | Vista previa del logotipo; búsqueda de varias palabras; hilos del logotipo | `VistaPreviaDelLogotipo.tsx`, `BuscadorDeLogotipos.tsx`, `bridge/consultas-logotipos.ts` | `reglas-vista-previa-del-logotipo`, e2e v131 | color de la prenda en la vista previa |
| 6 | «Agregar» en el resumen (prenda o digitalización) con «Deshacer» | `AgregarAlResumen.tsx`, `FichaPrenda.tsx` | `reglas-agregar-en-el-resumen`, e2e v132 | en dispositivo |
| 7 | Varias digitalizaciones en una ventana, un código por logotipo | `solicitudes/VentanaDeSolicitudes.tsx`, `lib/lote-de-solicitudes.ts` | `reglas-solicitud-sin-pedido`, e2e v127 | SP de Sistemas |
| 8 | Combinaciones de hilo por grupo de piezas; una clave por combinación | `hilos/CombinacionesDeHilo.tsx`, `personalizacion/combinaciones-*.ts`, `pedido-pv/partidas.ts` | `reglas-combinaciones-de-hilo-en-pantalla`, e2e v130 | G-4; recodificaciones múltiples con Sistemas |
| 9 | Clase y clave de tamaño solas; «cabe en tallas…»; PDF igual al NT | `MenuDeTamano.tsx`, `medida-libre.ts`, `pdf/orden-de-produccion.ts` | `reglas-medida-libre`, `reglas-pedido-pdf`, e2e v126 | — |
| 10 | Firma de varios trazos, «Listo», «Deshacer», «Borrar» que nunca traba | `FirmaCliente.tsx`, `lib/firma-trazos.ts`, `useEvidenciaFirma.ts` | `reglas-firma-varios-trazos`, e2e v121 | 10 firmas reales en iPad |
| 11 | Botón «Buscador de logotipos» en el catálogo | `BotonBuscadorDeLogotipos.tsx` | e2e v131 | envío sin pedido: SP de Sistemas |
| 12 | Digitalización sola = solicitud de logotipo; pedido de sólo digitalización rechazado | `bridge/solicitud-logotipo.ts`, `lib/solicitud-sin-pedido.ts`, `contrato.ts`, `cierre.ts` | `reglas-solicitud-sin-pedido`, `reglas-digitalizacion-suelta`, e2e v127 | **SP `Usp_InsSolicitudLogoPv`** (Sistemas); G-2 |
| 13 | Listas: sólo «habilitada + existe precio»; el servidor pregunta al bridge | `server/pedidos/listas-al-levantar.ts`, `server/erp/bridge-interno.server.ts` | `reglas-listas-sin-restriccion` (64 casos, importes idénticos) | mensaje exacto de sucursal |
| 14 | Cliente nuevo directo al catálogo; «¿A nombre de quién?» antes del resumen; clave libre en el bridge | `ANombreDeQuien.tsx`, `lib/cliente-nuevo-al-final.ts`, `bridge/alta-cliente.ts` | `reglas-cliente-nuevo-al-final`, e2e v123 | `ERP_ALTA_CLIENTE_REAL=1` en el servidor |
| 15 | Espalda del pescador corregida (128 puntos, sólo pescador) | `calibracion/espalda-pescador.ts`, generado de calibración | `reglas-pescador-espalda` | largo real por talla (Diseño) |
| 16 | Barra de pasos del logo, «Guardar cambios», retomar al recargar | `PasosDelLogo.tsx`, `GuardarCambios.tsx`, `lugar-del-camino.ts`, `borrador.ts` | `reglas-lo-capturado-no-se-pierde`, e2e v125 | 3 logos seguidos con una colaboradora |
| 17 | «Personalizar pieza»: manga, color, talla, modelo, bordado por grupo de piezas | `personalizacion/PersonalizarPieza.tsx`, `personalizar-piezas.ts` | `reglas-personalizar-piezas` (JSON idéntico sin cambios), e2e v129 | campo de manga por partida (Sistemas) |
| 18 | Una posición, un bordado: nada se encima; validado en pantalla, servidor y bridge; mismo modelo con otros bordados en otra partida del NT | `lib/bordados-sin-encimar.ts`, `contrato.ts`, `bridge/pedido-pv.ts`, `pedido-pv/partidas.ts` | `reglas-una-posicion-un-bordado`, `reglas-fast-y-observaciones`, e2e v135 | — |
| 19 | Sólo «Continuar» avanza (lote, alta, arreglo) | `lib/solo-continuar.ts` | `reglas-solo-continuar-avanza`, e2e v133 | I-6: «Al carrito» cierra la ficha |
| 20 | Quitar un bordado desde el resumen, también en grupos separados | `lib/quitar-un-bordado.ts` | `reglas-quitar-un-bordado`, e2e v136 | — |
| 21 | Ancho × Largo siempre; la medida escrita no se baja en silencio | `lib/medida-del-logotipo-cm.ts`, `medida-libre.ts` | `reglas-ancho-por-largo`, `reglas-medida-del-logotipo`, e2e v134 | recorrido grabado en PRUEBAS |
| 22 | Paso «Tu logo»: nombre, Ancho × Largo con candado, clase y clave | `paso3/TuLogo.tsx`, `CamposDeMedida.tsx`, `lib/tu-logo.ts` | `reglas-tu-logo`, e2e v138 | color de la prenda en «Verlo sobre la prenda»; nombre del paso |
| 23 | Estudio de hilos fácil y animado | `portal/hilos/estudio.ts`, `SelectorDeHilo.tsx` | `reglas-estudio-de-hilos`, e2e v137 | alerta de tono de la tela |
| 24 | El teléfono del cliente nuevo no salta al nombre | alta del cliente (C44) | e2e v133 | — |
| 25 | Prendas sin fondo en el carrusel | `scripts/fotos-sin-fondo.ts` (IS-Net local) | revisión automática 40/40 | aprobación de Diego en la galería |
| 26 | «Quitar posición» no cambia de pestaña | `paso3/Editor.tsx` | `reglas-lo-capturado-no-se-pierde` | — |

## Qué viaja en el paquete

- **Sitio** nuevo (compilado con `node instalador-iis/compilar-sitio.mjs`, nunca con `npm run build` a mano).
- **Bridge** nuevo: lo necesitan 5 (búsqueda e hilos), 12 (solicitud), 13 (consulta del servidor al bridge),
  14 (clave libre y candado de alta). Con el sitio nuevo y el bridge viejo, 5 cae al índice guardado en búsquedas
  largas, 12 queda «pendiente» y 14 vuelve a chocar con claves ocupadas.
- **Variables de entorno**: ninguna nueva. 13 usa `ERP_BRIDGE_URL_INTERNA`, que el instalador ya escribe. Revisar en
  el servidor que `config\bridge.env` tenga `ERP_ALTA_CLIENTE_REAL=1` (sin él, todo cliente nuevo da «alta en
  ensayo»).
- **Base de datos de la plataforma**: ninguna migración. Lo nuevo del borrador (estudios, combinaciones, lugar del
  camino, decisiones del arte) son campos opcionales en el equipo (localStorage e IndexedDB); `VERSION_BORRADOR`
  sigue en 2, así que un borrador de la V11 abre igual.
- **SQL para Sistemas (aditivo, no se ejecuta al instalar)**: `docs/erp/Usp_InsSolicitudLogoPv.v1.sql` con su guía
  `docs/erp/INSTALAR-Usp_InsSolicitudLogoPv.md`. Es un procedimiento NUEVO; no toca `Usp_InsPedidoPv` ni tablas.
  Sin él la plataforma funciona y las solicitudes quedan pendientes en la tablet.
- **Propuestas para Sistemas (no van en el paquete)**: campo `mc` por renglón en `Usp_InsPedidoPv` (17);
  confirmar cómo recibe el SP varias recodificaciones de la misma clave (8); intercalación sin acentos de
  `pvcatlogotipos.descripcion` (5).

## Despliegue (lo hace Diego)

1. Antes: `COMPROBAR.cmd` en el servidor y guardar su salida; anotar el `index-*.js` que sirve `/`.
2. Pasar el `.zip` (no la carpeta suelta) y correr `INSTALAR.cmd` sin `-Ruta` (actualiza la instalación existente).
3. `COMPROBAR.cmd` de nuevo: web, bridge, sesión en cabecera, `envioReal`, y `solicitudDeLogotipo` en
   `/erp/capacidades` (será `false` hasta que Sistemas instale el SP).
4. Recorrido corto en PRUEBAS desde una tablet: iniciar sesión, una prenda con logotipo de la base (vista previa →
   «Utilizar»), firma de varios trazos, levantar y ver el folio.

## Reversa

Objetivo: volver a la línea base en minutos sin tocar datos.

1. Correr `INSTALAR.cmd` de la carpeta `INSTALADORES V11.3` (la que está instalada hoy). Actualiza sitio y bridge a lo
   de antes; los archivos de datos del bridge (registro de pedidos, sesiones) no se tocan.
2. `COMPROBAR.cmd`: `/` debe servir `index-DCAg9Ffz.js`.
3. Lo que se haya hecho con la V12 sigue válido: los pedidos ya están en el NT; los borradores con campos nuevos abren
   en la V11 ignorando esos campos (son opcionales). Una solicitud de logotipo pendiente en la tablet se pierde de la
   pantalla (queda en IndexedDB) hasta volver a la V12.

**Estado de la reversa:** la carpeta `INSTALADORES V11.3` no está en esta laptop (no aparece en el Escritorio ni en
Documentos). Para probar la reversa hace falta esa carpeta o reconstruirla desde la etiqueta
`linea-base-servidor-21dic` con los mismos `node\` e `instaladores\` del paquete anterior. Sin ella, la reversa NO
está probada.
