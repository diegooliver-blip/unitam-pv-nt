/* PUNTO POR CLAVE PARA TODOS LOS MODELOS CON FOTO (D5, 2026-11-18).
 *
 *   npx tsx scripts/calibrar-modelos/generar-por-clave.ts [--reporte <archivo.json>]
 *
 * Para cada modelo con foto (fotos-landmarks.json) toma su tipo de prenda del ERP
 * (TIPO_DE_SKU_PADRE), las claves vigentes de ese tipo (nt-regiones.json → claveARegion,
 * Estatus 1, línea 08 clasificada en nivel-de-la-posicion.json), el dibujo del NT de la
 * región de cada clave y lo traduce a su foto con src/lib/calibracion/traducir-nt-a-foto.ts.
 * Escribe src/lib/calibracion-por-clave.generado.ts. Lo que no se puede traducir queda con
 * `sinPunto` y su motivo (placeholder honesto), nunca con un punto de relleno.
 * Compara contra la medición manual (calibracion-por-modelo.generado.ts) en pechos y espalda
 * y reporta diferencias > 6 % sin pisarlas. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  afinarConCm,
  afinidadDeManga,
  bastillaDelDibujoEnLaFoto,
  uDeRegion,
  xDesdeU,
  traducirRegion,
  vistaDelDibujo,
  type ReferenciasDibujo,
  type ReferenciasFoto,
  type VistaFoto,
} from "../../src/lib/calibracion/traducir-nt-a-foto";
import { TIPO_DE_SKU_PADRE } from "../../src/lib/erp/principales-por-tipo.generado";
import { escalaDelTorso } from "../../src/lib/calibracion-de-dibujo";
import { PCT_POR_CM_FRENTE } from "../../src/lib/mapa-de-posiciones";
import { MEDIDAS_POR_FOTO } from "../../src/lib/calibracion-por-modelo.generado";
import { FOTOS } from "../../src/lib/fotos";
import { telaDe } from "./tela";
import {
  BORDE_DE_SOLAPA_MEDIDO,
  MEDIO_LOGO_AL_COSTADO_CM,
  TIPOS_PESCADOR,
  leerPosicionDeEspaldaPescador,
  pctDeAltoPorCmPescador,
} from "../../src/lib/calibracion/espalda-pescador";
import { PUNTOS_POR_CLAVE as PREVIOS } from "../../src/lib/calibracion-por-clave.generado";

const raiz = fileURLToPath(new URL("../../", import.meta.url));
const leer = (r: string) => JSON.parse(readFileSync(raiz + r, "utf8"));
const NT = leer("datos-reales/derivados/nt-regiones.json");
const DIB = leer("datos-reales/derivados/nt-dibujos/landmarks.json").dibujos as Record<
  string,
  ReferenciasDibujo & { modo: string }
>;
/* Referencias medidas a mano sobre el dibujo (2026-12-14): donde el detector no lee hombros o
 * mangas (los «dibujos» de la Polo Prime son fotos con fondo gris). Sólo pisa lo que trae. */
for (const [k, m] of Object.entries(
  leer("datos-reales/derivados/nt-dibujos/landmarks-a-mano.json").dibujos as Record<
    string,
    {
      hombros?: Partial<ReferenciasDibujo["hombros"]>;
      mangas?: Partial<ReferenciasDibujo["mangas"]>;
    }
  >,
)) {
  const d = DIB[k];
  if (!d) throw new Error(`landmarks-a-mano.json: no existe el dibujo ${k}`);
  d.hombros = { ...d.hombros, ...m.hombros };
  d.mangas = { ...d.mangas, ...m.mangas };
}
const FOT = leer("datos-reales/derivados/fotos-landmarks.json").fotos as Record<
  string,
  ReferenciasFoto & { modelo: string; vista: string }
>;
const NIV = leer("datos-reales/derivados/nivel-de-la-posicion.json").posiciones as {
  clase: string;
  cve: string;
  descr: string;
  vista: string | null;
  parte: string | null;
  lado: string | null;
  nivel: string | null;
  ancla: string;
  cm: number | null;
  direccion: "abajo" | "arriba" | "adentro" | "afuera" | null;
  tipoMarca: string;
}[];

type Region = {
  Id_Region: number;
  Id_Clase: string;
  vista_nombre: string;
  NombreRegion: string;
  PoscTop: number;
  PoscLeft: number;
};
const REG = new Map<number, Region>((NT.regiones as Region[]).map((r) => [r.Id_Region, r]));
const NIVEL = new Map(NIV.map((n) => [`${n.clase}|${n.cve}`, n]));
/* Región «Bata» (costura del canesú) de cada dibujo: el ancla «bata» que la foto no mide. */
const BATA_DE_VISTA = new Map<string, Region>();
for (const r of REG.values())
  if (/^bata( espalda)?$/i.test(r.NombreRegion.trim()))
    BATA_DE_VISTA.set(`${r.Id_Clase}/${r.vista_nombre}`, r);
/* |u| de los pechos de frente de cada clase: la distancia al eje de una posición «lado
 * izquierdo/derecho» de la espalda cuando su región del NT es la central (no hay otra). */
const U_PECHO_DE_CLASE = new Map<string, number>();
{
  const us = new Map<string, number[]>();
  for (const r of REG.values()) {
    if (vistaDelDibujo(r.vista_nombre) !== "frente") continue;
    if (!/^(pecho|bolsa|arriba de la bolsa|lado) (izq|der)/i.test(r.NombreRegion.trim())) continue;
    const d = DIB[`${r.Id_Clase}/${r.vista_nombre}`];
    const u = d ? uDeRegion(r, d) : null;
    if (u != null && u > 0.15 && u < 1) us.set(r.Id_Clase, [...(us.get(r.Id_Clase) ?? []), u]);
  }
  for (const [c, l] of us)
    U_PECHO_DE_CLASE.set(c, l.sort((a, b) => a - b)[Math.floor(l.length / 2)]);
}
/* Familias cuya foto enseña la parte de abajo (pierna, pretina): sólo el overol. En JQ/FI la
 * foto es la camisola aunque el tipo agrupe camisola y pantalón. */
const FOTO_CON_PANTALON = new Set(["OV"]);
const PARTES_DE_PANTALON = new Set([
  "pierna",
  "pretina",
  "pantalon-frente",
  "pantalon-trasero",
  "pantalon-costado",
]);

/* CM DEL CENTRO DE LA BATA (2026-11-18). El clasificador toma el primer «N CM» de la
 * descripción como distancia vertical a la bata, pero en dos redacciones es la distancia
 * HORIZONTAL al centro:
 *   «LADO DERECHO A 0.5CM DEL CENTRO DE LA BATA» (08030I/08034T, 0803XZ/0803TG): va en el panel
 *     del canesú, junto al centro → sin cm vertical (queda en el centro del canesú que pinta el NT);
 *   «A 1 CM DEL CENTRO Y A 3CM DE LA COSTURA DE LA BATA HACIA ABAJO» (08011O/08011P, 0803XN):
 *     la vertical son los 3 cm.
 * Con el cm leído al revés caían 0.4 % junto a «1 cm debajo de la bata» (I9b: 600 colapsos).
 * PENDIENTE para nivel-de-la-posicion.ts (no es de este archivo): leerlo allá. */
function medidaDeLaBata<T extends { descr: string; ancla: string; cm: number | null }>(n: T): T {
  if (n.ancla !== "bata") return n;
  const y = /Y A\s*(\d+(?:\.\d+)?)\s*CM\.? DE LA (?:COSTURA DE LA )?BATA/i.exec(n.descr);
  if (y) return { ...n, cm: Number(y[1]) };
  if (/\d+(?:\.\d+)?\s*CM\.? DEL CENTRO DE LA BATA/i.test(n.descr))
    return { ...n, ancla: "sin-ancla", cm: null };
  return n;
}

export type PuntoClave = {
  modelo: string;
  clave: string;
  vista: VistaFoto;
  x?: number;
  y?: number;
  giro?: number;
  ancla: string;
  cm?: number;
  nivel?: string;
  lado?: string;
  parte?: string;
  regionErp: number;
  poscTop: number;
  marco?: string;
  /** true: (x, y) es el BORDE del logo más cercano al ancla (CM_AL_BORDE); el logo cuelga en `haciaY`. */
  borde?: 1 | -1;
  origen:
    | "nt-traducido"
    | "nt-traducido+cm"
    | `heredado-de:${string}`
    | "medido"
    | `${"nt-traducido" | "nt-traducido+cm"}+medida-pecho`;
  sinPunto?: string;
};

const args = process.argv.slice(2);
const iRep = args.indexOf("--reporte");
const rutaReporte = iRep >= 0 ? args[iRep + 1] : null;

const modelos = [...new Set(Object.values(FOT).map((f) => f.modelo))].sort();
const filasPorTipo = new Map<number, typeof NT.claveARegion>();
for (const f of NT.claveARegion as {
  clave: string;
  idRegion: number;
  idClase: string;
  idTipoPrenda: number;
  estatus: number;
}[]) {
  if (f.estatus !== 1) continue;
  const l = filasPorTipo.get(f.idTipoPrenda) ?? [];
  l.push(f);
  filasPorTipo.set(f.idTipoPrenda, l);
}

/* La manga del SKU (MC/ML en el código) manda sobre la detección en la foto (2026-11-18). */
const mangaDe = (m: string): "corta" | "larga" | null => {
  if (/^..[A-Z]{2}MC/.test(m)) return "corta";
  if (/^..[A-Z]{2}ML/.test(m)) return "larga";
  const med = MEDIDAS_POR_FOTO[`${m}-frente`]?.manga;
  if (med === "corta" || med === "larga") return med;
  return null;
};

const puntos: PuntoClave[] = [];
/** Punto de la región del NT antes del afinado por cm (para el contraste con la medida a mano). */
const baseDeRegion = new Map<PuntoClave, { x: number; y: number }>();
const conteo: Record<string, number> = {};
const contar = (k: string) => (conteo[k] = (conteo[k] ?? 0) + 1);
const sinTipo: string[] = [];

for (const modelo of modelos) {
  const tipo = TIPO_DE_SKU_PADRE[modelo.slice(0, 10)];
  if (tipo == null) {
    sinTipo.push(modelo);
    continue;
  }
  const manga = mangaDe(modelo);
  const pctPorCm = PCT_POR_CM_FRENTE * (escalaDelTorso("espalda", modelo) ?? 1);
  // Una región por (clave, vista de foto): la del dibujo más afín a la manga del modelo.
  const elegida = new Map<
    string,
    { f: { clave: string; idRegion: number; idClase: string }; r: Region; af: number }
  >();
  for (const f of filasPorTipo.get(tipo) ?? []) {
    const r = REG.get(f.idRegion);
    if (!r) continue;
    const vista = vistaDelDibujo(r.vista_nombre);
    if (!vista) continue;
    const n = NIVEL.get(`${f.idClase}|${f.clave}`);
    if (!n) continue; // fuera de la línea 08 vigente
    const k = `${f.clave}|${vista}`;
    const af = afinidadDeManga(r.vista_nombre, manga);
    const prev = elegida.get(k);
    if (!prev || af > prev.af) elegida.set(k, { f, r, af });
  }
  for (const [k, { f, r }] of elegida) {
    const vista = k.split("|")[1] as VistaFoto;
    const n = medidaDeLaBata(NIVEL.get(`${f.idClase}|${f.clave}`)!);
    const p: PuntoClave = {
      modelo,
      clave: f.clave,
      vista,
      ancla: n.ancla,
      ...(n.cm != null ? { cm: n.cm } : {}),
      ...(n.nivel ? { nivel: n.nivel } : {}),
      ...(n.lado ? { lado: n.lado } : {}),
      ...(n.parte ? { parte: n.parte } : {}),
      regionErp: r.Id_Region,
      poscTop: r.PoscTop,
      origen: "nt-traducido",
    };
    const dib = DIB[`${r.Id_Clase}/${r.vista_nombre}`];
    const foto = FOT[`${modelo}-${vista}`];
    if (vista === "lado-der" || vista === "lado-izq") {
      p.sinPunto = "vista lateral: la foto de lado no tiene detector de referencias (PENDIENTE)";
    } else if (!foto) {
      p.sinPunto = `el modelo no tiene foto de ${vista}`;
    } else if (
      !FOTO_CON_PANTALON.has(modelo.slice(0, 2)) &&
      (PARTES_DE_PANTALON.has(n.parte ?? "") || /pantal|pierna|pretina/i.test(r.NombreRegion))
    ) {
      p.sinPunto = "posición de pantalón: la foto es de la prenda de arriba";
    } else if (!dib) {
      p.sinPunto = `sin dibujo del NT para ${r.Id_Clase}/${r.vista_nombre}`;
    } else {
      const enManga =
        n.parte === "manga" || n.parte === "puno" || /manga|puño|puno/i.test(r.NombreRegion);
      const t = traducirRegion(r, dib, foto, { enManga });
      const rb = BATA_DE_VISTA.get(`${r.Id_Clase}/${r.vista_nombre}`);
      const tb = rb && !enManga ? traducirRegion(rb, dib, foto, { enManga: false }) : null;
      const lineas = {
        /* La región «Bata» del NT es el CENTRO del panel del canesú (ahí van las «en la
         * bata»), no la costura: la costura queda simétrica al cuello respecto a ese centro.
         * Comprobado en BLCSML0A2003D: 2·16.4 − 11 ≈ 21.8 contra la costura visible en 21.5. */
        bata: (() => {
          const c = foto.cuelloAbajo?.conf === "alta" ? foto.cuelloAbajo.p.y : null;
          return tb && tb.ok && c != null && tb.y > c ? Math.round((2 * tb.y - c) * 10) / 10 : null;
        })(),
        bastilla: enManga ? null : bastillaDelDibujoEnLaFoto(dib, foto),
      };
      if (!t.ok) {
        p.sinPunto = t.motivo;
        /* El dibujo no da su marco pero la clave trae «a N cm del cuello» centrada: se mide
         * directo en la foto (eje + cuello + N cm), sin pasar por el dibujo. */
        /* Con lado izquierdo/derecho (0801V3 «lado izquierdo en la bata a 10 cm del cuello» de
         * BACSCC) va a la distancia al eje de los pechos de frente de su clase, como las de la
         * espalda con región central; sin esa distancia se queda sin punto. */
        const uLado =
          n.lado === "izq" || n.lado === "der" ? U_PECHO_DE_CLASE.get(r.Id_Clase) : null;
        const xLado =
          uLado != null
            ? xDesdeU(
                uLado,
                (n.lado === "der") === (vista === "espalda") ? "imgDer" : "imgIzq",
                foto,
              )
            : null;
        if (
          !enManga &&
          n.ancla === "cuello" &&
          n.cm != null &&
          (n.lado == null || n.lado === "centro" || xLado != null) &&
          foto.eje != null
        ) {
          const a = afinarConCm({ x: xLado ?? foto.eje, y: -1, marco: "torso" }, n, foto, pctPorCm);
          if (a) {
            p.x = a.x;
            p.y = a.y;
            p.borde = a.haciaY;
            p.marco = "foto-directa";
            p.origen = "nt-traducido+cm";
            delete p.sinPunto;
          }
        }
      } else {
        p.x = t.x;
        p.y = t.y;
        p.marco = t.marco;
        const a = afinarConCm(t, n, foto, pctPorCm, lineas);
        if (a) baseDeRegion.set(p, { x: t.x, y: t.y });
        if (a) {
          p.x = a.x;
          p.y = a.y;
          p.borde = a.haciaY;
          p.origen = "nt-traducido+cm";
        } else if (/arriba (de la )?bolsa/i.test(n.descr)) {
          // «Arriba de la bolsa»: el NT marca el punto sobre la boca de la bolsa y el logo va
          // completo ARRIBA de ella (MODELOS/0803E0.jpg). Es el borde inferior del logo.
          // Lo decide la DESCRIPCIÓN de la clave, no el nombre de la región: «Arriba de la Bolsa
          // Izquierdo» es la región de pecho genérica de playera, chamarra y filipina, y ahí el NT
          // pone el CENTRO del logo (MODELOS/0803A0.jpg: al nivel del 3er botón). Con la región
          // subían 4 % todas las principales de pecho (PL 0803A0/0803A2, FI, CH, BA).
          p.borde = -1;
        }
        /* «Lado izquierdo/derecho» de la espalda en una región central del NT: el NT las
         * pinta en el eje. Se llevan a la distancia al eje de los pechos de frente de la
         * misma clase. Espalda: la derecha de quien usa la prenda queda a la derecha de la
         * imagen (pvuRegionPrenda: «Bolsa Derecha Espalda» PoscLeft 330 > eje 309). */
        /* «CENTRADO» (lado centro del clasificador) en el torso va en el eje de la FOTO: un
         * eje o unos hombros del dibujo mal leídos corrían la espalda 8-10 % (CHISR00G4510U
         * 0801BJ x 40.4, FICSMCVE0808U 0801FY x 41.8). */
        if (
          !enManga &&
          n.lado === "centro" &&
          foto.eje != null &&
          p.x != null &&
          Math.abs(p.x - foto.eje) > 1.5
        )
          p.x = foto.eje;
        const uP = U_PECHO_DE_CLASE.get(r.Id_Clase);
        /* Espalda BAJA con lado (0803P1/0803PA de polo «parte baja, lado derecho»): la distancia
         * de los pechos sacaba el logo de la tela (el torso se angosta abajo). Va a la medida a
         * mano «espalda-baja-lado-derecho» del modelo (en espejo para el izquierdo) o, sin ella,
         * a un cuarto del ancho del torso bajo las axilas medido en esta foto. Sin ninguna de
         * las dos queda en el eje que pinta el NT (hueco declarado en el conteo). */
        if (
          vista === "espalda" &&
          n.parte === "espalda" &&
          n.nivel === "baja" &&
          (n.lado === "izq" || n.lado === "der") &&
          p.x != null &&
          foto.eje != null
        ) {
          const zb = (
            MEDIDAS_POR_FOTO[`${modelo}-espalda`] as
              { zonas?: Record<string, { x: number; y: number } | null> } | undefined
          )?.zonas?.["espalda-baja-lado-derecho"];
          const ancho = (foto as { anchoTorsoAxilas?: number | null }).anchoTorsoAxilas;
          const d = zb ? Math.abs(zb.x - foto.eje) : ancho ? ancho / 4 : null;
          if (d != null) {
            p.x = Math.round((foto.eje + (n.lado === "der" ? d : -d)) * 10) / 10;
            p.origen = "nt-traducido+cm";
            contar(zb ? "espalda-baja-lado:medida-a-mano" : "espalda-baja-lado:cuarto-del-torso");
          } else contar("espalda-baja-lado:queda-en-el-eje");
        }
        if (
          vista === "espalda" &&
          n.parte === "espalda" &&
          n.nivel !== "baja" &&
          (n.lado === "izq" || n.lado === "der") &&
          uP != null &&
          p.x != null &&
          foto.eje != null &&
          Math.abs(p.x - foto.eje) < 4
        ) {
          const x = xDesdeU(uP, n.lado === "der" ? "imgDer" : "imgIzq", foto);
          if (x != null) {
            p.x = x;
            p.origen = "nt-traducido+cm";
          }
        }
      }
    }
    contar(
      p.sinPunto
        ? `sinPunto:${p.sinPunto.replace(/ (imgIzq|imgDer)|[A-Z_]+\/\S+/g, "")}`
        : p.origen,
    );
    puntos.push(p);
  }
}

/* CONTRASTE DEL MARCO CON LA MEDIDA A MANO DEL PECHO (2026-11-18). El pecho de la región del
 * NT (clave «LADO IZQUIERDO/DERECHO» sin cm, el centro del logo) traducido a la foto se compara
 * con el pecho medido a mano en ESA foto (calibracion-por-modelo.generado.ts). Si difieren más de
 * 6 % de alto, el marco de la foto está mal leído aunque el detector lo dé por bueno
 * (SUCS702J4801U: el gorro leído como cuello y hombros subía el pecho a y 14 contra 28 medido;
 * BLCSMLPB55H8D: el pecho caía sobre la bolsa). Ahí se corren los puntos de REGIÓN del torso de
 * esa vista lo que difiere: la medida a mano fija la altura y el NT conserva la separación y el
 * orden entre claves (no se colapsan en un punto). Origen «nt-traducido+medida-pecho». */
const corregidas: string[] = [];
const cmSinEscala: string[] = [];
{
  const ZM: Record<string, string> = { izq: "pecho-izquierdo", der: "pecho-derecho" };
  const porFoto = new Map<string, PuntoClave[]>();
  for (const p of puntos)
    if (p.vista === "frente" && p.x != null && p.y != null)
      porFoto.set(p.modelo, [...(porFoto.get(p.modelo) ?? []), p]);
  for (const [modelo, ps] of porFoto) {
    const zonas = (
      MEDIDAS_POR_FOTO[`${modelo}-frente`] as
        { zonas?: Record<string, { x: number; y: number } | null> } | undefined
    )?.zonas;
    if (!zonas) continue;
    const dys: number[] = [];
    for (const p of ps) {
      if (p.parte !== "pecho" || p.origen !== "nt-traducido" || p.borde || p.cm != null) continue;
      const z = p.lado ? zonas[ZM[p.lado] ?? ""] : null;
      if (z) dys.push(p.y! - z.y);
    }
    /* Pecho afinado por cm (ancla cuello/hombro/bolsa) cuyo CENTRO cae a más de 6 % del pecho
     * medido a mano mientras su región sin cm sí coincide: la escala cm→% de esa foto
     * (escalaDelTorso, que supone el torso de la polo) no sirve ahí; queda la región del NT y se
     * declara (CHISR00G4510U 080157 «a 23 cm de la costura del hombro»: centro 20.8 contra 28).
     * El centro se toma con un logo de 11 % de ancho (mediana de anchoMaxPct de pecho). */
    for (const p of ps) {
      // Sólo «a N cm de la costura del hombro» con N ≥ 10: esas describen la altura del PECHO.
      // Las de bastilla (0805R6), las del hombro frontal junto al cuello (0801R1/0801R2, 3 cm) o
      // la sisa (0803DH, 5 cm) no van a la altura del pecho medido y no se contrastan con él.
      if (p.parte !== "pecho" || p.origen !== "nt-traducido+cm" || !p.lado) continue;
      if (p.ancla !== "hombro" || (p.cm ?? 0) < 10) continue;
      const z = zonas[ZM[p.lado] ?? ""];
      const b = baseDeRegion.get(p);
      if (!z || !b) continue;
      const centro = p.y! + (p.borde ?? 0) * 11 * 0.375;
      if (Math.abs(centro - z.y) > 6 && Math.abs(b.y - z.y) <= 6) {
        cmSinEscala.push(`${modelo} ${p.clave} ${Math.round(centro * 10) / 10}→${b.y}`);
        p.x = b.x;
        p.y = b.y;
        delete p.borde;
        p.origen = "nt-traducido";
        p.marco = `${p.marco}; cm sin escala fiable en esta foto`;
      }
    }
    if (dys.length === 0) continue;
    dys.sort((a, b) => a - b);
    const dy = dys[Math.floor(dys.length / 2)]!;
    if (Math.abs(dy) <= 6) continue;
    corregidas.push(`${modelo} ${dy > 0 ? "+" : ""}${Math.round(dy * 10) / 10}`);
    for (const p of ps) {
      if (p.parte === "manga" || p.parte === "puno" || p.parte === "cuello") continue;
      // Sólo lo que salió de la región del NT: lo afinado por cm ya está medido sobre una línea
      // de la foto (cuello, hombro, bastilla) y correrlo lo sacaba de la tela (0801RP «a 2 cm de
      // la costura» de PLCCRMLA3741U bajaba a y 101.7).
      if (p.origen !== "nt-traducido") continue;
      p.y = Math.round((p.y! - dy) * 10) / 10;
      p.origen = `${p.origen}+medida-pecho`;
      contar("corregido-por-medida-pecho");
    }
  }
}

/* NIVEL DE LA CLAVE CONTRA LA REGIÓN DEL NT (2026-11-18). Hay claves cuya descripción dice el
 * centro o el canesú pero el NT las ata a la región de la espalda BAJA: 080186 «ESPALDA
 * CENTRADO» de PT_RESTAUR va en «Inferior Espalda» (PoscTop 230) y caía en y≈75, junto a la
 * bastilla de FICSAIRB55M2U/55P9U. Sin cm que la ancle, la región no sirve para la altura: queda
 * sin punto con su motivo y el dibujo la lleva a la zona MEDIDA de su nivel en la foto
 * (calibracion-de-dibujo.ts → zonaDeNivelEnLaMedida: centro → «espalda»). */
const nivelContraRegion: string[] = [];
for (const p of puntos) {
  if (p.vista !== "espalda" || p.parte !== "espalda" || p.x == null) continue;
  if (p.cm != null || (p.nivel !== "centro" && p.nivel !== "canesu")) continue;
  const nombre = REG.get(p.regionErp)?.NombreRegion.trim() ?? "";
  // «Bajo/Debajo de la Bata» es el panel JUSTO bajo el canesú (centro alto), no la espalda baja.
  if (!/inferior|abajo|espalda baja|parte baja/i.test(nombre) || /bata/i.test(nombre)) continue;
  delete p.x;
  delete p.y;
  delete p.borde;
  p.sinPunto = `la región del NT («${nombre}») es de la espalda baja y la clave es de nivel ${p.nivel}: va a la zona medida de su nivel`;
  nivelContraRegion.push(`${p.modelo} ${p.clave}`);
  contar("nivel-contra-region");
}

/* SOLAPA DE LA ESPALDA PESCADOR (2026-11-18). La camisa/blusa pescador lleva una capa (solapa)
 * sobre la espalda; su borde inferior es una costura horizontal ancha medida a mano en la foto
 * (obstáculo «costura» de calibracion-por-modelo.generado.ts, y≈40–46). El NT pinta esas claves
 * en el centro del canesú (0801XQ caía junto al cuello, y 17–18) o en «Inferior Centro» (0801M9
 * en y 62–65). Con el borde medido:
 *   «SELLANDO LA SOLAPA» (0801XQ, MODELOS/0801XQ.jpg): el logo va sobre la solapa y la cierra:
 *     su borde inferior en la costura del borde de la solapa; con «a N cm de la costura hacia
 *     arriba» (080120, 08013V, 0805X6), N cm por encima;
 *   «A N CM DE LA COSTURA DE LA SOLAPA HACIA ABAJO» (0801M9, MODELOS/0801M9.jpg): su borde
 *     superior a N cm por debajo.
 * Sin el borde medido (prenda del tipo sin solapa) se queda el punto del NT; las que miden desde
 * el cuello o la bastilla conservan su ancla, y «sin sellar» sin cm va sobre la solapa (el NT). */
const bordeDeSolapa: string[] = [];
for (const p of puntos) {
  if (p.vista !== "espalda") continue;
  const n = NIVEL.get(`${REG.get(p.regionErp)?.Id_Clase}|${p.clave}`);
  if (!n || !/SOLAPA/i.test(n.descr)) continue;
  /* Las que miden desde el cuello o la bastilla («A 5 CM DEL CUELLO … SELLANDO LA SOLAPA»)
   * ya tienen su ancla: llevarlas al borde las juntaba todas en un punto. */
  if (n.ancla === "cuello" || n.ancla === "bastilla") continue;
  const mCm = /(\d+(?:\.\d+)?)\s*CM\.?\s*(.{0,40})/i.exec(n.descr);
  const cmSolapa = mCm && !/CUELLO|SELLO|BASTILLA/i.test(mCm[2]!) ? Number(mCm[1]) : null;
  const sellando = /SELLAND|SELANDO/i.test(n.descr) && !/SIN SELLAR|S\/SELLAR/i.test(n.descr);
  // «Sin sellar / centrado en la solapa» sin cm: va SOBRE la solapa, donde la pinta el NT.
  if (cmSolapa == null && !sellando) continue;
  const obs = (
    MEDIDAS_POR_FOTO[`${p.modelo}-espalda`] as
      | { obstaculos?: { tipo: string; x0: number; y0: number; x1: number; y1: number }[] }
      | undefined
  )?.obstaculos?.filter(
    (o) => o.tipo === "costura" && o.x1 - o.x0 > 30 && o.y1 - o.y0 < 8 && o.y0 > 25 && o.y1 < 65,
  );
  const foto = FOT[`${p.modelo}-espalda`];
  if (!obs?.length || !foto) {
    // Sin solapa medida (la prenda del tipo no es pescador): se queda el punto del NT.
    contar("solapa:sin-borde-medido");
    continue;
  }
  const borde = (obs[0]!.y0 + obs[0]!.y1) / 2;
  const pctPorCm = PCT_POR_CM_FRENTE * (escalaDelTorso("espalda", p.modelo) ?? 1);
  const cmY = pctPorCm * 0.75; // % de alto por cm (caja 3:4)
  const abajo = cmSolapa != null && !/ARRIBA/i.test(n.descr);
  // «Sellando» sin distancia: el borde inferior del logo EN la costura de la solapa (la sella).
  const cm = cmSolapa ?? 0;
  // Con lado (08012V/0801WZ «lado derecho/izquierdo en la bata») la x del NT se queda.
  if (n.lado !== "izq" && n.lado !== "der") p.x = foto.eje ?? p.x;
  p.y = Math.round((abajo ? borde + cm * cmY : borde - cm * cmY) * 10) / 10;
  p.borde = abajo ? 1 : -1;
  p.cm = cm; // 0 = en la costura: la medida es la línea de la solapa medida en la foto
  p.ancla = "solapa";
  p.marco = "borde de la solapa medido en la foto";
  p.origen = "nt-traducido+cm";
  delete p.sinPunto;
  bordeDeSolapa.push(`${p.modelo} ${p.clave} y${p.y}`);
  contar("solapa:borde-medido");
}

/* ESPALDA DE PESCADOR (retro de sucursal 2026-12-21, comentario 15). SÓLO tipos 19 y 82, vista
 * espalda: la lectura general dejaba 08013T («a 6 cm del cuello … sin sellar la bata») colgada
 * de la bata, 0801JF («a 5 cm del costado y a 10 de la bastilla») a 5 cm y en el eje, 0801PG /
 * 08037E («en la solapa a 1 cm de la bastilla») en la bastilla de la blusa, y el borde de la
 * solapa 2–3 puntos arriba del real en tres fotos. Aquí se releen con
 * src/lib/calibracion/espalda-pescador.ts: borde medido en la foto y escala vertical de esta
 * familia (largo ESTIMADO, declarado allá). Ninguna otra familia pasa por este bloque. */
const pescador: string[] = [];
{
  const deEstaVista = (p: PuntoClave) =>
    p.vista === "espalda" &&
    p.x != null &&
    p.y != null &&
    !p.origen.startsWith("heredado") &&
    TIPOS_PESCADOR.includes(String(TIPO_DE_SKU_PADRE[p.modelo.slice(0, 10)]));
  const alCostado: [PuntoClave, "der" | "izq"][] = [];
  for (const p of puntos) {
    if (!deEstaVista(p)) continue;
    const tipo = String(TIPO_DE_SKU_PADRE[p.modelo.slice(0, 10)]);
    const n = NIVEL.get(`${REG.get(p.regionErp)?.Id_Clase}|${p.clave}`);
    const foto = FOT[`${p.modelo}-espalda`];
    const borde = BORDE_DE_SOLAPA_MEDIDO[p.modelo];
    const cuello = foto?.cuelloAbajo?.p?.y;
    const bastilla = foto?.bastillaCentro?.p?.y;
    if (!n || !foto || borde == null || cuello == null || bastilla == null) continue;
    const l = leerPosicionDeEspaldaPescador(n.descr);
    if (!l) continue;
    const cmY = pctDeAltoPorCmPescador(tipo, cuello, bastilla);
    const linea = l.ancla === "cuello" ? cuello : l.ancla === "bastilla" ? bastilla : borde;
    const y = Math.round((linea + l.borde * l.cm * cmY) * 10) / 10;
    const conLado = n.lado === "izq" || n.lado === "der";
    const x = conLado ? p.x! : (foto.eje ?? p.x!);
    if (l.alCostado) alCostado.push([p, l.alCostado]);
    if (y === p.y && x === p.x && p.ancla === l.ancla && p.cm === l.cm) continue;
    p.x = x;
    p.y = y;
    p.borde = l.borde;
    p.cm = l.cm;
    p.ancla = l.ancla;
    p.marco =
      l.ancla === "solapa"
        ? "borde de la solapa medido en la foto (2026-12-21)"
        : `${l.ancla} leído en la foto; escala de la espalda pescador (largo estimado)`;
    p.origen = "nt-traducido+cm";
    pescador.push(`${p.modelo} ${p.clave} (${p.x}, ${p.y})`);
    contar("pescador-espalda:releida");
  }
  /* «Lado derecho … a 5 cm del costado y a 10 de la bastilla» (0801JF): el costado se lee en la
   * TELA de la foto a la altura del logo (tela.ts, la misma silueta de la auditoría de choques) y
   * el centro va a 5 cm del costado más medio logotipo (MEDIO_LOGO_AL_COSTADO_CM) hacia adentro.
   * La x del «lado derecho» de la solapa (08012V) lo sacaba de la tela: abajo el torso es más
   * angosto que el canesú. En tres fotos quedaba en el eje. */
  for (const [p, lado] of alCostado) {
    const foto = FOT[`${p.modelo}-espalda`]!;
    const tipo = String(TIPO_DE_SKU_PADRE[p.modelo.slice(0, 10)]);
    const cmX =
      pctDeAltoPorCmPescador(tipo, foto.cuelloAbajo!.p!.y, foto.bastillaCentro!.p!.y) / 0.75;
    const tela = await telaDe(`${p.modelo}-espalda`);
    const s = lado === "der" ? 1 : -1;
    const yLogo = p.y! - 4;
    let costado = foto.eje!;
    while (costado > 0 && costado < 100 && tela.es(costado + s * 0.25, yLogo)) costado += s * 0.25;
    /* Manga pegada al cuerpo (CACSPMLB5546C): la tela sigue hasta la manga y el costado no se
     * lee; se usa el medio torso leído en su gemela de encuadre CACSPMLB5502C (27.75). */
    if (Math.abs(costado - foto.eje!) > 30) costado = foto.eje! + s * 27.75;
    p.x = Math.round((costado - s * (5 + MEDIO_LOGO_AL_COSTADO_CM) * cmX) * 10) / 10;
    contar("pescador-espalda:al-costado");
    console.log(`  0801JF ${p.modelo}: costado ${costado} → x ${p.x}`);
  }
}

/* Herencia declarada: una clave sin punto porque la FOTO no deja leer cuello y hombros toma
 * el punto de la misma clave y vista del modelo hermano (mismo tipo del ERP) cuyo SKU comparte
 * el prefijo más largo (misma prenda, otro color o manga). Origen «heredado-de:<modelo>». */
{
  const porClave = new Map<string, PuntoClave[]>();
  for (const p of puntos)
    if (p.x != null)
      porClave.set(`${p.clave}|${p.vista}`, [...(porClave.get(`${p.clave}|${p.vista}`) ?? []), p]);
  const pref = (a: string, b: string) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i;
  };
  /* De quién heredó cada punto la vez anterior (2026-12-14): con el prefijo empatado gana el
   * mismo hermano de antes, para que una foto nueva no mueva un modelo ya entregado. */
  const donadorPrevio = new Map<string, string>();
  for (const p of PREVIOS)
    if (p.origen.startsWith("heredado-de:"))
      donadorPrevio.set(`${p.modelo}|${p.clave}|${p.vista}`, p.origen.slice(12));
  for (const p of puntos) {
    if (p.x != null || !p.sinPunto?.startsWith("la foto no deja leer")) continue;
    const tipo = TIPO_DE_SKU_PADRE[p.modelo.slice(0, 10)];
    const antes = donadorPrevio.get(`${p.modelo}|${p.clave}|${p.vista}`);
    let mejor: PuntoClave | null = null;
    let largo = 0;
    for (const h of porClave.get(`${p.clave}|${p.vista}`) ?? []) {
      if (TIPO_DE_SKU_PADRE[h.modelo.slice(0, 10)] !== tipo || h.origen.startsWith("heredado"))
        continue;
      const l = pref(p.modelo, h.modelo);
      if (l > largo || (l === largo && h.modelo === antes)) [mejor, largo] = [h, l];
    }
    if (!mejor || largo < 6) continue;
    Object.assign(p, {
      x: mejor.x,
      y: mejor.y,
      marco: mejor.marco,
      origen: `heredado-de:${mejor.modelo}`,
    });
    if (mejor.borde) p.borde = mejor.borde;
    delete p.sinPunto;
    contar("heredado");
  }
}

/* HERENCIA CONTRA LA MEDIDA A MANO DE LA PROPIA FOTO (2026-12-14). Un punto heredado es el (x, y)
 * de la foto del hermano: sólo vale si las dos fotos encuadran igual. Las fotos de tienda del
 * 2026-12-11 no (PLCSCTPS6409C está doblada y llena la imagen: su pecho medido va en y 46 y el
 * heredado caía en y 26.7, sobre el cuello). Si el pecho heredado queda a más de 6 % del pecho
 * medido a mano en ESTA foto, la herencia de esa vista se retira (sólo en fotos de origen
 * «tienda-frente», que es donde el encuadre cambia; las demás quedan como estaban): las claves quedan sin punto,
 * con su motivo, y el dibujo usa las zonas medidas de la foto. */
const herenciasRetiradas: string[] = [];
{
  const ZM: Record<string, string> = { izq: "pecho-izquierdo", der: "pecho-derecho" };
  const porFoto = new Map<string, PuntoClave[]>();
  for (const p of puntos)
    if (
      p.vista === "frente" &&
      p.origen.startsWith("heredado-de:") &&
      FOTOS[p.modelo]?.origen === "tienda-frente"
    )
      porFoto.set(p.modelo, [...(porFoto.get(p.modelo) ?? []), p]);
  for (const [modelo, ps] of porFoto) {
    const zonas = (
      MEDIDAS_POR_FOTO[`${modelo}-frente`] as
        { zonas?: Record<string, { x: number; y: number } | null> } | undefined
    )?.zonas;
    if (!zonas) continue;
    const dys: number[] = [];
    for (const p of ps) {
      if (p.parte !== "pecho" || p.borde || p.cm != null || p.y == null) continue;
      const z = p.lado ? zonas[ZM[p.lado] ?? ""] : null;
      if (z) dys.push(p.y - z.y);
    }
    if (dys.length === 0) continue;
    dys.sort((a, b) => a - b);
    const dy = dys[Math.floor(dys.length / 2)]!;
    if (Math.abs(dy) <= 6) continue;
    herenciasRetiradas.push(`${modelo} ${dy > 0 ? "+" : ""}${Math.round(dy * 10) / 10}`);
    for (const p of ps) {
      const de = p.origen.slice(12);
      delete p.x;
      delete p.y;
      delete p.borde;
      delete p.marco;
      p.origen = "nt-traducido";
      p.sinPunto = `la foto no deja leer cuello y hombros con confianza y el punto de ${de} no cae donde el pecho medido en esta foto`;
      contar("herencia-retirada:otro-encuadre");
    }
  }
  if (herenciasRetiradas.length)
    console.log(`herencias retiradas por otro encuadre: ${herenciasRetiradas.join(", ")}`);
}

/* Comparación contra la medición manual en las zonas principales del torso. */
const ZONA_MANUAL: Record<string, string> = { izq: "pecho-izquierdo", der: "pecho-derecho" };
const diferencias: {
  modelo: string;
  clave: string;
  zona: string;
  nt: [number, number];
  medido: [number, number];
  dist: number;
}[] = [];
for (const p of puntos) {
  if (p.x == null || p.y == null) continue;
  let zona: string | null = null;
  if (p.vista === "frente" && p.parte === "pecho" && p.lado && ZONA_MANUAL[p.lado])
    zona = ZONA_MANUAL[p.lado];
  if (
    p.vista === "espalda" &&
    p.parte === "espalda" &&
    p.nivel === "centro" &&
    p.lado !== "izq" &&
    p.lado !== "der"
  )
    zona = "espalda";
  if (!zona) continue;
  const z = (
    MEDIDAS_POR_FOTO[`${p.modelo}-${p.vista}`] as
      { zonas?: Record<string, { x: number; y: number } | null> } | undefined
  )?.zonas?.[zona];
  if (!z) continue;
  const dist = Math.hypot(p.x - z.x, p.y - z.y);
  if (dist > 6)
    diferencias.push({
      modelo: p.modelo,
      clave: p.clave,
      zona,
      nt: [p.x, p.y],
      medido: [z.x, z.y],
      dist: Math.round(dist * 10) / 10,
    });
}

const salida = raiz + "src/lib/calibracion-por-clave.generado.ts";
const lineas = puntos.map((p) => "  " + JSON.stringify(p) + ",");
writeFileSync(
  salida,
  `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/calibrar-modelos/generar-por-clave.ts
 * con la traducción región del NT → foto (src/lib/calibracion/traducir-nt-a-foto.ts).
 * x, y en % de la caja 3:4; lados de la imagen (la izquierda de quien usa la prenda queda a la
 * derecha de la foto de frente). La talla no mueve el punto. «sinPunto» = hueco con motivo. */
export type PuntoClaveGenerado = {
  modelo: string;
  clave: string;
  vista: "frente" | "espalda" | "lado-der" | "lado-izq";
  x?: number;
  y?: number;
  giro?: number;
  ancla: string;
  cm?: number;
  nivel?: string;
  lado?: string;
  parte?: string;
  regionErp: number;
  poscTop: number;
  marco?: string;
  borde?: 1 | -1;
  origen: string;
  sinPunto?: string;
};
export const MODELOS_SIN_TIPO_ERP: readonly string[] = ${JSON.stringify(sinTipo)};
/* JSON.parse de una cadena: con 40 000 literales el compilador no puede inferir el tipo (TS2590). */
export const PUNTOS_POR_CLAVE: readonly PuntoClaveGenerado[] = JSON.parse(
  ${JSON.stringify("[\n" + lineas.join("\n").replace(/,$/, "") + "\n]")},
);
`,
);
console.log(`modelos ${modelos.length}, sin tipo ERP ${sinTipo.length}, puntos ${puntos.length}`);
console.log(
  Object.entries(conteo)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `  ${v}\t${k}`)
    .join("\n"),
);
console.log(`diferencias > 6 % contra la medición manual: ${diferencias.length}`);
console.log(
  `espaldas en el borde de la solapa: ${bordeDeSolapa.length} — ${bordeDeSolapa.join(", ")}`,
);
console.log(`espalda de pescador releída: ${pescador.length}`);
console.log(
  `pechos con cm sin escala fiable (quedan en su región): ${cmSinEscala.length} — ${cmSinEscala.slice(0, 20).join(", ")}`,
);
console.log(
  `fotos de frente corridas a la medida a mano del pecho: ${corregidas.length} — ${corregidas.join(", ")}`,
);
if (rutaReporte)
  writeFileSync(
    rutaReporte,
    JSON.stringify({ conteo, sinTipo, corregidas, cmSinEscala, diferencias }, null, 1),
  );
