/* PROBADOR DE TELAS · pieza 2 · el motor de render (WebGL2, sin dependencias).
 *
 * `crearProbador(canvas)` → { dibujar, cargarMapas, destruir, soportado }.
 * Es una VISTA: no toca el pedido ni lo que viaja al NT.
 *
 * Texturas:
 *  - uColor  RGBA8   · hilo + cobertura, con mipmaps (sombra de contacto y
 *                      fruncido salen de sus niveles borrosos).
 *  - uAlt    RG16F   · relieve + distancia firmada a la orilla (lineal).
 *  - uFase   R32F    · fase continua del satín (`preparar.ts`), bilineal a mano.
 *  - uDato   RGBA16F · cos(ángulo), sin(ángulo), tipo, región (nearest).
 *
 * Supermuestreo 2× cuando la pantalla es de densidad baja (dpr < 1.5); si
 * el cuadro tarda más de ~20 ms en promedio, se apaga solo.
 */
import type { EscenaDelProbador, MapasDelBordado, Tejido } from "../tipos";
import { PUNTADA } from "../tipos";
import { distanciaFirmada, faseDelSatin, suavizar } from "./preparar";
import { FRAGMENTO, VERTICE } from "./sombreador";

export type Probador = {
  dibujar(escena: EscenaDelProbador): void;
  cargarMapas(m: MapasDelBordado): void;
  destruir(): void;
  soportado: boolean;
};

const TEJIDOS: Tejido[] = [
  "pique",
  "jersey",
  "oxford",
  "gabardina",
  "mezclilla",
  "popelina",
  "lino",
  "nylon",
  "malla",
  "foamy",
];

/** sRGB «#rrggbb» → lineal. */
export function hexALineal(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0];
}

const NULO: Probador = { dibujar() {}, cargarMapas() {}, destruir() {}, soportado: false };

export function crearProbador(canvas: HTMLCanvasElement): Probador {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return NULO;

  const compilar = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s) ?? "sombreador");
    return s;
  };
  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTO));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(prog) ?? "enlace");
  } catch (e) {
    console.error("[probador] no compiló el sombreador", e);
    return NULO;
  }
  const vao = gl.createVertexArray();
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = {
    color: u("uColor"),
    alt: u("uAlt"),
    fase: u("uFase"),
    dato: u("uDato"),
    lienzo: u("uLienzo"),
    mapa: u("uMapa"),
    mmPorPx: u("uMmPorPx"),
    escala: u("uEscala"),
    centro: u("uCentro"),
    luz: u("uLuz"),
    tela: u("uTela"),
    tejido: u("uTejido"),
    hayMapa: u("uHayMapa"),
    filtro: u("uFiltro"),
  };

  const texColor = gl.createTexture()!;
  const texAlt = gl.createTexture()!;
  const texDato = gl.createTexture()!;
  const texFase = gl.createTexture()!;
  let cargados: MapasDelBordado | null = null;

  function parametros(t: WebGLTexture, filtroMin: number, filtroMag: number) {
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, filtroMin);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, filtroMag);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
  }

  function cargarMapas(m: MapasDelBordado) {
    const { ancho: w, alto: h } = m;
    const n = w * h;
    gl!.pixelStorei(gl!.UNPACK_ALIGNMENT, 1);
    // color: RGB pre-multiplicado por la cobertura para que los niveles
    // borrosos no se ensucien con el negro del fondo
    const col = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const al = m.color[i * 4 + 3] ?? 0;
      const a = al / 255;
      col[i * 4] = (m.color[i * 4] ?? 0) * a;
      col[i * 4 + 1] = (m.color[i * 4 + 1] ?? 0) * a;
      col[i * 4 + 2] = (m.color[i * 4 + 2] ?? 0) * a;
      col[i * 4 + 3] = al;
    }
    parametros(texColor, gl!.LINEAR_MIPMAP_LINEAR, gl!.LINEAR);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, col);
    gl!.generateMipmap(gl!.TEXTURE_2D);

    // relieve + distancia firmada a la orilla: RG16F, lineal (siempre
    // filtrable en WebGL2). La orilla suave y subpíxel sale de aquí.
    const sdf = distanciaFirmada(m.color, w, h);
    // el relieve de la pieza 1 es por píxel: suavizado, su orilla no escalona
    const alturaSuave = suavizar(m.altura, w, h, 4);
    const rg = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      rg[i * 2] = alturaSuave[i] ?? 0;
      rg[i * 2 + 1] = Math.max(-2000, Math.min(2000, sdf[i] ?? 0));
    }
    parametros(texAlt, gl!.LINEAR, gl!.LINEAR);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RG16F, w, h, 0, gl!.RG, gl!.FLOAT, rg);

    // satín: fase continua en hilos (0.22 mm de paso ≈ 4.5 hilos/mm)
    const sat = faseDelSatin(
      m.tipo,
      m.region,
      m.angulo,
      w,
      h,
      (m.cmPorPx * 10) / 0.22,
      PUNTADA.satin,
    );
    parametros(texFase, gl!.NEAREST, gl!.NEAREST);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.R32F, w, h, 0, gl!.RED, gl!.FLOAT, sat.fase);

    const dato = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      // tangente ORIENTADA (la del satín ya no se voltea entre vecinos)
      dato[i * 4] = sat.tx[i] ?? 1;
      dato[i * 4 + 1] = sat.ty[i] ?? 0;
      dato[i * 4 + 2] = m.tipo[i] ?? 0;
      dato[i * 4 + 3] = (m.region[i] ?? 0) % 2048;
    }
    parametros(texDato, gl!.NEAREST, gl!.NEAREST);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, w, h, 0, gl!.RGBA, gl!.FLOAT, dato);
    cargados = m;
  }

  // supermuestreo adaptativo
  const ss0 = (globalThis.devicePixelRatio || 1) < 1.5 ? 2 : 1;
  let ss = ss0;
  let ultimo = 0;
  let acum = 0;
  let cuenta = 0;

  function dibujar(escena: EscenaDelProbador) {
    if (escena.mapas !== cargados) cargarMapas(escena.mapas);
    const ahora = performance.now();
    if (ultimo && ahora - ultimo < 100) {
      acum += ahora - ultimo;
      if (++cuenta === 30) {
        if (acum / cuenta > 20 && ss > 1) ss = 1;
        acum = 0;
        cuenta = 0;
      }
    }
    ultimo = ahora;

    const dpr = globalThis.devicePixelRatio || 1;
    const cw = Math.max(1, Math.round((canvas.clientWidth || canvas.width / ss) * dpr * ss));
    const ch = Math.max(1, Math.round((canvas.clientHeight || canvas.height / ss) * dpr * ss));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const m = escena.mapas;
    gl!.viewport(0, 0, cw, ch);
    gl!.useProgram(prog);
    gl!.bindVertexArray(vao);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, texColor);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, texAlt);
    gl!.activeTexture(gl!.TEXTURE2);
    gl!.bindTexture(gl!.TEXTURE_2D, texDato);
    gl!.activeTexture(gl!.TEXTURE3);
    gl!.bindTexture(gl!.TEXTURE_2D, texFase);
    gl!.uniform1i(U.fase, 3);
    gl!.uniform1i(U.color, 0);
    gl!.uniform1i(U.alt, 1);
    gl!.uniform1i(U.dato, 2);
    gl!.uniform2f(U.lienzo, cw, ch);
    gl!.uniform2f(U.mapa, m.ancho, m.alto);
    gl!.uniform1f(U.mmPorPx, m.cmPorPx * 10);
    // zoom 1: el mapa (con el aire que le pone la pantalla) ocupa el 92 % del lado que manda
    const escala = Math.min(cw / m.ancho, ch / m.alto) * 0.92 * Math.max(0.05, escena.zoom);
    gl!.uniform1f(U.escala, escala);
    gl!.uniform2f(U.centro, escena.centro.x * m.ancho, escena.centro.y * m.alto);
    const { azimut, elevacion } = escena.luz;
    const ce = Math.cos(elevacion);
    gl!.uniform3f(
      U.luz,
      Math.cos(azimut) * ce,
      Math.sin(azimut) * ce,
      Math.max(0.02, Math.sin(elevacion)),
    );
    gl!.uniform3fv(U.tela, hexALineal(escena.tela.colorHex));
    gl!.uniform1i(U.tejido, Math.max(0, TEJIDOS.indexOf(escena.tela.tejido)));
    gl!.uniform1i(U.hayMapa, m.ancho > 0 && m.alto > 0 ? 1 : 0);
    gl!.uniform1f(U.filtro, ss);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  function destruir() {
    gl!.deleteTexture(texColor);
    gl!.deleteTexture(texAlt);
    gl!.deleteTexture(texDato);
    gl!.deleteTexture(texFase);
    gl!.deleteProgram(prog);
    gl!.deleteVertexArray(vao);
    cargados = null;
  }

  return { dibujar, cargarMapas, destruir, soportado: true };
}
