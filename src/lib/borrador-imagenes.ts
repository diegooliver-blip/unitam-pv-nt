/* LAS IMÁGENES DEL BORRADOR VIVEN EN INDEXEDDB (v50, Diego 2026-12-02).
 *
 * El borrador entero (con el PNG de cada logotipo como data URL) iba a
 * localStorage, que en Safari/Chrome da ~5 MB por origen. Con un logotipo real
 * no cabía, `guardarBorrador` se rendía y BORRABA el borrador: tras cualquier
 * recarga (deploy → chunk viejo, volver de un PDF) no había pedido que
 * retomar y la pantalla regresaba a la bienvenida.
 *
 * Aquí se guarda cada imagen UNA vez, con su id de contenido como llave. El
 * JSON chico (cliente, partidas con `{ "@arte": id }`, pagos) se queda en
 * localStorage, que es síncrono y sobrevive igual. Sin dependencias: un
 * envoltorio mínimo sobre `indexedDB`.
 *
 * Las lecturas se guardan también en memoria (`cache`): la lectura síncrona
 * del borrador (`leerBorrador`) resuelve desde ahí lo que ya se hidrató. */

const DB = "unitam-borrador";
const ALMACEN = "artes";

const cache = new Map<string, string>();
/** Ids que ya están escritos en IndexedDB en esta pestaña: no se reescriben. */
const escritos = new Set<string>();

let abierta: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (abierta) return abierta;
  abierta = new Promise<IDBDatabase>((res, rej) => {
    if (typeof indexedDB === "undefined") {
      rej(new Error("sin IndexedDB"));
      return;
    }
    const pet = indexedDB.open(DB, 1);
    pet.onupgradeneeded = () => {
      if (!pet.result.objectStoreNames.contains(ALMACEN)) pet.result.createObjectStore(ALMACEN);
    };
    pet.onsuccess = () => res(pet.result);
    pet.onerror = () => rej(pet.error ?? new Error("IndexedDB no abrió"));
    pet.onblocked = () => rej(new Error("IndexedDB bloqueada"));
  });
  abierta.catch(() => {
    abierta = null;
  });
  return abierta;
}

function fin(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error ?? new Error("transacción fallida"));
    tx.onabort = () => rej(tx.error ?? new Error("transacción abortada"));
  });
}

/** Id de contenido: FNV-1a de 53 bits sobre la cadena + su largo. Dos
 *  imágenes distintas con el mismo id son prácticamente imposibles y, aun así,
 *  el largo distinto las separa. */
export function idDeContenido(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  const n = (h2 >>> 0) * 0x200000 + ((h1 >>> 0) & 0x1fffff);
  return `h${n.toString(36)}-${s.length.toString(36)}`;
}

/** Lo que ya se conoce en memoria (sin tocar el disco). */
export function arteEnMemoria(id: string): string | undefined {
  return cache.get(id);
}

/** Escribe las imágenes que falten y poda las que ya no usa el borrador.
 *  Resuelve cuando la escritura quedó en disco. */
export async function guardarArtes(artes: Record<string, string>): Promise<void> {
  for (const [id, v] of Object.entries(artes)) cache.set(id, v);
  const db = await abrir();
  const nuevos = Object.entries(artes).filter(([id]) => !escritos.has(id));
  const vivos = new Set(Object.keys(artes));
  const tx = db.transaction(ALMACEN, "readwrite");
  const st = tx.objectStore(ALMACEN);
  for (const [id, v] of nuevos) st.put(v, id);
  /* Poda: lo que no referencia el borrador actual sobra. */
  const llaves = st.getAllKeys();
  llaves.onsuccess = () => {
    for (const k of llaves.result) if (!vivos.has(String(k))) st.delete(k);
  };
  await fin(tx);
  for (const [id] of nuevos) escritos.add(id);
  for (const id of [...escritos]) if (!vivos.has(id)) escritos.delete(id);
  for (const id of [...cache.keys()]) if (!vivos.has(id)) cache.delete(id);
}

/** Lee las imágenes pedidas. Las que no estén, no vienen (el llamador decide
 *  cómo marcarlas). Sin IndexedDB devuelve lo que haya en memoria. */
export async function leerArtes(ids: readonly string[]): Promise<Record<string, string>> {
  const fuera: Record<string, string> = {};
  const faltan: string[] = [];
  for (const id of ids) {
    const v = cache.get(id);
    if (v !== undefined) fuera[id] = v;
    else faltan.push(id);
  }
  if (faltan.length === 0) return fuera;
  try {
    const db = await abrir();
    const tx = db.transaction(ALMACEN, "readonly");
    const st = tx.objectStore(ALMACEN);
    for (const id of faltan) {
      const p = st.get(id);
      p.onsuccess = () => {
        if (typeof p.result === "string") {
          fuera[id] = p.result;
          cache.set(id, p.result);
          escritos.add(id);
        }
      };
    }
    await fin(tx);
  } catch {
    /* sin IndexedDB: sólo lo que haya en memoria */
  }
  return fuera;
}

/** Borra todas las imágenes del borrador (al olvidarlo). */
export async function olvidarArtes(): Promise<void> {
  cache.clear();
  escritos.clear();
  try {
    const db = await abrir();
    const tx = db.transaction(ALMACEN, "readwrite");
    tx.objectStore(ALMACEN).clear();
    await fin(tx);
  } catch {
    /* nada que borrar */
  }
}
