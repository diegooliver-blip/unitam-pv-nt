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
 * mismos puntos que van a la máquina, no una animación de adorno. */

import type { CajaNormalizada } from "@/lib/vector/pipeline-logotipo";
import type { LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import type { EtapaAutomatica } from "./automatico/tipos";

export type Punto = { x: number; y: number };

export type SvgEnPuntos = {
  ancho: number;
  alto: number;
  capas: { hex: string; d: string; contornos: Punto[][] }[];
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
    const contornos: Punto[][] = [];
    let actual: Punto[] = [];
    let cmd = "";
    let nums: number[] = [];
    const cerrarCmd = () => {
      if (!cmd) return;
      const C = cmd.toUpperCase();
      if (C === "M" || C === "L") {
        for (let i = 0; i + 1 < nums.length; i += 2) actual.push({ x: nums[i]!, y: nums[i + 1]! });
      } else if (C === "C") {
        for (let i = 0; i + 5 < nums.length; i += 6)
          actual.push({ x: nums[i + 4]!, y: nums[i + 5]! });
      }
      nums = [];
    };
    for (const t of d.match(/[MLCZmlcz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? []) {
      if (/^[MLCZmlcz]$/.test(t)) {
        cerrarCmd();
        if (t === "M" || t === "m") {
          if (actual.length) contornos.push(actual);
          actual = [];
        }
        if (t === "Z" || t === "z") {
          if (actual.length) contornos.push(actual);
          actual = [];
          cmd = "";
          continue;
        }
        cmd = t;
      } else nums.push(Number(t));
    }
    cerrarCmd();
    if (actual.length) contornos.push(actual);
    for (const c of contornos) totalPuntos += c.length;
    totalContornos += contornos.length;
    capas.push({ hex, d, contornos });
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
      ? `Encontré tu logo con ${pct} % de seguridad.`
      : "Tu imagen ya venía recortada: toda es el logo.",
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
    linea: "Busqué dónde termina el logo y empieza el fondo.",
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

  const despues = l.imagenes.vector ?? l.imagenes.final;
  pasos.push({
    id: "comparar",
    corto: "Antes y después",
    linea: "Compara: mueve la línea entre tu foto y el logo listo.",
    vista: {
      tipo: "comparar",
      antes: l.imagenes.recorte,
      despues,
      rotulo: l.imagenes.vector ? "Ya en vectores" : "Sin vectorizar",
    },
  });

  return pasos;
}
