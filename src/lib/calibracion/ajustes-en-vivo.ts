/* AJUSTES DE CALIBRACIÓN EN VIVO (Diego, 2026-12-16: «si identifican un error en las posiciones
 * o en la calibración de los logotipos, me gustaría que hubiera un botón para recalibrar en
 * tiempo real esa prenda con esos logotipos»).
 *
 * QUÉ ES. Una corrección hecha con el dedo en la hoja del pedido: DÓNDE SE DIBUJA una clave del
 * ERP sobre la foto de un modelo, en una vista. Unidad: modelo × vista × clave, la misma de la
 * calibración oficial (`punto-por-clave.ts`). No es del pedido: vale para toda previsualización
 * de ese modelo en este equipo.
 *
 * QUÉ NO ES. No cambia la clave de posición, ni la medida, ni el precio, ni lo que viaja al NT:
 * el ajuste vive fuera del pedido (no entra en `partidas`), así que tampoco tira la firma
 * (`useEvidenciaFirma` compara los parámetros del pedido, no el punto del dibujo).
 *
 * DÓNDE SE APLICA. En un solo lugar: `dibujarEnSuFamilia` (`calibracion-de-dibujo.ts`), de donde
 * salen el resumen, el carrito, el estudio, la lupa y el PDF.
 *
 * DOS MITADES:
 *  - PURA (sin almacén, sin reloj): `leerAlmacen`, `aplicarAjuste`, `conAjuste`, `sinAjustes`,
 *    `exportarJson`. Es lo que después se manda al servidor para consolidar en la oficial.
 *  - VIVA (este equipo): lo guardado en `localStorage[LLAVE_AJUSTES]` y un BORRADOR en memoria
 *    mientras se recalibra («Listo» lo guarda, «Cancelar» lo tira). */

export const LLAVE_AJUSTES = "unitam:calibracion-ajustes";
const VERSION = 1 as const;

export type PuntoPct = { xPct: number; yPct: number };

export type AjusteDeCalibracion = PuntoPct & {
  modelo: string;
  /** «Frente», «Espalda», «Lateral derecho», «Lateral izquierdo». */
  vista: string;
  /** Clave completa del ERP (línea + sublínea + clave, p. ej. `0803A1`). */
  clave: string;
  /** El punto de fábrica que se corrigió: para consolidar y para saber si la oficial cambió. */
  deFabrica: PuntoPct;
  /** ISO 8601. */
  fecha: string;
  /** Usuario de la sesión, si había. */
  usuario?: string;
};

export type AlmacenDeAjustes = {
  version: typeof VERSION;
  ajustes: Readonly<Record<string, AjusteDeCalibracion>>;
};

export const ALMACEN_VACIO: AlmacenDeAjustes = { version: VERSION, ajustes: {} };

/* ── MITAD PURA ─────────────────────────────────────────────────────────── */

export const llaveDeAjuste = (modelo: string, vista: string, clave: string): string =>
  `${modelo.trim().toUpperCase()}|${vista}|${clave.trim().toUpperCase()}`;

const r1 = (n: number) => Math.round(n * 10) / 10;
/** El punto no sale de la caja de la foto. */
export const dentroDeLaFoto = (p: PuntoPct): PuntoPct => ({
  xPct: r1(Math.min(98, Math.max(2, p.xPct))),
  yPct: r1(Math.min(98, Math.max(2, p.yPct))),
});

const esNumero = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const esPunto = (p: unknown): p is PuntoPct =>
  !!p && typeof p === "object" && esNumero((p as PuntoPct).xPct) && esNumero((p as PuntoPct).yPct);

function ajusteValido(a: unknown): AjusteDeCalibracion | null {
  if (!a || typeof a !== "object") return null;
  const q = a as Partial<AjusteDeCalibracion>;
  if (typeof q.modelo !== "string" || !q.modelo.trim()) return null;
  if (typeof q.vista !== "string" || !q.vista) return null;
  if (typeof q.clave !== "string" || !q.clave.trim()) return null;
  const { xPct, yPct } = q;
  if (!esNumero(xPct) || !esNumero(yPct)) return null;
  if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) return null;
  return {
    modelo: q.modelo.trim().toUpperCase(),
    vista: q.vista,
    clave: q.clave.trim().toUpperCase(),
    xPct,
    yPct,
    deFabrica: esPunto(q.deFabrica)
      ? { xPct: q.deFabrica.xPct, yPct: q.deFabrica.yPct }
      : { xPct, yPct },
    fecha: typeof q.fecha === "string" ? q.fecha : "",
    ...(typeof q.usuario === "string" && q.usuario ? { usuario: q.usuario } : {}),
  };
}

/** Lo guardado, leído con desconfianza: texto roto, otra versión o renglones mal formados no
 *  truenan; lo que no se entiende se ignora y lo demás se conserva. */
export function leerAlmacen(texto: string | null | undefined): AlmacenDeAjustes {
  if (!texto) return ALMACEN_VACIO;
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return ALMACEN_VACIO;
  }
  if (!crudo || typeof crudo !== "object") return ALMACEN_VACIO;
  const lista = (crudo as { ajustes?: unknown }).ajustes;
  if (!lista || typeof lista !== "object") return ALMACEN_VACIO;
  const ajustes: Record<string, AjusteDeCalibracion> = {};
  for (const v of Object.values(lista as Record<string, unknown>)) {
    const a = ajusteValido(v);
    if (a) ajustes[llaveDeAjuste(a.modelo, a.vista, a.clave)] = a;
  }
  return { version: VERSION, ajustes };
}

export function ajusteDe(
  almacen: AlmacenDeAjustes,
  modelo: string,
  vista: string,
  clave: string,
): AjusteDeCalibracion | null {
  return almacen.ajustes[llaveDeAjuste(modelo, vista, clave)] ?? null;
}

/** El punto de fábrica con el ajuste encima, SÓLO si lo hay para ese modelo × vista × clave.
 *  Sin ajuste devuelve el mismo objeto que entró. */
export function aplicarAjuste<P extends PuntoPct>(
  deFabrica: P,
  almacen: AlmacenDeAjustes,
  modelo: string | null | undefined,
  vista: string,
  clave: string,
): P {
  if (!modelo) return deFabrica;
  const a = ajusteDe(almacen, modelo, vista, clave);
  if (!a) return deFabrica;
  return { ...deFabrica, xPct: a.xPct, yPct: a.yPct };
}

export function conAjuste(
  almacen: AlmacenDeAjustes,
  ajuste: AjusteDeCalibracion,
): AlmacenDeAjustes {
  const a = ajusteValido({ ...ajuste, ...dentroDeLaFoto(ajuste) });
  if (!a) return almacen;
  return {
    version: VERSION,
    ajustes: { ...almacen.ajustes, [llaveDeAjuste(a.modelo, a.vista, a.clave)]: a },
  };
}

/** Quita los ajustes de un modelo (todos, los de una vista o el de una sola clave). */
export function sinAjustes(
  almacen: AlmacenDeAjustes,
  modelo: string,
  vista?: string,
  clave?: string,
): AlmacenDeAjustes {
  const m = modelo.trim().toUpperCase();
  const c = clave?.trim().toUpperCase();
  const ajustes = Object.fromEntries(
    Object.entries(almacen.ajustes).filter(
      ([, a]) =>
        !(a.modelo === m && (vista == null || a.vista === vista) && (c == null || a.clave === c)),
    ),
  );
  return { version: VERSION, ajustes };
}

export const ajustesDelModelo = (
  almacen: AlmacenDeAjustes,
  modelo: string,
): AjusteDeCalibracion[] => {
  const m = modelo.trim().toUpperCase();
  return Object.values(almacen.ajustes).filter((a) => a.modelo === m);
};

/** Lo que se manda al servidor para consolidar: lista ordenada y estable. */
export function exportarJson(almacen: AlmacenDeAjustes): string {
  const ajustes = Object.values(almacen.ajustes).sort((a, b) =>
    llaveDeAjuste(a.modelo, a.vista, a.clave).localeCompare(
      llaveDeAjuste(b.modelo, b.vista, b.clave),
    ),
  );
  return JSON.stringify({ version: VERSION, llave: LLAVE_AJUSTES, ajustes }, null, 2);
}

/* ── MITAD VIVA (este equipo) ───────────────────────────────────────────── */

type Almacenamiento = Pick<Storage, "getItem" | "setItem" | "removeItem">;

let almacenamiento: Almacenamiento | null | undefined;
let guardado: AlmacenDeAjustes | null = null;
/** Lo que se está moviendo y aún no se guarda. */
const borrador = new Map<string, AjusteDeCalibracion>();
let version = 0;
const oyentes = new Set<() => void>();

function elAlmacenamiento(): Almacenamiento | null {
  if (almacenamiento !== undefined) return almacenamiento;
  try {
    almacenamiento = typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    almacenamiento = null;
  }
  return almacenamiento;
}

function cargar(): AlmacenDeAjustes {
  if (guardado) return guardado;
  let texto: string | null = null;
  try {
    texto = elAlmacenamiento()?.getItem(LLAVE_AJUSTES) ?? null;
  } catch {
    texto = null;
  }
  guardado = leerAlmacen(texto);
  return guardado;
}

function avisar(): void {
  version += 1;
  for (const f of oyentes) f();
}

function escribir(nuevo: AlmacenDeAjustes): void {
  guardado = nuevo;
  try {
    const a = elAlmacenamiento();
    if (Object.keys(nuevo.ajustes).length === 0) a?.removeItem(LLAVE_AJUSTES);
    else a?.setItem(LLAVE_AJUSTES, JSON.stringify(nuevo));
  } catch {
    /* Almacén lleno o vetado: el ajuste vale mientras la pantalla siga abierta. */
  }
  avisar();
}

/** Para pruebas y para volver a leer lo que otra pestaña guardó. */
export function usarAlmacenamiento(a: Almacenamiento | null | undefined): void {
  almacenamiento = a;
  guardado = null;
  borrador.clear();
  avisar();
}

export const almacenVivo = (): AlmacenDeAjustes => cargar();
export const versionDeAjustes = (): number => version;
export function suscribirAjustes(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

/** Camino rápido del enganche: sin nada guardado ni en borrador, no se busca nada. */
export function hayAjustesEnVivo(): boolean {
  return borrador.size > 0 || Object.keys(cargar().ajustes).length > 0;
}

/** El ajuste que manda ahora para ese modelo × vista × clave (el borrador gana a lo guardado). */
export function ajusteVigente(
  modelo: string,
  vista: string,
  clave: string,
): AjusteDeCalibracion | null {
  const k = llaveDeAjuste(modelo, vista, clave);
  return borrador.get(k) ?? cargar().ajustes[k] ?? null;
}

/** ¿Este modelo tiene algo corregido GUARDADO en este equipo? */
export const modeloAjustado = (modelo: string | null | undefined): boolean =>
  !!modelo && ajustesDelModelo(cargar(), modelo).length > 0;

/** Mueve una clave en el borrador (nada se guarda todavía). */
export function moverEnBorrador(a: Omit<AjusteDeCalibracion, "fecha" | "usuario">): void {
  const p = dentroDeLaFoto(a);
  borrador.set(llaveDeAjuste(a.modelo, a.vista, a.clave), {
    ...a,
    ...p,
    modelo: a.modelo.trim().toUpperCase(),
    clave: a.clave.trim().toUpperCase(),
    fecha: "",
  });
  avisar();
}

export const hayBorrador = (): boolean => borrador.size > 0;

/** «Cancelar»: no cambia nada. */
export function descartarBorrador(): void {
  if (borrador.size === 0) return;
  borrador.clear();
  avisar();
}

/** «Listo»: el borrador pasa a lo guardado, con fecha y usuario. Devuelve cuántos guardó. */
export function guardarBorrador(meta: { fecha: string; usuario?: string | null }): number {
  if (borrador.size === 0) return 0;
  let nuevo = cargar();
  let n = 0;
  for (const a of borrador.values()) {
    nuevo = conAjuste(nuevo, {
      ...a,
      fecha: meta.fecha,
      ...(meta.usuario ? { usuario: meta.usuario } : {}),
    });
    n += 1;
  }
  borrador.clear();
  escribir(nuevo);
  return n;
}

/** «Restablecer»: el modelo vuelve a su calibración de fábrica (guardado y borrador). */
export function restablecerModelo(modelo: string): void {
  const m = modelo.trim().toUpperCase();
  for (const [k, a] of borrador) if (a.modelo === m) borrador.delete(k);
  escribir(sinAjustes(cargar(), m));
}

/** «Deshacer» de «Calibrar» (2026-12-28): cada clave vuelve a lo que tenía guardado antes
 *  (`previo`), o a fábrica si no tenía nada. */
export function restaurarAjustes(
  claves: ReadonlyArray<{ modelo: string; vista: string; clave: string }>,
  previos: ReadonlyArray<AjusteDeCalibracion | null>,
): void {
  let nuevo = cargar();
  claves.forEach((k, i) => {
    const p = previos[i];
    nuevo = p ? conAjuste(nuevo, p) : sinAjustes(nuevo, k.modelo, k.vista, k.clave);
    borrador.delete(llaveDeAjuste(k.modelo, k.vista, k.clave));
  });
  escribir(nuevo);
}

/** Lo guardado (sin borrador) para ese modelo × vista × clave. */
export const ajusteGuardado = (
  modelo: string,
  vista: string,
  clave: string,
): AjusteDeCalibracion | null => ajusteDe(cargar(), modelo, vista, clave);

/** Los ajustes de este equipo, listos para mandar a consolidar. */
export const exportarAjustesVivos = (): string => exportarJson(cargar());

/* Otra pestaña del mismo equipo guardó: se vuelve a leer. */
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== LLAVE_AJUSTES) return;
    guardado = null;
    avisar();
  });
}
