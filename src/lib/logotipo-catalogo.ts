/* El catálogo del logotipo · módulos Logotipos, LogosSinContorno y
 * LogosDiseniadora del ERP (2026-09-14).
 *
 * Los otros módulos de logotipo que ya viven aquí tratan de la PIEZA: cuántos
 * hilos aguanta (`limites-logo.ts`), cuánto mide en el aro (`medidas-aro.ts`),
 * quién la autoriza (`autorizacion-logo.ts`). Este trata del CATÁLOGO: qué
 * identifica a un logotipo, en qué estado está, quién lo puede mover y cuándo
 * está listo para que una máquina lo borde.
 *
 * QUÉ SE ROMPE SIN ESTO, en el mostrador real:
 *
 * 1. La plataforma tiene 26 859 logotipos de una sola sucursal y los ofrece
 *    como si cada renglón fuera una cosa distinta. No lo son: 6 710 claves son
 *    una clave base más una letra, y 6 556 de ellas repiten la descripción
 *    palabra por palabra. Quien busca "FERRETERIA JIMENEZ" ve dos renglones
 *    idénticos y elige a ciegas. Se borda el equivocado y la prenda se pierde.
 * 2. El ERP sabe si un logotipo ya se cobró (`Cobrado`) y la plataforma no.
 *    Cobrar de nuevo una digitalización que ya se pagó es dinero cobrado de más
 *    en caja, y el cliente que ya trajo su logo antes es justo el que se da
 *    cuenta.
 * 3. El ERP tiene tres puertas que, al estar cerradas, NO DICEN NADA: el botón
 *    de marcar contorno no hace nada si el logotipo no trae observaciones, ni
 *    si el arte no cargó, y no avisa en ninguno de los dos casos. Aquí esas
 *    puertas siguen cerradas —la regla es de producción, no de interfaz— pero
 *    se dice en voz alta por qué.
 *
 * LO QUE AQUÍ NO SE INVENTA. La letra al final de la clave (LN25357A frente a
 * LN25357) parece ser la marca de una recodificación, porque el ERP sí
 * recodifica un logotipo a partir de otro. Pero esa convención de nombre NO
 * está escrita en ningún lado del código. Así que aquí se AGRUPAN las claves
 * parecidas y se avisa que se parecen; nunca se afirma por qué. Es BRECHA
 * DECLARADA: está en conocimiento/negocio/reglas-logotipos-catalogo.md.
 */

/* ── 1. Qué identifica a un logotipo ─────────────────────────────────────── */

/** Un renglón del catálogo, con lo que el ERP realmente devuelve.
 *
 * La clave sola NO identifica: el ERP consulta siempre con sucursal, cliente y
 * texto como tres parámetros separados
 * (`Spu_PvCatLogotipos_Grd.cs:12-17`). La clave es única dentro de su
 * sucursal, no en el universo. */
export type RenglonCatalogo = {
  clave: string;
  sucursal: string;
  descripcion: string;
  /** Cadena vacía cuando el logotipo no tiene cliente asociado: en el índice
   *  real eso le pasa a 9 592 de 26 859. No es un error de captura, es un hueco
   *  del catálogo, y se dice. */
  cliente: string;
};

/** La clave no puede traer comillas ni apóstrofos.
 *
 * `LogotiposRepository.cs:66` empareja las solicitudes con el logotipo
 * concatenando la clave dentro de un filtro de texto sin escaparla. Una clave
 * con apóstrofo trae renglones de otro logotipo o no trae ninguno. Hoy ninguna
 * clave real lo hace, pero nada lo impide, así que aquí se revisa antes. */
export function claveUsable(clave: string): boolean {
  const c = clave.trim();
  return c !== "" && !/['"\\[\]]/.test(c);
}

/* ── 2. Los tres catálogos de una letra ──────────────────────────────────── */

export type EstatusLogotipo = "S" | "A" | "C";

/** `ImpresionLogotipos/DTO/LogotipoItem.cs:45-47`
 *
 *     this.Estatus == "S" ? "Solicitado" :
 *     this.Estatus == "A" ? "Autorizado" :
 *     this.Estatus == "C" ? "Cancelado" : ""
 *
 * El grid del módulo Logotipos muestra la letra cruda. Aquí no. */
export function nombreEstatus(estatus: string): string {
  switch (estatus.trim().toUpperCase()) {
    case "S":
      return "Solicitado";
    case "A":
      return "Autorizado";
    case "C":
      return "Cancelado";
    default:
      return "Sin estatus";
  }
}

export type TipoSolicitud = "N" | "R" | "M";

/** `ImpresionLogotipos/DTO/LogotipoItem.cs:56-58` — N Nuevo, R Recodificación,
 *  M Modificación. */
export function nombreTipoSolicitud(tipo: string): string {
  switch (tipo.trim().toUpperCase()) {
    case "N":
      return "Nuevo";
    case "R":
      return "Recodificación";
    case "M":
      return "Modificación";
    default:
      return "Sin tipo";
  }
}

/** Qué fecha es LA fecha de una solicitud.
 *
 * `ImpresionLogotipos/DTO/LogotipoItem.cs:64-67 — return this.Tipo == "M" ?
 * this.FechaModificacion : this.FechaGenera;`
 * Una modificación se fecha por cuándo se modificó, no por cuándo nació el
 * logotipo. Mezclarlas descuadra el conteo de días de diseño. */
export function fechaDeLaSolicitud(
  tipo: string,
  fechaGenera: string,
  fechaModificacion: string,
): string {
  return tipo.trim().toUpperCase() === "M" ? fechaModificacion : fechaGenera;
}

/* ── 3. El estado de cobro: son TRES, no dos ─────────────────────────────── */

export type EstadoCobro = {
  clave: string;
  etiqueta: "Ya cobrado" | "Pendiente de cobro" | "Anterior al sistema de cobro";
  /** Si al reutilizar este logotipo hay que volver a cobrar digitalización. */
  seCobra: boolean;
  porQue: string;
};

/** `SolicitudLogotipos/DTO/LogosGeneral.cs:44`
 *
 *     get { return CobradoS == "N" ? "NO" : CobradoS == "S" ? "SI" : "ANTIGUO"; }
 *
 * El vacío no es un hueco de captura: es un tercer estado con nombre propio.
 * "ANTIGUO" son los logotipos que ya existían antes de que se cobrara la
 * digitalización.
 *
 * BRECHA DECLARADA: el ERP nombra el estado ANTIGUO pero en ningún lado del
 * código decide si se cobra al reutilizarse. Aquí se asume que NO se cobra —es
 * lo que hace el estado "S" y es lo que no le cobra de más a nadie— y se marca
 * la duda en la explicación, para que quien cobre lo vea. */
export function estadoDeCobro(cobrado: string): EstadoCobro {
  const c = cobrado.trim().toUpperCase();
  if (c === "S")
    return {
      clave: "S",
      etiqueta: "Ya cobrado",
      seCobra: false,
      porQue: "La digitalización de este logotipo ya se pagó. No se vuelve a cobrar.",
    };
  if (c === "N")
    return {
      clave: "N",
      etiqueta: "Pendiente de cobro",
      seCobra: true,
      porQue: "Este logotipo todavía no tiene la digitalización pagada. Va en el pedido.",
    };
  return {
    clave: "",
    etiqueta: "Anterior al sistema de cobro",
    seCobra: false,
    porQue:
      "Este logotipo es de antes de que se cobrara la digitalización. No se cobra; si el caso es dudoso, pregunta antes de cobrar.",
  };
}

/* ── 4. Dónde está el arte ───────────────────────────────────────────────── */

/** `Pedidos/DTO/LogotipoGridItem.cs:19-23`
 *
 *     public bool ExistePNG { get; set; }
 *     get { return $"{this.IdSucursal}\\{this.ID}." + (!ExistePNG ? "png" : "jpg"); }
 *
 * Sí: la bandera se lee AL REVÉS de como se llama. Con `ExistePNG` verdadero el
 * ERP pide `.jpg`. Está igual de invertida en `AutorizarLogos/DTO/LogosItem.cs:50`
 * y en `SeguimientoLogos/DTO/Logotipos.cs:35`, o sea que es la convención del
 * ERP, no un error suelto de un archivo. Se replica tal cual y se deja dicho
 * aquí, porque el día que alguien la "arregle" va a romper 26 859 rutas. */
export function extensionDelArte(existePNG: boolean): "png" | "jpg" {
  return existePNG ? "jpg" : "png";
}

/** La ruta que el ERP arma para el arte: carpeta de la sucursal, clave,
 *  extensión. No se guarda en ningún lado: se deduce. */
export function rutaArteLogotipo(sucursal: string, clave: string, existePNG: boolean): string {
  return `${sucursal.trim()}/${clave.trim()}.${extensionDelArte(existePNG)}`;
}

/* ── 5. Cuándo un logotipo está listo para bordarse ──────────────────────── */

/** Lo que la cola de contornos sabe de un logotipo. */
export type LogotipoEnCola = {
  clave: string;
  /** 1 = contorno marcado. Así viene del ERP. */
  contorno: number;
  anchoX: number;
  altoY: number;
  /** El ERP exige observaciones capturadas ANTES de dejar marcar el contorno. */
  observaciones: string;
  /** Si el arte alcanzó a cargar. El ERP se lo traga en silencio cuando no. */
  imagenCargada: boolean;
  /** Cuántos puntos de contorno ya tiene capturados. */
  puntos: number;
};

/** `UscGridLogosSinContorno.cs:53-59`
 *
 *     if (item.Contorno == 1 && item.AnchoX > 0 && item.AltoY > 0)
 *       → círculo verde, si no → círculo rojo
 *
 * Las tres condiciones a la vez. No hay estado intermedio: o se puede mandar a
 * producción o no. */
export function listoParaProducir(logo: LogotipoEnCola): boolean {
  return logo.contorno === 1 && logo.anchoX > 0 && logo.altoY > 0;
}

/** Qué le falta, en palabras, para poder mandarse a producción. */
export function faltaParaProducir(logo: LogotipoEnCola): string[] {
  const falta: string[] = [];
  if (logo.contorno !== 1) falta.push("marcar el contorno");
  if (logo.anchoX <= 0) falta.push("el ancho");
  if (logo.altoY <= 0) falta.push("el alto");
  return falta;
}

export type SiguientePaso =
  | { paso: "capturar-medidas"; motivo: string }
  | { paso: "marcar-contorno"; motivo: string }
  | { paso: "nada"; motivo: string };

/** El paso que sigue para dejar listo un logotipo, y por qué.
 *
 * Esto es `UscLogosSinContorno.cs:147-206` traducido, con los dos silencios
 * del ERP convertidos en motivo:
 *
 *   :151-153  `if (logo.Observaciones != null && logo.Observaciones != "")`
 *             sin rama `else` — sin observaciones el botón no hace nada.
 *   :186      `if (logo.Imagen != null)` sin rama `else` — si el arte no
 *             cargó, tampoco hace nada.
 *   :155-179  si falta ancho o alto, PRIMERO las medidas a mano y hasta
 *             entonces los puntos.
 *   :166,:175 si ya hay puntos, no se vuelve a marcar.
 *
 * Las puertas se respetan porque son de producción. Lo que cambia es que aquí
 * se dice en voz alta cuál está cerrada. */
export function siguientePasoDelContorno(logo: LogotipoEnCola): SiguientePaso {
  if (listoParaProducir(logo))
    return { paso: "nada", motivo: "Este logotipo ya está listo para bordarse." };

  if (logo.observaciones.trim() === "")
    return {
      paso: "nada",
      motivo:
        "Este logotipo no tiene observaciones capturadas, y sin ellas no se puede marcar el contorno. Captúralas primero.",
    };

  if (logo.anchoX <= 0 || logo.altoY <= 0)
    return {
      paso: "capturar-medidas",
      motivo:
        "Falta el ancho o el alto. Se capturan a mano antes de marcar el contorno: la máquina borda centímetros, no dibujos.",
    };

  if (logo.puntos > 0)
    return {
      paso: "nada",
      motivo: "El contorno ya tiene puntos marcados. No se vuelve a marcar por accidente.",
    };

  if (!logo.imagenCargada)
    return {
      paso: "nada",
      motivo:
        "El arte de este logotipo no cargó, y el contorno se marca sobre la imagen. Vuelve a intentarlo o repórtalo.",
    };

  return { paso: "marcar-contorno", motivo: "Ya se puede marcar el contorno sobre el arte." };
}

/** El rastro de edición del ERP, que se ACUMULA separado por comas.
 *
 * `UscLogosSinContorno.cs:165 — logo.Edicion = "T";` al corregir medidas a mano
 * y `:195-202 — if (logo.Edicion == "") { logo.Edicion = "C"; } else { logo.Edicion += ",C"; }`
 * al marcar el contorno. Es el único registro de quién tocó qué. */
export function rastroDeEdicion(actual: string, marca: "T" | "C"): string {
  const a = actual.trim();
  return a === "" ? marca : `${a},${marca}`;
}

/* ── 6. Quién puede mover el catálogo ────────────────────────────────────── */

/** Los perfiles que pueden dar mantenimiento al catálogo.
 *
 * `UscLogotipos.cs:133 — if (IdPerfil == 11 || IdPerfil == 1)` para eliminar,
 * cancelar y desautorizar, y `:62` los mismos dos para las fechas de solicitud.
 *
 * BRECHA DECLARADA: los números están literales en el ERP y se replican como
 * puerta, pero no sabemos qué puesto es cada uno. No se les inventa nombre. */
export const PERFILES_MANTENIMIENTO = [1, 11] as const;

/** `UscLogotipos.cs:99 — (IdPerfil == 11 || IdPerfil == 18 || IdPerfil == 1)`.
 *  La incidencia admite un perfil más que el mantenimiento. */
export const PERFILES_INCIDENCIA = [1, 11, 18] as const;

export function puedeDarMantenimiento(perfil: number): boolean {
  return (PERFILES_MANTENIMIENTO as readonly number[]).includes(perfil);
}

/** Las doce operaciones de mantenimiento, con el código de dos letras que el
 *  ERP manda al servidor y —esto es lo nuevo— una confirmación que dice qué se
 *  va a hacer.
 *
 * El ERP manda las doce por el mismo camino con UNA sola confirmación genérica,
 * "¿Esta seguro que desea continuar?" (`UscLogotipos.cs:226` y
 * `UscFechaEdit.cs:31`). Eliminar un logotipo y corregirle la fecha de bordado
 * se ven exactamente igual en pantalla. Aquí cada una dice lo suyo. */
export const OPERACIONES_CATALOGO = [
  ["EL", "Eliminar el logotipo", "Se va a ELIMINAR el logotipo completo. No se puede deshacer."],
  ["CA", "Cancelar el logotipo", "El logotipo queda cancelado y deja de poder usarse en pedidos."],
  [
    "DA",
    "Desautorizar el logotipo",
    "Se le quita la autorización: vuelve a necesitar que el cliente lo apruebe.",
  ],
  ["FI", "Borrar la fecha de impresión", "Se borra la fecha de impresión de esta solicitud."],
  ["DB", "Borrar la fecha de diseño y bordado", "Se borran las fechas de diseño y de bordado."],
  ["TE", "Borrar la fecha de término y envío", "Se borran las fechas de término y de envío."],
  ["FA", "Corregir la fecha de alta", "Se cambia la fecha de alta de esta solicitud."],
  ["FM", "Corregir la fecha de imagen", "Se cambia la fecha de la imagen de esta solicitud."],
  ["AI", "Corregir la fecha de impresión", "Se cambia la fecha de impresión de esta solicitud."],
  ["FD", "Corregir la fecha de diseño", "Se cambia la fecha de diseño de esta solicitud."],
  ["FB", "Corregir la fecha de bordado", "Se cambia la fecha de bordado de esta solicitud."],
  ["ES", "Eliminar la solicitud", "Se va a ELIMINAR esta solicitud. No se puede deshacer."],
] as const;

export type CodigoOperacion = (typeof OPERACIONES_CATALOGO)[number][0];

/** El texto que hay que enseñar antes de ejecutar una operación. Nunca el
 *  genérico del ERP. */
export function confirmacionDeOperacion(codigo: string): string {
  const op = OPERACIONES_CATALOGO.find((o) => o[0] === codigo.trim().toUpperCase());
  return op ? op[2] : "";
}

/** Una solicitud, con lo que hace falta para saber si admite incidencia. Las
 *  fechas vacías son cadena vacía: el ERP usa `DateTime.MinValue` y aquí eso no
 *  existe. */
export type SolicitudDeLogotipo = {
  fechaImpresion: string;
  fechaDiseno: string;
  fechaTermina: string;
  fechaAutoriza: string;
};

/** `UscLogotipos.cs:96-103`
 *
 *     (FechaDiseno vacía) && (FechaTermina vacía) && (FechaAutoriza vacía) &&
 *     (IdPerfil == 11 || 18 || 1) && (FechaImpresion NO vacía)
 *
 * La incidencia solo cabe en una ventana exacta: ya se imprimió, todavía no se
 * diseñó ni se terminó ni se autorizó. Antes de imprimir no hay nada que
 * reclamar; después de autorizar ya es otro problema. */
export function puedeEnviarIncidencia(sol: SolicitudDeLogotipo, perfil: number): boolean {
  if (!(PERFILES_INCIDENCIA as readonly number[]).includes(perfil)) return false;
  const vacia = (f: string) => f.trim() === "";
  return (
    !vacia(sol.fechaImpresion) &&
    vacia(sol.fechaDiseno) &&
    vacia(sol.fechaTermina) &&
    vacia(sol.fechaAutoriza)
  );
}

/* ── 7. Cómo se busca en el catálogo ─────────────────────────────────────── */

/** Qué le falta a una búsqueda del catálogo para poder correr.
 *
 * `UscLogotipos.cs:178-185`
 *
 *     if (this.textEdit1.Text == "") {
 *       if (this.uiBarItemSucursal.EditValue == null || ... == "") {
 *         this.ShowMessage("Seleccione una sucursal"); return; } }
 *
 * Son dos modos de búsqueda en el mismo cuadro: con clave escrita se busca en
 * todas las sucursales; sin clave, hay que acotar a una. Devuelve cadena vacía
 * cuando la búsqueda sí puede correr. */
export function faltaParaBuscar(sucursal: string, clave: string): string {
  if (clave.trim() !== "") return "";
  if (sucursal.trim() !== "") return "";
  return "Elige una sucursal, o escribe la clave del logotipo si la traes.";
}

/** El rango de fechas con el que abre el listado: del día 1 del mes en curso a
 *  hoy (`UscLogotipos.cs:42-44`). El catálogo nunca se abre completo. */
export function rangoInicialDelListado(hoy: Date): { desde: Date; hasta: Date } {
  return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta: hoy };
}

/* ── 8. Los parecidos: lo que la búsqueda de hoy no distingue ────────────── */

/** La clave sin su letra final, cuando la trae. `LN25357A` → `LN25357`.
 *
 * Solo forma, ninguna interpretación: una clave que termina en dígito se
 * devuelve igual. */
export function claveBase(clave: string): string {
  const m = clave.trim().match(/^(.*\d)[A-Za-z]$/);
  return m?.[1] ?? clave.trim();
}

/** Si la clave trae letra al final Y su base existe también en el catálogo.
 *
 * BRECHA DECLARADA: esto dice que se PARECEN, no por qué. En el índice real
 * pasa en 6 710 de 26 859 claves. El ERP recodifica un logotipo a partir de
 * otro (`SolicitudLogotipos/Models/LogosModel.cs:238`), lo que lo explicaría,
 * pero la convención de nombre no está escrita en ningún lado del código. */
export function tieneHermanaEnCatalogo(clave: string, claves: ReadonlySet<string>): boolean {
  const base = claveBase(clave);
  return base !== clave.trim() && claves.has(base);
}

export type Parecido = {
  /** Por qué se parecen: misma descripción, o claves de la misma familia. */
  motivo: "misma-descripcion" | "misma-familia";
  claves: string[];
  aviso: string;
};

/** Los grupos de resultados que una persona NO puede distinguir leyendo.
 *
 * Esta es la pieza que le faltaba a la búsqueda: hoy devuelve `LN25357` y
 * `LN25357A` como dos renglones con el mismo texto y ninguna manera de elegir.
 * Aquí se agrupan y se avisa, para que la pantalla los muestre juntos y la
 * vendedora pida ver el arte antes de tocar. Nunca se elige por ella. */
export function parecidosEnResultados(filas: readonly RenglonCatalogo[]): Parecido[] {
  const salida: Parecido[] = [];
  const claves = new Set(filas.map((f) => f.clave.trim()));

  const porDescripcion = new Map<string, string[]>();
  for (const f of filas) {
    const d = f.descripcion.trim().toUpperCase();
    if (d === "") continue;
    porDescripcion.set(d, [...(porDescripcion.get(d) ?? []), f.clave.trim()]);
  }
  for (const [, grupo] of porDescripcion) {
    if (grupo.length < 2) continue;
    salida.push({
      motivo: "misma-descripcion",
      claves: grupo,
      aviso: `${grupo.length} logotipos se llaman igual (${grupo.join(", ")}). Pide ver el arte antes de elegir.`,
    });
  }

  const porFamilia = new Map<string, string[]>();
  for (const f of filas) {
    const c = f.clave.trim();
    if (!tieneHermanaEnCatalogo(c, claves)) continue;
    const base = claveBase(c);
    porFamilia.set(base, [...(porFamilia.get(base) ?? []), c]);
  }
  for (const [base, grupo] of porFamilia) {
    const yaAvisados = salida.some(
      (p) => grupo.every((c) => p.claves.includes(c)) && p.claves.includes(base),
    );
    if (yaAvisados) continue;
    salida.push({
      motivo: "misma-familia",
      claves: [base, ...grupo],
      aviso: `${base} tiene ${grupo.length} clave(s) derivada(s) (${grupo.join(", ")}). Se parecen y no sabemos en qué se diferencian: confirma cuál quiere el cliente.`,
    });
  }

  return salida;
}

/** Los logotipos sin nombre de cliente.
 *
 * En el índice real son 9 592 de 26 859 (36 %). Para todos ellos el camino
 * "los logotipos de este cliente" está cerrado, y hasta hoy la pantalla no lo
 * decía. Esto no los arregla: los cuenta, para poder decirlo. */
export function sinCliente(filas: readonly RenglonCatalogo[]): RenglonCatalogo[] {
  return filas.filter((f) => f.cliente.trim() === "");
}
