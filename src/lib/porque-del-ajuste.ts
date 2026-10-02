/* EL PORQUÉ DE LA BITÁCORA · le pone justificación citada a cada paso.
 *
 * QUÉ RESUELVE. `logo-imagen.ts` ya cuenta QUÉ le hizo a la imagen, renglón
 * por renglón, en `Resultado.bitacora`. Lo que faltaba era el PORQUÉ, y sobre
 * todo CON QUÉ REGLA DEL ERP se respalda cada cosa — porque esta pantalla es
 * justo la que el dueño va a usar para creerle al sistema, y una fila sin
 * respaldo o con un dato inventado le cuesta más confianza que una fila que
 * admite que no tiene cita.
 *
 * CÓMO EMPAREJA. Por PATRÓN, no por igualdad: los renglones de la bitácora
 * traen cifras que cambian pedido a pedido (píxeles, centímetros, número de
 * hilos), así que cada regla de este archivo es una expresión regular que
 * reconoce la FORMA del renglón, no su texto exacto. Se revisan en orden y
 * gana la primera que combine.
 *
 * CITA O CALLA. Cada `porque` de este archivo tiene detrás una lectura real
 * de `conocimiento/negocio/reglas-del-erp.md`, `conocimiento/logotipo/` o los
 * comentarios de cabecera de `medidas-aro.ts`, `logo-compilador.ts`,
 * `posicion-talla.ts`, `limites-logo.ts` y `encajar.ts`. Ningún número de
 * archivo ni de línea de aquí se escribió a ojo: si un paso no tiene una regla
 * citable, se declara `sin-respaldo`, y si el paso es un criterio nuestro y no
 * del ERP, se declara `decision-nuestra` — nunca se disfraza uno del otro.
 *
 * MÓDULO PURO. Sin React, sin DOM. Corre en Node, igual que los módulos que
 * describe (`logo-imagen.ts` y compañía no se tocan desde aquí).
 */

export type Respaldo =
  /** Es una regla del ERP, y se puede citar. */
  | { clase: "regla-del-erp"; porque: string; cita: string }
  /** Lo decidimos nosotros; el ERP no lo hace. Se dice así, sin disfrazarlo. */
  | { clase: "decision-nuestra"; porque: string; pendiente?: string }
  /** No se pudo respaldar con ninguna fuente. Se declara, no se inventa. */
  | { clase: "sin-respaldo" };

type Regla = { patron: RegExp; respaldo: Respaldo };

/* ── Las reglas, en el mismo orden en que `logo-imagen.ts` empuja los
 * renglones, para que este archivo se lea como el recorrido del pipeline ──── */

const REGLAS: readonly Regla[] = [
  /* 1 · «Imagen recibida, 1200 × 900 px» — puro registro de lo que llegó.
   * No hay una regla del ERP que pida anunciar la resolución de la foto, ni
   * hay una decisión de diseño detrás de este renglón puntual: es el primer
   * asiento de la bitácora, para que los siguientes tengan de dónde partir.
   * Declararlo sin respaldo es más honesto que inventarle una razón. */
  {
    patron: /^Imagen recibida,/,
    respaldo: { clase: "sin-respaldo" },
  },

  /* 2 · Los tres renglones de `resumenDeEncargos` (logo-observaciones.ts):
   * «Se atendieron…», «Ninguna de las…», «Se atendieron X de Y…». */
  {
    patron: /observaci[oó]n/i,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "Lo que escribiste en observaciones se lee como encargo y se aplica al arte ANTES de medir. El ERP no interpreta instrucciones escritas: hoy eso se arregla a mano en Paint, fuera del sistema, y se pierde en cuanto se cierra la ventana. Aquí queda registrado y aplicado, sin adivinar los encargos que no se entendieron.",
    },
  },

  /* 3 · «Llevada al lienzo de trabajo: 350 × 262 px». */
  {
    patron: /^Llevada al lienzo de trabajo:/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "Antes de medir nada, el arte se lleva a un lienzo de 350 px de lado máximo — igual que hace el ERP. Sin este paso, la misma marca fotografiada con un celular nuevo mide el triple que con uno viejo: el cliente no tiene por qué saber de resoluciones, y la medida final no puede depender de cuántos megapixeles traiga la cámara.",
      cita: "UscManualMedidas.cs:202 — NuevoTamanoImg(350, ...); ver conocimiento/logotipo/00-REPORTE.md §A.3 y el comentario de cabecera de src/lib/medidas-aro.ts.",
    },
  },

  /* 4 · Los tres métodos de separación de fondo: alfa, inundación desde el
   * borde, o color de las esquinas. Las tres son la MISMA decisión: detectar
   * el fondo solo, en vez de a mano. */
  {
    patron:
      /^(El arte ya venía recortado del fondo|Se le quitó el fondo siguiéndolo desde las orillas|Se separó el logotipo del fondo por color de las esquinas)/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "El ERP no separa el fondo por sí solo: el contorno se marca a mano, clic por clic, sobre la foto — en todo su código no existe un Region, un SetClip, un FillPolygon ni un MakeTransparent (conocimiento/logotipo/00-REPORTE.md §A.4). Aquí se detecta el fondo automáticamente para no tener que dibujar cada logotipo a mano; con qué técnica se detecta (transparencia, inundación desde las orillas, o color de las esquinas como último recurso) es criterio nuestro, no una regla que estemos copiando del ERP.",
    },
  },

  /* 5 · «Contorno trazado con 84 puntos» / «Se encontraron 2 piezas sueltas y
   * se rodearon todas con 112 puntos». */
  {
    patron: /^(Contorno trazado con \d+ puntos|Se encontraron \d+ piezas sueltas)/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "El polígono del contorno se calcula solo, siguiendo el borde de la máscara. En el ERP ese mismo polígono se construye a punta de clic: cada clic agrega un segmento y el cierre se detecta por proximidad al primer punto (conocimiento/logotipo/00-REPORTE.md §A.4). Trazarlo solo es decisión nuestra, para no tener que marcar cada vértice a mano sobre la pantalla.",
    },
  },

  /* 6 · «Recortado a 640 × 480 px, sin el margen vacío». */
  {
    patron: /^Recortado a .+ px, sin el margen vacío$/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "Se recorta al rectángulo que encierra el contorno, ni un pixel más allá: es exactamente lo que hace el botón Recortar del ERP con el polígono ya marcado. Allá lo que persiste con valor es ese recuadro, no el interior de la imagen — por eso el recorte no toca lo que hay dentro del margen, solo quita lo que sobra afuera.",
      cita: "ManualMedidasEditor.cs:2495-2522 — el botón Recortar recorta el bounding box del polígono; ver conocimiento/logotipo/00-REPORTE.md:45-53 (§A.4).",
    },
  },

  /* 7 · «Posicion elegida: pecho izquierdo · hasta 13 cm». */
  {
    patron: /^Posicion elegida:/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "La posición manda sobre la medida: un bordado no puede pedir más aro —o más centímetros— de los que esa posición admite en esa prenda. Elegirla antes de medir sigue la misma regla con la que el manual de medidas del ERP rechaza un logotipo que se pasa de tamaño para donde se quiere montar.",
      cita: "ManualMedidasEditor.cs:684-713 — ValidaExcedeMedidas(ancho, alto); ver el comentario de cabecera de src/lib/posicion-talla.ts (punto 3 y la cita de ManualMedidasEditor.cs junto al tipo Tope).",
    },
  },

  /* 8 · «Se monta en el aro de 13 cm, el mas chico donde el logotipo cabe en
   * esta posicion» / «... el mas chico donde cabe». */
  {
    patron: /^Se monta en el aro de .+ cm, el mas chico/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "Se elige el aro más chico donde el logotipo cabe, no el más grande disponible: es la misma regla que usa el ERP al quedarse con el mínimo de los aros de las posiciones seleccionadas. Trabajar contra lo más restrictivo es lo que evita mandar a producción un bordado que se cotizó para un bastidor y no entra en el que de verdad se va a usar.",
      cita: "ManualMedidasEditor.cs:760-792 — this.aro = listArosPosc.Min(); ver conocimiento/logotipo/00-REPORTE.md §A.10.",
    },
  },

  /* 9 · «Se redujo al 84 % para que quepa en el aro de 13 cm: queda en 9.1 ×
   * 9.1 cm.» — la nota de `encajar.ts`. */
  {
    patron: /^Se redujo al \d+ ?% para que quepa/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "El ERP nunca achica un logotipo: cuando el arte pide más espacio del que hay en el aro o en la posición elegida, se detiene ahí y pide que alguien lo achique a mano, fuera del sistema. Aquí se reduce solo hasta que entre bien, sin pasar de la medida mínima que todavía se puede bordar. Es la habilidad central de este compilador — la que hace un taller de bordado con el arte —, no algo que el ERP haga por su cuenta.",
    },
  },

  /* 8b · «Se monta en el aro de 13 cm, el mas grande que admite esta
   * posicion». Con posición conocida ya no se busca el más chico: se monta el
   * más grande que la posición admite, para que el encaje lo llene. */
  {
    patron: /^Se monta en el aro de .+ cm, el mas grande que admite/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "No hay tamaño fijo de logotipo: la posición pone el tope —pecho, aro de 13 cm; manga, 11; espalda, el aro 28 del ERP— y el logotipo va lo más grande posible dentro de él. Por eso se monta el bastidor más grande que esa posición admite. Lo decidió Diego el 2026-10-02 (conocimiento/negocio/pendientes.md, «Contestado por Diego»). El tope por posición sí es del ERP (listArosPosc.Min); llenarlo es decisión de UNITAM.",
    },
  },

  /* 9b · «Se agrandó al 294 % para llenar el aro de 13 cm: queda en 9.1 ×
   * 9.1 cm.» — la nota de `encajar.ts` cuando el arte llegó chico. */
  {
    patron: /^Se agrandó al \d+ ?% para llenar/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "El arte llegó más chico que el tope de su posición y se agrandó hasta llenarlo, conservando la proporción: el logotipo va siempre lo más grande posible dentro del tope (decisión de Diego, 2026-10-02). El ERP no agranda ni achica: solo rechaza lo que se pasa.",
    },
  },

  /* 9c · «El arte llegó con poca resolución para este tamaño...». */
  {
    patron: /^El arte llegó con poca resolución/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "Al agrandar, cada píxel del archivo original se estira sobre más tela. Se agranda igual —así lo decidió Diego el 2026-10-02— pero se avisa cuando quedan menos de 30 píxeles del original por centímetro bordado.",
      pendiente:
        "El umbral de 30 px/cm (≈ 76 ppp) es criterio nuestro, derivado de la línea más fina bordable (1 mm, bordabilidad.json): falta que el área de Bordado de UNITAM diga desde cuánto un arte les sirve. Está censado como PENDIENTE en src/lib/procedencia.ts.",
    },
  },

  /* 10 · «Medido: 9.1 × 9.1 cm en el aro 13». */
  {
    patron: /^Medido: /,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "La medida se corta a un decimal, no se redondea, porque redondear hacia arriba agrandaría el logotipo una décima que nadie midió — y esa décima de más es justo lo que hace que un bordado no entre donde se prometió. Cortar siempre se queda del lado seguro.",
      cita: "ManualMedidasEditor.cs:1028-1042 — Truncate(decimal d, byte decimals) y :1335-1347 — CalculaMedida(tipo, m1, m2); ver truncarUnDecimal y medidaEnCm en el comentario de cabecera de src/lib/medidas-aro.ts.",
    },
  },

  /* 11 · «Clave del tamano: LG001A». */
  {
    patron: /^Clave del tamano:/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "La clave se pone sola solo cuando el catálogo deja una única combinación posible de técnica y tamaño: es lo mismo que hace el ERP cuando su filtro de precio deja una sola opción. Cuando hay varias candidatas, aquí también se pregunta en vez de elegir la primera — elegir a ciegas fue lo que ya costó cobrar un bordado mediano al precio del chico.",
      cita: "AccionesLogotipos.cs:1361-1367 — cuando el filtro deja una sola opción, el ERP la pone solo (Spu_SolLogObtieneTamanoLogo); ver conocimiento/logotipo/00-REPORTE.md §A.8.",
    },
  },

  /* 12 · «5 colores de hilo propuestos». */
  {
    patron: /colores de hilo propuestos$/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "Los colores de hilo salen del mismo algoritmo que usa el botón AutoCompletar Hilos del ERP —ColorThief con corte de mediana, sobre la imagen completa y no solo sobre el logotipo—, no de una aproximación nuestra. Así la sugerencia coincide con la que daría el sistema actual, hilos fantasma y orden raro incluidos.",
      cita: "ImageColorDetector.GetColorPalette(bmp, N); ver conocimiento/logotipo/00-REPORTE.md §A.9 y el puerto en src/lib/colorthief.ts.",
    },
  },

  /* 13 · «Preparado el PNG del sistema: 640 × 480 px, con fondo transparente y
   * margen cero». El renglón cambió de JPG a PNG, y con él su respaldo: dejó de
   * ser una decisión nuestra sin comprobar y pasó a estar respaldado por el
   * arte que el ERP YA TIENE. */
  {
    patron: /^Preparado el (PNG|JPG) del sistema:/,
    respaldo: {
      clase: "regla-del-erp",
      porque:
        "El arte sale como PNG con canal alfa, fondo transparente y recortado al contenido, porque así es como está el arte ya digitalizado que el ERP tiene en producción. No se dedujo de una regla escrita: se midieron 210 archivos reales, uno por uno. Ojo con lo que esto significa: el ERP maneja DOS archivos por logotipo. El crudo que sube mostrador sí se guarda reescalado a 350 px y aplanado a JPG; la muestra ya digitalizada que deposita diseño/bordados es la del canal alfa, y es la que estamos replicando. Entregar esta segunda no corrige un incumplimiento: nos pone a hacer el trabajo de digitalizado, que es justo el que ahorra tiempo.",
      cita: "Medición directa de 210 archivos del blob de producción (urlArteLogo en src/lib/logos-norte-url.ts): PNG colorType 6 con canal alfa en 210 de 210, mediana de 58 % de pixeles transparentes, margen mediano 0 en las cuatro orillas y lado mayor de 156 a 8787 px. Los dos archivos por logotipo están citados en conocimiento/logotipo/02-almacenamiento-y-formato.md §3.5, §4 y §5.3. Ver datos-reales/negocio/arte-logotipo-erp.json.",
    },
  },

  /* 14 · «Vista con efecto de bordado: 379 × 379 px, para revisar la puntada».
   * Decisión nuestra de cabo a rabo: el ERP no simula bordado en ningún lado. */
  {
    patron: /^Vista con efecto de bordado:/,
    respaldo: {
      clase: "decision-nuestra",
      porque:
        "Al arte ya recortado se le aplica una textura de puntada para poder elegir los hilos —y firmar— viendo algo que se parece al bordado, no un dibujo plano. El ERP no hace esto en ninguna parte: su vista previa es la imagen tal cual. Tampoco se usa la API de estampado de RocketCode, que existe pero está bloqueada del lado del proveedor desde PRUEBA 1 (todos los valores de `position` devuelven `position not found!`), así que el efecto se compone localmente.",
      pendiente:
        "La textura es una SIMULACIÓN nuestra, no el resultado de una máquina de bordar: la puntada definitiva la produce el taller. Se usa para ver y para firmar; el archivo que viaja al ERP es el PNG limpio, sin textura. Y los colores de hilo NO se leen de esta vista, porque el relieve inventa tonos que ningún hilo va a bordar.",
    },
  },
];

/** EL PORQUÉ DE UN PASO.
 *
 * Recorre `REGLAS` en orden y devuelve el respaldo de la primera que
 * reconozca la FORMA del renglón. Si ninguna combina, se declara
 * `sin-respaldo`: es la única respuesta honesta para un renglón que este
 * archivo todavía no sabe explicar. */
export function porqueDe(pasoDeLaBitacora: string): Respaldo {
  for (const regla of REGLAS) {
    if (regla.patron.test(pasoDeLaBitacora)) return regla.respaldo;
  }
  return { clase: "sin-respaldo" };
}
