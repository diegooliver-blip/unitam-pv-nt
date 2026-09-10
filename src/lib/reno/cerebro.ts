import { createServerFn } from "@tanstack/react-start";
import { PRENDAS, precioPrenda, rangoPrenda, type Lista } from "@/lib/catalogo-oficial";
import { POSICIONES_PREVIA, cmDeTamano, precioBordado } from "@/lib/bordado";
import { formatoMXN, listaValida } from "@/lib/precios";
import { calcularTotales, piezasDe, type Opciones, type Partida } from "@/lib/calculo";
import { conPreciosOficiales, validarPedido } from "@/lib/reno/validacion";
import { HERRAMIENTAS, MAX_ITERACIONES } from "@/lib/reno/herramientas";
import { TEMAS, guia, guiasRelevantes, type Tema } from "@/lib/reno/guias";
import { SISTEMA } from "@/lib/reno/sistema";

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
  /** Nombre de pila nada más. Sin RFC, sin WhatsApp, sin datos de terceros. */
  nombre: string;
  registrado: boolean;
  sucursal: string;
  lista: string;
  paso: number;
  partidas: Partida[];
  opciones: Opciones;
};

/** Acción propuesta al cliente. Los tipos coinciden con los que el chatbox ya
 * sabe ejecutar bajo su política. */
export type AccionPropuesta =
  | { tipo: "opciones"; skus: string[] }
  | { tipo: "pedirLogo"; posiciones: string[]; consulta: string | null; tipoLogo: string | null; tamano: string | null }
  | { tipo: "aplicar"; logo: { clave: string; nombre: string; arte: 0 | 1 }; posiciones: string[]; tamano: "chico" | "mediano" | "grande"; tipoLogo: string }
  | { tipo: "aprobar"; op: "quitarLogo" | "quitarPartida"; partidaId: string; posiciones: string[]; eco: string; etiquetaSi: string }
  | { tipo: "cantidad"; partidaId: string; talla: string; cantidad: number }
  | { tipo: "duplicar"; partidaId: string | null }
  | { tipo: "irPrendas" }
  | { tipo: "irBordado" }
  | { tipo: "irCerrar" }
  | { tipo: "asesor"; motivo: string };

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

function buscarProductos(a: Json, lista: Lista) {
  const q = String(a["consulta"] ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const palabras = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const limite = Math.min(Number(a["limite"] ?? 3) || 3, 8);
  const puntos = (p: (typeof PRENDAS)[number]) => {
    const d = `${p.descripcion} ${p.color} ${p.material} ${p.manga}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    const fichas = new Set(d.split(/[^a-z0-9]+/));
    let n = palabras.reduce((x, w) => x + (fichas.has(w) ? 10 : d.includes(w) ? 4 : 0), 0);
    if (p.foto) n += 3;
    if (p.vistas >= 4) n += 2;
    return n;
  };
  return PRENDAS.filter((p) => rangoPrenda(p.sku, lista))
    .map((p) => ({ p, n: puntos(p) }))
    .filter((x) => x.n > 0)
    .sort((a2, b2) => b2.n - a2.n)
    .slice(0, limite)
    .map((x) => ({
      modelo: x.p.sku,
      descripcion: x.p.descripcion,
      color: x.p.color,
      material: x.p.material,
      manga: x.p.manga,
      conFoto: Boolean(x.p.foto),
      desde: rangoPrenda(x.p.sku, lista)?.min ?? null,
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
  const m = await import("@/lib/logos-norte");
  const consulta = String(a["consulta"] ?? "").trim();
  const soloSuyos = a["soloDelCliente"] === true || consulta.length < 2;
  const filas = soloSuyos
    ? ctx.registrado
      ? m.logosDeCliente(ctx.nombre, 8)
      : []
    : m.buscarLogos(consulta, 8);
  return {
    /* Solo clave y nombre. El dueño se devuelve nada más cuando es el propio
     * cliente que se está atendiendo: los datos de terceros no viajan. */
    logotipos: filas.map((f) => ({ clave: f[0], nombre: f[1], arteDisponible: f[3] === 1 })),
    total: m.LOGOS_NORTE.length,
    aviso: soloSuyos && !ctx.registrado ? "El cliente no viene de la base: no tiene logotipos propios." : null,
  };
}

function consultarGuia(a: Json) {
  const tema = String(a["tema"] ?? "");
  if ((TEMAS as readonly string[]).includes(tema)) {
    return { tema, texto: guia(tema as Tema) };
  }
  const pregunta = String(a["pregunta"] ?? "");
  const encontradas = guiasRelevantes(pregunta, 2);
  if (encontradas.length === 0) {
    return { aviso: "No hay guía para eso. Dilo con honestidad y ofrece al asesor.", temas: TEMAS };
  }
  return { guias: encontradas };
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
      tallas: p.renglones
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
              const pos = POSICIONES_PREVIA.find((x) => x.clave === clave);
              return {
                posicionClave: clave,
                posicion: pos?.nombre ?? clave,
                logo: e.logo,
                logoNombre: e.logoNombre,
                texto: e.texto.texto,
                tipo: e.tipo,
                tamano: e.tamano,
                cm: pos ? cmDeTamano(pos, e.tamano) : null,
                precioUnitario: precioBordado(e.tipo, e.tamano, lista),
              };
            }),
        })),
    })),
    totales: t,
    posicionesDisponibles: POSICIONES_PREVIA.map((p) => ({
      clave: p.clave,
      nombre: p.nombre,
      maxCm: p.maxCm,
    })),
  };
}

function cotizarEscenarios(a: Json, ctx: Contexto) {
  const crudos = Array.isArray(a["escenarios"]) ? (a["escenarios"] as Json[]) : [];
  const escenarios =
    crudos.length > 0
      ? crudos.slice(0, 12)
      : [{ etiqueta: "el pedido", partidas: ctx.partidas }];
  return {
    cotizaciones: escenarios.map((e, i) => {
      const partidas = Array.isArray(e["partidas"])
        ? (e["partidas"] as Partida[])
        : ctx.partidas;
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

const clavePos = (nombreOClave: string): string => {
  const t = nombreOClave.toLowerCase();
  return (
    POSICIONES_PREVIA.find((p) => p.clave === nombreOClave)?.clave ??
    POSICIONES_PREVIA.find((p) => p.nombre.toLowerCase() === t)?.clave ??
    POSICIONES_PREVIA.find((p) => t.includes(p.nombre.toLowerCase().split(" ")[0] ?? ""))?.clave ??
    nombreOClave
  );
};

function aAccion(nombre: string, a: Json, ctx: Contexto): AccionPropuesta | null {
  const posiciones = (Array.isArray(a["posiciones"]) ? (a["posiciones"] as unknown[]) : [])
    .map((x) => clavePos(String(x)))
    .filter((c) => POSICIONES_PREVIA.some((p) => p.clave === c));
  const partidaId = String(a["partidaId"] ?? ctx.partidas[ctx.partidas.length - 1]?.id ?? "");
  const partida = ctx.partidas.find((p) => p.id === partidaId);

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
        logo: { clave, nombre: String(a["logoNombre"] ?? clave), arte: 1 },
        posiciones: posiciones.length > 0 ? posiciones : [POSICIONES_PREVIA[0]!.clave],
        tamano: tam === "grande" ? "grande" : tam === "mediano" ? "mediano" : "chico",
        tipoLogo: String(a["tipo"] ?? "Bordado") || "Bordado",
      };
    }
    case "quitar_logo": {
      if (!partida || posiciones.length === 0) return null;
      const nombres = posiciones
        .map((c) => POSICIONES_PREVIA.find((p) => p.clave === c)?.nombre.toLowerCase() ?? c)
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
    default:
      return null;
  }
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
            texto: { texto: "", fuente: "Normal" as const, colorHex: "#081D3E" },
            generado: false,
          },
        ]),
      );
      return {
        ...p,
        renglones: p.renglones.map((r) =>
          r.cantidad > 0 ? { ...r, elecciones: { ...r.elecciones, ...parche } } : r,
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
  "buscar_productos", "ver_producto", "buscar_logo", "consultar_guia", "resumen_pedido", "cotizar",
]);

type ToolCall = { id: string; function: { name: string; arguments: string } };

export type Peticion = { mensajes: Mensaje[]; contexto: Contexto };

/* El turno, como funcion pura de su entrada. Se exporta aparte del server
 * function para poder probarlo de verdad contra el modelo desde un script
 * (evals/reno/vivo.ts) sin levantar el navegador. */
export async function turno(data: Peticion): Promise<Pensamiento> {
  {
    const llave = process.env["OPENAI_API_KEY"];
    if (!llave) return { modo: "local", razon: "sin llave configurada" };

    const modelo = process.env["RENO_MODEL"] ?? MODELO_DEFAULT;
    const ctx = data.contexto;
    const lista = listaValida(ctx.lista);

    const situacion = [
      `Cliente: ${ctx.nombre || "sin identificar"}${ctx.registrado ? " (registrado, tiene logotipos digitalizados)" : " (nuevo)"}.`,
      `Sucursal ${ctx.sucursal}. Lista de precios ${lista}.`,
      `Pantalla actual: ${["bienvenida", "cliente", "prendas", "bordado", "revisar y cerrar"][ctx.paso + 1] ?? "prendas"}.`,
      `Pedido: ${ctx.partidas.length} partidas, ${ctx.partidas.reduce((n, p) => n + piezasDe(p), 0)} piezas.`,
      ctx.partidas.length > 0
        ? `Ids de partida: ${ctx.partidas.map((p) => `${p.id}=${p.descripcion}`).join(" | ")}`
        : "Todavía no hay nada capturado.",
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
            max_completion_tokens: 2400,
          }),
        });
      } catch (e) {
        // El motivo se conserva: un "sin red" a secas no dice si fue DNS, un
        // timeout o un cuerpo mal formado.
        return { modo: "local", razon: `sin red hacia el proveedor: ${String(e)}` };
      }

      if (!r.ok) {
        const cuerpo = (await r.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
        return {
          modo: "local",
          razon: cuerpo?.error?.code ?? cuerpo?.error?.message ?? `HTTP ${r.status}`,
        };
      }

      const d = (await r.json()) as {
        choices: Array<{ message: { content: string | null; tool_calls?: ToolCall[] } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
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

        if (LECTURAS.has(c.function.name)) {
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
            case "consultar_guia":
              resultado = consultarGuia(args);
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
          const accion = aAccion(c.function.name, args, ctxAhora());
          if (accion) {
            acciones.push(accion);
            proyeccion = proyectar(proyeccion, accion);
          }
          resultado = accion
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

export const pensar = createServerFn({ method: "POST" })
  .inputValidator((d: Peticion) => d)
  .handler(({ data }) => turno(data));
