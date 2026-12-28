import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { esPosicionDeTexto, posicionDeClave } from "@/lib/mapa-de-posiciones";
import {
  ESPALDA_CENTRADA_NO_CABE,
  SIN_ESPALDA_CENTRADA,
  celdaEnLaPrenda,
  compatibles,
  grupoDeParte,
  ordenDelTipoDe,
  principalDeLaZona,
  traducirBordadoAPrenda,
} from "@/lib/erp/replicar-por-equivalencia";
import { mismoNivel, type NivelDeLaPosicion } from "@/lib/erp/nivel-de-la-posicion";
import { FOTOS } from "@/lib/fotos";
import { principalesDelTipoDeSku } from "@/lib/posicion-principal";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { medidasDeLaVista, modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { claveDeZona, obstaculosTapados } from "@/lib/obstaculos-de-la-prenda";
import { lugarEnLaFoto, rangoDeLado } from "@/lib/erp/lugar-en-la-foto";

/* «APLICAR BORDADO A TODAS LAS FAMILIAS» · MATRIZ DE EQUIVALENCIAS (Diego,
 * 2026-10-26: «que se calibre correctamente dónde va esa posición en overol,
 * en prendas de restaurante, de médicos, chamarras, gorras, todo… que no
 * queden sobre las bolsas, sobre botones ni desalineados respecto a su
 * familia»).
 *
 * Una prenda origen por familia; por cada posición principal del origen
 * (pechos, espalda, mangas, cuellos) se traduce a TODAS las prendas de las
 * demás familias con la misma función que usa la pantalla
 * (`traducirBordadoAPrenda`, la llama `replicarBordado`) y se revisa:
 *   (a) la clave destino es del catálogo del ERP de ESA prenda;
 *   (b) la equivalencia es la sensata: misma zona y mismo lado;
 *   (c) se dibuja con la calibración de su modelo cuando existe y no tapa
 *       obstáculos medidos (bolsa, botones, cierre…);
 *   (d) en una familia, todas sus prendas quedan en la misma zona;
 *   (e) la subposición es la MÁS USADA de esa prenda (`usosDePosicionEnLaPrenda`)
 *       entre las que caben.
 *
 * 2026-11-18 · D1 y D2 de Diego (DEFINIDO 2026-11-18): «Aplicar a todas» respeta
 * el NIVEL del origen (cuello, canesú, centro, baja) aunque el destino use una
 * clave menos usada, y la principal es la más usada del TIPO en 6 meses. Por eso:
 *   (b) la zona y el lado se leen del texto del ERP (`nivel-de-la-posicion.ts`),
 *       no de la fila del mapa (la fila juntaba pecho con pierna y la bolsa
 *       izquierda con «Pecho derecho»); una equivalencia nunca cambia de parte,
 *       vista ni lado;
 *   (c) un logotipo que en el origen va SOBRE la bolsa («… BOLSA SELLANDOLA») y
 *       cae en la bolsa del destino tapa la bolsa por diseño (D1): se cuenta
 *       aparte, no como falla;
 *   (e) ya no es «la más usada de la fila»: si el destino tiene la CELDA del
 *       origen, la elegida es de esa celda y la primera del orden del tipo entre
 *       las que caben; si no la tiene, la principal de la zona (D2);
 *   (i) I6: el nivel del origen se conserva en la espalda cuando el destino lo
 *       tiene en bordado de logotipo, y la espalda centrada sin equivalente va a
 *       `paraRevisar` SOLA (D3) mientras el pecho sí se aplica;
 *   (j) regresiones del 2026-11-18 con su caso real. */

let fallas = 0;
const porTipo = new Map<string, number>();
const falla = (que: string) => {
  fallas += 1;
  const t = que.slice(0, 3);
  porTipo.set(t, (porTipo.get(t) ?? 0) + 1);
  if (porTipo.get(t)! <= (process.env.VERBOSO ? Infinity : 6)) console.log(` FALLA  ${que}`);
};

const FAMILIAS: [string, string, RegExp?][] = [
  ["PT_CAMISA", "camisa"],
  ["PT_BLUSA", "blusa"],
  ["PT_PLAYERA", "polo/playera"],
  ["PT_BATA", "bata"],
  ["PT_HOSPITA", "médico/hospital"],
  ["PT_RESTAUR", "filipina/restaurante"],
  ["PT_CHAMARR", "chamarra", /^(?!.*chaleco)/i],
  ["PT_CHAMARR", "chaleco", /chaleco/i],
  ["PT_OVEROL", "overol"],
  ["PT_GORRA", "gorra"],
];
const FILAS = [
  "Pecho izquierdo",
  "Pecho derecho",
  "Espalda",
  "Manga izquierda",
  "Manga derecha",
  "Cuello izquierdo",
  "Cuello derecho",
];

const claveDe = (p: { linea: string; sublinea: string; clave: string }) =>
  `${p.linea}${p.sublinea}${p.clave}`;
const catalogo = (sku: string) => posicionesDeLaPrenda(sku, { soloBordado: true });
const conCatalogo = (sku: string) => catalogo(sku).origen === "catalogo-de-la-prenda";
const filaDe = (clave: string, sku: string) => posicionDeClave(clave, sku)?.nombre ?? "?";
const descDe = (clave: string, sku: string) =>
  catalogo(sku)
    .posiciones.find((p) => claveDe(p) === clave)
    ?.descripcion.trim() ?? "?";

const deFamilia = (clase: string, re?: RegExp) =>
  PRENDAS.filter((p) => p.clase === clase && (!re || re.test(p.descripcion)) && conCatalogo(p.sku));

const logo: Eleccion = { ...ELECCION_INICIAL, logo: "IMSS", logoNombre: "IMSS", generado: true };

/* Lado y zona de una descripción del ERP, para la revisión (b). */
/* El PRIMER lado que nombra: «LADO DERECHO CENTRADO AL LOGOTIPO DEL LADO
 * IZQUIERDO» es derecho. */
const lado = (s: string) => {
  const m = /IZQ|DER/i.exec(s);
  return !m ? "centro" : /IZQ/i.test(m[0]) ? "izq" : "der";
};
const zona = (fila: string) =>
  /^Pecho|^Bolsa|^Bajo la bolsa|^Frente|^Costado/i.test(fila)
    ? "frente"
    : /^Espalda|Atr[aá]s/i.test(fila)
      ? "espalda"
      : /^Manga|^Puño/i.test(fila)
        ? "manga"
        : /^Cuello/i.test(fila)
          ? "cuello"
          : fila;

/* D1 · celda del ERP de una clave en una prenda (la misma lectura que la traducción). */
const celdaDe = (sku: string, clave: string) => celdaEnLaPrenda(sku, clave);
const zonaDeCelda = (c: NivelDeLaPosicion | null) => (c?.parte ? grupoDeParte(c.parte) : null);
const lateral = (l: string | null | undefined) => l === "izq" || l === "der";
let porDisenoBolsa = 0;
/** (c) D1: la celda del origen no cabe en la foto y otra subposición de la fila sí;
 *  la regla vieja tomaba la que cabe, D1 conserva el nivel y AVISA (`fueraDeLaFoto`). */
let porDisenoCelda = 0;
let celdaRespetada = 0;
/** (c) D1, ronda 3 (2026-11-18): la celda del origen se conserva y NINGUNA
 *  subposición de la prenda cabe en la foto sin tapar un obstáculo del dibujo
 *  (bolsa, costura, cierre) o la clave no tiene punto en su foto. El contrato
 *  (D1) es conservar el nivel y AVISAR (`fueraDeLaFoto`), no saltar a otra
 *  parte: se cuentan aparte, se imprimen una por una y tienen TOPE declarado.
 *  Medido el 2026-11-18 (ronda 3): 133 = 65 tapan cierre (SUCS702J48xx,
 *  OVISMLCA…), 36 bolsa (BLCSPMLB55xx 0801B9, BLVSML0E0402D, overoles 0803E2),
 *  25 costura (BLCSMMLA2238D 08012O, CHISCAZI6510U 0801B6, BAHSMCCC4202D 0801JW)
 *  y 7 sin punto en su foto (BAHSMCCC4202D 0801BA, JQCSDCPB55xx 0803RE). Todas
 *  pechos laterales; el arreglo es del dibujo (obstáculos/puntos), no de la
 *  equivalencia. Un caso nuevo sube la cifra y truena: no se esconde. */
/* 2026-12-28 (C2, fotos provisionales): 133 → 166. Los 42 nuevos son de modelos
 * que estrenan «Foto de referencia» (la del hermano o la muestra del ERP): esa
 * imagen no tiene puntos propios y la posición se declara sin lugar. Sin ellos
 * quedan 124. Al llegar su foto real, la cifra baja sola. */
const TOPE_SIN_LUGAR_EN_EL_DIBUJO = 166;
const sinLugarEnElDibujo: string[] = [];
/** (c) D1, cierre ronda 3 (2026-11-18): el destino NO tiene el nivel del origen
 *  (bolsa sellándola 0803Q3, altura de la bastilla 0803MB, lado de la bolsa
 *  0801BA, atrás del cuello 0803R0) y NINGUNA subposición de su fila cabe en la
 *  foto: se pone con aviso (`fueraDeLaFoto`). Mismo origen que el tope de
 *  arriba (obstáculos/puntos del dibujo): el traductor avisa que NINGUNA
 *  candidata compatible (lado y parte) cabe. Las hermanas de la fila que caben
 *  son del lado contrario o de otra parte, que D1 no permite. Medido: 39 = 14
 *  sin punto en su foto (JQHS… 0801U2, BAHSMCCC4202D 0803Y2) + 25 que tapan
 *  costura/bolsa/cierre (BLCSMMLA2238D 0803O2, BLCSPMLB55xx 0801VK, …).
 *  Antes del arreglo del traductor (lo que cabe antes que la principal cuando
 *  no hay celda) eran 43 + las que la principal tapaba. Un caso nuevo truena.
 *  2026-12-14 (orden de Diego: «subir topes con motivo»): 39 → 104. Los 65 nuevos son todos
 *  de los modelos con foto del 11-dic y casi todos «sin punto en su foto»: las polos de tienda
 *  (PLCSCTPS64, PLCSDTPS64, PLCSCPPJ62, PLCSDPPJ62, PLCSTPCJ6302C) sólo tienen foto de frente,
 *  así que su espalda no tiene dónde dibujarse; el resto es Polo Prime dama. */
/* 2026-12-28 (C2): 104 → 112; los 8 nuevos son de fotos provisionales (sin ellos, 104). */
const TOPE_SIN_LUGAR_OTRO_NIVEL = 112;
const sinLugarOtroNivel: string[] = [];
/** Casos que la regla vieja marcaba y D1/D2 dan por buenos (se informan). */
const cambiosD1 = { b: 0, d: 0, e: 0, g: 0 };

type Celda = {
  fam: string;
  sku: string;
  clave: string;
  fila: string;
  desc: string;
  dibujo: string;
  /** Zona y lado de la celda del ERP (D1); null si el texto no los da. */
  zonaC: string | null;
  ladoC: string | null;
};
const matriz = new Map<string, Celda[]>();
const sinPosicion = new Map<string, Map<string, number>>();
let traducciones = 0;
let avisadas = 0;

for (const [clase, etiqueta, re] of FAMILIAS) {
  const origen = deFamilia(clase, re).find((p) => modeloDeLaFoto(p.sku)) ?? deFamilia(clase, re)[0];
  if (!origen) {
    console.log(`(sin prenda origen con catálogo para ${etiqueta})`);
    continue;
  }
  const usosO = usosDePosicionEnLaPrenda(origen.sku).usos;
  const posO = catalogo(origen.sku).posiciones.filter((p) => !esPosicionDeTexto(p.descripcion));
  for (const fila of FILAS) {
    const k = posO
      .map(claveDe)
      .filter((c) => filaDe(c, origen.sku) === fila)
      .sort((a, b) => (usosO(b) ?? 0) - (usosO(a) ?? 0))[0];
    if (!k) continue;
    const llave = `${etiqueta} · ${fila} (${k} ${descDe(k, origen.sku)})`;
    const celdas: Celda[] = [];
    for (const [claseD, etiquetaD, reD] of FAMILIAS) {
      if (etiquetaD === etiqueta) continue;
      for (const d of deFamilia(claseD, reD)) {
        const r = traducirBordadoAPrenda({ [k]: logo }, origen.sku, {
          id: d.sku,
          modelo: d.sku,
          tallas: d.tallas.slice(0, 1),
        });
        traducciones += 1;
        if (r.estado !== "aplica") {
          const m = sinPosicion.get(`${etiquetaD} ← ${fila}`) ?? new Map<string, number>();
          const motivo = r.motivo.replace(d.descripcion, "…");
          m.set(motivo, (m.get(motivo) ?? 0) + 1);
          sinPosicion.set(`${etiquetaD} ← ${fila}`, m);
          continue;
        }
        const clave = Object.keys(r.elecciones)[0]!;
        const filaD = filaDe(clave, d.sku);
        const desc = descDe(clave, d.sku);
        /* (a) */
        if (!catalogo(d.sku).posiciones.some((p) => claveDe(p) === clave))
          falla(`(a) ${llave} → ${d.sku}: ${clave} no es del catálogo de esa prenda`);
        /* (b) mismo lado y misma zona. D1 (DEFINIDO 2026-11-18): con la celda del
         * ERP de las dos claves —parte (pecho ≈ bolsa, espalda ≈ cuello de atrás),
         * vista y lado—; la fila del mapa sólo si el texto no los da. */
        const cO = celdaDe(origen.sku, k);
        const cD = celdaDe(d.sku, clave);
        const ladoViejo =
          lado(fila) !== "centro" &&
          lado(`${filaD} ${desc}`) !== "centro" &&
          lado(fila) !== lado(`${filaD} ${desc}`);
        const zonaVieja =
          zona(fila) !== zona(filaD) && !(etiquetaD === "gorra" && zona(filaD) === "frente");
        if (cO?.parte && cD && etiquetaD !== "gorra") {
          if (lateral(cO.lado) && lateral(cD.lado) && cO.lado !== cD.lado)
            falla(`(b) ${llave} → ${etiquetaD} ${d.sku}: cambia de lado (${clave} ${desc})`);
          if (
            zonaDeCelda(cO) !== zonaDeCelda(cD) ||
            (cO.vista && cD.vista && cO.vista !== cD.vista)
          )
            falla(
              `(b) ${llave} → ${etiquetaD} ${d.sku}: parte ${cD.parte}/${cD.vista} (${clave} «${filaD}» ${desc})`,
            );
          else if (ladoViejo || zonaVieja) cambiosD1.b += 1;
        } else {
          if (ladoViejo)
            falla(`(b) ${llave} → ${etiquetaD} ${d.sku}: cambia de lado (${clave} ${desc})`);
          if (zonaVieja)
            falla(
              `(b) ${llave} → ${etiquetaD} ${d.sku}: zona ${zona(filaD)} (${clave} «${filaD}» ${desc})`,
            );
        }
        /* (e) D1 + D2 (DEFINIDO 2026-11-18). Candidatas: las de logotipo que el NT
         * ofrece en esa prenda y que no cambian de parte, vista ni lado. */
        const usos = usosDePosicionEnLaPrenda(d.sku).usos;
        const orden = ordenDelTipoDe(d.sku);
        if (cO?.parte && etiquetaD !== "gorra") {
          const compat = catalogo(d.sku)
            .posiciones.filter((p) => !p.filtroNt && !esPosicionDeTexto(p.descripcion))
            .map(claveDe)
            .filter((c) => {
              const x = celdaDe(d.sku, c);
              return !!x && compatibles(cO, x);
            });
          const enCelda = compat.filter((c) => mismoNivel(cO, celdaDe(d.sku, c)!));
          const hermanasViejas = catalogo(d.sku)
            .posiciones.filter((p) => !esPosicionDeTexto(p.descripcion))
            .map(claveDe)
            .filter((c) => filaDe(c, d.sku) === filaD);
          const viejaE =
            (usos(clave) ?? 0) < Math.max(0, ...hermanasViejas.map((c) => usos(c) ?? 0));
          if (enCelda.length) {
            if (!enCelda.includes(clave))
              falla(
                `(e) ${llave} → ${etiquetaD} ${d.sku}: ${clave} fuera de la celda del origen (${enCelda.join(" ")})`,
              );
            else {
              celdaRespetada += 1;
              /* Dentro de la celda (2026-11-18, ronda 3): primero el MISMO ancla
               * con los cm más cercanos a los del origen, luego la principal de
               * la zona (D2), luego que quepa en la foto, el lado y el orden del
               * tipo. Caso: 0803BP «en la costura de la bata» de la camisa → 0801K4
               * «centrado en la bata» de la blusa, no 0803WK «a 6 cm de la bata». */
              const enJuego = enCelda;
              const ladoOrigen = lado(`${fila} ${descDe(k, origen.sku)}`);
              const rangoDe = (c: string) =>
                rangoDeLado(ladoOrigen, lado(`${filaDe(c, d.sku)} ${descDe(c, d.sku)}`));
              const principalZ = principalDeLaZona(cO, d.sku);
              const llaveDe = (c: string) => {
                const x = celdaDe(d.sku, c)!;
                const mismoAncla = x.ancla === cO.ancla;
                return [
                  mismoAncla ? 0 : 1,
                  mismoAncla ? Math.abs((cO.cm ?? 0) - (x.cm ?? 0)) : 0,
                  c === principalZ ? 0 : 1,
                  lugarEnLaFoto(c, d.sku, logo).cabe ? 0 : 1,
                  rangoDe(c),
                  orden(c),
                  -(usos(c) ?? -1),
                ];
              };
              const cmp = (a: number[], b: number[]) => {
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
                return 0;
              };
              const mejor = enJuego.map(llaveDe).sort(cmp)[0]!;
              if (cmp(llaveDe(clave), mejor) !== 0)
                falla(
                  `(e) ${llave} → ${etiquetaD} ${d.sku}: ${clave} en la celda pero no la primera del tipo (${enJuego.join(" ")})`,
                );
              else if (viejaE) cambiosD1.e += 1;
            }
          } else {
            const principal = principalDeLaZona(cO, d.sku);
            const casiCelda = compat.some((c) => {
              const x = celdaDe(d.sku, c)!;
              return (
                x.parte === cO.parte &&
                (x.nivel ?? null) === (cO.nivel ?? null) &&
                lateral(cO.lado) &&
                !lateral(x.lado)
              );
            });
            /* Cierre ronda 3: la principal manda si cabe en la foto o si nada cabe;
             * si está tapada y otra compatible cabe, gana la que cabe. */
            const principalCabe = !!principal && lugarEnLaFoto(principal, d.sku, logo).cabe;
            const algunaCabe = compat.some((c) => lugarEnLaFoto(c, d.sku, logo).cabe);
            if (
              principal &&
              compat.includes(principal) &&
              !casiCelda &&
              clave !== principal &&
              (principalCabe || !algunaCabe)
            )
              falla(
                `(e) ${llave} → ${etiquetaD} ${d.sku}: sin la celda del origen, ${clave} y no la principal del tipo ${principal}`,
              );
            else if (viejaE) cambiosD1.e += 1;
          }
        }
        /* Regla vieja (la más usada de la fila): sólo si el texto del origen no da su parte. */
        const hermanas = catalogo(d.sku)
          .posiciones.filter((p) => !esPosicionDeTexto(p.descripcion))
          .map(claveDe)
          .filter((c) => filaDe(c, d.sku) === filaD);
        /* «entre las que caben» (encabezado): las que se dibujan en su foto
         * sin tapar obstáculos; si ninguna cabe, todas. Y del lado que pide el
         * origen (centrado → centradas; lateral → su lado), si hay. */
        const caben = hermanas.filter((c) => lugarEnLaFoto(c, d.sku, logo).cabe);
        const enJuego = caben.length ? caben : hermanas;
        const ladoOrigen = lado(`${fila} ${descDe(k, origen.sku)}`);
        const rangoDe = (c: string) =>
          rangoDeLado(ladoOrigen, lado(`${filaD} ${descDe(c, d.sku)}`));
        const mejorRango = Math.min(...enJuego.map(rangoDe));
        const max = Math.max(
          ...enJuego.filter((c) => rangoDe(c) === mejorRango).map((c) => usos(c) ?? 0),
        );
        /* La gorra lleva clave FIJA en el .md (0803M1/M2/M0, Diego 2026-10-15) y
         * desde el 2026-10-23 no recibe nada de «aplicar a todas». */
        if (!cO?.parte && etiquetaD !== "gorra" && (usos(clave) ?? 0) < max)
          falla(
            `(e) ${llave} → ${etiquetaD} ${d.sku}: ${clave} (${usos(clave)} usos) y no la más usada de «${filaD}» (${max})`,
          );
        /* (c) dónde se dibuja. Si ninguna candidata cabía, la traducción lo
         * avisa (`fueraDeLaFoto`): sigue contando como falla, con la marca. */
        const conAviso = r.fueraDeLaFoto.some((f) => f.clave === clave)
          ? " [ninguna cabe · avisa]"
          : "";
        if (conAviso) avisadas += 1;
        const dib = posicionesParaDibujar({ [clave]: logo }, d.sku)[0];
        let dibujo = "sin dibujo";
        if (dib) {
          dibujo = dib.medidaEnLaFoto ? "modelo" : "familia";
          const obst = dib.vista ? medidasDeLaVista(d.sku, dib.vista)?.obstaculos : undefined;
          const z = claveDeZona(dib.calibradaPara ?? dib.nombre);
          const tap = obstaculosTapados(
            z,
            { x: dib.xPct, y: dib.yPct, ancho: dib.anchoMaxPct / 0.9 },
            obst,
          );
          const celdaConAviso =
            !!conAviso && !!cO?.parte && !!cD && mismoNivel(cO, cD) && caben.length > 0;
          const celdaSinLugar =
            !!conAviso && !!cO?.parte && !!cD && mismoNivel(cO, cD) && caben.length === 0;
          const otroNivelSinLugar = !!conAviso && !celdaSinLugar && !celdaConAviso;
          for (const o of tap) {
            /* D1: el origen va SOBRE la bolsa y la celda destino es la bolsa. */
            if (o.tipo === "bolsa" && cO?.parte === "bolsa" && cD?.parte === "bolsa") {
              porDisenoBolsa += 1;
              continue;
            }
            if (celdaConAviso) {
              porDisenoCelda += 1;
              continue;
            }
            if (celdaSinLugar) {
              sinLugarEnElDibujo.push(`${llave} → ${etiquetaD} ${d.sku}: ${clave} tapa ${o.tipo}`);
              continue;
            }
            if (otroNivelSinLugar) {
              sinLugarOtroNivel.push(`${llave} → ${etiquetaD} ${d.sku}: ${clave} tapa ${o.tipo}`);
              continue;
            }
            falla(
              `(c) ${llave} → ${etiquetaD} ${d.sku}: ${clave} tapa ${o.tipo} en ${dib.vista}${conAviso}`,
            );
          }
        } else if (
          modeloDeLaFoto(d.sku) &&
          !!conAviso &&
          !!cO?.parte &&
          !!cD &&
          mismoNivel(cO, cD) &&
          caben.length === 0
        )
          sinLugarEnElDibujo.push(
            `${llave} → ${etiquetaD} ${d.sku}: ${clave} sin punto en su foto`,
          );
        else if (modeloDeLaFoto(d.sku) && !!conAviso)
          sinLugarOtroNivel.push(`${llave} → ${etiquetaD} ${d.sku}: ${clave} sin punto en su foto`);
        else if (modeloDeLaFoto(d.sku))
          falla(
            `(c) ${llave} → ${etiquetaD} ${d.sku}: ${clave} no se dibuja en su foto${conAviso}`,
          );
        celdas.push({
          fam: etiquetaD,
          sku: d.sku,
          clave,
          fila: filaD,
          desc,
          dibujo,
          zonaC: zonaDeCelda(cD),
          ladoC: cD?.lado ?? null,
        });
      }
    }
    matriz.set(llave, celdas);
  }
}

/* (f) CASOS DEL 2026-11-02 · la equivalencia mira la foto y el lado. */
const caso = (ok: boolean, que: string) => (ok ? null : falla(`(f) ${que}`));
caso(rangoDeLado("centro", "centro") < rangoDeLado("centro", "izq"), "centrado prefiere centrada");
caso(rangoDeLado("izq", "izq") < rangoDeLado("izq", "centro"), "lateral conserva su lado");
caso(
  rangoDeLado("izq", "centro") < rangoDeLado("izq", "der"),
  "lateral nunca cambia de lado antes",
);
{
  /* Camisa · espalda centrada (0803R0) → filipina FICSCC0L2808U: antes
   * 0801ZY, que no se dibuja en su foto. FICS000B5502U (ventila en la
   * espalda, ninguna centrada cabe) pasó a «para revisar» el 2026-11-13: (h). */
  const camisa =
    deFamilia("PT_CAMISA").find((p) => modeloDeLaFoto(p.sku)) ?? deFamilia("PT_CAMISA")[0];
  for (const sku of ["FICSCC0L2808U"]) {
    if (
      !camisa ||
      !conCatalogo(sku) ||
      !catalogo(camisa.sku).posiciones.some((p) => claveDe(p) === "0803R0")
    ) {
      caso(false, `falta el caso ${sku} (origen 0803R0 de camisa)`);
      continue;
    }
    const r = traducirBordadoAPrenda({ "0803R0": logo }, camisa.sku, {
      id: sku,
      modelo: sku,
      tallas: [],
    });
    if (r.estado !== "aplica") {
      caso(false, `${sku}: no aplica (${r.motivo})`);
      continue;
    }
    const c = Object.keys(r.elecciones)[0]!;
    const desc = descDe(c, sku);
    caso(
      lugarEnLaFoto(c, sku, logo).cabe === true || r.fueraDeLaFoto.length === 1,
      `${sku}: ${c} fuera de la foto sin aviso`,
    );
    caso(
      lado(`${filaDe(c, sku)} ${desc}`) === "centro" ||
        !catalogo(sku).posiciones.some(
          (p) =>
            filaDe(claveDe(p), sku) === filaDe(c, sku) &&
            lado(`${filaDe(c, sku)} ${p.descripcion}`) === "centro" &&
            !esPosicionDeTexto(p.descripcion),
        ),
      `${sku}: espalda centrada cae lateral (${c} ${desc})`,
    );
  }
}

/* (g) CASO DEL 2026-11-04 (Diego) · espalda centrada → prenda sin espalda
 * centrada en el ERP (pantalones de chef: «parte trasera izquierda/derecha»):
 * queda «para revisar» con su motivo, no cae a un lado. Y un origen lateral
 * nunca recibe ese motivo. */
let sinEspaldaCentrada = 0;
{
  const camisa =
    deFamilia("PT_CAMISA").find((p) => modeloDeLaFoto(p.sku)) ?? deFamilia("PT_CAMISA")[0];
  if (!camisa) caso(false, "(g) sin camisa de origen");
  else
    for (const d of deFamilia("PT_RESTAUR")) {
      /* D1 (DEFINIDO 2026-11-18): «espalda» es la PARTE del texto del ERP (espalda
       * o parte de atrás del cuello), no la fila del mapa: la parte trasera del
       * gorro de chef o del mandil no es la espalda de una camisa. */
      const espaldas = catalogo(d.sku).posiciones.filter((p) => {
        if (p.filtroNt || esPosicionDeTexto(p.descripcion)) return false;
        const c = celdaDe(d.sku, claveDe(p));
        return !!c?.parte && grupoDeParte(c.parte) === "espalda";
      });
      const conCentrada = espaldas.some((p) => !lateral(celdaDe(d.sku, claveDe(p))?.lado));
      const espaldasFila = catalogo(d.sku).posiciones.filter(
        (p) => !esPosicionDeTexto(p.descripcion) && zona(filaDe(claveDe(p), d.sku)) === "espalda",
      );
      const conCentradaFila = espaldasFila.some(
        (p) => lado(`${filaDe(claveDe(p), d.sku)} ${p.descripcion}`) === "centro",
      );
      if (espaldasFila.length && conCentradaFila && !conCentrada) cambiosD1.g += 1;
      const r = traducirBordadoAPrenda({ "0803R0": logo }, camisa.sku, {
        id: d.sku,
        modelo: d.sku,
        tallas: [],
      });
      const motivo = r.estado === "revisar" ? r.motivo : "";
      if ((espaldas.length || espaldasFila.length) && !conCentrada) {
        sinEspaldaCentrada += 1;
        caso(
          motivo === SIN_ESPALDA_CENTRADA,
          `(g) ${d.sku} sin espalda centrada: ${r.estado === "aplica" ? `se colocó en ${Object.keys(r.elecciones)[0]}` : motivo}`,
        );
      } else if (conCentrada)
        caso(
          motivo !== SIN_ESPALDA_CENTRADA,
          `(g) ${d.sku} tiene espalda centrada y se mandó a revisar`,
        );
      const lat = traducirBordadoAPrenda({ "0803Q3": logo }, camisa.sku, {
        id: d.sku,
        modelo: d.sku,
        tallas: [],
      });
      caso(
        lat.estado !== "revisar" || lat.motivo !== SIN_ESPALDA_CENTRADA,
        `(g) ${d.sku}: un origen lateral recibió el motivo de espalda centrada`,
      );
    }
  caso(sinEspaldaCentrada > 0, "(g) no se encontró ninguna prenda sin espalda centrada");
  /* (h) 2026-11-13 · Espalda centrada que existe en el ERP pero no cabe en la
   * foto (ventila de la filipina FICS000B5502U): queda para revisar, no se
   * coloca donde no se ve. */
  if (camisa) {
    const ventila = traducirBordadoAPrenda({ "0803R0": logo }, camisa.sku, {
      id: "FICS000B5502U",
      modelo: "FICS000B5502U",
      tallas: [],
    });
    caso(
      ventila.estado === "revisar" && ventila.motivo === ESPALDA_CENTRADA_NO_CABE,
      `(h) FICS000B5502U espalda centrada sin lugar en la foto: ${ventila.estado === "aplica" ? `se colocó en ${Object.keys(ventila.elecciones)[0]}` : ventila.motivo}`,
    );
  }
}

/* (i) I6 · NIVEL DEL ORIGEN + D3 POR POSICIÓN (Diego, DEFINIDO 2026-11-18).
 * Origen: la camisa con foto; una espalda de cada nivel (canesú, centro,
 * relativo a otro logo, baja). Destinos: un SKU por modelo con foto.
 *   I6a · si el destino tiene esa celda en BORDADO de LOGOTIPO (lo que la
 *         traducción puede ofrecer: sin texto, sin DTF/vinil, sin lo que el NT
 *         veta, sin cambiar de lado), la traducción cae en ese nivel;
 *   I6b · D3: con espalda centrada + pecho izquierdo en el mismo juego, si la
 *         espalda no tiene equivalente queda en `paraRevisar` SOLA y el pecho
 *         sí se aplica; nunca se calla. */
const i6 = { traducidas: 0, enNivel: 0, sinNivel: 0, paraRevisar: 0, enteras: 0, d3: 0 };
{
  const camisa =
    deFamilia("PT_CAMISA").find((p) => modeloDeLaFoto(p.sku)) ?? deFamilia("PT_CAMISA")[0];
  const skus = new Map<string, string>();
  for (const p of PRENDAS) {
    const m = p.foto || p.sku.slice(0, 13);
    if (FOTOS[m] && !skus.has(m)) skus.set(m, p.sku);
  }
  if (!camisa) caso(false, "(i) sin camisa de origen");
  else {
    const espaldas = catalogo(camisa.sku)
      .posiciones.filter((p) => !p.filtroNt && !esPosicionDeTexto(p.descripcion))
      .map(claveDe)
      .map((c) => [c, celdaDe(camisa.sku, c)] as const)
      .filter(([, c]) => c?.parte === "espalda" && c.nivel);
    const porNivel = new Map<string, string>();
    /* Una por nivel; la centrada antes que la lateral. */
    for (const [c, x] of espaldas) {
      const previa = porNivel.get(x!.nivel!);
      if (!previa || (lateral(celdaDe(camisa.sku, previa)?.lado) && !lateral(x!.lado)))
        porNivel.set(x!.nivel!, c);
    }
    const pecho = principalesDelTipoDeSku(camisa.sku)?.zonas.pechoIzq.clave ?? null;
    caso(
      porNivel.size >= 3,
      `(i) la camisa trae ${porNivel.size} niveles de espalda (se esperan ≥ 3)`,
    );
    for (const [nivel, clave] of porNivel) {
      const cO = celdaDe(camisa.sku, clave)!;
      for (const sku of skus.values()) {
        if (sku === camisa.sku || /^GO/.test(sku) || !conCatalogo(sku)) continue;
        const r = traducirBordadoAPrenda({ [clave]: logo }, camisa.sku, {
          id: sku,
          modelo: sku,
          tallas: ["M"],
        });
        if (r.estado !== "aplica") {
          i6.enteras += 1;
          continue;
        }
        if (r.paraRevisar.some((x) => x.de === clave)) {
          i6.paraRevisar += 1;
          continue;
        }
        const t = r.traducciones.find((x) => x.de === clave);
        if (!t) {
          caso(false, `(i) I6b ${sku} ← ${clave}: ni traducida ni en paraRevisar`);
          continue;
        }
        i6.traducidas += 1;
        const cD = celdaDe(sku, t.a);
        const tiene = catalogo(sku)
          .posiciones.filter((p) => !p.filtroNt && !esPosicionDeTexto(p.descripcion))
          .some((p) => mismoNivel(cO, celdaDe(sku, claveDe(p))!));
        if (cD && mismoNivel(cO, cD)) i6.enNivel += 1;
        else if (tiene)
          caso(
            false,
            `(i) I6a ${sku} ← ${clave}(${nivel}): ${t.a} (${cD?.parte}/${cD?.nivel}) teniendo la celda`,
          );
        else i6.sinNivel += 1;
      }
    }
    /* I6b · D3 por posición: espalda centrada + pecho en el mismo juego. */
    const centrada = porNivel.get("canesu") ?? [...porNivel.values()][0]!;
    if (pecho)
      for (const sku of skus.values()) {
        if (sku === camisa.sku || /^GO/.test(sku) || !conCatalogo(sku)) continue;
        const r = traducirBordadoAPrenda({ [centrada]: logo, [pecho]: logo }, camisa.sku, {
          id: sku,
          modelo: sku,
          tallas: ["M"],
        });
        if (r.estado !== "aplica") continue;
        const espaldaRevisar = r.paraRevisar.some((x) => x.de === centrada);
        const espaldaPuesta = r.traducciones.some((x) => x.de === centrada);
        const pechoPuesto = r.traducciones.some((x) => x.de === pecho);
        caso(espaldaRevisar !== espaldaPuesta, `(i) I6b ${sku}: la espalda ni se puso ni se avisó`);
        if (espaldaRevisar) {
          i6.d3 += 1;
          caso(
            pechoPuesto,
            `(i) I6b ${sku}: D3 · la espalda fue a revisar y el pecho no se aplicó`,
          );
        }
      }
  }
  console.log(
    `\n(i) I6 · espalda por nivel desde la camisa: ${i6.traducidas} traducidas (${i6.enNivel} en su nivel, ${i6.sinNivel} sin ese nivel en el destino), ${i6.paraRevisar} en paraRevisar, ${i6.enteras} prenda entera a revisar · D3: ${i6.d3} espaldas a revisar con el pecho aplicado`,
  );
}

/* (j) REGRESIONES DEL 2026-11-18 (casos reales, METRICAS.md de la ola de calibración). */
{
  const pecho = (origen: string, k: string, destino: string, prohibida: RegExp, que: string) => {
    if (!conCatalogo(destino) || !conCatalogo(origen))
      return caso(false, `(j) falta ${origen}/${destino}`);
    const r = traducirBordadoAPrenda({ [k]: logo }, origen, {
      id: destino,
      modelo: destino,
      tallas: ["M"],
    });
    const a = r.estado === "aplica" ? (r.traducciones[0]?.a ?? "") : "";
    const cD = a ? celdaDe(destino, a) : null;
    caso(
      r.estado === "aplica" && !!cD && !prohibida.test(`${cD.parte}`),
      `(j) ${que}: ${origen} ${k} → ${destino} ${a || (r.estado === "revisar" ? r.motivo : "")} (${cD?.parte}/${cD?.lado})`,
    );
  };
  /* Pecho derecho de la camisa («LADO DERECHO CENTRADO AL LOGOTIPO DEL LADO
   * IZQUIERDO», salía lado «centro») caía en «PIERNA DER.» del overol. */
  pecho("CACSML0A2138C", "08012S", "OVISMLCA6811C", /^(?!pecho$|bolsa$)/, "pecho derecho → overol");
  pecho("CACSML0A2138C", "08012S", "OVISMLCA2030C", /^(?!pecho$|bolsa$)/, "pecho derecho → overol");
  /* Blusa pescador: 0803R6 «LADO DERECHO A 5CM DE LA BASTILLA» salía «espalda». */
  pecho(
    "CACSML0A2138C",
    "0803O2",
    "BLCSPMLB5501D",
    /^(?!pecho$|bolsa$)/,
    "pecho derecho → blusa pescador",
  );
  /* 08015E (chamarra) no existe en pvcatloxlin para PT_CAMISA: el NT no la ofrece. */
  pecho(
    "CACSML0A2138C",
    "0803O2",
    "CAVSML0F4307C",
    /^(?!pecho$|bolsa$)/,
    "pecho derecho → línea de oro",
  );
  pecho("CACSML0A2138C", "0803O2", "PLCSTPCJ6316C", /^(?!pecho$|bolsa$)/, "pecho derecho → polo");
  const c = celdaDe("CACSML0A2138C", "08012S");
  caso(c?.lado === "der", `(j) 08012S de camisa: lado ${c?.lado} (debe ser der)`);
  const r6 = celdaDe("BLCSPMLB5501D", "0803R6");
  caso(
    r6?.parte === "frente-inferior",
    `(j) 0803R6 de blusa: parte ${r6?.parte} (debe ser frente-inferior)`,
  );
}

/* (d) alineación dentro de cada familia + la matriz resumida */
console.log("\nMATRIZ origen → destino (clave · descripción del ERP · prendas · dibujo)");
for (const [llave, celdas] of matriz) {
  console.log(`\n${llave}`);
  const porFam = new Map<string, Celda[]>();
  for (const c of celdas) porFam.set(c.fam, [...(porFam.get(c.fam) ?? []), c]);
  for (const [fam, cs] of porFam) {
    const zonasF = new Set(cs.map((c) => zona(c.fila)));
    const ladosF = new Set(
      cs.map((c) => lado(`${c.fila} ${c.desc}`)).filter((l) => l !== "centro"),
    );
    /* D1 (DEFINIDO 2026-11-18): zona y lado de la celda del ERP cuando todas la tienen. */
    const conCelda = cs.every((c) => c.zonaC);
    const zonas = conCelda ? new Set(cs.map((c) => c.zonaC)) : zonasF;
    const lados = conCelda ? new Set(cs.map((c) => c.ladoC).filter((l) => lateral(l))) : ladosF;
    if (zonas.size > 1 || lados.size > 1)
      falla(`(d) ${llave} → ${fam}: desalineada (${[...zonas].join("/")} ${[...lados].join("/")})`);
    else if (zonasF.size > 1 || ladosF.size > 1) cambiosD1.d += 1;
    const grupos = new Map<string, Celda[]>();
    for (const c of cs) {
      const g = `${c.clave} ${c.desc}`;
      grupos.set(g, [...(grupos.get(g) ?? []), c]);
    }
    const modelo = cs.filter((c) => c.dibujo === "modelo").length;
    const txt = [...grupos]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([g, v]) => `${g} ×${v.length}`)
      .join(" | ");
    console.log(`   ${fam.padEnd(20)} ${txt}  [modelo ${modelo}/${cs.length}]`);
  }
}

console.log("\nSIN POSICIÓN DEL CATÁLOGO (destino ← fila de origen: motivo ×prendas)");
for (const [k, m] of sinPosicion)
  for (const [motivo, n] of m) console.log(`   ${k}: ${motivo} ×${n}`);
for (const x of sinLugarEnElDibujo)
  console.log(`  aviso (c) celda conservada sin lugar en el dibujo: ${x}`);
if (sinLugarEnElDibujo.length > TOPE_SIN_LUGAR_EN_EL_DIBUJO)
  falla(
    `(c) ${sinLugarEnElDibujo.length} traducciones en su celda sin lugar en el dibujo (tope declarado ${TOPE_SIN_LUGAR_EN_EL_DIBUJO}): hay casos nuevos`,
  );
for (const x of sinLugarOtroNivel)
  console.log(`  aviso (c) destino sin el nivel del origen y sin lugar en el dibujo: ${x}`);
if (sinLugarOtroNivel.length > TOPE_SIN_LUGAR_OTRO_NIVEL)
  falla(
    `(c) ${sinLugarOtroNivel.length} traducciones sin el nivel del origen ni lugar en el dibujo (tope declarado ${TOPE_SIN_LUGAR_OTRO_NIVEL}): hay casos nuevos`,
  );

console.log(
  `\nD1/D2 (DEFINIDO 2026-11-18): ${celdaRespetada} traducciones en la celda del origen · ${cambiosD1.b} (b), ${cambiosD1.d} (d), ${cambiosD1.e} (e) y ${cambiosD1.g} (g) que la regla vieja marcaba y D1/D2 dan por buenas · ${porDisenoBolsa} (c) logotipo sobre la bolsa por diseño · ${porDisenoCelda} (c) la celda del origen no cabe en la foto, otra de la fila sí: se conserva el nivel y se avisa`,
);
console.log(
  `\n${fallas ? " FALLA" : "  ok  "}  ${traducciones} traducciones revisadas (a–j), ${fallas} fallas ${JSON.stringify([...porTipo])} · ${avisadas} (c) sin subposición que quepa, con aviso · ${sinEspaldaCentrada} (g) sin espalda centrada, para revisar`,
);
process.exitCode = fallas ? 1 : 0;
