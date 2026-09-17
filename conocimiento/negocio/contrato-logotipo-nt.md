# Lo que necesitamos para mandar un logotipo al NT

Compañero de `contrato-existencia.md`. Aquel pide **datos para leer**; este pide **una puerta
para escribir**: lo mínimo para que un logotipo levantado en la plataforma aparezca en el ERP.

Todo lo de aquí está leído del código y del T-SQL del propio NT (SVN `UnitamCode`, revisión
3921). No hay nada supuesto: cada campo trae su tipo y su largo reales.

---

## 0. Qué queremos probar, en una frase

Que un logotipo de prueba —subido desde el celular de un cliente con el QR, ajustado por la
plataforma— quede dado de alta en el NT con su clave, sus hilos y su imagen, **sin que nadie
lo capture a mano**.

Del lado de la plataforma ya está todo hecho: el arte sale en JPG opaco de 350 px recortado al
contorno, con ancho y alto en centímetros, aro, clave de tamaño, paleta de hilos y el XML del
contorno, y con las seis validaciones que el ERP aplicaría ya corridas antes de mandar nada.
**Lo único que falta es a dónde mandarlo.**

---

## 1. Lo primero que hay que decidir: por dónde entra

Hoy la plataforma corre en internet (Vercel) y el ERP vive en la red interna (`172.16.0.17`).
No se tocan. Hay tres caminos y no son equivalentes:

|       | Camino                                                                                | Qué implica                                                                                                                    | Recomendación                 |
| ----- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| **A** | **Una fachada REST que sistemas publique**, con un endpoint que haga el alta completa | Un solo punto que sistemas controla, con su token. La plataforma nunca ve la base ni la red interna                            | **Es el que pedimos.** Ver §2 |
| B     | Acceso directo al SQL Server + al servicio de imágenes                                | Exige abrir la base a internet o montar un túnel. Más superficie, y nos obliga a reproducir la transacción del ERP desde fuera | Solo si A no es posible       |
| C     | Un archivo o cola intermedia que el NT levante cada N minutos                         | Sirve, pero deja de ser "en el momento": la vendedora no puede seguir con el pedido                                            | Último recurso                |

**Por qué A y no B: la atomicidad.** En el ERP la imagen es la que confirma la transacción
(`AccionesLogotipos.cs:2079-2086`): se abre la transacción, se ejecuta el alta, y el
`tran.Commit()` **solo ocurre si el POST de la imagen respondió OK**; si falla, `Rollback` y el
logotipo recién creado se deshace. Hecho desde dos llamadas HTTP separadas, esa garantía se
pierde y quedan logotipos huérfanos sin arte. Del lado de adentro es una transacción; desde
fuera tiene que seguir siéndolo.

_(Nota para quien lo implemente: en el NT ese `GuardaImagen` está declarado `async void`
(`:132`), así que la clave se le muestra a la vendedora en `:2088` **antes** de que el commit
termine. La fachada no debería heredar ese detalle: que conteste cuando ya esté confirmado.)_

---

## 2. El endpoint que pedimos — alta completa de un logotipo

Uno solo, `multipart/form-data`, que por dentro haga las tres cosas en una transacción:

    POST  /logotipos/alta
    Content-Type: multipart/form-data
    Authorization: <token de servicio>

**Parte 1 — el payload del alta.** Son los parámetros de `Spu_SolLogInsertaNvoLog`, con el
tipo y el largo exactos del T-SQL. Los marcados ✅ ya los produce la plataforma:

| #   | Campo           | Tipo (T-SQL)             | ¿Lo tenemos?                                             |
| --- | --------------- | ------------------------ | -------------------------------------------------------- |
| 1   | `descripcion`   | `varchar(60)`            | ✅ lo escribe quien atiende                              |
| 2   | `cve_cte`       | `varchar(15)`            | ✅ del cliente del pedido — **no puede ser mostrador**   |
| 3   | `cve_sucursal`  | `varchar(15)`            | ✅ de la sesión                                          |
| 4   | `tipologo`      | `varchar(50)`            | ⚠️ **viaja como TEXTO de pantalla, no como id** — ver §4 |
| 5   | `tamano`        | `varchar(80)`            | ⚠️ igual, texto                                          |
| 6   | `agente`        | `varchar(15)`            | ⚠️ falta el catálogo de agentes por sucursal             |
| 7   | `ancho`         | `varchar(15)`            | ✅ en cm, con la fórmula del ERP                         |
| 8   | `alto`          | `varchar(15)`            | ✅                                                       |
| 9   | `cve_tipotela`  | `varchar(16)`            | ⚠️ falta el catálogo de telas de muestra                 |
| 10  | `art`           | `varchar(17)`            | ⚠️ el par (art, clave) debe existir en catálogo          |
| 11  | `num_hilos`     | `varchar(2)`             | ✅ es el **conteo**, no la lista                         |
| 12  | `qgenera`       | `varchar(15)`            | ✅ usuario de la sesión                                  |
| 13  | `observacion`   | `varchar(8000)`          | ✅                                                       |
| 14  | `cvetamano`     | `varchar(15)`            | ✅ se resuelve sola (`clave-tamano.ts`)                  |
| 15  | `cve_logotipo`  | `varchar(15)` **OUTPUT** | ← **esto es lo que necesitamos de vuelta**               |
| 16  | `tieneImagen`   | `int`                    | ✅                                                       |
| 17  | `tipo`          | `varchar(1)`             | ✅ constante `"N"`                                       |
| 18  | `celular`       | `numeric(18,0)`          | ✅ condicional                                           |
| 19  | `correo`        | `varchar(100)`           | ✅ condicional                                           |
| 20  | `opcionTamano`  | `int` (acepta null)      | ✅                                                       |
| 21  | `duplica`       | `varchar(15)`            | ✅ vacío salvo recodificación                            |
| 22  | `colorRibete`   | `varchar(8)`             | ⚠️ obligatorio si tipo 4; falta el catálogo              |
| 23  | `idTipoVinil`   | `tinyint`                | ⚠️ obligatorio si tipo 8; falta el catálogo              |
| 24  | `xmlPosiciones` | `XML`                    | ⚠️ depende del catálogo de posiciones (§4)               |
| 25  | `xmlContorno`   | `XML`                    | ✅ lo arma el compilador                                 |

**Parte 2 — los hilos.** `Spu_SolLogInsertaHilos(cve_sucursal, cvelogo, hilos)`, donde `hilos`
es `<Hilos><Hilo ClaveHilo="01" NumeroHilo="1" /></Hilos>`. Mínimo uno (salvo vinil y tipo 3),
máximo 12, sin repetir. La plataforma ya saca la paleta con el algoritmo exacto del ERP; lo
que le falta es la **tabla de claves de hilo** para nombrarlos (§4).

**Parte 3 — la imagen.** Es la que hoy va por HTTP a un servicio aparte
(`AccionesLogotipos.cs:155-202`), con estos campos y **solo JPG**:

    fileToUpload   el archivo, nombrado {cve_sucursal}\{cve_logo}.jpg
    Sucursal
    sucursalLogo
    NombreLogo
    logosOriginal

**Pregunta concreta para sistemas:** ese POST va a `rest.ObtieneURl("Logotipos")`, y la clase
que resuelve esa URL (`Core.Configuracion.SRest`) no está en la parte del repositorio que
tenemos descargada. **¿Cuál es la URL real de la llave `Logotipos`, y qué autenticación pide?**
Si esa puerta ya existe y se puede alcanzar, medio camino está hecho.

**Respuesta esperada del endpoint:**

```json
{ "cveLogotipo": "25377", "imagenGuardada": true }
```

La clave la genera el servidor (el repositorio manda `null` a propósito) y es la identidad del
archivo. El alta **no devuelve código de error**: los fallos salen como excepción. Pedimos que
la fachada sí los devuelva, con mensaje.

---

## 3. Red, credenciales y ambiente de prueba

1. **Una URL alcanzable** desde donde corre la plataforma, o la decisión de moverla a la red
   interna. Hoy el SVN mismo (`172.16.0.17:8443`) no responde desde fuera de la LAN.
2. **Un token de servicio** por ambiente. No usuario de persona.
3. **Sucursal, cliente y usuario de prueba.** La plataforma ya trabaja con la sucursal PRUEBAS
   (serie PB); hace falta su equivalente en el NT y un cliente que no sea mostrador.
4. **Cómo se borra lo de prueba.** Existe `spEliminaSoli(@ID)`, que trabaja sobre
   `pvcatlogstatus`. Queremos usarlo o que sistemas nos diga cuál es el camino correcto, para
   no dejar basura en el catálogo real.
5. **Base y tablas involucradas**, para que quede dicho: `[UNITAM]`, `pvcatlogotipos` y
   `pvcatlogstatus`.

---

## 4. Los catálogos que faltan para llenar el payload sin inventar

Cuatro de ellos ya tienen su procedimiento escrito en el NT: no hay que construir nada, solo
exponerlo o exportarlo.

| Qué                                                                       | Procedimiento que ya existe                                             | Para qué lo necesita la plataforma                                                                               |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Tipos de logotipo y tamaños, **con su texto exacto**                      | `Spu_SolLogObtieneTamañoLogo`, `Spu_SolLogObtieneTipoTamañoMedidasLogo` | Los campos 4 y 5 viajan como el texto visible del catálogo, no como id: hay que reproducir la cadena al carácter |
| Colores de hilo                                                           | `Spu_SolLogObtieneColoresHilo`, `spu_CatHilos`                          | Nombrar la paleta que ya calculamos (`ClaveHilo`)                                                                |
| Hilos por producto                                                        | `Spu_CatProductoHilos_Sel`                                              | El color de hilo depende del producto                                                                            |
| Posiciones por tipo de prenda, con su medida por talla                    | `spu_PosicionesPorTipoPrenda_Sel`, `spu_Posiciones_Grd`                 | `xmlPosiciones`, y el tope real de medida talla por talla                                                        |
| Precios de bordado por tamaño                                             | `spu_LogotiposListaPrecios_Sel`                                         | Que el bordado deje de declararse "sin precio"                                                                   |
| Validación tipo de logo × tipo de prenda                                  | `spu_ValTipoLogoXTipoPrenda`                                            | Avisar antes de mandar, no después del rechazo                                                                   |
| Agentes por sucursal, telas de muestra, colores de ribete, tipos de vinil | —                                                                       | Campos 6, 9, 10, 22 y 23                                                                                         |

Con los dos primeros renglones, la automatización del compilador sube del 82 % actual.

---

## 5. Criterio de éxito de la prueba

1. Se sube un logotipo desde un celular con el QR de la pantalla `/logotipo`.
2. Se oprime AJUSTAR LOGOTIPO; la plataforma entrega JPG, contorno, medidas, hilos y clave de
   tamaño, y no reporta reparos.
3. Se manda al endpoint y **regresa una clave**.
4. Esa clave se abre en el NT y se ve: descripción, medidas, hilos y la imagen.
5. Se borra el registro de prueba.

Si los cinco pasos corren, la pieza está conectada y lo que sigue es volumen, no diseño.

---

## 6. Lo que NO estamos pidiendo

- **Que nos den la base.** No queremos cadena de conexión ni usuario de SQL; preferimos la
  fachada con token.
- **Que cambien el ERP.** Todo lo de arriba existe hoy; se trata de poder llamarlo.
- **Autorizar logotipos.** El ciclo de autorización sigue donde está y con quien está.
- **Datos de clientes.** Para la prueba basta un cliente de prueba.
