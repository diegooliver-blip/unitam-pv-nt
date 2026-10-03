import type { Page } from "@playwright/test";

/* EL LOGOTIPO SINTÉTICO DE LOS E2E.
 *
 * Antes los specs subían un rectángulo liso de un solo color. Desde la
 * compuerta «¿hay logo?» (`porQueNoEsLogo`, `src/lib/vector/localizar-logotipo.ts`;
 * `conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md` §3.3) eso se
 * rechaza con razón: una caja ≥ 5 % de la foto cuyo interior no tiene ni 24
 * niveles de luz es indistinguible de una hoja, una pantalla o una tarjeta.
 *
 * Éste es un logotipo propio e inventado, con lo que tiene uno de verdad: la
 * placa del color pedido con un emblema hueco (un marco cuadrado con un núcleo
 * adentro) y la palabra «OKAPU» en letras de bloque, calados en el color del
 * fondo. Todo cabe DENTRO de la placa, así que la caja del logotipo, su medida,
 * su proporción y su color dominante son exactamente los del rectángulo que
 * pedía cada prueba; lo único nuevo es que por dentro hay figura.
 *
 * Sólo rectángulos en píxeles enteros, a propósito: sin antialias el arte sigue
 * siendo «digital de colores planos» (`pre-analisis.ts`, puerta de lo digital
 * plano) y no se trata como foto. Con texto o curvas suavizadas el pre-análisis
 * lo leía como foto y lo rechazaba por «reflejo» y «acércate más». Con `w` o `h`
 * en 0 no se dibuja nada (la foto vacía). */
export type LogoDePrueba = {
  ancho: number;
  alto: number;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  fondo?: string;
};

export async function pngDeLogo(page: Page, o: LogoDePrueba): Promise<string> {
  return page.evaluate((v) => {
    const c = document.createElement("canvas");
    c.width = v.ancho;
    c.height = v.alto;
    const ctx = c.getContext("2d")!;
    const fondo = v.fondo ?? "#ffffff";
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, v.ancho, v.alto);
    if (v.w > 0 && v.h > 0) {
      ctx.fillStyle = v.color;
      ctx.fillRect(v.x, v.y, v.w, v.h);
      const m = Math.min(v.w, v.h);
      const r = (x: number, y: number, w: number, h: number) =>
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      // El emblema: un marco hueco con su núcleo, en el color del fondo.
      const lado = m * 0.5;
      const ex = v.x + (v.w - lado) / 2;
      const ey = v.y + v.h * 0.1;
      ctx.fillStyle = fondo;
      r(ex, ey, lado, lado);
      ctx.fillStyle = v.color;
      r(ex + lado * 0.18, ey + lado * 0.18, lado * 0.64, lado * 0.64);
      ctx.fillStyle = fondo;
      r(ex + lado * 0.38, ey + lado * 0.38, lado * 0.24, lado * 0.24);
      // La palabra inventada, en letras de bloque de 3×5 debajo del emblema.
      const celda = Math.floor(m * 0.04);
      if (celda >= 1) {
        const letras = [
          ["111", "101", "101", "101", "111"],
          ["101", "101", "110", "101", "101"],
          ["010", "101", "111", "101", "101"],
          ["110", "101", "110", "100", "100"],
          ["101", "101", "101", "101", "111"],
        ];
        const ancho = (letras.length * 4 - 1) * celda;
        const lx = Math.round(v.x + (v.w - ancho) / 2);
        const ly = Math.round(v.y + v.h * 0.72);
        letras.forEach((filas, k) =>
          filas.forEach((fila, f) =>
            [...fila].forEach((b, col) => {
              if (b === "1") ctx.fillRect(lx + (k * 4 + col) * celda, ly + f * celda, celda, celda);
            }),
          ),
        );
      }
    }
    return c.toDataURL("image/png");
  }, o);
}
