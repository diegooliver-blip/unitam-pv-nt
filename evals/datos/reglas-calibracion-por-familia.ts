import sharp from "sharp";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Partida } from "@/lib/calculo";
import { lineasPorFamilia, replicarBordado } from "@/lib/bordado-para-todas";
import {
  CALIBRACION,
  calibradasSueltas,
  dibujarEnSuFamilia,
  puntoCalibrado,
  tieneVista,
} from "@/lib/calibracion-de-dibujo";
import { posicionDeClave, posicionesMarcadas, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { CENSO } from "@/lib/procedencia";
import { normalizarClase } from "@/lib/erp/familia";

/* APLICAR A TODAS, FAMILIA POR FAMILIA (Diego, 2026-10-15 noche).
 *
 * 1. La gorra no se dibuja con las coordenadas de la camisa.
 * 2. Cada punto calibrado (y su caja) cae sobre la TELA de las fotos sobre las
 *    que se midió: se vuelven a medir aquí, píxel por píxel, contra el fondo.
 * 3. Selección: desde el 2026-10-23 la gorra NO recibe nada de «aplicar a
 *    todas» (Diego, DEFINIDO-POR-DIEGO «Gorra fuera de «aplicar a todas»»,
 *    que sustituye a la regla del 2026-10-15 de darle su frente): su ficha
 *    dice «es gorra» y nunca se le pone bordado a ciegas.
 * Fuente: src/lib/calibracion-de-dibujo.ts. */

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
};

const POLO = "PLCSTPCJ6316C";
const GORRA = "GOCSTP0A2801U";
const prenda = (sku: string) => PRENDAS.find((p) => p.sku === sku)!;

let n = 0;
function partida(
  sku: string,
  con: Record<string, Partida["renglones"][number]["elecciones"][string]> = {},
): Partida {
  const p = prenda(sku);
  const talla = p.tallas[0] ?? "UNI";
  return {
    id: `p${++n}`,
    grupo: `p${n}`,
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    genero: p.genero,
    material: p.material,
    mangaBase: p.manga,
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    llevaBordado: true,
    renglones: [
      {
        sku: `${p.sku}-${talla}`,
        talla,
        cantidad: 2,
        precio: 100,
        manga: "Original",
        recorte: false,
        elecciones: con,
      },
    ],
  } as Partida;
}

const texto = {
  ...ELECCION_INICIAL,
  modo: "texto" as const,
  texto: { ...ELECCION_INICIAL.texto, texto: "UNITAM" },
  generado: true,
};

/* «¿Es tela?» en % de la caja 3:4 de una foto de `public/prendas/`. */
async function telaDe(foto: string) {
  const { data, info } = await sharp(`public/prendas/${foto}.webp`)
    .raw()
    .ensureAlpha()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const fondo = [data[0]!, data[1]!, data[2]!];
  const altoCaja = (W * 4) / 3;
  return (xPct: number, yCaja: number) => {
    const x = Math.round((xPct / 100) * W);
    const y = Math.round((H - altoCaja) / 2 + (yCaja / 100) * altoCaja);
    const i = (y * W + x) * 4;
    const d =
      Math.abs(data[i]! - fondo[0]!) +
      Math.abs(data[i + 1]! - fondo[1]!) +
      Math.abs(data[i + 2]! - fondo[2]!);
    return data[i + 3]! > 30 && d > 40;
  };
}

async function main() {
  /* ── 1. La gorra no usa coordenadas de camisa ── */
  const deCamisa = posicionDeClave("0803M1", GORRA)!;
  const dibujada = dibujarEnSuFamilia(deCamisa, `${GORRA}-UNI`);
  comprobar(
    "gorra 0803M1 (frente lado izq.) no se dibuja en el pecho de la camisa",
    dibujada.xPct !== deCamisa.xPct || dibujada.yPct !== deCamisa.yPct,
    `camisa ${deCamisa.xPct}/${deCamisa.yPct} → gorra ${dibujada.xPct}/${dibujada.yPct}`,
  );
  comprobar("gorra 0803M1 se ve en el frente", vistaDeLaPosicion(dibujada) === "Frente");
  const polo = posicionDeClave("0803O0", POLO);
  comprobar(
    /* 2026-10-26: la polo ya se midió por modelo (lote regiones-playeras-polos-1);
     * su punto ya no es el del mapa de la polo, pero sigue en el frente. */
    "la polo se dibuja en su frente",
    !!polo && vistaDeLaPosicion(dibujarEnSuFamilia(polo, POLO)) === "Frente",
  );
  /* El texto «LADO IZQUERDO» de la gorra (0803EW) no lo resuelve el mapa de
   * la polo; con la calibración sí se dibuja. */
  const elec = { "0803EW": texto };
  const resueltas = new Set(posicionesMarcadas(elec, GORRA).map((p) => p.clave));
  comprobar(
    "gorra 0803EW (texto) se dibuja aunque el mapa de la polo no la conozca",
    resueltas.has("0803EW") || calibradasSueltas(elec, resueltas, GORRA).length === 1,
  );

  /* ── 2. Cada punto cae sobre la tela medida ── */
  for (const [clase, cal] of Object.entries(CALIBRACION)) {
    comprobar(
      `${clase} declarada en procedencia.ts`,
      CENSO.some((d) => d.donde.includes("calibracion-de-dibujo")),
    );
    for (const foto of cal.medidaSobre) {
      const vista = /-espalda$/.test(foto)
        ? "Espalda"
        : /-frente$/.test(foto)
          ? "Frente"
          : /-lado-izq$/.test(foto)
            ? "Lateral izquierdo"
            : /-lado-der$/.test(foto)
              ? "Lateral derecho"
              : null;
      if (!vista) continue;
      const { data, info } = await sharp(`public/prendas/${foto}.webp`)
        .raw()
        .ensureAlpha()
        .toBuffer({ resolveWithObject: true });
      const W = info.width;
      const H = info.height;
      const fondo = [data[0]!, data[1]!, data[2]!];
      /* % de la caja 3:4 → píxel de la foto (object-cover, franja central). */
      const tela = (xPct: number, yCaja: number) => {
        const altoCaja = (W * 4) / 3;
        const x = Math.round((xPct / 100) * W);
        const y = Math.round((H - altoCaja) / 2 + (yCaja / 100) * altoCaja);
        const i = (y * W + x) * 4;
        const d =
          Math.abs(data[i]! - fondo[0]!) +
          Math.abs(data[i + 1]! - fondo[1]!) +
          Math.abs(data[i + 2]! - fondo[2]!);
        return data[i + 3]! > 30 && d > 40;
      };
      for (const [region, base] of Object.entries(cal.regiones)) {
        /* La manga medida en la lateral se comprueba sobre la foto lateral. */
        const p = base.lateral?.vista === vista ? { ...base, ...base.lateral } : base;
        if (p.vista !== vista) continue;
        const m = p.anchoMaxPct / 2;
        /* Centro y las cuatro esquinas de la caja (alto ≈ ancho·0.75 en la caja 3:4). */
        const puntos: [number, number][] = [
          [p.xPct, p.yPct],
          [p.xPct - m, p.yPct - m * 0.5],
          [p.xPct + m, p.yPct - m * 0.5],
          [p.xPct - m, p.yPct + m * 0.5],
          [p.xPct + m, p.yPct + m * 0.5],
        ];
        const fuera = puntos.filter(([x, y]) => !tela(x, y));
        comprobar(
          `${clase} · ${p.zona} (región ${region}) cae sobre la tela de ${foto}`,
          fuera.length === 0,
          fuera.length ? `fuera: ${fuera.map((q) => q.join("/")).join(", ")}` : "",
        );
      }
    }
  }

  /* ── 2b. Playera y polo: el mapa de siempre (medido sobre la polo) cae sobre
   * la tela de 2 polos y 2 playeras. Si no, «playera» necesita su propia
   * calibración. Sólo frente y espalda (las mangas viven en las vistas laterales). */
  for (const sku of ["PLCSTPCJ6316C", "PLCSCTPD0301C", "PLCSCR0A3715U", "PLCCRMLA3710U"]) {
    for (const vista of ["Frente", "Espalda"] as const) {
      const foto = `${sku}-${vista === "Frente" ? "frente" : "espalda"}`;
      const tela = await telaDe(foto);
      const vistas = new Map<string, string>();
      for (const p of posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones) {
        const clave = `${p.linea}${p.sublinea}${p.clave}`;
        const deMapa = posicionDeClave(clave, sku);
        const pos = deMapa ? dibujarEnSuFamilia(deMapa, sku) : null;
        const nombre = `${pos?.nombre} ${pos?.xPct}/${pos?.yPct}`;
        if (!pos || vistaDeLaPosicion(pos) !== vista || vistas.has(nombre)) continue;
        const m = pos.anchoMaxPct / 2;
        const fuera = [
          [pos.xPct, pos.yPct],
          [pos.xPct - m, pos.yPct - m * 0.5],
          [pos.xPct + m, pos.yPct - m * 0.5],
          [pos.xPct - m, pos.yPct + m * 0.5],
          [pos.xPct + m, pos.yPct + m * 0.5],
        ].filter(([x, y]) => !tela(x!, y!));
        vistas.set(nombre, fuera.length ? "fuera" : "ok");
        comprobar(
          `${sku} · ${nombre} (${clave}, región ${p.idRegion}) cae sobre la tela de ${foto}`,
          fuera.length === 0,
          fuera.length ? `fuera: ${fuera.map((q) => q.join("/")).join(", ")}` : "",
        );
      }
    }
  }

  /* ── 2c. REGLA ÚNICA DE MANGAS Y PUÑOS: en todas las familias, si el modelo
   * tiene la foto lateral de ese lado y la manga se midió ahí, va en la
   * lateral; si no, en el frente donde se midió. Ninguna manga o puño queda
   * en una lateral sin medida de frente (modelo sin foto lateral). */
  for (const [clase, cal] of Object.entries(CALIBRACION)) {
    const modelos = PRENDAS.filter((p) => normalizarClase(p.clase) === clase && p.foto);
    let revisadas = 0;
    for (const [region, base] of Object.entries(cal.regiones)) {
      if (!/^(Manga|Puño)/.test(base.zona)) continue;
      comprobar(
        `${clase} · ${base.zona} (región ${region}): su punto base es el frente`,
        base.vista === "Frente",
        base.vista,
      );
      for (const m of modelos) {
        const clave = posicionesDeLaPrenda(m.sku).posiciones.find(
          (x) => x.idRegion === Number(region),
        );
        if (!clave) continue;
        const k = `${clave.linea}${clave.sublinea}${clave.clave}`;
        const pt = puntoCalibrado(k, m.sku);
        const esperada =
          base.lateral && tieneVista(m.sku, base.lateral.vista) ? base.lateral.vista : "Frente";
        if (pt?.vista !== esperada)
          comprobar(
            `${clase} · ${m.sku} · ${base.zona} (${k}) va en ${esperada}`,
            false,
            pt?.vista,
          );
        revisadas += 1;
      }
    }
    if (revisadas)
      comprobar(`${clase}: ${revisadas} manga(s)/puño(s) en su vista por la regla única`, true);
  }
  /* La regla se ve en los dos sentidos: juego quirúrgico con lateral → lateral;
   * filipina sin lateral → frente. */
  const jq = posicionesDeLaPrenda("JQHSCBAB5510C").posiciones.find(
    (x) => x.idRegion === 29 || x.idRegion === 49 || x.idRegion === 164,
  );
  comprobar(
    "hospital: la manga izquierda del juego quirúrgico va en su lateral izquierda",
    !!jq &&
      puntoCalibrado(`${jq.linea}${jq.sublinea}${jq.clave}`, "JQHSCBAB5510C")?.vista ===
        "Lateral izquierdo",
  );
  comprobar("PT_HOSPITA calibrada", !!CALIBRACION.PT_HOSPITA);

  /* ── 3. Selección: la gorra queda fuera de «aplicar a todas» (2026-10-23) ── */
  const origen = partida(POLO, { "0803O0": texto });
  const gorra = partida(GORRA);
  const r = replicarBordado([origen, gorra], origen.id);
  const claves = Object.keys(r.partidas[1]!.renglones[0]!.elecciones);
  comprobar(
    "polo pecho izq. → gorra: no recibe bordado (es gorra)",
    claves.length === 0,
    claves.join(","),
  );
  comprobar(
    "y su ficha dice «es gorra»",
    !!r.partidas[1]!.noAplicado?.some((n) => n.motivo === "es gorra"),
    JSON.stringify(r.partidas[1]!.noAplicado),
  );
  const lineas = lineasPorFamilia(r, (k, sku) => puntoCalibrado(k, sku)?.zona ?? null);
  const lineaGorra = lineas.find((l) => /gorra/i.test(l.familia));
  comprobar(
    "la carga no le pone «Gorra: frente …»",
    !lineaGorra || !/^Frente/.test(lineaGorra.donde),
    lineaGorra ? `${lineaGorra.familia}: ${lineaGorra.donde}` : "sin línea",
  );

  /* Polo pecho izq. → camisa, blusa y bata: cae en el frente calibrado de SU foto. */
  for (const sku of ["CACSML0B5501C", "BLCSML0B5501D", "BAISTC0A3810U"]) {
    const o = partida(POLO, { "0803O0": texto });
    const d = partida(sku);
    const rr = replicarBordado([o, d], o.id);
    const ks = Object.keys(rr.partidas[1]!.renglones[0]!.elecciones);
    const pts = ks.map((k) => puntoCalibrado(k, sku));
    comprobar(
      `polo pecho izq. → ${sku}: punto calibrado en el frente de su foto`,
      ks.length > 0 && pts.every((p) => p?.vista === "Frente"),
      ks.map((k, i) => `${k}→${pts[i]?.zona ?? "sin calibrar"}`).join(","),
    );
  }

  /* Manga → gorra no tiene equivalente: «elige posición», sin bordado puesto. */
  const conManga = partida(POLO, { "0806PS": texto });
  const mangaKey = Object.keys(conManga.renglones[0]!.elecciones)[0]!;
  const fila = posicionDeClave(mangaKey, POLO)?.nombre ?? "";
  if (/Manga/.test(fila)) {
    const gorra2 = partida(GORRA);
    const r2 = replicarBordado([conManga, gorra2], conManga.id);
    const l2 = lineasPorFamilia(r2, (k, sku) => puntoCalibrado(k, sku)?.zona ?? null).find((l) =>
      /gorra/i.test(l.familia),
    );
    comprobar(
      "manga → gorra: es gorra, sin línea «Frente»",
      !!r2.partidas[1]!.noAplicado?.some((n) => n.motivo === "es gorra") &&
        !/^Frente/.test(l2?.donde ?? ""),
      l2?.motivo,
    );
    comprobar(
      "y no se le pone bordado a ciegas",
      Object.keys(r2.partidas[1]!.renglones[0]!.elecciones).length === 0,
    );
  } else {
    /* Busca una clave de manga real de la polo. */
    const manga = posicionesDeLaPrenda(POLO, { soloBordado: true })
      .posiciones.map((p) => `${p.linea}${p.sublinea}${p.clave}`)
      .find((k) => /^Manga/.test(posicionDeClave(k, POLO)?.nombre ?? ""));
    const o = partida(POLO, { [manga!]: texto });
    const r2 = replicarBordado([o, partida(GORRA)], o.id);
    const l2 = lineasPorFamilia(r2, (k, sku) => puntoCalibrado(k, sku)?.zona ?? null).find((l) =>
      /gorra/i.test(l.familia),
    );
    comprobar(
      `manga (${manga}) → gorra: es gorra, sin línea «Frente»`,
      !!r2.partidas[1]!.noAplicado?.some((n) => n.motivo === "es gorra") &&
        !/^Frente/.test(l2?.donde ?? ""),
      l2?.motivo,
    );
    comprobar(
      "y no se le pone bordado a ciegas",
      Object.keys(r2.partidas[1]!.renglones[0]!.elecciones).length === 0,
    );
  }

  /* ── 4. Polo pecho izq. → overol / chamarra / chaleco: la posición que el ERP
   * les da cae en un punto calibrado de SU foto, o queda «elige posición». */
  for (const destino of [
    "OVISMLCA6810C",
    "CHISCAZI6510U",
    "SUCS702J4801U",
    "CLISRG0J6411U",
    "FICB000L2802U",
    "JQHSCBAB5510C",
    "JQCSDCPB5546D",
  ]) {
    const o = partida(POLO, { "0803O0": texto });
    const d = partida(destino);
    const r3 = replicarBordado([o, d], o.id);
    const ks = Object.keys(r3.partidas[1]!.renglones[0]!.elecciones);
    const linea = lineasPorFamilia(r3, (k, sku) => puntoCalibrado(k, sku)?.zona ?? null).find(
      (l) => l.eligePosicion,
    );
    const calibradas = ks.map((k) => puntoCalibrado(k, destino));
    comprobar(
      `polo pecho izq. → ${destino}: calibrada en su foto o «elige posición»`,
      ks.length > 0 ? calibradas.every((p) => p && p.vista === "Frente") : !!linea?.eligePosicion,
      ks.length
        ? ks.map((k, i) => `${k} → ${calibradas[i]?.zona ?? "SIN CALIBRAR"}`).join(", ")
        : "elige posición",
    );
  }

  console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
  process.exit(fallas ? 1 : 0);
}

void main();
