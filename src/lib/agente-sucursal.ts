import { SUCURSALES } from "@/lib/datos-reales";

/* Agente y sucursal · módulos CatAgentes, Sucursales y CatClasificacionPedidos
 * del ERP (leídos el 2026-09-14).
 *
 * POR QUÉ EXISTE ESTO. El ERP no guarda un cliente sin vendedor
 * (`UscClientesEdit.cs:455`) y no factura sin agente
 * (`UscVentaMostrador.cs:699`). El agente no es un campo de adorno: es la
 * persona a la que se le carga la venta, a la que le llega la autorización del
 * logotipo al correo, y contra la que se mide la meta del mes. Sin él, lo que en
 * la tablet se ve como un pedido terminado es papel: el ERP lo rechaza al
 * guardar, y la recaptura ocurre cuando el cliente ya se fue.
 *
 * Y el agente no existe solo. El padrón se lista SIEMPRE por sucursal y por
 * nada más que sucursal (`Spu_CatAgentes_Sel` tiene un único parámetro). Así
 * que "quién atiende" y "desde dónde se atiende" son la misma pregunta: por eso
 * las dos reglas viven en el mismo archivo.
 *
 * LO QUE NO SE PUEDE HACER AQUÍ. No tenemos el padrón de agentes. No se
 * inventa: `PADRON_DE_AGENTES` queda vacío y `HAY_PADRON_DE_AGENTES` lo dice en
 * voz alta, para que la pantalla pueda avisar "falta el catálogo" en lugar de
 * mostrar una lista falsa. Lo que sí se puede es todo lo demás: qué campos son
 * obligatorios, cómo se normalizan, qué clave es intocable, y quién es dueño de
 * qué sucursal.
 *
 * Tres cosas se implementan MEJOR que el ERP, y están marcadas donde ocurren:
 *   · El correo del agente se valida como correo (el ERP solo mira que no esté
 *     vacío, y es el correo por donde viajan las autorizaciones).
 *   · Los faltantes de una regla de clasificación se acumulan y se avisan
 *     juntos (el ERP corta en el primero: once viajes para once campos).
 *   · La confirmación de "a qué artículos le pega esta regla" se decide con el
 *     texto que se acaba de capturar, no con el valor viejo del registro, que
 *     es lo que hace el ERP y por eso casi nunca la muestra.
 *
 * La auditoría completa, con las 70 reglas y su evidencia:
 * `conocimiento/negocio/reglas-agentes-sucursales.md`.
 */

/* ── 1. El agente ─────────────────────────────────────────────────────────── */

/** Un agente del padrón, tal como lo devuelve el ERP.
 *
 * `clave` es el identificador con el que la venta queda cargada. En el ERP el
 * campo está DESHABILITADO en pantalla (`UscCatAgentes.Designer.cs:540`): nadie
 * la escribe, la asigna el servidor al dar de alta. */
export type Agente = {
  clave: string;
  nombre: string;
  nomina: string;
  correo: string;
  /** Clave de puesto. El catálogo de puestos no lo tenemos. */
  puesto: string;
  celular: string;
  /** Clave de la sucursal a la que pertenece. */
  sucursal: string;
};

/** BRECHA DECLARADA. El padrón real de agentes por sucursal no está en
 * `datos-reales/`. Vacío a propósito: una lista inventada de vendedoras es peor
 * que una lista vacía, porque la venta se carga a una persona que no existe. */
export const PADRON_DE_AGENTES: readonly Agente[] = [];

export const HAY_PADRON_DE_AGENTES = PADRON_DE_AGENTES.length > 0;

/** Los agentes de una sucursal.
 *
 * El ERP no sabe pedir "todos los agentes": el único parámetro de la consulta
 * es la sucursal (`CatAgentesRepository.cs:200-205`). Aquí es igual, para que
 * nadie se acostumbre a una lista global que después no va a existir. */
export function agentesDeSucursal(
  sucursal: string,
  padron: readonly Agente[] = PADRON_DE_AGENTES,
): Agente[] {
  const s = sucursal.trim().toUpperCase();
  if (s === "") return [];
  return padron.filter((a) => a.sucursal.trim().toUpperCase() === s);
}

/** La clave del agente NO se captura en el mostrador: la asigna el servidor.
 * Está aquí como constante para que quien arme la pantalla no ponga una caja de
 * texto donde el ERP puso un campo apagado. */
export const CLAVE_DE_AGENTE_LA_ASIGNA_EL_SERVIDOR = true;

/** Los primeros 4 caracteres de la clave de agente identifican su grupo: el
 * ERP los usa para dejar que un compañero autorice en lugar de un agente dado
 * de baja (`UscAutorizarLogos.cs:543`). */
export const LARGO_PREFIJO_AGENTE = 4;

export function prefijoDeAgente(clave: string): string {
  return clave.trim().toUpperCase().slice(0, LARGO_PREFIJO_AGENTE);
}

/** Dos agentes del mismo grupo, según el prefijo de su clave.
 *
 * BRECHA DECLARADA: el ERP compara los 4 primeros caracteres, pero NO consta
 * que esos 4 caracteres sean los de la clave de sucursal. Sin el padrón no se
 * puede confirmar. Mientras tanto la comparación es entre agentes, nunca entre
 * agente y sucursal. */
export function mismaFamiliaDeAgentes(claveA: string, claveB: string): boolean {
  const a = prefijoDeAgente(claveA);
  const b = prefijoDeAgente(claveB);
  return a.length === LARGO_PREFIJO_AGENTE && a === b;
}

/** Lo que se captura de un agente. La clave no está: no se captura. */
export type BorradorAgente = {
  nombre: string;
  nomina: string;
  correo: string;
  puesto: string;
  celular: string;
  /** Meta de venta en pesos. Opcional en el ERP; cero es un valor válido. */
  meta: number;
};

/** Topes reales de los campos, leídos de la pantalla del ERP
 * (`UscCatAgentes.Designer.cs`). No son adorno: el servidor tiene columnas de
 * ese tamaño y lo que sobra se corta sin avisar. */
export const LARGOS_AGENTE = {
  nomina: 6,
  nombre: 80,
  correo: 80,
  celular: 10,
} as const;

/** Los cuatro campos que el ERP exige, en el mismo orden en que los revisa
 * `UscCatAgentes.cs:260-282`. El texto de la derecha es lo que se le dice a
 * quien captura, no el nombre del campo. */
export const CAMPOS_AGENTE = [
  ["nombre", "el nombre completo de quien atiende"],
  ["nomina", "su número de nómina"],
  ["correo", "su correo, que es por donde le llegan las autorizaciones"],
  ["puesto", "su puesto"],
] as const satisfies readonly (readonly [keyof BorradorAgente, string])[];

export type FaltaAgente = { campo: keyof BorradorAgente; que: string };

/* Forma mínima de un correo. NO se usa `correoValido` de `@/lib/sat`: ese
 * rechaza a propósito los correos internos de UNITAM, porque el de allá es el
 * del CLIENTE. El correo de un agente es justamente un correo de UNITAM. */
const FORMA_DE_CORREO = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** Qué le falta a un agente para que el ERP lo acepte.
 *
 * Se devuelve la lista COMPLETA, no el primer faltante: el ERP también acumula
 * (`UscCatAgentes.cs:284-288`) y quien captura arregla todo de una vez. */
export function faltaParaAgente(b: BorradorAgente): FaltaAgente[] {
  const out: FaltaAgente[] = [];

  for (const [campo, que] of CAMPOS_AGENTE) {
    if (!String(b[campo] ?? "").trim()) out.push({ campo, que });
  }

  const nomina = String(b.nomina ?? "").trim();
  if (nomina && nomina.length > LARGOS_AGENTE.nomina) {
    out.push({
      campo: "nomina",
      que: `un número de nómina de ${LARGOS_AGENTE.nomina} caracteres o menos`,
    });
  }

  const nombre = String(b.nombre ?? "").trim();
  if (nombre.length > LARGOS_AGENTE.nombre) {
    out.push({ campo: "nombre", que: `un nombre de ${LARGOS_AGENTE.nombre} caracteres o menos` });
  }

  const correo = String(b.correo ?? "").trim();
  if (correo) {
    if (correo.length > LARGOS_AGENTE.correo) {
      out.push({ campo: "correo", que: `un correo de ${LARGOS_AGENTE.correo} caracteres o menos` });
    } else if (!FORMA_DE_CORREO.test(correo)) {
      /* Mejora sobre el ERP, que solo revisa que no esté vacío. Un correo mal
       * escrito no truena nada: simplemente la autorización del logotipo nunca
       * llega y el pedido se queda parado sin que nadie sepa por qué. */
      out.push({ campo: "correo", que: "un correo bien escrito, con arroba y dominio" });
    }
  }

  /* El celular es opcional, pero si se captura son diez dígitos exactos: la
   * pantalla del ERP tiene máscara numérica de diez posiciones. */
  const celular = String(b.celular ?? "").trim();
  if (celular && !new RegExp(`^\\d{${LARGOS_AGENTE.celular}}$`).test(celular)) {
    out.push({ campo: "celular", que: `un celular de ${LARGOS_AGENTE.celular} dígitos` });
  }

  return out;
}

/** Deja el borrador como lo guarda el ERP: nombre en MAYÚSCULAS, correo en
 * minúsculas, celular solo dígitos, y todo recortado a su tope. */
export function normalizarAgente(b: BorradorAgente): BorradorAgente {
  return {
    nombre: String(b.nombre ?? "")
      .trim()
      .toUpperCase()
      .slice(0, LARGOS_AGENTE.nombre),
    nomina: String(b.nomina ?? "")
      .trim()
      .slice(0, LARGOS_AGENTE.nomina),
    correo: String(b.correo ?? "")
      .trim()
      .toLowerCase()
      .slice(0, LARGOS_AGENTE.correo),
    puesto: String(b.puesto ?? "").trim(),
    celular: String(b.celular ?? "")
      .replace(/\D/g, "")
      .slice(0, LARGOS_AGENTE.celular),
    meta: Number.isFinite(b.meta) ? b.meta : 0,
  };
}

export function motivoAgente(faltan: readonly FaltaAgente[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para dar de alta a quien atiende falta ${texto}. Sin agente el sistema no guarda al cliente ni deja facturar.`;
}

/** Qué decirle a la trabajadora cuando hay que elegir agente y no hay padrón.
 * Vacío cuando sí lo hay: la pantalla no dice nada de más. */
export function avisoDePadronDeAgentes(sucursal: string): string {
  if (HAY_PADRON_DE_AGENTES) return "";
  return `Falta cargar la lista de quién atiende en ${sucursal.trim() || "esta sucursal"}. El pedido necesita agente para entrar al sistema.`;
}

/* ── 2. La sucursal ───────────────────────────────────────────────────────── */

/** La clave de sucursal NO se puede cambiar. El ERP solo tiene un procedimiento
 * de actualización y recibe dos parámetros: Clave —que viaja como
 * identificador— y Nombre (`Spu_Sucursal_Upd.cs:54-55`). Tiene que ser así: de
 * la clave cuelgan el folio del pedido, la ficha del cliente, el logotipo y la
 * factura. Cambiarla es perder el historial. */
export const CLAVE_DE_SUCURSAL_ES_INMUTABLE = true;

/** ¿Esta clave es una de las sucursales reales? */
export function sucursalConocida(clave: string): boolean {
  const c = clave.trim().toUpperCase();
  return SUCURSALES.some((s) => s.clave === c);
}

/** La serie con la que esa sucursal numera sus folios. `null` si no la
 * conocemos: no se inventa una serie, porque el folio diría que el pedido salió
 * de una sucursal que no existe. */
export function serieDeSucursal(clave: string): string | null {
  const c = clave.trim().toUpperCase();
  return SUCURSALES.find((s) => s.clave === c)?.serie ?? null;
}

export type FaltaSucursal = { campo: "clave" | "nombre"; que: string };

/** Qué le falta a un cambio de sucursal para poder guardarse.
 *
 * El ERP no revisa NADA aquí: guarda y cierra (`UscSucEdit.cs:28-32`). Un
 * nombre vacío deja a la sucursal sin nombre en los seis listados del sistema y
 * en todo combo que la muestre; y como la lista se ordena por nombre, se va al
 * principio de todas. Eso sí se arregla. */
export function faltaParaCambiarSucursal(
  claveOriginal: string,
  claveNueva: string,
  nombreNuevo: string,
): FaltaSucursal[] {
  const out: FaltaSucursal[] = [];

  const original = claveOriginal.trim().toUpperCase();
  const nueva = claveNueva.trim().toUpperCase();

  if (!original || !sucursalConocida(original)) {
    out.push({ campo: "clave", que: "una sucursal que exista" });
  } else if (nueva !== original) {
    out.push({
      campo: "clave",
      que: "dejar la clave como estaba: de ella cuelgan los folios, los clientes y las facturas ya levantadas",
    });
  }

  if (!nombreNuevo.trim()) {
    out.push({ campo: "nombre", que: "el nombre con el que se ve la sucursal en las listas" });
  }

  return out;
}

export function motivoSucursal(faltan: readonly FaltaSucursal[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para guardar la sucursal falta ${texto}.`;
}

/* ── 3. Quién trabaja en qué sucursal ─────────────────────────────────────── */

/** Los únicos grupos de usuarios que el ERP deja configurar por sucursal, con
 * sus números escritos duro en la pantalla (`UscSucursalGral.cs:40`).
 *
 * BRECHA DECLARADA: sabemos que son el 5, el 27 y el 9; no sabemos qué es cada
 * uno. Por eso van como números y no como nombres inventados. */
export const GRUPOS_CONFIGURABLES = [5, 27, 9] as const;

export function grupoConfigurable(grupo: number): boolean {
  return (GRUPOS_CONFIGURABLES as readonly number[]).includes(grupo);
}

/** Un par usuario-sucursal dentro de un grupo. Es lo que el ERP manda como XML
 * al guardar (`SucursalGralRepository.cs:81-99`). */
export type AsignacionSucursal = {
  grupo: number;
  usuario: string;
  sucursal: string;
};

export type ResultadoAsignacion = {
  ok: boolean;
  /** Vacío si `ok`. Si no, el motivo escrito para quien configura. */
  motivo: string;
  asignaciones: AsignacionSucursal[];
};

const mismaSucursal = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const mismoUsuario = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

/** Quién tiene esa sucursal dentro de ese grupo, o `null` si está libre. */
export function duenoDeSucursal(
  asignaciones: readonly AsignacionSucursal[],
  grupo: number,
  sucursal: string,
): string | null {
  const a = asignaciones.find((x) => x.grupo === grupo && mismaSucursal(x.sucursal, sucursal));
  return a?.usuario ?? null;
}

/** Asigna una sucursal a un usuario dentro de un grupo.
 *
 * LA REGLA: dentro de un mismo grupo, una sucursal tiene UN SOLO dueño. El ERP
 * la marca como tomada, la pinta en gris y no deja arrastrarla otra vez
 * (`UscSucursalGral.cs:303-306`). No es un detalle de interfaz: es quién
 * responde por esa tienda. Dos responsables es ninguno.
 *
 * La misma sucursal sí puede tener un dueño distinto en CADA grupo: al cambiar
 * de grupo el ERP devuelve todas al pool antes de repintar
 * (`SucursalEditor.cs:286-292`).
 *
 * Se compara SOLO por clave. El ERP compara por clave O por nombre
 * indistintamente (`SucursalEditor.cs:261`), y con eso el nombre de una
 * sucursal puede terminar asignando otra. */
export function asignarSucursal(
  asignaciones: readonly AsignacionSucursal[],
  nueva: AsignacionSucursal,
): ResultadoAsignacion {
  const copia = [...asignaciones];

  if (!grupoConfigurable(nueva.grupo)) {
    return {
      ok: false,
      motivo: "Ese grupo no se configura por sucursal.",
      asignaciones: copia,
    };
  }

  if (!sucursalConocida(nueva.sucursal)) {
    return {
      ok: false,
      motivo: `No encontramos la sucursal ${nueva.sucursal.trim()}.`,
      asignaciones: copia,
    };
  }

  if (!nueva.usuario.trim()) {
    return { ok: false, motivo: "Falta decir de quién es la sucursal.", asignaciones: copia };
  }

  const dueno = duenoDeSucursal(copia, nueva.grupo, nueva.sucursal);
  if (dueno !== null) {
    if (mismoUsuario(dueno, nueva.usuario)) {
      return { ok: true, motivo: "", asignaciones: copia };
    }
    return {
      ok: false,
      motivo: `${nueva.sucursal.trim()} ya es de ${dueno} en este grupo. Quítasela primero.`,
      asignaciones: copia,
    };
  }

  copia.push({
    grupo: nueva.grupo,
    usuario: nueva.usuario.trim(),
    sucursal: nueva.sucursal.trim().toUpperCase(),
  });
  return { ok: true, motivo: "", asignaciones: copia };
}

/** Le quita la sucursal a un usuario y la devuelve al pool, en una sola
 * operación, igual que el ERP (`SucursalEditor.cs:279-283`). */
export function quitarSucursal(
  asignaciones: readonly AsignacionSucursal[],
  quitar: AsignacionSucursal,
): AsignacionSucursal[] {
  return asignaciones.filter(
    (x) =>
      !(
        x.grupo === quitar.grupo &&
        mismoUsuario(x.usuario, quitar.usuario) &&
        mismaSucursal(x.sucursal, quitar.sucursal)
      ),
  );
}

/** Las sucursales de un usuario dentro de un grupo, ordenadas por clave.
 *
 * El ERP las ordena por NOMBRE (`UscSucursalGral.cs:110-111`), que es lo
 * correcto para quien configura; aquí se ordena por clave porque el nombre de
 * sucursal no está en `datos-reales/`. Declarado, no escondido. */
export function sucursalesDeUsuario(
  asignaciones: readonly AsignacionSucursal[],
  grupo: number,
  usuario: string,
): string[] {
  return asignaciones
    .filter((x) => x.grupo === grupo && mismoUsuario(x.usuario, usuario))
    .map((x) => x.sucursal)
    .sort((a, b) => a.localeCompare(b, "es"));
}

/* ── 4. La clasificación de pedidos ───────────────────────────────────────── */

/** Una regla del catálogo de clasificación de pedidos.
 *
 * Esto NO es por sucursal. Es el único catálogo de los tres que auditamos que
 * aplica igual en las 102: ninguno de sus cinco procedimientos recibe sucursal.
 * Por eso una regla mal capturada aquí no se equivoca en una tienda, se
 * equivoca en todas. */
export type ReglaClasificacion = {
  /** Clase de artículo. Sale del catálogo de clases, no es texto libre. */
  familia: string;
  nivelSemana: number;
  puntadas: number;
  cantColores: number;
  tipoAguja: string;
  tipoLogotipo: string;
  cantPiezasMax: number;
  cantTallasMax: number;
  cantModelosMax: number;
  posicion: string;
  /** Texto que el artículo debe contener. El único campo opcional. */
  artContiene: string;
};

export const LARGOS_CLASIFICACION = {
  tipoLogotipo: 10,
  posicion: 3,
} as const;

/** El mínimo de todo contador de esta pantalla es 1.
 *
 * El ERP los sugiere en 1 al limpiar y después no revisa el rango
 * (`UscEditorClasificaiconPedidos.cs:83-96`). Un máximo de piezas en cero es
 * una regla que o atrapa todo o no atrapa nada, y no hay manera de saber cuál
 * hasta que la producción se para. */
export const MINIMO_CLASIFICACION = 1;

/** Los diez campos obligatorios, en el orden en que los revisa el ERP
 * (`UscEditorClasificaiconPedidos.cs:99-162`). `artContiene` no está: es el
 * único opcional. */
export const CAMPOS_CLASIFICACION = [
  ["familia", "la familia de prenda"],
  ["nivelSemana", "el nivel-semana"],
  ["puntadas", "las puntadas"],
  ["cantColores", "la cantidad de colores"],
  ["tipoAguja", "el tipo de aguja"],
  ["tipoLogotipo", "el tipo de logotipo"],
  ["cantPiezasMax", "el máximo de piezas"],
  ["cantTallasMax", "el máximo de tallas"],
  ["cantModelosMax", "el máximo de modelos"],
  ["posicion", "la posición"],
] as const satisfies readonly (readonly [keyof ReglaClasificacion, string])[];

/** Los seis campos que son números. El ERP los valida como "no vacíos" y luego
 * los convierte a entero sin red: cualquier cosa que no sea número le tira la
 * pantalla (`UscEditorClasificaiconPedidos.cs:65-72`). */
export const CONTADORES_CLASIFICACION = [
  "nivelSemana",
  "puntadas",
  "cantColores",
  "cantPiezasMax",
  "cantTallasMax",
  "cantModelosMax",
] as const satisfies readonly (keyof ReglaClasificacion)[];

export type FaltaClasificacion = { campo: keyof ReglaClasificacion; que: string };

/** Deja la regla como la guarda el ERP: mayúsculas y sin espacios en tipo de
 * aguja, tipo de logotipo, posición y texto del artículo. La familia NO se
 * toca: viene de un combo y se guarda tal cual (`:64` contra `:68-74`). */
export function normalizarClasificacion(r: ReglaClasificacion): ReglaClasificacion {
  const mayus = (v: string) =>
    String(v ?? "")
      .trim()
      .toUpperCase();
  return {
    familia: String(r.familia ?? "").trim(),
    nivelSemana: r.nivelSemana,
    puntadas: r.puntadas,
    cantColores: r.cantColores,
    tipoAguja: mayus(r.tipoAguja),
    tipoLogotipo: mayus(r.tipoLogotipo),
    cantPiezasMax: r.cantPiezasMax,
    cantTallasMax: r.cantTallasMax,
    cantModelosMax: r.cantModelosMax,
    posicion: mayus(r.posicion),
    artContiene: mayus(r.artContiene),
  };
}

/** Qué le falta a una regla de clasificación para poder guardarse.
 *
 * Se devuelven TODOS los faltantes. El ERP corta en el primero y devuelve
 * (`:101-105` y los nueve iguales): con once campos son hasta once viajes para
 * enterarse de lo que falta. */
export function faltaParaClasificacion(r: ReglaClasificacion): FaltaClasificacion[] {
  const out: FaltaClasificacion[] = [];
  const contadores = CONTADORES_CLASIFICACION as readonly (keyof ReglaClasificacion)[];

  for (const [campo, que] of CAMPOS_CLASIFICACION) {
    const valor = r[campo];
    if (contadores.includes(campo)) {
      if (typeof valor !== "number" || !Number.isFinite(valor)) {
        out.push({ campo, que: `${que} en número` });
      } else if (!Number.isInteger(valor) || valor < MINIMO_CLASIFICACION) {
        out.push({
          campo,
          que: `${que} en un número entero de ${MINIMO_CLASIFICACION} para arriba`,
        });
      }
      continue;
    }
    if (!String(valor ?? "").trim()) out.push({ campo, que });
  }

  const tipoLogotipo = String(r.tipoLogotipo ?? "").trim();
  if (tipoLogotipo.length > LARGOS_CLASIFICACION.tipoLogotipo) {
    out.push({
      campo: "tipoLogotipo",
      que: `un tipo de logotipo de ${LARGOS_CLASIFICACION.tipoLogotipo} caracteres o menos`,
    });
  }

  const posicion = String(r.posicion ?? "").trim();
  if (posicion.length > LARGOS_CLASIFICACION.posicion) {
    out.push({
      campo: "posicion",
      que: `una posición de ${LARGOS_CLASIFICACION.posicion} caracteres o menos`,
    });
  }

  return out;
}

/** ¿Hay que enseñar la lista de artículos que esta regla va a atrapar, y
 * pedir que la acepten, antes de guardar?
 *
 * LA REGLA: si la clasificación filtra por un texto contenido en el artículo,
 * el ERP muestra primero la lista exacta de artículos alcanzados —clave y
 * descripción— y pide confirmar: "Estos artículos son los que tomarán esta
 * validación en el pedido. ¿Estás de acuerdo?" (`ConfirmacionForm .cs:160`).
 * Si se contesta que no, no se guarda nada. Un catálogo que le cambia el
 * comportamiento a muchos pedidos no se guarda a ciegas.
 *
 * CORRECCIÓN AL ERP. La condición del ERP lee el valor VIEJO del registro
 * (`:164`), que en una regla nueva está vacío porque solo se llena noventa
 * líneas después, al guardar (`:74`). Resultado: en la práctica esa
 * confirmación casi nunca aparece y las reglas nuevas se guardan sin que nadie
 * vea a qué le pegan. Aquí se decide con el texto que se acaba de capturar. */
export function requiereConfirmacionDeArticulos(r: ReglaClasificacion): boolean {
  return String(r.artContiene ?? "").trim() !== "";
}

export function motivoClasificacion(faltan: readonly FaltaClasificacion[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para guardar la regla falta ${texto}. Esta regla aplica en todas las sucursales, no solo en la tuya.`;
}

/* ── 5. Lo que no tenemos ─────────────────────────────────────────────────── */

/** BRECHA DECLARADA. Lo que el ERP usa en estos tres módulos y no está en
 * `datos-reales/`. No se inventa: se declara y se deja pendiente. */
export const BRECHAS_DECLARADAS: readonly string[] = [
  "El padrón de agentes por sucursal no existe en datos-reales. Es el hueco más caro del grupo: sin él no hay a quién elegir en el alta de cliente ni al facturar, y el ERP rechaza las dos cosas (UscClientesEdit.cs:455 y UscVentaMostrador.cs:699). PADRON_DE_AGENTES queda vacío y HAY_PADRON_DE_AGENTES lo dice, en lugar de mostrar una lista falsa.",
  "El padrón de RRHH no lo tenemos. Un agente no se inventa: nace de un número de nómina que el ERP consulta para traer nombre y puesto ya resueltos (UscCatAgentes.cs:293-305). Aquí el nombre y el puesto se capturan a mano, así que quedan sin cotejar contra nómina.",
  "El catálogo de puestos, su equivalencia con RRHH (CatPuestosItem.PuestoRH) y el catálogo de grupos de agentes con su usuario autorizador (CatGruposItem.UsuarioAut) no están. El puesto del agente se valida como obligatorio, no como perteneciente a un catálogo.",
  "El catálogo de perfiles del ERP no lo tenemos. En estos tres módulos aparecen nueve números de perfil —1, 5, 7, 9, 14, 27, 32, 33 y 93— que deciden quién cambia el puesto de un agente, quién modifica una sucursal y quién ve los datos bancarios. Ninguno se puede mapear a un rol de la plataforma todavía, así que aquí no hay reglas de permiso: están catalogadas y pendientes.",
  "La asignación usuario -> sucursales del ERP no la tenemos. asignarSucursal() implementa la regla de un solo dueño por grupo, pero arranca con la lista que se le pase: hoy nadie tiene sucursales asignadas.",
  "Qué significan los grupos 5, 27 y 9 no consta. Van como números, igual que en el ERP, y no como nombres inventados.",
  "Las banderas por sucursal no están en datos-reales: VerCotPedxAge (si cada quien ve solo sus pedidos), SucLib, SuperFast, envío directo, prospectos, TaxSchid, ClienteMostrador, manejadescto, Timbrar y las cuentas contables. De datos-reales solo tenemos clave y serie.",
  "El domicilio de paquetería de la sucursal y su RFC no los tenemos. No son la dirección de mostrador: son campos aparte del ERP (SucursalesDomiciliosRepository.cs:198-209), y son a donde viaja un pedido que se recoge en otra sucursal.",
  "El nombre de cada sucursal no está en datos-reales, solo su clave. Por eso sucursalesDeUsuario() ordena por clave y no por nombre, que es como lo ordena el ERP.",
  "El catálogo de clases de artículo no lo tenemos, así que la familia de una regla de clasificación se valida como obligatoria pero no contra el catálogo. Y el procedimiento que dice a qué artículos alcanza una regla (Usp_ObtieneArtXClaseXDesc) tampoco: requiereConfirmacionDeArticulos() dice CUÁNDO hay que confirmar, pero la lista de artículos que se le enseña a quien captura todavía no se puede armar.",
];
