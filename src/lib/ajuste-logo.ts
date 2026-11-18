import matriz from "@/../datos-reales/derivados/matriz-posiciones.compacta.json";
import { expandirMatriz, type MatrizCompacta } from "@/lib/matriz-compacta";
import { derivarTamano, NOMBRE_ID_TAMANO, type IdTamano } from "@/lib/logo-compilador";
import { precioLogo, servicioLogo } from "@/lib/catalogo-oficial";
import { AROS } from "@/lib/limites-bordado";
import type { Lista } from "@/lib/precios";
import { modoDeMedida, POSICION_DADA_DE_BAJA, type ModoDeMedida } from "@/lib/posicion-talla";

/* EL AJUSTE DEL LOGOTIPO · qué le hace el sistema al arte que sube el cliente,
 * y por qué.
 *
 * ESTE ES EL PILAR. Un logotipo no tiene "un tamaño" ni "un precio". Tiene el
 * que le deja la POSICIÓN en la que va a ir, sobre el MODELO que se pidió, en
 * la TALLA que se pidió. Cambia una de las tres y cambia todo: la medida final,
 * el aro con el que se monta, el tamaño que le toca del catálogo, la clave que
 * se captura y lo que se cobra.
 *
 * LO QUE ESO VALE, con los números reales del catálogo: de las 547 combinaciones
 * de bordado que tenemos, **432 solo admiten un logotipo Chico** —LG001A,
 * $38.79— y **115 admiten Grande** —LG001B, $111.21—. La misma imagen, subida
 * por el mismo cliente, cuesta **2.87 veces más** según dónde se ponga. Esa es
 * la razón de que el precio no pueda salir de una constante.
 *
 * DE DÓNDE SALEN LAS REGLAS. De `matriz-posiciones.json`: el volcado de
 * `pvuPosicionPrenda` + `pvuPosicionPrendaDetalle` del ERP (volcado completo
 * 2026-10-02, llave `Id_PosicionPrenda`; cifras en `COBERTURA`). No hay un solo
 * número inventado en este archivo.
 *
 * DOS HALLAZGOS:
 *
 *  1. **El máximo SÍ depende del tipo de prenda.** La misma clave
 *     Lin-SubLin-ClavePosic se repite en varios tipos con medidas distintas
 *     (08-01-4C: aro 11 en Polo Caballero, 8.5 en Polo Prime Dama). Por eso la
 *     posición se busca DENTRO del modelo: `buscarPosicion(clave, modelo)`.
 *  2. **El máximo depende de la talla** donde el ERP lo capturó así (08-03-CV en
 *     Polo Caballero: aro 11, y 13 en 3L). Nunca se hereda de otra talla.
 *
 * EL MODO DE MEDIDA sale de `C_Diametro`/`V_Diametro` del ERP
 * (`MedidasPosicItem.cs:73-100`, `modoDeMedida` en posicion-talla.ts): S = aro,
 * N = centímetros libres. Solo si una posición no lo trajera se deduce de las
 * columnas llenas y se declara INFERIDO. Las incoherencias del ERP (N con
 * diámetro capturado, S sin diámetro) se declaran en el ajuste, no se corrigen.
 */

/* ── La matriz ───────────────────────────────────────────────────────────── */

export type MedidaMaxima = { ancho: number | null; alto: number | null; diametro: number | null };

export type PosicionDelCatalogo = {
  linea: string;
  sublinea: string;
  clave: string;
  descripcion: string;
  especificacion: string;
  tipoPrenda: string;
  genericos: readonly string[];
  medidas: Readonly<Record<string, MedidaMaxima>>;
  variaPorTalla: boolean;
  /** Llave real del ERP. */
  idPosicionPrenda?: number;
  idTipoPrenda?: string;
  /** `Id_Region` de `pvuPosicionPrenda`: la región del dibujo del ERP a la que
   *  pertenece (ver `mapa-de-posiciones.ts`). */
  idRegion?: number;
  /** `C_Diametro`: "S" se mide con aro, "N" en centímetros libres. */
  cDiametro?: string | null;
  /** `V_Diametro`: "" aro solo, "W" aro en el ancho, "H" aro en el alto. */
  vDiametro?: string | null;
  /** 1 vigente, 2 dada de baja (`UscPosicionesEdit.cs:462`). */
  estatus?: number | null;
  /** Motivo por el que el NT NO la muestra (filtro de §3.3 del plan de
   *  calibración v2), o null si pasa. Lo escribe `scripts/compactar-matriz.mjs`. */
  filtroNt?: string | null;
};

/* Se baja empacada (`matriz-posiciones.compacta.json`, 0.9 MB en vez de 3.1 MB
 * en la carga inicial) y se arma aquí una sola vez, idéntica a la original. */
export const POSICIONES: readonly PosicionDelCatalogo[] = expandirMatriz(
  matriz as unknown as MatrizCompacta,
) as unknown as PosicionDelCatalogo[];

export const clavePosicion = (p: { linea: string; sublinea: string; clave: string }): string =>
  `${p.linea}${p.sublinea}${p.clave}`;

/** Una posición dada de baja sigue en el catálogo pero el pedido no la acepta
 *  (`UscPedidosEdit.cs:2378-2395`, `if (mpi.Estatus == 2)`). */
export const estaDadaDeBaja = (p: PosicionDelCatalogo): boolean =>
  p.estatus === POSICION_DADA_DE_BAJA;

/* Índices: con 5 782 posiciones, recorrer la lista en cada búsqueda es lento.
 * Se arman una vez, al primer uso. */
let porGenerico: Map<string, PosicionDelCatalogo[]> | null = null;
let porClave: Map<string, PosicionDelCatalogo[]> | null = null;
function indices() {
  if (!porGenerico || !porClave) {
    porGenerico = new Map();
    porClave = new Map();
    for (const p of POSICIONES) {
      for (const g of p.genericos) {
        const k = g.trim().toUpperCase();
        if (!porGenerico.has(k)) porGenerico.set(k, []);
        porGenerico.get(k)!.push(p);
      }
      for (const k of new Set([clavePosicion(p), p.clave])) {
        if (!porClave.has(k)) porClave.set(k, []);
        porClave.get(k)!.push(p);
      }
    }
  }
  return { porGenerico, porClave };
}
const delGenerico = (generico: string): PosicionDelCatalogo[] =>
  indices().porGenerico.get(generico.trim().toUpperCase()) ?? [];

/** La posición por su clave. La misma clave existe en varios tipos de prenda
 *  con medidas distintas, así que con `modelo` se busca DENTRO de ese modelo
 *  (el NT busca por tipo de prenda exacto, `UscPedidosEdit.cs:2415`). Sin
 *  modelo, o si el modelo no la tiene, devuelve la primera vigente que
 *  coincida, y `ajustarLogotipo` declara que la medida es de otro tipo. */
export function buscarPosicion(clave: string, modelo?: string | null): PosicionDelCatalogo | null {
  const todas = indices().porClave.get(clave) ?? [];
  const delModelo = modelo ? todas.filter((p) => delGenerico(modelo).includes(p)) : [];
  const primera = (l: PosicionDelCatalogo[]) => l.find((p) => !estaDadaDeBaja(p)) ?? l[0];
  return (delModelo.length ? primera(delModelo) : primera(todas)) ?? null;
}

/** Las posiciones VIGENTES que existen PARA ESE MODELO. El genérico es el
 *  modelo base del SKU, sin talla. Las dadas de baja no se ofrecen (ver
 *  `posicionesDadasDeBajaDelModelo`). Un modelo que no está en el catálogo no
 *  devuelve una lista a medias: devuelve vacío, y quien llama lo dice. */
export function posicionesDelModelo(generico: string): PosicionDelCatalogo[] {
  return delGenerico(generico).filter((p) => !estaDadaDeBaja(p));
}

export function posicionesDadasDeBajaDelModelo(generico: string): PosicionDelCatalogo[] {
  return delGenerico(generico).filter(estaDadaDeBaja);
}

/** Las tallas para las que esa posición tiene medida capturada. */
export const tallasDePosicion = (p: PosicionDelCatalogo): string[] => Object.keys(p.medidas);

/* ── El modo de medida, y lo que se puede inferir del volcado ────────────── */

export type ModoDelMaximo = "diametro" | "ancho-y-alto";

export type Maximo = {
  modo: ModoDelMaximo;
  /** El único número que manda en modo diámetro. */
  aroCm: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  talla: string;
  /** `true` cuando el modo salió de `C_Diametro`/`V_Diametro` del ERP y el
   *  dato es coherente. `false` cuando se dedujo de las columnas llenas
   *  (INFERIDO) o el ERP se contradice y no hay aro que usar. */
  modoConfirmado: boolean;
  /** El modo como lo declara el ERP; `null` si la posición no trae C_Diametro. */
  modoDelErp: ModoDeMedida | null;
  /** La contradicción del ERP en esta posición, en palabras. No se corrige. */
  incoherenciaDelErp: string | null;
};

/** El máximo de esa posición EN ESA TALLA. Si la talla no tiene medida
 *  capturada devuelve `null`: no se hereda la de otra talla.
 *
 *  El modo lo dice `C_Diametro`/`V_Diametro` (`MedidasPosicItem.cs:73-100`):
 *    S + ""  → aro en Diametro
 *    S + "W" → la columna Ancho guarda el aro, Alto es alto
 *    S + "H" → Ancho es ancho, la columna Alto guarda el aro
 *    N       → Ancho y Alto en centímetros libres; Diametro no cuenta */
export function maximoDe(p: PosicionDelCatalogo, talla: string): Maximo | null {
  const t = talla.trim().toUpperCase();
  const m = p.medidas[t];
  if (!m) return null;
  const c = (p.cDiametro ?? "").trim().toUpperCase();

  if (c === "S" || c === "N") {
    const modoDelErp = modoDeMedida(c, p.vDiametro ?? "");
    if (modoDelErp === "diametro") {
      if (m.diametro != null) {
        return {
          modo: "diametro",
          aroCm: m.diametro,
          anchoCm: null,
          altoCm: null,
          talla,
          modoConfirmado: true,
          modoDelErp,
          incoherenciaDelErp: null,
        };
      }
      if (m.ancho == null && m.alto == null) return null;
      /* Incoherencia del ERP: dice aro y no capturó diámetro. Se usa lo que hay
       * y se declara; el aro no se inventa. */
      return {
        modo: "ancho-y-alto",
        aroCm: null,
        anchoCm: m.ancho,
        altoCm: m.alto,
        talla,
        modoConfirmado: false,
        modoDelErp,
        incoherenciaDelErp: `El ERP marca esta posición para medirse con aro (C_Diametro = S) pero en talla ${t} no capturó diámetro; se usaron el ancho y el alto capturados.`,
      };
    }
    if (m.ancho == null && m.alto == null) return null;
    /* W/H: el aro va en una columna y se encaja como ancho × alto, igual que
     * `maximoDelTope` en logo-imagen.ts; `aroCm` queda para el aro puro y el
     * modo del ERP se conserva en `modoDelErp` (lo usa `describirMaximo`). */
    return {
      modo: "ancho-y-alto",
      aroCm: null,
      anchoCm: m.ancho,
      altoCm: m.alto,
      talla,
      modoConfirmado: true,
      modoDelErp,
      incoherenciaDelErp:
        modoDelErp === "ancho-y-alto" && m.diametro != null
          ? `El ERP marca esta posición en centímetros libres (C_Diametro = N) pero también capturó un diámetro de ${m.diametro} cm en talla ${t}; se respetó C_Diametro y ese diámetro no se usó.`
          : null,
    };
  }

  /* Sin C_Diametro: el modo se deduce de qué columnas venían llenas (INFERIDO).
   * Diámetro capturado es aro sin duda; ancho y alto no se pueden jurar. */
  if (m.diametro != null) {
    return {
      modo: "diametro",
      aroCm: m.diametro,
      anchoCm: null,
      altoCm: null,
      talla,
      modoConfirmado: true,
      modoDelErp: null,
      incoherenciaDelErp: null,
    };
  }
  if (m.ancho == null && m.alto == null) return null;
  return {
    modo: "ancho-y-alto",
    aroCm: null,
    anchoCm: m.ancho,
    altoCm: m.alto,
    talla,
    modoConfirmado: false,
    modoDelErp: null,
    incoherenciaDelErp: null,
  };
}

export function describirMaximo(max: Maximo): string {
  if (max.modo === "diametro") return `Diámetro ${max.aroCm!.toFixed(1)} cm (aro)`;
  const partes: string[] = [];
  if (max.anchoCm != null)
    partes.push(
      max.modoDelErp === "diametro-en-ancho"
        ? `Diámetro ${max.anchoCm.toFixed(1)} cm (aro, en el ancho)`
        : `Ancho ${max.anchoCm.toFixed(1)} cm`,
    );
  if (max.altoCm != null)
    partes.push(
      max.modoDelErp === "diametro-en-alto"
        ? `Diámetro ${max.altoCm.toFixed(1)} cm (aro, en el alto)`
        : `Alto ${max.altoCm.toFixed(1)} cm`,
    );
  return partes.join(" · ");
}

/* ── El ajuste ───────────────────────────────────────────────────────────── */

export type Cambio = {
  id: string;
  /** Qué le hizo el sistema al logotipo, en palabras de mostrador. */
  que: string;
  /** La regla que lo obligó, con su origen. */
  porQue: string;
};

export type Medida = { anchoCm: number; altoCm: number };

export type TamanoResuelto = {
  id: IdTamano | null;
  nombre: string | null;
  clave: string | null;
  precio: number | null;
  descripcionDelArticulo: string | null;
};

export type AjusteDeLogotipo = {
  posicion: {
    clave: string;
    descripcion: string;
    especificacion: string;
    tipoPrenda: string;
    sublinea: string;
  };
  modelo: string | null;
  talla: string;
  maximo: Maximo;
  original: Medida;
  final: Medida;
  /** `true` si el arte cabía tal cual y no hubo que tocarlo. */
  cabiaSinAjustar: boolean;
  /** 1 = no se escaló. Menor que 1 = se redujo. Nunca se amplía. */
  factorDeEscala: number;
  aroCm: number | null;
  tamano: TamanoResuelto;
  /** LO QUE SE LE AJUSTÓ AL LOGOTIPO, y por qué. Es el output. */
  cambios: readonly Cambio[];
  /** Lo que no se pudo dar por bueno. Viaja a la ficha y se imprime. */
  pendientes: readonly string[];
};

export type EntradaDeAjuste = {
  /** El arte como viene, ya medido en centímetros. */
  anchoCm: number;
  altoCm: number;
  /** Posición del catálogo: `linea+sublinea+clave` o solo la clave. */
  posicion: string;
  talla: string;
  /** Genérico del modelo pedido. Opcional: sirve para avisar si esa posición no
   *  aplica a ese modelo. */
  modelo?: string | null;
  /** Técnica, en la numeración del ERP (`Id_TipoLogo`). */
  tipo: number;
  lista: Lista;
  /** Encuadrar el arte en el bastidor antes de validar: el logotipo sale del
   *  tamaño más grande que la posición y la talla admiten, conservando la
   *  proporción. Ver `escalarAlMaximo`. */
  alMaximo?: boolean;
};

export type FalloDeAjuste = { motivo: string };

/** SUBLÍNEA 05 = Impreso DTF, 09 = Vinil, el resto bordado
 *  (`spu_RegionesPrendaPosic_Sel.sql`). Una posición de vinil no se borda. */
const TECNICA_DE_SUBLINEA: Record<string, number[]> = {
  "05": [3],
  "09": [8],
};

const NOMBRE_TECNICA: Record<number, string> = {
  1: "bordado",
  2: "bordado con aplicación",
  3: "impreso",
  8: "vinil",
};

/** El ajuste completo. Devuelve `FalloDeAjuste` cuando NO se puede prometer
 *  nada —la posición no existe, o esa talla no tiene medida capturada—, porque
 *  ahí lo correcto es decirlo, no ajustar contra un número inventado. */
export function ajustarLogotipo(e: EntradaDeAjuste): AjusteDeLogotipo | FalloDeAjuste {
  /* El NT busca la posición por coincidencia EXACTA de tipo de prenda y talla:
   * sin convertir numérica↔letra y sin heredar de otro modelo o talla
   * (NT-ventas `UscPedidosEdit.cs:2415`, `:2469-2489`, `:2367-2388`). Por eso
   * primero se distingue «el modelo no tiene ninguna posición» de «la posición
   * existe pero le falta esa talla»: son dos huecos distintos del catálogo, y
   * ninguno se rellena con un número de otra prenda. */
  if (e.modelo && posicionesDelModelo(e.modelo).length === 0) {
    return {
      motivo:
        "Este modelo no tiene posiciones de bordado en el catálogo del ERP. Consulta a Bordados.",
    };
  }

  const p = buscarPosicion(e.posicion, e.modelo);
  if (!p) return { motivo: `La posición "${e.posicion}" no está en el catálogo del ERP.` };
  if (estaDadaDeBaja(p)) {
    return {
      motivo: `La posición ${p.descripcion} está dada de baja en el ERP: el pedido no la acepta. Elige otra o consulta a Bordados.`,
    };
  }

  const talla = e.talla.trim().toUpperCase();
  const max = maximoDe(p, talla);
  if (!max) {
    return {
      motivo: `La posición ${p.descripcion} no tiene medida capturada para la talla ${talla}. Tiene para: ${tallasDePosicion(p).join(", ")}. Consulta a Bordados.`,
    };
  }

  const cambios: Cambio[] = [];
  const pendientes: string[] = [];
  const original: Medida = { anchoCm: e.anchoCm, altoCm: e.altoCm };

  /* 1 · La técnica tiene que poder ir en esa posición. */
  const permitidas = TECNICA_DE_SUBLINEA[p.sublinea];
  if (permitidas && !permitidas.includes(e.tipo)) {
    pendientes.push(
      `La posición ${p.clave} es de sublínea ${p.sublinea} (${p.sublinea === "05" ? "Impreso DTF" : "Vinil"}) y se pidió ${NOMBRE_TECNICA[e.tipo] ?? `tipo ${e.tipo}`}. El ERP no ofrece esa combinación.`,
    );
  }
  if (!permitidas && (e.tipo === 3 || e.tipo === 8)) {
    pendientes.push(
      `La posición ${p.clave} es de bordado y se pidió ${NOMBRE_TECNICA[e.tipo]}. El ERP no ofrece esa combinación.`,
    );
  }

  /* 2 · ¿El modelo pedido tiene esta posición? */
  if (e.modelo) {
    const g = e.modelo.trim().toUpperCase();
    const laTiene = p.genericos.some((x) => x.trim().toUpperCase() === g);
    if (!laTiene) {
      pendientes.push(
        `El modelo ${e.modelo} no aparece con esta posición en el catálogo. La medida que se aplicó es la de ${p.tipoPrenda}.`,
      );
    }
  }

  /* 3 · El arranque. Con `alMaximo` el arte se encuadra en el bastidor antes de
   * validar nada: es lo que hace el manual de medidas del ERP y es lo que se
   * tiene que poder ver. Sin él se respeta la medida que llegó. */
  let partida: Medida = original;
  let alTope: Medida | null = null;
  if (e.alMaximo) {
    alTope = escalarAlMaximo(max, original.anchoCm / original.altoCm);
    if (alTope) {
      partida = alTope;
      cambios.push({
        id: "escalado-al-maximo",
        que: `Se escaló al máximo del bastidor: de ${fmt(original.anchoCm)} × ${fmt(original.altoCm)} cm a ${fmt(alTope.anchoCm)} × ${fmt(alTope.altoCm)} cm.`,
        porQue:
          max.modo === "diametro"
            ? `El arte se encuadra en el aro de ${max.aroCm!.toFixed(1)} cm que "${p.descripcion}" admite en talla ${talla}: la diagonal del logotipo toca el bastidor y no lo pasa. La proporción del arte no se toca.`
            : `El arte se encuadra en el máximo de "${p.descripcion}" en talla ${talla} (${describirMaximo(max)}), hasta tocar el lado que topa primero. La proporción del arte no se toca.`,
      });
    }
  }

  /* 4 · El encaje, con la regla del ERP: se compara SIEMPRE por exceso. */
  const encaje = encajar(partida, max);
  const final = encaje.final;

  if (encaje.factor < 1) {
    cambios.push({
      id: "reducido-para-caber",
      que: `Se redujo de ${fmt(partida.anchoCm)} × ${fmt(partida.altoCm)} cm a ${fmt(final.anchoCm)} × ${fmt(final.altoCm)} cm (${Math.round(encaje.factor * 100)} % del original).`,
      porQue: `El máximo de "${p.descripcion}" en talla ${talla} es ${describirMaximo(max)}. Se conservó la proporción del arte: el ERP nunca deforma, solo limita.`,
    });
  } else if (!alTope) {
    /* Solo cuando la medida llegó dada. Después de encuadrar al bastidor,
     * decir "no se cambió la medida" contradiría al renglón de arriba. */
    cambios.push({
      id: "cabia-tal-cual",
      que: `No se cambió la medida: ${fmt(final.anchoCm)} × ${fmt(final.altoCm)} cm.`,
      porQue: `Cabe dentro del máximo de la posición (${describirMaximo(max)}) sin tocarlo. El ERP solo marca por exceso, nunca por defecto (Spu_ValMedLogoXPedido.sql).`,
    });
  }

  if (max.modo === "diametro") {
    cambios.push({
      id: "medido-por-aro",
      que: `Se mide con aro de ${max.aroCm!.toFixed(1)} cm.`,
      porQue: `Esta posición se borda en bastidor, así que lo que manda es el LADO MAYOR del logotipo contra el diámetro, no el ancho y el alto por separado (ManualMedidasEditor.cs).`,
    });
    if (!AROS.includes(max.aroCm!)) {
      pendientes.push(
        `El aro ${max.aroCm} cm no está en la lista de aros del ERP (${AROS.join(", ")}).`,
      );
    }
  }

  const aroEnColumna =
    max.modoDelErp === "diametro-en-ancho"
      ? max.anchoCm
      : max.modoDelErp === "diametro-en-alto"
        ? max.altoCm
        : null;
  if (aroEnColumna != null && !AROS.includes(aroEnColumna)) {
    pendientes.push(
      `El aro ${aroEnColumna} cm no está en la lista de aros del ERP (${AROS.join(", ")}).`,
    );
  }
  if (max.incoherenciaDelErp) {
    pendientes.push(`${max.incoherenciaDelErp} Confírmalo con Bordados.`);
  } else if (!max.modoConfirmado) {
    pendientes.push(
      `De esta posición sabemos el ancho y el alto máximos, pero no si alguno de los dos es en realidad un aro: no trae C_Diametro (modo INFERIDO, pendiente #31).`,
    );
  }

  if (p.variaPorTalla) {
    cambios.push({
      id: "maximo-por-talla",
      que: `El máximo que se aplicó es el de la talla ${talla}.`,
      porQue: `Esta posición NO mide lo mismo en todas las tallas. Con otra talla el logotipo quedaría de otro tamaño.`,
    });
  }

  /* 4 · El tamaño del catálogo que le toca, su clave y su precio. */
  const idTamano = derivarTamano(final.anchoCm, final.altoCm, e.tipo as never);
  const nombre = idTamano != null ? NOMBRE_ID_TAMANO[idTamano] : null;
  const nombreTecnica = NOMBRE_TECNICA[e.tipo] ?? null;
  const tipoDeCatalogo = tipoParaElCatalogo(e.tipo);
  const servicio = nombre && tipoDeCatalogo ? servicioLogo(tipoDeCatalogo, nombre) : null;
  const precio =
    nombre && tipoDeCatalogo ? precioLogo(tipoDeCatalogo, nombre, e.lista) || null : null;

  const tamano: TamanoResuelto = {
    id: idTamano,
    nombre,
    clave: servicio?.sku ?? null,
    precio,
    descripcionDelArticulo: servicio?.descripcion ?? null,
  };

  if (nombre) {
    cambios.push({
      id: "tamano-derivado",
      que: `Quedó ${nombre}${tamano.clave ? `, clave ${tamano.clave}` : ""}.`,
      porQue: `El tamaño lo deriva el sistema del lado mayor ya ajustado (${fmt(Math.max(final.anchoCm, final.altoCm))} cm), no se elige a mano. Es la misma regla del ERP.`,
    });
  } else {
    pendientes.push(
      `Con ${fmt(final.anchoCm)} × ${fmt(final.altoCm)} cm no hay tamaño de catálogo que corresponda para ${nombreTecnica ?? `tipo ${e.tipo}`}.`,
    );
  }

  if (precio != null) {
    cambios.push({
      id: "precio-de-la-posicion",
      que: `Se cobra $${precio.toFixed(2)} (lista ${e.lista}).`,
      porQue: `El precio no es del logotipo: es de la clave ${tamano.clave}, y la clave la decidió esta posición. En otra posición el mismo arte cambiaría de tamaño y de precio.`,
    });
  } else if (nombre) {
    pendientes.push(
      `No hay precio en la lista ${e.lista} para ${nombreTecnica ?? "esta técnica"} ${nombre}.`,
    );
  }

  return {
    posicion: {
      clave: clavePosicion(p),
      descripcion: p.descripcion,
      especificacion: p.especificacion,
      tipoPrenda: p.tipoPrenda,
      sublinea: p.sublinea,
    },
    modelo: e.modelo ?? null,
    talla,
    maximo: max,
    original,
    final,
    cabiaSinAjustar: encaje.factor >= 1,
    factorDeEscala: encaje.factor,
    aroCm: max.modo === "diametro" ? max.aroCm : null,
    tamano,
    cambios,
    pendientes,
  };
}

export const esFallo = (r: AjusteDeLogotipo | FalloDeAjuste): r is FalloDeAjuste => "motivo" in r;

/* ── El escalado al máximo del bastidor ──────────────────────────────────── */

/** El logotipo más grande que cabe en esta posición y esta talla, con la
 *  proporción del arte (ancho ÷ alto).
 *
 * POR QUÉ ES EL ARRANQUE Y NO UNA OPCIÓN. Un bordado se cobra por el tamaño que
 * ocupa y se ve por el tamaño que ocupa: dejar el logotipo chico en medio de un
 * bastidor de 13 cm no es "conservador", es una prenda que se ve mal y una
 * partida que se cobra de menos. El manual de medidas del ERP trabaja igual —se
 * marca el recuadro del arte sobre el aro y de ahí salen los centímetros—, así
 * que el arranque natural es el arte encuadrado al bastidor. Achicarlo después
 * es una decisión que se toma a mano, con la rueda o con los campos.
 *
 * CON ARO SE INSCRIBE, no se compara lado por lado. El tope del ERP es el LADO
 * MAYOR contra el diámetro (`ManualMedidasEditor.cs`), pero un rectángulo cuyo
 * lado mayor mide justo el diámetro SOBRESALE del círculo por las esquinas: la
 * pantalla lo dibujaría fuera del bastidor y sería verdad. Aquí la diagonal es
 * la que toca el aro, que es la condición geométrica de "cabe dentro del
 * círculo". Eso nunca viola el tope del ERP —la diagonal siempre es mayor que
 * el lado mayor— y es lo único que se puede enseñar sin mentir.
 *
 * Devuelve `null` cuando la proporción no sirve o el máximo no tiene ningún
 * número: sin dato no se inventa una medida. */
export function escalarAlMaximo(max: Maximo, proporcion: number): Medida | null {
  if (!Number.isFinite(proporcion) || proporcion <= 0) return null;

  if (max.modo === "diametro") {
    const d = max.aroCm;
    if (d == null || d <= 0) return null;
    // ancho² + alto² = d², con ancho = alto × proporción.
    const alto = d / Math.sqrt(proporcion ** 2 + 1);
    return { anchoCm: truncar(alto * proporcion), altoCm: truncar(alto) };
  }

  const porElAncho = max.anchoCm != null ? max.anchoCm : Infinity;
  const porElAlto = max.altoCm != null ? max.altoCm * proporcion : Infinity;
  const ancho = Math.min(porElAncho, porElAlto);
  if (!Number.isFinite(ancho) || ancho <= 0) return null;
  return { anchoCm: truncar(ancho), altoCm: truncar(ancho / proporcion) };
}

/** Lo mismo, pero entrando por la clave de la posición y la talla, que es como
 *  lo tiene la pantalla. `null` si esa posición no existe o esa talla no tiene
 *  medida capturada: no se hereda la de otra talla. */
export function maximoParaElArte(
  posicion: string,
  talla: string,
  proporcion: number,
): { medida: Medida; maximo: Maximo } | null {
  const p = buscarPosicion(posicion);
  if (!p) return null;
  const max = maximoDe(p, talla);
  if (!max) return null;
  const medida = escalarAlMaximo(max, proporcion);
  return medida ? { medida, maximo: max } : null;
}

/* ── El encaje ───────────────────────────────────────────────────────────── */

/** Reduce el arte hasta que quepa, conservando su proporción. **Nunca amplía**:
 *  un logotipo más chico que el máximo es válido —el ERP solo marca por
 *  exceso—. Esto es el VALIDADOR del ERP sobre una medida ya dada, y por eso
 *  no cambia con la decisión del 2026-10-02 («el logotipo va lo más grande
 *  posible dentro del tope de su posición»): esa decisión la aplica
 *  `encajarEnElAro` (`encajar.ts`), que es quien ESCOGE la medida al ajustar
 *  el arte. Aquí agrandar sería mover una medida que alguien ya tecleó. */
function encajar(m: Medida, max: Maximo): { final: Medida; factor: number } {
  const factores: number[] = [];
  if (max.modo === "diametro") {
    /* Con aro no se comparan ancho y alto por separado: un círculo no distingue.
     * Manda el lado mayor contra el diámetro.
     *
     * Y AQUÍ HAY UNA DISCREPANCIA REGISTRADA, no un descuido. `escalarAlMaximo`
     * —cuarenta líneas más arriba— INSCRIBE en el círculo: su medida "al
     * máximo" para un aro de 13 es 10.2 × 8.0 cm, con la diagonal tocando el
     * aro. Este encaje usa el lado mayor, así que acepta 13.0 × 10.2 cm en el
     * mismo aro de 13, y esas esquinas se salen del círculo.
     *
     * Consecuencia visible en mostrador: tocar el atajo "13 cm de ancho" en un
     * pecho izquierdo deja una medida que el dibujo del bastidor desmiente.
     *
     * NO SE UNIFICA POR CUENTA PROPIA. El lado mayor es la regla literal del
     * ERP (`ManualMedidasEditor.cs`) y está fijada como tal en
     * `evals/datos/reglas-v33-ajuste.ts:134`. Inscribir sería MÁS ESTRICTO que
     * el ERP y bajaría el tamaño cobrable de un logotipo en muchos casos
     * comunes —se cobraría de menos—, y eso no es una decisión de este
     * archivo. Queda declarado como hueco para confirmar con UNITAM (§8 de
     * MASTER-DATOS-REALES.md): o el ERP acepta de verdad ese desborde por las
     * esquinas, o hay que inscribir en los dos lados. */
    const mayor = Math.max(m.anchoCm, m.altoCm);
    if (mayor > 0) factores.push(max.aroCm! / mayor);
  } else {
    if (max.anchoCm != null && m.anchoCm > 0) factores.push(max.anchoCm / m.anchoCm);
    if (max.altoCm != null && m.altoCm > 0) factores.push(max.altoCm / m.altoCm);
  }
  const f = factores.length === 0 ? 1 : Math.min(1, ...factores);
  if (f >= 1) return { final: { ...m }, factor: 1 };
  return {
    final: { anchoCm: truncar(m.anchoCm * f), altoCm: truncar(m.altoCm * f) },
    factor: f,
  };
}

/** El ERP trunca a un decimal, no redondea: redondear hacia arriba podría
 *  devolver una medida que ya no cabe. */
const truncar = (cm: number): number => Math.trunc(cm * 10) / 10;

const fmt = (cm: number): string => cm.toFixed(1);

/** `Id_TipoLogo` → el nombre con el que el catálogo de precios guarda la
 *  variante. Solo se traducen los que el catálogo tiene. */
function tipoParaElCatalogo(tipo: number): string | null {
  switch (tipo) {
    case 1:
      return "Bordado";
    case 2:
      return "Bordado con Aplicación";
    case 3:
      return "Impreso";
    case 8:
      return "Vinil";
    default:
      return null;
  }
}

/* ── Comparar posiciones, que es lo que de verdad hace la colaboradora ───── */

export type ComparacionDePosicion = {
  clave: string;
  descripcion: string;
  final: Medida;
  tamano: string | null;
  precio: number | null;
  aroCm: number | null;
  cabiaSinAjustar: boolean;
};

/** El mismo arte contra varias posiciones, para poder ver de un golpe dónde
 *  cabe mejor y cuánto cuesta cada una. Es la pregunta que hoy se contesta
 *  probando una por una. */
export function compararPosiciones(
  e: Omit<EntradaDeAjuste, "posicion">,
  claves: readonly string[],
): ComparacionDePosicion[] {
  const out: ComparacionDePosicion[] = [];
  for (const clave of claves) {
    const r = ajustarLogotipo({ ...e, posicion: clave });
    if (esFallo(r)) continue;
    out.push({
      clave: r.posicion.clave,
      descripcion: r.posicion.descripcion,
      final: r.final,
      tamano: r.tamano.nombre,
      precio: r.tamano.precio,
      aroCm: r.aroCm,
      cabiaSinAjustar: r.cabiaSinAjustar,
    });
  }
  return out;
}

/* ── Cobertura de la matriz ──────────────────────────────────────────────── */

export const COBERTURA = matriz.cobertura;
export const HALLAZGO_DE_LA_MATRIZ = matriz.hallazgo;
