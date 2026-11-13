import type { Eleccion } from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import type { PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { derivarTamano, type TipoLogotipo } from "@/lib/logo-compilador";
import { esPosicionDeTexto, posicionDeClave, usosDeClave } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { normalizarClase } from "@/lib/erp/familia";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { ladoDeLaDescripcion, lugarEnLaFoto, rangoDeLado } from "@/lib/erp/lugar-en-la-foto";
import {
  NOMBRE_DE_REGION,
  indiceDesdeRegiones,
  mismaRegion,
  parsearEquivalencias,
  type Equivalencias,
} from "@/lib/erp/equivalencias-de-posicion";
import {
  cabeEnLaPosicion,
  excedeLaMedida,
  logoMedido,
  medidaDelCatalogo,
  type MedidaDelLogo,
} from "@/lib/erp/medida-de-la-posicion";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» SIN COLOCAR A CIEGAS · puro.
 *
 * Cierra el defecto de `bordado-para-todas.ts` rama «misma-posicion»: a otra
 * familia se le copiaban las MISMAS claves de posición (una gorra recibía
 * `0803OO`, pecho de camisa). Aquí cada posición de origen se traduce:
 *
 *   1. clave de origen → su fila del estudio (`posicionDeClave`, con el SKU de
 *      origen);
 *   2. fila → regiones del ERP de la clase destino (`posiciones-por-familia.md`,
 *      SUPOSICIÓN de mostrador por validar con Bordados, ver
 *      `equivalencias-de-posicion.ts`);
 *   3. región → posiciones REALES de la prenda destino (`posicionesDeLaPrenda`,
 *      pvuPosicionPrenda), del tipo del bordado (logotipo sin «TEXTO», texto
 *      sólo «TEXTO», `UscImagenPrendaPosicion.cs`), la más usada primero;
 *   4. medida: tiene que caber en TODAS las tallas de la partida
 *      (`ValidaMedidaPosicionTalla`, `ManualMedidasEditor.cs:2797-2869`). Si no
 *      cabe en ninguna, se propone el mayor tamaño proporcional que sí cabe en
 *      la más usada, y su tamaño del ERP (`CalculaTamanoLogotipo`,
 *      `ManualMedidasEditor.cs:1828-1899`, `derivarTamano`).
 *
 * Sin equivalencia, sin catálogo, o sin medida que quepa: la prenda entera
 * queda «para revisar» con su motivo. No se coloca una parte y se calla la otra. */

export type AjusteDeTamano = {
  clave: string;
  antes: MedidaDelLogo;
  propuesto: MedidaDelLogo;
};

export type ResultadoDePrenda =
  | {
      partidaId: string;
      estado: "aplica";
      elecciones: Record<string, Eleccion>;
      /** origen → destino, para enseñarlo. */
      traducciones: { de: string; a: string; nombre: string }[];
      ajustes: AjusteDeTamano[];
      /** Las que ninguna candidata dejaba en la foto sin tapar nada: se puso la
       *  más usada y se avisa (2026-11-02). */
      fueraDeLaFoto: { clave: string; motivo: string }[];
    }
  | { partidaId: string; estado: "revisar"; motivo: string };

export type PrendaDestino = { id: string; modelo: string; tallas: readonly string[] };

/* ── CARGA DEL .md ──────────────────────────────────────────────────────── */

function textoDelMd(): string {
  try {
    /* Vite lo resuelve al compilar (app y servidor). */
    const m = import.meta.glob("../../../reglas/posiciones-por-familia.md", {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    const t = Object.values(m)[0];
    if (typeof t === "string") return t;
  } catch {
    /* Fuera de Vite (tsx, evals): se lee del disco. */
  }
  const fs = (
    globalThis as {
      process?: {
        getBuiltinModule?: (n: string) => { readFileSync: (u: URL, e: string) => string };
      };
    }
  ).process?.getBuiltinModule?.("node:fs");
  if (!fs) throw new Error("posiciones-por-familia.md no se pudo cargar");
  return fs.readFileSync(
    new URL("../../../reglas/posiciones-por-familia.md", import.meta.url),
    "utf8",
  );
}

let cargadas: Equivalencias | null = null;
/** Las equivalencias del .md, validadas una vez. Lanza con la línea si está mal. */
export function equivalenciasVigentes(): Equivalencias {
  cargadas ??= parsearEquivalencias(textoDelMd(), indiceDesdeRegiones());
  return cargadas;
}

/* ── TRADUCCIÓN ─────────────────────────────────────────────────────────── */

const claveDe = (p: PosicionDelCatalogo) => `${p.linea}${p.sublinea}${p.clave}`;
const usos = (p: PosicionDelCatalogo) => usosDeClave(`${p.sublinea}${p.clave}`) ?? -1;
const regionDe = (p: PosicionDelCatalogo) =>
  p.idRegion != null ? (NOMBRE_DE_REGION.get(p.idRegion) ?? "") : "";

const medidaDe = (e: Eleccion): MedidaDelLogo | null =>
  logoMedido(e.arte?.anchoCm ?? null, e.arte?.altoCm ?? null);

const cabe = (logo: MedidaDelLogo, clave: string, tallas: readonly string[], sku: string) =>
  cabeEnLaPosicion(logo, tallas, (t) => medidaDelCatalogo(clave, t, sku)).cabe;

/** El mayor tamaño proporcional al logotipo que cabe en todas las tallas, a la
 *  décima de cm hacia abajo. `null` si ni a 1 cm cabe. */
export function tamanoQueCabe(
  logo: MedidaDelLogo,
  clave: string,
  tallas: readonly string[],
  sku: string,
): MedidaDelLogo | null {
  const ok = (f: number) =>
    tallas.every((t) => {
      const m = medidaDelCatalogo(clave, t, sku);
      return (
        !m || excedeLaMedida({ anchoCm: logo.anchoCm * f, altoCm: logo.altoCm * f }, m) !== true
      );
    });
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  const abajo = (x: number) => Math.floor(x * 10) / 10;
  const p = { anchoCm: abajo(logo.anchoCm * lo), altoCm: abajo(logo.altoCm * lo) };
  if (Math.max(p.anchoCm, p.altoCm) < 1 || !cabe(p, clave, tallas, sku)) return null;
  return p;
}

/** Motivo de «para revisar» cuando el origen es una espalda centrada y el
 *  destino sólo tiene espaldas laterales en el ERP (Diego, 2026-11-04). */
export const SIN_ESPALDA_CENTRADA =
  "Esta prenda no tiene espalda centrada en el ERP: elige la posición";
/** 2026-11-13 · La prenda sí tiene espalda centrada en el ERP, pero en su foto
 *  ninguna cabe (la filipina de restaurante FICS000B5502U lleva una ventila a
 *  lo largo de la espalda): no se pone donde no se ve; la colaboradora elige. */
export const ESPALDA_CENTRADA_NO_CABE =
  "En la espalda de esta prenda no cabe el logotipo centrado: elige la posición";
const esEspalda = (fila: string) => /espalda|atr[aá]s/i.test(fila);

const TAMANO_DE_ID = { 4: "chico", 3: "mediano", 2: "grande", 1: "grande" } as const;

/** Traduce el juego de bordados del origen a UNA prenda de otra familia. */
export function traducirBordadoAPrenda(
  juego: Readonly<Record<string, Eleccion>>,
  skuOrigen: string,
  destino: PrendaDestino,
  equivalencias: Equivalencias = equivalenciasVigentes(),
): ResultadoDePrenda {
  const revisar = (motivo: string): ResultadoDePrenda => ({
    partidaId: destino.id,
    estado: "revisar",
    motivo,
  });
  const prenda = PRENDAS.find(
    (p) => p.sku.trim().toUpperCase() === destino.modelo.trim().toUpperCase(),
  );
  const clase = normalizarClase(prenda?.clase ?? "");
  const tabla = equivalencias.clases[clase];
  const nombre = prenda?.descripcion ?? destino.modelo;
  if (!tabla)
    return revisar(
      `No hay equivalencias de posición para la familia ${clase || "sin clase"} (${nombre}). Pide a Bordados que la agreguen.`,
    );
  if (tabla.sinEquivalencias) return revisar(`${tabla.nombre}: ${tabla.sinEquivalencias}.`);
  const catalogo = posicionesDeLaPrenda(destino.modelo, { soloBordado: true });
  if (catalogo.origen !== "catalogo-de-la-prenda")
    return revisar(`${nombre}: esta prenda no tiene posiciones dadas de alta en el ERP.`);
  const tallas = [...new Set(destino.tallas.map((t) => t.trim().toUpperCase()).filter(Boolean))];
  const usosDeLaPrenda = usosDePosicionEnLaPrenda(destino.modelo, tallas[0]).usos;
  const usosEnDestino = (clave: string) => usosDeLaPrenda(clave) ?? -1;

  const elecciones: Record<string, Eleccion> = {};
  const traducciones: { de: string; a: string; nombre: string }[] = [];
  const ajustes: AjusteDeTamano[] = [];
  const fueraDeLaFoto: { clave: string; motivo: string }[] = [];
  const catalogoOrigen = posicionesDeLaPrenda(skuOrigen, { soloBordado: true }).posiciones;
  for (const [claveOrigen, e] of Object.entries(juego)) {
    const fila = posicionDeClave(claveOrigen, skuOrigen)?.nombre;
    if (!fila) return revisar(`No se reconoce la posición de origen ${claveOrigen}.`);
    const eq = tabla.filas[fila];
    if (!eq || (eq.regiones.length === 0 && eq.claves.length === 0))
      return revisar(
        `«${fila}» no tiene equivalente en ${tabla.nombre.toLowerCase()}${eq?.nota ? `: ${eq.nota}` : ""}.`,
      );
    const esTexto = !e.logo && !!e.texto.texto.trim();
    const delTipo = catalogo.posiciones.filter((p) => esPosicionDeTexto(p.descripcion) === esTexto);
    const porClave = delTipo.filter((p) => eq.claves.includes(claveDe(p)));
    const enLaFila = (p: PosicionDelCatalogo) =>
      posicionDeClave(claveDe(p), destino.modelo)?.nombre === fila;
    let candidatas = porClave;
    /* La misma fila del mapa (la clasificación con que la pantalla agrupa sus
     * subposiciones) antes que la región del .md. */
    if (candidatas.length === 0) candidatas = delTipo.filter(enLaFila);
    if (candidatas.length === 0)
      for (const reg of eq.regiones) {
        candidatas = delTipo.filter((p) => mismaRegion(reg, regionDe(p)));
        if (candidatas.length) break;
      }
    /* 2026-10-26 (Diego: «que se apliquen correctamente las clasificaciones y
     * sus subposiciones»). Una región del ERP («Lado izquierdo») junta el pecho
     * y la parte baja de ese lado: un pecho izquierdo caía en «PARTE INFERIOR
     * IZQUIERDA» de la polo. Primero las de la MISMA fila del mapa que el
     * origen en esta prenda; sólo si ninguna lo es, la región entera. */
    const mismaFila = candidatas.filter(enLaFila);
    if (mismaFila.length) candidatas = mismaFila;
    /* Y entre ellas, la subposición MÁS USADA DE ESTA PRENDA (popularidad del
     * ERP por modelo/genérico, `usosDePosicionEnLaPrenda`), no la del ranking
     * general: una blusa recibía 08011V (85 usos) en lugar de su 0801… de 42 692. */
    candidatas = [...candidatas].sort(
      (a, b) => usosEnDestino(claveDe(b)) - usosEnDestino(claveDe(a)) || usos(b) - usos(a),
    );
    /* 2026-11-02 · De un origen centrado (sin izquierda/derecha en el ERP), las
     * centradas antes que las laterales; de uno lateral, su mismo lado. Y entre
     * ellas, primero las que SE DIBUJAN en la foto de ese modelo sin tapar
     * botones, costura, etiqueta… (`lugarEnLaFoto`). Si ninguna cabe queda la
     * más usada y se avisa en `fueraDeLaFoto`. Orden estable: dentro de cada
     * grupo sigue mandando el uso. */
    const descOrigen = catalogoOrigen.find((p) => claveDe(p) === claveOrigen)?.descripcion ?? "";
    const ladoO = ladoDeLaDescripcion(`${fila} ${descOrigen}`);
    const filaD = (p: PosicionDelCatalogo) =>
      posicionDeClave(claveDe(p), destino.modelo)?.nombre ?? "";
    const rango = (p: PosicionDelCatalogo) =>
      rangoDeLado(ladoO, ladoDeLaDescripcion(`${filaD(p)} ${p.descripcion}`));
    const lugar = new Map(
      candidatas.map((p) => [claveDe(p), lugarEnLaFoto(claveDe(p), destino.modelo, e)]),
    );
    const enFoto = (p: PosicionDelCatalogo) => (lugar.get(claveDe(p))!.cabe ? 0 : 1);
    candidatas.sort((a, b) => enFoto(a) - enFoto(b) || rango(a) - rango(b));
    if (candidatas.length === 0)
      return revisar(
        `${nombre} no tiene en el ERP ${esTexto ? "una posición de texto" : "una posición de logotipo"} en ${eq.regiones.join(" / ") || eq.claves.join(" / ")} (equivale a «${fila}»).`,
      );
    /* 2026-11-04 (Diego) · Un logotipo CENTRADO de espalda no se manda a un
     * lado: si el destino no tiene en el ERP ninguna subposición de espalda
     * centrada (los pantalones de chef sólo tienen «parte trasera izquierda /
     * derecha»), la prenda queda para revisar y la colaboradora elige. */
    if (esEspalda(fila) && ladoO === "centro" && !candidatas.some((p) => rango(p) === 0))
      return revisar(SIN_ESPALDA_CENTRADA);
    if (
      esEspalda(fila) &&
      ladoO === "centro" &&
      !candidatas.some((p) => rango(p) === 0 && lugar.get(claveDe(p))!.cabe)
    )
      return revisar(ESPALDA_CENTRADA_NO_CABE);
    const logo = medidaDe(e);
    let elegida = candidatas[0]!;
    let copia: Eleccion = { ...e };
    if (logo) {
      const queCabe = candidatas.find((p) => cabe(logo, claveDe(p), tallas, destino.modelo));
      if (queCabe) elegida = queCabe;
      else {
        const prop = tamanoQueCabe(logo, claveDe(elegida), tallas, destino.modelo);
        if (!prop)
          return revisar(
            `El logotipo de «${fila}» no cabe en ${nombre} (tallas ${tallas.join(", ")}) ni reducido.`,
          );
        const id = derivarTamano(prop.anchoCm, prop.altoCm, (Number(e.tipo) || 1) as TipoLogotipo);
        copia = {
          ...e,
          tamano: id ? TAMANO_DE_ID[id] : e.tamano,
          /* La clave de la variante se vuelve a elegir con la medida nueva. */
          ...(e.arte ? { arte: { ...e.arte, ...prop, claveTamano: "" } } : {}),
        };
        ajustes.push({ clave: claveDe(elegida), antes: logo, propuesto: prop });
      }
    }
    const clave = claveDe(elegida);
    if (elecciones[clave])
      return revisar(`Dos posiciones del origen caen en el mismo lugar de ${nombre} (${clave}).`);
    elecciones[clave] = copia;
    const l = lugar.get(clave);
    if (l && !l.cabe) fueraDeLaFoto.push({ clave, motivo: l.motivo });
    traducciones.push({ de: claveOrigen, a: clave, nombre: elegida.descripcion.trim() });
  }
  return {
    partidaId: destino.id,
    estado: "aplica",
    elecciones,
    traducciones,
    ajustes,
    fueraDeLaFoto,
  };
}

export type ResumenDeReplica = {
  prendas: number;
  ajustes: number;
  revisar: number;
  /** «Se aplicará en 5 prendas · 1 ajuste de tamaño · 1 para revisar». */
  texto: string;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lo que el interruptor enseña ANTES de aplicar, para confirmar. */
export function resumenDeReplica(resultados: readonly ResultadoDePrenda[]): ResumenDeReplica {
  const aplica = resultados.filter((r) => r.estado === "aplica");
  const ajustes = aplica.reduce((s, r) => s + (r.estado === "aplica" ? r.ajustes.length : 0), 0);
  const revisar = resultados.length - aplica.length;
  return {
    prendas: aplica.length,
    ajustes,
    revisar,
    texto: `Se aplicará en ${plural(aplica.length, "prenda", "prendas")} · ${plural(
      ajustes,
      "ajuste de tamaño",
      "ajustes de tamaño",
    )} · ${revisar} para revisar`,
  };
}
