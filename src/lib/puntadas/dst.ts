/* Escritor y lector de Tajima DST, escritos aquí desde la especificación.
 *
 * DST es el formato que toda máquina comercial lee y el que Diseño puede
 * abrir en Wilcom para corregir. Es binario y sencillo:
 *
 *   - Cabecera de 512 bytes en texto: LA (nombre), ST (registros), CO
 *     (cambios de color), +X/-X/+Y/-Y (extremos), AX/AY (dónde termina),
 *     MX/MY (multi-diseño, 0) y PD; cada campo cierra con CR, luego un 0x1A y
 *     relleno de espacios.
 *   - Un registro de 3 bytes por movimiento, RELATIVO al anterior, en décimas
 *     de milímetro, con Y hacia arriba. Cada eje se escribe en ternario
 *     balanceado con dígitos de 1, 3, 9, 27 y 81: de -121 a +121 por registro.
 *     Un movimiento más largo se parte en varios.
 *   - El tercer byte lleva los bits de control: 0x80 salto, 0xC0 cambio de
 *     color; los dos bits bajos siempre van prendidos. Fin: 00 00 F3.
 *
 * El corte (trim) no tiene registro propio en DST: las máquinas cortan con una
 * serie de saltos seguidos. Aquí se escribe como tres saltos que regresan al
 * mismo punto (+2,+2 / −4,−4 / +2,+2), y el lector reconoce esa firma.
 *
 * MÓDULO PURO: devuelve y recibe `Uint8Array`. */

import type { Comando, TipoDeComando } from "@/lib/puntadas/diseno";

export const MAXIMO_POR_REGISTRO = 121;
const FIRMA_DE_TRIM: readonly [number, number][] = [
  [2, 2],
  [-4, -4],
  [2, 2],
];

/** Un comando en unidades DST (décimas de mm, Y hacia arriba), relativo al
 *  origen del diseño. Es la forma en la que se compara ida y vuelta. */
export type ComandoDst = { tipo: TipoDeComando; x: number; y: number };

/** Lleva los comandos del diseño a unidades DST, con el origen al centro de
 *  la caja de puntadas (como lo espera el bastidor), y funde los saltos
 *  seguidos en uno: en DST un salto largo es varios registros, pero es UN
 *  movimiento. */
export function comandosEnUnidades(comandos: readonly Comando[]): ComandoDst[] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of comandos)
    if (c.tipo === "stitch" || c.tipo === "jump") {
      x0 = Math.min(x0, c.x);
      x1 = Math.max(x1, c.x);
      y0 = Math.min(y0, c.y);
      y1 = Math.max(y1, c.y);
    }
  const cx = Number.isFinite(x0) ? (x0 + x1) / 2 : 0;
  const cy = Number.isFinite(y0) ? (y0 + y1) / 2 : 0;
  const salida: ComandoDst[] = [];
  let pos = { x: 0, y: 0 };
  for (const c of comandos) {
    if (c.tipo === "stitch" || c.tipo === "jump") {
      pos = { x: Math.round((c.x - cx) * 10), y: Math.round(-(c.y - cy) * 10) };
      const previo = salida[salida.length - 1];
      if (c.tipo === "jump" && previo?.tipo === "jump") salida.pop();
      salida.push({ tipo: c.tipo, ...pos });
    } else salida.push({ tipo: c.tipo, ...pos });
  }
  if (salida[salida.length - 1]?.tipo !== "end") salida.push({ tipo: "end", ...pos });
  return salida;
}

/** Ternario balanceado de -121..121 en dígitos de 1, 3, 9, 27, 81. */
function ternario(v: number): number[] {
  const d: number[] = [];
  let n = v;
  for (let i = 0; i < 5; i += 1) {
    let r = ((n % 3) + 3) % 3;
    if (r === 2) r = -1;
    d.push(r);
    n = (n - r) / 3;
  }
  return d;
}

/* Bits de cada dígito: [byte, bit +, bit −] para X y para Y. */
const BITS_X: readonly [number, number, number][] = [
  [0, 0x01, 0x02],
  [1, 0x01, 0x02],
  [0, 0x04, 0x08],
  [1, 0x04, 0x08],
  [2, 0x04, 0x08],
];
const BITS_Y: readonly [number, number, number][] = [
  [0, 0x80, 0x40],
  [1, 0x80, 0x40],
  [0, 0x20, 0x10],
  [1, 0x20, 0x10],
  [2, 0x20, 0x10],
];

/** Un registro de 3 bytes. Exportado para que el eval lo pruebe en todo el
 *  rango de -121 a 121 por eje. */
export function registro(dx: number, dy: number, control: number): [number, number, number] {
  const b: [number, number, number] = [0, 0, 0x03 | control];
  ternario(dx).forEach((d, i) => {
    const [byte, mas, menos] = BITS_X[i]!;
    if (d === 1) b[byte] = b[byte]! | mas;
    else if (d === -1) b[byte] = b[byte]! | menos;
  });
  ternario(dy).forEach((d, i) => {
    const [byte, mas, menos] = BITS_Y[i]!;
    if (d === 1) b[byte] = b[byte]! | mas;
    else if (d === -1) b[byte] = b[byte]! | menos;
  });
  return b;
}

export function decodificar(b0: number, b1: number, b2: number): { dx: number; dy: number } {
  const bytes = [b0, b1, b2];
  const pesos = [1, 3, 9, 27, 81];
  let dx = 0;
  let dy = 0;
  pesos.forEach((p, i) => {
    const [bx, mx, nx] = BITS_X[i]!;
    const [by, my, ny] = BITS_Y[i]!;
    if (bytes[bx]! & mx) dx += p;
    if (bytes[bx]! & nx) dx -= p;
    if (bytes[by]! & my) dy += p;
    if (bytes[by]! & ny) dy -= p;
  });
  return { dx, dy };
}

/** Parte un movimiento en pasos iguales que caben en un registro. */
function partir(dx: number, dy: number): [number, number][] {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAXIMO_POR_REGISTRO));
  const pasos: [number, number][] = [];
  let hx = 0;
  let hy = 0;
  for (let k = 1; k <= n; k += 1) {
    const tx = Math.round((dx * k) / n);
    const ty = Math.round((dy * k) / n);
    pasos.push([tx - hx, ty - hy]);
    hx = tx;
    hy = ty;
  }
  return pasos;
}

const campo = (s: string) => s + "\r";
const conSigno = (v: number, ancho: number) =>
  (v < 0 ? "-" : "+") + String(Math.abs(v)).padStart(ancho, " ");

export function escribirDst(comandos: readonly Comando[], etiqueta = "UNITAM"): Uint8Array {
  const u = comandosEnUnidades(comandos);
  const regs: [number, number, number][] = [];
  let cx = 0;
  let cy = 0;
  let colores = 0;
  let maxX = 0;
  let minX = 0;
  let maxY = 0;
  let minY = 0;
  for (const c of u) {
    if (c.tipo === "stitch" || c.tipo === "jump") {
      const control = c.tipo === "jump" ? 0x80 : 0;
      for (const [dx, dy] of partir(c.x - cx, c.y - cy)) regs.push(registro(dx, dy, control));
      cx = c.x;
      cy = c.y;
      maxX = Math.max(maxX, cx);
      minX = Math.min(minX, cx);
      maxY = Math.max(maxY, cy);
      minY = Math.min(minY, cy);
    } else if (c.tipo === "trim")
      for (const [dx, dy] of FIRMA_DE_TRIM) regs.push(registro(dx, dy, 0x80));
    else if (c.tipo === "color") {
      regs.push(registro(0, 0, 0xc0));
      colores += 1;
    }
    /* `end` va al final, fuera del conteo de registros. */
  }
  const cabecera =
    campo("LA:" + etiqueta.slice(0, 16).padEnd(16, " ")) +
    campo("ST:" + String(regs.length).padStart(7, " ")) +
    campo("CO:" + String(colores).padStart(3, " ")) +
    campo("+X:" + String(maxX).padStart(5, " ")) +
    campo("-X:" + String(-minX).padStart(5, " ")) +
    campo("+Y:" + String(maxY).padStart(5, " ")) +
    campo("-Y:" + String(-minY).padStart(5, " ")) +
    campo("AX:" + conSigno(cx, 5)) +
    campo("AY:" + conSigno(cy, 5)) +
    campo("MX:+    0") +
    campo("MY:+    0") +
    campo("PD:******");
  const salida = new Uint8Array(512 + regs.length * 3 + 3);
  salida.fill(0x20, 0, 512);
  for (let i = 0; i < cabecera.length; i += 1) salida[i] = cabecera.charCodeAt(i) & 0x7f;
  salida[cabecera.length] = 0x1a;
  regs.forEach((r, i) => salida.set(r, 512 + i * 3));
  salida.set([0x00, 0x00, 0xf3], 512 + regs.length * 3);
  return salida;
}

export type CabeceraDst = {
  etiqueta: string;
  registros: number;
  colores: number;
  masX: number;
  menosX: number;
  masY: number;
  menosY: number;
  ax: number;
  ay: number;
};

export type DstLeido = { cabecera: CabeceraDst; comandos: ComandoDst[] };

export function leerDst(bytes: Uint8Array): DstLeido {
  const texto = Array.from(bytes.subarray(0, 512), (b) => String.fromCharCode(b)).join("");
  const leerCampo = (clave: string): string => {
    const i = texto.indexOf(clave + ":");
    if (i < 0) return "";
    const fin = texto.indexOf("\r", i);
    return texto.slice(i + clave.length + 1, fin < 0 ? undefined : fin);
  };
  const num = (clave: string) => Number(leerCampo(clave).replace(/\s+/g, "")) || 0;
  const cabecera: CabeceraDst = {
    etiqueta: leerCampo("LA").trim(),
    registros: num("ST"),
    colores: num("CO"),
    masX: num("+X"),
    menosX: num("-X"),
    masY: num("+Y"),
    menosY: num("-Y"),
    ax: num("AX"),
    ay: num("AY"),
  };

  type Crudo = { tipo: "stitch" | "jump" | "color" | "end"; dx: number; dy: number };
  const crudos: Crudo[] = [];
  for (let i = 512; i + 2 < bytes.length; i += 3) {
    const b2 = bytes[i + 2]!;
    if (b2 === 0xf3 && bytes[i] === 0 && bytes[i + 1] === 0) {
      crudos.push({ tipo: "end", dx: 0, dy: 0 });
      break;
    }
    const { dx, dy } = decodificar(bytes[i]!, bytes[i + 1]!, b2);
    const tipo = (b2 & 0xc0) === 0xc0 ? "color" : b2 & 0x80 ? "jump" : "stitch";
    crudos.push({ tipo, dx, dy });
  }

  const comandos: ComandoDst[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < crudos.length;) {
    const c = crudos[i]!;
    if (c.tipo !== "jump") {
      x += c.dx;
      y += c.dy;
      comandos.push({ tipo: c.tipo, x, y });
      i += 1;
      continue;
    }
    /* Una racha de saltos: si empieza con la firma, es un corte; lo que queda
     * de la racha es UN salto a donde termina. */
    let j = i;
    const firma = FIRMA_DE_TRIM.every(([fx, fy], k) => {
      const r = crudos[i + k];
      return r?.tipo === "jump" && r.dx === fx && r.dy === fy;
    });
    if (firma) {
      comandos.push({ tipo: "trim", x, y });
      j += FIRMA_DE_TRIM.length;
    }
    let movio = false;
    while (j < crudos.length && crudos[j]!.tipo === "jump") {
      /* Una segunda firma pegada sería otro corte, no parte del salto. */
      if (
        FIRMA_DE_TRIM.every(([fx, fy], k) => {
          const r = crudos[j + k];
          return r?.tipo === "jump" && r.dx === fx && r.dy === fy;
        })
      )
        break;
      x += crudos[j]!.dx;
      y += crudos[j]!.dy;
      movio = true;
      j += 1;
    }
    if (movio) comandos.push({ tipo: "jump", x, y });
    i = j;
  }
  return { cabecera, comandos };
}
