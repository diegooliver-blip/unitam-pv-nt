/* PROBADOR DE TELAS · pieza 2 · los sombreadores.
 *
 * Un solo cuadro a pantalla completa (2.5D): la tela es plana y todo el
 * realismo sale del sombreado por píxel, en MILÍMETROS reales (`cmPorPx`).
 *
 * Espacio de trabajo: el del mapa, y hacia abajo, z hacia el que mira. La
 * normal, la luz y la tangente del hilo viven ahí.
 */

export const VERTICE = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAGMENTO = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uColor;   // RGBA8 · hilo + cobertura (con mipmaps)
uniform sampler2D uAlt;     // RG16F · relieve 0..1, distancia firmada a la orilla (px)
uniform highp sampler2D uFase; // R32F · fase continua del satín, en hilos
uniform sampler2D uDato;    // RGBA16F · cos, sin, tipo, región (nearest)
uniform vec2 uLienzo;       // px del lienzo
uniform vec2 uMapa;         // px del mapa
uniform float uMmPorPx;     // mm por px del mapa
uniform float uEscala;      // px de pantalla por px del mapa
uniform vec2 uCentro;       // centro en px del mapa
uniform vec3 uLuz;          // dirección hacia la luz (espacio del mapa)
uniform vec3 uTela;         // color de la tela, lineal
uniform int uTejido;
uniform int uHayMapa;
uniform float uFiltro;     // px de respaldo por px que ve el ojo (supermuestreo)

out vec4 salida;

const float PI = 3.14159265;

// ───────────────────────────── ruido
float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  return 0.5 * ruido(p) + 0.25 * ruido(p * 2.03 + 7.1) + 0.125 * ruido(p * 4.01 + 3.7);
}
float perfil(float f) { float x = 2.0 * f - 1.0; return sqrt(max(0.0, 1.0 - x * x)); }
int modi(int a, int n) { return ((a % n) + n) % n; }

// ───────────────────────────── tela
struct Tela {
  float h;      // altura en mm
  vec3 alb;     // albedo lineal
  float ao;     // oclusión en los cruces
  vec2 tan;     // dirección del hilo visible (para el brillo)
  float brillo; // fuerza del brillo de hilo
  float hueco;  // 1 = agujero (malla)
};

// 0 tafetán 1/1 · 1 sarga 2/1 · 2 sarga 3/1 · 3 cesta 2/2 (oxford)
float sobre(ivec2 c, int patron) {
  if (patron == 0) return float(modi(c.x + c.y, 2) == 0);
  if (patron == 1) return float(modi(c.x + c.y, 3) < 2);
  if (patron == 2) return float(modi(c.x + c.y, 4) < 3);
  return float(modi((c.x >> 1) + (c.y >> 1), 2) == 0);
}

// Tejido plano: urdimbre vertical (a lo largo de y), trama horizontal.
// q en unidades de paso; devuelve altura 0..1, cuál hilo se ve y coordenadas.
void tejer(vec2 q, int patron, float irregular, out float h, out float esUrd,
           out float id, out float largo, out float ancho, out float ao) {
  // lino: hilos que serpentean y engordan (slubs)
  vec2 qq = q;
  if (irregular > 0.0) {
    qq.x += irregular * 0.35 * (ruido(vec2(q.y * 0.07, floor(q.x) * 1.7)) - 0.5);
    qq.y += irregular * 0.35 * (ruido(vec2(q.x * 0.07, floor(q.y) * 2.3 + 9.0)) - 0.5);
  }
  ivec2 c = ivec2(floor(qq));
  vec2 f = fract(qq);
  float o = sobre(c, patron);
  // ondulación de la urdimbre a lo largo de y
  float lw = f.y < 0.5
    ? mix(sobre(c - ivec2(0, 1), patron), o, smoothstep(0.0, 1.0, 0.5 + f.y))
    : mix(o, sobre(c + ivec2(0, 1), patron), smoothstep(0.0, 1.0, f.y - 0.5));
  float lt = f.x < 0.5
    ? mix(sobre(c - ivec2(1, 0), patron), o, smoothstep(0.0, 1.0, 0.5 + f.x))
    : mix(o, sobre(c + ivec2(1, 0), patron), smoothstep(0.0, 1.0, f.x - 0.5));
  lt = 1.0 - lt;
  float gw = 1.0, gt = 1.0;
  if (irregular > 0.0) {
    gw = 0.7 + 0.6 * smoothstep(0.55, 0.9, ruido(vec2(q.y * 0.12, float(c.x) * 3.1)));
    gt = 0.7 + 0.6 * smoothstep(0.55, 0.9, ruido(vec2(q.x * 0.12, float(c.y) * 5.3 + 4.0)));
  }
  float pw = pow(perfil(clamp((f.x - 0.5) / (0.495 * gw) + 0.5, 0.0, 1.0)), 0.75);
  float pt = pow(perfil(clamp((f.y - 0.5) / (0.495 * gt) + 0.5, 0.0, 1.0)), 0.75);
  float hw = (0.25 + 0.75 * lw) * pw;
  float ht = (0.25 + 0.75 * lt) * pt;
  esUrd = step(ht, hw);
  h = max(hw, ht);
  id = esUrd > 0.5 ? float(c.x) : float(c.y) + 5000.0;
  largo = esUrd > 0.5 ? q.y : q.x;
  ancho = esUrd > 0.5 ? f.x : f.y;
  // microsombra: el hilo que pasa abajo se hunde y se oscurece en el cruce
  ao = mix(0.45, 1.0, smoothstep(0.05, 0.55, h)) * mix(0.8, 1.0, abs(hw - ht));
}

// fibras finas a lo largo del hilo, más la torsión del hilado
float fibras(float largo, float ancho, float id) {
  float f = ruido(vec2(ancho * 9.0 + id * 3.7, largo * 1.3));
  float tor = 0.5 + 0.5 * sin(6.2832 * (ancho * 1.2 + largo * 0.9 + hash11(id)));
  return 0.86 + 0.18 * f + 0.06 * tor;
}

Tela tela(vec2 p, float detalle) {
  Tela t;
  t.hueco = 0.0;
  t.brillo = 0.15;
  vec3 base = uTela;
  float h = 0.0, esUrd = 1.0, id = 0.0, largo = 0.0, ancho = 0.5, ao = 1.0;
  vec3 colUrd = base, colTra = base * 0.96;
  float paso = 0.2, alto = 0.12;

  if (uTejido == 0) {
    // PIQUÉ: celdas de panal (ladrillo) sobre un jersey fino
    vec2 celda = vec2(1.05, 0.85);
    vec2 q = p / celda;
    float fila = floor(q.y);
    q.x += 0.5 * mod(fila, 2.0);
    vec2 f = fract(q) - 0.5;
    float r = length(f * vec2(1.0, 1.15));
    float borde = smoothstep(0.18, 0.42, r);
    vec2 k = p / vec2(0.32, 0.26);
    vec2 kf = fract(k);
    float pierna = abs(abs(kf.x - 0.5) - (0.27 - 0.12 * kf.y));
    float lazo = pow(perfil(clamp(0.5 + pierna / 0.36, 0.0, 1.0)), 0.6);
    h = 0.45 + 0.4 * borde * (0.5 + 0.5 * lazo) + 0.25 * lazo - 0.15 * (1.0 - borde);
    id = floor(k.x);
    largo = k.y * 2.0;
    ancho = kf.x;
    ao = mix(0.7, 1.0, borde) * mix(0.75, 1.0, lazo);
    t.tan = normalize(vec2(sign(kf.x - 0.5) * 0.45, 1.0));
    alto = 0.26;
    colTra = base;
  } else if (uTejido == 1) {
    // JERSEY: columnas de bucles en V
    vec2 k = p / vec2(0.62, 0.48);
    vec2 kf = fract(k);
    float lado = sign(kf.x - 0.5);
    float pierna = abs(abs(kf.x - 0.5) - (0.27 - 0.14 * kf.y));
    float lazo = pow(perfil(clamp(0.5 + pierna / 0.3, 0.0, 1.0)), 0.55);
    // la cabeza del bucle de arriba se asoma en la orilla
    float cabeza = pow(perfil(clamp(kf.y / 0.22 + 0.5, 0.0, 1.0)), 2.0) * (1.0 - abs(kf.x - 0.5) * 1.6);
    h = max(lazo, cabeza * 0.7);
    id = floor(k.x) + lado * 0.5 + floor(k.y) * 0.01;
    largo = k.y * 1.7;
    ancho = clamp(0.5 + pierna / 0.3, 0.0, 1.0);
    ao = mix(0.5, 1.0, smoothstep(0.0, 0.6, h));
    t.tan = normalize(vec2(lado * 0.5, 1.0));
    alto = 0.2;
    colTra = base;
  } else {
    int patron = 0;
    float irregular = 0.0;
    if (uTejido == 2) { patron = 3; paso = 0.17; colTra = mix(base, vec3(0.7), 0.35); alto = 0.14; }
    else if (uTejido == 3) { patron = 1; paso = 0.16; alto = 0.12; t.brillo = 0.22; }
    else if (uTejido == 4) {
      patron = 2; paso = 0.26; alto = 0.16;
      colTra = vec3(0.5, 0.48, 0.43);
    }
    else if (uTejido == 5) { patron = 0; paso = 0.11; alto = 0.07; t.brillo = 0.25; }
    else if (uTejido == 6) { patron = 0; paso = 0.42; irregular = 1.0; alto = 0.2; colTra = base * 1.05; }
    else if (uTejido == 7) { patron = 0; paso = 0.09; alto = 0.05; t.brillo = 0.6; }
    else if (uTejido == 8) { patron = 0; paso = 0.16; alto = 0.18; }
    else { patron = 0; paso = 0.6; alto = 0.0; }
    // la sarga va a 63°: urdimbre más apretada que la trama
    vec2 q = p / paso;
    if (patron == 1 || patron == 2) q.y *= 1.35;
    tejer(q, patron, irregular, h, esUrd, id, largo, ancho, ao);
    t.tan = esUrd > 0.5 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);

    if (uTejido == 4) {
      // mezclilla: urdimbre índigo moteada (teñido en anillo)
      float mot = fbm(vec2(float(int(id)) * 0.37, largo * 0.06));
      float anillo = smoothstep(0.35, 0.75, mot);
      colUrd = mix(base, base * 1.35 + 0.015, anillo * 0.35);
    }
    if (uTejido == 7) {
      // ripstop: cada 5 mm un hilo doble, más grueso
      vec2 r = abs(fract(p / 5.0 + 0.5) - 0.5) * 5.0;
      float rej = max(smoothstep(0.16, 0.04, r.x), smoothstep(0.16, 0.04, r.y));
      h = mix(h, 1.6, rej * 0.8);
      ao *= mix(1.0, 0.92, rej);
    }
    if (uTejido == 8) {
      // malla de gorra: agujeros hexagonales reales
      vec2 s = vec2(1.0, 1.732) * 1.25;
      vec2 a = mod(p, s) - s * 0.5;
      vec2 b = mod(p - s * 0.5, s) - s * 0.5;
      vec2 g = dot(a, a) < dot(b, b) ? a : b;
      vec2 ag = abs(g);
      float hex = max(dot(ag, normalize(vec2(1.0, 1.732))), ag.x);
      float agujero = smoothstep(0.42, 0.36, hex);
      t.hueco = agujero;
      float orilla = smoothstep(0.36, 0.62, hex);
      h = h * 0.6 + 0.6 * orilla;
      ao *= mix(0.6, 1.0, orilla);
    }
    if (uTejido == 9) {
      // FOAMY: lámina de espuma con poro fino
      vec2 cq = p / 0.14;
      vec2 ci = floor(cq);
      float dmin = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(x, y);
        vec2 pt = o + vec2(hash12(ci + o), hash12(ci + o + 17.0));
        dmin = min(dmin, length(cq - ci - pt));
      }
      // poro cerrado, chico y somero: la espuma se ve mate y pareja, no sucia
      float poro = smoothstep(0.3, 0.1, dmin);
      h = 0.5 + 0.35 * fbm(p * 0.6) + 0.1 * fbm(p * 4.0) - 0.12 * poro;
      ao = 1.0 - 0.06 * poro;
      id = 0.0; largo = 0.0; ancho = 0.5;
      alto = 0.12;
      t.brillo = 0.0;
      t.tan = vec2(1.0, 0.0);
    }
  }

  // tono por hilo; en el punto (piqué, jersey) cada columna es un hilo y su
  // variación se lee como rayas: más sutil
  float tono = 1.0 + (uTejido <= 1 ? 0.03 : 0.09) * (hash11(id + 0.5) - 0.5) * 2.0;
  float fib = uTejido == 9 ? 0.96 + 0.08 * fbm(p * 3.0) : fibras(largo, ancho, id);
  // de lejos se ve el promedio urdimbre/trama, no el hilo que cae en el píxel
  float fracTra = uTejido == 4 ? 0.25 : (uTejido == 3 ? 0.33 : 0.5);
  vec3 media = mix(colUrd, colTra, fracTra);
  vec3 col = mix(media, esUrd > 0.5 ? colUrd : colTra, detalle) * mix(1.0, tono * fib, detalle);
  // tono lento de la pieza teñida
  col *= 0.97 + 0.06 * fbm(p * 0.05);
  t.alb = col;
  t.h = alto * h * detalle;
  t.ao = mix(0.86, ao, detalle);
  // el brillo de hilo depende de hacia dónde va cada pierna del bucle: de
  // lejos se alterna por media columna y se leía como código de barras
  t.brillo *= detalle;
  return t;
}

// ───────────────────────────── bordado

struct Pnt { float micro; float dperf; float aguja; float tor; float fib; float tono; };
const float GROSOR_HILO = 0.4;   // mm: renglón de relleno / corrida (hilo 40 wt)
// Un hilo de bordado en p (mm) con dirección ta: perfil de cilindro, aguja,
// torsión y fibras.
Pnt puntada(vec2 pmm, vec2 ta, float tipo, float region, float fase) {
  Pnt P;
  vec2 na = vec2(-ta.y, ta.x);
  // satín: fase continua (CPU) a 0.22 mm; relleno y corrida: renglones de 0.4 mm
  float across = tipo < 1.5 ? fase : dot(pmm, na) / GROSOR_HILO;
  float along = dot(pmm, ta) / GROSOR_HILO;
  float fa = fract(across);
  float fila = floor(across);
  // cada hilo es un cilindro: su normal gira de orilla a orilla
  P.micro = pow(perfil(fa), 0.7);
  // relleno: los renglones se apretan y casi no dejan valle
  if (tipo > 1.5) P.micro = mix(0.72, 1.0, pow(perfil(fa), 0.5));
  P.dperf = -(2.0 * fa - 1.0) / max(perfil(fa), 0.3);
  P.aguja = 1.0;
  if (tipo > 1.5) {
    // relleno tatami / corrida: puntadas cortas escalonadas
    float lenUds = tipo > 2.5 ? 2.4 / GROSOR_HILO : 3.6 / GROSOR_HILO;
    // escalonado 1/4: las penetraciones forman las diagonales finas del tatami
    float off = tipo > 2.5 ? 0.0 : fract(fila * 0.25 + region * 0.137) * lenUds;
    float sa = fract((along + off) / lenUds);
    // el hoyito de la aguja: el hilo baja en ~0.1 mm, nada más
    float bajada = 0.1 / (lenUds * GROSOR_HILO);
    P.aguja = smoothstep(0.0, bajada, sa) * smoothstep(1.0, 1.0 - bajada, sa);
    // el hoyito es un PUNTO al centro del renglón, no una línea de lado a lado
    P.aguja = 1.0 - (1.0 - P.aguja) * smoothstep(0.42, 0.12, abs(fa - 0.5));
    // cada puntada es un hilo corto que sale y entra: redondeado a lo largo
    P.micro *= mix(0.8, 1.0, pow(sin(PI * sa), 0.35)) * mix(0.85, 1.0, P.aguja);
    fila += floor((along + off) / lenUds) * 31.0;
  }
  // torsión del hilo: rayado helicoidal fino
  P.tor = 0.5 + 0.5 * sin(6.2832 * (fa * 1.1 + along * 0.62 + hash11(fila)));
  // fibras estiradas a lo largo del hilo (nunca en cuadrícula)
  P.fib = ruido(vec2(fa * 9.0 + fila * 3.1, along * 0.12 + fila * 0.7));
  P.tono = hash11(fila * 1.31);
  return P;
}
bool dentroMapa(vec2 m) { return m.x >= 0.0 && m.y >= 0.0 && m.x <= uMapa.x && m.y <= uMapa.y; }
// fuera del mapa no hay bordado ni sombra (no se depende de CLAMP_TO_EDGE)
float alfaEn(vec2 m, float lod) { return dentroMapa(m) ? textureLod(uColor, m / uMapa, lod).a : 0.0; }
float altEmb(vec2 m) { return dentroMapa(m) ? texture(uAlt, m / uMapa).r : 0.0; }
float distOrilla(vec2 m) { return dentroMapa(m) ? texture(uAlt, m / uMapa).g : -50.0; }
// fase sólo de los texeles de la región dada: en la costura no se mezclan
// las fases (sin relación) de dos bloques vecinos
float faseReg(vec2 m, float reg) {
  vec2 q = m - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = fract(q);
  ivec2 M = ivec2(uMapa) - 1;
  float suma = 0.0, pesos = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    ivec2 t = clamp(i + o, ivec2(0), M);
    float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y);
    if (texelFetch(uDato, t, 0).a == reg) { suma += texelFetch(uFase, t, 0).r * w; pesos += w; }
  }
  return pesos > 1e-4 ? suma / pesos : texelFetch(uFase, clamp(ivec2(floor(m)), ivec2(0), M), 0).r;
}
// fase del satín con interpolación bilineal a mano (R32F no se filtra)
float faseEn(vec2 m) {
  vec2 q = m - 0.5;
  ivec2 i = ivec2(floor(q));
  vec2 f = fract(q);
  ivec2 M = ivec2(uMapa) - 1;
  float a = texelFetch(uFase, clamp(i, ivec2(0), M), 0).r;
  float b = texelFetch(uFase, clamp(i + ivec2(1, 0), ivec2(0), M), 0).r;
  float c = texelFetch(uFase, clamp(i + ivec2(0, 1), ivec2(0), M), 0).r;
  float d = texelFetch(uFase, clamp(i + ivec2(1, 1), ivec2(0), M), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

vec3 tonemap(vec3 c) { // neutro (Khronos PBR Neutral): respeta el color de la tela
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float pico = max(c.r, max(c.g, c.b));
  const float ini = 0.76;
  if (pico < ini) return c;
  const float d = 1.0 - ini;
  float nuevo = 1.0 - d * d / (pico + d - ini);
  c *= nuevo / pico;
  float g = 1.0 - 1.0 / (0.15 * (pico - nuevo) + 1.0);
  return mix(c, vec3(nuevo), g);
}
vec3 aSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Kajiya-Kay de doble lóbulo
float kk(vec3 T, vec3 H, float e) {
  float th = dot(T, H);
  return pow(sqrt(max(0.0, 1.0 - th * th)), e);
}

const float RELIEVE = 0.55;      // mm: el satín real sobresale ~1 mm con todo y tela

void main() {
  vec2 sp = vec2(gl_FragCoord.x, uLienzo.y - gl_FragCoord.y);
  vec2 m = uCentro + (sp - uLienzo * 0.5) / uEscala;   // px del mapa
  vec2 pmm = m * uMmPorPx;                               // mm
  float pxMm = uMmPorPx / uEscala;                       // mm por px de respaldo
  // el filtrado decide con el píxel que se VE: con supermuestreo, el
  // navegador promedia uFiltro² píxeles de respaldo en uno
  float pxVis = pxMm * uFiltro;
  vec3 L = normalize(uLuz);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);

  // ── el bordado en este punto
  float cob = 0.0, aCont = 0.0, aFrun = 0.0;
  vec3 hilo = vec3(0.0);
  vec4 dato = vec4(1.0, 0.0, 0.0, 0.0);
  vec2 gFrun = vec2(0.0);
  float sombraCostura = 1.0;
  if (uHayMapa == 1) {
    vec2 uv = m / uMapa;
    vec4 c = textureLod(uColor, uv, 0.0);
    // de cerca, la orilla sale de un nivel más suave: sin escalones de píxel
    // orilla subpíxel por distancia firmada, con la irregularidad orgánica de
    // las penetraciones de aguja (±0.05 mm), nunca la escalera del píxel
    float dmm = distOrilla(m) * uMmPorPx;
    dmm += (ruido(pmm * 5.0) - 0.5) * 0.1 + (ruido(pmm * 17.0) - 0.5) * 0.04;
    float aa = max(pxMm * 0.75, 0.01);
    cob = smoothstep(-aa, aa, dmm);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) cob = 0.0;
    hilo = pow(c.rgb / max(c.a, 1e-3), vec3(2.2));
    ivec2 ti = clamp(ivec2(floor(m)), ivec2(0), ivec2(uMapa) - 1);
    dato = texelFetch(uDato, ti, 0);
    // COSTURA ENTRE COLORES: indicador suave (B-spline cúbica 4×4) de la
    // región de este punto; su curva de 0.5 es la costura, subpíxel y sin
    // escalones. El bloque de id mayor se monta ~0.3 mm sobre el otro.
    ivec2 M = ivec2(uMapa) - 1;
    vec2 q = m - 0.5;
    ivec2 b0 = ivec2(floor(q));
    float rOtra = 0.0;
    ivec2 tOtra = ti;
    vec2 f = fract(q);
    vec4 wx = vec4(pow(1.0 - f.x, 3.0), 3.0 * f.x * f.x * f.x - 6.0 * f.x * f.x + 4.0,
                   -3.0 * f.x * f.x * f.x + 3.0 * f.x * f.x + 3.0 * f.x + 1.0, f.x * f.x * f.x) / 6.0;
    vec4 wy = vec4(pow(1.0 - f.y, 3.0), 3.0 * f.y * f.y * f.y - 6.0 * f.y * f.y + 4.0,
                   -3.0 * f.y * f.y * f.y + 3.0 * f.y * f.y + 3.0 * f.y + 1.0, f.y * f.y * f.y) / 6.0;
    float ind = 0.0;
    float dOtra = 9.0;
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      ivec2 tk = clamp(b0 + ivec2(i - 1, j - 1), ivec2(0), M);
      float rk = texelFetch(uDato, tk, 0).a;
      ind += (rk == dato.a ? 1.0 : 0.0) * wx[i] * wy[j];
      if (rk != dato.a && rk != 0.0) {
        float dk = length(vec2(tk) + 0.5 - m);
        if (dk < dOtra) { dOtra = dk; rOtra = rk; tOtra = tk; }
      }
    }
    if (rOtra != 0.0 && dato.a != 0.0) {
      float monta = clamp(0.3 / uMmPorPx * 0.22, 0.0, 0.3) * (dato.a > rOtra ? 1.0 : -1.0);
      // la pendiente del indicador es ~0.5 por píxel del mapa
      float aaR = clamp(0.4 / uEscala, 0.01, 0.5);
      float mio = smoothstep(0.5 - monta - aaR, 0.5 - monta + aaR, ind);
      vec4 cO = texelFetch(uColor, tOtra, 0);
      vec3 hiloO = pow(cO.rgb / max(cO.a, 1e-3), vec3(2.2));
      vec4 datoO = texelFetch(uDato, tOtra, 0);
      float rMio = dato.a;
      // color plano de cada bloque (el filtrado lineal mezclaría la costura)
      vec4 cM = texelFetch(uColor, ti, 0);
      vec3 hiloM = pow(cM.rgb / max(cM.a, 1e-3), vec3(2.2));
      hilo = mix(hiloO, hiloM, mio);
      float visible = mio < 0.5 ? rOtra : rMio;
      float encima = mio < 0.5 ? rMio : rOtra;
      if (mio < 0.5) dato = datoO;
      // el bloque de abajo queda en la sombra del que se le monta
      if (visible < encima) sombraCostura = 1.0 - 0.3 * smoothstep(0.0, 0.5, 1.0 - abs(2.0 * mio - 1.0));
    }
    float lodC = log2(max(0.9 / uMmPorPx, 1.0));
    float lodF = log2(max(2.2 / uMmPorPx, 1.0));
    aCont = alfaEn(m, lodC);
    aFrun = alfaEn(m, lodF);
    float e = 1.5 / uMmPorPx;
    gFrun = vec2(alfaEn(m + vec2(e, 0), lodF) - alfaEn(m - vec2(e, 0), lodF),
                 alfaEn(m + vec2(0, e), lodF) - alfaEn(m - vec2(0, e), lodF));
  }

  // ── la tela (fruncida hacia el bordado: los hilos se jalan)
  vec2 pt = pmm - gFrun * 0.35;
  // paso real de cada tejido (mm): al alejar, el detalle se funde a su promedio
  const float PASOS[10] = float[10](0.6, 0.62, 0.34, 0.16, 0.26, 0.11, 0.42, 0.09, 0.16, 0.14);
  float pasoRef = PASOS[clamp(uTejido, 0, 9)];
  // filtrado analítico: el hilo de la tela se funde a su promedio antes de
  // bajar de ~3 px en pantalla (sin moiré ni código de barras a zoom 1)
  // el punto (piqué, jersey) tiene armónicos finos (piernas del bucle):
  // se funde antes, con ≥ ~8 px por columna
  float detT = uTejido <= 1
    ? 1.0 - smoothstep(0.06 * pasoRef, 0.17 * pasoRef, pxVis)   // punto: fuera antes de 6 px por columna
    : 1.0 - smoothstep(0.1 * pasoRef, 0.35 * pasoRef, pxVis);
  float d = max(pxMm * 0.5, 0.004);
  Tela t0 = tela(pt, detT);
  float hx = tela(pt + vec2(d, 0.0), detT).h;
  float hy = tela(pt + vec2(0.0, d), detT).h;
  float frun = 0.12 * aFrun * (1.0 - aFrun) * 4.0;
  vec3 nT = normalize(vec3(-(hx - t0.h) / d - gFrun.x * 0.05, -(hy - t0.h) / d - gFrun.y * 0.05, 1.0));
  float hTela = t0.h + frun;

  // ── el hilo de bordado
  float hEmb = 0.0;
  vec3 nE = vec3(0.0, 0.0, 1.0);
  vec3 TE = vec3(1.0, 0.0, 0.0);
  float aoE = 1.0;
  float crestaE = 1.0;
  // la fase y su derivada, fuera de toda rama (fwidth exige flujo uniforme)
  float faseG = uHayMapa == 1 ? faseEn(m) : 0.0;
  float fwFase = fwidth(faseG);
  float tipo = floor(dato.b + 0.5);
  if (cob > 0.0) {
    vec2 ta = normalize(dato.rg + 1e-5);
    vec2 na = vec2(-ta.y, ta.x);
    float pasoE = tipo < 1.5 ? 0.22 : GROSOR_HILO;
    float detE = 1.0 - smoothstep(0.12 * pasoE, 0.4 * pasoE, pxVis);
    float a = altEmb(m);
    float e = 1.0;
    vec2 gA = vec2(altEmb(m + vec2(e, 0)) - altEmb(m - vec2(e, 0)),
                   altEmb(m + vec2(0, e)) - altEmb(m - vec2(0, e))) / (2.0 * e * uMmPorPx);
    // satín: fase continua integrada en el CPU a lo largo de la columna
    float faseAqui = tipo < 1.5 ? faseReg(m, dato.a) : 0.0;
    Pnt P = puntada(pmm, ta, tipo, dato.a, faseAqui);
    // donde los hilos se aprietan más que el píxel, se funden (sin vetas de moiré)
    if (tipo < 1.5) detE *= 1.0 - smoothstep(0.12, 0.35, fwFase);
    // cada puntada con su tono, ángulo y tensión
    float hp = P.tono;
    float giro = (hash11(hp * 91.7) - 0.5) * 0.12;
    vec2 tj = vec2(ta.x * cos(giro) - ta.y * sin(giro), ta.x * sin(giro) + ta.y * cos(giro));
    vec2 gMicro = na * P.dperf * (0.8 + 0.4 * hash11(hp * 13.3));
    float micro = P.micro, aguja = P.aguja, tor = P.tor, fib = P.fib;
    // de lejos, el brillo es el promedio de crestas y valles: nunca vidrio
    crestaE = mix(0.3, micro * micro, detE);
    float relieve = tipo > 2.5 ? 0.45 : (tipo > 1.5 ? 0.3 : 1.0);
    hEmb = (0.1 + a * RELIEVE * relieve) + 0.09 * micro * detE + 0.012 * tor * detE;
    gMicro *= 0.9 * detE;
    vec2 g = gA * RELIEVE * relieve * (tipo < 1.5 ? 0.18 : 0.25) + gMicro * (tipo > 1.5 ? 0.6 : 1.0);
    nE = normalize(vec3(-g, 1.0));
    TE = normalize(vec3(tj, 0.0));
    TE = normalize(TE - nE * dot(TE, nE));
    // mismo hilo, mismo tono medio: el relleno no se aclara frente al satín
    aoE = mix(tipo > 1.5 ? 0.7 : 0.62, 1.0, micro) * mix(0.9, 1.0, aguja) * (0.92 + 0.08 * fib);
    // los hilos van sobre la tela: aseguramos que no se hunda en ella
    hEmb = max(hEmb, hTela + 0.05);
    hilo *= (0.94 + 0.12 * fib * detE + 0.05 * (tor - 0.5) * detE) * (1.0 + 0.1 * (P.tono - 0.5) * detE);
  }

  // ── sombra proyectada y oclusión de contacto
  float hAqui = mix(hTela, hEmb, cob);
  float sombra = 1.0;
  if (uHayMapa == 1) {
    vec2 l2 = normalize(L.xy + 1e-5);
    float tanE = L.z / max(length(L.xy), 1e-3);
    float alcance = clamp(RELIEVE * 1.2 / max(tanE, 0.05), 0.3, 6.0);
    float occl = 0.0;
    for (int k = 1; k <= 12; k++) {
      float s = alcance * float(k) / 12.0;
      vec2 mm = m + l2 * (s / uMmPorPx);
      vec4 cc = textureLod(uColor, mm / uMapa, 0.0);
      float hs = distOrilla(mm) > 0.0 ? 0.1 + altEmb(mm) * RELIEVE : 0.0;
      float rayo = hAqui + s * tanE;
      occl = max(occl, smoothstep(0.0, 0.3, hs - rayo) * (1.0 - 0.5 * float(k) / 12.0));
    }
    sombra = 1.0 - 0.85 * occl;
  }
  float aoCont = 1.0 - 0.45 * smoothstep(0.0, 0.8, aCont) * (1.0 - cob);

  // ── luz de la tela: difuso con wrap + sheen (Charlie) + brillo de hilo
  float wrap = 0.35;
  float difT = max(0.0, (dot(nT, L) + wrap) / (1.0 + wrap));
  float r = 0.45;
  float sinH = sqrt(max(0.0, 1.0 - dot(nT, H) * dot(nT, H)));
  float charlie = (2.0 + 1.0 / r) * pow(sinH, 1.0 / r) / (2.0 * PI);
  float vis = 1.0 / (4.0 * (max(dot(nT, L), 0.0) + max(dot(nT, V), 0.0) - max(dot(nT, L), 0.0) * max(dot(nT, V), 0.0)) + 1e-3);
  vec3 sheen = sqrt(t0.alb) * charlie * vis * max(dot(nT, L), 0.0) * 0.5;
  vec3 TT = normalize(vec3(t0.tan, 0.0));
  TT = normalize(TT - nT * dot(TT, nT));
  float hiloT = kk(TT, H, 40.0) * t0.brillo * max(dot(nT, L), 0.0);
  vec3 telaCol = t0.alb * (0.28 + 1.0 * difT * sombra) * t0.ao * aoCont
               + (sheen + hiloT * mix(vec3(1.0), t0.alb, 0.4)) * sombra * t0.ao;
  // malla: el agujero deja ver el forro oscuro de la gorra
  telaCol = mix(telaCol, uTela * 0.06 * (0.4 + 0.6 * sombra), t0.hueco);

  // ── luz del hilo: Kajiya-Kay doble lóbulo
  vec3 col = telaCol;
  if (cob > 0.0) {
    float nl = max(dot(nE, L), 0.0);
    float difE = (dot(nE, L) + 0.25) / 1.25;
    vec3 T1 = normalize(TE + nE * 0.08);
    vec3 T2 = normalize(TE - nE * 0.12);
    // brillo POR HILO: brillan las crestas, los valles entre hilos se apagan
    float cresta = crestaE;
    // poliéster: sheen anisotrópico ANCHO y suave; el lóbulo nítido, apenas
    // el tatami es una sola dirección en todo el bloque: su sheen ancho se
    // suma parejo y lo deslava; va a la mitad
    float fSheen = tipo > 1.5 ? 0.45 : 1.0;
    float s1 = kk(T1, H, 60.0) * 0.08 * cresta * fSheen;
    float s2 = kk(T2, H, 10.0) * 0.12 * cresta * fSheen;
    // el poliéster refleja blanco, pero algo teñido por su propio color
    vec3 espec = (s1 * mix(vec3(1.0), sqrt(hilo), 0.35) + s2 * sqrt(hilo)) * smoothstep(0.0, 0.25, nl);
    vec3 hiloCol = (hilo * (0.36 + 0.85 * max(difE, 0.0) * sombra) * aoE + espec * sombra * aoE) * sombraCostura;
    col = mix(telaCol, hiloCol, cob);
  }

  col = tonemap(col * 1.05);
  // grano de foto, mínimo, para que no se vea sintético
  col += (hash12(sp + fract(uMmPorPx * 13.1)) - 0.5) / 255.0;
  salida = vec4(aSrgb(clamp(col, 0.0, 1.0)), 1.0);
}`;
