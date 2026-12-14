import { Fragment, useEffect, useMemo, useState } from "react";
import { MasOpciones } from "./MasOpciones";
import { Check, ClipboardList, Minus, Plus, Trash2, Wand2, X } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { mismaZona, relacionConElLogo } from "@/lib/texto-junto-al-logo";
import {
  SEPARACION_MAX_CM,
  SEPARACION_MIN_CM,
  SEPARACION_PASO_CM,
  cmLegible,
  respectoAlLogo,
  separacionValida,
} from "@/lib/texto-separacion";
import { BordadoCompuesto, bordadosDeEscena } from "./BordadoCompuesto";
import { PrendaDelTexto, type ZonaDeTexto } from "./texto/PrendaDelTexto";
import { escenaDePrenda } from "@/lib/escena-de-prenda";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { formatoMXN, type Lista } from "@/lib/precios";
import {
  MAX_RENGLONES_POR_PRENDA,
  precioDeClaveDeTexto,
  renglonesDeClave,
  type AsignacionDeTexto,
} from "@/lib/texto-reparto";
import {
  alternarNombrePorPieza,
  conNombresPorPieza,
  renglonEfectivo,
  type PosicionPrevia,
  type RenglonDeTexto,
} from "@/lib/bordado";
import { type Eleccion, usePedido } from "@/lib/pedido-erp";
import { cveColorDelErp, nombreDelHilo } from "@/lib/catalogo-hilos";
import { HILOS_DEL_ESTUDIO } from "@/lib/hilos-mapa";
import { HiloDelTexto } from "./texto/HiloDelTexto";
import {
  FUENTES_PARA_PRENDA,
  FUENTE_POR_OMISION,
  MAX_RENGLONES_TEXTO,
  cobroDeTexto,
  cuantosTextosDe,
  corregirInitCap,
  fuenteDeTexto,
  revisarTextoBordado,
  type FuenteDeTexto,
  type TextoBordadoPartida,
} from "@/lib/texto-bordado";
import {
  anchoDelErpCm,
  caracteresMaxDelErp,
  caracteresNoValidos,
  convertirTexto,
  letrasQueAdmiten,
  limitesDeCaracteresDelErp,
  opcionesDeTexto,
  validarTexto,
  type ConversionDeTexto,
} from "@/lib/erp/textos-bordados";

/* M3 · Las cuatro herramientas de captura del ERP (UscNombresDeptos.cs:165-190). */
const CONVERSIONES: readonly [ConversionDeTexto, string][] = [
  ["mayusculas", "MAYÚSCULAS"],
  ["minusculas", "minúsculas"],
  ["capitalizar", "Capitalizar"],
  ["oracion", "Oración"],
];
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { LARGO_MAX_TEXTO } from "@/lib/erp/textos-bordados";
import {
  leerLista,
  planDePegado,
  resumenDelPlan,
  TOPE_DE_CARACTERES,
  TOPE_DE_RENGLONES,
  type ModoDePegado,
} from "@/lib/textos/pegar-lista";

/* Pegar lista sin trabar la tablet (2026-12-14 · seguridad): hasta
 * `LECTURA_INMEDIATA` caracteres se lee en cada tecla (una lista normal); de
 * ahí en adelante, cuando se deja de escribir. De los que sobran se enseñan
 * `SOBRAN_A_LA_VISTA` y se cuenta el resto. */
const LECTURA_INMEDIATA = 4_000;
const ESPERA_DE_LECTURA_MS = 180;
const SOBRAN_A_LA_VISTA = 10;

/* EL TEXTO BORDADO COMPLETO · camino «Un texto» de 4.1 (Diego, 2026-10-16).
 *
 * Reemplaza al campo único con selects: hasta 3 renglones (Nombre /
 * Departamento / Texto 3), cada uno con su LETRA REAL DEL ERP —el alto lo fija
 * la letra, ya no hay alto libre— y su hilo; la medida contra el ancho real de
 * la posición por talla; las reglas del NT en vivo (`revisarTextoBordado`); el
 * nombre por pieza (pvPedNomMod) y el cobro LG006A/LG007A.
 *
 * Lo que bloquea se guarda en `texto.fallosDelErp` y lo lee «Generar»
 * (Paso3Bordado): un texto que el NT rechazaría no sale. Los avisos (G1) no
 * bloquean. Reglas y citas: `src/lib/texto-bordado.ts` §7-§9 y
 * `conocimiento/negocio/textos-bordados.md`.
 *
 * Depurar: si «Generar» no se habilita, el mensaje que enseña es el primer
 * elemento de `fallosDelErp`; el `data-testid="texto-fallos"` lista todos.
 */

const NOMBRE_DEL_RENGLON = ["Nombre", "Departamento", "Texto 3"] as const;

/** Cuánto se acerca la vista en vivo al pecho (la prenda 3:4 entera = 1). */
const ACERCAMIENTO_EN_VIVO = 2.6;

/** DÓNDE VIVE ESTE TEXTO EN EL PEDIDO (D7, 2026-11-23): la partida, el renglón
 *  de talla y la clave de la elección, para componer la escena de su pecho sin
 *  pedirle nada nuevo al estudio. Se busca la elección por identidad; si el
 *  estudio la pasó copiada, por su clave. */
function useLugarDelTexto(el: Eleccion, pos: PosicionPrevia) {
  const { partidas } = usePedido();
  return useMemo(() => {
    let porClave: {
      modelo: string;
      renglon: (typeof partidas)[number]["renglones"][number];
    } | null = null;
    for (const p of partidas)
      for (const r of p.renglones) {
        if (r.elecciones[pos.clave] === el) return { modelo: p.modelo, renglon: r };
        if (!porClave && r.elecciones[pos.clave]?.modo === "texto")
          porClave = { modelo: p.modelo, renglon: r };
      }
    return porClave;
  }, [partidas, el, pos.clave]);
}

/** El logotipo de la zona del texto (mismo pecho), si lo hay. */
function logoDeLaZona(
  elecciones: Record<string, Eleccion | undefined>,
  sku: string | undefined,
  clave: string,
): { texto: PosicionPrevia | null; logo: PosicionPrevia | null } {
  const dib = posicionesParaDibujar(elecciones as Record<string, Eleccion>, sku);
  const texto = dib.find((p) => p.clave === clave) ?? null;
  const logo =
    (texto &&
      dib.find(
        (p) =>
          p.clave !== clave &&
          mismaZona(p, texto) &&
          elecciones[p.clave]?.modo === "imagen" &&
          !!elecciones[p.clave]?.logo,
      )) ??
    null;
  return { texto, logo };
}

/** LA PRENDA NO DESAPARECE MIENTRAS SE ESCRIBE (D7, defecto 7 del recorrido
 *  23-nov). Escena del pecho de la posición con su logotipo y el texto tal como
 *  se está escribiendo, con la letra y el hilo de cada renglón. Consume
 *  `BordadoCompuesto` sin tocarlo: lo acerca al pecho con un recorte. El texto
 *  llega con un debounce corto para no recomponer la escena en cada tecla. */
function VistaEnVivo({
  el,
  pos,
  etiqueta,
}: {
  el: Eleccion;
  pos: PosicionPrevia;
  etiqueta: string;
}) {
  const lugar = useLugarDelTexto(el, pos);
  const [texto, setTexto] = useState(el.texto);
  useEffect(() => {
    const id = setTimeout(() => setTexto(el.texto), 120);
    return () => clearTimeout(id);
  }, [el.texto]);
  if (!lugar) return null;
  const foto = fotoDe(lugar.modelo);
  const elecciones = Object.fromEntries(
    Object.entries(lugar.renglon.elecciones).filter(([, e]) => e && !e.sinPosicion),
  ) as Record<string, Eleccion>;
  elecciones[pos.clave] = { ...el, texto };
  const { texto: enDibujo, logo } = logoDeLaZona(elecciones, lugar.renglon.sku, pos.clave);
  const ancla = enDibujo ?? pos;
  const vista = vistaDeLaPosicion(ancla);
  /* El centro del recorte: el GRUPO de la zona (logotipo + textos) tal como lo
   * coloca la escena —con su lado y su separación—, no los puntos de la clave:
   * «Arriba 5 cm» se ve arriba, igual que en el estudio (D1, cierre 23-nov). */
  let cx = logo ? (ancla.xPct + logo.xPct) / 2 : ancla.xPct;
  let cy = logo ? (ancla.yPct + logo.yPct) / 2 : ancla.yPct;
  /* El acercamiento baja si el grupo no cabe (separación grande): 85 % del marco. */
  let z = ACERCAMIENTO_EN_VIVO;
  try {
    const items = escenaDePrenda({
      sku: lugar.renglon.sku ?? "",
      talla: null,
      vista: vista as VistaDeLaPrenda,
      bordados: bordadosDeEscena(elecciones),
    }).items;
    const it = items.find((i) => i.clave === pos.clave);
    const del = it ? items.filter((i) => i.zona === it.zona) : [];
    if (del.length) {
      const x0 = Math.min(...del.map((i) => i.cajaPct.cx - i.cajaPct.ancho / 2));
      const x1 = Math.max(...del.map((i) => i.cajaPct.cx + i.cajaPct.ancho / 2));
      const y0 = Math.min(...del.map((i) => i.cajaPct.cy - i.cajaPct.alto / 2));
      const y1 = Math.max(...del.map((i) => i.cajaPct.cy + i.cajaPct.alto / 2));
      cx = (x0 + x1) / 2;
      cy = (y0 + y1) / 2;
      z = Math.max(1, Math.min(z, 85 / Math.max(x1 - x0, 1), 47.8 / Math.max(y1 - y0, 1)));
    }
  } catch {
    /* Sin escena, el centro entre los puntos. */
  }
  /* Marco 4:3; la prenda 3:4 adentro, z veces su ancho. Los márgenes en % se
   * miden contra el ANCHO del marco, también el vertical. */
  const izquierda = Math.min(0, Math.max(100 - 100 * z, 50 - cx * z));
  const arriba = Math.min(0, Math.max(75 - 100 * z * (4 / 3), 37.5 - cy * z * (4 / 3)));
  return (
    <figure className="tc-vivo" data-testid="texto-en-vivo" data-con-logo={logo ? "si" : "no"}>
      <div className="tc-vivo-marco">
        <div
          className="tc-vivo-prenda"
          style={{ width: `${100 * z}%`, marginLeft: `${izquierda}%`, marginTop: `${arriba}%` }}
        >
          <BordadoCompuesto
            foto={foto}
            vista={vista}
            renglon={{ elecciones, sku: lugar.renglon.sku }}
            mini
            aumento={z}
          />
        </div>
      </div>
      <figcaption className="tc-vivo-pie" data-testid="texto-en-vivo-etiqueta">
        {etiqueta}
      </figcaption>
    </figure>
  );
}
/* LOS COLORES DEL ESTUDIO DE HILOS, LITERALMENTE (Diego, 24-nov vuelta 5:
 * «en ESPAÑOL… alinea nombres y colores con el del ESTUDIO DE HILOS»): la misma
 * lista, el mismo orden y el mismo nombre (`nombreDelHilo`). Un hilo sin
 * existencia o sin cve_color se ve pero no se elige (el NT no lo guarda). */
const sePuedeElegir = (h: (typeof HILOS_DEL_ESTUDIO)[number]) =>
  h.disponible && cveColorDelErp(h.clave) != null;

/** Familia de la VISTA PREVIA de cada letra del ERP. Aproximada: la puntada
 *  real vive en la máquina; esto sólo ayuda a distinguirlas en pantalla. */
function familiaAprox(f: FuenteDeTexto): string {
  const n = f.nombre.toLowerCase();
  if (/cursiva|script/.test(n)) return "cursive";
  if (/western|cooper/.test(n)) return "serif";
  if (/especial|sager/.test(n)) return "Georgia, serif";
  return "inherit";
}

/** El nombre de la letra sin su alto («Normal Chica 7mm» → «Normal Chica»): el
 *  alto ya va aparte en el botón (NV-12). */
const nombreSinAlto = (f: FuenteDeTexto): string =>
  f.nombre.replace(/\s*\d+(?:\.\d+)?\s*mm/i, "").trim();

/** El menor de los topes que sí existen (null = el ERP no tiene fila). */
const menorTope = (topes: readonly (number | null)[]): number | null => {
  const n = topes.filter((x): x is number => x != null);
  return n.length ? Math.min(...n) : null;
};

const lineasDe = (texto: string, deLaClave: number | null = null): string[] => {
  const l = texto.split("\n").slice(0, deLaClave ?? MAX_RENGLONES_TEXTO);
  /* Con clave elegida se ven EXACTAMENTE sus renglones (1 o 2). */
  if (deLaClave != null) return Array.from({ length: deLaClave }, (_, i) => l[i] ?? "");
  return l.length === 0 ? [""] : l;
};

export function TextoCompleto({
  el,
  pos,
  lista,
  onCambiar,
  piezasPorTalla,
  anchoPorTallaCm,
  asignacion = null,
  usadosEnLaPrenda = null,
  zonas,
  onMover,
  sinVista = false,
}: {
  /** En el panel del estudio (v46): la prenda del estudio ya es la vista en vivo. */
  sinVista?: boolean;
  /** Las posiciones de texto válidas para la clave: zonas tocables en la prenda. */
  zonas?: readonly ZonaDeTexto[] | undefined;
  onMover?: ((clave: string) => void) | undefined;
  el: Eleccion;
  pos: PosicionPrevia;
  lista: Lista;
  onCambiar: (t: Eleccion["texto"]) => void;
  /** Piezas de la partida por talla (lo que se borda). */
  piezasPorTalla: Record<string, number>;
  /** Ancho de la posición por talla (cm). Sin dato, el NT usa 13 cm (W3). */
  anchoPorTallaCm: Record<string, number | null | undefined>;
  /** El lugar de este texto en el reparto de la prenda (texto 1/2/3, ruta). */
  asignacion?: AsignacionDeTexto | null;
  /** Renglones de texto de TODA la prenda (tope 3, regla de Diego). */
  usadosEnLaPrenda?: number | null;
}) {
  const t = el.texto;
  const claveT = t.clave ?? null;
  const lineas = lineasDe(t.texto, claveT ? renglonesDeClave(claveT) : null);
  /* El número del renglón en el consecutivo de la pieza (texto 1, 2 o 3). */
  const numeroDe = (i: number) => asignacion?.renglones[i] ?? i + 1;
  const [quitando, setQuitando] = useState<number | null>(null);
  const [pegar, setPegar] = useState<string | null>(null);
  const [modoPegar, setModoPegar] = useState<ModoDePegado>("vacias");
  /* Lo último que se leyó de una lista LARGA (la corta se lee al instante). */
  const [pegarLeido, setPegarLeido] = useState<string | null>(null);
  useEffect(() => {
    if (pegar == null || pegar.length <= LECTURA_INMEDIATA) {
      setPegarLeido(null);
      return;
    }
    const espera = setTimeout(() => setPegarLeido(pegar), ESPERA_DE_LECTURA_MS);
    return () => clearTimeout(espera);
  }, [pegar]);
  /* Sin lugar elegido no se captura (Diego, 24-nov vuelta 5: «no me pregunta
   * dónde asignar el texto»): la prenda pregunta primero. */
  const [elegido, setElegido] = useState(true);
  /* D3 · lado y separación respecto al logotipo de la zona (sólo si lo hay). */
  const lugar = useLugarDelTexto(el, pos);
  const conLogo = lugar
    ? !!logoDeLaZona(lugar.renglon.elecciones, lugar.renglon.sku, pos.clave).logo
    : false;
  const relErp = relacionConElLogo(pos.descripcion);
  const sepVista = t.separacionCm ?? separacionValida(relErp.separacionCm ?? SEPARACION_MIN_CM);
  const respecto = conLogo
    ? respectoAlLogo({ lado: t.lado ?? relErp.lado ?? undefined, separacionCm: sepVista })
    : null;
  const etiquetaVivo = [pos.nombre, respecto].filter(Boolean).join(" · ");
  const porPieza = (t.nombresPorPieza?.length ?? 0) > 0;
  const totalPiezas = Object.values(piezasPorTalla).reduce((s, n) => s + n, 0);

  const efectivo = (i: number): RenglonDeTexto => {
    const r = renglonEfectivo(t, i);
    return { tipoLetra: r.tipoLetra ?? FUENTE_POR_OMISION, hiloClave: r.hiloClave };
  };

  const partidaTexto: TextoBordadoPartida = {
    renglones: lineas.map((texto, i) => {
      const e = efectivo(i);
      return {
        texto,
        cveLetra: e.tipoLetra,
        cveColor: e.hiloClave ? cveColorDelErp(e.hiloClave) : null,
      };
    }),
    posicion: { clave: pos.clave, descripcion: pos.descripcion },
    ...(porPieza
      ? {
          nombresPorPieza: (t.nombresPorPieza ?? []).map((n) => ({
            talla: n.talla,
            cantidad: n.cantidad,
            textos: [n.textos[0] ?? "", ...lineas.slice(1)],
          })),
        }
      : {}),
  };
  /* LAS REGLAS DEL ERP EN UN SOLO LUGAR (textos-bordados.ts): `opcionesDeTexto`
   * da el largo y las herramientas M3; `validarTexto` sólo SUMA lo que
   * `revisarTextoBordado` no dice (el hueco de la ruta de cobro), para no
   * duplicar avisos. */
  const opciones = opcionesDeTexto(pos.descripcion);
  const largoMax = opciones.largoMax;
  const validacion = validarTexto({
    renglones: partidaTexto.renglones.map((r, i) => ({
      texto: r.texto,
      cveLetra: r.cveLetra,
      hiloIris: efectivo(i).hiloClave,
    })),
    descripcionPosicion: pos.descripcion,
  });
  const revision = revisarTextoBordado(partidaTexto, {
    sucursal: "",
    piezasPorTalla,
    anchoPorTallaCm,
  });
  const sinNombre = porPieza
    ? (t.nombresPorPieza ?? []).filter((n) => (n.textos[0] ?? "").trim() === "").length
    : 0;
  /* P1 (posición de TEXTO) NO BLOQUEA AQUÍ: el estudio ofrece las partes de
   * la prenda (pecho, manga…), no las claves «BORDAR TEXTO …» del catálogo;
   * la traducción a la clave de texto equivalente es pendiente declarado. Se
   * enseña como aviso para que no viaje en silencio. */
  const avisos = [
    ...revision.fallos.filter((f) => f.regla === "P1").map((f) => `Pendiente: ${f.mensaje}`),
    ...revision.avisos,
    ...validacion.avisos.filter((a) => !revision.avisos.includes(a) && /ruta|LG00/i.test(a)),
  ];
  const fallos = [
    ...revision.fallos.filter((f) => f.regla !== "P1").map((f) => f.mensaje),
    ...(sinNombre > 0
      ? [
          `Faltan ${sinNombre} texto(s): cada pieza lleva el suyo o se apaga «Texto distinto por prenda».`,
        ]
      : []),
  ];
  const clave = JSON.stringify(fallos);
  /* Si lo único que falla es un carácter que la letra no trae, ese aviso ya
   * está junto al renglón: el resumen no lo repite. */
  const soloC1 =
    revision.fallos.length > 0 &&
    revision.fallos.every((f) => f.regla === "C1" || f.regla === "P1") &&
    sinNombre === 0;

  /* Los fallos viajan con la elección para que «Generar» los respete. */
  useEffect(() => {
    if (JSON.stringify(t.fallosDelErp ?? []) !== clave) onCambiar({ ...t, fallosDelErp: fallos });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const escribe = (nuevas: string[]) => onCambiar({ ...t, texto: nuevas.join("\n") });
  const cambiaRenglon = (i: number, cambio: Partial<RenglonDeTexto>) => {
    const lista3: RenglonDeTexto[] = Array.from(
      { length: MAX_RENGLONES_TEXTO },
      (_, k) => t.porRenglon?.[k] ?? { hiloClave: null, tipoLetra: null },
    );
    lista3[i] = { ...efectivo(i), ...cambio };
    const f = fuenteDeTexto(lista3[0]?.tipoLetra);
    /* La previa de la prenda dibuja con «Normal» o «Cursiva»: sigue al renglón 1. */
    const fuente = f && familiaAprox(f) === "cursive" ? "Cursiva" : "Normal";
    onCambiar({ ...t, porRenglon: lista3, fuente });
  };
  const quitar = (i: number) => {
    const nuevas = lineas.filter((_, k) => k !== i);
    const pr = (t.porRenglon ?? []).filter((_, k) => k !== i);
    onCambiar({ ...t, texto: nuevas.join("\n"), porRenglon: pr });
    setQuitando(null);
  };

  /* ── Nombre por pieza ─────────────────────────────────────────────────── */
  /* Cada pieza nace VACÍA: una pieza sin llenar no viaja con el nombre de otra
   * persona (c37); «Usar "…" en las vacías» las llena de un toque. */
  const filasPorPieza = () =>
    Object.entries(piezasPorTalla).flatMap(([talla, n]) =>
      Array.from({ length: n }, () => ({ talla, cantidad: 1, textos: [""] })),
    );
  /* Al apagar, el renglón 1 vuelve al texto base de antes (bordado.ts). */
  const alternarPorPieza = () => onCambiar(alternarNombrePorPieza(t, filasPorPieza()));
  /* `reiniciar`: Ajustar/Repartir mueven las filas y sueltan la pieza enfocada. */
  const ponNombres = (
    filas: { talla: string; cantidad: number; textos: string[] }[],
    reiniciar = false,
  ) => onCambiar(conNombresPorPieza(t, filas, reiniciar));
  /* Si cambian las piezas del paso 2, la lista se ajusta conservando en orden
   * los nombres capturados de cada talla (los que sobran se quitan del final). */
  const descuadradas = porPieza
    ? Object.entries(piezasPorTalla).filter(
        ([talla, n]) => (t.nombresPorPieza ?? []).filter((x) => x.talla === talla).length !== n,
      ).length + (t.nombresPorPieza ?? []).filter((x) => !(x.talla in piezasPorTalla)).length
    : 0;
  const ajustar = () =>
    ponNombres(
      Object.entries(piezasPorTalla).flatMap(([talla, n]) => {
        const ya = (t.nombresPorPieza ?? []).filter((x) => x.talla === talla);
        return Array.from({ length: n }, (_, k) => ({
          talla,
          cantidad: 1,
          textos: [...(ya[k]?.textos ?? [""])],
        }));
      }),
      true,
    );
  const base = (lineas[0] ?? "").trim();
  /* PEGAR LISTA (orden de Diego, 2026-12-14): lo pegado se lee con
   * `leerLista` y `planDePegado` dice a qué pieza va cada texto ANTES de
   * aplicar; aquí sólo se enseña ese plan y se confirma. */
  const filasParaPegar = () =>
    (t.nombresPorPieza ?? filasPorPieza()).map((f) => ({ ...f, textos: [...f.textos] }));
  const yaEscritos = (t.nombresPorPieza ?? []).length - sinNombre;
  const modoEfectivo: ModoDePegado = yaEscritos > 0 ? modoPegar : "todas";
  /* La lectura NO corre en cada tecla sobre un texto grande (2026-12-14 ·
   * seguridad): una lista corta se lee al instante, como siempre; una larga
   * espera a que se deje de escribir (`ESPERA_DE_LECTURA_MS`). Al confirmar se
   * lee SIEMPRE lo que hay en el cuadro, nunca una lectura atrasada. */
  const paraLeer =
    pegar == null ? null : pegar.length <= LECTURA_INMEDIATA ? pegar : (pegarLeido ?? "");
  const leerYPlanear = (texto: string) => {
    const leida = leerLista(texto, Object.keys(piezasPorTalla));
    return { leida, plan: planDePegado(filasParaPegar(), leida.nombres, modoEfectivo) };
  };
  const lectura = paraLeer == null ? null : leerYPlanear(paraLeer);
  const plan = lectura?.plan ?? null;
  const repartir = () => {
    if (pegar == null) return;
    const alDia = paraLeer === pegar && plan ? plan : leerYPlanear(pegar).plan;
    if (alDia.asignaciones.length === 0) return;
    ponNombres(alDia.filas, true);
    setPegar(null);
  };
  const pegarDelPortapapeles = async () => {
    try {
      const copiado = await navigator.clipboard.readText();
      if (copiado.trim()) setPegar(copiado.slice(0, TOPE_DE_CARACTERES));
    } catch {
      /* Sin permiso del navegador: se pega a mano en el cuadro. */
    }
  };

  /* ── El cobro ─────────────────────────────────────────────────────────── */
  const cobro = cobroDeTexto(
    revision.codigo,
    totalPiezas,
    lista,
    cuantosTextosDe(pos.descripcion) === 2,
  );
  const precioClave = claveT ? precioDeClaveDeTexto(claveT, lista) : null;
  const tallas = Object.keys(piezasPorTalla);
  const anchoDe = (talla: string | null) => (talla != null ? anchoPorTallaCm[talla] : null) ?? 13;
  const maxDisponible = Math.max(13, ...tallas.map((k) => anchoDe(k)));
  /* Los anchos distintos de la posición entre las tallas de la partida: la
   * guía de caracteres (pvcatLetrasDetalle) va por ancho EXACTO. */
  const anchosDeLaPartida = [...new Set((tallas.length > 0 ? tallas : [null]).map(anchoDe))];

  /* ── Texto por prenda (pvPedNomMod): vive DENTRO de «1 · Nombre» ────────
   * A LA VISTA, PLEGADO (Diego, 2026-12-04: «no me deja personalizar el texto
   * POR PRENDA; necesito una función, oculta pero presente, para desplegar la
   * lista con la cantidad de prendas escogidas y especificar qué va a decir el
   * texto de cada una»). La función ya existía, pero dentro de «Más opciones»
   * y nadie la encontraba. Ahora es un renglón propio bajo el texto: apagado
   * ocupa una línea; encendido despliega una fila por pieza, por talla. */
  const interruptor = (
    <label
      className="tc-por-prenda mt-2 flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-border px-3 py-1.5 text-[13px] font-semibold text-foreground"
      data-encendido={porPieza ? "si" : "no"}
    >
      <input
        type="checkbox"
        role="switch"
        checked={porPieza}
        onChange={alternarPorPieza}
        data-testid="nombre-por-pieza"
        className="size-5 shrink-0 accent-[var(--primary)]"
      />
      <span>
        Texto distinto por prenda
        <span className="font-normal text-muted-foreground">
          {" "}
          · {totalPiezas} {totalPiezas === 1 ? "pieza" : "piezas"}
        </span>
      </span>
      {porPieza && (
        <span
          className={`ml-auto tabular-nums ${sinNombre > 0 ? "text-warning-foreground" : "text-success"}`}
          data-testid="cuenta-nombres"
        >
          {(t.nombresPorPieza?.length ?? 0) - sinNombre} de {totalPiezas} con texto
        </span>
      )}
    </label>
  );
  const filasLista = t.nombresPorPieza ?? [];
  const vista = t.piezaEnVista != null ? filasLista[t.piezaEnVista] : undefined;
  const listaPorPieza = (
    <div data-testid="lista-por-pieza">
      {/* Hasta 10 piezas la lista se ve ENTERA (un solo deslizamiento: el del
       * menú); con más, se desliza dentro de su caja para no empujar el hilo y
       * la letra demasiado abajo. */}
      <div
        className={`tc-lista-por-pieza mt-1.5 rounded-xl border border-border ${
          filasLista.length > 10 ? "tc-lista-larga overflow-y-auto" : "overflow-hidden"
        }`}
        data-filas={filasLista.length}
      >
        <table className="w-full text-sm">
          {/* Anchos fijos: el número y «Cabe ✓» no le roban sitio al texto. */}
          <colgroup>
            <col className="tc-col-numero" />
            <col />
            <col className="tc-col-cabe" />
          </colgroup>
          <tbody>
            {filasLista.map((fila, k) => {
              const f = fuenteDeTexto(efectivo(0).tipoLetra);
              const nom = fila.textos[0] ?? "";
              const a = f && nom.trim() ? anchoDelErpCm(nom, f.cve) : null;
              const disp = anchoDe(fila.talla);
              const enVista = t.piezaEnVista === k;
              const nuevaTalla = k === 0 || filasLista[k - 1]?.talla !== fila.talla;
              const deLaTalla = filasLista.filter((x) => x.talla === fila.talla);
              const conNombre = deLaTalla.filter((x) => (x.textos[0] ?? "").trim()).length;
              const piezas = piezasPorTalla[fila.talla] ?? 0;
              const cuadra = conNombre === piezas && deLaTalla.length === piezas;
              return (
                <Fragment key={k}>
                  {nuevaTalla && (
                    <tr className="bg-muted" data-testid={`talla-por-pieza-${fila.talla}`}>
                      <td
                        colSpan={3}
                        className="px-2 py-1 text-[11px] font-bold text-muted-foreground tabular-nums"
                      >
                        Talla {fila.talla} · {piezas} {piezas === 1 ? "pieza" : "piezas"}
                        <span
                          className={`ml-2 ${cuadra ? "text-success" : "text-warning-foreground"}`}
                        >
                          {conNombre}/{piezas}
                          {cuadra ? " ✓" : ""}
                        </span>
                      </td>
                    </tr>
                  )}
                  <tr className="border-b border-border last:border-0">
                    <td className="px-2 text-xs font-bold text-muted-foreground tabular-nums">
                      {k + 1}
                    </td>
                    <td className="py-1">
                      <input
                        value={nom}
                        placeholder={`Texto de la pieza ${k + 1}…`}
                        data-testid={`nombre-pieza-${k + 1}`}
                        aria-label={`Nombre de la pieza ${k + 1}, talla ${fila.talla}`}
                        aria-current={enVista ? "true" : undefined}
                        onFocus={() => {
                          if (!enVista) onCambiar({ ...t, piezaEnVista: k });
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key !== "Enter") return;
                          ev.preventDefault();
                          ev.currentTarget
                            .closest("table")
                            ?.querySelector<HTMLInputElement>(
                              `[data-testid="nombre-pieza-${k + 2}"]`,
                            )
                            ?.focus();
                        }}
                        onChange={(ev) =>
                          ponNombres(
                            filasLista.map((x, j) =>
                              j === k ? { ...x, textos: [ev.target.value] } : { ...x },
                            ),
                          )
                        }
                        className={`h-10 w-full rounded-lg border bg-card px-2 outline-none focus:border-primary focus:ring-4 focus:ring-ring/20 ${enVista ? "border-primary" : "border-input"}`}
                      />
                    </td>
                    <td className="tc-cabe px-2 text-[11px] font-semibold tabular-nums">
                      {nom.trim() === "" ? (
                        <span className="text-muted-foreground">Sin nombre</span>
                      ) : a == null ? (
                        <span className="text-destructive">Letra no disponible</span>
                      ) : a <= disp ? (
                        <span className="text-success">
                          Cabe ✓ {a.toFixed(1)} de {disp.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-destructive">No cabe: {a.toFixed(1)} cm</span>
                      )}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {vista && t.piezaEnVista != null && (
        <p className="mt-1 text-[11px] font-semibold text-primary" data-testid="pieza-en-vista">
          En la prenda: pieza {t.piezaEnVista + 1} de {filasLista.length} · talla {vista.talla}
          {(vista.textos[0] ?? "").trim() ? ` · ${(vista.textos[0] ?? "").trim()}` : ""}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {descuadradas > 0 && (
          <button
            type="button"
            onClick={ajustar}
            data-testid="ajustar-por-pieza"
            className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary bg-brand-50 px-3 text-sm font-bold text-primary"
          >
            Ajustar a {totalPiezas} {totalPiezas === 1 ? "pieza" : "piezas"}
          </button>
        )}
        {pegar == null && (
          <button
            type="button"
            onClick={() => setPegar("")}
            data-testid="pegar-lista"
            className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-foreground"
          >
            <ClipboardList className="size-4" /> Pegar lista
          </button>
        )}
        {base && sinNombre > 0 && (
          <button
            type="button"
            data-testid="usar-base-en-vacias"
            onClick={() =>
              ponNombres(
                filasLista.map((x) =>
                  (x.textos[0] ?? "").trim() ? { ...x } : { ...x, textos: [base] },
                ),
              )
            }
            className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-primary"
          >
            Usar «{base}» en las vacías
          </button>
        )}
      </div>
      {pegar != null && plan && (
        <div className="mt-2" data-testid="pegar-lista-cuadro">
          <textarea
            value={pegar}
            onChange={(ev) => setPegar(ev.target.value.slice(0, TOPE_DE_CARACTERES))}
            maxLength={TOPE_DE_CARACTERES}
            rows={5}
            autoFocus
            data-testid="lista-de-nombres"
            aria-label="Lista de textos para pegar"
            placeholder={
              "Pega aquí la lista, un texto por renglón.\nSirve tal como llega del chat: «1. Ana», «- Luis», «Eva - CH»."
            }
            className="w-full rounded-xl border border-input bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
          {yaEscritos > 0 && (
            <div
              className="mt-1 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Qué hacer con los textos ya escritos"
            >
              {(
                [
                  ["vacias", `Llenar sólo las piezas vacías (${sinNombre})`],
                  ["todas", "Reemplazar desde la pieza 1"],
                ] as const
              ).map(([modo, etiqueta]) => (
                <button
                  key={modo}
                  type="button"
                  role="radio"
                  aria-checked={modoPegar === modo}
                  data-testid={`pegar-modo-${modo}`}
                  onClick={() => setModoPegar(modo)}
                  className={`press tc-tap inline-flex min-h-11 items-center rounded-xl border px-3 text-sm font-semibold ${
                    modoPegar === modo
                      ? "border-primary bg-brand-50 text-primary"
                      : "border-border text-foreground"
                  }`}
                >
                  {etiqueta}
                </button>
              ))}
            </div>
          )}
          {/* LA VISTA PREVIA: nada se aplica hasta confirmar. */}
          <div
            className="mt-2 rounded-xl border border-border bg-muted px-3 py-2"
            data-testid="pegar-vista-previa"
            data-leidos={plan.leidos}
            data-asignados={plan.asignaciones.length}
            data-sobran={plan.sobran.length}
            data-sin-texto={plan.sinTexto}
            aria-live="polite"
          >
            <p className="text-[13px] font-bold text-foreground" data-testid="pegar-resumen">
              {resumenDelPlan(plan)}
            </p>
            {plan.asignaciones.length > 0 && (
              <ul className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto text-[13px] tabular-nums">
                {plan.asignaciones.map((a) => (
                  <li
                    key={a.pieza}
                    className="flex flex-wrap items-baseline gap-x-2"
                    data-testid={`pegar-pieza-${a.pieza + 1}`}
                  >
                    <span className="font-bold text-muted-foreground">
                      Pieza {a.pieza + 1} · talla {a.talla}
                    </span>
                    <span className="font-semibold text-foreground">{a.nombre}</span>
                    {a.reemplaza && (
                      <span className="text-warning-foreground">reemplaza a «{a.antes}»</span>
                    )}
                    {a.largo && (
                      <span className="text-destructive">
                        pasa de {LARGO_MAX_TEXTO} letras: recórtalo
                      </span>
                    )}
                    {a.tallaAjena != null && (
                      <span
                        className="text-warning-foreground"
                        data-testid={`pegar-talla-ajena-${a.pieza + 1}`}
                      >
                        trae una talla que no está en el pedido ({a.tallaAjena}): revisa el nombre
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {plan.sobran.length > 0 && (
              <p
                className="mt-1.5 text-[13px] font-semibold text-warning-foreground"
                data-testid="pegar-sobran"
              >
                {plan.sobran.length === 1 ? "Sobra" : "Sobran"} y no se{" "}
                {plan.sobran.length === 1 ? "pone" : "ponen"}:{" "}
                {plan.sobran
                  .slice(0, SOBRAN_A_LA_VISTA)
                  .map((x) => `${x.nombre}${x.talla ? ` (talla ${x.talla})` : ""}`)
                  .join(", ")}
                {plan.sobran.length > SOBRAN_A_LA_VISTA
                  ? ` y ${plan.sobran.length - SOBRAN_A_LA_VISTA} más`
                  : ""}
                . {plan.sobran[0]!.motivo}
              </p>
            )}
            {lectura?.leida.recortada && (
              <p
                className="mt-1.5 text-[13px] font-semibold text-destructive"
                data-testid="pegar-recortada"
              >
                La lista es demasiado larga y sólo se leyó el principio (hasta {TOPE_DE_RENGLONES}{" "}
                textos). Pégala por partes.
              </p>
            )}
            {paraLeer !== pegar && (
              <p className="mt-1 text-[12px] text-muted-foreground" data-testid="pegar-leyendo">
                Leyendo la lista…
              </p>
            )}
            {plan.conservados > 0 && (
              <p className="mt-1 text-[12px] text-muted-foreground">
                {plan.conservados === 1
                  ? "1 texto ya escrito se queda como está."
                  : `${plan.conservados} textos ya escritos se quedan como están.`}
              </p>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="repartir-lista"
              disabled={plan.asignaciones.length === 0}
              onClick={repartir}
              className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
            >
              <Check className="size-4" />{" "}
              {plan.asignaciones.length === 0
                ? "Poner los textos"
                : `Poner ${plan.asignaciones.length} ${plan.asignaciones.length === 1 ? "texto" : "textos"}`}
            </button>
            <button
              type="button"
              data-testid="pegar-del-portapapeles"
              onClick={() => void pegarDelPortapapeles()}
              className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
            >
              <ClipboardList className="size-4" /> Pegar lo copiado
            </button>
            <button
              type="button"
              data-testid="cancelar-pegar-lista"
              onClick={() => setPegar(null)}
              className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
            >
              <X className="size-4" /> Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`texto-completo tc-con-vivo min-w-0 ${sinVista ? "tc-sin-vista" : ""} ${zonas && lugar ? "tc-con-prenda" : ""} ${
        zonas && lugar && !elegido ? "tc-eligiendo" : ""
      }`}
      data-testid="texto-completo"
      data-elegido={zonas && lugar ? (elegido ? "si" : "no") : undefined}
    >
      <div className="tc-rejilla">
        {zonas && onMover && lugar ? (
          <PrendaDelTexto
            el={el}
            pos={pos}
            lugar={lugar}
            zonas={zonas}
            onMover={onMover}
            onCambiar={onCambiar}
            onElegido={setElegido}
          />
        ) : sinVista ? null : (
          <VistaEnVivo el={el} pos={pos} etiqueta={etiquetaVivo} />
        )}
        <div className="tc-campos min-w-0 space-y-2" hidden={zonas && lugar ? !elegido : false}>
          {lineas.map((linea, i) => {
            const e = efectivo(i);
            const fuente = fuenteDeTexto(e.tipoLetra);
            const n = (i + 1) as 1 | 2 | 3;
            /* Con un nombre por pieza, la muestra es el PRIMER nombre que la letra
             * no puede escribir (si lo hay): el aviso de carácter revisa todos,
             * no sólo el primero (revisor del cierre, 2026-11-14). */
            const nombres = (t.nombresPorPieza ?? []).map((x) => x.textos[0] ?? "").filter(Boolean);
            const muestra =
              i === 0 && porPieza
                ? ((fuente &&
                    nombres.find((x) => caracteresNoValidos(x.trim(), fuente.cve).length)) ??
                  nombres[0] ??
                  "")
                : linea;
            /* C1 ya lo dice `aviso-letra` con el carácter y las letras que sí lo traen:
             * un solo aviso, no tres (Diego, 2026-11-14). */
            const fallosR = revision.fallos.filter((f) => f.renglon === n && f.regla !== "C1");
            const malos = fuente ? caracteresNoValidos(muestra.trim(), fuente.cve) : [];
            const ancho = fuente && muestra.trim() ? anchoDelErpCm(muestra, fuente.cve) : null;
            const hilo = e.hiloClave
              ? HILOS_DEL_ESTUDIO.find((h) => h.clave === e.hiloClave)
              : null;
            return (
              <section
                key={i}
                data-testid={`renglon-${n}`}
                className="tc-renglon rounded-2xl border border-border bg-card p-3"
              >
                <header className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-foreground">
                    {claveT ? `Texto ${numeroDe(i)}` : `${n} · ${NOMBRE_DEL_RENGLON[i]}`}
                  </span>
                  <span className="flex items-center gap-2">
                    {/* NV-11 (bitácora 4-dic): el «N/50» se quitó. 50 es sólo el
                     * ancho de la columna del ERP (varchar(50)): sigue de tope
                     * duro y callado, y sólo habla al pasarse. El límite que sí
                     * sirve va abajo, con la medida (`limite-letra-N`). */}
                    {linea.trim().length > largoMax && (
                      <span
                        role="alert"
                        data-testid="texto-pasa-de-50"
                        data-renglon={n}
                        className="text-[11px] font-semibold tabular-nums text-destructive"
                      >
                        {linea.trim().length} letras · caben {largoMax}
                      </span>
                    )}
                    {lineas.length > 1 && !claveT && (
                      <button
                        type="button"
                        aria-label={`Quitar el renglón ${n}`}
                        data-testid={`quitar-renglon-${n}`}
                        onClick={() => (linea.trim() ? setQuitando(i) : quitar(i))}
                        className="press tc-tap grid size-9 place-items-center rounded-xl text-muted-foreground"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </span>
                </header>

                {i === 0 && porPieza ? (
                  <>
                    {/* Encendido, el interruptor es la cabeza de la lista. */}
                    {interruptor}
                    {listaPorPieza}
                  </>
                ) : (
                  <input
                    value={linea}
                    maxLength={largoMax + 10}
                    onChange={(ev) => {
                      const nuevas = [...lineas];
                      nuevas[i] = ev.target.value.replace(/\n/g, " ");
                      escribe(nuevas);
                    }}
                    placeholder={NOMBRE_DEL_RENGLON[i]}
                    aria-label={
                      n === 1
                        ? "Texto que va bordado"
                        : `Texto del renglón ${n} (${NOMBRE_DEL_RENGLON[i]})`
                    }
                    data-testid={`texto-renglon-${n}`}
                    className="mt-1.5 h-12 w-full rounded-xl border border-input bg-card px-3 text-base font-semibold outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-4 focus:ring-ring/20"
                  />
                )}
                {i === 0 && !porPieza && interruptor}

                {/* LO QUE SE VE = LO QUE SE BORDA (C2, 2026-11-14): si la letra no
                 * trae un carácter (acento, ñ), se avisa aquí y se dicen las letras
                 * que sí lo escriben; nunca se cambia en silencio. */}
                {malos.length > 0 && (
                  <p
                    role="alert"
                    className="mt-1 text-sm font-semibold text-destructive"
                    data-testid={`aviso-letra-${n}`}
                  >
                    <span
                      data-testid={`caracteres-malos-${n}`}
                      className="font-normal text-foreground"
                    >
                      {[...muestra].map((c, k) => (
                        <span
                          key={k}
                          className={
                            malos.includes(c)
                              ? "rounded bg-destructive/15 px-0.5 font-bold text-destructive underline"
                              : ""
                          }
                        >
                          {c}
                        </span>
                      ))}
                    </span>
                    {" · "}La letra {fuente?.nombre} no trae «{malos.join(" ")}».{" "}
                    {(() => {
                      const si = letrasQueAdmiten(muestra).slice(0, 3);
                      return si.length > 0
                        ? `Éstas sí: ${si.map((l) => l.nombre).join(", ")}.`
                        : "Ninguna letra del ERP lo escribe: quítalo del texto.";
                    })()}
                  </p>
                )}

                {/* El hilo: el catálogo real con clave del ERP (`/hilos`). */}
                {/* HILO COMO PASTILLAS (23-nov tarde): el color real del catálogo,
                 * en el orden del catálogo (no hay dato de uso por hilo: no se
                 * inventa un «más usados»); el elegido, primero y con anillo. */}
                {/* 2026-12-09 (Diego): buscador como el ERP, «los que más usa este
                 * cliente» y cada color con su clave y nombre: `texto/HiloDelTexto`. */}
                <HiloDelTexto
                  n={n}
                  valor={e.hiloClave}
                  onElegir={(clave) => cambiaRenglon(i, { hiloClave: clave })}
                />
                <p
                  className="tc-hilo-nombre mt-0.5 truncate text-[12px] font-semibold text-foreground"
                  data-testid={`hilo-nombre-${n}`}
                >
                  {hilo ? (
                    <>
                      {nombreDelHilo(hilo)}{" "}
                      <span className="font-normal text-muted-foreground">· {hilo.clave}</span>
                    </>
                  ) : (
                    /* v46 · hallazgo 7: con el renglón escrito y sin hilo, el
                     * NT no lo acepta (R9): se dice aquí, junto a las pastillas. */
                    <span
                      className={
                        muestra.trim()
                          ? "font-semibold text-destructive"
                          : "font-normal text-muted-foreground"
                      }
                    >
                      {muestra.trim()
                        ? `Falta el color del hilo de «${muestra.trim()}»: toca uno`
                        : "Elige el color del hilo"}
                    </span>
                  )}
                </p>

                {/* ESTUDIO LIMPIO (v44 · P6): la letra (nace en la del ERP), las
                 * mayúsculas y «un nombre por pieza» son ocasionales: «Más opciones». */}
                <MasOpciones
                  testid={`mas-opciones-texto-${n}`}
                  className="mt-1.5"
                  resumen={fuente?.nombre ?? null}
                >
                  {!(i === 0 && porPieza) && linea.trim() && (
                    <div
                      role="group"
                      aria-label={`Mayúsculas y minúsculas del renglón ${n}`}
                      className="mt-1.5 flex flex-wrap gap-1.5"
                      data-testid={`conversiones-${n}`}
                    >
                      {CONVERSIONES.filter(([m]) => opciones.conversiones.includes(m)).map(
                        ([modo, etiqueta]) => (
                          <button
                            key={modo}
                            type="button"
                            data-testid={`convertir-${n}-${modo}`}
                            onClick={() => {
                              const nuevas = [...lineas];
                              nuevas[i] = convertirTexto(linea, modo);
                              escribe(nuevas);
                            }}
                            className="press tc-tap min-h-9 rounded-lg border border-border bg-card px-2.5 text-[12px] font-semibold text-foreground"
                          >
                            {etiqueta}
                          </button>
                        ),
                      )}
                    </div>
                  )}

                  {/* Las letras del ERP, como tarjetas con muestra. */}
                  <div
                    role="radiogroup"
                    aria-label={`Letra del renglón ${n}`}
                    className="tc-fuentes mt-2 flex w-0 min-w-full gap-1.5 overflow-x-auto overscroll-x-contain p-1"
                  >
                    {FUENTES_PARA_PRENDA.map((f) => {
                      const activa = f.cve === e.tipoLetra;
                      return (
                        <button
                          key={f.cve}
                          type="button"
                          role="radio"
                          aria-checked={activa}
                          data-testid={`fuente-${n}-${f.cve}`}
                          onClick={() => cambiaRenglon(i, { tipoLetra: f.cve })}
                          title={`${f.nombre} · ${f.altoMm} mm`}
                          aria-label={`${f.nombre} ${f.altoMm} mm`}
                          data-nombre={f.nombre}
                          className="press tc-muestra-letra"
                        >
                          <span
                            aria-hidden
                            style={{
                              fontFamily: familiaAprox(f),
                              fontSize: `${Math.min(22, 10 + f.altoMm * 0.8)}px`,
                            }}
                          >
                            Aa
                          </span>
                          {/* NV-12: el nombre de la letra del ERP (pvcatletras) en
                           * el botón, no sólo al elegirla. */}
                          <span
                            aria-hidden
                            className="tc-muestra-letra__nombre"
                            data-testid={`fuente-nombre-${n}-${f.cve}`}
                          >
                            {nombreSinAlto(f)}
                          </span>
                          <span aria-hidden className="tc-muestra-letra__mm">
                            {f.altoMm} mm
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </MasOpciones>
                {/* La medida contra el ancho real, por talla, con una regla dibujada. */}
                {ancho != null && fuente && (
                  <div className="mt-2">
                    {/* NV-9 (bitácora 4-dic): esto es la MUESTRA, no otro campo.
                     * Va rotulada, sin caja de captura y sin poder tocarse. */}
                    <p
                      className="tc-muestra-rotulo text-[11px] font-semibold text-muted-foreground"
                      data-testid={`muestra-rotulo-${n}`}
                    >
                      Así se ve con esta letra
                    </p>
                    <div
                      className="tc-regla tc-muestra relative h-9 overflow-hidden border-b border-border"
                      data-testid={`muestra-letra-${n}`}
                      aria-hidden
                    >
                      <span
                        className="absolute inset-y-0 left-0 border-r-2 border-primary/40"
                        style={{
                          width: `${(Math.min(...tallas.map(anchoDe), 13) / maxDisponible) * 100}%`,
                        }}
                      />
                      <span
                        className="absolute top-1/2 left-1 -translate-y-1/2 truncate whitespace-nowrap py-0.5 leading-tight"
                        style={{
                          fontFamily: familiaAprox(fuente),
                          fontSize: `${Math.max(10, fuente.altoMm * 1.6)}px`,
                          color: hilo?.rgb ?? "var(--primary)",
                          width: `${Math.min(100, (ancho / maxDisponible) * 100)}%`,
                        }}
                      >
                        {muestra}
                      </span>
                    </div>
                    <ul className="mt-1 flex flex-wrap gap-1" data-testid={`medida-${n}`}>
                      {(tallas.length > 0 ? tallas : [null]).map((talla) => {
                        const disp = anchoDe(talla);
                        const cabe = ancho <= disp;
                        return (
                          <li
                            key={talla ?? "-"}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              cabe
                                ? "bg-success/15 text-success"
                                : "bg-destructive/15 text-destructive"
                            }`}
                          >
                            {talla ? `${talla}: ` : ""}
                            {cabe
                              ? `Cabe ✓ ${ancho.toFixed(1)} de ${disp.toFixed(1)} cm`
                              : `No cabe: mide ${ancho.toFixed(1)} cm, caben ${disp.toFixed(1)}`}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* NV-11 · EL LÍMITE DEL ERP PARA ESTA LETRA EN ESTA POSICIÓN
                 * (pvcatLetrasDetalle: letra × ancho exacto × may/min). Es guía:
                 * en el ERP esa tabla ya no decide (su validación está comentada
                 * en Usp_ObtieneCaracteresTextosPrendas); decide la medida de
                 * arriba. Avisa al pasarse, no bloquea. Sin fila, no se enseña. */}
                {fuente &&
                  (() => {
                    const angosta = anchosDeLaPartida.length > 1 ? " en la talla más angosta" : "";
                    const donde = `con esta letra en esta posición${angosta}`;
                    const escrito = !(i === 0 && porPieza) && linea.trim() !== "";
                    if (escrito) {
                      const tope = menorTope(
                        anchosDeLaPartida.map((a) => caracteresMaxDelErp(fuente.cve, a, linea)),
                      );
                      if (tope == null) return null;
                      const largo = linea.trim().length;
                      const pasa = largo > tope;
                      return (
                        <p
                          role={pasa ? "status" : undefined}
                          data-testid={`limite-letra-${n}`}
                          data-tope={tope}
                          data-pasa={pasa ? "si" : "no"}
                          className={`tc-limite mt-1 text-[11px] leading-snug tabular-nums ${
                            pasa ? "font-semibold text-warning-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {pasa
                            ? `Llevas ${largo} caracteres: la guía del ERP es hasta ${tope} ${donde}. Manda la medida de arriba.`
                            : `Guía del ERP: hasta ${tope} caracteres ${donde} · llevas ${largo}`}
                        </p>
                      );
                    }
                    const may = menorTope(
                      anchosDeLaPartida.map(
                        (a) => limitesDeCaracteresDelErp(fuente.cve, a).mayusculas,
                      ),
                    );
                    const min = menorTope(
                      anchosDeLaPartida.map(
                        (a) => limitesDeCaracteresDelErp(fuente.cve, a).minusculas,
                      ),
                    );
                    if (may == null && min == null) return null;
                    const pasan =
                      i === 0 && porPieza
                        ? filasLista.filter((f) => {
                            const nom = (f.textos[0] ?? "").trim();
                            const tope = caracteresMaxDelErp(fuente.cve, anchoDe(f.talla), nom);
                            return nom !== "" && tope != null && nom.length > tope;
                          }).length
                        : 0;
                    return (
                      <p
                        role={pasan > 0 ? "status" : undefined}
                        data-testid={`limite-letra-${n}`}
                        data-tope-mayusculas={may ?? ""}
                        data-tope-minusculas={min ?? ""}
                        data-pasa={pasan > 0 ? "si" : "no"}
                        className={`tc-limite mt-1 text-[11px] leading-snug tabular-nums ${
                          pasan > 0
                            ? "font-semibold text-warning-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        Guía del ERP: hasta{" "}
                        {may != null && min != null && may !== min
                          ? `${may} caracteres en MAYÚSCULAS o ${min} con minúsculas`
                          : may != null
                            ? `${may} caracteres`
                            : `${min} caracteres (con minúsculas)`}{" "}
                        {donde}
                        {pasan > 0 &&
                          ` · ${pasan} ${pasan === 1 ? "pieza la pasa" : "piezas la pasan"}: manda la medida de cada una`}
                      </p>
                    );
                  })()}

                {fallosR.length > 0 && (
                  <ul className="mt-1.5 space-y-1">
                    {fallosR.map((f) => (
                      <li
                        key={f.mensaje}
                        role="alert"
                        className="text-[12px] leading-snug font-semibold text-destructive"
                      >
                        {f.mensaje}
                        {f.correccion && (
                          <button
                            type="button"
                            data-testid={`corregir-initcap-${n}`}
                            onClick={() => {
                              const nuevas = [...lineas];
                              nuevas[i] = corregirInitCap(linea);
                              escribe(nuevas);
                            }}
                            className="press tc-tap ml-2 inline-flex min-h-9 items-center gap-1 rounded-lg border border-primary bg-brand-50 px-2 text-[12px] font-bold text-primary"
                          >
                            <Wand2 className="size-3.5" /> Corregir a Mayúscula Inicial
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}

          {!claveT && lineas.length < MAX_RENGLONES_TEXTO && (
            <button
              type="button"
              data-testid="agregar-renglon"
              onClick={() => escribe([...lineas, ""])}
              className="press tc-tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-dashed border-primary px-3 text-sm font-bold text-primary"
            >
              <Plus className="size-4" /> Agregar renglón ({NOMBRE_DEL_RENGLON[lineas.length]})
            </button>
          )}

          {/* ── El cobro (LG006A / LG007A; texto 3 sin artículo en el ERP) ──── */}
          {usadosEnLaPrenda != null && (
            <p
              role="status"
              data-testid="renglones-de-la-prenda"
              data-usados={usadosEnLaPrenda}
              className={`rounded-xl border px-3 py-2 text-[13px] font-semibold ${
                usadosEnLaPrenda >= MAX_RENGLONES_POR_PRENDA
                  ? "border-warning bg-warning/10 text-warning-foreground"
                  : "border-border bg-muted text-foreground"
              }`}
            >
              {usadosEnLaPrenda} de {MAX_RENGLONES_POR_PRENDA} renglones en esta prenda
              {usadosEnLaPrenda >= MAX_RENGLONES_POR_PRENDA
                ? " · ya no cabe otro texto"
                : ` · cabe ${MAX_RENGLONES_POR_PRENDA - usadosEnLaPrenda} más`}
            </p>
          )}

          {claveT && (
            <section
              className="rounded-2xl border border-border bg-card p-3"
              data-testid="cobro-texto"
            >
              <p
                className="flex flex-wrap items-baseline gap-x-2 text-sm"
                data-testid="cobro-clave"
                data-clave={claveT}
                data-ruta={asignacion?.ruta ?? ""}
              >
                <span className="font-semibold text-foreground">Texto bordado</span>
                <span className="font-mono text-xs text-muted-foreground">{claveT}</span>
                {asignacion && (
                  <span className="text-muted-foreground">textos «{asignacion.ruta}»</span>
                )}
                <span className="font-bold tabular-nums text-foreground">
                  {precioClave != null ? formatoMXN(precioClave) : "sin precio en esta lista"}
                </span>
                {precioClave != null && (
                  <span className="text-muted-foreground">
                    por pieza × {totalPiezas} = {formatoMXN(precioClave * totalPiezas)}
                  </span>
                )}
              </p>
            </section>
          )}

          {!claveT && cobro.partidas.length > 0 && (
            <section
              className="rounded-2xl border border-border bg-card p-3"
              data-testid="cobro-texto"
            >
              {cobro.partidas.map((p) => (
                <p key={p.codigoTexto} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-semibold text-foreground">Texto bordado</span>
                  {p.sku ? (
                    <>
                      <span className="font-mono text-xs text-muted-foreground">{p.sku}</span>
                      <span className="font-bold tabular-nums text-foreground">
                        {p.precioUnitario != null ? formatoMXN(p.precioUnitario) : "sin precio"}
                      </span>
                      <span className="text-muted-foreground">
                        por pieza × {p.cantidad}
                        {p.importe != null && ` = ${formatoMXN(p.importe)}`}
                      </span>
                    </>
                  ) : (
                    <span className="text-warning-foreground" data-testid="hueco-texto-3">
                      Texto 3: sin precio en el ERP
                    </span>
                  )}
                </p>
              ))}
              {cobro.partidas.some((p) => p.motivoSinPrecio) && (
                <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
                  {cobro.partidas.find((p) => p.motivoSinPrecio)?.motivoSinPrecio}
                </p>
              )}
            </section>
          )}

          {avisos.length > 0 && (
            <ul className="space-y-0.5">
              {avisos.map((a) => (
                <li key={a} className="text-[11px] leading-snug text-warning-foreground">
                  {a}
                </li>
              ))}
            </ul>
          )}
          {conLogo && (
            <section
              data-testid="texto-respecto-al-logo"
              /* Con la prenda tocable, el arrastre manda; esto queda sólo como
               * respaldo para lector de pantalla y teclado (no visible). */
              className={
                zonas && lugar
                  ? "sr-only"
                  : "tc-renglon rounded-2xl border border-border bg-card p-3"
              }
            >
              <p className="text-[13px] font-bold text-foreground">
                ¿Dónde va respecto al logotipo?
              </p>
              <div className="mt-2 flex gap-2" role="group" aria-label="Lado del texto">
                {(["arriba", "abajo"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    data-testid={`texto-lado-${l}`}
                    aria-pressed={t.lado === l}
                    onClick={() => onCambiar({ ...t, lado: l, separacionCm: sepVista })}
                    className="press tc-tap min-h-11 flex-1 rounded-xl border border-border bg-background px-3 text-[13px] font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                  >
                    {l === "arriba" ? "Arriba" : "Abajo"}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[12px] font-semibold text-muted-foreground">Separación</span>
                <button
                  type="button"
                  aria-label="Menos separación"
                  data-testid="texto-separacion-menos"
                  disabled={sepVista <= SEPARACION_MIN_CM}
                  onClick={() =>
                    onCambiar({
                      ...t,
                      separacionCm: separacionValida(sepVista - SEPARACION_PASO_CM),
                    })
                  }
                  className="press tc-tap grid size-11 place-items-center rounded-xl border border-border bg-background disabled:opacity-40"
                >
                  <Minus className="size-4" />
                </button>
                <span
                  data-testid="texto-separacion"
                  className="min-w-16 text-center text-[15px] font-bold tabular-nums text-foreground"
                >
                  {cmLegible(sepVista)}
                </span>
                <button
                  type="button"
                  aria-label="Más separación"
                  data-testid="texto-separacion-mas"
                  disabled={sepVista >= SEPARACION_MAX_CM}
                  onClick={() =>
                    onCambiar({
                      ...t,
                      separacionCm: separacionValida(sepVista + SEPARACION_PASO_CM),
                    })
                  }
                  className="press tc-tap grid size-11 place-items-center rounded-xl border border-border bg-background disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              {!t.lado && (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Sin elegir: se acomoda como dice la posición del ERP. Va a Bordados como
                  observación.
                </p>
              )}
            </section>
          )}
          <p
            data-testid="texto-fallos"
            data-fallos={fallos.length}
            className={`text-xs font-semibold ${fallos.length ? "text-destructive" : "text-success"}`}
          >
            {fallos.length === 0
              ? "El NT acepta este texto."
              : `Corrige ${fallos.length} ${fallos.length === 1 ? "cosa" : "cosas"} para continuar${
                  soloC1 ? " (marcado en rojo arriba)." : `: ${fallos[0]}`
                }`}
          </p>

          {quitando != null && (
            <ConfirmarAccion
              titulo={`¿Quitar el renglón ${quitando + 1} (${NOMBRE_DEL_RENGLON[quitando]})?`}
              detalle={`Se borra «${lineas[quitando]}».`}
              destruir="Quitar renglón"
              destruirTestId="confirmar-quitar-renglon"
              onCancelar={() => setQuitando(null)}
              onConfirmar={() => quitar(quitando)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
