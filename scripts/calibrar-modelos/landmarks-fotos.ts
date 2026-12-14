/* LANDMARKS DE SILUETA · fotos de public/prendas (frente, espalda, lado-der, lado-izq)
 *
 * Corre src/lib/calibracion/silueta-prenda.ts sobre TODAS las fotos calibrables
 * y escribe datos-reales/derivados/fotos-landmarks.json con los puntos en % de
 * la CAJA 3:4 que enseña la pantalla (aCaja34, mismo recorte que rejilla.ts).
 *
 * Cada landmark lleva confianza: «alta» o «baja» con su motivo. Un landmark que
 * no se pudo leer NO se rellena: va null y el motivo queda en `avisos`
 * (placeholder honesto). La confianza baja la ponen reglas geométricas
 * (`juzgar`), nunca un valor inventado.
 *
 * Uso:
 *   npx tsx scripts/calibrar-modelos/landmarks-fotos.ts
 *   npx tsx scripts/calibrar-modelos/landmarks-fotos.ts --hojas <dir>
 * Con --hojas deja hojas de contacto (12 fotos con los puntos encima) por
 * familia y vista para revisarlas a ojo. Van al scratchpad, no al repo.
 */
import { readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
  aCaja34,
  landmarksDeImagen,
  type Landmarks,
  type Punto,
} from "../../src/lib/calibracion/silueta-prenda";
import { cargar } from "./nt/landmarks-siluetas";

const DIR = "public/prendas";
const SALIDA = "datos-reales/derivados/fotos-landmarks.json";
const VISTAS = ["frente", "espalda", "lado-der", "lado-izq"] as const;
type Vista = (typeof VISTAS)[number];

export interface Dato {
  p: Punto | null;
  conf: "alta" | "baja";
  motivo?: string;
  /** El punto existe en la foto pero cae fuera de la caja 3:4 visible (y < 0 o > 100).
   * No baja la confianza: sigue sirviendo de referencia para traducir. */
  fueraDeCaja?: true;
}

export interface FotoLandmarks {
  modelo: string;
  familia: string;
  vista: Vista;
  forma: Landmarks["forma"];
  /** Landmarks en % de la caja 3:4, lados DE LA IMAGEN. */
  eje: number;
  cuelloArriba: Dato;
  cuelloAbajo: Dato;
  hombroImgIzq: Dato;
  hombroImgDer: Dato;
  axilaImgIzq: Dato;
  axilaImgDer: Dato;
  bastillaCentro: Dato;
  puntaMangaImgIzq: Dato;
  puntaMangaImgDer: Dato;
  anchoTorsoAxilas: number | null;
  /** Cuello arriba y los dos hombros en confianza alta (frente/espalda). */
  confiable: boolean;
  /** Además las dos axilas en alta. */
  axilasConfiables: boolean;
  avisos: string[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;

function enCaja(p: Punto | null | undefined, W: number, H: number): Punto | null {
  if (!p) return null;
  const q = aCaja34(p, W, H);
  return { x: r1(q.x), y: r1(q.y) };
}

function dato(p: Punto | null, motivoNulo: string): Dato {
  if (!p) return { p: null, conf: "baja", motivo: motivoNulo };
  if (p.y < 0 || p.y > 100) return { p, conf: "alta", fueraDeCaja: true };
  return { p, conf: "alta" };
}

function bajar(d: Dato, motivo: string) {
  if (!d.p) return;
  d.conf = "baja";
  d.motivo = d.motivo ? d.motivo + "; " + motivo : motivo;
}

/** Reglas geométricas para marcar confianza baja. Medidas en % de la caja. */
export function juzgar(f: FotoLandmarks, L: Landmarks) {
  const lateral = f.vista === "lado-der" || f.vista === "lado-izq";
  if (L.forma === "no-leida" || L.forma === "no-es-torso") {
    for (const d of todos(f)) bajar(d, `silueta ${L.forma}`);
  }
  if (L.forma === "torso-sin-hueco-de-manga") {
    bajar(f.axilaImgIzq, "sin hueco entre manga y torso: axila = punto más angosto del costado");
    bajar(f.axilaImgDer, "sin hueco entre manga y torso: axila = punto más angosto del costado");
  }
  // Prenda cortada por el borde de la foto: la silueta toca los lados.
  if (L.caja.x0 < 0.5 || L.caja.x1 > 99.5) {
    for (const d of [f.hombroImgIzq, f.hombroImgDer, f.puntaMangaImgIzq, f.puntaMangaImgDer])
      bajar(d, "la prenda toca el borde lateral de la foto");
  }
  if (L.caja.y0 < 0.5)
    bajar(f.cuelloArriba, "la prenda toca el borde de arriba de la foto: cuello cortado");
  if (L.caja.y1 > 99.5)
    bajar(f.bastillaCentro, "la prenda toca el borde de abajo de la foto: bastilla cortada");
  // Cuello a media prenda (2026-12-14): en una prenda blanca sobre fondo blanco la silueta se
  // rompe y el «cuello» sale donde empieza a verse la tela (PLCSPCPD0902C-espalda: y 64). Ningún
  // cuello de frente o espalda queda abajo del 35 % de la caja.
  if (!lateral && f.cuelloArriba.p && f.cuelloArriba.p.y > 35) {
    for (const d of [f.cuelloArriba, f.cuelloAbajo])
      bajar(d, "cuello leído a media prenda: la silueta no se separa del fondo");
  }
  // Orden vertical: cuello arriba < hombro < axila.
  for (const [h, a] of [
    [f.hombroImgIzq, f.axilaImgIzq],
    [f.hombroImgDer, f.axilaImgDer],
  ] as const) {
    if (h.p && f.cuelloArriba.p && h.p.y < f.cuelloArriba.p.y - 1)
      bajar(h, "hombro por encima del cuello");
    if (h.p && a.p && a.p.y < h.p.y + 2) bajar(a, "axila no queda abajo del hombro");
  }
  if (!lateral) {
    // Simetría de frente/espalda: los dos hombros a la misma altura y distancia
    // parecida del eje. Una diferencia grande delata que uno cayó en la manga.
    const hI = f.hombroImgIzq.p;
    const hD = f.hombroImgDer.p;
    if (hI && hD) {
      const dy = Math.abs(hI.y - hD.y);
      const dI = f.eje - hI.x;
      const dD = hD.x - f.eje;
      if (dI <= 0 || dD <= 0) {
        bajar(f.hombroImgIzq, "hombros del mismo lado del eje");
        bajar(f.hombroImgDer, "hombros del mismo lado del eje");
      } else if (dy > 6 || Math.max(dI, dD) / Math.min(dI, dD) > 1.5) {
        const motivo = `hombros asimétricos (Δy ${r1(dy)} %, distancias al eje ${r1(dI)}/${r1(dD)} %)`;
        bajar(f.hombroImgIzq, motivo);
        bajar(f.hombroImgDer, motivo);
      }
    }
    const aI = f.axilaImgIzq.p;
    const aD = f.axilaImgDer.p;
    if (aI && aD && Math.abs(aI.y - aD.y) > 6) {
      const motivo = `axilas a distinta altura (Δy ${r1(Math.abs(aI.y - aD.y))} %)`;
      bajar(f.axilaImgIzq, motivo);
      bajar(f.axilaImgDer, motivo);
    }
    // Caída de la axila bajo el hombro, en px, contra la distancia entre
    // hombros (px; la caja es 3:4, así que 1 % de x = 0.75 % de y). Medida en
    // las fotos de manga CORTA (axila real a la vista: BA/BL/CA/FI/PL), el 90 %
    // cae entre 0.36 y 0.75. Fuera de [0.3, 0.8] la axila no es la real: o cayó
    // en el quiebre del hombro, o es donde la manga larga caída se despega del
    // costado (más abajo que la axila de verdad: overoles, chamarras).
    if (hI && hD && hD.x > hI.x) {
      const span = (hD.x - hI.x) * 0.75;
      for (const [h, a] of [
        [hI, f.axilaImgIzq],
        [hD, f.axilaImgDer],
      ] as const) {
        if (!a.p) continue;
        const k = (a.p.y - h.y) / span;
        if (k < 0.3) bajar(a, `axila casi a la altura del hombro (caída/hombros ${r1(k)})`);
        else if (k > 0.8)
          bajar(
            a,
            `el hueco abre abajo de la axila real: manga caída pegada al costado (caída/hombros ${r1(k)})`,
          );
      }
    }
    // Axila pegada al eje: la axila queda entre el eje y su hombro, lejos del eje. Más cerca
    // del eje que 0.3 de la distancia del hombro es una costura, bolsa o tapeta leída como hueco
    // (CAEJSLBS6602C: axila en x 47.5 con eje 50 y hombro en 87; 2026-11-18).
    for (const [h, a] of [
      [hI, f.axilaImgIzq],
      [hD, f.axilaImgDer],
    ] as const) {
      if (h && a.p && Math.abs(a.p.x - f.eje) < 0.3 * Math.abs(h.x - f.eje))
        bajar(a, "axila pegada al eje del torso: no es el hueco de la manga");
    }
    // Hombros mucho más abiertos que el torso: cayeron en la punta de la manga
    // (manga dolman/kimono de quirúrgicos). En BA/BL/CA/PL el máximo medido es 1.62.
    // Sólo con las dos axilas en confianza alta: con la axila tapada el «ancho del torso» es
    // donde se despega la manga y la regla bajaba hombros buenos (CAEJSLBS6602C: 2.9× con los
    // hombros en su lugar, x 12.4/87.6; 2026-11-18).
    if (
      hI &&
      hD &&
      L.anchoTorsoAxilas &&
      f.axilaImgIzq.conf === "alta" &&
      f.axilaImgDer.conf === "alta" &&
      (hD.x - hI.x) / L.anchoTorsoAxilas > 1.65
    ) {
      const motivo = `hombros ${r1((hD.x - hI.x) / L.anchoTorsoAxilas)}× el ancho del torso: cayeron hacia la punta de la manga`;
      bajar(f.hombroImgIzq, motivo);
      bajar(f.hombroImgDer, motivo);
    }
    if (f.cuelloArriba.p && Math.abs(f.cuelloArriba.p.x - f.eje) > 6)
      bajar(f.cuelloArriba, "cuello lejos del eje del torso");
  } else {
    // De lado no hay simetría ni dos hombros: el eje no es el centro del torso,
    // y la silueta sólo da una manga. Los puntos de «hombro» y «axila» los saca
    // un detector pensado para frente/espalda: confianza baja por regla.
    for (const d of [f.hombroImgIzq, f.hombroImgDer, f.axilaImgIzq, f.axilaImgDer])
      bajar(d, "vista lateral: el detector de hombro/axila supone frente o espalda");
  }
}

function todos(f: FotoLandmarks): Dato[] {
  return [
    f.cuelloArriba,
    f.cuelloAbajo,
    f.hombroImgIzq,
    f.hombroImgDer,
    f.axilaImgIzq,
    f.axilaImgDer,
    f.bastillaCentro,
    f.puntaMangaImgIzq,
    f.puntaMangaImgDer,
  ];
}

export function aFoto(modelo: string, vista: Vista, L: Landmarks): FotoLandmarks {
  const W = L.ancho;
  const H = L.alto;
  const motivoAvisos = L.avisos.length ? L.avisos.join("; ") : "no leído";
  const f: FotoLandmarks = {
    modelo,
    familia: modelo.slice(0, 2),
    vista,
    forma: L.forma,
    eje: r1(L.eje),
    cuelloArriba: dato(enCaja(L.cuello?.arriba, W, H), motivoAvisos),
    cuelloAbajo: dato(enCaja(L.cuello?.abajo, W, H), motivoAvisos),
    hombroImgIzq: dato(enCaja(L.hombros.imgIzq, W, H), motivoAvisos),
    hombroImgDer: dato(enCaja(L.hombros.imgDer, W, H), motivoAvisos),
    axilaImgIzq: dato(enCaja(L.axilas.imgIzq, W, H), motivoAvisos),
    axilaImgDer: dato(enCaja(L.axilas.imgDer, W, H), motivoAvisos),
    bastillaCentro: dato(enCaja(L.bastilla?.centro, W, H), motivoAvisos),
    puntaMangaImgIzq: dato(enCaja(L.mangas.imgIzq?.punta, W, H), motivoAvisos),
    puntaMangaImgDer: dato(enCaja(L.mangas.imgDer?.punta, W, H), motivoAvisos),
    anchoTorsoAxilas: L.anchoTorsoAxilas,
    confiable: false,
    axilasConfiables: false,
    avisos: L.avisos,
  };
  juzgar(f, L);
  const alta = (d: Dato) => !!d.p && d.conf === "alta";
  if (vista === "lado-der" || vista === "lado-izq") {
    // Hueco declarado: las fotos de lado se encuadran cortando la prenda arriba
    // y abajo, y el detector sólo sabe leer frente/espalda.
    f.confiable = false;
    f.axilasConfiables = false;
    f.avisos = [...f.avisos, "vista lateral: sin detector de referencias de lado (PENDIENTE)"];
  } else {
    f.confiable = [f.cuelloArriba, f.hombroImgIzq, f.hombroImgDer].every(alta);
    f.axilasConfiables = f.confiable && [f.axilaImgIzq, f.axilaImgDer].every(alta);
  }
  return f;
}

/** COHERENCIA ENTRE HERMANOS (2026-11-18). Dos fotos del mismo modelo base (10 primeros
 *  caracteres del SKU: misma prenda en otro color) y la misma vista tienen la misma silueta, así
 *  que sus hombros caen a la misma altura relativa. `rh` = (altura media de hombros − cuello
 *  arriba) / (bastilla − cuello arriba). Si dos hermanos difieren más de 0.08, el que más se aleja
 *  de la mayoría de sus hermanos (o, si son dos, de la mediana de su familia y vista, n ≥ 5)
 *  baja los hombros a confianza baja: el
 *  detector no lo nota foto por foto (PLCCRMLA3710U frente: hombros en la orilla de la manga,
 *  y 31.3, contra 14.8 de PLCCRMLA3741U; mediana PL 0.116). Si la familia tiene menos de 5
 *  fotos medidas no hay con qué decidir y bajan los dos. Devuelve las fotos tocadas. */
export function coherenciaEntreHermanos(fotos: Record<string, FotoLandmarks>): string[] {
  const alta = (d: Dato) => (d.p && d.conf === "alta" ? d.p : null);
  const rh = (f: FotoLandmarks) => {
    const c = alta(f.cuelloArriba);
    const a = alta(f.hombroImgIzq);
    const b = alta(f.hombroImgDer);
    const B = alta(f.bastillaCentro);
    if (!c || !a || !b || !B || !(B.y > c.y)) return null;
    return ((a.y + b.y) / 2 - c.y) / (B.y - c.y);
  };
  const lat = (v: string) => v === "lado-der" || v === "lado-izq";
  const med = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)]!;
  const fam = new Map<string, number[]>();
  const herm = new Map<string, { k: string; r: number }[]>();
  for (const [k, f] of Object.entries(fotos)) {
    if (lat(f.vista)) continue;
    const r = rh(f);
    if (r == null) continue;
    const g = `${f.familia}|${f.vista}`;
    fam.set(g, [...(fam.get(g) ?? []), r]);
    const h = `${f.modelo.slice(0, 10)}|${f.vista}`;
    herm.set(h, [...(herm.get(h) ?? []), { k, r }]);
  }
  const tocadas = new Set<string>();
  for (const [h, xs] of herm) {
    if (xs.length < 2) continue;
    /* Con 3 o más hermanos manda la mayoría (mediana del grupo); con 2, la mediana de la
     * familia y vista. La familia mezcla siluetas (JQ: manga kimono y manga pegada), así que
     * sólo desempata. */
    const g = fam.get(`${h.slice(0, 2)}|${h.split("|")[1]}`) ?? [];
    const m = xs.length >= 3 ? med(xs.map((x) => x.r)) : g.length >= 5 ? med(g) : null;
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) {
        const a = xs[i]!;
        const b = xs[j]!;
        if (Math.abs(a.r - b.r) <= 0.08) continue;
        const malos = m == null ? [a, b] : [Math.abs(a.r - m) > Math.abs(b.r - m) ? a : b];
        for (const x of malos)
          tocadas.add(`${x.k}|${a.k === x.k ? b.k : a.k}|${a.r.toFixed(2)}/${b.r.toFixed(2)}`);
      }
  }
  const salida: string[] = [];
  for (const t of tocadas) {
    const [k, otro, rs] = t.split("|");
    const f = fotos[k!]!;
    const motivo = `hombros incoherentes con su hermano ${otro} (altura relativa ${rs})`;
    bajar(f.hombroImgIzq, motivo);
    bajar(f.hombroImgDer, motivo);
    f.confiable = false;
    f.axilasConfiables = false;
    if (!f.avisos.includes(motivo)) f.avisos = [...f.avisos, motivo];
    salida.push(`${k} ← ${otro} (${rs})`);
  }
  return salida;
}

/* ------------------------------------------------------------- hojas */

async function miniatura(ruta: string, f: FotoLandmarks): Promise<Buffer> {
  const meta = await sharp(ruta).metadata();
  const W = meta.width ?? 1;
  const H = meta.height ?? 1;
  const altoCaja = Math.min(H, Math.round((W * 4) / 3));
  const top = Math.round((H - altoCaja) / 2);
  const w = 240;
  const h = 320;
  const P = (d: Dato, color: string, et: string) => {
    if (!d.p) return "";
    const x = (d.p.x / 100) * w;
    const y = (d.p.y / 100) * h;
    const fill = d.conf === "alta" ? color : "none";
    return `<circle cx="${x}" cy="${y}" r="5" fill="${fill}" stroke="${color}" stroke-width="2"/><text x="${x + 6}" y="${y + 4}" font-size="11" font-family="Arial" font-weight="bold" fill="${color}">${et}</text>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<line x1="${(f.eje / 100) * w}" y1="0" x2="${(f.eje / 100) * w}" y2="${h}" stroke="#0a0" stroke-dasharray="4 3"/>
${P(f.cuelloArriba, "#0a0", "cA")}${P(f.cuelloAbajo, "#0a0", "cB")}
${P(f.hombroImgIzq, "#e00", "H")}${P(f.hombroImgDer, "#e00", "H")}
${P(f.axilaImgIzq, "#00e", "A")}${P(f.axilaImgDer, "#00e", "A")}
${P(f.bastillaCentro, "#e0e", "B")}
${P(f.puntaMangaImgIzq, "#f80", "P")}${P(f.puntaMangaImgDer, "#f80", "P")}
<rect x="0" y="${h - 30}" width="${w}" height="30" fill="#fff" opacity="0.85"/>
<text x="3" y="${h - 18}" font-size="10" font-family="Arial">${f.modelo} ${f.vista}</text>
<text x="3" y="${h - 5}" font-size="10" font-family="Arial" fill="${f.confiable ? "#060" : "#b00"}">${f.forma}${f.confiable ? (f.axilasConfiables ? " · OK+A" : " · OK") : " · baja"}</text>
</svg>`;
  return sharp(ruta)
    .flatten({ background: "#ffffff" })
    .extract({ left: 0, top, width: W, height: altoCaja })
    .resize(w, h)
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toBuffer();
}

async function hoja(items: { ruta: string; f: FotoLandmarks }[], salida: string) {
  const cols = 6;
  const filas = Math.ceil(items.length / cols);
  const tiles = await Promise.all(items.map((it) => miniatura(it.ruta, it.f)));
  await sharp({
    create: { width: cols * 240, height: filas * 320, channels: 3, background: "#ccc" },
  })
    .composite(
      tiles.map((t, i) => ({ input: t, left: (i % cols) * 240, top: Math.floor(i / cols) * 320 })),
    )
    .png()
    .toFile(salida);
}

/* ------------------------------------------------------------- main */

async function main() {
  const args = process.argv.slice(2);
  const iH = args.indexOf("--hojas");
  const dirHojas = iH >= 0 ? args[iH + 1] : null;

  const archivos = readdirSync(DIR)
    .map((f) => /^(.+)-(frente|espalda|lado-der|lado-izq)\.webp$/.exec(f))
    .filter((m): m is RegExpExecArray => !!m)
    .sort((a, b) => a[0].localeCompare(b[0]));

  const fotos: Record<string, FotoLandmarks> = {};
  for (const m of archivos) {
    const L = landmarksDeImagen(await cargar(join(DIR, m[0])), "foto");
    fotos[`${m[1]}-${m[2]}`] = aFoto(m[1], m[2] as Vista, L);
  }

  const incoherentes = coherenciaEntreHermanos(fotos);
  console.log(
    `hombros incoherentes entre hermanos: ${incoherentes.length}`,
    incoherentes.join("; "),
  );

  // Resumen por familia y vista.
  type R = { fotos: number; confiables: number; pct: number; conAxilas: number; pctAxilas: number };
  const resumen: Record<string, Record<string, R>> = {};
  for (const f of Object.values(fotos)) {
    const r = ((resumen[f.familia] ??= {})[f.vista] ??= {
      fotos: 0,
      confiables: 0,
      pct: 0,
      conAxilas: 0,
      pctAxilas: 0,
    });
    r.fotos++;
    if (f.confiable) r.confiables++;
    if (f.axilasConfiables) r.conAxilas++;
  }
  for (const fam of Object.values(resumen))
    for (const r of Object.values(fam)) {
      r.pct = Math.round((r.confiables / r.fotos) * 100);
      r.pctAxilas = Math.round((r.conAxilas / r.fotos) * 100);
    }

  writeFileSync(
    SALIDA,
    JSON.stringify(
      {
        _fuente:
          "Generado por scripts/calibrar-modelos/landmarks-fotos.ts con src/lib/calibracion/silueta-prenda.ts. Coordenadas en % de la CAJA 3:4 que enseña la pantalla (aCaja34); lados DE LA IMAGEN (imgIzq/imgDer). conf «baja» lleva motivo; null = no leído (motivo en el dato). «confiable» = cuello arriba y los dos hombros en alta; «axilasConfiables» = además las dos axilas. fueraDeCaja = el punto existe pero no se ve en la caja. Las vistas laterales son hueco declarado (sin detector de lado).",
        _resumen: resumen,
        fotos,
      },
      null,
      1,
    ),
  );
  for (const [fam, vs] of Object.entries(resumen).sort())
    console.log(
      fam,
      VISTAS.map((v) =>
        vs[v]
          ? `${v} ${vs[v].confiables}/${vs[v].fotos} (${vs[v].pct}%, +axilas ${vs[v].pctAxilas}%)`
          : `${v} -`,
      ).join(" | "),
    );

  if (dirHojas) {
    mkdirSync(dirHojas, { recursive: true });
    const grupos: Record<string, { ruta: string; f: FotoLandmarks }[]> = {};
    for (const m of archivos) {
      const f = fotos[`${m[1]}-${m[2]}`];
      (grupos[`${f.familia}-${f.vista}`] ??= []).push({ ruta: join(DIR, m[0]), f });
    }
    for (const [g, items] of Object.entries(grupos)) {
      // Dos hojas de 12 repartidas por toda la familia.
      const paso = Math.max(1, Math.floor(items.length / 24));
      const muestra = items.filter((_, i) => i % paso === 0).slice(0, 24);
      for (let h = 0; h * 12 < muestra.length; h++)
        await hoja(muestra.slice(h * 12, h * 12 + 12), join(dirHojas, `${g}-${h + 1}.png`));
    }
    console.log(`hojas en ${dirHojas}`);
  }
}

if (process.argv[1] && /landmarks-fotos/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
