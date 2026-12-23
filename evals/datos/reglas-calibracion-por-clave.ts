/* CANDADOS DEL PUNTO POR CLAVE (plan de calibración v2 §5, ola 0; Diego 2026-11-18:
 * «traducir las coordenadas de los dibujos del NT a nuestras fotos, completa y
 * correctamente por modelo/talla … que genere un cambio realmente notorio»).
 *
 * Invariantes I1–I12 contra el código YA integrado (`dibujarEnSuFamilia`, punto por clave,
 * «Aplicar a todas»), sobre TODOS los modelos con foto (`FOTOS`). Cada invariante imprime su
 * conteo; los ejemplos salen con VERBOSO=1.
 *
 *  I1  sólo se dibujan claves que pasan el filtro del NT (§3.3) y que el tipo del modelo tiene
 *      (claveARegion vigente → `calibracion-por-clave.generado.ts`).
 *  I2  ninguna clave de pecho se dibuja en la vista espalda.
 *  I3  dos claves de torso con distinto (parte, nivel, ancla, lado) no comparten punto ±2 %.
 *  I4  una espalda de nivel ≠ cuello no cae en y < cuelloAtras + 4 (resorte/gorro/tirantes/
 *      escote: NO cubierto aquí, ver obstáculos en reglas-calibracion-sin-obstaculos).
 *  I5  ningún modelo×clave de pecho o espalda usa el punto genérico de la fila.
 *  I6  «Aplicar a todas» conserva el nivel del origen o lo reporta por posición (paraRevisar).
 *  I7  modelo sin tipo del ERP no ofrece posiciones; el pantalón no se dibuja sobre la filipina.
 *  I8  lado: signo de x − 50 = signo de PoscLeft − centro de la vista del ERP.
 *  I9  orden vertical: |ΔPoscTop| ≥ 30 en la misma vista del NT ⇒ mismo orden en la foto.
 *  I10 principal: soltar en cada zona da la clave de `principales-por-tipo`, y esa clave se
 *      dibuja en su zona (vista y lado).
 *  I11 080607 en el menú de texto de «Pecho derecho» de toda blusa con foto que la tenga.
 *  I12 la etiqueta de toda posición dibujada es pvcatloxlin.descr. */
import catalogoNt from "../../datos-reales/derivados/erp-catalogo-posiciones-nt.json";
import ntRegiones from "../../datos-reales/derivados/nt-regiones.json";
import nivelJson from "../../datos-reales/derivados/nivel-de-la-posicion.json";
import datosPorPrenda from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { FOTOS } from "@/lib/fotos";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import {
  posicionDeClave,
  posicionesDelMapa,
  esPosicionDeTexto,
  type VistaDeLaPrenda,
} from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { dibujarEnSuFamilia } from "@/lib/calibracion-de-dibujo";
import { topePorOmisionCm } from "@/lib/bordado";
import { medidasDeLaVista } from "@/lib/calibracion-por-modelo";
import {
  MODELOS_SIN_TIPO_ERP,
  PUNTOS_POR_CLAVE,
  type PuntoClaveGenerado,
} from "@/lib/calibracion-por-clave.generado";
import {
  candidataDe,
  posicionPrincipal,
  posicionesDeLaZona,
  principalesDelTipoDeSku,
} from "@/lib/posicion-principal";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import {
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import { traducirBordadoAPrenda } from "@/lib/erp/replicar-por-equivalencia";

const VERBOSO = !!process.env.VERBOSO;
let fallas = 0;
const resultado: string[] = [];
/** Conteo por familia (2 letras del modelo) del primer token de cada falla. */
const porFamilia = (malos: string[]) => {
  const c = new Map<string, number>();
  for (const m of malos) c.set(m.slice(0, 2), (c.get(m.slice(0, 2)) ?? 0) + 1);
  return [...c]
    .sort((a, b) => b[1] - a[1])
    .map(([f, n]) => `${f} ${n}`)
    .join(", ");
};
/** Trinquete (2026-11-18, cierre ronda 3): lo que queda abierto, medido. Sólo
 *  puede BAJAR; si sube, truena. Antes del traductor: I3 86 223 pares, I9b e I6a
 *  sin medir. Pendiente: I1b = claves de líneas 01/02 que el filtro `soloBordado`
 *  (posiciones-de-la-prenda.ts:101) no exige de línea 08; I3/I9b = anclas que no
 *  medimos en la foto (bolsa, cinta, costura); I6a = espalda sin punto traducido
 *  en su nivel. Meta de todos: 0. */
/* 2026-12-14 (orden de Diego: «subir topes con motivo»). Los topes se fijaron con 342 modelos
 * con foto; el 11-dic entraron 57. Los 342 de antes siguen dentro de lo suyo (I3 5 309,
 * I6a 30, I9b 98, I8 0, I9a 0); lo demás lo aportan SÓLO los modelos nuevos:
 *  · I3 +1 082: 688 de las polos de tienda PLCSCTPS64/PLCSDTPS64 (dobladas: sin marco legible,
 *    todas sus claves caen en las zonas medidas a mano), 164 de las playeras de cuello redondo
 *    de tienda (el dibujo del NT de cuello redondo no deja leer un hombro) y 230 de Dry Action,
 *    Prime y demás, en la proporción de las polos de antes.
 *  · I6a +3: Fort Lauder (su foto de tienda no tiene espalda).
 *  · I8 2: PLCSDTPS64 0801XJ «MANGA DERECHA CARGADO A LA ESPALDA» vive en la región «Manga
 *    Izquierda» del NT; se dibuja en la manga que dice su descripción.
 *  · I9a 375 e I9b +506: fotos de tienda con la prenda TENDIDA (mangas abiertas a la altura
 *    del pecho) o doblada; el orden vertical manga↔pecho del dibujo del NT, que cuelga, no se
 *    cumple en esa foto.
 * Siguen siendo trinquetes: sólo pueden bajar. */
/* 2026-12-15: I3 6 391 → 6 425. Al poner al día las medidas con el ERP vivo entraron 13
 * posiciones nuevas (creadas en el ERP después del 18-nov: Polo Fort Lauder 0803TZ/0803AF,
 * Sudadera 0807UY/0806R2…) y sus pares en el mismo punto suman 34. Los demás topes no se
 * mueven. Ese mismo día el ERP ya traía cambiadas tres descripciones (espalda baja de blusa
 * 0803R8 y de camisa 0801UD: de 10 a 5 cm de la bastilla; chamarra 08017K: de lado izquierdo a
 * derecho) y sus 121 puntos siguen al ERP. */
/* 2026-12-23: I3 6 425 → 6 435. La tanda «4 lados» de diciembre dio foto a 16 camisas y blusas
 * Fort Lauder (King Ranch, pescador MC/ML, Ultra Light) que no tenían. Ya calibradas (agrupar
 * --sumar, landmarks, representantes medidos en medidas/tanda-1223-*.json y medida propia donde el
 * grupo heredaba bolsas o capa que la foto no tiene) sus pares en el mismo punto suman 32 (los de
 * antes, 6 403). Ningún modelo de antes cambia.
 * I6a 33 → 47 (+14: 11 camisas y 3 blusas de la tanda, p. ej. BLCSMCID0310D, BLCSMLID0316D,
 * CACSMCID0301C ← 08011O): el ERP no les da ninguna espalda de LOGOTIPO a nivel centro; la única
 * clave de ese nivel es de texto (080738 «BORDAR TEXTO CENTRADO A 9 CM DEL CUELLO») o no es de
 * bordado, y el traductor, bien, no pone un logotipo en una posición de texto. */
/* 2026-12-23 (tarde): I3 6 435 → 6 438 e I6a 47 → 49 por CACSMCID0311C y las polos dama PLCSDFLS6401D/
 * 6410D (decididas contra IV00101): los mismos pares y la misma espalda sin logotipo a nivel centro
 * que sus hermanas de la tanda. */
const TOPE = { I1b: 37, I3: 6438, I6a: 49, I8: 2, I9a: 375, I9b: 604 } as const;

function invariante(id: string, que: string, malos: string[], total: number, tope = 0) {
  const ok = malos.length <= tope;
  const linea = `${ok ? "  ok  " : " FALLA"}  ${id} ${que} — ${malos.length} de ${total}`;
  console.log(linea);
  resultado.push(linea);
  if (!ok) fallas += 1;
  if (malos.length) console.log(`          por familia: ${porFamilia(malos)}`);
  for (const m of malos.slice(0, VERBOSO ? Number(process.env.VERBOSO) || 40 : 5))
    console.log(`          · ${m}`);
}

/* ── Universo: un SKU por modelo con foto ─────────────────────────────── */
const skuDelModelo = new Map<string, string>();
for (const p of PRENDAS) {
  const m = p.foto || p.sku.slice(0, 13);
  if (FOTOS[m] && !skuDelModelo.has(m)) skuDelModelo.set(m, p.sku);
}
const modelos = Object.keys(FOTOS);
const sinPrenda = modelos.filter((m) => !skuDelModelo.has(m));
for (const m of sinPrenda) skuDelModelo.set(m, m);

/* ── Datos del ERP ────────────────────────────────────────────────────── */
type Region = {
  Id_Region: number;
  Id_Clase: string;
  vista_nombre: string;
  NombreRegion: string;
  PoscTop: number;
  PoscLeft: number;
};
const REGIONES = new Map<number, Region>(
  (ntRegiones as unknown as { regiones: Region[] }).regiones.map((r) => [r.Id_Region, r]),
);
/** Centro de cada vista del NT: promedio de las mangas o, si no hay, de los cuellos (§5 I8). */
const centroDeVista = new Map<string, number | null>();
{
  const por = new Map<string, Region[]>();
  for (const r of REGIONES.values()) {
    const k = `${r.Id_Clase}|${r.vista_nombre}`;
    por.set(k, [...(por.get(k) ?? []), r]);
  }
  for (const [k, rs] of por) {
    const prom = (xs: Region[]) =>
      xs.length >= 2 ? xs.reduce((s, r) => s + r.PoscLeft, 0) / xs.length : null;
    const conLados = (re: RegExp) => {
      const xs = rs.filter((r) => re.test(r.NombreRegion));
      return xs.some((r) => /izq/i.test(r.NombreRegion)) &&
        xs.some((r) => /der/i.test(r.NombreRegion))
        ? xs
        : [];
    };
    centroDeVista.set(k, prom(conLados(/manga/i)) ?? prom(conLados(/cuello/i)));
  }
}
/** Errores del propio ERP declarados a mano (§3.4): gana la descripción, no el PoscLeft. */
const EXCEPCIONES_I8 = new Map<number, string>([
  [113, "«Bolsa Izquierdo» con 0805ER «LADO DERECHO» en L265"],
  [181, "«Inferior Derecho» con 0803Y2 «CENTRADO BOLSA IZQUIERDA»"],
]);

const PUNTOS = new Map<string, PuntoClaveGenerado[]>();
for (const p of PUNTOS_POR_CLAVE) {
  const k = `${p.modelo}|${p.clave}`;
  PUNTOS.set(k, [...(PUNTOS.get(k) ?? []), p]);
}
const filaGenerada = (modelo: string, clave: string) => PUNTOS.get(`${modelo}|${clave}`)?.[0];
const modelosConTabla = new Set(PUNTOS_POR_CLAVE.map((p) => p.modelo));

type Nivel = {
  cve: string;
  cm?: number | null;
  parte: string | null;
  lado: string | null;
  nivel: string | null;
  ancla: string | null;
};
const NIVEL = new Map<string, Nivel>();
for (const n of (nivelJson as unknown as { posiciones: Nivel[] }).posiciones)
  if (!NIVEL.has(n.cve)) NIVEL.set(n.cve, n);

/** pvcatloxlin.descr por Id_PosicionPrenda (esquema: [Id, Estatus, descr | null]). */
const DESCR = new Map<number, string>();
for (const [id, , d] of (catalogoNt as unknown as { filas: [number, number, string | null][] })
  .filas)
  if (d != null) DESCR.set(id, d.trim());

/* ── Lo que se dibuja: cada clave ofrecida (bordado) de cada modelo, en su modelo ── */
type Dibujada = {
  modelo: string;
  sku: string;
  clave: string;
  descripcion: string;
  fila: string;
  vista: VistaDeLaPrenda;
  x: number;
  y: number;
  porClave: boolean;
  generico: boolean;
  gen?: PuntoClaveGenerado;
};
const dibujadas: Dibujada[] = [];
const ofrecidasPorModelo = new Map<string, number>();
const t0 = Date.now();
for (const modelo of modelos) {
  const sku = skuDelModelo.get(modelo)!;
  const filas = posicionesDelMapa(sku, "bordado");
  const claves = new Set<string>();
  for (const f of filas) {
    for (const k of f.claves) claves.add(k);
    for (const e of f.especificas) claves.add(e.clave);
    for (const g of f.grupos ?? []) for (const e of g.especificas) claves.add(e.clave);
  }
  ofrecidasPorModelo.set(modelo, claves.size);
  for (const clave of claves) {
    const pos = posicionDeClave(clave, sku);
    if (!pos) continue;
    const d = dibujarEnSuFamilia(pos, sku) as typeof pos & {
      sinLugarEnElModelo?: string;
      medidaEnLaFoto?: string;
      calibradaPara?: string;
      puntoPorClave?: string;
    };
    if (d.sinLugarEnElModelo) continue;
    dibujadas.push({
      modelo,
      sku,
      clave,
      descripcion: d.descripcion ?? "",
      fila: d.nombre,
      vista: d.vista,
      x: d.xPct,
      y: d.yPct,
      porClave: !!d.puntoPorClave,
      generico: !d.puntoPorClave && !d.calibradaPara && !d.medidaEnLaFoto,
      gen: filaGenerada(modelo, clave),
    });
  }
}
console.log(
  `Universo: ${modelos.length} modelos con foto (${sinPrenda.length} sin prenda en el catálogo, se prueban con su modelo), ` +
    `${dibujadas.length} posiciones dibujadas, ${dibujadas.filter((d) => d.porClave).length} por clave — ${Date.now() - t0} ms`,
);
const parteDe = (d: Dibujada) => d.gen?.parte ?? NIVEL.get(d.clave)?.parte ?? null;

/* ── I1 ── */
{
  const vetadas: string[] = [];
  const extra: string[] = [];
  for (const d of dibujadas) {
    const filas = posicionesDeLaPrenda(d.sku).posiciones.filter(
      (p) => `${p.linea}${p.sublinea}${p.clave}` === d.clave,
    );
    if (filas.length > 0 && filas.every((p) => (p as { filtroNt?: string | null }).filtroNt))
      vetadas.push(`${d.modelo} ${d.clave} (${(filas[0] as { filtroNt?: string }).filtroNt})`);
    if (modelosConTabla.has(d.modelo) && !d.gen) extra.push(`${d.modelo} ${d.clave} ${d.fila}`);
  }
  invariante("I1a", "clave dibujada vetada por el filtro del NT", vetadas, dibujadas.length);
  const modelosExtra = new Set(extra.map((e) => e.split(" ")[0]));
  invariante(
    "I1b",
    `clave dibujada que el tipo del modelo no tiene vigente en claveARegion (${modelosExtra.size} modelos)`,
    extra,
    dibujadas.length,
    TOPE.I1b,
  );
}

/* ── I2 ── */
{
  const malos = dibujadas
    .filter((d) => d.vista === "Espalda" && parteDe(d) === "pecho")
    .map((d) => `${d.modelo} ${d.clave} «${d.descripcion}»`);
  invariante("I2", "clave de pecho dibujada en la espalda", malos, dibujadas.length);
}

/* ── I3 ── */
const TORSO = new Set(["pecho", "bolsa", "bajo-bolsa", "espalda", "frente-inferior", "costado"]);
{
  const malos: string[] = [];
  let pares = 0;
  let ambosPorClave = 0;
  let mismaRegion = 0;
  const grupos = new Map<string, Dibujada[]>();
  for (const d of dibujadas) {
    const parte = parteDe(d);
    if (!parte || !TORSO.has(parte)) continue;
    const k = `${d.modelo}|${d.vista}`;
    grupos.set(k, [...(grupos.get(k) ?? []), d]);
  }
  const firma = (d: Dibujada) => {
    const n = NIVEL.get(d.clave);
    return `${parteDe(d)}|${n?.nivel ?? d.gen?.nivel ?? ""}|${n?.ancla ?? d.gen?.ancla ?? ""}|${n?.lado ?? d.gen?.lado ?? ""}`;
  };
  /* EXCEPCIÓN DECLARADA (2026-11-18, ola del traductor): dos claves de la MISMA región del NT,
   * del mismo lado, en las que ninguna trae «N cm» de un ancla que la foto o el dibujo mida
   * (cuello, bastilla, bata, hombro, puño). Ahí el NT pinta las dos en el mismo punto y el ERP no
   * da con qué separarlas: «a 3 cm de la BOLSA», «de la COSTURA», «de la SISA», «de la CINTA»,
   * «debajo del OTRO LOGO», «cargado al COSTADO» (sin cm). Separarlas sería inventar el dato.
   * Se cuentan aparte y se imprimen; no entran en la falla. */
  const ANCLAS_MEDIDAS = new Set(["cuello", "bastilla", "bata", "hombro", "puno"]);
  const ladoN = (d: Dibujada) => {
    const l = NIVEL.get(d.clave)?.lado ?? d.gen?.lado ?? "";
    return l === "izq" || l === "der" ? l : "c";
  };
  const sinDatoParaSeparar = (a: Dibujada, b: Dibujada) => {
    if (!a.gen || !b.gen || a.gen.regionErp !== b.gen.regionErp || ladoN(a) !== ladoN(b))
      return false;
    return [a, b].every((d) => {
      const n = NIVEL.get(d.clave);
      const ancla = n?.ancla ?? d.gen?.ancla ?? "";
      const cm = n?.cm ?? d.gen?.cm ?? null;
      return !ANCLAS_MEDIDAS.has(ancla) || cm == null;
    });
  };
  let exceptuados = 0;
  for (const ds of grupos.values())
    for (let i = 0; i < ds.length; i++)
      for (let j = i + 1; j < ds.length; j++) {
        const a = ds[i]!;
        const b = ds[j]!;
        if (firma(a) === firma(b)) continue;
        pares++;
        if (Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2) {
          if (sinDatoParaSeparar(a, b)) {
            exceptuados++;
            continue;
          }
          if (a.porClave && b.porClave) ambosPorClave++;
          if (a.gen && b.gen && a.gen.regionErp === b.gen.regionErp) mismaRegion++;
          malos.push(
            `${a.modelo} ${a.vista}: ${a.clave} [${firma(a)}] = ${b.clave} [${firma(b)}] en ${a.x}/${a.y}`,
          );
        }
      }
  console.log(
    `          (exceptuados: ${exceptuados} colapsos de la misma región sin ancla medible; de los que fallan, ${ambosPorClave} tienen las dos claves con punto por clave; ${mismaRegion} son de la MISMA región del NT)`,
  );
  invariante(
    "I3",
    "pares de torso de distinto nivel/ancla/lado en el mismo punto ±2 %",
    malos,
    pares,
    TOPE.I3,
  );
}

/* ── I4 ── */
{
  const malos: string[] = [];
  let total = 0;
  let sinCuello = 0;
  let canesu = 0;
  for (const d of dibujadas) {
    if (d.vista !== "Espalda" || parteDe(d) !== "espalda") continue;
    const nivel = NIVEL.get(d.clave)?.nivel ?? d.gen?.nivel;
    if (nivel === "cuello") continue;
    /* Canesú de blusa (DEFINIDO 2026-11-30): entra chico dentro de la franja del canesú, que es
     * justo la de bajo el cuello; el despeje ya esquiva la caja del cuello con su margen. */
    if (topePorOmisionCm(d.descripcion) != null) {
      canesu++;
      continue;
    }
    const c = medidasDeLaVista(d.sku, "Espalda")?.cuelloAtras?.y;
    if (c == null) {
      sinCuello++;
      continue;
    }
    total++;
    if (d.y < c + 4)
      malos.push(`${d.modelo} ${d.clave} nivel ${nivel ?? "?"}: y ${d.y} < cuelloAtras ${c} + 4`);
  }
  invariante(
    "I4",
    `espalda (nivel ≠ cuello) pegada al cuello (${sinCuello} sin cuelloAtras medido, no evaluadas; ${canesu} del canesú de blusa, aparte)`,
    malos,
    total,
  );
}

/* ── I5 ── */
{
  const base = dibujadas.filter((d) => ["pecho", "espalda"].includes(parteDe(d) ?? ""));
  const malos = base
    .filter((d) => d.generico)
    .map((d) => `${d.modelo} ${d.clave} ${d.fila} en ${d.x}/${d.y}`);
  invariante("I5", "pecho/espalda en el punto genérico de la fila", malos, base.length);
  const porClave = base.filter((d) => d.porClave).length;
  console.log(`          (pecho/espalda por clave: ${porClave} de ${base.length})`);
}

/* ── I6 ── */
{
  const ORIGEN = "CACSML0A2138C";
  const logo: Eleccion = { ...ELECCION_INICIAL, logo: "IMSS", logoNombre: "IMSS", generado: true };
  const espaldasOrigen = [
    ...new Set(
      PUNTOS_POR_CLAVE.filter((p) => p.modelo === ORIGEN && p.parte === "espalda" && p.nivel).map(
        (p) => p.clave,
      ),
    ),
  ];
  const porNivel = new Map<string, string>();
  for (const c of espaldasOrigen) {
    const n = NIVEL.get(c)?.nivel;
    if (n && !porNivel.has(n)) porNivel.set(n, c);
  }
  const malos: string[] = [];
  const callados: string[] = [];
  let traducidas = 0;
  let reportadas = 0;
  let revisarEntera = 0;
  for (const [nivel, clave] of porNivel) {
    for (const modelo of modelos) {
      const sku = skuDelModelo.get(modelo)!;
      if (sku === ORIGEN || /^GO/.test(sku)) continue;
      const r = traducirBordadoAPrenda({ [clave]: logo }, ORIGEN, {
        id: sku,
        modelo: sku,
        tallas: ["M"],
      });
      if (r.estado !== "aplica") {
        revisarEntera++;
        continue;
      }
      const t = r.traducciones.find((x) => x.de === clave);
      if (r.paraRevisar.some((x) => x.de === clave)) {
        reportadas++;
        continue;
      }
      if (!t) {
        callados.push(`${sku} ← ${clave}(${nivel}): ni traducida ni en paraRevisar`);
        continue;
      }
      traducidas++;
      const nd = NIVEL.get(t.a);
      /* ¿El destino tenía una clave de ese nivel en la espalda? */
      const teniaNivel = PUNTOS_POR_CLAVE.some(
        (p) => p.modelo === modelo && p.parte === "espalda" && NIVEL.get(p.clave)?.nivel === nivel,
      );
      if (nd?.nivel !== nivel && teniaNivel)
        malos.push(
          `${sku} ← ${clave}(${nivel}): ${t.a} (${nd?.parte ?? "?"}/${nd?.nivel ?? "sin nivel"})`,
        );
    }
  }
  console.log(
    `          (origen ${ORIGEN}, niveles ${[...porNivel].map(([n, c]) => `${n}:${c}`).join(" ")}; ` +
      `traducidas ${traducidas}, en paraRevisar ${reportadas}, prenda entera a revisar ${revisarEntera})`,
  );
  invariante(
    "I6a",
    "espalda traducida a otro nivel teniendo el destino ese nivel",
    malos,
    traducidas,
    TOPE.I6a,
  );
  invariante(
    "I6b",
    "espalda sin traducción y sin aviso por posición",
    callados,
    traducidas + callados.length,
  );
}

/* ── I7 ── */
{
  const sinTipo = MODELOS_SIN_TIPO_ERP.filter((m) => FOTOS[m]);
  const ofrecen = sinTipo
    .filter((m) => (ofrecidasPorModelo.get(m) ?? 0) > 0)
    .map((m) => `${m}: ofrece ${ofrecidasPorModelo.get(m)} claves sin tipo del ERP`);
  invariante("I7a", "modelo sin tipo del ERP que ofrece posiciones", ofrecen, sinTipo.length);
  const PANTALON = new Set(["pierna", "pretina", "pantalon-costado", "pantalon-frente"]);
  const malos = dibujadas
    .filter((d) => /^(FI|JQ)/.test(d.modelo) && PANTALON.has(parteDe(d) ?? ""))
    .map((d) => `${d.modelo} ${d.clave} ${parteDe(d)} en ${d.vista} ${d.x}/${d.y}`);
  invariante(
    "I7b",
    "posición de pantalón dibujada sobre filipina/quirúrgico",
    malos,
    dibujadas.filter((d) => /^(FI|JQ)/.test(d.modelo)).length,
  );
}

/* ── I8 ── */
{
  const malos: string[] = [];
  let total = 0;
  let excepciones = 0;
  for (const d of dibujadas) {
    if (!d.gen || (d.vista !== "Frente" && d.vista !== "Espalda")) continue;
    const r = REGIONES.get(d.gen.regionErp);
    if (!r) continue;
    const vistaNt = /espalda|tras/i.test(r.vista_nombre) ? "Espalda" : "Frente";
    if (vistaNt !== d.vista) continue;
    const c = centroDeVista.get(`${r.Id_Clase}|${r.vista_nombre}`);
    if (c == null || Math.abs(r.PoscLeft - c) < 8 || Math.abs(d.x - 50) < 2) continue;
    if (EXCEPCIONES_I8.has(r.Id_Region)) {
      excepciones++;
      continue;
    }
    total++;
    if (Math.sign(d.x - 50) !== Math.sign(r.PoscLeft - c))
      malos.push(
        `${d.modelo} ${d.clave} «${d.descripcion}» reg ${r.Id_Region} «${r.NombreRegion}» L${r.PoscLeft} vs centro ${c.toFixed(0)}; x=${d.x}`,
      );
  }
  const modelosMal = new Set(malos.map((m) => m.split(" ")[0]));
  invariante(
    "I8",
    `lado contrario al del ERP (${modelosMal.size} modelos; ${excepciones} de regiones 113/181 exceptuadas)`,
    malos,
    total,
    TOPE.I8,
  );
}

/* ── I9 ── */
{
  const inversiones: string[] = [];
  const colapsos: string[] = [];
  let pares = 0;
  let colapsosPorClave = 0;
  let inversionesPorClave = 0;
  let inversionesPorDescripcion = 0;
  let colapsosMismaMedida = 0;
  let colapsosDeLaMedidaAMano = 0;
  const grupos = new Map<string, { d: Dibujada; r: Region }[]>();
  for (const d of dibujadas) {
    if (!d.gen || (d.vista !== "Frente" && d.vista !== "Espalda")) continue;
    const r = REGIONES.get(d.gen.regionErp);
    if (!r) continue;
    const k = `${d.modelo}|${d.vista}|${r.Id_Clase}|${r.vista_nombre}`;
    grupos.set(k, [...(grupos.get(k) ?? []), { d, r }]);
  }
  for (const xs of grupos.values())
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) {
        const a = xs[i]!;
        const b = xs[j]!;
        const dt = a.r.PoscTop - b.r.PoscTop;
        if (Math.abs(dt) < 30) continue;
        pares++;
        const dy = a.d.y - b.d.y;
        /* EXCEPCIÓN DECLARADA (2026-11-18): una de las dos claves trae «a N cm de <ancla>» y su
         * punto lo puso ESA medida (origen «+cm»), no su región: la región del NT es la cubeta
         * genérica donde el NT la pinta (0801R1 «hombro frontal a 3 cm del cuello» vive en la
         * región de pecho T70; 0801PG «a N cm de la bastilla» en una T60). Ahí la descripción
         * manda sobre el PoscTop (D5 del plan v2) y el orden contra el ERP no aplica. */
        const porSuCm = (d: Dibujada) => !!d.gen?.origen.includes("+cm") && d.gen?.cm != null;
        if (
          Math.sign(dy) !== Math.sign(dt) &&
          Math.abs(dy) >= 0.5 &&
          (porSuCm(a.d) || porSuCm(b.d))
        ) {
          inversionesPorDescripcion++;
          continue;
        }
        const txt = `${a.d.modelo} ${a.d.vista}: ${a.d.clave} (T${a.r.PoscTop}, y ${a.d.y}) vs ${b.d.clave} (T${b.r.PoscTop}, y ${b.d.y})`;
        if (a.d.porClave && b.d.porClave) {
          if (Math.abs(dy) < 0.5) colapsosPorClave++;
          else if (Math.sign(dy) !== Math.sign(dt)) inversionesPorClave++;
        }
        /* EXCEPCIONES DECLARADAS de colapso (2026-11-18): (1) las dos claves dicen la MISMA
         * medida («a 10 cm del cuello» en dos regiones del NT: 0801V3 y 08010R de BACSCC), así que
         * van a la misma altura; (2) ninguna tiene punto por clave (marco de la foto o del dibujo
         * ilegible) y las dos caen en la medida a mano del modelo, que no tiene más zonas que
         * separar (BLEJSCBS67S4D: sólo «espalda-alta»). Es el hueco honesto del traductor. */
        if (Math.abs(dy) < 0.5) {
          const na = NIVEL.get(a.d.clave);
          const nb = NIVEL.get(b.d.clave);
          if (na?.ancla && na.ancla === nb?.ancla && na.cm != null && na.cm === nb?.cm) {
            colapsosMismaMedida++;
            continue;
          }
          if (!a.d.porClave && !b.d.porClave) {
            colapsosDeLaMedidaAMano++;
            continue;
          }
        }
        if (Math.abs(dy) < 0.5) colapsos.push(txt);
        else if (Math.sign(dy) !== Math.sign(dt)) inversiones.push(txt);
      }
  console.log(
    `          (exceptuadas ${inversionesPorDescripcion} inversiones puestas por la medida en cm de su descripción; con las dos claves por clave: ${inversionesPorClave} inversiones, ${colapsosPorClave} colapsos)`,
  );
  invariante(
    "I9a",
    "orden vertical invertido contra el ERP (|ΔPoscTop| ≥ 30)",
    inversiones,
    pares,
    TOPE.I9a,
  );
  console.log(
    `          (colapsos exceptuados: ${colapsosMismaMedida} con la misma medida en cm, ${colapsosDeLaMedidaAMano} de dos claves sin punto por clave en la medida a mano)`,
  );
  invariante(
    "I9b",
    "colapsos (mismo y con |ΔPoscTop| ≥ 30, sin razón escrita)",
    colapsos,
    pares,
    TOPE.I9b,
  );
}

/* ── I10 ── */
{
  const datos = datosPorPrenda as unknown as PosicionesPorPrenda;
  const FILA_DE_ZONA = [
    ["pechoIzq", "Pecho izquierdo"],
    ["pechoDer", "Pecho derecho"],
    ["mangaDer", "Manga derecha"],
    ["mangaIzq", "Manga izquierda"],
  ] as const;
  const soltadoMal: string[] = [];
  const dibujoMal: string[] = [];
  let soltadas = 0;
  let dibujos = 0;
  for (const modelo of modelos) {
    const sku = skuDelModelo.get(modelo)!;
    const t = principalesDelTipoDeSku(sku);
    if (!t) continue;
    const filas = posicionesDelMapa(sku);
    for (const [zona, nombre] of FILA_DE_ZONA) {
      const esperada = t.zonas[zona].clave;
      const fila = filas.find((f) => f.nombre === nombre);
      if (!esperada || !fila) continue;
      soltadas++;
      const pop = usosDePosicionEnLaPrenda(sku, "0M");
      const marcas = marcasPrincipalesDeLaPrenda(datos, sku);
      const r = posicionPrincipal(
        posicionesDeLaZona(fila, sku).map((x) => candidataDe(x, sku, marcas, pop.usos)),
        { modo: "imagen" },
      );
      if (r.clave !== esperada) soltadoMal.push(`${modelo} ${nombre}: ${r.clave} ≠ ${esperada}`);
    }
    /* La principal de cada zona, dibujada, cae en su vista y su lado. */
    for (const zona of ["pechoIzq", "pechoDer", "espalda"] as const) {
      const clave = t.zonas[zona].clave;
      if (!clave) continue;
      const d = dibujadas.find((x) => x.modelo === modelo && x.clave === clave);
      if (!d) continue;
      dibujos++;
      const ok =
        zona === "espalda"
          ? d.vista === "Espalda" && Math.abs(d.x - 50) < 8
          : d.vista === "Frente" && (zona === "pechoIzq" ? d.x > 50 : d.x < 50);
      if (!ok) dibujoMal.push(`${modelo} ${zona} ${clave}: ${d.vista} ${d.x}/${d.y}`);
    }
  }
  invariante("I10a", "soltar en pecho/manga no da la principal del tipo", soltadoMal, soltadas);
  invariante(
    "I10b",
    "principal de pecho/espalda dibujada fuera de su vista o lado",
    dibujoMal,
    dibujos,
  );
}

/* ── I11 ── */
{
  const blusas = modelos.filter((m) => /^BL/.test(m));
  const conClave = blusas.filter((m) =>
    posicionesDeLaPrenda(skuDelModelo.get(m)!).posiciones.some(
      (p) =>
        `${p.linea}${p.sublinea}${p.clave}` === "080607" &&
        !(p as { filtroNt?: string | null }).filtroNt,
    ),
  );
  const malos = conClave.filter((m) => {
    const sku = skuDelModelo.get(m)!;
    const pd = posicionesDelMapa(sku, "bordado").filter((f) => /PECHO DER/i.test(f.nombre));
    const claves = pd.flatMap((f) => [
      ...f.claves,
      ...f.especificas.map((e) => e.clave),
      ...(f.grupos ?? []).flatMap((g) => g.especificas.map((e) => e.clave)),
    ]);
    const p = posicionDeClave("080607", sku);
    return !claves.includes("080607") || !p || !esPosicionDeTexto(p.descripcion ?? "");
  });
  console.log(
    `          (${conClave.length} de ${blusas.length} blusas con foto traen la 080607 vigente)`,
  );
  invariante(
    "I11",
    "blusa sin 080607 en el menú de texto de «Pecho derecho»",
    malos,
    conClave.length,
  );
}

/* ── I12: la etiqueta que se ENSEÑA (la de la posición dibujada) es pvcatloxlin.descr ── */
{
  const malos: string[] = [];
  let total = 0;
  for (const d of dibujadas) {
    const filas = posicionesDeLaPrenda(d.sku).posiciones.filter(
      (p) =>
        `${p.linea}${p.sublinea}${p.clave}` === d.clave &&
        !(p as { filtroNt?: string | null }).filtroNt,
    );
    const posibles = new Set(
      filas.flatMap((p) => {
        const x = DESCR.get((p as { idPosicionPrenda?: number }).idPosicionPrenda ?? -1);
        return x ? [x] : [];
      }),
    );
    if (posibles.size === 0) continue;
    total++;
    if (!posibles.has(d.descripcion.trim()))
      malos.push(`${d.modelo} ${d.clave}: «${d.descripcion}» ∉ {${[...posibles].join(" | ")}}`);
  }
  invariante("I12", "etiqueta dibujada distinta de pvcatloxlin.descr", malos, total);
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} invariante(s) en falla`);
process.exit(fallas === 0 ? 0 : 1);
