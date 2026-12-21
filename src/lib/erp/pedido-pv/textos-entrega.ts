import type { Entrega } from "@/lib/calculo";
import { renglonEfectivo } from "@/lib/bordado";
import { cuantosTextosDeClave, MAX_RENGLONES_TEXTO } from "@/lib/texto-bordado";
import { textosDeLaPrenda } from "@/lib/texto-reparto";
import {
  colorDelErp,
  LARGO_MAX_TEXTO,
  letraDelErp,
  mensajeTextoLargo,
  NOMBRE_MANGA_CORTA,
  revisarRenglon,
  type NumeroDeRenglon,
} from "@/lib/erp/textos-bordados";
import {
  coloniaDelCp,
  consultarCp,
  estadoDelErp,
  ESTADOS_DEL_ERP,
  hayCatalogoCp,
  type InfoCp,
  LARGOS,
  MAX_CALLE_Y_NUMERO,
  sucursalDelEnvioLocal,
  telefonoDelErp,
} from "@/lib/erp/entrega-domicilio";
import type {
  EntradaPedidoPv,
  Pendiente,
  Seccion,
  TipoDePendiente,
} from "@/lib/erp/pedido-pv/tipos";
import { sucursalDelEnvio } from "@/lib/erp/identidad";

/* TEXTOS BORDADOS Y ENTREGA · `pvpednombre[]` + `pvpedobserv` de
 * `Usp_InsPedidoPv` (Diego, 2026-10-08; contrato en docs/erp/pedido-pv-contrato.md).
 *
 * Llaves y largos = el WITH del SP (bloque 2.5, hoy comentado en la definición
 * viva): cve_sucursal VARCHAR(5), nombre/texto3 VARCHAR(100), depto VARCHAR(50),
 * cve_color y cve_letra VARCHAR(5). PERO la tabla real tiene nombre, depto y
 * texto3 en varchar(50) (INFORMATION_SCHEMA.COLUMNS, 2026-10-08): el WITH de
 * 100 dejaría pasar un texto de 51+ que truena el INSERT. Manda la tabla: los
 * tres se topan a `LARGO_MAX_TEXTO` (50) y lo que pase va Pendiente de captura
 * con el texto completo, sin recortar. El SP NO lee ninguna llave de partida para
 * pvpednombre (sin num_part en su WITH), así que no se inventa una.
 * `pvpedobserv` lo lee con JSON_VALUE (sin largos en el SP): mandan los largos
 * de los parámetros del ERP (`LARGOS`, entrega-domicilio.ts). Nada se recorta:
 * lo que no cabe o no cuadra va `null` + Pendiente. */

export type NombrePv = {
  cve_sucursal: string;
  nombre: string;
  depto: string;
  cve_colorn: string;
  cve_letran: string;
  cve_colord: string;
  cve_letrad: string;
  texto3: string;
  cve_colort3: string;
  cve_letrat3: string;
};

export type ObservPv = {
  cve_sucursal: string;
  Sucursal: string;
  codigo_postal: string | null;
  DDireccion1: string | null;
  DDireccion2: string | null;
  DNumExterior: string | null;
  DNumInterior: string | null;
  DCiudad: string | null;
  DColonia: string | null;
  DEstado: string | null;
  Telefono: string | null;
  Celular: string | null;
  AtencionA: string | null;
};

/** Qué renglón del pedido (partida + talla de la solicitud) lleva qué nombre
 *  de `pvpednombre` (1 = el primero): la materia de pvpednommod (SP v4.3). */
export type LigaNombre = {
  partidaOrdinal: number;
  renglonOrdinal: number;
  nombre: number;
  /** Piezas del renglón que llevan ESTE nombre (nombre por pieza). Sin él,
   *  el nombre cubre todas las piezas del renglón (un texto para todos). */
  cantidad?: number;
};

export type TextosEntrega = {
  pvpednombre: NombrePv[];
  pvpedobserv: ObservPv | null;
  /** SP v4.3 · pvpednommod. */
  ligasNombre: LigaNombre[];
  /** 2026-12-21 · CORTE DE MANGA POR GRUPO DE PIEZAS (comentario 17): los
   *  renglones que se cortan, SÓLO cuando la misma SKU de una partida viaja
   *  con mangas distintas. Vacío en todo pedido sin manga por grupo (y entonces
   *  el renglón «MANGA CORTA» de siempre, byte a byte). `armar.ts` les pone su
   *  `num_part` y los escribe con `filasDeMangaCorta`. */
  cortesDeManga: CorteDeManga[];
};

export type CorteDeManga = {
  partidaOrdinal: number;
  renglonOrdinal: number;
  talla: string;
  cantidad: number;
};

/** ¿La misma SKU de una partida viaja con mangas o recortes distintos? Es la
 *  misma pregunta que `variantesDeManga` (grupos-de-piezas.ts) le hace a los
 *  `num_part`. */
function cortesPorGrupo(entrada: EntradaPedidoPv): CorteDeManga[] {
  const partidas = entrada.registro.solicitud.partidas;
  const vistas = new Map<string, Set<string>>();
  for (const [ip, p] of partidas.entries())
    for (const ren of p.renglones) {
      const k = `${ip}|${ren.sku}`;
      vistas.set(k, (vistas.get(k) ?? new Set()).add(`${ren.manga}|${ren.recorte ? 1 : 0}`));
    }
  if (![...vistas.values()].some((v) => v.size > 1)) return [];
  return partidas.flatMap((p, ip) =>
    p.renglones.flatMap((ren, ir) =>
      ren.manga === "Corta" || ren.recorte
        ? [{ partidaOrdinal: ip + 1, renglonOrdinal: ir + 1, talla: ren.talla, cantidad: ren.cantidad }]
        : [],
    ),
  );
}

/** CUÁLES PIEZAS SE CORTAN, EN TEXTO, PORQUE NO HAY CAMPO. El contrato con el
 *  NT sólo tiene la manga corta GLOBAL del pedido (`pMangaCorta`,
 *  pedido-nt/contrato.ts r(31)) y el renglón «MANGA CORTA» sin partida ni
 *  cantidad (R11, EditorPedido.cs:2150-2178); `pvpednommod.mc` viaja fijo en
 *  'N'. Mientras Sistemas no dé un campo de manga por partida (hueco
 *  declarado), el taller lo lee aquí: «MANGA CORTA 002: 3 PZAS TALLA M»
 *  (partida del NT: piezas y talla), en renglones de hasta 50 letras. */
export function filasDeMangaCorta(
  cortes: readonly { numPart: string; talla: string; cantidad: number }[],
): NombrePv[] {
  const juntos = new Map<string, number>();
  for (const c of cortes) {
    const k = `${c.numPart}|${c.talla}`;
    juntos.set(k, (juntos.get(k) ?? 0) + c.cantidad);
  }
  const porPartida = new Map<string, string[]>();
  for (const [k, n] of juntos) {
    const [numPart, talla] = k.split("|") as [string, string];
    porPartida.set(numPart, [...(porPartida.get(numPart) ?? []), `${n} ${n === 1 ? "PZA" : "PZAS"} TALLA ${talla}`]);
  }
  const trozos = [...porPartida].flatMap(([numPart, tallas]) =>
    tallas.map((t) => `${numPart}: ${t}`),
  );
  const filas: string[] = [];
  for (const t of trozos) {
    const ultima = filas[filas.length - 1];
    if (ultima !== undefined && `${ultima}; ${t}`.length <= LARGO_NOMBRE_PV) filas[filas.length - 1] = `${ultima}; ${t}`;
    else filas.push(`${NOMBRE_MANGA_CORTA} ${t}`);
  }
  return filas.map((nombre) => ({ ...nombreVacio(), nombre }));
}
const LARGO_NOMBRE_PV = 50;

/** Los renglones CONSERVANDO SU POSICIÓN: si el 2 va vacío, el 3 sigue siendo
 *  texto3 (no se recorre a depto). `renglonesDeTexto` (texto-bordado.ts) los
 *  compacta para la pantalla; aquí no. `extra` = renglones con texto pasados
 *  del 3, que no tienen columna en pvpednombre. */
export function renglonesConPosicion(texto: string): {
  renglones: [string, string, string];
  extra: number;
} {
  const crudos = texto.split("\n").map((r) => r.trim());
  /* Los renglones vacíos AL FINAL no cuentan (un Enter de más). */
  while (crudos.length > 0 && crudos[crudos.length - 1] === "") crudos.pop();
  return {
    renglones: [crudos[0] ?? "", crudos[1] ?? "", crudos[2] ?? ""],
    extra: crudos.slice(MAX_RENGLONES_TEXTO).filter((r) => r !== "").length,
  };
}

const COLS: readonly { texto: keyof NombrePv; color: keyof NombrePv; letra: keyof NombrePv }[] = [
  { texto: "nombre", color: "cve_colorn", letra: "cve_letran" },
  { texto: "depto", color: "cve_colord", letra: "cve_letrad" },
  { texto: "texto3", color: "cve_colort3", letra: "cve_letrat3" },
];
const LARGO_CVE = 5;

const nombreVacio = (): NombrePv => ({
  cve_sucursal: sucursalDelEnvio(),
  nombre: "",
  depto: "",
  cve_colorn: "",
  cve_letran: "",
  cve_colord: "",
  cve_letrad: "",
  texto3: "",
  cve_colort3: "",
  cve_letrat3: "",
});

/* UN RENGLÓN POR NOMBRE DISTINTO, como el NT: el mismo texto en varias tallas
 * o partidas es UN pvpednombre y la liga a cada partida va en pvpednommod
 * (filas reales: N- 110606 NORTE, «0001» en las partidas 001 y 002 con 2
 * piezas cada una; N- 110656, un nombre para 2 piezas). */
function seccionNombres(
  entrada: EntradaPedidoPv,
): Seccion<NombrePv[]> & { ligas: LigaNombre[]; cortes: CorteDeManga[] } {
  const datos: NombrePv[] = [];
  const pendientes: Pendiente[] = [];
  const ligas: LigaNombre[] = [];
  const indice = new Map<string, number>();
  let mangaCortaSinNombre = false;
  const cortes = cortesPorGrupo(entrada);
  for (const [ip, p] of entrada.registro.solicitud.partidas.entries())
    for (const [ir, ren] of p.renglones.entries()) {
      /* R9 (texto-reparto.ts): UN pvpednombre por pieza con los hasta 3 textos
       * de TODAS sus posiciones; un solo texto sin clave, el de siempre. */
      const prenda = textosDeLaPrenda(ren.bordados, (pos) => cuantosTextosDeClave(pos) === 2);
      const textos =
        prenda.modo === "ninguno"
          ? []
          : [{ texto: prenda.modo === "legado" ? prenda.bordado.texto : prenda.texto }];
      if (prenda.modo === "reparto")
        for (const motivo of prenda.reparto.errores)
          pendientes.push({
            tipo: "captura",
            campo: `pvpednombre[partida ${ip + 1}, talla ${ren.talla}]`,
            motivo,
          });
      if ((ren.manga === "Corta" || ren.recorte) && textos.length === 0) mangaCortaSinNombre = true;
      for (const b of textos) {
        const lista = b.texto.nombresPorPieza;
        if (!lista) {
          agregar(b.texto.texto, b.texto, ip + 1, ir + 1);
          continue;
        }
        /* NOMBRE POR PIEZA (Diego, 2026-11-17): como el NT (PedidoItemTalla.cs:130-137,
         * EditorPedido.cs:2130-2210; real VR-6695), un pvpednombre por persona y
         * su liga con las piezas que la llevan. El renglón 1 es el de la pieza;
         * depto y texto3 son los del texto base, comunes a todas. */
        const base = renglonesConPosicion(b.texto.texto).renglones;
        const campo = `pvpednommod[partida ${ip + 1}, talla ${ren.talla}]`;
        let conNombre = 0;
        let vacias = 0;
        for (const pieza of lista) {
          if (pieza.talla !== ren.talla) continue;
          const nombre = (pieza.textos[0] ?? "").trim();
          if (nombre === "") {
            vacias += pieza.cantidad;
            continue;
          }
          const r2 = (pieza.textos[1] ?? "").trim() || base[1];
          const r3 = (pieza.textos[2] ?? "").trim() || base[2];
          agregar([nombre, r2, r3].join("\n"), b.texto, ip + 1, ir + 1, pieza.cantidad);
          conNombre += pieza.cantidad;
        }
        if (vacias > 0)
          pendientes.push({
            tipo: "captura",
            campo,
            motivo: `Talla ${ren.talla}: ${vacias} pieza(s) sin nombre. Escribe el nombre de cada pieza o apaga «Un nombre distinto por pieza».`,
          });
        if (conNombre + vacias !== ren.cantidad)
          pendientes.push({
            tipo: "captura",
            campo,
            motivo: `Talla ${ren.talla}: ${ren.cantidad} pieza(s) y ${conNombre + vacias} en la lista de nombres. Ajusta la lista a las piezas.`,
          });
      }
    }
  function agregar(
    texto: string,
    bt: (typeof entrada.registro.solicitud.partidas)[number]["renglones"][number]["bordados"][number]["texto"],
    partidaOrdinal: number,
    renglonOrdinal: number,
    cantidad?: number,
  ) {
    const n = datos.length + 1;
    const pendientesDeAntes = pendientes.length;
    const fila = nombreVacio();
    const { renglones, extra } = renglonesConPosicion(texto);
    if (extra > 0)
      pendientes.push({
        tipo: "captura",
        campo: `pvpednombre[${n}]`,
        motivo: `El texto ${n} trae ${extra} renglón(es) después del 3; pvpednombre sólo tiene nombre, depto y texto3.`,
      });
    /* El hilo y la letra de la pantalla van por renglón CON TEXTO
     * (porRenglon se indexa como renglonesDeTexto): k cuenta sólo esos. */
    let k = 0;
    renglones.forEach((t, i) => {
      if (t === "") return; // renglón vacío → su color y letra vacíos
      const ef = renglonEfectivo(bt, k++);
      const col = COLS[i]!;
      const campo = `pvpednombre[${n}].${col.texto}`;
      const rev = revisarRenglon({
        renglon: (i + 1) as NumeroDeRenglon,
        texto: t,
        cveLetra: ef.tipoLetra,
        hiloIris: ef.hiloClave,
      });
      /* El tope de 50 va explícito (pvpednombre varchar(50)); el mismo
       * aviso que ya trae `rev.bloqueos` no se repite. */
      const largo = t.length > LARGO_MAX_TEXTO ? mensajeTextoLargo(rev.renglon, t.length) : null;
      if (largo) pendientes.push({ campo, motivo: largo, tipo: "captura" });
      for (const motivo of rev.bloqueos)
        if (motivo !== largo) pendientes.push({ campo, motivo, tipo: "captura" });
      /* Sin recorte y sin forzar mayúsculas (las cursivas van InitCap). */
      fila[col.texto] = t;
      const color = colorDelErp(ef.hiloClave);
      const letra = letraDelErp(ef.tipoLetra)?.cve ?? null;
      if (!color || color.length > LARGO_CVE)
        pendientes.push({
          tipo: "plataforma",
          campo: `pvpednombre[${n}].${col.color}`,
          motivo: `El hilo ${ef.hiloClave ?? "(sin hilo)"} no tiene cve_color en pvcatcolor.`,
        });
      else fila[col.color] = color;
      if (!letra || letra.length > LARGO_CVE)
        pendientes.push({
          tipo: "plataforma",
          campo: `pvpednombre[${n}].${col.letra}`,
          motivo: `La letra ${ef.tipoLetra ?? "(sin letra)"} no está en pvcatletras.`,
        });
      else fila[col.letra] = letra;
    });
    const llave = JSON.stringify(fila);
    const ya = indice.get(llave);
    if (ya != null) {
      /* El mismo nombre ya está: sus pendientes ya se dijeron. */
      pendientes.length = pendientesDeAntes;
      ligas.push({
        partidaOrdinal,
        renglonOrdinal,
        nombre: ya,
        ...(cantidad != null ? { cantidad } : {}),
      });
      return;
    }
    datos.push(fila);
    indice.set(llave, n);
    ligas.push({
      partidaOrdinal,
      renglonOrdinal,
      nombre: n,
      ...(cantidad != null ? { cantidad } : {}),
    });
  }
  /* R11 (textos-bordados.ts, EditorPedido.cs:2150-2178): manga corta sin
   * nombre → un renglón «MANGA CORTA» sin color ni letra. */
  /* Con manga por grupo el renglón dice CUÁLES piezas (`filasDeMangaCorta`);
   * lo agrega `armar.ts`, que es quien conoce el `num_part` de cada una. */
  if (mangaCortaSinNombre && cortes.length === 0)
    datos.push({ ...nombreVacio(), nombre: NOMBRE_MANGA_CORTA });
  return { datos, pendientes, ligas, cortes };
}

const CAMPOS_OBSERV: readonly {
  llave: keyof ObservPv;
  de: keyof typeof LARGOS;
  obligatorio: boolean;
}[] = [
  { llave: "DDireccion1", de: "calle", obligatorio: true },
  { llave: "DDireccion2", de: "calle2", obligatorio: false },
  { llave: "DNumExterior", de: "numExt", obligatorio: true },
  { llave: "DNumInterior", de: "numInt", obligatorio: false },
  { llave: "DCiudad", de: "municipio", obligatorio: true },
  { llave: "DColonia", de: "colonia", obligatorio: true },
  { llave: "AtencionA", de: "atencionA", obligatorio: true },
];

function seccionObserv(
  e: Entrega,
  consulta: ((cp: string) => InfoCp | null) | null,
): Seccion<ObservPv | null> {
  if (e.tipo !== "DOMICILIO") return { datos: null, pendientes: [] };
  const pendientes: Pendiente[] = [];
  /* La dirección de entrega la captura la colaboradora; sólo el catálogo de
   * CP sin cargar es nuestro. */
  const falta = (llave: keyof ObservPv, motivo: string, tipo: TipoDePendiente = "captura") =>
    pendientes.push({ campo: `pvpedobserv.${llave}`, motivo, tipo });
  const crudo = (k: keyof typeof LARGOS) => String((e as Record<string, unknown>)[k] ?? "").trim();

  const d: ObservPv = {
    cve_sucursal: sucursalDelEnvio(),
    Sucursal: sucursalDelEnvioLocal(),
    codigo_postal: null,
    DDireccion1: null,
    DDireccion2: null,
    DNumExterior: null,
    DNumInterior: null,
    DCiudad: null,
    DColonia: null,
    DEstado: null,
    Telefono: null,
    Celular: null,
    AtencionA: null,
  };

  for (const c of CAMPOS_OBSERV) {
    const v = crudo(c.de);
    if (v === "") {
      if (c.obligatorio) falta(c.llave, "Falta capturarlo.");
      else d[c.llave] = "";
    } else if (v.length > LARGOS[c.de])
      falta(
        c.llave,
        `${v.length} caracteres; el ERP guarda hasta ${LARGOS[c.de]} (no se recorta).`,
      );
    else d[c.llave] = v;
  }
  const calleYNumero = (crudo("calle") + crudo("calle2") + crudo("numExt")).length;
  if (calleYNumero > MAX_CALLE_Y_NUMERO)
    falta(
      "DDireccion1",
      `Calle, 2ª línea y número suman ${calleYNumero}; el ERP admite ${MAX_CALLE_Y_NUMERO}.`,
    );

  const estado = estadoDelErp(crudo("estado"));
  if (!estado) falta("DEstado", "Falta capturarlo.");
  else if (!ESTADOS_DEL_ERP.includes(estado))
    falta("DEstado", `«${estado}» no está en la lista del ERP.`);
  else d.DEstado = estado;

  const cp = crudo("codigoPostal");
  if (!/^\d{5}$/.test(cp)) falta("codigo_postal", "Debe ser de 5 dígitos.");
  else if (!consulta)
    falta(
      "codigo_postal",
      "Sin catálogo de códigos postales cargado: no se pudo validar.",
      "plataforma",
    );
  else {
    const info = consulta(cp);
    if (!info) falta("codigo_postal", `El ${cp} no está en pvuCodigosPostales.`);
    else {
      d.codigo_postal = cp;
      if (d.DEstado && info.estado && info.estado !== d.DEstado) {
        falta("DEstado", `El CP ${cp} es de ${info.estado}.`);
        d.DEstado = null;
      }
      if (d.DColonia && !coloniaDelCp(d.DColonia, info)) {
        falta("DColonia", `«${d.DColonia}» no es colonia del CP ${cp}.`);
        d.DColonia = null;
      }
    }
  }

  const tel = crudo("telefono");
  if (!tel) falta("Telefono", "Falta capturarlo.");
  else if (!(d.Telefono = telefonoDelErp(tel)))
    falta("Telefono", "Debe tener exactamente 10 dígitos.");
  const cel = crudo("celular");
  if (!cel) d.Celular = "";
  else if (!(d.Celular = telefonoDelErp(cel)))
    falta("Celular", "Debe tener exactamente 10 dígitos.");

  return { datos: d, pendientes };
}

/** `pvpednombre[]` + `pvpedobserv` del JSON de `Usp_InsPedidoPv`. El CP se
 *  valida contra el catálogo registrado con `registrarCatalogoCp`
 *  (entrega-domicilio.ts) o el que se pase; sin catálogo, Pendiente. */
export function seccionTextosEntrega(
  entrada: EntradaPedidoPv,
  consultaCp: ((cp: string) => InfoCp | null) | null = hayCatalogoCp() ? consultarCp : null,
): Seccion<TextosEntrega> {
  const nombres = seccionNombres(entrada);
  const observ = seccionObserv(entrada.registro.solicitud.entrega, consultaCp);
  return {
    datos: { pvpednombre: nombres.datos, pvpedobserv: observ.datos, ligasNombre: nombres.ligas, cortesDeManga: nombres.cortes },
    pendientes: [...nombres.pendientes, ...observ.pendientes],
  };
}
