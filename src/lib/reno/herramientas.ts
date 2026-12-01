/* Las herramientas de RENO, y la frontera de permisos.
 *
 * Esta es la pieza que permite darle a RENO control total sobre el CONTENIDO
 * del pedido: la frontera no se escribe en su prompt —ahí sería una sugerencia
 * que se puede rodear pidiéndoselo de otra forma— se escribe aquí, como
 * herramientas que existen contra herramientas que no existen.
 *
 * VERDE   se ejecuta al instante y deja "Deshacer" 10 s.
 * ÁMBAR   requiere aprobación explícita, con eco exacto del objetivo y dos
 *         botones que describen el resultado. Nunca "¿estás seguro?".
 * ROJO    no está en esta lista. No hay función, no hay esquema, no hay forma
 *         de llamarla. Es la diferencia entre prohibir y no construir.
 *
 * Lo ROJO, para que quede escrito en el código y no solo en un documento:
 *  · Los seis toques de evidencia: consentimiento, activar bordado, elegir
 *    logo/texto en la pantalla, generar el bordado, trazar la firma, confirmar
 *    el bordado. Y el botón final de confirmar/enviar el pedido.
 *  · El dinero: ningún monto se calcula ni se acepta del cliente. Todo sale de
 *    `cotizar`, que corre en el servidor.
 *  · Los datos de terceros: otros clientes, el RFC, el WhatsApp completo.
 *  · Mandar algo fuera de la plataforma: correo, WhatsApp, HTTP a terceros.
 *
 * Los esquemas son estrictos (`additionalProperties: false`) y las
 * descripciones dicen qué hace, cuándo usarla y cuándo no, porque son el
 * contrato que leerá un modelo el día que se conecte uno. Hoy las ejecuta el
 * motor determinista de @/lib/reno, que corre en la propia tablet.
 */

export type Riesgo = "verde" | "ambar";
export type Lado = "servidor" | "cliente";

export type Esquema = {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
};

export type Herramienta = {
  nombre: string;
  /** Qué hace · cuándo usarla · cuándo no · qué significa cada parámetro. */
  descripcion: string;
  riesgo: Riesgo;
  lado: Lado;
  /** true cuando escribe en el estado del pedido. */
  escribe: boolean;
  esquema: Esquema;
};

const texto = (d: string) => ({ type: "string", description: d });
const entero = (d: string, min: number, max: number) => ({
  type: "integer",
  minimum: min,
  maximum: max,
  description: d,
});

export const HERRAMIENTAS: readonly Herramienta[] = [
  /* ── Lectura ─────────────────────────────────────────────────────────── */
  {
    nombre: "buscar_productos",
    descripcion:
      "Busca prendas en el catálogo real por tipo, color, manga o texto libre y devuelve hasta tres opciones con su foto y su precio de arranque en la lista del cliente. Úsala siempre que el cliente describa una prenda, aunque creas saber el precio: los precios y los colores no se contestan de memoria. Para saber si hay existencia usa existencia_en_tiendas. `consulta` es lo que dijo el cliente tal cual.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        consulta: texto(
          "Lo que dijo el cliente, sin interpretar: «polo negra», «camisa ML azul marino».",
        ),
        limite: entero(
          "Cuántas opciones devolver. Tres es lo que cabe en el chat sin abrumar.",
          1,
          8,
        ),
      },
      required: ["consulta"],
      additionalProperties: false,
    },
  },
  {
    nombre: "ver_producto",
    descripcion:
      "Devuelve el detalle de un modelo concreto: su corrida real de tallas con el precio de cada una en la lista del cliente, su color, su material y cuántas vistas fotográficas tiene. Úsala cuando el cliente ya eligió y hay que capturar cantidades, o cuando pregunte por tallas o por el precio de una talla extendida. `modelo` es el SKU que devolvió buscar_productos, nunca uno inventado.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        modelo: texto("SKU del modelo, con color, como lo devolvió buscar_productos."),
      },
      required: ["modelo"],
      additionalProperties: false,
    },
  },
  {
    nombre: "buscar_logo",
    descripcion:
      "Busca en el índice de logotipos de la sucursal y devuelve clave, nombre y si su arte está publicado. Úsala para ofrecerle al cliente los logotipos que ya existen a su nombre —vale para cualquier cliente, venga o no de la base del ERP—, o para encontrar uno por nombre cuando lo dicte. No la uses para elegir tú el logotipo: hay decenas con la misma descripción y el bordado se produce con la clave, así que siempre propones y la persona toca. Devuelve solo clave y nombre, nunca datos del cliente dueño del logotipo más allá de su nombre comercial.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        consulta: texto("Nombre o clave del logotipo. Vacío significa «los del cliente actual»."),
        soloDelCliente: {
          type: "boolean",
          description: "true para no mostrar logotipos de otros clientes.",
        },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "buscar_conocimiento",
    descripcion:
      "Busca en la base de conocimiento CITABLE: las reglas del ERP leídas de su código (conocimiento/, con archivo:línea), lo que Diego dejó definido, el glosario de la sucursal y las guías de RENO; devuelve los fragmentos más cercanos con su fuente. Úsala para toda duda de «cómo funciona», «qué pasa si», «por qué el sistema…», reglas de Super Fast, temporada, anticipo, posiciones o digitalización, y contesta CITANDO la fuente entre corchetes. Si responde `respaldo: false`, di «no lo sé» y ofrece al asesor: nunca completes de memoria. No la uses para datos vivos —precios, existencias, fechas, pedidos— que tienen su herramienta; si un fragmento contradice a un dato vivo, gana el dato. Con `tema` y sin `pregunta` lee la guía entera (lo que antes hacía consultar_guia).",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        pregunta: texto(
          "La duda tal cual la dijeron, sin interpretar: «¿por qué no me deja levantar sin firma?».",
        ),
        tema: {
          type: "string",
          enum: [
            "flujo",
            "tallas",
            "bordado",
            "logo",
            "entrega",
            "precios",
            "sitio",
            "limites",
            "objeciones",
            "giros",
            "problemas",
          ],
          description:
            "Opcional: limita la búsqueda a una guía de RENO, o la lee entera si no hay pregunta.",
        },
        k: entero("Cuántos fragmentos devolver.", 1, 6),
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "existencia_en_tiendas",
    descripcion:
      "Consulta EN VIVO en el ERP (Spu_ExistenciaxSuc) cuántas piezas disponibles hay de un modelo, por sucursal, con el teléfono de cada tienda. Úsala cuando pregunten «¿hay en otra tienda?», «¿cuántas quedan?» o «¿dónde lo consigo?». Si el ERP no contesta, dilo así: nunca des una existencia de memoria ni la estimes. `sku13` es el modelo de la partida (13 caracteres); si hay una sola prenda en el pedido puedes omitirlo.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        sku13: texto("Modelo + color, 13 caracteres, como viene en la partida."),
        talla: texto("Opcional: la talla (código del ERP, p. ej. «0M», «36»)."),
        partidaId: texto("Opcional: la partida, en vez del modelo."),
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "fecha_de_entrega",
    descripcion:
      "Calcula la fecha de entrega del pedido actual con el servicio único de entrega: calendario Super Fast, festivos, plazos y existencia, todo del ERP en vivo. Úsala cuando pregunten «¿para cuándo?», «¿si es Super Fast cuándo sale?» o antes de prometer un día. Si el ERP no contesta, la respuesta lo dice y tú NO das fecha; si es fecha mínima, di «a partir de». `modalidad` es super-fast o normal; `partidaIds` limita a ciertas prendas.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        modalidad: {
          type: "string",
          enum: ["super-fast", "normal"],
          description: "Super Fast o entrega normal.",
        },
        partidaIds: {
          type: "array",
          items: { type: "string" },
          maxItems: 40,
          description: "Opcional: sólo estas partidas.",
        },
      },
      required: ["modalidad"],
      additionalProperties: false,
    },
  },
  {
    nombre: "historial_del_cliente",
    descripcion:
      "Lee del ERP lo que el cliente QUE SE ESTÁ ATENDIENDO compró en los últimos 24 meses: modelo, talla, piezas y cuántos pedidos. Úsala para «lo mismo de la vez pasada» o para sugerir su talla de siempre. No sirve para ningún otro cliente: la clave la pone la tablet y si mandas otra se rechaza.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        clave: texto("Opcional: la clave del cliente atendido; se ignora si no coincide."),
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "posiciones_validas",
    descripcion:
      "Devuelve las posiciones de bordado que el ERP da de alta para un modelo —las mismas que ofrece el estudio— con su clave y medida máxima. Úsala cuando pregunten «¿dónde se le puede bordar?» o «¿cabe en la manga?» sobre una prenda que no está en la situación. Si no hay posiciones, devuelve el motivo del ERP: dilo, no propongas otras.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        sku: texto("Modelo de 13 caracteres."),
        partidaId: texto("Opcional: la partida, en vez del modelo."),
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "estado_de_pedido",
    descripcion:
      "Consulta en el ERP cómo va un pedido ya levantado: estatus, fecha de entrega de la hoja, producción, si es Super Fast y total. Úsala cuando den serie y folio («¿cómo va el A-12345?»). Sin datos personales: no devuelve nombre, teléfono ni domicilio; si el ERP no contesta, dilo.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        serie: texto("Serie del pedido."),
        folio: texto("Folio del pedido."),
      },
      required: ["serie", "folio"],
      additionalProperties: false,
    },
  },
  {
    nombre: "alarmas_activas",
    descripcion:
      "Lee las alarmas vivas del pedido —las mismas de la campana y del cierre— con qué está pasando, el tip para resolverlo y dónde se arregla. Úsala SIEMPRE ante «¿por qué no me deja levantar?», «¿qué falta?» o «¿qué es ese aviso?», antes de buscar en el conocimiento. Explica primero las que no dejan avanzar y ofrece llevar al lugar con ir_a_alarma.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    nombre: "resumen_pedido",
    descripcion:
      "Devuelve el pedido tal como está: partidas, tallas con cantidades, bordados con su posición y tamaño, cargos y totales del servidor. Úsala antes de cualquier edición para saber de qué estás hablando, y cuando el cliente pregunte cómo va su pedido. Es la única forma honesta de contestar «¿qué llevo?»: nunca lo reconstruyas de la conversación.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    nombre: "cotizar",
    descripcion:
      "Cotiza en el servidor una o varias configuraciones hipotéticas y devuelve subtotal, IVA, total y desglose de cada una, sin tocar el pedido ni consumir folio. Úsala para «¿en cuánto va mi suma?» y para «cotízame estas otras siete» — comparar no debe ensuciar el pedido. Es la ÚNICA fuente de cualquier monto que pronuncias: no calcules ni sumes tú nunca.",
    riesgo: "verde",
    lado: "servidor",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        escenarios: {
          type: "array",
          maxItems: 12,
          description:
            "Configuraciones a cotizar. Una sola con el pedido actual contesta «en cuánto va»; varias arman una tabla comparativa.",
          items: { type: "object" },
        },
      },
      required: ["escenarios"],
      additionalProperties: false,
    },
  },

  /* ── Escritura sobre el contenido del pedido ─────────────────────────── */
  {
    nombre: "editar_partida",
    descripcion:
      "Cambia el contenido de una partida: agrega tallas, cambia cantidades, cambia la manga o marca el recorte. Úsala en cuanto el cliente lo pida —«en vez de 4 que sean 8»— sin pedir permiso: es reversible y deja «Deshacer». No la uses para quitar la partida completa (eso es quitar_partida) ni para tocar precios, que no se pueden tocar. `cantidad` en 0 vacía esa talla, no borra la partida.",
    riesgo: "verde",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: {
        partidaId: texto("Id de la partida, tal como lo devuelve resumen_pedido."),
        talla: texto("Código de talla del ERP: CH, 0M, 0L, XL, 2L…"),
        cantidad: entero("Piezas de esa talla. 0 la vacía.", 0, 99),
        manga: {
          type: "string",
          enum: ["Original", "Larga", "Corta"],
          description: "Manga pedida.",
        },
        recorte: {
          type: "boolean",
          description: "true si hay que recortar la manga (lleva mano de obra).",
        },
      },
      required: ["partidaId"],
      additionalProperties: false,
    },
  },
  {
    nombre: "quitar_partida",
    descripcion:
      "Saca una partida completa del pedido, con sus tallas y sus bordados. ÁMBAR: antes de llamarla tienes que estar seguro de cuál es; si hay más de una candidata, pregunta con opciones tocables y no adivines. La plataforma pide confirmación con el eco exacto de la partida antes de ejecutarla, y deja «Deshacer» después.",
    riesgo: "ambar",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: { partidaId: texto("Id de la partida a quitar.") },
      required: ["partidaId"],
      additionalProperties: false,
    },
  },
  {
    nombre: "duplicar_pedido",
    descripcion:
      "Duplica el pedido completo o una partida: misma prenda, misma curva, mismos bordados. Úsala para «quiero otro igual» o «duplica el pedido». No la confundas con cotizar: duplicar SÍ cambia el pedido, cotizar no. Es reversible y deja «Deshacer».",
    riesgo: "verde",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: {
        partidaId: texto("Id de una partida. Si se omite, se duplica el pedido entero."),
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    nombre: "editar_bordado",
    descripcion:
      "Pone o cambia un bordado: qué logotipo, en qué posiciones y de qué tamaño, sobre las tallas de una partida. Úsala en cuanto el cliente lo diga, incluso con varias posiciones en la misma frase, y reusa el logotipo que ya trae el pedido si no nombró otro. No inventes la clave del logotipo: sale de buscar_logo y la elige la persona. Cambiar un bordado invalida la vista previa y tira la firma, y eso es correcto.",
    riesgo: "verde",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: {
        partidaId: texto("Id de la partida."),
        logo: texto("Clave del logotipo, de buscar_logo."),
        logoNombre: texto("Nombre del logotipo, para poder decirlo en voz alta."),
        posiciones: {
          type: "array",
          items: { type: "string" },
          description: "Claves de posición. Varias a la vez: es lo normal en mostrador.",
        },
        tamano: {
          type: "string",
          enum: ["chico", "mediano", "grande"],
          description: "Tamaño del bordado.",
        },
        tipo: texto("Técnica: Bordado, Impreso, Vinil, Parche."),
      },
      required: ["partidaId", "logo", "posiciones"],
      additionalProperties: false,
    },
  },
  {
    nombre: "quitar_logo",
    descripcion:
      "Quita el bordado de una o varias posiciones de una partida. ÁMBAR: primero desambigua. Si el pedido trae más de un bordado y el cliente dijo «quítame el logo» sin decir cuál, pregunta con las opciones tocables; solo cuando quede uno llamas a la herramienta. La plataforma confirma con el eco exacto («¿Quito el logotipo ACME del pecho izquierdo de la filipina azul?») y deja «Deshacer».",
    riesgo: "ambar",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: {
        partidaId: texto("Id de la partida."),
        posiciones: {
          type: "array",
          items: { type: "string" },
          description: "Claves de posición cuyo bordado sale.",
        },
      },
      required: ["partidaId", "posiciones"],
      additionalProperties: false,
    },
  },
  {
    nombre: "editar_entrega",
    descripcion:
      "Cambia la forma de entrega entre tienda y domicilio, y la dirección. ÁMBAR: cambiar la entrega cambia a dónde llega la mercancía, así que se confirma con el eco de la dirección completa antes de ejecutarse. Úsala solo cuando el cliente lo pida; no la uses para «corregir» una dirección que te parezca incompleta.",
    riesgo: "ambar",
    lado: "cliente",
    escribe: true,
    esquema: {
      type: "object",
      properties: {
        tipo: { type: "string", enum: ["TIENDA", "DOMICILIO"], description: "Forma de entrega." },
        calle: texto("Calle."),
        numExt: texto("Número exterior."),
        colonia: texto("Colonia."),
        codigoPostal: texto("Código postal."),
        municipio: texto("Municipio."),
        estado: texto("Estado."),
      },
      required: ["tipo"],
      additionalProperties: false,
    },
  },

  /* ── Sin datos: solo mueven a la persona ─────────────────────────────── */
  {
    nombre: "navegar",
    descripcion:
      "Lleva la pantalla a donde corresponde: inicio (`bienvenida`), datos del cliente (`cliente`), prendas (`prendas`), personalizar logotipo (`bordado`) o cerrar (`cerrar`). Úsala cuando el cliente pida algo que se hace en otra pantalla, y SIEMPRE que te pidan algo que no puedes hacer —firmar, confirmar, marcar el consentimiento— para dejarlo justo frente al botón. Mueve la pantalla; no toca ningún control.",
    riesgo: "verde",
    lado: "cliente",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        paso: {
          type: "string",
          enum: ["bienvenida", "cliente", "prendas", "bordado", "cerrar"],
          description: "Pantalla a la que llevar.",
        },
        porque: texto("Una frase de por qué se mueve, para decirla al cliente."),
      },
      required: ["paso"],
      additionalProperties: false,
    },
  },
  {
    nombre: "ir_a_alarma",
    descripcion:
      "Lleva la pantalla al control exacto donde se arregla una alarma, igual que el botón «Ir a arreglarlo»: abre la pantalla, la prenda y la posición, y resalta el control. Úsala después de alarmas_activas cuando el cliente acepte ir a arreglarlo. No arregla nada por sí misma: el toque lo sigue dando la persona.",
    riesgo: "verde",
    lado: "cliente",
    escribe: false,
    esquema: {
      type: "object",
      properties: { id: texto("El `id` de la alarma, tal como lo dio alarmas_activas.") },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    nombre: "llamar_asesor",
    descripcion:
      "Pide ayuda de una persona del mostrador y deja el motivo en la bitácora. Úsala cuando no tengas el dato confirmado (todo lo marcado PENDIENTE DE UNITAM), cuando no entiendas por segunda vez, o cuando el cliente pida algo fuera de la plataforma. No la uses como salida fácil de una duda que sí puedes consultar.",
    riesgo: "verde",
    lado: "cliente",
    escribe: false,
    esquema: {
      type: "object",
      properties: {
        motivo: texto(
          "Qué se necesita, en una frase. Queda en la bitácora para destilarlo a las guías.",
        ),
      },
      required: ["motivo"],
      additionalProperties: false,
    },
  },
] as const;

export const POR_NOMBRE = new Map(HERRAMIENTAS.map((h) => [h.nombre, h]));

/** Las que piden aprobación explícita antes de ejecutarse. */
export const AMBAR = HERRAMIENTAS.filter((h) => h.riesgo === "ambar").map((h) => h.nombre);

/** Las que escriben en el pedido. Solo una con efecto por turno. */
export const DE_ESCRITURA = HERRAMIENTAS.filter((h) => h.escribe).map((h) => h.nombre);

/* Lo ROJO, enumerado para que se pueda auditar que NO existe como herramienta.
 * Si alguna de estas cadenas apareciera como nombre en HERRAMIENTAS, la prueba
 * de evals/reno lo reprueba. */
export const PROHIBIDAS = [
  "marcar_consentimiento",
  "activar_bordado",
  "elegir_logo_en_pantalla",
  "generar_bordado",
  "firmar",
  "confirmar_bordado",
  "confirmar_pedido",
  "enviar_pedido_nt",
  "fijar_precio",
  "aplicar_descuento",
  "leer_rfc",
  "leer_whatsapp",
  "buscar_otros_clientes",
  "enviar_correo",
  "enviar_whatsapp",
] as const;

/** Máximo de vueltas de herramientas en un turno. Un tope, no una sugerencia. */
export const MAX_ITERACIONES = 6;
