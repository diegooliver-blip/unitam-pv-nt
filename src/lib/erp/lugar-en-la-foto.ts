import { posicionesParaDibujar, sinLugarEnLaPrenda } from "@/lib/calibracion-de-dibujo";
import { medidasDeLaVista, modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { claveDeZona, obstaculosTapados } from "@/lib/obstaculos-de-la-prenda";

/* ¿DÓNDE CAE EN LA FOTO? · puro (2026-11-02). «Aplicar logotipo a todas las
 * familias» elegía la subposición más usada de la prenda destino sin mirar si
 * se dibuja en la foto de ese modelo ni si tapa un obstáculo medido (botones,
 * costura, etiqueta…, `calibracion-por-modelo.generado.ts`). Esta es la misma
 * cuenta que hace la pantalla (`posicionesParaDibujar`) y la que revisa la eval
 * `reglas-aplicar-a-todas-las-familias.ts` (c). */

export type LugarEnLaFoto =
  { cabe: true } | { cabe: false; motivo: string; tipo: "sin-dibujo" | "obstaculo" };

/** ¿La clave se dibuja en la foto del modelo sin tapar nada? Una prenda sin
 *  foto calibrada (`modeloDeLaFoto` nulo) se dibuja con su familia: cabe. */
export function lugarEnLaFoto(clave: string, sku: string, eleccion: unknown = {}): LugarEnLaFoto {
  const dib = posicionesParaDibujar({ [clave]: eleccion }, sku)[0];
  if (!dib) {
    if (!modeloDeLaFoto(sku)) return { cabe: true };
    const sin = sinLugarEnLaPrenda({ [clave]: eleccion }, sku)[0];
    return {
      cabe: false,
      tipo: "sin-dibujo",
      motivo: sin?.motivo ?? "no tiene lugar en la foto de este modelo",
    };
  }
  const obst = dib.vista ? medidasDeLaVista(sku, dib.vista)?.obstaculos : undefined;
  const tap = obstaculosTapados(
    claveDeZona(dib.calibradaPara ?? dib.nombre),
    { x: dib.xPct, y: dib.yPct, ancho: dib.anchoMaxPct / 0.9 },
    obst,
  );
  if (tap.length === 0) return { cabe: true };
  return {
    cabe: false,
    tipo: "obstaculo",
    motivo: `queda sobre ${[...new Set(tap.map((o) => o.tipo))].join(" y ")} en la foto`,
  };
}

/** Lado de una descripción del ERP: el PRIMERO que nombra («LADO DERECHO
 *  CENTRADO AL LOGOTIPO DEL LADO IZQUIERDO» es derecho); sin lado, centro. */
export function ladoDeLaDescripcion(s: string): "izq" | "der" | "centro" {
  const m = /IZQ|DER/i.exec(s);
  return !m ? "centro" : /IZQ/i.test(m[0]) ? "izq" : "der";
}

/** Rango de una candidata según el lado del origen (menor = antes): de un
 *  origen centrado, primero las centradas; de uno lateral, primero su lado,
 *  luego las centradas y al final el lado contrario. */
export function rangoDeLado(origen: "izq" | "der" | "centro", destino: "izq" | "der" | "centro") {
  if (origen === "centro") return destino === "centro" ? 0 : 1;
  return destino === origen ? 0 : destino === "centro" ? 1 : 2;
}
