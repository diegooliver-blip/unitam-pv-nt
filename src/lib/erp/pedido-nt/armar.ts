import type { RegistroDePedido } from "@/server/pedidos/repositorio";
import { agenteDeLaSesion, usuarioDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import { ID_DE_LISTA_EN_ERP, listaValida } from "@/lib/precios";
import { claveDeTamano } from "@/lib/clave-tamano";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import type { IdTamano } from "@/lib/logo-compilador";
import {
  conValor,
  pendiente,
  type Campo,
  type LogoDelPedido,
  type ParametrosDelPedido,
  type PedidoNT,
  type ValorSql,
} from "./contrato";
import { MOTIVO_LOGOS_CON_SUPER_FAST, superFastDelPedido } from "@/lib/erp/marca-super-fast";
import {
  armarNombresXml,
  nombresConMangaCorta,
  type NombreParaElNt,
} from "@/lib/erp/textos-bordados";
import { renglonEfectivo } from "@/lib/bordado";
import {
  atributosDeCobroNt,
  cobroDeTexto,
  cuantosTextosDeClave,
  renglonesDeTexto,
  rutaDelTexto,
} from "@/lib/texto-bordado";
import { textosDeLaPrenda } from "@/lib/texto-reparto";
import type { Lista } from "@/lib/precios";
import {
  direccionDelErp,
  estadoDelErp,
  fletesCalculados,
  ID_PAQUETERIA_ENTREGA_LOCAL,
  LARGOS,
  recogeEnSucursal,
} from "@/lib/erp/entrega-domicilio";
import { costoLogoDelRenglon, precioDeLogotipoEnErp } from "@/lib/erp/precios-de-logotipo";
import { pesoDelPedido } from "@/lib/erp/peso-por-sku";
import { CANDIDATO_CVE_ENTREGA, motivoCveEntrega } from "@/lib/erp/plazos-de-entrega";
import {
  faltasDigit,
  MARCADOR_CVE_LOGO,
  xmlDeDigitalizaciones,
} from "@/lib/erp/digitalizacion-xml";
import { CLASE_PENDIENTE, PRENDAS } from "@/lib/catalogo-oficial";
import { observacionesDeSeparacion } from "@/lib/texto-separacion";

/* ARMAR EL PEDIDO PARA EL NT · RegistroDePedido (+ claves de logo) → PedidoNT.
 *
 * Todo lo que se deriva, se deriva; lo demás sale pendiente con su motivo.
 * LOS MONTOS SALEN SOLO DE `registro.calculado` (lo que recalculó el
 * servidor), nunca de `registro.solicitud`: la solicitud no trae precios y
 * `totalMostrado` es evidencia de firma, no un monto a cobrar.
 *
 * HUECO DEL ERP, REPORTADO Y NO REPLICADO EN SILENCIO: el SP ya no recalcula
 * el precio unitario de las partidas —la línea que lo hacía está comentada,
 *   spu_Pedidos_Ins_Upd.sql:239   set --PrecioUnitario = prc.UOMPRICE,
 * así que el NT guarda el precio que le mande el cliente de escritorio. Por
 * eso aquí solo viaja el del servidor. */

/** Clave de logotipo del NT indexada por `llaveDeLogo(bordado)`
 *  (`referencia::tamano::tipo`), tal como la devolvió el alta
 *  (`ResultadoAlta.cveLogotipo`). NO por la referencia sola: el mismo arte en
 *  dos tamaños o dos técnicas son dos altas distintas en el NT. */
export type ClavesDeLogo = Readonly<Record<string, string>>;

/** Llave de un logotipo del pedido: arte + tamaño + técnica. La tablet agrupa
 *  así las altas (el mismo arte «chico» en pecho y «grande» en espalda son dos
 *  logotipos del NT, cada uno con su clave). La referencia es `logo` para el
 *  catálogo y `logoNombre` (`arte:<huella>`) para arte del cliente. Estable:
 *  mismos datos, misma llave. */
export function llaveDeLogo(b: {
  arteDelCliente: boolean;
  logo: string;
  logoNombre: string;
  tamano: string;
  tipo: string;
  modo?: string | undefined;
  /** La medida real: la elección de la tablet la trae en `arte`, el bordado
   *  del servidor en `medidaCm`. Con ella el tamaño de la llave es el COBRADO. */
  arte?: { anchoCm?: number | null; altoCm?: number | null } | null | undefined;
  medidaCm?: { anchoCm: number; altoCm: number } | null | undefined;
  /** Combinación de hilos (comentario 8, 2026-12-21). Sólo cuenta en un
   *  logotipo NUEVO: cada combinación es su propia alta (`ref_logo` propio).
   *  Uno con clave viaja con su clave y su recodificación por cambio. */
  combinacionId?: string | undefined;
}): string {
  const referencia = b.arteDelCliente || !b.logo ? b.logoNombre : b.logo;
  const combinacion = b.arteDelCliente && b.combinacionId ? `::${b.combinacionId}` : "";
  return `${referencia}::${tamanoDeLaLlave(b)}::${b.tipo}${combinacion}`;
}

/** El tamaño de la llave = el escalón COBRADO (`escalonCobrado`, regla del NT
 *  sobre la medida; Diego, 2026-11-04), la MISMA fuente que el precio del
 *  bordado, el alta (`tamanoCobrado`), el kit y la digitalización. Así el alta
 *  y su renglón de pvPedKitLog dan el mismo `ref_logo`, y el mismo arte a 9 y
 *  a 25 cm son dos claves aunque la tarjeta diga lo mismo. */
function tamanoDeLaLlave(b: Parameters<typeof llaveDeLogo>[0]): string {
  if (b.tamano !== "chico" && b.tamano !== "mediano" && b.tamano !== "grande") return b.tamano;
  return escalonCobrado({
    ...(b.modo === undefined ? {} : { modo: b.modo }),
    tipo: b.tipo,
    tamano: b.tamano,
    arte: b.arte ?? b.medidaCm ?? null,
  });
}

const sn = (b: boolean): "S" | "N" => (b ? "S" : "N");
const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attrs = (o: Record<string, string | number>): string =>
  Object.entries(o)
    .map(([k, v]) => `${k}="${esc(String(v))}"`)
    .join(" ");
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** La lista de precios como la guarda el ERP: el ID de IV00108 (PRCLEVEL,
 *  varchar(15)), no el nombre de la plataforma («MEDIO MAYOREO» → «MED MAYORE»). */
export const listaDelErp = (lista: string): string => ID_DE_LISTA_EN_ERP[listaValida(lista)];

/** `IdTamano` del ERP para cada tamaño de la plataforma (4 Chico, 3 Mediano, 2 Grande). */
const ID_TAMANO: Record<string, IdTamano> = { chico: 4, mediano: 3, grande: 2 };

/** La LG00xx (Tamanio de pvPedKitLog) de una técnica y tamaño, o null si el
 *  catálogo no deja una sola de prenda (servilleta y cubrebocas fuera). */
export function claveLgDelBordado(tipo: string, tamano: string): string | null {
  const id = ID_TAMANO[tamano];
  if (!id) return null;
  const r = claveDeTamano(tipo, id);
  if (r.clave) return r.clave;
  const deprenda = r.candidatas.filter((c) => !/SERVILLETA|CUBREBOCAS/i.test(c.descripcion));
  return deprenda.length === 1 ? deprenda[0]!.clave : null;
}

/** Marca de un atributo sin dato en el XML candidato (el motivo va en el
 *  pendiente del parámetro). */
const SIN_DATO = "PENDIENTE";

type BordadoDeRenglon = RegistroDePedido["solicitud"]["partidas"][number]["renglones"][number];
type TextoDeRenglon = BordadoDeRenglon["bordados"][number]["texto"];

/** Los <Nombre/> que salen de UN bordado de texto en UN renglón (una talla):
 *  sin lista por pieza, el texto común para todas (`cantidad` null); con
 *  `nombresPorPieza`, uno por persona de esa talla con sus piezas, como el PV
 *  (`textos-entrega.ts`, PedidoItemTalla.cs:130-137, VR-6695). Renglón 1 = el
 *  nombre de la pieza; depto y texto3 los del texto base. Pieza sin nombre o
 *  lista que no cuadra con las piezas = falta (nunca el nombre de otra). */
/** R9 (texto-reparto.ts): los textos del consecutivo de UNA prenda. Un solo
 *  texto sin clave → el de siempre; varios o con clave → UNO solo con sus
 *  hasta 3 renglones repartidos (nunca un consecutivo por posición). */
function textosDelRenglon(ren: BordadoDeRenglon): TextoDeRenglon[] {
  const t = textosDeLaPrenda(ren.bordados, (p) => cuantosTextosDeClave(p) === 2);
  return t.modo === "ninguno" ? [] : t.modo === "legado" ? [t.bordado.texto] : [t.texto];
}

function nombresDelTexto(
  ren: BordadoDeRenglon,
  t: TextoDeRenglon,
): { textos: { texto: string; cantidad: number | null }[]; faltas: string[] } {
  const lista = t.nombresPorPieza;
  if (!lista) return { textos: [{ texto: t.texto, cantidad: null }], faltas: [] };
  const base = renglonesDeTexto(t.texto);
  const textos: { texto: string; cantidad: number }[] = [];
  const faltas: string[] = [];
  let vacias = 0;
  for (const pieza of lista) {
    if (pieza.talla !== ren.talla) continue;
    const nombre = (pieza.textos[0] ?? "").trim();
    if (nombre === "") {
      vacias += pieza.cantidad;
      continue;
    }
    const r2 = (pieza.textos[1] ?? "").trim() || (base[1] ?? "");
    const r3 = (pieza.textos[2] ?? "").trim() || (base[2] ?? "");
    textos.push({ texto: [nombre, r2, r3].join("\n"), cantidad: pieza.cantidad });
  }
  const suma = textos.reduce((a, x) => a + x.cantidad, 0) + vacias;
  if (vacias > 0) faltas.push(`talla ${ren.talla}: ${vacias} pieza(s) sin nombre`);
  if (suma !== ren.cantidad)
    faltas.push(`talla ${ren.talla}: ${ren.cantidad} pieza(s) y ${suma} en la lista de nombres`);
  return { textos, faltas };
}

/* La clave de posición del PV-NT es `linea+sublinea+clave`
 * (server/pedidos/contrato.ts, EsquemaBordado.posicion); el NT la pide en
 * tres campos de 2 (spu_Pedidos_Ins_Upd.sql:624-626). */
export const POSICION = /^(\d{2})(\d{2})([A-Z0-9Ñ]{2})$/u;

/** SKU del NT: clave de 13 + talla de 2 (spu_Pedidos_Ins_Upd.sql:244-245,
 *  `Clave = substring(SKU, 1, 13)`, `Talla = substring(SKU, 14, 2)`). */
export function skuDelNt(modelo: string, sku: string, talla: string): string | null {
  const junto = sku.replace(/[-\s]/g, "");
  if (
    modelo.length === 13 &&
    junto.length === 15 &&
    junto.startsWith(modelo) &&
    junto.endsWith(talla)
  ) {
    return junto;
  }
  return null;
}

/* pNOMBRES · cada bordado de texto es un <Nombre/> con sus tres renglones
 * (nombre/depto/texto3), su color (cve_color de pvcatcolor, traducido de la
 * IRIS) y su letra (cve_letra de pvcatletras). Reglas y citas en
 * `src/lib/erp/textos-bordados.ts`. Con cualquier falta, PENDIENTE honesto. */
export function nombresDelPedido(
  partidas: RegistroDePedido["solicitud"]["partidas"],
  hayTexto: boolean,
  hayMangaCorta: boolean,
): Campo<ValorSql> {
  if (!hayTexto && !hayMangaCorta) return conValor(null);
  const nombres: NombreParaElNt[] = [];
  let mangaCortaSinNombre = false;
  for (const p of partidas)
    for (const ren of p.renglones) {
      const textos = textosDelRenglon(ren);
      if ((ren.manga === "Corta" || ren.recorte) && textos.length === 0) mangaCortaSinNombre = true;
      for (const t of textos)
        for (const { texto } of nombresDelTexto(ren, t).textos) {
          const lineas = renglonesDeTexto(texto);
          const r = (i: number) => {
            const ef = renglonEfectivo(t, i);
            return { texto: lineas[i] ?? "", cveLetra: ef.tipoLetra, hiloIris: ef.hiloClave };
          };
          nombres.push({ consecutivo: nombres.length + 1, renglones: [r(0), r(1), r(2)] });
        }
    }
  const { xml, faltas } = armarNombresXml(nombresConMangaCorta(nombres, mangaCortaSinNombre));
  if (faltas.length > 0) return pendiente(`Nombres: ${faltas.join("; ")}.`, xml ?? undefined);
  return conValor(xml);
}

/* pNOMBRESPARTIDAS · N1-N3 de conocimiento/negocio/textos-bordados.md: un
 * <Item POS Consecutivo SKU MC/> POR PIEZA (EditorPedido.cs:2180-2210,
 * PedidosCRUDRepository.cs:335-353); el SP agrupa y guarda la cantidad en
 * pvPedNomMod. Los consecutivos siguen el MISMO orden que `nombresDelPedido`.
 * Con `nombresPorPieza`, cada persona lleva sólo sus piezas
 * (`nombresDelTexto`). MANGA CORTA (MC="S") queda
 * PENDIENTE: la tablet no marca qué pieza va sin nombre. */
export function nombresPartidasDelPedido(registro: RegistroDePedido): Campo<ValorSql> {
  const sol = registro.solicitud;
  const items: string[] = [];
  const faltas: string[] = [];
  let consecutivo = 0;
  let hayMangaCorta = false;
  sol.partidas.forEach((p, pi) =>
    p.renglones.forEach((ren, ri) => {
      const textos = textosDelRenglon(ren);
      if ((ren.manga === "Corta" || ren.recorte) && textos.length === 0) hayMangaCorta = true;
      const rc = registro.calculado.renglones.find(
        (r) => r.partidaOrdinal === pi + 1 && r.renglonOrdinal === ri + 1,
      );
      for (const t of textos) {
        const porPieza = nombresDelTexto(ren, t);
        for (const f of porPieza.faltas) faltas.push(`renglón ${pi + 1}.${ri + 1}, ${f}`);
        for (const { cantidad } of porPieza.textos) {
          consecutivo += 1;
          const sku = rc ? skuDelNt(rc.modelo, rc.sku, rc.talla) : null;
          if (!rc || !sku) {
            faltas.push(`texto ${consecutivo}: el renglón ${pi + 1}.${ri + 1} no tiene SKU de 15`);
            continue;
          }
          for (let k = 0; k < (cantidad ?? rc.cantidad); k++)
            items.push(`<Item POS="${pi + 1}" Consecutivo="${consecutivo}" SKU="${sku}" MC="N" />`);
        }
      }
    }),
  );
  if (hayMangaCorta)
    faltas.push(
      'MANGA CORTA sin nombre: falta saber qué piezas (MC="S"), EditorPedido.cs:2150-2178',
    );
  const xml = items.length > 0 ? `<NombresPartidas>${items.join("")}</NombresPartidas>` : null;
  if (faltas.length > 0)
    return pendiente(`NombresPartidas: ${faltas.join("; ")}.`, xml ?? undefined);
  return conValor(xml);
}

export function armarPedidoNT(registro: RegistroDePedido, claves: ClavesDeLogo = {}): PedidoNT {
  const sol = registro.solicitud;
  const m = registro.calculado.montos;
  const e = sol.entrega;
  const domicilio = e.tipo === "DOMICILIO";
  const ivaDesglosado = sol.opciones.ivaDesglosado;
  const tasa = m.tasaIva;

  /* ── Partidas y logotipos, renglón por renglón ─────────────────────────── */
  const partidas: string[] = [];
  const kitlog: string[] = [];
  const logos: LogoDelPedido[] = [];
  const faltaPartidas: string[] = [];
  const faltaLogos = new Set<string>();
  let hayBordado = false;
  let hayArteNuevo = false;
  /* Logos que se digitalizan en este pedido (arte nuevo), con su clave del
   * alta o el marcador ‹cve_logo› mientras el alta no la devuelva. */
  const logosDigit: string[] = [];
  let digitSinClave = false;
  const incluirLogo = sol.opciones.incluirLogo;

  for (const rc of registro.calculado.renglones) {
    const ren = sol.partidas[rc.partidaOrdinal - 1]?.renglones[rc.renglonOrdinal - 1];
    const bordados = ren?.bordados ?? [];
    /* R9 · el reparto de los textos de esta prenda: cada posición con texto
     * cobra SU clave con SU ruta («12» + «3», «1» + «23»…). */
    const prendaT = textosDeLaPrenda(bordados, (p) => cuantosTextosDeClave(p) === 2);
    if (prendaT.modo === "reparto")
      for (const e of prendaT.reparto.errores)
        faltaLogos.add(`renglón ${rc.partidaOrdinal}.${rc.renglonOrdinal}: ${e}`);
    const sku = skuDelNt(rc.modelo, rc.sku, rc.talla);
    if (!sku) faltaPartidas.push(`«${rc.sku}» no tiene la forma clave(13)+talla(2) del NT`);
    if (bordados.length > 0) hayBordado = true;

    /* EditorPedido.cs:2066-2082: IVA = pct × cant × precio; con IVA
     * desglosado PrecioCIVA = 0 e Importe sin IVA; si no, con IVA. El
     * `decimal.Round` sin decimales de la línea 2077 redondea a PESOS
     * enteros: se replica tal cual y queda reportado. */
    const cant = rc.cantidad;
    const precio = rc.precioUnitario;
    const iva = r2(tasa * cant * precio);
    const importe = ivaDesglosado ? r2(precio * cant) : r2(precio * cant * (1 + tasa));
    const precioCIVA = ivaDesglosado ? 0 : Math.round(precio * (1 + tasa));

    /* EditorPedido.cs:2095-2102: CostoLogo = Σ PrecioUnitario de las
     * personalizaciones del renglón; 0 si no tiene. El SP lo guarda tal cual,
     * o 0 con @pIncluirCostoLogo='N' (spu_Pedidos_Ins_Upd :1221). Los precios
     * salen del servidor (`calculado.renglones[].bordados`). */
    const preciosDelServidor = rc.bordados;
    if (bordados.length > 0 && !preciosDelServidor)
      faltaPartidas.push(
        `el renglón ${rc.partidaOrdinal}.${rc.renglonOrdinal} se guardó sin el precio de sus bordados (registro anterior al 2026-10-06)`,
      );
    const costoLogo = costoLogoDelRenglon(
      (preciosDelServidor ?? []).map((x) => x.precioUnitario),
      incluirLogo,
    );
    const clase = PRENDAS.find((x) => x.sku === rc.modelo)?.clase ?? "";
    const clasificacion = clase && clase !== CLASE_PENDIENTE ? clase : null;

    partidas.push(
      `<Partida ${attrs({
        POS: rc.partidaOrdinal,
        SKU: sku ?? "",
        SkuRelacionado: "",
        TallaRelacionado: rc.talla,
        /* Talla nueva: todo de almacén, nada de tienda (EditorPedido.cs:2590-2591). */
        Tienda: 0,
        Almacen: cant,
        /* ID del ERP (IV00108.PRCLEVEL), no el nombre de la plataforma. */
        ListaPrecios: listaDelErp(rc.lista),
        PrecioUnitario: precio,
        IVA: iva,
        Importe: importe,
        PrecioCIVA: precioCIVA,
        /* EditorPedido.cs:2095-2102 (ver arriba). */
        CostoLogo: costoLogo,
        /* EditorPedido.cs:2065-2072: CostoCinta = suma de sus cintas; 0 si no
         * hay. La tablet no captura cintas: con «incluir cinta» sale pendiente. */
        CostoCinta: 0,
        /* El ERP también manda 0: PedidoItemBD.Peso (PedidoItemBD.cs:26, int)
         * nunca se asigna al armar las partidas (EditorPedido.cs:2045-2087) y
         * PedidosCRUDRepository.cs:296 lo escribe tal cual. El peso real viaja
         * aparte, en pPesoCalculado. */
        Peso: 0,
        Surtido: 0,
      })} />`,
    );

    for (const b of bordados) {
      const llave = llaveDeLogo(b);
      if (b.arteDelCliente) hayArteNuevo = true;
      if (b.modo === "imagen") {
        /* Catálogo: su clave del NT es `b.logo` si el alta no dio otra. */
        const cve = claves[llave] ?? (b.arteDelCliente ? null : b.logo || null);
        if (b.arteDelCliente) {
          if (cve == null) digitSinClave = true;
          logosDigit.push(cve ?? `${MARCADOR_CVE_LOGO}${llave}`);
        }
        if (!logos.some((l) => l.referencia === llave))
          logos.push({ referencia: llave, cveLogotipo: cve });
        if (cve == null)
          faltaLogos.add(
            `el logotipo «${b.logoNombre || llave}» (${tamanoDeLaLlave(b)}, ${b.tipo}) no tiene clave en el NT: primero el alta del logotipo, luego el pedido`,
          );
      }
      const partes = POSICION.exec(b.posicion);
      if (!partes)
        faltaLogos.add(`la posición «${b.posicion}» no se parte en linea+sublinea+clave`);
      if (b.modo === "texto") {
        /* TEXTO: el texto va por pNombres; su COBRO es un <Item/> de
         * pLogotipos con Clave = Tamanio = LG006A/LG007A y Texto = la ruta
         * ("1","12"…), igual que el NT (PedidosCRUDRepository.cs:362-392,
         * UscEstilos.cs:259-330; conocimiento/negocio/textos-bordados.md $1/$3).
         * Hasta el 2026-11-13 se saltaba: CostoLogo lo sumaba y pvPedKitLog no. */
        if (b.texto.texto.trim() === "") continue;
        /* Regla ÚNICA del cobro (texto-bordado.ts `cobroDeTexto` →
         * textos-bordados.ts `articuloDeRuta`), la misma de calculo.ts y del
         * PV: un renglón LG006A, dos o más LG007A («13», «23» incluidos). Sólo
         * «123» —que el ERP nunca cobró— deja el tercero como hueco. */
        const asignado = prendaT.modo === "reparto" ? prendaT.rutaDe(b.posicion) : null;
        if (prendaT.modo === "reparto" && !asignado) continue;
        const ruta = asignado ? asignado.ruta : rutaDelTexto(b.texto.texto);
        const ren0t = sol.partidas[rc.partidaOrdinal - 1];
        const listaPlataformaT = (ren0t?.listaBordado ?? rc.lista) as Lista;
        const listaTexto = listaDelErp(listaPlataformaT);
        const cobroT = cobroDeTexto(
          ruta,
          cant,
          listaPlataformaT,
          asignado ? asignado.clave === "LG007A" : cuantosTextosDeClave(b.posicion) === 2,
        );
        for (const h of cobroT.huecos) faltaLogos.add(h);
        const atributosT = cobroT.partidas[0] ? atributosDeCobroNt(cobroT.partidas[0]) : null;
        const articulo = atributosT?.["Clave"] ?? null;
        const delServidorT = preciosDelServidor?.find((x) => x.posicion === b.posicion);
        const precioT = delServidorT ? r2(delServidorT.precioUnitario) : null;
        if (precioT == null && preciosDelServidor)
          faltaLogos.add(`el servidor no guardó precio para el texto en ${b.posicion}`);
        /* Como el logotipo y el PV: el SP cruza PrecioUnitario contra IV00108
         * (ITEMNMBR = Tamanio, PRCLEVEL = ListaPrecios). Si no cuadra se avisa
         * ANTES de mandar, no lo rechaza el NT después. */
        const ivT = cobroT.partidas[0]?.precioUnitario ?? null;
        if (precioT != null && articulo) {
          if (ivT == null)
            faltaLogos.add(`${articulo} no tiene precio en IV00108 para la lista ${listaTexto}`);
          else if (Math.abs(ivT - precioT) > 0.005)
            faltaLogos.add(
              `el precio del texto del servidor (${precioT}) no es el de IV00108 para ${articulo} en ${listaTexto} (${ivT})`,
            );
        }
        const importeT =
          precioT == null
            ? null
            : ivaDesglosado
              ? r2(precioT * cant)
              : r2(precioT * cant * (1 + tasa));
        kitlog.push(
          `<Item ${attrs({
            POS: rc.partidaOrdinal,
            SKU: sku ?? SIN_DATO,
            Clasificacion: clasificacion ?? SIN_DATO,
            Cantidad: cant,
            ListaPrecios: listaTexto,
            PrecioUnitario: precioT ?? SIN_DATO,
            Importe: importeT ?? SIN_DATO,
            Clave: articulo ?? SIN_DATO,
            Tamanio: articulo ?? SIN_DATO,
            Posicion: partes ? partes[3]! : SIN_DATO,
            Linea: partes ? partes[1]! : SIN_DATO,
            Sublinea: partes ? partes[2]! : SIN_DATO,
            Texto: atributosT?.["Texto"] ?? ruta,
          })} />`,
        );
        continue;
      }
      if (b.modo !== "imagen") continue;
      /* pvPedKitLog: un Item por bordado de CADA renglón (talla), con la
       * cantidad de ese renglón. La llave de la posición es
       * linea(2)+sublinea(2)+posición(2); el SP lee Posicion varchar(2), Linea
       * y Sublinea aparte (spu_Pedidos_Ins_Upd.sql:651-687). */
      const cveKit = claves[llave] ?? (b.arteDelCliente ? null : b.logo || null);
      /* El escalón COBRADO, el mismo de la llave y del precio del servidor. */
      const cobrado = tamanoDeLaLlave(b);
      const tamanio = claveLgDelBordado(b.tipo, cobrado);
      if (!tamanio) faltaLogos.add(`sin clave de tamaño LGxxxx única para ${b.tipo} ${cobrado}`);
      const ren0 = sol.partidas[rc.partidaOrdinal - 1];
      const listaKit = listaDelErp(ren0?.listaBordado ?? rc.lista);
      /* Precio del servidor para ESTE bordado (misma posición del renglón). */
      const delServidor = preciosDelServidor?.find((x) => x.posicion === b.posicion);
      const precioKit = delServidor ? r2(delServidor.precioUnitario) : null;
      if (precioKit == null && preciosDelServidor)
        faltaLogos.add(`el servidor no guardó precio para el bordado en ${b.posicion}`);
      /* El SP cruza el precio contra IV00108 con ITEMNMBR = Tamanio y
       * PRCLEVEL = ListaPrecios (:777-786): si no coincide, no se manda. */
      if (precioKit != null && tamanio) {
        const iv = precioDeLogotipoEnErp(tamanio, listaKit);
        if (iv == null)
          faltaLogos.add(`${tamanio} no tiene precio en IV00108 para la lista ${listaKit}`);
        else if (Math.abs(iv - precioKit) > 0.005)
          faltaLogos.add(
            `el precio del servidor (${precioKit}) no es el de IV00108 para ${tamanio} en ${listaKit} (${iv})`,
          );
      }
      if (!clasificacion)
        faltaLogos.add(
          `el modelo ${rc.modelo} no tiene clase (IV00101.ITMCLSCD) en el catálogo oficial`,
        );
      /* PedidoItemPersonalizacion.cs:151-153: Importe = round(precio,2) × cant;
       * con IVA incluido, Importe + IVA (EditorPedido.cs:2231-2240). */
      const importeKit =
        precioKit == null
          ? null
          : ivaDesglosado
            ? r2(precioKit * cant)
            : r2(precioKit * cant * (1 + tasa));
      kitlog.push(
        `<Item ${attrs({
          POS: rc.partidaOrdinal,
          SKU: sku ?? SIN_DATO,
          /* EditorPedido.cs:2219: la clase de la prenda (ITMCLSCD). */
          Clasificacion: clasificacion ?? SIN_DATO,
          Cantidad: cant,
          ListaPrecios: listaKit,
          PrecioUnitario: precioKit ?? SIN_DATO,
          Importe: importeKit ?? SIN_DATO,
          Clave: cveKit ?? SIN_DATO,
          Tamanio: tamanio ?? SIN_DATO,
          Posicion: partes ? partes[3]! : SIN_DATO,
          Linea: partes ? partes[1]! : SIN_DATO,
          Sublinea: partes ? partes[2]! : SIN_DATO,
        })} />`,
      );
    }
  }

  if (sol.opciones.incluirCinta)
    faltaPartidas.push(
      "CostoCinta por renglón sale de la suma de precios de sus cintas, que la tablet no captura",
    );

  /* pPesoCalculado (peso-por-sku.ts): todo va de almacén (Tienda 0), y con
   * Entrega Local (3) el NT cae a PedidoItem.cs:396 = Σ kg × almacén. */
  const peso = pesoDelPedido(
    registro.calculado.renglones.map((rc) => ({
      modelo: rc.modelo,
      talla: rc.talla,
      almacen: rc.cantidad,
    })),
    ID_PAQUETERIA_ENTREGA_LOCAL,
  );

  /* pDigitalizaciones (digitalizacion-xml.ts): <Digit><Item logo=".."/></Digit>
   * con un logo por arte nuevo. Hoy la digitalización se cobra como servicio del
   * pedido (calculo.ts serviciosDe, LG012A/LG013A) y NO viaja como partida
   * DIGIT% en pPartidas: con eso la regla «conteo» del SP (:489-493) no cuadra
   * y el XML sale pendiente con el candidato armado. */
  const xmlDigit = xmlDeDigitalizaciones(logosDigit);
  const faltaDigit = [
    ...(digitSinClave
      ? [
          `${MARCADOR_CVE_LOGO} es la clave que devolverá el alta del logotipo (primero el alta, luego el pedido)`,
        ]
      : []),
    ...faltasDigit([], logosDigit).map(
      (f) => `${f}; la partida DIGIT% (DIGITALIZACION) aún no viaja en pPartidas`,
    ),
  ];

  const hayTexto = sol.partidas.some((p) =>
    p.renglones.some((x) => x.bordados.some((b) => b.modo === "texto")),
  );
  const hayMangaCorta = sol.partidas.some((p) =>
    p.renglones.some((x) => x.manga === "Corta" || x.recorte),
  );
  /* SuperFast es del pedido: una partida marcada lo marca (marca-super-fast.ts). */
  const superFast = superFastDelPedido(sol.partidas);
  if (superFast === "S" && hayBordado) faltaLogos.add(MOTIVO_LOGOS_CON_SUPER_FAST);

  /* ── Campos del encabezado ─────────────────────────────────────────────── */
  const v = <T extends ValorSql>(x: T): Campo<ValorSql> => conValor(x);
  const cte = sol.cliente;
  /* Entrega (pvpedobserv): en tienda van vacíos (orden de Diego 2026-10-06);
   * a domicilio, recortados al largo del parámetro del SP (entrega-domicilio.ts
   * LARGOS: SQL Server truncaría en silencio). */
  const deDomicilio = (x: string, campo: keyof typeof LARGOS): Campo<ValorSql> =>
    v(domicilio ? x.trim().slice(0, LARGOS[campo]) : "");

  const parametros: ParametrosDelPedido = {
    /* spu_Pedidos_Ins_Upd.sql:860: alta nueva = serie y folio en null. */
    pSerie: v(null),
    pFolio: v(null),
    /* Se escribe en la cuenta PRUEBAS, nunca en la sucursal de la tablet
     * (Diego, 2026-10-06, hardcodes.ts SUCURSAL_DEL_ENVIO). */
    pCve_Sucursal: v(sucursalDelEnvio()),
    pCve_Cte:
      cte.registrado && cte.clave.trim()
        ? v(cte.clave.trim())
        : pendiente(
            "El cliente no tiene clave en el NT: hay que darlo de alta primero (el SP rechaza cliente vacío, línea 111).",
          ),
    /* EditorPedido.cs:1988-1991: solo si hay prospecto; el PV-NT no liga prospectos. */
    pProspecto: v(0),
    /* JBARRIOS fijo (Diego, 2026-10-05/06, hardcodes.ts AGENTE_FIJO). */
    pAgente: v(agenteDeLaSesion()),
    /* EditorPedido.cs:2281 (usuario.ID): JBARRIOS fijo por orden de Diego
     * (2026-10-06, hardcodes.ts USUARIO_DEL_ERP). */
    pCve_Usuario: v(usuarioDeLaSesion()),
    pOrd_Compra: v(cte.ordenCompra),
    pFechaEnt: e.fechaEntrega ? v(e.fechaEntrega) : pendiente("Sin fecha de entrega capturada."),
    pCotizacion: v(""),
    /* Hueco declarado (plazos-de-entrega.ts): el NT no tiene omisión. */
    pCve_Entrega: pendiente(motivoCveEntrega(sol.sucursal), CANDIDATO_CVE_ENTREGA),
    pMontoApartado: v(m.apartado),
    pSurtirParcial: v(sn(sol.opciones.surtirParcial)),
    /* PedidosCRUDRepository.cs:32: IVAIncluido = IVADesglosado ? "N" : "S". */
    pIVAIncluido: v(ivaDesglosado ? "N" : "S"),
    pPrendasDaniadas: v(sn(sol.opciones.prendasDanadas)),
    pIncluirCostoLogo: v(sn(sol.opciones.incluirLogo)),
    pIncluirCostoCinta: v(sn(sol.opciones.incluirCinta)),
    pSubtotal: v(m.subtotal),
    pIVA: v(m.iva),
    pTotal: v(m.total),
    /* 'S' con «todo manga corta» o con CUALQUIER renglón con corte de manga;
     * el corte por renglón además viaja en pNombres «MANGA CORTA»
     * (EditorPedido.cs:2150-2178). */
    pMangaCorta: v(sn(sol.opciones.todoMC || hayMangaCorta)),
    /* UscPedidosEdit.cs:1322-1329: sin el interruptor, false. */
    pPersonalizaPeso: v("N"),
    /* Entrega Local (3) no cobra flete: UscComentariosEdit.cs:216-218, :466-470. */
    pFletesCalculados: v(fletesCalculados(ID_PAQUETERIA_ENTREGA_LOCAL) ?? 0),
    pPesoCalculado: peso.ok ? v(peso.kg) : pendiente(peso.motivo, String(peso.kgParcial)),
    /* Valor por omisión del propio SP (línea 35); el PV-NT no hace envío directo. */
    pEnvioDirecto: v("N"),
    /* D3 (texto-separacion.ts): el lado y la separación del texto respecto al
     * logotipo se SUMAN a las observaciones; la clave ERP no cambia. */
    pObservaciones: v(
      observacionesDeSeparacion(sol.partidas).reduce(
        (acc, l) => (acc.trim() === "" ? l : `${acc}\n${l}`),
        sol.observaciones,
      ),
    ),
    /* ── pvpedobserv · ENTREGA (Diego 2026-10-06, src/lib/erp/entrega-domicilio.ts)
     * Domicilio: las columnas verdes del Excel, recortadas al largo del
     * parámetro del SP. Tienda: vacías. Paquetería SIEMPRE 3 (Entrega Local),
     * Sucursal fija. dir_entrega con el formato de PedidoDireccion.cs:32-89. */
    pDir_entrega: v(domicilio ? direccionDelErp(e) : ""),
    pCodigoPostal: deDomicilio(e.codigoPostal, "codigoPostal"),
    pCalle1: deDomicilio(e.calle, "calle"),
    pCalle2: deDomicilio(e.calle2 ?? "", "calle2"),
    pNumExt: deDomicilio(e.numExt, "numExt"),
    pNumInt: deDomicilio(e.numInt, "numInt"),
    pCiudad: deDomicilio(e.municipio, "municipio"),
    pColonia: deDomicilio(e.colonia, "colonia"),
    pEstado: deDomicilio(estadoDelErp(e.estado), "estado"),
    pTelefono: deDomicilio(e.telefono, "telefono"),
    pCelular: deDomicilio(e.celular ?? "", "celular"),
    pAtencionA: deDomicilio(e.atencionA, "atencionA"),
    pId_Paqueteria: v(ID_PAQUETERIA_ENTREGA_LOCAL),
    /* UscComentariosEdit.cs:281-282 (TipoEnvio S/N); el SP lo ignora (SP:165, :1057-1061). */
    pRecogeEnSucural: v(recogeEnSucursal(e)),
    pPartidas:
      faltaPartidas.length === 0
        ? v(`<Partidas>${partidas.join("")}</Partidas>`)
        : pendiente(
            `Partidas: ${faltaPartidas.join("; ")}.`,
            `<Partidas>${partidas.join("")}</Partidas>`,
          ),
    /* PedidosCRUDRepository.cs:74-84: sin nombres no se manda el XML. */
    pNombres: nombresDelPedido(sol.partidas, hayTexto, hayMangaCorta),
    pNombresPartidas: hayTexto || hayMangaCorta ? nombresPartidasDelPedido(registro) : v(null),
    pLogotipos: !hayBordado
      ? v(null)
      : faltaLogos.size === 0
        ? v(`<Logotipos>${kitlog.join("")}</Logotipos>`)
        : pendiente(
            `Logotipos: ${[...faltaLogos].join("; ")}.`,
            `<Logotipos>${kitlog.join("")}</Logotipos>`,
          ),
    /* La tablet no captura cintas por renglón; sin cintas, sin XML (PedidosCRUDRepository.cs:92-96). */
    pCintas: sol.opciones.incluirCinta
      ? pendiente("La tablet marca «incluir cinta» pero no captura cintas por renglón.")
      : v(null),
    pDigitalizaciones: !hayArteNuevo
      ? v(null)
      : faltaDigit.length === 0
        ? v(xmlDigit)
        : pendiente(`Digitalizaciones: ${faltaDigit.join("; ")}.`, xmlDigit),
    pPedidoComplemento: v(""),
    /* pvpedobserv.Sucursal: «hardcodeado desde app» (Excel de Diego 2026-10-06).
     * Constante local hasta que exista SUCURSAL_DEL_ENVIO en hardcodes.ts. */
    pSucursalEnvia: v(sucursalDelEnvio()),
    pComplementoPropCli: v(0),
    /* Mandato de Diego 2026-10-06: SuperFast SÓLO SE MARCA. La marca de la
     * tablet (Partida.express) es la del NT: EditorPedido.cs:2048
     * `item.SuperFast = this.SuperFast ? "S" : "N"` → @pSuperFast
     * (spu_Pedidos_Ins_Upd.sql:63, :985, :1046). Sin cargo ni plazo propio. */
    pSuperFast: v(superFast),
    /* Valor por omisión del SP (línea 64). */
    pRecuperar: v("N"),
  };

  return {
    parametros,
    contexto: {
      folioPvNt: registro.folio,
      idempotencia: registro.llaveIdempotencia,
      sucursal: sucursalDelEnvio(),
      logos,
    },
  };
}
