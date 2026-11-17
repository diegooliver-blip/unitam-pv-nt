/* El motor de vtracer · cargar su WASM igual en Node y en el navegador.
 *
 * POR QUÉ HAY UN CARGADOR PROPIO. `@visioncortex/vtracer` 1.0.0-alpha.4 se
 * publica con `wasm-pack --target nodejs`: su `pkg/vtracer_wasm.js` hace
 * `require('fs').readFileSync(__dirname + '/vtracer_wasm_bg.wasm')` al
 * importarse. En el navegador eso no existe, y Vite no lo puede resolver. Aquí
 * se instancia el MISMO `.wasm` del paquete con un pegamento propio que
 * reproduce las importaciones que pide el binario (las de wasm-bindgen).
 *
 * EL PEGAMENTO SE ARMA POR NOMBRE, NO POR HASH. wasm-bindgen le pone a cada
 * importación un sufijo de 16 hexadecimales que cambia entre versiones. Se
 * leen las importaciones reales del módulo (`WebAssembly.Module.imports`), se
 * les quita el sufijo y se busca la implementación por su nombre base. Si el
 * binario pide algo que no está aquí, NO se adivina: la carga falla con el
 * nombre de lo que faltó y el trazo cae al respaldo, marcado.
 *
 * NUNCA EN SILENCIO. `estadoDelVtracer()` dice en una frase si el motor está
 * listo, si falló y por qué. `trazar.ts` copia esa frase al trazo cuando usa
 * el respaldo (imagetracerjs).
 *
 * CÓMO CARGA:
 *  · Node (evals, SSR): síncrono, en la primera llamada a `motorVtracer()`, con
 *    `process.getBuiltinModule` — no hay `import "node:fs"` que el bundle del
 *    navegador tenga que resolver.
 *  · Navegador: asíncrono, con `prepararVtracer()`; el `.wasm` sale como asset
 *    con hash (`?url`, sin incrustar: `vite.config.ts` no incrusta `.wasm`).
 *    Mientras no se haya preparado, `motorVtracer()` devuelve `null`.
 *
 * COSTO: cero. Corre en la máquina; no llama a ningún servicio. */

export const VERSION_DE_VTRACER = "1.0.0-alpha.4";

export type MotorVtracer = {
  /** `wasm.vectorize_rgba`: RGBA8 por renglones → SVG en píxeles. */
  vectorizarRgba: (
    rgba: Uint8Array,
    ancho: number,
    alto: number,
    opciones: Record<string, unknown>,
  ) => string;
};

export type EstadoDelVtracer =
  | { estado: "listo"; motivo: string; msDeCarga: number }
  | { estado: "sin-preparar"; motivo: string }
  | { estado: "cargando"; motivo: string }
  | { estado: "fallo"; motivo: string };

type Exportes = {
  memory: WebAssembly.Memory;
  vectorize_rgba: (
    a: number,
    b: number,
    c: number,
    d: number,
    e: unknown,
  ) => [number, number, number, number];
  __wbindgen_malloc: (a: number, b: number) => number;
  __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
  __wbindgen_exn_store: (a: number) => void;
  __externref_table_alloc: () => number;
  __wbindgen_externrefs: WebAssembly.Table;
  __externref_table_dealloc: (a: number) => void;
  __wbindgen_free: (a: number, b: number, c: number) => void;
  __wbindgen_start: () => void;
};

/* ── 1. El pegamento (equivalente a `pkg/vtracer_wasm.js`) ─────────────── */

function instanciar(modulo: WebAssembly.Module): MotorVtracer {
  let w: Exportes | null = null;
  const x = (): Exportes => {
    if (!w) throw new Error("vtracer: el módulo todavía no está instanciado");
    return w;
  };
  let largo = 0;
  let u8: Uint8Array | null = null;
  let vista: DataView | null = null;
  const mem = (): Uint8Array => {
    if (u8 === null || u8.byteLength === 0) u8 = new Uint8Array(x().memory.buffer);
    return u8;
  };
  const dv = (): DataView => {
    if (vista === null || vista.buffer !== x().memory.buffer)
      vista = new DataView(x().memory.buffer);
    return vista;
  };
  const decodificador = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
  const codificador = new TextEncoder();
  const texto = (ptr: number, len: number) =>
    decodificador.decode(mem().subarray(ptr >>> 0, (ptr >>> 0) + len));
  const pasarTexto = (s: string): number => {
    const bytes = codificador.encode(s);
    const ptr = x().__wbindgen_malloc(bytes.length, 1) >>> 0;
    mem()
      .subarray(ptr, ptr + bytes.length)
      .set(bytes);
    largo = bytes.length;
    return ptr;
  };
  const pasarBytes = (b: Uint8Array): number => {
    const ptr = x().__wbindgen_malloc(b.length, 1) >>> 0;
    mem().set(b, ptr);
    largo = b.length;
    return ptr;
  };
  const escribirTexto = (destino: number, s: string | undefined) => {
    const ptr = s === undefined ? 0 : pasarTexto(s);
    const len = s === undefined ? 0 : largo;
    dv().setInt32(destino + 4, len, true);
    dv().setInt32(destino, ptr, true);
  };
  const guardar = (valor: unknown): number => {
    const idx = x().__externref_table_alloc();
    x().__wbindgen_externrefs.set(idx, valor);
    return idx;
  };
  const conError =
    (f: (...a: never[]) => unknown) =>
    (...a: never[]) => {
      try {
        return f(...a);
      } catch (e) {
        x().__wbindgen_exn_store(guardar(e));
        return undefined;
      }
    };
  const nada = (v: unknown) => v === undefined || v === null;

  /* Implementaciones por nombre base. Cada una es la del pegamento del
   * paquete, línea por línea; sólo cambian los nombres de las variables. */
  const porNombre: Record<string, (...a: never[]) => unknown> = {
    __wbg_Error: (p: number, l: number) => Error(texto(p, l)),
    __wbg_Number: (v: unknown) => Number(v),
    __wbg_String: (destino: number, v: unknown) => escribirTexto(destino, String(v)),
    __wbg___wbindgen_bigint_get_as_i64: (destino: number, v: unknown) => {
      const r = typeof v === "bigint" ? v : undefined;
      dv().setBigInt64(destino + 8, r === undefined ? BigInt(0) : r, true);
      dv().setInt32(destino, r === undefined ? 0 : 1, true);
    },
    __wbg___wbindgen_boolean_get: (v: unknown) => (typeof v === "boolean" ? (v ? 1 : 0) : 0xffffff),
    __wbg___wbindgen_debug_string: (destino: number, v: unknown) => {
      let s: string;
      try {
        s = typeof v === "object" && v !== null ? `Object(${JSON.stringify(v)})` : String(v);
      } catch {
        s = "Object";
      }
      escribirTexto(destino, s);
    },
    __wbg___wbindgen_in: (a: PropertyKey, b: object) => a in b,
    __wbg___wbindgen_is_bigint: (v: unknown) => typeof v === "bigint",
    __wbg___wbindgen_is_function: (v: unknown) => typeof v === "function",
    __wbg___wbindgen_is_null: (v: unknown) => v === null,
    __wbg___wbindgen_is_object: (v: unknown) => typeof v === "object" && v !== null,
    __wbg___wbindgen_is_undefined: (v: unknown) => v === undefined,
    __wbg___wbindgen_jsval_eq: (a: unknown, b: unknown) => a === b,
    __wbg___wbindgen_jsval_loose_eq: (a: unknown, b: unknown) => a == b,
    __wbg___wbindgen_number_get: (destino: number, v: unknown) => {
      const r = typeof v === "number" ? v : undefined;
      dv().setFloat64(destino + 8, r === undefined ? 0 : r, true);
      dv().setInt32(destino, r === undefined ? 0 : 1, true);
    },
    __wbg___wbindgen_string_get: (destino: number, v: unknown) =>
      escribirTexto(destino, typeof v === "string" ? v : undefined),
    __wbg___wbindgen_throw: (p: number, l: number) => {
      throw new Error(texto(p, l));
    },
    __wbg_call: conError((f: (this: unknown) => unknown, t: unknown) => f.call(t)),
    __wbg_done: (v: { done: unknown }) => v.done,
    __wbg_get: conError((o: object, k: PropertyKey) => Reflect.get(o, k)),
    __wbg_get_unchecked: (o: unknown[], i: number) => o[i >>> 0],
    __wbg_get_with_ref_key: (o: Record<PropertyKey, unknown>, k: PropertyKey) => o[k],
    __wbg_instanceof_ArrayBuffer: (v: unknown) => v instanceof ArrayBuffer,
    __wbg_instanceof_Uint8Array: (v: unknown) => v instanceof Uint8Array,
    __wbg_isArray: (v: unknown) => Array.isArray(v),
    __wbg_isSafeInteger: (v: unknown) => Number.isSafeInteger(v),
    __wbg_iterator: () => Symbol.iterator,
    __wbg_length: (v: { length: number }) => v.length,
    __wbg_new: (v: ArrayBufferLike) => new Uint8Array(v),
    __wbg_prototypesetcall: (p: number, l: number, fuente: ArrayLike<number>) =>
      mem()
        .subarray(p >>> 0, (p >>> 0) + l)
        .set(fuente),
    __wbg_value: (v: { value: unknown }) => v.value,
    __wbindgen_init_externref_table: () => {
      const tabla = x().__wbindgen_externrefs;
      const base = tabla.grow(4);
      tabla.set(0, undefined);
      tabla.set(base, undefined);
      tabla.set(base + 1, null);
      tabla.set(base + 2, true);
      tabla.set(base + 3, false);
    },
  };
  /* `next` tiene DOS importaciones con el mismo nombre base y distinto hash:
   * la que lee la propiedad `.next` y la que la llama (`.next()`, con manejo
   * de error). Se distinguen por cuántos parámetros recibe cada una… que
   * `Module.imports` no dice. Se distinguen por el hash, que es lo único
   * estable dentro de ESTA versión, y se declara la versión arriba. */
  const porHash: Record<string, (...a: never[]) => unknown> = {
    __wbg_next_6dbf2c0ac8cde20f: (v: { next: unknown }) => v.next,
    __wbg_next_71f2aa1cb3d1e37e: conError((v: { next: () => unknown }) => v.next()),
  };
  const moldes: Record<string, (...a: never[]) => unknown> = {
    /* Los dos «cast» intrínsecos: `Ref(String) → Externref` y `U64 → Externref`. */
    __wbindgen_cast_0000000000000001: (p: number, l: number) => texto(p, l),
    __wbindgen_cast_0000000000000002: (v: bigint) => BigInt.asUintN(64, v),
  };

  const importaciones: Record<string, Record<string, unknown>> = {};
  const faltan: string[] = [];
  for (const imp of WebAssembly.Module.imports(modulo)) {
    if (imp.kind !== "function") {
      faltan.push(`${imp.module}.${imp.name} (${imp.kind})`);
      continue;
    }
    const base = imp.name.replace(/_[0-9a-f]{16}$/, "");
    const f = porHash[imp.name] ?? moldes[imp.name] ?? porNombre[base];
    if (!f) {
      faltan.push(imp.name);
      continue;
    }
    (importaciones[imp.module] ??= {})[imp.name] = f;
  }
  if (faltan.length) {
    throw new Error(
      `el WASM de vtracer pide importaciones que este cargador no conoce (${faltan.join(", ")}); ` +
        `el cargador está hecho para ${VERSION_DE_VTRACER}`,
    );
  }

  const instancia = new WebAssembly.Instance(modulo, importaciones as WebAssembly.Imports);
  w = instancia.exports as unknown as Exportes;
  w.__wbindgen_start();

  return {
    vectorizarRgba(rgba, ancho, alto, opciones) {
      const e = x();
      const ptr = pasarBytes(rgba);
      const len = largo;
      const r = e.vectorize_rgba(ptr, len, ancho, alto, opciones);
      let p = r[0];
      let l = r[1];
      try {
        if (r[3]) {
          p = 0;
          l = 0;
          const err = e.__wbindgen_externrefs.get(r[2]);
          e.__externref_table_dealloc(r[2]);
          throw err instanceof Error ? err : new Error(String(err));
        }
        return texto(p, l);
      } finally {
        e.__wbindgen_free(p, l, 1);
      }
    },
  };
}

/* ── 2. La carga ────────────────────────────────────────────────────────── */

let motor: MotorVtracer | null = null;
let estado: EstadoDelVtracer = {
  estado: "sin-preparar",
  motivo: "El WASM de vtracer todavía no se ha cargado en esta sesión.",
};
let enCurso: Promise<EstadoDelVtracer> | null = null;

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** La CSP del documento puede prohibir compilar WASM (falta
 *  `'wasm-unsafe-eval'` en `script-src`). Ese caso se nombra tal cual, para
 *  que nadie lo confunda con un archivo roto. */
function motivoDeFallo(e: unknown): string {
  const m = mensaje(e);
  if (/content security policy|wasm-unsafe-eval|unsafe-eval/i.test(m))
    return `La política de seguridad (CSP) del sitio no deja compilar WASM: falta 'wasm-unsafe-eval' en script-src. (${m})`;
  return `No se pudo cargar el WASM de vtracer: ${m}`;
}

type ProcesoDeNode = {
  getBuiltinModule?: (id: string) => unknown;
};

/** Node: lectura síncrona del `.wasm` del paquete instalado. */
function cargarEnNode(): boolean {
  const proc = (globalThis as { process?: ProcesoDeNode }).process;
  const obtener = proc?.getBuiltinModule;
  if (typeof obtener !== "function" || typeof window !== "undefined") return false;
  const t0 = performance.now();
  try {
    const fs = obtener("node:fs") as { readFileSync: (r: string) => Uint8Array };
    const mod = obtener("node:module") as {
      createRequire: (u: string) => { resolve: (id: string) => string };
    };
    const ruta = mod
      .createRequire(import.meta.url)
      .resolve("@visioncortex/vtracer/pkg/vtracer_wasm_bg.wasm");
    motor = instanciar(new WebAssembly.Module(fs.readFileSync(ruta) as BufferSource));
    const ms = performance.now() - t0;
    estado = {
      estado: "listo",
      motivo: `vtracer ${VERSION_DE_VTRACER} cargado en ${ms.toFixed(0)} ms (Node).`,
      msDeCarga: ms,
    };
  } catch (e) {
    motor = null;
    estado = { estado: "fallo", motivo: motivoDeFallo(e) };
  }
  return true;
}

/** El motor, si ya está cargado. En Node se carga aquí mismo la primera vez;
 *  en el navegador devuelve `null` hasta que `prepararVtracer()` termine. */
export function motorVtracer(): MotorVtracer | null {
  if (motor) return motor;
  if (estado.estado === "sin-preparar") cargarEnNode();
  return motor;
}

export function estadoDelVtracer(): EstadoDelVtracer {
  return estado;
}

/** Carga el WASM (una sola vez) y dice cómo quedó. Quien vaya a trazar en el
 *  navegador lo espera antes; si no lo espera, el trazo sale con el respaldo
 *  y lo dice. */
export function prepararVtracer(): Promise<EstadoDelVtracer> {
  if (motor || estado.estado === "fallo") return Promise.resolve(estado);
  if (enCurso) return enCurso;
  if (cargarEnNode()) return Promise.resolve(estado);
  estado = { estado: "cargando", motivo: "Cargando el WASM de vtracer." };
  const t0 = performance.now();
  enCurso = (async () => {
    try {
      const { default: url } = await import("@visioncortex/vtracer/pkg/vtracer_wasm_bg.wasm?url");
      const r = await fetch(url, { cache: "force-cache" });
      if (!r.ok) throw new Error(`el servidor respondió ${r.status} al pedir ${url}`);
      const modulo = await WebAssembly.compile(await r.arrayBuffer());
      motor = instanciar(modulo);
      const ms = performance.now() - t0;
      estado = {
        estado: "listo",
        motivo: `vtracer ${VERSION_DE_VTRACER} cargado en ${ms.toFixed(0)} ms (navegador).`,
        msDeCarga: ms,
      };
    } catch (e) {
      motor = null;
      estado = { estado: "fallo", motivo: motivoDeFallo(e) };
    }
    return estado;
  })();
  return enCurso;
}

/** Sólo para las pruebas: simula que el WASM no cargó, para comprobar que el
 *  respaldo se marca. */
export function forzarFalloDeVtracer(motivo: string | null): void {
  if (motivo === null) {
    motor = null;
    estado = { estado: "sin-preparar", motivo: "Reiniciado por una prueba." };
    enCurso = null;
    return;
  }
  motor = null;
  estado = { estado: "fallo", motivo };
}
