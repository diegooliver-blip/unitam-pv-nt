import { PRENDAS } from "@/lib/catalogo-oficial";
import { fotoDe } from "@/lib/fotos";
import { desplazamientoDeLaPosicion, PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { PosicionPrevia } from "@/lib/bordado";
import { MEDIDAS_POR_FOTO } from "./calibracion-por-modelo.generado";
import { claveDeZona, type Obstaculo } from "./obstaculos-de-la-prenda";

/* CALIBRACIÓN POR MODELO · cuello, manga y puño sobre la foto de ESA prenda
 * (Diego, 2026-10-21: «que cada logotipo se ajuste o calibre correctamente a la
 * prenda y a sus coordenadas dependiendo de qué tipo de prenda, talla y tela es,
 * y que no sea un solo formato de posiciones para todas las prendas»).
 *
 * QUÉ ESTABA MAL. `calibracion-de-dibujo.ts` midió cada familia sobre DOS fotos
 * y copió esos puntos a todos sus modelos. En la camisa de manga corta el puño
 * caía en la bastilla del cuerpo; en la blusa de cuello abierto, el cuello caía
 * en la tapeta; en la manga corta el logotipo quedaba arriba de la manga, en el
 * hombro. Y cada familia sin calibrar (playera, polo) dibujaba el puño a media
 * manga de la polo.
 *
 * QUÉ HACE AHORA. Cada silueta distinta (mismo corte en otro color = misma
 * silueta) se midió en su propia foto, vista por vista, a ojo sobre rejilla al
 * 1 % (`scripts/calibrar-modelos/`): la hoja de cada lado del cuello con su
 * inclinación, el centro de la manga, el centro del puño, atrás del cuello y si
 * la manga es larga, corta o no hay. `generar.ts` traslada esos puntos a cada
 * foto del grupo y comprueba píxel por píxel que la caja caiga entera en la tela.
 *
 * QUÉ DECIDE CADA COSA:
 *  - MODELO → qué foto, y en ella dónde (este archivo).
 *  - FAMILIA (clase) → qué posiciones ofrece el ERP y su punto de respaldo
 *    cuando el modelo no tiene medida (`calibracion-de-dibujo.ts`).
 *  - TALLA → el máximo en cm de la posición para esa talla (ERP,
 *    `posicionEnLaTalla`), y con él el tamaño del logotipo sobre la foto.
 *  - TELA → no mueve el lugar: en el ERP la posición se pide por clase, tipo de
 *    prenda, técnica y talla (`spu_RegionesPrendaPosic_Sel`,
 *    `conocimiento/logotipo/05-tecnica-posicion-prenda.md` §3.2); la tela entra
 *    en el alta del logotipo (tela de muestra), no en dónde se borda.
 *
 * MANGAS Y PUÑOS (sustituye la «regla única» del 2026-10-15): si el modelo
 * tiene foto lateral de ese lado y en ella se midió la manga, va en la lateral
 * (ahí la manga se ve de frente); si no, en el frente, donde se midió colgando.
 * En manga corta o sin manga NO HAY PUÑO: la posición no se dibuja y la
 * pantalla lo dice (`sinLugarEnElModelo`), nunca se pinta sobre el cuerpo. */

export type PuntoMedido = { x: number; y: number; ancho?: number; giro?: number };
export type TipoDeManga = "larga" | "corta" | "sin";
export type MedidasDeLaFoto = {
  manga?: TipoDeManga;
  cuelloDer?: PuntoMedido | null;
  cuelloIzq?: PuntoMedido | null;
  mangaDer?: PuntoMedido | null;
  mangaIzq?: PuntoMedido | null;
  punoDer?: PuntoMedido | null;
  punoIzq?: PuntoMedido | null;
  cuelloAtras?: PuntoMedido | null;
  manga_pt?: PuntoMedido | null;
  puno?: PuntoMedido | null;
  /** REGIONES COMPLETAS (2026-10-26): cada zona de la familia que se ve en esta
   *  vista (pecho, bolsa, espalda, pierna, frente de gorra…), por su clave
   *  `claveDeZona(zona)` («Pecho izquierdo» → `pecho-izquierdo`). `null` = la
   *  zona no existe en este modelo (la caída a la familia no aplica). */
  zonas?: Readonly<Record<string, PuntoMedido | null>>;
  /** Lo que el logotipo NO puede tapar en esta foto (cajas en % de la caja 3:4). */
  obstaculos?: readonly Obstaculo[];
};

export { cajaDelLogotipo, claveDeZona, obstaculosTapados } from "./obstaculos-de-la-prenda";
export type { Obstaculo, TipoDeObstaculo } from "./obstaculos-de-la-prenda";

export type ZonaDelModelo =
  "mangaDer" | "mangaIzq" | "punoDer" | "punoIzq" | "cuelloDer" | "cuelloIzq" | "cuelloAtras";

const NOMBRE_DE_ZONA: Record<ZonaDelModelo, string> = {
  mangaDer: "Manga derecha",
  mangaIzq: "Manga izquierda",
  punoDer: "Puño derecho",
  punoIzq: "Puño izquierdo",
  cuelloDer: "Cuello derecho",
  cuelloIzq: "Cuello izquierdo",
  cuelloAtras: "Atrás del cuello",
};

const ARCHIVO: Record<VistaDeLaPrenda, string> = {
  Frente: "frente",
  Espalda: "espalda",
  "Lateral derecho": "lado-der",
  "Lateral izquierdo": "lado-izq",
};

/** El modelo de 13 de la foto de este SKU (el mismo cruce que `tieneVista`). */
export function modeloDeLaFoto(sku: string | undefined): string | null {
  if (!sku) return null;
  const s = sku.trim().toUpperCase();
  const prenda =
    PRENDAS.find((p) => p.sku.trim().toUpperCase() === s) ??
    PRENDAS.find((p) => s.startsWith(p.sku.trim().toUpperCase()));
  const modelo = prenda?.foto || s.slice(0, 13);
  return fotoDe(modelo) ? modelo : null;
}

/** Las medidas de la foto de este modelo en esa vista, si la foto existe y se midió. */
export function medidasDeLaVista(
  sku: string | undefined,
  vista: VistaDeLaPrenda,
): MedidasDeLaFoto | null {
  const modelo = modeloDeLaFoto(sku);
  if (!modelo) return null;
  if (!fotoDe(modelo)!.vistas.some(([v]) => v === vista)) return null;
  return MEDIDAS_POR_FOTO[`${modelo}-${ARCHIVO[vista]}`] ?? null;
}

/** Larga, corta o sin manga, según la foto medida del modelo (frente primero). */
export function tipoDeMangaDelModelo(sku: string | undefined): TipoDeManga | null {
  for (const v of ["Frente", "Lateral derecho", "Lateral izquierdo"] as const) {
    const m = medidasDeLaVista(sku, v)?.manga;
    if (m) return m;
  }
  return null;
}

/** De qué parte de la prenda es esta posición ya resuelta (nombre de su fila o
 *  zona calibrada, y su descripción del ERP para atrás del cuello). */
export function zonaDeLaPosicion(
  pos: PosicionPrevia & { vista?: string; calibradaPara?: string },
): ZonaDelModelo | null {
  const n = pos.calibradaPara ?? pos.nombre;
  if (/^Puño derecho/i.test(n)) return "punoDer";
  if (/^Puño izquierdo/i.test(n)) return "punoIzq";
  if (/^Manga derecha/i.test(n) || n === "Manga") return "mangaDer";
  if (/^Manga izquierda/i.test(n)) return "mangaIzq";
  if (/^Cuello derecho/i.test(n)) return "cuelloDer";
  if (/^Cuello izquierdo/i.test(n)) return "cuelloIzq";
  if (/^Atr[aá]s del cuello/i.test(n)) return "cuelloAtras";
  /* «A X CM DEL CUELLO» no es el cuello cuando su familia ya midió esa región
   * en la foto (`calibradaPara`, p. ej. «Espalda alta», 2026-10-23). */
  if (!pos.calibradaPara && pos.vista === "Espalda" && /CUELLO/i.test(pos.descripcion ?? ""))
    return "cuelloAtras";
  return null;
}

export type LugarEnElModelo =
  | { hay: true; vista: VistaDeLaPrenda; punto: PuntoMedido; foto: string }
  | { hay: false; motivo: string };

const foto = (sku: string | undefined, vista: VistaDeLaPrenda) =>
  `${modeloDeLaFoto(sku)}-${ARCHIVO[vista]}`;

/** Dónde va esa zona en ESTE modelo. `null` = el modelo no tiene medida y se
 *  dibuja con la calibración de su familia; `{hay: false}` = la prenda no tiene
 *  esa parte (puño en manga corta). */
export function lugarEnElModelo(
  sku: string | undefined,
  zona: ZonaDelModelo,
): LugarEnElModelo | null {
  const frente = medidasDeLaVista(sku, "Frente");
  const hay = (vista: VistaDeLaPrenda, punto: PuntoMedido): LugarEnElModelo => ({
    hay: true,
    vista,
    punto,
    foto: foto(sku, vista),
  });
  if (zona === "cuelloDer" || zona === "cuelloIzq") {
    const p = frente?.[zona];
    return p ? hay("Frente", p) : null;
  }
  if (zona === "cuelloAtras") {
    const p = medidasDeLaVista(sku, "Espalda")?.cuelloAtras;
    return p ? hay("Espalda", p) : null;
  }
  const der = zona === "mangaDer" || zona === "punoDer";
  const vistaLado: VistaDeLaPrenda = der ? "Lateral derecho" : "Lateral izquierdo";
  const lado = medidasDeLaVista(sku, vistaLado);
  const esPuno = zona === "punoDer" || zona === "punoIzq";
  const deLado = esPuno ? lado?.puno : lado?.manga_pt;
  const deFrente = frente?.[zona];
  /* Puño que la foto lateral corta por abajo (blusas: sólo se ve su orilla de
   * arriba): si el frente lo trae entero, gana el frente. */
  const cortado = (p: PuntoMedido) => p.y + (p.ancho ?? 5) * 0.4 > 97;
  if (deLado && !(esPuno && cortado(deLado) && deFrente && !cortado(deFrente)))
    return hay(vistaLado, deLado);
  if (deFrente) return hay("Frente", deFrente);
  const tipo = tipoDeMangaDelModelo(sku);
  if (esPuno && (tipo === "corta" || tipo === "sin"))
    return {
      hay: false,
      motivo: `Esta prenda es de manga ${tipo === "sin" ? "—no tiene—" : "corta"}: no tiene puño.`,
    };
  if (!esPuno && tipo === "sin") return { hay: false, motivo: "Esta prenda no tiene manga." };
  return null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export type AlineadaAlModelo = {
  /** La foto en la que se midió el punto (`CACSMC0A2203C-lado-der`). */
  medidaEnLaFoto?: string;
  /** La prenda no tiene esta parte: no se dibuja. */
  sinLugarEnElModelo?: string;
};

/** La posición ya resuelta (fila + familia) puesta en el lugar medido de ESTE
 *  modelo. Sin medida del modelo, la devuelve igual (respaldo de la familia).
 *
 *  - Las sub-posiciones conservan su altura relativa («… ARRIBA» sube, «…
 *    INFERIOR» baja: `desplazamientoDeLaPosicion`, la misma regla del mapa).
 *  - El ancho es a escala real (máximo de la posición × % por cm de la foto);
 *    en manga y puño, nunca más ancho que la manga medida en ese punto. */
export function alinearAlModelo<P extends PosicionPrevia>(
  pos: P,
  sku: string | undefined,
): P & AlineadaAlModelo {
  const zona = zonaDeLaPosicion(pos as P & { vista?: string; calibradaPara?: string });
  if (!zona) return alinearZonaDeFamilia(pos, sku);
  const lugar = lugarEnElModelo(sku, zona);
  if (!lugar) return pos;
  if (!lugar.hay) return { ...pos, sinLugarEnElModelo: lugar.motivo };
  const { punto, vista } = lugar;
  const { dy } = desplazamientoDeLaPosicion(
    { nombre: NOMBRE_DE_ZONA[zona] },
    { descripcion: pos.descripcion ?? "" },
  );
  /* El cuello conserva el encuadre que ya tenía (a escala real, DEFINIDO
   * 2026-10-05): aquí sólo cambia DÓNDE. Manga, puño y atrás del cuello van a
   * escala real y topan en el ancho de la tela medida. */
  const esHoja = zona === "cuelloDer" || zona === "cuelloIzq";
  const tela = punto.ancho != null && !esHoja ? punto.ancho * 0.9 : Infinity;
  const real =
    !esHoja && pos.maxCm != null && pos.maxCm > 0 ? pos.maxCm * PCT_POR_CM_FRENTE : pos.anchoMaxPct;
  /* En manga corta la manga mide la mitad: las sub-posiciones bajan o suben la
   * mitad para no salirse por la bastilla. */
  const corta = tipoDeMangaDelModelo(sku) === "corta" && /^manga/.test(zona);
  /* La hoja del cuello tampoco se desplaza (Diego, 2026-10-23: «cuello
   * derecho» caía en la tapeta, debajo del cuello): el «A X CM» de su
   * descripción se mide desde el cuello hacia el pecho, y el bordado de la hoja
   * va en la punta medida en la foto, donde está su punto verde. */
  const dyModelo = zona === "cuelloAtras" || esHoja ? 0 : corta ? dy / 2 : dy;
  const { enLateral: _fuera, ...resto } = pos as P & { enLateral?: unknown };
  return {
    ...(resto as P),
    nombre: pos.nombre === "Manga" ? NOMBRE_DE_ZONA[zona] : pos.nombre,
    vista,
    xPct: r1(punto.x),
    yPct: r1(Math.min(97, Math.max(3, punto.y + dyModelo))),
    anchoMaxPct: r1(Math.min(real, tela)),
    giroGrados: punto.giro ?? 0,
    calibradaPara: NOMBRE_DE_ZONA[zona],
    medidaEnLaFoto: lugar.foto,
  };
}

const VISTA_DE_ARCHIVO: Record<string, VistaDeLaPrenda> = {
  frente: "Frente",
  espalda: "Espalda",
  "lado-der": "Lateral derecho",
  "lado-izq": "Lateral izquierdo",
};

/** REGIONES COMPLETAS (2026-10-26): dónde va una zona de la FAMILIA (pecho,
 *  bolsa, espalda, pierna, gorra…) en la foto de ESTE modelo. Busca primero en
 *  la vista donde la familia la dibuja y después en las demás vistas del
 *  modelo. `null` = el modelo no la midió: se queda el punto de la familia. */
export function zonaEnElModelo(
  sku: string | undefined,
  zona: string,
  vistaDeLaFamilia?: VistaDeLaPrenda,
): LugarEnElModelo | null {
  const clave = claveDeZona(zona);
  const orden = [
    ...(vistaDeLaFamilia ? [vistaDeLaFamilia] : []),
    ...Object.values(VISTA_DE_ARCHIVO).filter((v) => v !== vistaDeLaFamilia),
  ];
  for (const vista of orden) {
    const z = medidasDeLaVista(sku, vista)?.zonas;
    if (!z || !(clave in z)) continue;
    const p = z[clave];
    if (p === null) return { hay: false, motivo: `Este modelo no tiene ${zona.toLowerCase()}.` };
    if (p) return { hay: true, vista, punto: p, foto: foto(sku, vista) };
  }
  return null;
}

/** La posición que su familia ya ubicó (`calibradaPara` = su zona) puesta en
 *  el punto medido de ESTE modelo. El tamaño no cambia de regla (el de la
 *  familia y la talla), sólo se topa al ancho útil medido en la foto. Sin
 *  desplazamiento por «ARRIBA/INFERIOR»: igual que en la familia, todas las
 *  regiones de una zona van en el punto medido. */
function alinearZonaDeFamilia<P extends PosicionPrevia>(
  pos: P,
  sku: string | undefined,
): P & AlineadaAlModelo {
  const q = pos as P & { vista?: VistaDeLaPrenda; calibradaPara?: string };
  const zona = q.calibradaPara ?? q.nombre;
  if (!zona) return pos;
  const lugar = zonaEnElModelo(sku, zona, q.vista);
  if (!lugar) return pos;
  if (!lugar.hay) return { ...pos, sinLugarEnElModelo: lugar.motivo };
  const { punto, vista } = lugar;
  const tela = punto.ancho != null ? punto.ancho * 0.9 : Infinity;
  const { enLateral: _fuera, ...resto } = pos as P & { enLateral?: unknown };
  return {
    ...(resto as P),
    vista,
    xPct: r1(punto.x),
    yPct: r1(Math.min(97, Math.max(3, punto.y))),
    anchoMaxPct: r1(Math.min(pos.anchoMaxPct, tela)),
    giroGrados: punto.giro ?? 0,
    medidaEnLaFoto: lugar.foto,
  };
}
