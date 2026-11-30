/* «ASÍ LO HICE» · la corrida REAL de una foto, paso por paso (parte pura).
 *
 * Traduce el `LogotipoPreparado` (y las etapas que avisó el pipeline) a una
 * lista de pasos que la pantalla puede recorrer: cada paso trae su línea de
 * mostrador construida con datos de ESTA corrida y la imagen que de verdad
 * produjo el pipeline. Si un paso no produce imagen hoy, sale con
 * `vista.tipo === "sin-imagen"` y su motivo: no se inventa una imagen.
 *
 * Los puntos del «recorte por puntos» son los vértices del SVG final
 * (`post-proceso.ts` lo escribe con `M`/`L`/`C`/`Z` absolutos en mm): son los
 * mismos puntos que van a la máquina, no una animación de adorno. Entre punto
 * y punto se dibuja la CURVA REAL del path (`C`/`Q`/`A`), no una recta: una
 * recta entre dos vértices de una curva se mete dentro del borde. */

import type { CajaNormalizada } from "@/lib/vector/pipeline-logotipo";
import type { LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import type { EtapaAutomatica } from "./automatico/tipos";

export type Punto = { x: number; y: number };

/** Un tramo del contorno, en coordenadas absolutas del SVG: el comando tal
 *  cual (`L`, `C`, `Q`, `A`) para dibujar la CURVA REAL, su punto final (el
 *  vértice) y sus puntos de control (vacío en rectas y arcos). */
export type Tramo = { d: string; fin: Punto; control: Punto[] };

/** Un contorno: dónde empieza (`M`), sus tramos y si se cierra (`Z`). */
export type ContornoTrazado = { inicio: Punto; tramos: Tramo[]; cerrado: boolean };

export type SvgEnPuntos = {
  ancho: number;
  alto: number;
  capas: {
    hex: string;
    d: string;
    /** Los vértices (inicio + fin de cada tramo), por contorno. */
    contornos: Punto[][];
    /** Los mismos contornos con sus curvas, para dibujarlos tramo a tramo. */
    trazos: ContornoTrazado[];
  }[];
  totalPuntos: number;
  totalContornos: number;
};

export type VistaDelPaso =
  | { tipo: "imagen"; src: string; damero?: boolean; tela?: boolean }
  | {
      tipo: "caja";
      src: string;
      caja: CajaNormalizada;
      confianzaPct: number | null;
      fuente: string;
    }
  | { tipo: "contorno"; svg: SvgEnPuntos }
  | { tipo: "puntos"; svg: SvgEnPuntos }
  | { tipo: "comparar"; antes: string; despues: string | null; rotulo: string }
  | { tipo: "sin-imagen"; motivo: string };

export type PasoDeLaCorrida = {
  id: string;
  /** La palabra corta de la tira. */
  corto: string;
  /** La línea de mostrador, con los datos de esta corrida. */
  linea: string;
  vista: VistaDelPaso;
  /** Para Diseño: lo que el pipeline dejó escrito, cuando lo hay. */
  nota?: string;
};

const num = (n: number) => n.toLocaleString("es-MX");

const f = (n: number) => +n.toFixed(3);

/** Lee el `d` de un path a contornos con tramos ABSOLUTOS: M/L/H/V/C/S/Q/T/A/Z,
 *  mayúsculas y minúsculas. Los atajos (`H`, `V`, `S`, `T`) se escriben como
 *  `L`, `C` y `Q` con su control reflejado, para que cada tramo se pueda
 *  dibujar solo. */
export function contornosDelPath(d: string): ContornoTrazado[] {
  const fichas = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: ContornoTrazado[] = [];
  let actual: ContornoTrazado | null = null;
  let x = 0;
  let y = 0;
  let ultimoControl: Punto | null = null;
  let ultimoCmd = "";
  let i = 0;
  const num = () => Number(fichas[i++]);
  const hayNumero = () => i < fichas.length && !/^[a-zA-Z]$/.test(fichas[i]!);
  const abrir = () => {
    if (!actual) {
      actual = { inicio: { x, y }, tramos: [], cerrado: false };
      out.push(actual);
    }
    return actual;
  };
  let cmd = "";
  while (i < fichas.length) {
    if (/^[a-zA-Z]$/.test(fichas[i]!)) cmd = fichas[i++]!;
    else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (C === "Z") {
      if (actual) {
        actual.cerrado = true;
        x = actual.inicio.x;
        y = actual.inicio.y;
      }
      actual = null;
      ultimoControl = null;
      ultimoCmd = "Z";
      cmd = "";
      continue;
    }
    if (!hayNumero()) {
      cmd = "";
      continue;
    }
    if (C === "M") {
      x = ox + num();
      y = oy + num();
      actual = { inicio: { x, y }, tramos: [], cerrado: false };
      out.push(actual);
      cmd = rel ? "l" : "L"; // pares que siguen a un M son rectas
      ultimoControl = null;
      ultimoCmd = "M";
      continue;
    }
    const c = abrir();
    if (C === "L" || C === "H" || C === "V") {
      const nx = C === "V" ? x : ox + num();
      const ny = C === "H" ? y : oy + num();
      x = nx;
      y = ny;
      c.tramos.push({ d: `L${f(x)} ${f(y)}`, fin: { x, y }, control: [] });
      ultimoControl = null;
    } else if (C === "C" || C === "S") {
      let c1: Punto;
      if (C === "C") c1 = { x: ox + num(), y: oy + num() };
      else
        c1 =
          ultimoControl && (ultimoCmd === "C" || ultimoCmd === "S")
            ? { x: 2 * x - ultimoControl.x, y: 2 * y - ultimoControl.y }
            : { x, y };
      const c2 = { x: ox + num(), y: oy + num() };
      x = ox + num();
      y = oy + num();
      c.tramos.push({
        d: `C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(x)} ${f(y)}`,
        fin: { x, y },
        control: [c1, c2],
      });
      ultimoControl = c2;
    } else if (C === "Q" || C === "T") {
      const q: Punto =
        C === "Q"
          ? { x: ox + num(), y: oy + num() }
          : ultimoControl && (ultimoCmd === "Q" || ultimoCmd === "T")
            ? { x: 2 * x - ultimoControl.x, y: 2 * y - ultimoControl.y }
            : { x, y };
      x = ox + num();
      y = oy + num();
      c.tramos.push({ d: `Q${f(q.x)} ${f(q.y)} ${f(x)} ${f(y)}`, fin: { x, y }, control: [q] });
      ultimoControl = q;
    } else if (C === "A") {
      const rx = num();
      const ry = num();
      const giro = num();
      const grande = num();
      const barrido = num();
      x = ox + num();
      y = oy + num();
      c.tramos.push({
        d: `A${f(rx)} ${f(ry)} ${f(giro)} ${grande} ${barrido} ${f(x)} ${f(y)}`,
        fin: { x, y },
        control: [],
      });
      ultimoControl = null;
    } else {
      i++; // comando desconocido: se salta su número, no se adivina
      continue;
    }
    ultimoCmd = C;
  }
  return out.filter((t) => t.tramos.length > 0);
}

/** Los vértices de un SVG de `post-proceso.ts`. `null` si no se pudo leer. */
export function svgEnPuntos(svg: string | null): SvgEnPuntos | null {
  if (!svg) return null;
  const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*"/.exec(svg);
  if (!vb) return null;
  const ancho = Number(vb[3]);
  const alto = Number(vb[4]);
  const capas: SvgEnPuntos["capas"] = [];
  let totalPuntos = 0;
  let totalContornos = 0;
  for (const m of svg.matchAll(/<path\b([^>]*)\/?>/g)) {
    const attrs = m[1] ?? "";
    const d = /\sd="([^"]*)"/.exec(attrs)?.[1];
    if (!d) continue;
    const hex = /\sfill="([^"]*)"/.exec(attrs)?.[1] ?? "currentColor";
    const trazos = contornosDelPath(d);
    const contornos = trazos.map((t) => [t.inicio, ...t.tramos.map((r) => r.fin)]);
    for (const c of contornos) totalPuntos += c.length;
    totalContornos += contornos.length;
    capas.push({ hex, d, contornos, trazos });
  }
  if (!capas.length || !(ancho > 0) || !(alto > 0)) return null;
  return { ancho, alto, capas, totalPuntos, totalContornos };
}

const imagenDe = (etapas: EtapaAutomatica[], id: EtapaAutomatica["id"]) =>
  etapas.find((e) => e.id === id)?.imagen ?? null;

/** La corrida de esta foto, paso por paso. Nada se rellena: lo que no hubo
 *  sale como paso sin imagen y dice por qué. */
export function corridaDelLogotipo(
  l: LogotipoPreparado,
  etapas: EtapaAutomatica[],
): PasoDeLaCorrida[] {
  const pa = l.preAnalisis;
  const dx = pa.diagnostico;
  const pasos: PasoDeLaCorrida[] = [];
  const svgVivo = svgEnPuntos(l.svg);
  const sinVector =
    l.motivoSinVector ?? "El trazo no salió: el logotipo va a Diseño marcado sin vectorizar.";

  pasos.push({
    id: "llego",
    corto: "Tu foto",
    linea: `Así llegó tu foto: ${num(dx.anchoPx)} × ${num(dx.altoPx)} px.`,
    vista: { tipo: "imagen", src: l.imagenes.original },
    nota: pa.resumen,
  });

  const caja = etapas.find((e) => e.id === "identificar")?.caja ?? null;
  const pct =
    l.deteccion.score != null
      ? Math.round(l.deteccion.score * 100)
      : Math.round(pa.confianza * 100);
  const fuente =
    l.deteccion.score != null ? "seguridad de la red" : "seguridad de la foto (método clásico)";
  pasos.push({
    id: "encontrar",
    corto: "Encontrar",
    linea: caja
      ? `Encontré tu logotipo con ${pct} % de seguridad.`
      : "Tu imagen ya venía recortada: toda es el logotipo.",
    vista: caja
      ? { tipo: "caja", src: l.imagenes.original, caja, confianzaPct: pct, fuente }
      : { tipo: "imagen", src: l.imagenes.original },
    nota: l.deteccion.resumen,
  });

  const giro = dx.giroGrados;
  const enderezo = pa.aplicado && giro != null && Math.abs(giro) >= 0.5;
  pasos.push({
    id: "enderezar",
    corto: enderezo ? "Enderezar" : "Recortar",
    linea: enderezo
      ? `Enderecé la foto ${Math.abs(Math.round(giro))}° y la recorté.`
      : pa.aplicado
        ? `Recorté la foto a ${num(pa.imagen.width)} × ${num(pa.imagen.height)} px.`
        : "Ya venía recortada: no la toqué.",
    vista: { tipo: "imagen", src: l.imagenes.recorte },
    ...(pa.hecho.length ? { nota: pa.hecho.map((h) => h.que).join(" · ") } : {}),
  });

  pasos.push({
    id: "bordes",
    corto: "Orillas",
    linea: "Busqué dónde termina el logotipo y empieza el fondo.",
    vista: {
      tipo: "sin-imagen",
      motivo: "El mapa de orillas se calcula, pero hoy el sistema no guarda su imagen.",
    },
  });

  const sinFondo = imagenDe(etapas, "quitar-fondo");
  pasos.push({
    id: "fondo",
    corto: "Quitar fondo",
    linea: etapas.find((e) => e.id === "quitar-fondo")?.que || "Quité el fondo.",
    vista: sinFondo
      ? { tipo: "imagen", src: sinFondo, damero: true }
      : { tipo: "sin-imagen", motivo: "Esta etapa no dejó imagen en esta corrida." },
  });

  pasos.push({
    id: "centrar",
    corto: "Centrar",
    linea: l.alContorno
      ? `Lo centré con ${l.alContorno.margenPx} px de margen parejo.`
      : "No quedó tinta que centrar.",
    vista: l.imagenes.final
      ? { tipo: "imagen", src: l.imagenes.final, damero: true }
      : { tipo: "sin-imagen", motivo: "No quedó un recorte que enseñar." },
  });

  pasos.push({
    id: "contorno",
    corto: "Contorno",
    linea: svgVivo
      ? `Dibujé ${num(svgVivo.totalContornos)} ${svgVivo.totalContornos === 1 ? "contorno" : "contornos"}.`
      : "No se pudo dibujar el contorno.",
    vista: svgVivo ? { tipo: "contorno", svg: svgVivo } : { tipo: "sin-imagen", motivo: sinVector },
  });

  pasos.push({
    id: "puntos",
    corto: "Puntos",
    linea: svgVivo
      ? `Lo recorté con ${num(svgVivo.totalPuntos)} puntos.`
      : "Sin contorno no hay puntos.",
    vista: svgVivo ? { tipo: "puntos", svg: svgVivo } : { tipo: "sin-imagen", motivo: sinVector },
  });

  const colores = l.compilado?.resultado?.capas.length ?? 0;
  pasos.push({
    id: "colores",
    corto: "Colores",
    linea: l.svgUrl
      ? `Encontré ${colores} ${colores === 1 ? "color" : "colores"}.`
      : "Sin vector no hay colores contados.",
    vista: l.svgUrl
      ? { tipo: "imagen", src: l.svgUrl, damero: true }
      : { tipo: "sin-imagen", motivo: sinVector },
    ...(l.svgUrl && !l.vectorOfrecible
      ? { nota: "Este trazo no pasó la revisión de fidelidad: Diseño lo revisa antes de bordar." }
      : {}),
  });

  pasos.push({
    id: "bordar",
    corto: "Bordado",
    linea: l.imagenes.conPuntada
      ? "Así se vería bordado (vista aproximada)."
      : "La vista bordada no se pudo preparar.",
    vista: l.imagenes.conPuntada
      ? { tipo: "imagen", src: l.imagenes.conPuntada, tela: true }
      : { tipo: "sin-imagen", motivo: "La textura de puntada falló en esta corrida." },
  });

  /* El «después» es el ARTE LIMPIO en raster, no el vector: el trazo
   * automático no es el producto (sale con escalones y letras rotas), y el
   * fondo quitado puede comerse blancos internos: va el recorte con fondo. */
  const despues = l.imagenes.recorte ?? l.imagenes.final;
  pasos.push({
    id: "comparar",
    corto: "Antes y después",
    linea: "Compara: mueve la línea entre tu foto y el logotipo listo.",
    vista: {
      tipo: "comparar",
      antes: l.imagenes.recorte,
      despues,
      rotulo: "Recortado",
    },
  });

  return pasos;
}
