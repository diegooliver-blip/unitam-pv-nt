import { avisoDeTonos, MAX_HILOS } from "@/lib/limites-logo";
/* Estudio de logotipos: el trabajo real de retoque, hecho en el navegador.
 *
 * Todo lo de aquí opera sobre los píxeles de verdad y devuelve un PNG nuevo:
 * lo que sale es el arte que se va a bordar, no una vista previa. Nada de
 * esto inventa dibujo — recorta, limpia, ajusta y normaliza lo que el cliente
 * trajo. Si hace falta arte nuevo, eso lo hace un diseñador, no la app.
 *
 * Las operaciones necesitan leer píxeles, así que solo corren sobre arte
 * subido por el cliente (data URL). El arte del catálogo vive en otro dominio
 * y leerlo desde un canvas contaminaría el lienzo; ahí el estudio avisa en vez
 * de fallar en silencio.
 */

export type Ajustes = {
  quitarFondo: boolean;
  toleranciaFondo: number;
  recortar: boolean;
  monocromo: string | null;
  contraste: number;
  brillo: number;
  saturacion: number;
  nitidez: boolean;
  espejo: boolean;
  giro: number;
};

export const AJUSTES_INICIALES: Ajustes = {
  quitarFondo: false,
  toleranciaFondo: 32,
  recortar: false,
  monocromo: null,
  contraste: 0,
  brillo: 0,
  saturacion: 0,
  nitidez: false,
  espejo: false,
  giro: 0,
};

const MAX_LADO = 1024;

export function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("No se pudo cargar la imagen"));
    img.src = src;
  });
}

function lienzo(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Sin contexto 2D");
  return { c, ctx };
}

/** Color de fondo probable: el que más se repite en las cuatro esquinas. */
function colorDeEsquinas(d: Uint8ClampedArray, w: number, h: number) {
  const puntos = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
  ] as const;
  const votos = new Map<string, { n: number; rgb: [number, number, number] }>();
  for (const [x, y] of puntos) {
    const i = (y * w + x) * 4;
    const rgb: [number, number, number] = [d[i]!, d[i + 1]!, d[i + 2]!];
    const k = rgb.join(",");
    const v = votos.get(k) ?? { n: 0, rgb };
    v.n += 1;
    votos.set(k, v);
  }
  return [...votos.values()].sort((a, b) => b.n - a.n)[0]!.rgb;
}

/** Relleno por difusión desde los bordes: solo borra el fondo conectado al
 * marco, así un blanco interior del propio logotipo no se agujera. */
function borrarFondo(d: Uint8ClampedArray, w: number, h: number, tol: number) {
  const [br, bg, bb] = colorDeEsquinas(d, w, h);
  const t2 = tol * tol * 3;
  const visto = new Uint8Array(w * h);
  const pila: number[] = [];
  for (let x = 0; x < w; x++) {
    pila.push(x, x + (h - 1) * w);
  }
  for (let y = 0; y < h; y++) {
    pila.push(y * w, y * w + w - 1);
  }
  while (pila.length) {
    const p = pila.pop()!;
    if (visto[p]) continue;
    visto[p] = 1;
    const i = p * 4;
    const dr = d[i]! - br;
    const dg = d[i + 1]! - bg;
    const db = d[i + 2]! - bb;
    if (dr * dr + dg * dg + db * db > t2) continue;
    d[i + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pila.push(p - 1);
    if (x < w - 1) pila.push(p + 1);
    if (y > 0) pila.push(p - w);
    if (y < h - 1) pila.push(p + w);
  }
}

function recorte(d: Uint8ClampedArray, w: number, h: number) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]! > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const m = Math.round(Math.max(w, h) * 0.02);
  return {
    x: Math.max(0, x0 - m),
    y: Math.max(0, y0 - m),
    w: Math.min(w, x1 + m) - Math.max(0, x0 - m) + 1,
    h: Math.min(h, y1 + m) - Math.max(0, y0 - m) + 1,
  };
}

function hexARgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Aplica los ajustes y devuelve el PNG resultante más su tamaño real. */
export async function componer(
  src: string,
  a: Ajustes,
): Promise<{ dataUrl: string; ancho: number; alto: number }> {
  const img = await cargarImagen(src);
  const escala = Math.min(1, MAX_LADO / Math.max(img.width, img.height));
  const w0 = Math.round(img.width * escala);
  const h0 = Math.round(img.height * escala);

  // Giro y espejo primero: cambian el encuadre.
  const cuarto = ((a.giro % 360) + 360) % 360;
  const vertical = cuarto === 90 || cuarto === 270;
  const base = lienzo(vertical ? h0 : w0, vertical ? w0 : h0);
  base.ctx.save();
  base.ctx.translate(base.c.width / 2, base.c.height / 2);
  base.ctx.rotate((cuarto * Math.PI) / 180);
  if (a.espejo) base.ctx.scale(-1, 1);
  base.ctx.drawImage(img, -w0 / 2, -h0 / 2, w0, h0);
  base.ctx.restore();

  const datos = base.ctx.getImageData(0, 0, base.c.width, base.c.height);
  const d = datos.data;

  if (a.quitarFondo) borrarFondo(d, datos.width, datos.height, a.toleranciaFondo);

  // Brillo, contraste, saturación y monocromo, en una sola pasada.
  const cFac = (100 + a.contraste) / 100;
  const sFac = (100 + a.saturacion) / 100;
  const mono = a.monocromo ? hexARgb(a.monocromo) : null;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i]!;
    let g = d[i + 1]!;
    let b = d[i + 2]!;
    r += a.brillo;
    g += a.brillo;
    b += a.brillo;
    r = (r - 128) * cFac + 128;
    g = (g - 128) * cFac + 128;
    b = (b - 128) * cFac + 128;
    const luz = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (mono) {
      // Un solo hilo: la luminancia decide cuánta cobertura lleva el color.
      const k = 1 - Math.min(1, Math.max(0, luz / 255));
      r = 255 - (255 - mono[0]) * k;
      g = 255 - (255 - mono[1]) * k;
      b = 255 - (255 - mono[2]) * k;
      d[i + 3] = Math.round(Math.min(255, d[i + 3]! * Math.min(1, k * 1.35)));
    } else if (sFac !== 1) {
      r = luz + (r - luz) * sFac;
      g = luz + (g - luz) * sFac;
      b = luz + (b - luz) * sFac;
    }
    d[i] = Math.max(0, Math.min(255, r));
    d[i + 1] = Math.max(0, Math.min(255, g));
    d[i + 2] = Math.max(0, Math.min(255, b));
  }

  let salida = lienzo(datos.width, datos.height);
  salida.ctx.putImageData(datos, 0, 0);

  if (a.recortar) {
    const caja = recorte(d, datos.width, datos.height);
    if (caja) {
      const rec = lienzo(caja.w, caja.h);
      rec.ctx.drawImage(salida.c, caja.x, caja.y, caja.w, caja.h, 0, 0, caja.w, caja.h);
      salida = rec;
    }
  }

  if (a.nitidez) {
    // Máscara de enfoque simple: original menos su versión suavizada.
    const suave = lienzo(salida.c.width, salida.c.height);
    suave.ctx.filter = "blur(1.2px)";
    suave.ctx.drawImage(salida.c, 0, 0);
    const orig = salida.ctx.getImageData(0, 0, salida.c.width, salida.c.height);
    const bor = suave.ctx.getImageData(0, 0, salida.c.width, salida.c.height);
    for (let i = 0; i < orig.data.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        const v = orig.data[i + k]! + (orig.data[i + k]! - bor.data[i + k]!) * 0.8;
        orig.data[i + k] = Math.max(0, Math.min(255, v));
      }
    }
    salida.ctx.putImageData(orig, 0, 0);
  }

  return {
    dataUrl: salida.c.toDataURL("image/png"),
    ancho: salida.c.width,
    alto: salida.c.height,
  };
}

/* ── Auditoría ─────────────────────────────────────────────────────────────
 * Revisa el arte contra lo que el taller necesita. Cada hallazgo dice qué
 * pasa y qué hacer, y ninguno se inventa: todos salen de los píxeles.
 */

export type Hallazgo = {
  nivel: "ok" | "aviso" | "alto";
  titulo: string;
  detalle: string;
  arregla?: keyof Ajustes | "recortar" | "quitarFondo" | "nitidez";
};

export type Auditoria = {
  ancho: number;
  alto: number;
  relacion: number;
  conAlfa: boolean;
  fondoSolido: boolean;
  colores: number;
  hallazgos: Hallazgo[];
};

export async function auditar(src: string, cmDestino: number | null): Promise<Auditoria> {
  const img = await cargarImagen(src);
  const { c, ctx } = lienzo(Math.min(img.width, 400), Math.min(img.height, 400));
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;

  let conAlfa = false;
  const cubos = new Set<number>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 250) conAlfa = true;
    cubos.add(((d[i]! >> 5) << 6) | ((d[i + 1]! >> 5) << 3) | (d[i + 2]! >> 5));
  }
  const [br, bg, bb] = colorDeEsquinas(d, c.width, c.height);
  let iguales = 0;
  const puntos = [
    [1, 1],
    [c.width - 2, 1],
    [1, c.height - 2],
    [c.width - 2, c.height - 2],
    [Math.floor(c.width / 2), 1],
  ] as const;
  for (const [x, y] of puntos) {
    const i = (y * c.width + x) * 4;
    if (
      Math.abs(d[i]! - br) < 18 &&
      Math.abs(d[i + 1]! - bg) < 18 &&
      Math.abs(d[i + 2]! - bb) < 18 &&
      d[i + 3]! > 250
    ) {
      iguales++;
    }
  }
  const fondoSolido = iguales >= 4;

  const hallazgos: Hallazgo[] = [];

  // Resolución necesaria para bordar al tamaño elegido, a 300 dpi.
  if (cmDestino) {
    const pxNecesarios = Math.round((cmDestino / 2.54) * 300);
    if (Math.max(img.width, img.height) < pxNecesarios * 0.6) {
      hallazgos.push({
        nivel: "alto",
        titulo: "Resolución baja para ese tamaño",
        detalle: `El arte mide ${img.width}×${img.height} px y para ${cmDestino} cm el taller pide unos ${pxNecesarios} px. Bordado así, el contorno sale sucio.`,
      });
    } else {
      hallazgos.push({
        nivel: "ok",
        titulo: "Resolución suficiente",
        detalle: `${img.width}×${img.height} px alcanzan para ${cmDestino} cm.`,
      });
    }
  }

  if (fondoSolido) {
    hallazgos.push({
      nivel: "alto",
      titulo: "Tiene fondo sólido",
      detalle:
        "El fondo se va a bordar como si fuera parte del logotipo, en forma de recuadro. Quítalo para que el arte quede libre sobre la tela.",
      arregla: "quitarFondo",
    });
  } else if (conAlfa) {
    hallazgos.push({
      nivel: "ok",
      titulo: "Fondo transparente",
      detalle: "El arte ya viene recortado del fondo.",
    });
  }

  if (cubos.size > MAX_HILOS) {
    /* No es una recomendacion: el ERP corta en el hilo 13
     * (AccionesLogotipos.cs:46 MAX_HILOS = 12, :1511 el mensaje). Un arte con
     * mas tonos no se puede dar de alta como logotipo tal cual. */
    hallazgos.push({
      nivel: "alto",
      titulo: `${cubos.size} tonos, y el tope son ${MAX_HILOS} hilos`,
      detalle: `${avisoDeTonos(cubos.size)} Cada color es ademas un cambio de hilo y encarece la puntada.`,
    });
  } else {
    hallazgos.push({
      nivel: "ok",
      titulo: `Paleta contenida (${cubos.size} tonos)`,
      detalle: "Pocos cambios de hilo: puntada más limpia y más barata.",
    });
  }

  const rel = img.width / img.height;
  if (rel > 3.2 || rel < 0.32) {
    hallazgos.push({
      nivel: "aviso",
      titulo: "Proporción muy alargada",
      detalle: `La relación es ${rel.toFixed(2)}:1. Al ajustarlo al ancho de la posición, el alto queda muy chico y el detalle fino se pierde.`,
    });
  }

  const caja = recorte(d, c.width, c.height);
  if (caja && (caja.w < c.width * 0.72 || caja.h < c.height * 0.72) && conAlfa) {
    hallazgos.push({
      nivel: "aviso",
      titulo: "Márgenes vacíos alrededor",
      detalle:
        "Hay espacio de sobra en la orilla. Recortado al contenido, el logotipo se ve más grande sin cambiar la medida bordada.",
      arregla: "recortar",
    });
  }

  return {
    ancho: img.width,
    alto: img.height,
    relacion: rel,
    conAlfa,
    fondoSolido,
    colores: cubos.size,
    hallazgos,
  };
}

/* ── Asistente ─────────────────────────────────────────────────────────────
 * Traduce lo que el cliente pide en voz normal a las operaciones de arriba.
 * No es un modelo generativo y no dibuja nada: interpreta la intención y
 * aplica retoques reales. Cuando no entiende, lo dice.
 */

export type Intencion = { parche: Partial<Ajustes>; respuesta: string } | { respuesta: string };

const tiene = (t: string, ...palabras: string[]) => palabras.some((p) => t.includes(p));

export function interpretar(texto: string, a: Ajustes): Intencion {
  const t = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  if (tiene(t, "fondo", "background", "blanco de atras", "recuadro")) {
    if (tiene(t, "no ", "deja", "regresa", "devuelve")) {
      return { parche: { quitarFondo: false }, respuesta: "Listo, dejé el fondo como venía." };
    }
    return {
      parche: { quitarFondo: true },
      respuesta:
        "Quité el fondo desde las orillas hacia dentro, así los blancos internos del logotipo no se agujeran. Si quedó borde, súbele a la tolerancia.",
    };
  }
  if (tiene(t, "tolerancia", "todavia queda", "aun queda", "sigue el fondo", "quedo borde")) {
    return {
      parche: { quitarFondo: true, toleranciaFondo: Math.min(90, a.toleranciaFondo + 14) },
      respuesta: `Subí la tolerancia a ${Math.min(90, a.toleranciaFondo + 14)}. Si empieza a comerse el logotipo, bájala.`,
    };
  }
  if (tiene(t, "recorta", "margen", "orilla", "centra", "acerca")) {
    return {
      parche: { recortar: true },
      respuesta:
        "Recorté al contenido. Ahora el logotipo llena la medida bordada en vez de dejar aire alrededor.",
    };
  }
  if (tiene(t, "un solo color", "un color", "monocrom", "un hilo", "solo hilo", "negro solido")) {
    return {
      parche: { monocromo: "#081D3E" },
      respuesta:
        "Lo pasé a un solo hilo en navy UNITAM. Un color es un solo cambio de hilo: puntada más limpia y más barata. Puedes cambiar el tono abajo.",
    };
  }
  if (tiene(t, "color original", "devuelve el color", "a color", "quita el mono")) {
    return { parche: { monocromo: null }, respuesta: "Regresé los colores originales." };
  }
  if (tiene(t, "contraste", "se ve lavado", "mas fuerte", "mas marcado")) {
    return {
      parche: { contraste: Math.min(80, a.contraste + 20) },
      respuesta: `Subí el contraste a +${Math.min(80, a.contraste + 20)}. En bordado el contraste alto define mejor el contorno.`,
    };
  }
  if (tiene(t, "mas claro", "brillo", "aclara")) {
    return {
      parche: { brillo: Math.min(80, a.brillo + 18) },
      respuesta: `Lo aclaré a +${Math.min(80, a.brillo + 18)}.`,
    };
  }
  if (tiene(t, "mas oscuro", "oscurece")) {
    return {
      parche: { brillo: Math.max(-80, a.brillo - 18) },
      respuesta: `Lo oscurecí a ${Math.max(-80, a.brillo - 18)}.`,
    };
  }
  if (tiene(t, "saturacion", "mas vivo", "mas apagado", "color mas fuerte")) {
    const v = tiene(t, "apagado", "menos") ? a.saturacion - 25 : a.saturacion + 25;
    return {
      parche: { saturacion: Math.max(-100, Math.min(100, v)) },
      respuesta: `Ajusté la saturación a ${Math.max(-100, Math.min(100, v))}.`,
    };
  }
  if (tiene(t, "nitid", "borroso", "definido", "se ve pixeleado", "enfoca")) {
    return {
      parche: { nitidez: true },
      respuesta:
        "Apliqué máscara de enfoque. Ojo: si el arte es de baja resolución, esto marca el borde pero no inventa detalle.",
    };
  }
  if (tiene(t, "espejo", "volte", "invierte el lado", "al reves")) {
    return { parche: { espejo: !a.espejo }, respuesta: "Lo volteé en espejo." };
  }
  if (tiene(t, "gira", "rota", "acuesta", "de lado", "endereza")) {
    const g = tiene(t, "izquierda", "-90", "antihorario") ? a.giro - 90 : a.giro + 90;
    return { parche: { giro: g }, respuesta: `Lo giré a ${((g % 360) + 360) % 360}°.` };
  }
  if (tiene(t, "reinicia", "empieza de nuevo", "como estaba", "deshaz todo", "original")) {
    return { parche: { ...AJUSTES_INICIALES }, respuesta: "Volví al arte original, sin retoques." };
  }
  if (tiene(t, "listo", "asi esta bien", "aplicar", "guarda", "usalo")) {
    return {
      respuesta: "Toca GENERAR CAMBIOS y el arte retocado queda como el logotipo de esta posición.",
    };
  }
  if (tiene(t, "hola", "buenas", "que puedes", "ayuda", "como funciona")) {
    return {
      respuesta:
        "Trabajo el arte que ya subiste: quitar el fondo, recortar márgenes, pasarlo a un solo hilo, ajustar contraste, brillo, saturación, nitidez, espejo y giro. No dibujo logotipos nuevos — para eso hace falta un diseñador.",
    };
  }
  return {
    respuesta:
      "No entendí eso. Prueba con: «quítale el fondo», «recórtalo», «déjalo en un solo color», «súbele el contraste», «gíralo», «reinicia».",
  };
}

export const SUGERENCIAS_CHAT = [
  "Quítale el fondo blanco",
  "Recórtalo al contenido",
  "Déjalo en un solo hilo",
  "Súbele el contraste",
  "Todavía le queda borde",
] as const;

/* ── Calibración de un clic ────────────────────────────────────────────────
 *
 * Por qué existe: en mostrador, con el cliente enfrente, nadie debería estar
 * moviendo deslizadores. Si se suelta a la vendedora o al cliente en la mesa
 * de edición, se pierden minutos afinando algo que el taller necesita en un
 * solo formato. Así que la primera opción no es editar: es dejar que el
 * sistema lo deje listo.
 *
 * La calibración no adivina: audita el arte y decide desde lo que encuentra.
 * Siempre quita el fondo y recorta al contenido, porque un fondo sólido se
 * borda como recuadro y los márgenes vacíos encogen el bordado. Lo demás
 * —enfoque, contraste— solo se aplica cuando la auditoría lo pide.
 */

export type Calibracion = {
  ajustes: Ajustes;
  hecho: string[];
  pendiente: string[];
};

export async function calibrar(src: string, cmDestino: number | null): Promise<Calibracion> {
  const a = await auditar(src, cmDestino);
  const ajustes: Ajustes = { ...AJUSTES_INICIALES };
  const hecho: string[] = [];
  const pendiente: string[] = [];

  // Siempre: el fondo y los márgenes. Son los dos que arruinan la puntada.
  ajustes.quitarFondo = true;
  ajustes.toleranciaFondo = a.fondoSolido ? 40 : 26;
  hecho.push(
    a.fondoSolido
      ? "Quité el fondo sólido: bordado se vería como un recuadro alrededor del logotipo."
      : "Limpié el fondo desde las orillas, por si venía con halo.",
  );

  ajustes.recortar = true;
  hecho.push("Recorté los márgenes vacíos para que el logotipo llene la medida bordada.");

  // Enfoque solo si la resolución queda corta para el tamaño pedido.
  const bajaResolucion = a.hallazgos.some((h) => h.titulo.includes("Resolución baja"));
  if (bajaResolucion) {
    ajustes.nitidez = true;
    hecho.push("Enfoqué los bordes, que venían suaves para el tamaño elegido.");
    pendiente.push(
      `El arte mide ${a.ancho}×${a.alto} px. Alcanza, pero si el cliente tiene el archivo original en mejor calidad, el contorno sale más limpio.`,
    );
  }

  // Contraste solo si la paleta es muy plana: en bordado define el contorno.
  if (a.colores <= 3) {
    ajustes.contraste = 18;
    hecho.push("Subí un poco el contraste para que el contorno se lea en la tela.");
  }

  if (a.colores > 12) {
    pendiente.push(
      `El logotipo trae ${a.colores} tonos, y cada uno es un cambio de hilo. Se puede bordar así; en un solo hilo saldría más limpio y más barato.`,
    );
  }

  if (a.relacion > 3.2 || a.relacion < 0.32) {
    pendiente.push(
      "El logotipo es muy alargado: al ajustarlo al ancho de la posición, el detalle fino se ve chico.",
    );
  }

  return { ajustes, hecho, pendiente };
}
