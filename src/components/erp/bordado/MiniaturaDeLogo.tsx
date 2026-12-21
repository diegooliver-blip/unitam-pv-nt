import { useEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { alternaDe } from "@/lib/erp/imagen-del-nt";

/* MINIATURAS DEL BUSCADOR, RÁPIDAS (Diego, 2026-12-02: «cargan MUY lento»).
 *
 * Antes cada renglón de «De los que ya existen» pedía su imagen al montarse,
 * los 30 a la vez y aunque no se vieran: primero el blob de Azure (que sólo
 * tiene ~5 000 de NORTE, así que casi siempre 404), y tras el 404 la del NT por
 * el bridge. `ImagenConRespaldo` además la probaba aparte, así que eran hasta
 * cuatro pedidos por logotipo, y el bridge (que lee del servidor del NT)
 * atendía 30 de golpe.
 *
 * Ahora: 1) sólo se pide la que entra en pantalla (IntersectionObserver);
 * 2) pocas a la vez (`SIMULTANEAS`), en orden de aparición; 3) la fuente que
 * sirvió se recuerda —en memoria y en localStorage por un día—, así que la
 * segunda vez va directo a la buena sin pasar por el 404, y la imagen ya está
 * en la caché HTTP del navegador; 4) mientras tanto, un esqueleto del mismo
 * tamaño (nada brinca). */

type Fuente = string | null;
const SIMULTANEAS = 6;
const DIA_MS = 24 * 60 * 60 * 1000;
const LLAVE = "unitam:miniaturas:v1";

const enMemoria = new Map<string, Fuente>();
const enCamino = new Map<string, Promise<Fuente>>();
let activas = 0;
const fila: (() => void)[] = [];

type Guardado = Record<string, { u: string | null; t: number }>;
function leerGuardado(): Guardado {
  try {
    return JSON.parse(localStorage.getItem(LLAVE) ?? "{}") as Guardado;
  } catch {
    return {};
  }
}
function guardar(clave: string, u: Fuente) {
  try {
    const g = leerGuardado();
    g[clave] = { u, t: Date.now() };
    const llaves = Object.keys(g);
    /* Tope: las 400 más recientes. */
    if (llaves.length > 400)
      for (const k of llaves.sort((a, b) => g[a]!.t - g[b]!.t).slice(0, llaves.length - 400))
        delete g[k];
    localStorage.setItem(LLAVE, JSON.stringify(g));
  } catch {
    /* Sin almacenamiento sólo queda la memoria. */
  }
}

function conTurno<T>(trabajo: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const correr = () => {
      activas++;
      trabajo()
        .then(resolve, reject)
        .finally(() => {
          activas--;
          fila.shift()?.();
        });
    };
    if (activas < SIMULTANEAS) correr();
    else fila.push(correr);
  });
}

function carga(u: string): Promise<boolean> {
  return new Promise((resolve) => {
    const i = new Image();
    i.decoding = "async";
    i.onload = () => resolve(true);
    i.onerror = () => resolve(false);
    i.src = u;
  });
}

/** La URL que sí sirve para esa clave (blob o NT), o null si ninguna. */
export function resolverMiniatura(clave: string): Promise<Fuente> {
  const c = clave.trim().toUpperCase();
  if (enMemoria.has(c)) return Promise.resolve(enMemoria.get(c)!);
  const ya = enCamino.get(c);
  if (ya) return ya;
  const g = leerGuardado()[c];
  const candidatas: string[] = [];
  if (g && Date.now() - g.t < DIA_MS && g.u) candidatas.push(g.u);
  const blob = urlArteLogo(c);
  const nt = alternaDe(blob);
  for (const u of [blob, nt]) if (u && !candidatas.includes(u)) candidatas.push(u);
  const p = conTurno(async () => {
    for (const u of candidatas) if (await carga(u)) return u;
    return null;
  }).then((u) => {
    enMemoria.set(c, u);
    enCamino.delete(c);
    guardar(c, u);
    return u;
  });
  enCamino.set(c, p);
  return p;
}

/** La fuente ya resuelta de una clave: la URL, `null` si no tiene imagen, o
 *  `undefined` si todavía no se pidió. La vista previa la reusa para abrir sin
 *  esperar (la imagen ya está en la caché del navegador). */
export function fuenteYaResuelta(clave: string): Fuente | undefined {
  const c = clave.trim().toUpperCase();
  return enMemoria.has(c) ? enMemoria.get(c) : undefined;
}

export function MiniaturaDeLogo({
  clave,
  className = "h-20 w-28",
}: {
  clave: string;
  /** Tamaño fijo de la caja (el esqueleto y la imagen miden lo mismo). */
  className?: string;
}) {
  const c = clave.trim().toUpperCase();
  const caja = useRef<HTMLSpanElement | null>(null);
  const [fuente, setFuente] = useState<Fuente | undefined>(() =>
    enMemoria.has(c) ? enMemoria.get(c) : undefined,
  );
  const [cargada, setCargada] = useState(false);

  useEffect(() => {
    if (enMemoria.has(c)) {
      setFuente(enMemoria.get(c));
      return;
    }
    setFuente(undefined);
    const el = caja.current;
    if (!el) return;
    let vivo = true;
    const pedir = () => void resolverMiniatura(c).then((u) => vivo && setFuente(u));
    if (typeof IntersectionObserver === "undefined") {
      pedir();
      return () => {
        vivo = false;
      };
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          io.disconnect();
          pedir();
        }
      },
      { rootMargin: "160px" },
    );
    io.observe(el);
    return () => {
      vivo = false;
      io.disconnect();
    };
  }, [c]);

  if (fuente === null)
    return (
      <span
        title="Imagen pendiente: está en el servidor de imágenes del NT"
        data-testid="miniatura-sin-imagen"
        className={`grid shrink-0 place-items-center rounded-lg border border-dashed border-border bg-secondary ${className}`}
      >
        <ImageOff className="size-3.5 text-muted-foreground" aria-hidden />
      </span>
    );
  return (
    <span
      ref={caja}
      data-testid="miniatura-de-logo"
      data-cargada={fuente && cargada ? "si" : "no"}
      className={`relative block shrink-0 overflow-hidden rounded-lg border border-border bg-white ${className}`}
    >
      {!(fuente && cargada) && <span className="skeleton absolute inset-0" aria-hidden />}
      {fuente && (
        <img
          src={fuente}
          alt=""
          width={112}
          height={80}
          loading="lazy"
          decoding="async"
          data-respaldo-nt="si"
          onLoad={() => setCargada(true)}
          className="relative size-full object-contain p-1"
        />
      )}
    </span>
  );
}
