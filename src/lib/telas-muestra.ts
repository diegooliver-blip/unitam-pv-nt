import datos from "@/../datos-reales/negocio/telas-muestra.json";

/* La tela de muestra.
 *
 * QUÉ ES. La prenda física sobre la que el área de bordado borda la muestra del
 * logotipo y la devuelve a la sucursal. No es la prenda del pedido: es el
 * soporte en el que se quiere VER el logotipo terminado antes de producirlo.
 *
 * QUÉ CAMBIA ESTE ARCHIVO, dicho con todas sus letras: **quita una restricción
 * que alguien puso por una razón que no está documentada en ninguna parte.**
 * Con bordado normal aparecían muchas telas; con dry action, casi ninguna —seis
 * playeras—. No hay regla escrita que lo justifique: al leer el ERP resultó que
 * la restricción no es lógica de negocio sino una columna,
 * `pvuTipoTela.Id_TipoLogo`, con filas cargadas para unas técnicas y no para
 * otras (`Spu_SolLogObtineTelaMuestra.sql`).
 *
 * POR QUÉ SE QUITA. Las colaboradoras eligen bordado dry casi siempre, no
 * porque sea lo mejor para el cliente sino porque cubre más tipos de prenda. Al
 * elegirlo pagan quedarse sin telas de muestra, y cada logotipo que hay que
 * digitalizar de más por eso cuesta $160 y una espera (R48).
 *
 * LOS DOS EJES QUE ESTABAN AMARRADOS. En el ERP ya viven en tablas distintas
 * —`pvuTipoTela` para dónde se pide la muestra, `pvuPosicionPrenda` cruzada con
 * `pvcatloxlin.sblin` para dónde se usa el logotipo—, y son tablas que no se
 * hablan. Lo que las amarraba era la pantalla, que usaba el mismo
 * `Id_TipoLogo` para las dos cosas. Aquí quedan separadas.
 *
 * CÓMO SE REVIERTE, si producción reclama: `"modo": "erp"` en
 * `datos-reales/negocio/telas-muestra.json`. Un campo, sin tocar código, sin
 * desplegar nada más.
 */

export type EstadoDelDato = "REAL" | "DEMO";

export type TelaDeMuestra = {
  clave: string | null;
  art: string | null;
  descripcion: string;
  clase: string | null;
  estado: EstadoDelDato;
};

export type ModoDeMatriz = "abierta" | "erp";

const CATALOGO: readonly TelaDeMuestra[] = (datos.catalogo as TelaDeMuestra[]).map((t) => ({
  clave: t.clave,
  art: t.art,
  descripcion: t.descripcion,
  clase: t.clase,
  estado: t.estado,
}));

const RESTRICCIONES: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(datos.restriccionesErp as Record<string, unknown>).filter(
    (e): e is [string, string[]] => Array.isArray(e[1]),
  ),
);

export const MODO: ModoDeMatriz = datos.modo === "erp" ? "erp" : "abierta";

export const CATALOGO_REAL_CARGADO: boolean = datos.catalogoRealCargado === true;

export const MOTIVO_CATALOGO_INCOMPLETO =
  "El catálogo real de telas de muestra (pvuTipoTela) no está cargado. Las opciones marcadas «por confirmar» son clases reales del ERP sin su artículo, y no se pueden mandar a producción.";

const normalizar = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Las telas que se ofrecen para una técnica.
 *
 * Con la matriz abierta —el modo por omisión— la técnica NO filtra: elegir dry
 * action devuelve exactamente la misma lista que bordado normal. Esa es la
 * prueba de aceptación, y es binaria: los dos conteos tienen que ser iguales. */
export function telasDe(tecnica: string, modo: ModoDeMatriz = MODO): TelaDeMuestra[] {
  if (modo === "abierta") return [...CATALOGO];
  const permitidas = RESTRICCIONES[normalizarTecnica(tecnica)];
  if (!permitidas) return [];
  return CATALOGO.filter((t) => t.art != null && permitidas.includes(t.art));
}

/** El nombre de la técnica como lo escribe la sucursal no siempre coincide con
 *  la llave del archivo ("bordado dry" vs "bordado dry action"). */
function normalizarTecnica(tecnica: string): string {
  const t = normalizar(tecnica);
  const llaves = Object.keys(RESTRICCIONES);
  const exacta = llaves.find((k) => normalizar(k) === t);
  if (exacta) return exacta;
  const parcial = llaves.find((k) => normalizar(k).startsWith(t) || t.startsWith(normalizar(k)));
  return parcial ?? tecnica;
}

/** El conteo de la prueba del contraste. */
export const cuantasTelas = (tecnica: string, modo: ModoDeMatriz = MODO): number =>
  telasDe(tecnica, modo).length;

/* ── Advertencia, nunca bloqueo ──────────────────────────────────────────── */

export type AdvertenciaDeTela = { id: string; que: string; bloquea: false };

/** Si producción marca una combinación como problemática se AVISA y se deja
 *  continuar. Bloquear es justo lo que hoy obliga a digitalizar de más. La
 *  advertencia viaja en la ficha del logotipo y se imprime. */
export function advertenciasDeTela(tecnica: string, tela: TelaDeMuestra): AdvertenciaDeTela[] {
  const out: AdvertenciaDeTela[] = [];
  if (tela.estado === "DEMO") {
    out.push({
      id: "tela-demo",
      que: `"${tela.descripcion}" es una clase real del ERP sin artículo cargado. Confirmar con producción antes de mandarla.`,
      bloquea: false,
    });
  }
  if (MODO === "abierta" && estabaRestringida(tecnica, tela)) {
    out.push({
      id: "antes-restringida",
      que: `Con ${tecnica}, el sistema anterior no ofrecía esta tela. Se puede pedir, y queda registrado.`,
      bloquea: false,
    });
  }
  return out;
}

/** Combinación que el ERP no permitía. Es lo que alimenta la bitácora. */
export function estabaRestringida(tecnica: string, tela: TelaDeMuestra): boolean {
  const permitidas = RESTRICCIONES[normalizarTecnica(tecnica)];
  if (!permitidas) return false;
  return tela.art == null || !permitidas.includes(tela.art);
}

/* ── Bitácora ────────────────────────────────────────────────────────────── */

export type RenglonDeBitacora = {
  fecha: string;
  tecnica: string;
  telaArt: string | null;
  telaDescripcion: string;
  antesRestringida: boolean;
};

/** Sin nombre, sin cliente, sin folio: es un conteo, no un expediente. Los datos
 *  personales no salen del ERP y esta bitácora no es la excepción. */
export function renglonDeBitacora(
  tecnica: string,
  tela: TelaDeMuestra,
  fecha = new Date(),
): RenglonDeBitacora {
  return {
    fecha: fecha.toISOString().slice(0, 10),
    tecnica,
    telaArt: tela.art,
    telaDescripcion: tela.descripcion,
    antesRestringida: estabaRestringida(tecnica, tela),
  };
}

export const CLAVE_BITACORA = "unitam.telas-muestra.bitacora";

export function anotarEnBitacora(renglon: RenglonDeBitacora): RenglonDeBitacora[] {
  const previas = leerBitacora();
  const todas = [...previas, renglon];
  try {
    localStorage.setItem(CLAVE_BITACORA, JSON.stringify(todas));
  } catch {
    /* Sin almacenamiento la bitácora se pierde; el pedido no. */
  }
  return todas;
}

export function leerBitacora(): RenglonDeBitacora[] {
  try {
    const crudo = localStorage.getItem(CLAVE_BITACORA);
    if (!crudo) return [];
    const v: unknown = JSON.parse(crudo);
    return Array.isArray(v) ? (v as RenglonDeBitacora[]) : [];
  } catch {
    return [];
  }
}

/** Lo que hay que enseñarle a producción: cuántas veces se usó una combinación
 *  que antes no existía. Si sirvió, es el argumento; si trajo problemas, es la
 *  evidencia para revertir. */
export const cuantasAntesRestringidas = (bitacora: readonly RenglonDeBitacora[]): number =>
  bitacora.filter((r) => r.antesRestringida).length;

/* ── Los dos ejes, por separado ──────────────────────────────────────────── */

export type EjesDeTecnica = {
  /** Dónde se puede PEDIR la muestra. */
  telasCompatibles: readonly string[];
  /** Dónde se puede USAR el logotipo digitalizado. */
  prendasAplicables: readonly string[];
};

/** Cambiar uno no altera el otro: son dos campos distintos, de dos tablas
 *  distintas del ERP. Amarrarlos es lo que produjo el problema. */
export function ejesDe(tecnica: {
  telasCompatibles?: readonly string[];
  prendasAplicables?: readonly string[];
}): EjesDeTecnica {
  return {
    telasCompatibles: tecnica.telasCompatibles ?? [],
    prendasAplicables: tecnica.prendasAplicables ?? [],
  };
}
