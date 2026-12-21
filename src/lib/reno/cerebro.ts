import { nombreDeLogo } from "@/lib/logos-norte-url";
import { TEXTO_INICIAL } from "@/lib/bordado";
import { motivoClaveOcupada, ponerSinPisar, type ClaveOcupada } from "@/lib/bordados-sin-encimar";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { llaveDeOpenAI } from "@/lib/entorno-servidor";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import { PRENDAS, precioPrenda, rangoPrenda, type Lista } from "@/lib/catalogo-oficial";
import { buscarPrendas, extraer } from "@/lib/reno";
import { cmDeTamano, enMostrador, precioBordado } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { nombreDePosicion, posicionDeClave, posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { AVISO_SIN_POSICIONES } from "@/lib/posiciones-de-la-prenda";
import { principalDeLaFila } from "@/lib/posicion-principal";
import {
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import posicionesPorPrenda from "@/../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";

/* SÓLO POSICIONES DEL ERP (Diego, 2026-10-08): RENO propone y entiende las
 * posiciones reales de la prenda de la partida, no las cinco claves cortas de
 * `POSICIONES_PREVIA`. Sin catálogo de la prenda, no hay posición que ofrecer. */
const posicionesDeLaPartida = (modelo: string | undefined) =>
  modelo ? posicionesDelMapa(modelo) : [];
import { formatoMXN, listaValida } from "@/lib/precios";
import { calcularTotales, piezasDe, type Eleccion, type Opciones, type Partida } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { conPreciosOficiales, validarPedido } from "@/lib/reno/validacion";
import { HERRAMIENTAS, MAX_ITERACIONES } from "@/lib/reno/herramientas";
import {
  alarmaPorId,
  ejecutarLecturaRag,
  esHerramientaRag,
  type AlarmaParaReno,
} from "@/lib/reno/herramientas-rag";
import { AlarmasParaReno } from "@/lib/reno/entrada-rag";
import { SISTEMA } from "@/lib/reno/sistema";
import { cargosDeDigitalizacion, logoDelCargo } from "@/lib/digitalizacion";
import { explicarCargosDeDigitalizacion } from "@/lib/reno/situaciones";
import { cobrar, presupuestoAgotado, registrar } from "@/lib/reno/registro";

/* El cerebro de RENO · el modelo, del lado del servidor.
 *
 * Qué corre aquí y por qué: la llave del proveedor nunca sale del servidor, y
 * las herramientas de LECTURA se ejecutan aquí mismo contra los datos reales.
 * El modelo no recibe el catálogo ni los precios en el prompt —son 131 KB de
 * precios y 26 859 logotipos— sino la posibilidad de preguntar por ellos.
 *
 * Qué NO puede hacer el modelo, y no por prohibición sino por construcción:
 * las herramientas de escritura no se ejecutan aquí. Se devuelven al cliente
 * como acciones propuestas, y allá pasan por la política verde/ámbar del
 * chatbox (ejecutar con Deshacer, o pedir aprobación con eco exacto). Los seis
 * toques de evidencia, el confirmar del pedido, los precios y los datos de
 * terceros no existen como herramienta en ningún lado.
 *
 * Si no hay llave, no hay crédito o la red falla, devuelve modo "local" y el
 * chatbox sigue con el motor determinista de la tablet. Un mostrador no se
 * puede quedar sin asistente porque un proveedor tenga un mal día.
 */

const URL_OPENAI = "https://api.openai.com/v1/chat/completions";
const MODELO_DEFAULT = "gpt-5.5";
/** Tope de mensajes de historial que se manda: el mostrador conversa corto. */
const MAX_HISTORIAL = 14;

export type Mensaje = { rol: "cliente" | "reno"; texto: string };

export type Contexto = {
  /** Id de la conversación. Solo sirve para correlacionar las líneas de log de
   * una misma conversación: no identifica a nadie y muere con la sesión.
   * YA NO LLEVA EL PRESUPUESTO: lo manda el navegador, y una clave que el
   * navegador elige es una clave que el navegador rota (auditoría H2). El
   * presupuesto se cuenta por usuario autenticado o, sin él, por IP. */
  sesion: string;
  /** Nombre de pila nada más. Sin RFC, sin WhatsApp, sin datos de terceros. */
  nombre: string;
  registrado: boolean;
  sucursal: string;
  lista: string;
  paso: number;
  partidas: Partida[];
  opciones: Opciones;
  /** Lo que falta o hay que saber, del catálogo único de reglas
   *  (`alertasParaReno`, `src/lib/reglas/catalogo.ts`). Opcional. */
  alertas?: string[] | undefined;
  /** v45 · Clave del cliente atendido (sólo para `historial_del_cliente`).
   *  Nunca se registra ni se manda al proveedor del modelo. */
  clienteClave?: string | undefined;
  /** v45 · Las alarmas vivas del modelo único (`src/lib/alarmas`). */
  alarmas?: AlarmaParaReno[] | undefined;
};

/** Acción propuesta al cliente. Los tipos coinciden con los que el chatbox ya
 * sabe ejecutar bajo su política. */
export type AccionPropuesta =
  | { tipo: "opciones"; skus: string[] }
  | {
      tipo: "pedirLogo";
      posiciones: string[];
      consulta: string | null;
      tipoLogo: string | null;
      tamano: string | null;
    }
  | {
      tipo: "aplicar";
      logo: { clave: string; nombre: string; arte: 0 | 1 };
      posiciones: string[];
      tamano: "chico" | "mediano" | "grande";
      tipoLogo: string;
    }
  | {
      tipo: "aprobar";
      op: "quitarLogo" | "quitarPartida";
      partidaId: string;
      posiciones: string[];
      eco: string;
      etiquetaSi: string;
    }
  | { tipo: "cantidad"; partidaId: string; talla: string; cantidad: number }
  | { tipo: "duplicar"; partidaId: string | null }
  | { tipo: "irPrendas" }
  | { tipo: "irBordado" }
  | { tipo: "irCerrar" }
  | { tipo: "asesor"; motivo: string }
  /** v45 · «Ir a arreglarlo»: la tablet llama `irAAlarma` con la alarma de ese id. */
  | { tipo: "irAAlarma"; id: string };

export type Pensamiento =
  | { modo: "local"; razon: string }
  | {
      modo: "modelo";
      texto: string;
      acciones: AccionPropuesta[];
      modelo: string;
      tokens: { entrada: number; salida: number; cache: number };
      vueltas: number;
    };

/* ── Herramientas de lectura, ejecutadas aquí ─────────────────────────────── */

type Json = Record<string, unknown>;

/* Buscar con el MISMO motor que la tablet (@/lib/reno). Tenerlo duplicado
 * costo lo que se paga siempre por duplicar un criterio: el servidor no sabia
 * que "polo" es PT_PLAYERA ni que "blanca" es BLANCO, asi que a "polo blanca"
 * contestaba con la primera prenda que dijera POLO en la descripcion en vez de
 * la que de verdad corresponde. Un solo motor, un solo orden. */
function buscarProductos(a: Json, lista: Lista) {
  const consulta = String(a["consulta"] ?? "");
  const limite = Math.min(Number(a["limite"] ?? 3) || 3, 8);
  return buscarPrendas(extraer(consulta), lista, limite).map((p) => ({
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    material: p.material,
    manga: p.manga,
    vistasFotograficas: p.vistas,
    tallas: p.tallas.join(" "),
    desde: rangoPrenda(p.sku, lista)?.min ?? null,
  }));
}

function verProducto(a: Json, lista: Lista) {
  const modelo = String(a["modelo"] ?? "");
  const p = PRENDAS.find((x) => x.sku === modelo);
  if (!p) return { error: "Ese modelo no está en el catálogo. Búscalo con buscar_productos." };
  return {
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    material: p.material,
    manga: p.manga,
    vistasFotograficas: p.vistas,
    tallas: p.tallas
      .map((talla) => ({ talla, precio: precioPrenda(p.sku, talla, lista) }))
      .filter((x) => x.precio != null),
  };
}

async function buscarLogo(a: Json, ctx: Contexto) {
  const m = await import("@/server/logotipos/sugerencias.server");
  const consulta = String(a["consulta"] ?? "").trim();
  const soloSuyos = a["soloDelCliente"] === true || consulta.length < 2;
  /* NO SE PREGUNTA SI EL CLIENTE VENÍA DE LA BASE. RENO buscaba los logotipos
   * propios solo para el cliente registrado y al resto le contestaba "no tiene
   * logotipos propios", que además de desigual era falso: el mismo nombre sí
   * los tenía. El emparejamiento es por nombre exacto y vale para todos.
   * Ver `logotiposANombreDe` en `@/server/logotipos/sugerencias.server`. */
  const filas = soloSuyos ? m.logotiposANombreDe(ctx.nombre, 8) : m.buscarLogos(consulta, 8);
  const { TOTAL_LOGOS } = await import("@/server/logotipos/indice.server");
  return {
    /* Solo clave y nombre. El dueño se devuelve nada más cuando es el propio
     * cliente que se está atendiendo: los datos de terceros no viajan. */
    logotipos: filas.map((f) => ({ clave: f[0], nombre: f[1], arteDisponible: f[3] === 1 })),
    total: TOTAL_LOGOS,
    aviso:
      soloSuyos && filas.length === 0
        ? `No hay logotipos a nombre de ${ctx.nombre || "este cliente"} en el índice.`
        : null,
  };
}

function resumenPedido(ctx: Contexto) {
  const lista = listaValida(ctx.lista);
  const t = calcularTotales(conPreciosOficiales(ctx.partidas), ctx.opciones, ctx.sucursal);
  return {
    paso: ctx.paso,
    lista,
    partidas: ctx.partidas.map((p) => ({
      partidaId: p.id,
      modelo: p.modelo,
      descripcion: p.descripcion,
      color: p.color,
      piezas: piezasDe(p),
      tallas: renglonesPorGrupo(p.renglones) // cada grupo de piezas, su renglón
        .filter((r) => r.cantidad > 0)
        .map((r) => ({
          talla: r.talla,
          cantidad: r.cantidad,
          precio: r.precio,
          manga: r.manga,
          recorte: r.recorte,
          bordados: Object.entries(r.elecciones)
            .filter(([, e]) => e.logo || e.texto.texto.trim())
            .map(([clave, e]) => {
              return {
                posicionClave: clave,
                posicion: enMostrador(nombreDePosicion(clave, p.modelo)),
                cm: cmDeTamano(posicionDeClave(clave, p.modelo), e.tamano),
                logo: e.logo,
                logoNombre: e.logoNombre,
                texto: e.texto.texto,
                tipo: e.tipo,
                tamano: escalonCobrado(e),
                precioUnitario: precioBordado(e.tipo, escalonCobrado(e), lista),
              };
            }),
        })),
    })),
    totales: t,
    /* v40 · LOS CARGOS DE DIGITALIZACIÓN, con el motivo del motor: así RENO
     * contesta «¿por qué me cobran digitalización?» con lo mismo que enseña
     * el cierre y no con una regla dicha de memoria. Monto SIN IVA. */
    digitalizaciones: (() => {
      const cargos = cargosDeDigitalizacion(conPreciosOficiales(ctx.partidas), lista);
      return {
        explicacion: explicarCargosDeDigitalizacion(cargos),
        cargos: cargos.map((c) => ({
          regla: c.regla,
          logotipo: logoDelCargo(c).clave ?? "arte nuevo del cliente (clave pendiente)",
          tecnica: c.tecnica,
          tamano: c.tamano,
          motivo: c.motivo,
          estado: c.estado,
          montoSinIva: c.monto,
          lugares: c.prendas,
        })),
      };
    })(),
    posicionesDisponibles: ctx.partidas.map((p) => {
      const filas = posicionesDeLaPartida(p.modelo);
      return {
        partidaId: p.id,
        posiciones: filas.map((f) => ({
          clave: f.clave,
          nombre: enMostrador(f.nombre),
          maxCm: f.maxCm,
        })),
        ...(filas.length === 0 ? { aviso: AVISO_SIN_POSICIONES } : {}),
      };
    }),
  };
}

function cotizarEscenarios(a: Json, ctx: Contexto) {
  const crudos = Array.isArray(a["escenarios"]) ? (a["escenarios"] as Json[]) : [];
  const escenarios =
    crudos.length > 0 ? crudos.slice(0, 12) : [{ etiqueta: "el pedido", partidas: ctx.partidas }];
  return {
    cotizaciones: escenarios.map((e, i) => {
      const partidas = Array.isArray(e["partidas"]) ? (e["partidas"] as Partida[]) : ctx.partidas;
      const limpias = conPreciosOficiales(partidas);
      const t = calcularTotales(limpias, ctx.opciones, ctx.sucursal);
      return {
        etiqueta: String(e["etiqueta"] ?? `escenario ${i + 1}`),
        subtotal: t.subtotal,
        iva: t.iva,
        tasaIva: t.tasaIva,
        total: t.total,
        enPalabras: `${t.prendas} piezas, total ${formatoMXN(t.total)} con IVA`,
        fallas: validarPedido(limpias, ctx.opciones),
      };
    }),
    aviso: "Cotizar no cambia el pedido ni consume folio.",
  };
}

/* ── Traducción de tool_calls de escritura a acciones del chatbox ─────────── */

/** Nombre o clave → la clave REAL del ERP en las filas de esa prenda;
 *  `null` si la prenda no la tiene. */
const clavePos = (
  nombreOClave: string,
  filas: ReturnType<typeof posicionesDeLaPartida>,
  sku?: string | null,
): string | null => {
  const t = nombreOClave.toLowerCase();
  const nombresDe = (f: (typeof filas)[number]) => [f.nombre, enMostrador(f.nombre)];
  /* Una clave exacta se respeta (se escogió a propósito). Una ZONA nombrada
   * («en el pecho derecho») cae en su PRINCIPAL, la misma que al arrastrar
   * (v44, C35 · R3; `lib/posicion-principal.ts`). */
  const exacta = filas.find((f) => f.claves.includes(nombreOClave));
  if (exacta) return nombreOClave;
  const fila =
    filas.find((f) => nombresDe(f).some((n) => n.toLowerCase() === t)) ??
    filas.find((f) => nombresDe(f).some((n) => t.includes(n.toLowerCase().split(" ")[0] ?? "")));
  return fila ? principalDeFila(fila, sku) : null;
};
/** La principal de una fila para RENO y la voz (marcas `EnListado` del ERP y
 *  uso real de la prenda); sin SKU, la clave de la fila como antes. */
const principalDeFila = (
  fila: ReturnType<typeof posicionesDeLaPartida>[number],
  sku?: string | null,
): string | null =>
  sku
    ? (principalDeLaFila(
        fila,
        sku,
        marcasPrincipalesDeLaPrenda(posicionesPorPrenda as unknown as PosicionesPorPrenda, sku),
        usosDePosicionEnLaPrenda(sku).usos,
      ) ?? null)
    : fila.clave;

function aAccion(nombre: string, a: Json, ctx: Contexto): AccionPropuesta | null {
  const partidaId = String(a["partidaId"] ?? ctx.partidas[ctx.partidas.length - 1]?.id ?? "");
  const partida = ctx.partidas.find((p) => p.id === partidaId);
  const filas = posicionesDeLaPartida(partida?.modelo);
  const posiciones = (Array.isArray(a["posiciones"]) ? (a["posiciones"] as unknown[]) : [])
    .map((x) => clavePos(String(x), filas, partida?.modelo))
    .filter((c): c is string => c != null);

  switch (nombre) {
    case "editar_bordado": {
      const clave = String(a["logo"] ?? "");
      if (!clave) {
        return {
          tipo: "pedirLogo",
          posiciones,
          consulta: null,
          tipoLogo: String(a["tipo"] ?? "") || null,
          tamano: String(a["tamano"] ?? "") || null,
        };
      }
      const tam = String(a["tamano"] ?? "chico");
      return {
        tipo: "aplicar",
        logo: { clave, nombre: nombreDeLogo(clave, String(a["logoNombre"] ?? "")), arte: 1 },
        /* Sin posición dicha: la primera real de la prenda; sin catálogo, ninguna. */
        posiciones:
          posiciones.length > 0
            ? posiciones
            : filas
                .slice(0, 1)
                .map((f) => principalDeFila(f, partida?.modelo))
                .filter((c): c is string => c != null),
        tamano: tam === "grande" ? "grande" : tam === "mediano" ? "mediano" : "chico",
        tipoLogo: String(a["tipo"] ?? "Bordado") || "Bordado",
      };
    }
    case "quitar_logo": {
      if (!partida || posiciones.length === 0) return null;
      const nombres = posiciones
        .map((c) => enMostrador(nombreDePosicion(c, partida.modelo)).toLowerCase())
        .join(", ");
      return {
        tipo: "aprobar",
        op: "quitarLogo",
        partidaId,
        posiciones,
        eco: `Quitar el bordado de ${nombres} en ${partida.descripcion.toLowerCase()}`,
        etiquetaSi: "Quitar logotipo",
      };
    }
    case "quitar_partida": {
      if (!partida) return null;
      return {
        tipo: "aprobar",
        op: "quitarPartida",
        partidaId,
        posiciones: [],
        eco: `Quitar ${partida.descripcion.toLowerCase()}, ${piezasDe(partida)} piezas, del pedido`,
        etiquetaSi: "Quitar prenda",
      };
    }
    case "editar_partida": {
      const talla = String(a["talla"] ?? "");
      const cantidad = Number(a["cantidad"]);
      if (!partida || !talla || !Number.isFinite(cantidad)) return null;
      return { tipo: "cantidad", partidaId, talla, cantidad: Math.max(0, Math.min(99, cantidad)) };
    }
    case "duplicar_pedido":
      return { tipo: "duplicar", partidaId: a["partidaId"] ? partidaId : null };
    case "navegar": {
      const paso = String(a["paso"] ?? "");
      if (paso === "prendas") return { tipo: "irPrendas" };
      if (paso === "bordado") return { tipo: "irBordado" };
      if (paso === "cerrar") return { tipo: "irCerrar" };
      return null;
    }
    case "llamar_asesor":
      return { tipo: "asesor", motivo: String(a["motivo"] ?? "sin motivo") };
    case "ir_a_alarma": {
      const alarma = alarmaPorId(ctx, String(a["id"] ?? ""));
      return alarma ? { tipo: "irAAlarma", id: alarma.id } : null;
    }
    default:
      return null;
  }
}

/** C47 · las posiciones que un «aplicar» de RENO pisaría (ocupadas por OTRO
 *  bordado en algún renglón con piezas). Vacío = se puede aplicar. */
export function posicionesOcupadasPorReno(
  partidas: readonly Partida[],
  a: AccionPropuesta,
): ClaveOcupada[] {
  if (a.tipo !== "aplicar") return [];
  const parche = parcheDeAplicar(a);
  const out = new Map<string, ClaveOcupada>();
  for (const p of partidas)
    for (const r of p.renglones)
      if (r.cantidad > 0)
        for (const c of ponerSinPisar(r.elecciones, parche).conflictos) out.set(c.clave, c);
  return [...out.values()];
}

function parcheDeAplicar(a: Extract<AccionPropuesta, { tipo: "aplicar" }>): Record<string, Eleccion> {
  return Object.fromEntries(
    a.posiciones.map((clave) => [
      clave,
      {
        modo: "imagen" as const,
        logo: a.logo.clave,
        logoNombre: a.logo.nombre,
        arteDelCliente: false,
        tamano: a.tamano,
        tipo: a.tipoLogo,
        texto: TEXTO_INICIAL,
        generado: false,
      },
    ]),
  );
}

/* Aplica una accion verde a una copia del pedido, para que las lecturas del
 * mismo turno vean lo que la tablet va a ejecutar. Nunca toca el estado real:
 * eso pasa en el cliente, con su respaldo y su Deshacer. */
function proyectar(partidas: Partida[], a: AccionPropuesta): Partida[] {
  if (a.tipo === "cantidad") {
    return partidas.map((p) =>
      p.id !== a.partidaId
        ? p
        : {
            ...p,
            renglones: p.renglones.map((r) =>
              r.talla === a.talla ? { ...r, cantidad: a.cantidad } : r,
            ),
          },
    );
  }
  if (a.tipo === "aplicar") {
    return partidas.map((p) => {
      const objetivo = p.renglones.find((r) => r.cantidad > 0);
      if (!objetivo) return p;
      const parche = Object.fromEntries(
        a.posiciones.map((clave) => [
          clave,
          {
            modo: "imagen" as const,
            logo: a.logo.clave,
            logoNombre: a.logo.nombre,
            arteDelCliente: false,
            tamano: a.tamano,
            tipo: a.tipoLogo,
            texto: TEXTO_INICIAL,
            generado: false,
          },
        ]),
      );
      return {
        ...p,
        renglones: p.renglones.map((r) =>
          /* C47: nunca encima de una clave ocupada. */
          r.cantidad > 0 ? { ...r, elecciones: ponerSinPisar(r.elecciones, parche).elecciones } : r,
        ),
      };
    });
  }
  if (a.tipo === "duplicar") {
    const copias = (a.partidaId ? partidas.filter((p) => p.id === a.partidaId) : partidas).map(
      (p, i) => ({ ...p, id: `${p.id}-copia${i}`, renglones: p.renglones.map((r) => ({ ...r })) }),
    );
    return [...partidas, ...copias];
  }
  return partidas;
}

/* ── El turno ─────────────────────────────────────────────────────────────── */

const LECTURAS = new Set([
  "buscar_productos",
  "ver_producto",
  "buscar_logo",
  "resumen_pedido",
  "cotizar",
]);

type ToolCall = { id: string; function: { name: string; arguments: string } };

export type Peticion = { mensajes: Mensaje[]; contexto: Contexto };

/* El turno, como funcion pura de su entrada. Se exporta aparte del server
 * function para poder probarlo de verdad contra el modelo desde un script
 * (evals/reno/vivo.ts) sin levantar el navegador.
 *
 * `presupuesto` es la clave con la que se cobra. Desde `pensar` es SIEMPRE
 * `context.actor` del servidor (usuario verificado o IP); el valor por
 * omisión solo existe para el script de pruebas, que no pasa por HTTP. */
export async function turno(
  data: Peticion,
  presupuesto: string = `script:${data.contexto.sesion}`,
): Promise<Pensamiento> {
  {
    const arranque = Date.now();
    const openai = llaveDeOpenAI();
    if (!openai) return { modo: "local", razon: "sin llave configurada" };
    const llave = openai.llave;

    /* Un chat sin tope es una factura sin tope. Al agotarse no se corta en
     * seco: contesta el motor local, que sigue atendiendo igual. */
    const agotado = presupuestoAgotado(presupuesto);
    if (agotado) return { modo: "local", razon: agotado };

    const modelo = openai.modelo ?? MODELO_DEFAULT;
    const ctx = data.contexto;
    const lista = listaValida(ctx.lista);

    /* El pedido entero viaja en la situación, no detrás de una herramienta.
     * Cada vuelta de herramienta cuesta un viaje completo al proveedor —entre
     * uno y dos segundos— y el pedido de mostrador cabe en unas líneas. Con
     * esto, la mayoría de los turnos se contestan en UNA vuelta. */
    const detalle = ctx.partidas
      .map((p) => {
        const renglones = renglonesPorGrupo(p.renglones) // cada grupo de piezas
          .filter((r) => r.cantidad > 0)
          .map((r) => {
            const bordados = Object.entries(r.elecciones)
              .filter(([, e]) => e.logo || e.texto.texto.trim())
              .map(([c, e]) => {
                return `${e.texto.texto || nombreDeLogo(e.logo, e.logoNombre)} en ${enMostrador(nombreDePosicion(c, p.modelo))} (clave ${c}, ${e.tipo} ${e.tamano})`;
              });
            return `    ${r.cantidad} talla ${r.talla} a ${formatoMXN(r.precio)}${r.recorte ? " (manga recortada)" : ""}${bordados.length > 0 ? `; bordados: ${bordados.join(" + ")}` : "; sin bordado"}`;
          })
          .join("\n");
        return `  partidaId ${p.id} · ${p.descripcion}${p.color ? ` ${p.color}` : ""} · ${piezasDe(p)} piezas\n${renglones}`;
      })
      .join("\n");

    const posiciones = ctx.partidas
      .map((p) => {
        const filas = posicionesDeLaPartida(p.modelo);
        if (filas.length === 0) return `  partidaId ${p.id} · ${AVISO_SIN_POSICIONES}`;
        return filas
          .map(
            (x) =>
              `  partidaId ${p.id} · ${x.clave} · ${enMostrador(x.nombre)}${x.maxCm != null ? ` · hasta ${x.maxCm} cm` : " · medida pendiente"}`,
          )
          .join("\n");
      })
      .join("\n");

    const situacion = [
      /* Se le dice a RENO si el cliente viene de la base porque de eso depende
       * el CRÉDITO —hace falta línea autorizada—, no los logotipos: esos se
       * buscan igual para todos. */
      `Cliente: ${ctx.nombre || "sin identificar"}${ctx.registrado ? " (viene de la base del ERP)" : " (alta nueva)"}.`,
      `Sucursal ${ctx.sucursal}. Lista de precios ${lista}.`,
      `Pantalla actual: ${["inicio", "datos del cliente", "prendas", "personalizar logotipo", "cerrar"][ctx.paso + 1] ?? "prendas"}.`,
      "",
      "PEDIDO AHORA MISMO",
      ctx.partidas.length > 0 ? detalle : "  Vacío: todavía no hay nada capturado.",
      "",
      "POSICIONES DE BORDADO (clave · nombre · máximo real)",
      posiciones,
      "",
      "LO QUE FALTA O HAY QUE SABER (reglas del pedido; guía al cliente para resolverlo, una a la vez)",
      ctx.alertas?.length ? ctx.alertas.map((a) => `  ${a}`).join("\n") : "  Nada pendiente.",
      ctx.alarmas?.length
        ? `  ${ctx.alarmas.length} alarma(s) activa(s): léelas con alarmas_activas antes de explicar por qué algo no avanza.`
        : "",
      "",
      "Lo que acabas de leer YA ES el pedido: no llames resumen_pedido para saber qué lleva ni qué ids usar. Llama resumen_pedido o cotizar solo cuando necesites un monto. Cada herramienta que no necesitas le cuesta segundos de espera a alguien parado frente al mostrador.",
    ].join("\n");

    const mensajes: Json[] = [
      { role: "system", content: SISTEMA },
      { role: "system", content: `SITUACIÓN AHORA MISMO\n${situacion}` },
      ...data.mensajes.slice(-MAX_HISTORIAL).map((m) => ({
        role: m.rol === "cliente" ? "user" : "assistant",
        content: m.texto,
      })),
    ];

    const tools = HERRAMIENTAS.map((h) => ({
      type: "function",
      function: {
        name: h.nombre,
        description: h.descripcion,
        parameters: h.esquema,
      },
    }));

    /* Proyección del pedido dentro del turno.
     *
     * Un cambio verde lo ejecuta la tablet en el instante en que llega la
     * respuesta, así que para el resto de ESTE turno ya es un hecho. Sin
     * proyectarlo, el modelo pedía el resumen después de cambiar una cantidad,
     * veía el número viejo y contestaba cosas como "te lo actualizo en cuanto
     * la tablet confirme": verdadero en lo técnico y confuso en el mostrador.
     * Los cambios ámbar NO se proyectan: están esperando aprobación y darlos
     * por hechos sería mentir. */
    let proyeccion: Partida[] = ctx.partidas;
    const ctxAhora = (): Contexto => ({ ...ctx, partidas: proyeccion });

    let entrada = 0;
    let salida = 0;
    let cache = 0;
    let ttft = 0;
    const usadas: Array<{ nombre: string; ok: boolean }> = [];
    const acciones: AccionPropuesta[] = [];

    for (let vuelta = 1; vuelta <= MAX_ITERACIONES; vuelta++) {
      let r: Response;
      try {
        r = await fetch(URL_OPENAI, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${llave}` },
          body: JSON.stringify({
            model: modelo,
            messages: mensajes,
            tools,
            tool_choice: "auto",
            // Una sola escritura con efecto por turno; las lecturas van sueltas.
            parallel_tool_calls: false,
            /* Holgado a proposito: los modelos de la familia 5 gastan tokens
             * razonando antes de escribir, y con el tope apretado la respuesta
             * llegaba vacia. */
            /* Tres líneas de respuesta no necesitan más, y un tope corto es
             * menos tiempo generando. Con function tools no hay tokens de
             * razonamiento, así que no hay que reservarlos. */
            max_completion_tokens: 800,
          }),
          /* Sin tope, un proveedor colgado dejaba la función esperando hasta
           * el límite de la plataforma; así cae al modo local con su motivo. */
          signal: AbortSignal.timeout(30_000),
        });
      } catch (e) {
        // El motivo se conserva: un "sin red" a secas no dice si fue DNS, un
        // timeout o un cuerpo mal formado.
        return { modo: "local", razon: `sin red hacia el proveedor: ${String(e)}` };
      }

      if (!r.ok) {
        const cuerpo = (await r.json().catch(() => null)) as {
          error?: { code?: string; message?: string };
        } | null;
        return {
          modo: "local",
          razon: cuerpo?.error?.code ?? cuerpo?.error?.message ?? `HTTP ${r.status}`,
        };
      }

      if (ttft === 0) ttft = Date.now() - arranque;
      const d = (await r.json()) as {
        choices: Array<{ message: { content: string | null; tool_calls?: ToolCall[] } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          prompt_tokens_details?: { cached_tokens?: number };
        };
      };
      entrada += d.usage?.prompt_tokens ?? 0;
      salida += d.usage?.completion_tokens ?? 0;
      cache += d.usage?.prompt_tokens_details?.cached_tokens ?? 0;

      const msg = d.choices[0]?.message;
      if (!msg) return { modo: "local", razon: "respuesta vacía del proveedor" };

      const llamadas = msg.tool_calls ?? [];
      if (llamadas.length === 0) {
        const texto = (msg.content ?? "").trim();
        // Sin texto y sin herramientas no hay respuesta: mejor el motor local
        // que una burbuja vacia.
        if (!texto) return { modo: "local", razon: "el modelo no devolvio texto" };
        /* Una sola tarjeta de opciones por turno: si el modelo buscó dos veces
         * para comparar, lo que se le muestra al cliente es el resultado final,
         * no dos rejas de tarjetas encimadas. */
        const primeraOpciones = acciones.findIndex((x) => x.tipo === "opciones");
        const ultimaOpciones = acciones.map((x) => x.tipo).lastIndexOf("opciones");
        const limpias =
          primeraOpciones === ultimaOpciones
            ? acciones
            : acciones.filter((x, i) => x.tipo !== "opciones" || i === ultimaOpciones);
        cobrar(presupuesto, entrada + salida);
        registrar({
          sesion: ctx.sesion,
          modo: "modelo",
          modelo,
          ttftMs: ttft,
          duracionMs: Date.now() - arranque,
          vueltas: vuelta,
          tokensEntrada: entrada,
          tokensSalida: salida,
          tokensCache: cache,
          herramientas: usadas,
          acciones: limpias.map((x) => x.tipo),
          paso: ctx.paso,
        });
        return {
          modo: "modelo",
          texto,
          acciones: limpias,
          modelo,
          tokens: { entrada, salida, cache },
          vueltas: vuelta,
        };
      }

      mensajes.push(msg as unknown as Json);

      for (const c of llamadas) {
        let args: Json = {};
        try {
          args = JSON.parse(c.function.arguments || "{}") as Json;
        } catch {
          args = {};
        }
        let resultado: unknown;

        if (esHerramientaRag(c.function.name)) {
          /* v45 · RAG agéntico: conocimiento citado, ERP en vivo y alarmas. */
          const { dependenciasRag } = await import("@/server/reno/dependencias.server");
          resultado = await ejecutarLecturaRag(
            c.function.name,
            args,
            ctxAhora(),
            dependenciasRag(),
          );
        } else if (LECTURAS.has(c.function.name)) {
          switch (c.function.name) {
            case "buscar_productos": {
              const encontradas = buscarProductos(args, lista);
              resultado = { prendas: encontradas };
              if (encontradas.length > 0) {
                acciones.push({ tipo: "opciones", skus: encontradas.map((x) => x.modelo) });
              }
              break;
            }
            case "ver_producto":
              resultado = verProducto(args, lista);
              break;
            case "buscar_logo":
              resultado = await buscarLogo(args, ctxAhora());
              break;
            case "resumen_pedido":
              resultado = resumenPedido(ctxAhora());
              break;
            case "cotizar":
              resultado = cotizarEscenarios(args, ctxAhora());
              break;
            default:
              resultado = { error: "herramienta desconocida" };
          }
        } else {
          /* Escritura: no se ejecuta aquí. Se propone al chatbox, que la pasa
           * por la política verde/ámbar. Al modelo se le confirma que quedó
           * planteada para que no la repita en la siguiente vuelta. */
          const propuesta = aAccion(c.function.name, args, ctxAhora());
          /* C47 · una posición, un bordado: RENO no escribe sobre una clave
           * ocupada; contesta que está ocupada y ofrece reemplazar. */
          const ocupadas = propuesta ? posicionesOcupadasPorReno(proyeccion, propuesta) : [];
          const accion = ocupadas.length ? null : propuesta;
          if (ocupadas.length) {
            resultado = {
              is_error: true,
              error: `${ocupadas.map(motivoClaveOcupada).join(" ")} NO lo pongas encima: dile al cliente que esa posición ya está ocupada y pregúntale si quiere reemplazarlo (primero quitar_logo de esa posición, con su aprobación) o ponerlo en otra posición.`,
            };
          } else if (accion) {
            acciones.push(accion);
            proyeccion = proyectar(proyeccion, accion);
          }
          if (!ocupadas.length) resultado = accion
            ? accion.tipo === "aprobar"
              ? {
                  planteado: true,
                  esperandoAprobacion: true,
                  nota: "La tarjeta de aprobación ya está en pantalla. NO lo cuentes como hecho: dilo como que falta que el cliente confirme.",
                }
              : {
                  aplicado: true,
                  nota: "Ya quedó en el pedido y el cliente tiene Deshacer. Las lecturas de este mismo turno ya lo reflejan: pide resumen_pedido o cotizar si necesitas el total nuevo.",
                }
            : {
                is_error: true,
                error:
                  "No pude identificar el objetivo. Usa resumen_pedido para ver los ids de partida y las posiciones, y vuelve a intentarlo.",
              };
        }

        const salioMal =
          typeof resultado === "object" &&
          resultado !== null &&
          ("is_error" in resultado || "error" in resultado);
        usadas.push({ nombre: c.function.name, ok: !salioMal });

        mensajes.push({
          role: "tool",
          tool_call_id: c.id,
          content: JSON.stringify(resultado),
        });
      }
    }

    return { modo: "local", razon: "se agotaron las vueltas de herramientas" };
  }
}

/* ── La entrada, con topes ─────────────────────────────────────────────────
 *
 * El historial que se usa son los últimos MAX_HISTORIAL (14); se aceptan 30
 * para no romper una conversación larga, y ni uno más. Cada texto ≤ 4 000
 * caracteres. `partidas` y `opciones` son del motor de dinero (`calculo.ts`)
 * y se validan de forma, no de contenido: el precio lo recalcula el servidor
 * (`conPreciosOficiales`) y nunca se cree el del navegador. Todo el contexto
 * junto no pasa de 256 KB. */
const MAX_MENSAJES = 30;
const MAX_TEXTO = 4_000;
const MAX_CONTEXTO = 256 * 1024;

const esObjeto = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);

const EntradaDePensar = z.object({
  mensajes: z
    .array(z.object({ rol: z.enum(["cliente", "reno"]), texto: z.string().max(MAX_TEXTO) }))
    .max(MAX_MENSAJES),
  contexto: z
    .object({
      sesion: z
        .string()
        .max(64)
        .regex(/^[A-Za-z0-9_-]*$/),
      nombre: z.string().max(120),
      registrado: z.boolean(),
      sucursal: z.string().max(16),
      lista: z.string().max(16),
      paso: z.number().int().min(0).max(10),
      partidas: z.array(z.custom<Partida>(esObjeto)).max(50),
      opciones: z.custom<Opciones>(esObjeto),
      alertas: z.array(z.string().max(400)).max(40).optional(),
      clienteClave: z.string().trim().max(40).optional(),
      alarmas: AlarmasParaReno.optional(),
    })
    .refine((c) => JSON.stringify(c).length <= MAX_CONTEXTO, "contexto demasiado grande"),
});

export const pensar = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDePensar))
  .handler(async ({ data, context }) => {
    const t0 = Date.now();
    const p = await turno(data, context.actor);
    /* Las caidas al motor local tambien se registran: son la senal de que
     * falta llave, se acabo el credito o el proveedor esta mal, y sin
     * registrarlas se ven como "RENO contesta raro". */
    if (p.modo === "local") {
      registrar({
        sesion: data.contexto.sesion,
        modo: "local",
        modelo: llaveDeOpenAI()?.modelo ?? MODELO_DEFAULT,
        razon: p.razon,
        ttftMs: 0,
        duracionMs: Date.now() - t0,
        vueltas: 0,
        tokensEntrada: 0,
        tokensSalida: 0,
        tokensCache: 0,
        herramientas: [],
        acciones: [],
        paso: data.contexto.paso,
      });
    }
    return p;
  });
