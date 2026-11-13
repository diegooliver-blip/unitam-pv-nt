import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { PRENDAS, precioPrenda, type Prenda } from "@/lib/catalogo-oficial";
import { FILAS } from "@/lib/variantes-matriz";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { TEXTO_INICIAL, type TamanoBordado } from "@/lib/bordado";
import { SKU_TEXTO_1, SKU_TEXTO_2 } from "@/lib/texto-bordado";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { mangaDeDescripcion } from "@/lib/erp/catalogo-vivo";
import { topeDelNt } from "@/lib/erp/estado-de-talla";
import { SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { recorteDeMangaPara } from "@/lib/manga-de-la-prenda";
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
 */

/** `info` = se copió, pero hay algo que revisar; `fuera` (u omitido) = no se copió. */
export type AvisoDeCopia = { renglon: string; motivo: string; nivel?: "info" | "fuera" };
export type PartidaNueva = Omit<Partida, "id" | "grupo" | "express">;
export type ResultadoDeCopia = { partidas: PartidaNueva[]; avisos: AvisoDeCopia[] };
/** Lo que el ERP sabe del logotipo (`/erp/cliente-logotipos`): su sucursal
 *  dueña y la medida con que se digitalizó. Ausente = no se sabe. */
export type DatosDelLogotipo = {
  sucursal?: string;
  anchoCm?: number | null;
  altoCm?: number | null;
};

/* RECODIFICACIÓN CON LA MEDIDA DE LA COMPRA (Diego, 2026-11-12). Todo logotipo
 * que entra por «Comprar otra vez» es una RECODIFICACIÓN de su LN… con la
 * medida de la compra anterior (`recodificar.deCompra`); la medida, el tamaño
 * y la técnica no se cambian (lo decide `recodificacion-por-cambio.ts`); los
 * hilos y los textos sí. Se cobra con la misma regla que la recodificación de
 * otra sucursal (`cargosDeRecodificacion`): una digitalización LG012A
 * (bordado) o LG013A (impreso) a precio de lista, una vez por logotipo. */
type Contexto = {
  compra: { serie: string; folio: string };
  logos: ReadonlyMap<string, DatosDelLogotipo>;
};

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

/** Modelos de prenda del pedido que no están en el catálogo de la plataforma:
 *  los que hay que consultar en el ERP antes de copiar. */
export function modelosFueraDelCatalogo(pedido: PedidoDelErp): string[] {
  const out = new Set<string>();
  for (const p of pedido.partidas) {
    if (!esPrenda(p.clase)) continue;
    const modelo = p.clave.slice(0, 13).toUpperCase();
    if (!prendaDe(modelo)) out.add(modelo);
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
  const avisos = [`${modelo} no está en el catálogo de la plataforma; se tomó del ERP`];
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
const textoDe = (t: TextoDelErp) => ({
  ...TEXTO_INICIAL,
  texto: t.renglones.map((r) => r.texto).join("\n"),
  hiloClave: t.renglones[0]?.color || null,
  tipoLetra: t.renglones[0]?.letra || null,
  porRenglon: t.renglones.map((r) => ({
    hiloClave: r.color || null,
    tipoLetra: r.letra || null,
  })),
});

function eleccionesDe(
  p: PartidaDelPedidoErp,
  modelo: string,
  etiqueta: string,
  avisos: AvisoDeCopia[],
  /** El texto de ESTAS piezas (nombres por pieza); `null` = sin texto. */
  t: TextoDelErp | null,
  ctx: Contexto,
): Record<string, Eleccion> {
  const out: Record<string, Eleccion> = {};
  for (const l of p.logos) {
    const clave = `${l.linea}${l.sublinea}${l.posicion}`;
    const donde = l.descripcionPosicion || clave;
    const pos = posicionDeClave(clave, modelo);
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
    const datos = ctx.logos.get(l.logo.trim().toUpperCase());
    const ancho = datos?.anchoCm ?? null;
    const alto = datos?.altoCm ?? null;
    const conMedida = ancho != null && alto != null && ancho > 0 && alto > 0;
    if (!conMedida)
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: el ERP no trae su medida en cm; se respeta su tamaño ${tam.tamano} (${l.claveTamano})`,
        nivel: "info",
      });
    const recodificar: Recodificar = {
      cveLogo: l.logo.trim(),
      deSucursal: (datos?.sucursal || SUCURSAL_DEL_ENVIO).trim().toUpperCase(),
      impreso: /impres/i.test(tam.tipo),
      observacion: `Comprar otra vez: ${ctx.compra.serie}-${ctx.compra.folio}`,
      deCompra: { serie: ctx.compra.serie, folio: ctx.compra.folio },
    };
    out[clave] = {
      ...ELECCION_INICIAL,
      logo: l.logo,
      logoNombre: l.descripcion,
      arteDelCliente: false,
      tipo: tam.tipo,
      tamano: tam.tamano,
      origenDeLaClave: { tipo: tam.tipo, tamano: tam.tamano },
      recodificar,
      ...(conMedida
        ? {
            arte: {
              aro: null,
              anchoCm: ancho,
              altoCm: alto,
              vertices: [],
              segmentos: [],
              claveTamano: l.claveTamano.trim().toUpperCase(),
              confianza: 0,
              anchoPx: 0,
              altoPx: 0,
              medidaFijada: true,
              medidaSugerida: false,
            },
          }
        : {}),
      ...(texto ? { texto: textoDe(texto) } : {}),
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
  /** `/erp/cliente-logotipos` por LN… (mayúsculas): sucursal y medida. */
  logos: ReadonlyMap<string, DatosDelLogotipo> = new Map(),
): ResultadoDeCopia {
  const lista = listaValida(listaDeHoy);
  const avisos: AvisoDeCopia[] = [];
  const ctx: Contexto = { compra: { serie: pedido.serie, folio: pedido.folio }, logos };
  const porModelo = new Map<string, PartidaNueva[]>();
  for (const p of pedido.partidas) {
    if (!esPrenda(p.clase)) continue; // servicios (digitalización, flete): los vuelve a calcular el pedido
    const modelo = p.clave.slice(0, 13).toUpperCase();
    const talla = p.talla.trim().toUpperCase();
    const etiqueta = `${p.descripcion || modelo} · ${talla}`;
    const prenda = prendaDe(modelo);
    if (!prenda) {
      const pedida = Math.round(p.cantidad);
      if (pedida <= 0) continue;
      const r = renglonDelErp(
        modelo,
        talla,
        pedida,
        p.descripcion.trim(),
        articulos.get(modelo),
        lista,
      );
      if (!r.ok) {
        avisos.push({ renglon: etiqueta, motivo: r.motivo, nivel: "fuera" });
        continue;
      }
      for (const m of r.avisos) avisos.push({ renglon: etiqueta, motivo: m, nivel: "info" });
      const cabeza = {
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
          ...mangaDe(
            g.mangaCorta,
            { sku: modelo, clase: p.clase, descripcion: r.descripcion, manga: cabeza.mangaBase },
            etiqueta,
            avisos,
          ),
          elecciones: eleccionesDe(p, modelo, etiqueta, avisos, g.texto, ctx),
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
        elecciones: eleccionesDe(p, prenda.sku, etiqueta, avisos, g.texto, ctx),
      });
  }
  /* Lo que la lectura del ERP no trae no se inventa: se dice. */
  avisos.push({
    renglon: `Compra ${pedido.serie}-${pedido.folio}`,
    motivo:
      "las observaciones del pedido y de cada logotipo no vienen en la consulta del ERP: si hacían falta, escríbelas otra vez",
    nivel: "info",
  });
  const partidas = [...porModelo.values()].flat();
  for (const p of partidas)
    if (p.renglones.some((r) => Object.keys(r.elecciones).length > 0)) p.llevaBordado = true;
  const vistos = new Set<string>();
  return {
    partidas,
    avisos: avisos.filter((a) => {
      const k = `${a.renglon}|${a.motivo}`;
      return vistos.has(k) ? false : (vistos.add(k), true);
    }),
  };
}
