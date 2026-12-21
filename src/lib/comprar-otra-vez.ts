import {
  ELECCION_INICIAL,
  OBSERVACIONES_DEFAULT,
  type Eleccion,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { MARCA_PROPUESTA_CLIENTE } from "@/lib/erp/restricciones-catalogo";
import { PRENDAS, precioPrenda, type Prenda } from "@/lib/catalogo-oficial";
import { FILAS } from "@/lib/variantes-matriz";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { TEXTO_INICIAL, type TamanoBordado } from "@/lib/bordado";
import { SKU_TEXTO_1, SKU_TEXTO_2 } from "@/lib/texto-bordado";
import { irisDeCveColor } from "@/lib/catalogo-hilos";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { mangaDeDescripcion } from "@/lib/erp/catalogo-vivo";
import { topeDelNt } from "@/lib/erp/estado-de-talla";
import { recorteDeMangaPara } from "@/lib/manga-de-la-prenda";
import { tecnicaDeDigitalizacion } from "@/lib/digitalizacion";
import type { Recodificar } from "@/lib/erp/recodificacion";
import type {
  ArticuloDelErp,
  PartidaDelPedidoErp,
  PedidoDelErp,
  TallaDelErp,
} from "@/lib/erp/contrato-bridge";

/* COMPRAR OTRA VEZ (Diego, 2026-10-06) · un pedido viejo del ERP → partidas
 * del carrito de hoy. Lógica pura: sin React, sin red.
 *
 * Reglas:
 *  - La prenda se busca en el catálogo de la plataforma por su modelo de 13
 *    (`pvPedMod.clave`). Precio y lista son los de HOY (la lista del pedido
 *    actual); los del pedido viejo no viajan. Los montos los vuelve a
 *    calcular el servidor.
 *  - Cada logotipo (`pvPedKitLog`) entra como elección en la posición del ERP
 *    `linea + sublinea + cve_posic` (la clave de 6 de `clavePosicion`), con su
 *    `logo` (LN…) y nombre, y el tamaño que dice su `cve_logotipo` (LG00xx)
 *    en la matriz de variantes (`variantes-matriz.ts`).
 *  - Los textos (`pvPedNombre`) van al logotipo de nombre (`ValidarNombres`),
 *    con letra y color por renglón.
 *  - Cada logotipo con clave entra como RECODIFICACIÓN de la compra anterior
 *    (Diego, 2026-11-12): `recodificar.deCompra` con serie y folio. Tamaño,
 *    medida y técnica quedan fijos (`edicionDelLogo`); hilos y textos no. El
 *    pedido del ERP no trae la medida en cm (`pvPedKitLog` sólo da la clave
 *    LG…): `arte` no se rellena y la pantalla dice «medida del original
 *    pendiente».
 *  - NUNCA `generado: true`: los 6 toques intocables. El cliente vuelve a
 *    generar y a firmar.
 *  - Lo que no se puede copiar no se inventa: queda como aviso por renglón.
 *
 * MODELO FUERA DEL CATÁLOGO DE LA PLATAFORMA (fix 2026-10-06). Antes todo
 * modelo fuera de las 512 se rechazaba como «descontinuado», y era falso:
 * CACSPMLB5502C (N-106904) está VIGENTE en el ERP. Ahora se consulta el
 * artículo en el ERP (`/erp/articulo`, `articulos` abajo) y se aplica la
 * regla del NT por talla (`topeDelNt`, estado-de-talla.ts):
 *  - vigente → entra, con la descripción del pedido viejo.
 *  - descontinuada (ITEMTYPE 2) → sólo hasta tienda + almacén + traspasos
 *    (UscSelectorProducto.cs:379-392, TallaPropertyDescriptor.cs:88); con 0
 *    no entra (ProductosPedido.cs:177) y se dice exactamente eso.
 *  - el ERP no contestó → no entra: no se afirma nada que no se verificó.
 * PRECIO: el que va a cobrar el SERVIDOR (`precioOficialDe`: Lista OFICIAL
 * por SKU de 13 o su prefijo de 10, el mismo que usa `calcular.ts`). El
 * servidor no alcanza el bridge (vive en la PC de la tienda) y los montos
 * nunca vienen del cliente, así que el precio del ERP NO se cobra: sólo se
 * compara y, si difiere, se avisa. Si la Lista OFICIAL no lo cotiza, el
 * renglón entra en $0 y el cierre lo frena («Así saldría regalado»,
 * cierre.ts) con el aviso de por qué: precio del ERP pendiente de que el
 * servidor lo tenga.
 *
 * BITÁCORA DE LOS INGENIEROS (2026-12-04):
 *  - NV-6 · LA TALLA LA VALIDA EL ERP. Si la talla no está en el catálogo de la
 *    plataforma (con el modelo dentro o fuera de él), se pregunta al ERP
 *    (`/erp/articulo`) y el renglón entra marcado `tallaDelErp`: el cierre ya
 *    no lo frena con «La talla X no existe en este modelo» (edicion-pedido.ts).
 *    Caso: PAVSSP0B0642D talla 26, vigente en UNITA..IV00101 (ITEMTYPE 1).
 *  - NV-1 · PROPIEDAD DEL CLIENTE. Clave con `PROPCLI`, talla ST, ITEMTYPE 5
 *    (15 artículos en IV00101): no maneja existencia ni se vende en la
 *    plataforma. No se consulta ni se le inventa motivo: un solo aviso.
 *  - NV-4 · LAS OBSERVACIONES SE TRAEN. `pvpedobserv.observaciones` pasa al
 *    pedido de hoy y `pvlogoobserv.observaciones` se enseña con su logotipo;
 *    el aviso de «escríbelas otra vez» queda sólo para lo que no se pudo leer.
 */

/** `info` = se copió, pero hay algo que revisar; `fuera` (u omitido) = no se copió.
 *  `renglon` vacío = el aviso es del pedido entero (se pinta sólo el motivo). */
export type AvisoDeCopia = { renglon: string; motivo: string; nivel?: "info" | "fuera" };
export type PartidaNueva = Omit<Partida, "id" | "grupo" | "express">;
export type ResultadoDeCopia = {
  partidas: PartidaNueva[];
  avisos: AvisoDeCopia[];
  /** `pvpedobserv.observaciones` de la compra, con saltos LF. Ausente = no
   *  trae más que la leyenda del apartado, o no se pudo leer. */
  observaciones?: string;
};

/** Prenda propiedad del cliente: la clave lleva `PROPCLI` (EditorPedido.cs:
 *  1059/1618, `SKU.Contains("PROPCLI")`; ImpresionPedidosRepository.cs:118-133). */
export const esPropiedadDelCliente = (clave: string): boolean =>
  clave.toUpperCase().includes(MARCA_PROPUESTA_CLIENTE);
export const AVISO_PROPIEDAD_DEL_CLIENTE = "Las prendas propiedad del cliente no se copian";

const aLf = (s: string): string => s.replace(/\r\n?/g, "\n").trim();

/** Las observaciones del pedido de hoy después de copiar las de la compra.
 *  Si hoy sólo está la leyenda del apartado, quedan las de la compra (que ya
 *  la traen, `observacionesComoElNt`); si la colaboradora ya escribió algo, se
 *  suman debajo sin repetir la leyenda ni lo que ya estaba. */
export function observacionesAlCopiar(actuales: string, deLaCompra: string): string {
  const viejas = aLf(deLaCompra);
  const hoy = aLf(actuales);
  if (viejas === "" || viejas === OBSERVACIONES_DEFAULT) return actuales;
  if (hoy === "" || hoy === OBSERVACIONES_DEFAULT) return viejas;
  const sinLeyenda = viejas.startsWith(OBSERVACIONES_DEFAULT)
    ? viejas.slice(OBSERVACIONES_DEFAULT.length).trim()
    : viejas;
  if (sinLeyenda === "" || hoy.includes(sinLeyenda)) return actuales;
  return `${hoy}\n\n${sinLeyenda}`;
}
const TAMANOS: Record<string, TamanoBordado> = {
  Chico: "chico",
  Mediano: "mediano",
  Grande: "grande",
};

/** LG00xx → técnica y tamaño de la matriz. Varias técnicas comparten clave
 *  (la letra «B» del NT); se prefiere la técnica por omisión de la plataforma
 *  y, si no está, la primera, avisando que la técnica es por confirmar. */
export function tamanoDeClave(
  clave: string,
): { tipo: string; tamano: TamanoBordado; ambigua: boolean } | null {
  const filas = FILAS.filter((f) => f.Clave.trim().toUpperCase() === clave.trim().toUpperCase());
  const conTamano = filas.filter((f) => TAMANOS[f["Tamaño"]]);
  if (conTamano.length === 0) return null;
  const tipos = [...new Set(conTamano.map((f) => f.Tipo))];
  const fila = conTamano.find((f) => f.Tipo === ELECCION_INICIAL.tipo) ?? conTamano[0]!;
  return { tipo: fila.Tipo, tamano: TAMANOS[fila["Tamaño"]]!, ambigua: tipos.length > 1 };
}

const esPrenda = (clase: string) => /^PT_/.test(clase) && clase !== "PT_CONCEPT";

function prendaDe(modelo: string): Prenda | undefined {
  const m = modelo.trim().toUpperCase();
  return PRENDAS.find((p) => p.sku.trim().toUpperCase() === m);
}

const tieneLaTalla = (prenda: Prenda, talla: string): boolean =>
  prenda.tallas.some((x) => x.toUpperCase() === talla);

/** Modelos de prenda del pedido que hay que consultar en el ERP antes de
 *  copiar: los que no están en el catálogo de la plataforma y los que sí
 *  están pero no con esa talla (NV-6: la talla la valida el ERP). Las prendas
 *  propiedad del cliente no se consultan (NV-1). */
export function modelosFueraDelCatalogo(pedido: PedidoDelErp): string[] {
  const out = new Set<string>();
  for (const p of pedido.partidas) {
    if (!esPrenda(p.clase) || esPropiedadDelCliente(p.clave)) continue;
    const modelo = p.clave.slice(0, 13).toUpperCase();
    const prenda = prendaDe(modelo);
    if (!prenda || !tieneLaTalla(prenda, p.talla.trim().toUpperCase())) out.add(modelo);
  }
  return [...out];
}

type Resolucion =
  | { ok: true; cantidad: number; precio: number; avisos: string[]; descripcion: string }
  | { ok: false; motivo: string };

/** Un renglón de un modelo que sólo existe en el ERP. Puro. */
export function renglonDelErp(
  modelo: string,
  talla: string,
  cantidadPedida: number,
  descripcionVieja: string,
  articulo: ArticuloDelErp | null | undefined,
  lista: Lista,
  /** El modelo sí está en el catálogo y lo que falta ahí es la talla. */
  enCatalogo = false,
): Resolucion {
  if (!articulo)
    return {
      ok: false,
      motivo: `el modelo ${modelo} no está en el catálogo de la plataforma y el ERP no respondió: no se pudo verificar`,
    };
  const t: TallaDelErp | undefined = articulo.tallas.find(
    (x) => x.talla.trim().toUpperCase() === talla,
  );
  if (!t) return { ok: false, motivo: `la talla ${talla} no existe en el ERP para ${modelo}` };
  const descontinuada = t.tipo != null ? t.tipo === 2 : t.descontinuada;
  const { capturable, tope } = topeDelNt(t);
  if (!capturable)
    return {
      ok: false,
      motivo: descontinuada
        ? `${modelo} talla ${talla}: descontinuado en el ERP y sin existencia: el ERP no permite venderlo`
        : `${modelo} talla ${talla}: agotado en el ERP (tienda y almacén en 0): el ERP no permite capturarlo`,
    };
  const avisos = [
    enCatalogo
      ? `${modelo} talla ${talla} no está en el catálogo de la plataforma; se tomó del ERP`
      : `${modelo} no está en el catálogo de la plataforma; se tomó del ERP`,
  ];
  const cantidad = tope == null ? cantidadPedida : Math.min(cantidadPedida, tope);
  if (cantidad < cantidadPedida)
    avisos.push(
      descontinuada
        ? `descontinuado en el ERP: se agregaron ${cantidad} de ${cantidadPedida} por existencia`
        : `se agregaron ${cantidad} de ${cantidadPedida} por existencia en el ERP`,
    );
  const oficial = precioOficialDe(modelo, talla, lista);
  const erp = t.precios[lista] ?? null;
  if (oficial <= 0)
    avisos.push(
      `sin precio en la Lista OFICIAL ${lista} de la plataforma` +
        (erp ? ` (el ERP dice ${formatoMXN(erp)})` : "") +
        ": precio del ERP pendiente de confirmar; el servidor no puede cobrarlo y el pedido no se levanta con este renglón",
    );
  else if (erp != null && Math.round(erp * 100) !== Math.round(oficial * 100))
    avisos.push(
      `el ERP dice ${formatoMXN(erp)} y la Lista OFICIAL ${formatoMXN(oficial)}: se cobra la Lista OFICIAL`,
    );
  return { ok: true, cantidad, precio: oficial, avisos, descripcion: descripcionVieja || modelo };
}

type Cabeza = Pick<
  PartidaNueva,
  "modelo" | "descripcion" | "color" | "genero" | "material" | "mangaBase" | "lista"
>;

/** Una partida por modelo; si la talla se repite (otros logotipos), otra. */
function agregar(porModelo: Map<string, PartidaNueva[]>, cabeza: Cabeza, renglon: RenglonTalla) {
  const grupo = porModelo.get(cabeza.modelo) ?? [];
  let destino = grupo.find((x) => !x.renglones.some((r) => r.sku === renglon.sku));
  if (!destino) {
    destino = { ...cabeza, mc: false, renglones: [], costoCintas: 0 };
    grupo.push(destino);
    porModelo.set(cabeza.modelo, grupo);
  }
  destino.renglones.push(renglon);
}

/** LG006A «1 BORDADO TEXTO» / LG007A «2 BORDADO TEXTO 1 Y TEXTO 2»: son los
 *  artículos de TEXTO bordado (texto-bordado.ts, `precioDeUnBordado` los cobra
 *  por la posición), no tamaños de logotipo. En pvPedKitLog llegan como
 *  `logo` y `cve_logotipo` del renglón del nombre. */
const SKUS_DE_TEXTO = new Set([SKU_TEXTO_1, SKU_TEXTO_2]);
export const esTextoBordado = (l: { logo: string; claveTamano: string }) =>
  SKUS_DE_TEXTO.has(l.claveTamano.trim().toUpperCase()) ||
  SKUS_DE_TEXTO.has(l.logo.trim().toUpperCase());

type TextoDelErp = PartidaDelPedidoErp["textos"][number];
/** El ERP guarda el cve_color de pvcatcolor («76»); la pantalla elige por
 *  IRIS («1000»). Sin cruce se conserva lo que vino, no se inventa. */
const hiloDelErp = (cve: string | undefined): string | null =>
  !cve || cve.trim() === "" ? null : (irisDeCveColor(cve) ?? cve.trim());
const textoDe = (t: TextoDelErp) => ({
  ...TEXTO_INICIAL,
  texto: t.renglones.map((r) => r.texto).join("\n"),
  hiloClave: hiloDelErp(t.renglones[0]?.color),
  tipoLetra: t.renglones[0]?.letra || null,
  porRenglon: t.renglones.map((r) => ({
    hiloClave: hiloDelErp(r.color),
    tipoLetra: r.letra || null,
  })),
});
/** Para las evals: el texto de un pedido del ERP como lo recibe la pantalla. */
export const textoDelPedidoDelErp = textoDe;

/** De qué compra viene la copia: marca la recodificación (A3, 2026-11-12). */
type Compra = Pick<PedidoDelErp, "serie" | "folio" | "sucursal">;

/** La recodificación con que entra un logotipo copiado (Diego, 2026-11-12). */
export function recodificarDeCompra(compra: Compra, cveLogo: string, tipo: string): Recodificar {
  const serie = compra.serie.trim();
  const folio = compra.folio.trim();
  return {
    deSucursal: compra.sucursal.trim(),
    cveLogo: cveLogo.trim(),
    impreso: tecnicaDeDigitalizacion(tipo).sku === "LG013A",
    observacion: `Recodificación de ${cveLogo.trim()} con la medida de la compra ${serie}-${folio}`,
    deCompra: { serie, folio },
  };
}

function eleccionesDe(
  p: PartidaDelPedidoErp,
  modelo: string,
  etiqueta: string,
  avisos: AvisoDeCopia[],
  /** El texto de ESTAS piezas (nombres por pieza); `null` = sin texto. */
  t: TextoDelErp | null,
  compra: Compra,
): Record<string, Eleccion> {
  const out: Record<string, Eleccion> = {};
  for (const l of p.logos) {
    const clave = `${l.linea}${l.sublinea}${l.posicion}`;
    const donde = l.descripcionPosicion || clave;
    const pos = posicionDeClave(clave, modelo);
    /* C47 · una posición, un bordado (comentario 18, 2026-12-21): dos
     * renglones de la compra en la MISMA posición no se pisan en silencio
     * (`out[clave] = …` dejaba sólo el último): se queda el primero y se dice. */
    if (out[clave]) {
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo || "texto bordado"} en ${donde}: esa posición ya lleva otro bordado de esta compra; una posición lleva uno solo. Ponlo en otra posición.`,
      });
      continue;
    }
    if (!pos) {
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo} en ${donde}: esa posición ya no existe para esta prenda`,
      });
      continue;
    }
    if (esTextoBordado(l)) {
      /* Texto bordado (pvpednombre): modo texto con sus renglones, letra y
       * color. Sin logotipo ni tamaño; NUNCA generado. */
      if (!t) {
        avisos.push({
          renglon: etiqueta,
          motivo: `texto bordado en ${donde}: el pedido no trae el texto; captúralo`,
        });
        continue;
      }
      out[clave] = {
        ...ELECCION_INICIAL,
        modo: "texto",
        logo: "",
        logoNombre: "",
        arteDelCliente: false,
        texto: textoDe(t),
        generado: false,
      };
      continue;
    }
    const tam = tamanoDeClave(l.claveTamano);
    if (!tam) {
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: el tamaño ${l.claveTamano} no está en el catálogo de hoy`,
      });
      continue;
    }
    if (tam.ambigua)
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: confirma la técnica (${l.claveTamano} sirve a varias; quedó «${tam.tipo}»)`,
        nivel: "info",
      });
    if (l.conNombre && !t)
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: era de nombre y el pedido no trae el texto; captúralo`,
        nivel: "info",
      });
    const texto = l.conNombre ? t : null;
    out[clave] = {
      ...ELECCION_INICIAL,
      logo: l.logo,
      logoNombre: l.descripcion,
      arteDelCliente: false,
      tipo: tam.tipo,
      tamano: tam.tamano,
      ...(texto ? { texto: textoDe(texto) } : {}),
      recodificar: recodificarDeCompra(compra, l.logo, tam.tipo),
      generado: false,
    };
  }
  if (p.textos.length > 0 && !p.logos.some((l) => l.conNombre || esTextoBordado(l)))
    avisos.push({
      renglon: etiqueta,
      motivo: "trae textos sin logotipo de nombre: vuelve a capturarlos",
    });
  return out;
}

/** NOMBRES POR PIEZA Y MANGA CORTA (Diego, 2026-11-12: «que jale EXACTAMENTE
 *  la última compra»). La partida se parte en grupos de piezas: uno por nombre
 *  con su `pvPedNomMod.Cantidad` y su `mc`, y el resto sin nombre. Si el ERP no
 *  dice cuántas piezas lleva cada nombre y no es uno por pieza, los nombres NO
 *  se copian (repetir el primero bordaría N veces el mismo) y se avisa. */
export type GrupoDePiezas = { cantidad: number; texto: TextoDelErp | null; mangaCorta: boolean };
export function gruposDePiezas(
  p: PartidaDelPedidoErp,
  cantidad: number,
  etiqueta: string,
  avisos: AvisoDeCopia[],
): GrupoDePiezas[] {
  const mcTotal = Math.min(cantidad, Math.max(0, Math.round(p.piezasMangaCorta ?? 0)));
  const sinTexto = (n: number, mc: number): GrupoDePiezas[] =>
    [
      { cantidad: Math.min(mc, n), texto: null, mangaCorta: true },
      { cantidad: n - Math.min(mc, n), texto: null, mangaCorta: false },
    ].filter((g) => g.cantidad > 0);
  const textos = p.textos;
  if (textos.length === 0) return sinTexto(cantidad, mcTotal);
  if (textos.length === 1 && textos[0]!.cantidad == null)
    return sinTexto(cantidad, mcTotal).map((g) => ({ ...g, texto: textos[0]! }));
  const conCantidad = textos.every((x) => (x.cantidad ?? 0) > 0);
  const porPieza = !conCantidad && textos.length === cantidad;
  const suma = conCantidad ? textos.reduce((a, x) => a + Math.round(x.cantidad!), 0) : cantidad;
  if ((!conCantidad && !porPieza) || suma > cantidad) {
    avisos.push({
      renglon: etiqueta,
      motivo: `${textos.length} nombres distintos y el ERP no dice cuántas piezas lleva cada uno: los nombres NO se copiaron; captúralos`,
      nivel: "fuera",
    });
    return sinTexto(cantidad, mcTotal);
  }
  const grupos: GrupoDePiezas[] = textos.map((x) => ({
    cantidad: conCantidad ? Math.round(x.cantidad!) : 1,
    texto: x,
    mangaCorta: !!x.mangaCorta,
  }));
  const mcConNombre = grupos.reduce((a, g) => a + (g.mangaCorta ? g.cantidad : 0), 0);
  return [...grupos, ...sinTexto(cantidad - suma, Math.max(0, mcTotal - mcConNombre))];
}

/** Manga del renglón: «Corta» + recorte si la compra iba recortada y la prenda
 *  se puede cortar hoy; si no, se copia como viene y se avisa. */
function mangaDe(
  mangaCorta: boolean,
  prenda: { sku: string; clase: string; descripcion: string; manga: string },
  etiqueta: string,
  avisos: AvisoDeCopia[],
): Pick<RenglonTalla, "manga" | "recorte"> {
  if (!mangaCorta) return { manga: "Original", recorte: false };
  const v = recorteDeMangaPara(prenda);
  if (!v) {
    /* No es de manga larga de fábrica: nada que recortar. Si ni la ficha dice
     * la manga, se avisa en vez de callarlo. */
    if (!/corta/i.test(prenda.manga))
      avisos.push({
        renglon: etiqueta,
        motivo: "iba de manga corta y no se sabe la manga de este modelo: confírmala",
        nivel: "info",
      });
    return { manga: "Original", recorte: false };
  }
  if (v.sePuedeCortar) {
    if (v.pideConfirmacion)
      avisos.push({
        renglon: etiqueta,
        motivo: `manga recortada a corta: ${v.motivo}`,
        nivel: "info",
      });
    return { manga: "Corta", recorte: true };
  }
  avisos.push({
    renglon: etiqueta,
    motivo: `iba recortada a manga corta y hoy no se puede: ${v.motivo}`,
    nivel: "fuera",
  });
  return { manga: "Original", recorte: false };
}

/** El pedido del ERP como partidas nuevas del carrito, con la lista de hoy.
 *  `articulos`: `/erp/articulo` de cada modelo fuera del catálogo
 *  (`modelosFueraDelCatalogo`); `null` o ausente = el ERP no respondió. */
export function comprarOtraVez(
  pedido: PedidoDelErp,
  listaDeHoy: string,
  articulos: ReadonlyMap<string, ArticuloDelErp | null> = new Map(),
): ResultadoDeCopia {
  const lista = listaValida(listaDeHoy);
  const avisos: AvisoDeCopia[] = [];
  const porModelo = new Map<string, PartidaNueva[]>();
  let hayPropiedadDelCliente = false;
  for (const p of pedido.partidas) {
    if (!esPrenda(p.clase)) continue; // servicios (digitalización, flete): los vuelve a calcular el pedido
    const modelo = p.clave.slice(0, 13).toUpperCase();
    const talla = p.talla.trim().toUpperCase();
    const etiqueta = `${p.descripcion || modelo} · ${talla}`;
    /* NV-1 · Propiedad del cliente: ni se consulta ni se le busca existencia. */
    if (esPropiedadDelCliente(p.clave)) {
      hayPropiedadDelCliente = true;
      continue;
    }
    const prenda = prendaDe(modelo);
    /* NV-6 · La talla que el catálogo de la plataforma no tiene la decide el
     * ERP, esté o no el modelo en el catálogo. Sin respuesta del ERP para un
     * modelo del catálogo se queda el aviso de siempre (no se afirma nada). */
    const tallaPorElErp =
      !!prenda && prenda.cotizable && !tieneLaTalla(prenda, talla) && !!articulos.get(modelo);
    if (!prenda || tallaPorElErp) {
      const pedida = Math.round(p.cantidad);
      if (pedida <= 0) continue;
      const r = renglonDelErp(
        modelo,
        talla,
        pedida,
        (prenda?.descripcion ?? p.descripcion).trim(),
        articulos.get(modelo),
        lista,
        !!prenda,
      );
      if (!r.ok) {
        avisos.push({ renglon: etiqueta, motivo: r.motivo, nivel: "fuera" });
        continue;
      }
      for (const m of r.avisos) avisos.push({ renglon: etiqueta, motivo: m, nivel: "info" });
      const cabeza = prenda
        ? {
            modelo: prenda.sku,
            descripcion: prenda.descripcion,
            color: prenda.color,
            genero: prenda.genero || "NA",
            material: prenda.material,
            mangaBase: prenda.manga,
            lista,
          }
        : {
            modelo,
            descripcion: r.descripcion,
            color: "",
            genero: "NA",
            material: "",
            mangaBase: mangaDeDescripcion(r.descripcion),
            lista,
          };
      for (const g of gruposDePiezas(p, r.cantidad, etiqueta, avisos))
        agregar(porModelo, cabeza, {
          sku: `${modelo}-${talla}`,
          talla,
          cantidad: g.cantidad,
          precio: r.precio,
          /* El ERP confirmó este SKU (existe y se puede capturar). */
          tallaDelErp: true,
          ...mangaDe(
            g.mangaCorta,
            { sku: modelo, clase: p.clase, descripcion: r.descripcion, manga: cabeza.mangaBase },
            etiqueta,
            avisos,
          ),
          elecciones: eleccionesDe(p, modelo, etiqueta, avisos, g.texto, pedido),
        });
      continue;
    }
    if (!prenda.cotizable) {
      avisos.push({
        renglon: etiqueta,
        motivo: prenda.motivoSinPrecio || "no se puede cobrar hoy",
      });
      continue;
    }
    if (!prenda.tallas.map((x) => x.toUpperCase()).includes(talla)) {
      avisos.push({
        renglon: etiqueta,
        motivo: `la talla ${talla} ya no se ofrece en este modelo`,
      });
      continue;
    }
    const precio = precioPrenda(prenda.sku, talla, lista);
    if (precio === null) {
      avisos.push({ renglon: etiqueta, motivo: `sin precio en la lista ${lista}` });
      continue;
    }
    const cantidad = Math.round(p.cantidad);
    if (cantidad <= 0) continue;
    const cabeza = {
      modelo: prenda.sku,
      descripcion: prenda.descripcion,
      color: prenda.color,
      genero: prenda.genero || "NA",
      material: prenda.material,
      mangaBase: prenda.manga,
      lista,
    };
    for (const g of gruposDePiezas(p, cantidad, etiqueta, avisos))
      agregar(porModelo, cabeza, {
        sku: `${prenda.sku}-${talla}`,
        talla,
        cantidad: g.cantidad,
        precio,
        ...mangaDe(g.mangaCorta, prenda, etiqueta, avisos),
        elecciones: eleccionesDe(p, prenda.sku, etiqueta, avisos, g.texto, pedido),
      });
  }
  if (hayPropiedadDelCliente)
    avisos.push({ renglon: "", motivo: AVISO_PROPIEDAD_DEL_CLIENTE, nivel: "fuera" });
  const partidas = [...porModelo.values()].flat();
  for (const p of partidas)
    if (p.renglones.some((r) => Object.keys(r.elecciones).length > 0)) p.llevaBordado = true;
  /* NV-4 · Las observaciones se traen del ERP (el bridge las lee desde el
   * 2026-11-13: `pvpedobserv.observaciones` por sucursal+serie+folio y
   * `pvlogoobserv.observaciones` por `cve_logotipo`; columnas confirmadas en
   * INFORMATION_SCHEMA el 2026-12-04). `undefined` = no se pudo leer: sólo
   * entonces se avisa, y sólo de lo que faltó. Lo que no se leyó no se inventa. */
  const compra = `Compra ${pedido.serie}-${pedido.folio}`;
  const delPedido = pedido.observaciones == null ? "" : aLf(pedido.observaciones);
  const observaciones = delPedido !== "" && delPedido !== OBSERVACIONES_DEFAULT ? delPedido : null;
  if (pedido.observaciones === undefined)
    avisos.push({
      renglon: compra,
      motivo:
        "las observaciones del pedido no se pudieron leer del ERP: si hacían falta, escríbelas otra vez",
      nivel: "info",
    });
  else if (observaciones)
    avisos.push({
      renglon: compra,
      motivo:
        "sus observaciones se copiaron a este pedido: revísalas al cerrar, pueden traer notas que hoy ya no aplican",
      nivel: "info",
    });
  const logosCopiados = new Set(
    partidas.flatMap((p) =>
      p.renglones.flatMap((r) =>
        Object.values(r.elecciones)
          .map((e) => e.logo.trim().toUpperCase())
          .filter(Boolean),
      ),
    ),
  );
  if (logosCopiados.size > 0) {
    if (pedido.observacionesDeLogos === undefined)
      avisos.push({
        renglon: compra,
        motivo:
          "las observaciones de sus logotipos no se pudieron leer del ERP: si hacían falta, escríbelas otra vez",
        nivel: "info",
      });
    else
      for (const o of pedido.observacionesDeLogos) {
        const texto = aLf(o.observaciones);
        if (texto === "" || !logosCopiados.has(o.logo.trim().toUpperCase())) continue;
        avisos.push({
          renglon: `Logotipo ${o.logo.trim()}`,
          motivo: `su observación en el ERP sigue con el logotipo: «${texto}»`,
          nivel: "info",
        });
      }
  }
  const vistos = new Set<string>();
  return {
    partidas,
    ...(observaciones ? { observaciones } : {}),
    avisos: avisos.filter((a) => {
      const k = `${a.renglon}|${a.motivo}`;
      return vistos.has(k) ? false : (vistos.add(k), true);
    }),
  };
}
