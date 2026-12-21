import type { RenglonDeVentana } from "@/lib/lote-de-solicitudes";

/* LOS RENGLONES DE LA VENTANA DE SOLICITUDES, EN LA TABLET (2026-12-21).
 *
 * Cerrar la ventana a medias no pierde nada, y una solicitud que no pudo salir
 * (falta instalar la solicitud en el punto de venta, o no hay conexión) se
 * queda aquí completa para reintentarse con su MISMA llave. Va a IndexedDB
 * porque los renglones llevan la imagen; nunca al repo ni al servidor. */

const BASE = "pvnt-solicitudes-de-logotipo";
const ALMACEN = "lote";
const LLAVE = "actual";

function abrir(): Promise<IDBDatabase | null> {
  return new Promise((bien) => {
    if (typeof indexedDB === "undefined") return bien(null);
    try {
      const p = indexedDB.open(BASE, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(ALMACEN);
      p.onsuccess = () => bien(p.result);
      p.onerror = () => bien(null);
    } catch {
      bien(null);
    }
  });
}

export async function leerLote(): Promise<RenglonDeVentana[]> {
  const db = await abrir();
  if (!db) return [];
  return new Promise((bien) => {
    try {
      const p = db.transaction(ALMACEN, "readonly").objectStore(ALMACEN).get(LLAVE);
      p.onsuccess = () => {
        const v = p.result as RenglonDeVentana[] | undefined;
        /* Uno que se quedó «enviando» al cerrar no se sabe si entró: queda
         * pendiente y el reintento, con la misma llave, lo resuelve. */
        bien(
          Array.isArray(v)
            ? v.map((r) =>
                r.envio.estado === "enviando"
                  ? {
                      ...r,
                      envio: {
                        estado: "pendiente" as const,
                        motivo: "Pendiente de enviar: se cerró antes de recibir respuesta",
                        reintentable: true as const,
                      },
                    }
                  : r,
              )
            : [],
        );
      };
      p.onerror = () => bien([]);
    } catch {
      bien([]);
    }
  });
}

export async function guardarLote(renglones: readonly RenglonDeVentana[]): Promise<void> {
  const db = await abrir();
  if (!db) return;
  await new Promise<void>((bien) => {
    try {
      const t = db.transaction(ALMACEN, "readwrite");
      if (renglones.length) t.objectStore(ALMACEN).put(renglones, LLAVE);
      else t.objectStore(ALMACEN).delete(LLAVE);
      t.oncomplete = () => bien();
      t.onerror = () => bien();
      t.onabort = () => bien();
    } catch {
      bien();
    }
  });
}
