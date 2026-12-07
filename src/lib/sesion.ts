import { useSyncExternalStore } from "react";
import { z } from "zod";
import { guardarSucursal } from "@/lib/bordado";
import { fijarIdentidad } from "@/lib/erp/identidad";

/* LA SESIÓN DE QUIEN ATIENDE (2026-12-07 · orden de Diego).
 *
 * Qué es: lo que el ERP contestó al validar usuario + contraseña + sucursal
 * (`bridge/sesion.ts`): quién es, su puesto, su perfil, sus sucursales y sus
 * opciones. La contraseña NO está aquí ni en ningún otro lado del navegador.
 *
 * Dónde vive: `localStorage`, para que sobreviva a recargar y a «Siguiente
 * cliente» (que limpia el `sessionStorage` de la pestaña y recarga la portada:
 * `routes/index.tsx`). Se cierra con «Cerrar sesión» o sola a las 12 horas:
 * una jornada. Al día siguiente la tablet vuelve a pedir quién es.
 *
 * Qué NO es: una barrera de seguridad. Es la identidad con que la tablet
 * trabaja y firma lo que manda; el bridge sigue siendo quien decide qué se
 * escribe en el ERP (hoy, sólo a PRUEBAS). */

export const LLAVE_SESION = "unitam:sesion";
export const DURACION_MS = 12 * 60 * 60 * 1000;

const Sucursal = z.object({
  clave: z.string().min(1),
  nombre: z.string(),
  serie: z.string(),
  almacen: z.string(),
});
const Forma = z.object({
  v: z.literal(1),
  usuario: z.object({
    clave: z.string().min(1),
    nombre: z.string(),
    puesto: z.string(),
    nombrePuesto: z.string(),
    idPerfil: z.number().nullable(),
    perfil: z.string(),
    esAgente: z.boolean(),
  }),
  sucursal: Sucursal,
  sucursales: z.array(Sucursal),
  permisos: z.array(z.string()),
  desde: z.number(),
  vence: z.number(),
});

export type Sesion = z.infer<typeof Forma>;
export type SucursalDeSesion = z.infer<typeof Sucursal>;
export type DatosDeSesion = Omit<Sesion, "v" | "desde" | "vence">;

/** `undefined` = todavía no se sabe (servidor o antes de hidratar). */
export type EstadoDeSesion = Sesion | null | undefined;

/** Lee y valida lo guardado. Vencida o torcida = no hay sesión. */
export function interpretarSesion(crudo: string | null, ahora: number): Sesion | null {
  if (!crudo) return null;
  try {
    const r = Forma.safeParse(JSON.parse(crudo));
    return r.success && r.data.vence > ahora ? r.data : null;
  } catch {
    return null;
  }
}

/** El nombre de pila con que se saluda: el ERP guarda «APELLIDOS NOMBRE» o un
 *  rótulo de área en mayúsculas; aquí sólo se le quita el grito. */
export function nombreParaMostrar(nombre: string): string {
  return nombre
    .trim()
    .toLowerCase()
    .replace(/(^|[\s\-/.])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

let ultimoCrudo: string | null | undefined;
let ultima: Sesion | null = null;
const oyentes = new Set<() => void>();

function leerCrudo(): string | null {
  try {
    return localStorage.getItem(LLAVE_SESION);
  } catch {
    return null;
  }
}

/* SI EL NAVEGADOR NO DEJA GUARDAR, LA SESIÓN VIVE EN MEMORIA (2026-12-07).
 * El primer día un colaborador no pudo entrar con su contraseña buena: el ERP
 * lo validaba y la pantalla volvía al acceso sin decir nada. El almacenamiento
 * de ese navegador estaba lleno (meses de copias del catálogo del ERP,
 * `unitam:erp:*`), `setItem` fallaba y ese fallo se callaba. Ahora:
 *   1. si no cabe, se borran copias del ERP (se vuelven a bajar solas) hasta
 *      que quepa;
 *   2. si ni así, la sesión se queda en memoria: se entra igual y dura hasta
 *      cerrar o recargar la pestaña. */
let enMemoria: Sesion | null = null;

const PREFIJO_COPIAS_DEL_ERP = "unitam:erp:";

/** Intenta guardar; si el almacenamiento está lleno, libera copias del ERP
 *  (de la más pesada a la más ligera) y reintenta. `true` = quedó guardada. */
function guardarLiberando(valor: string): boolean {
  const intentar = () => {
    try {
      localStorage.setItem(LLAVE_SESION, valor);
      return true;
    } catch {
      return false;
    }
  };
  if (intentar()) return true;
  try {
    const copias = Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIJO_COPIAS_DEL_ERP))
      .map((k) => ({ k, peso: localStorage.getItem(k)?.length ?? 0 }))
      .sort((x, y) => y.peso - x.peso);
    for (const c of copias) {
      localStorage.removeItem(c.k);
      if (intentar()) return true;
    }
  } catch {
    /* sin almacenamiento: queda en memoria */
  }
  return false;
}

/** La sesión vigente (sólo navegador). Misma referencia mientras no cambie. */
export function leerSesion(): Sesion | null {
  if (enMemoria) {
    if (enMemoria.vence > Date.now()) return enMemoria;
    enMemoria = null;
    fijarIdentidad(null);
  }
  const crudo = leerCrudo();
  if (crudo !== ultimoCrudo) {
    ultimoCrudo = crudo;
    ultima = interpretarSesion(crudo, Date.now());
    fijarIdentidad(ultima?.usuario.clave ?? null);
  } else if (ultima && ultima.vence <= Date.now()) {
    ultima = null;
    fijarIdentidad(null);
  }
  return ultima;
}

function avisar() {
  ultimoCrudo = undefined;
  leerSesion();
  for (const o of oyentes) o();
}

function escribir(s: Sesion | null) {
  if (s) {
    enMemoria = guardarLiberando(JSON.stringify(s)) ? null : s;
    fijarIdentidad(s.usuario.clave);
    guardarSucursal(s.sucursal.clave);
  } else {
    enMemoria = null;
    try {
      localStorage.removeItem(LLAVE_SESION);
    } catch {
      /* nada que borrar */
    }
  }
  avisar();
}

export function abrirSesion(d: DatosDeSesion, ahora = Date.now()): void {
  escribir({ v: 1, ...d, desde: ahora, vence: ahora + DURACION_MS });
}

export function cerrarSesion(): void {
  escribir(null);
}

/** Cambiar de sucursal sin salir: sólo a una de las suyas. */
export function cambiarSucursalDeSesion(clave: string): boolean {
  const s = leerSesion();
  const destino = s?.sucursales.find((x) => x.clave === clave);
  if (!s || !destino) return false;
  escribir({ ...s, sucursal: destino });
  return true;
}

function suscribir(o: () => void) {
  oyentes.add(o);
  /* Otra pestaña cerró o abrió sesión. */
  const deOtraPestana = (e: StorageEvent) => {
    if (e.key === LLAVE_SESION || e.key === null) avisar();
  };
  window.addEventListener("storage", deOtraPestana);
  return () => {
    oyentes.delete(o);
    window.removeEventListener("storage", deOtraPestana);
  };
}

/** La sesión, viva. En el servidor y durante la hidratación es `undefined`
 *  (no se sabe): leer `localStorage` en el primer render rompe la hidratación
 *  (React #418, el mismo caso de `pedido-erp.tsx`). */
export function useSesion(): EstadoDeSesion {
  return useSyncExternalStore<EstadoDeSesion>(suscribir, leerSesion, () => undefined);
}

/* Al cargar el módulo en el navegador la identidad queda puesta antes de que
 * se monte el pedido (que la lee al montar). */
if (typeof window !== "undefined") leerSesion();
