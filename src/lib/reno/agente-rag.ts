import { mejorPasaje, normalizar } from "@/lib/reno/conocimiento/recuperar";
import {
  ejecutarLecturaRag,
  type ContextoRag,
  type DependenciasRag,
  type NombreRag,
} from "@/lib/reno/herramientas-rag";

/* EL AGENTE RAG DE RENO, SIN MODELO DE LENGUAJE (v45).
 *
 * El mismo ciclo que el cerebro (elegir herramienta → ejecutarla → contestar
 * con lo que devolvió), pero determinista: corre cuando no hay llave del
 * proveedor, se agotó el presupuesto o la red falla, y es lo que mide
 * `evals/reno/rag.ts` sin gastar un token.
 *
 * Contesta SÓLO con lo que la herramienta devolvió: la cita textual del
 * fragmento con su `archivo:línea`, las cifras del ERP tal cual o «no lo sé» /
 * «el ERP no contestó». No hay plantilla que rellene un número. */

export type RespuestaRag = {
  texto: string;
  herramienta: NombreRag;
  /** Lo que respalda la respuesta: `archivo:línea` o «ERP · procedimiento». */
  fuentes: string[];
  /** false = «no lo sé» o el ERP no contestó: no hay dato que dar. */
  respaldo: boolean;
  acciones: Array<{ tipo: "irAAlarma"; id: string }>;
  args: Record<string, string>;
};

type Json = Record<string, unknown>;

/* ── Elegir la herramienta ───────────────────────────────────────────────── */

const RE_ALARMA =
  /no me deja|no (me )?(deja|dejo|dejar) (levantar|avanzar|cerrar|guardar|enviar|terminar|firmar)|por ?que no (puedo|me deja|avanza|se puede|sale|deja)|que (me )?falta|alarma|campana|esta bloquead|no avanza|aviso rojo/;
const RE_PEDIDO = /\b([a-z]{1,4})[- ]?(\d{3,10})\b/;
const RE_EXISTENCIA =
  /existencia|hay en (otra|alguna|que)|en (que|cual|otra) (tienda|sucursal)|(otra|otras) (tienda|sucursal)|cuant[ao]s? (piezas )?(quedan|hay|tienen)|stock|donde (lo|la|los|las) (consigo|hay|tienen)/;
const RE_HISTORIAL =
  /(que|lo que) (ha |habia |siempre )?compr|lo (mismo|de siempre)|la vez pasada|historial|compro antes|su talla de siempre|pidio la ultima/;
const RE_POSICIONES =
  /(donde|en que (lugar|parte|posicion)(es)?) (se )?(le )?(puedo|puede|se puede|podemos)? ?(bordar|poner|llevar)|posiciones (validas|disponibles|de (la|esta) prenda|tiene|hay)|que posiciones/;
const RE_FECHA =
  /(para )?cuando (me |se |nos )?(lo |la |los |las )?(entregan|entrega|esta lista|estaria|queda|sale|llega|tienen)|fecha de entrega|que dia (me |se )?(lo |la )?(entregan|llega|sale|esta)/;
/** «¿Qué pasa con…?», «¿cómo se calcula…?»: una duda de regla, no un cálculo. */
const RE_DUDA = /que pasa|que es|como (funciona|se calcula|se cuenta)|por ?que|regla|temporada/;
const RE_FAST = /super ?fast|\bfast\b|urgente|rapido|express/;

export function elegirHerramienta(
  pregunta: string,
  ctx: ContextoRag,
): { nombre: NombreRag; args: Record<string, string> } {
  const t = normalizar(pregunta);
  if (RE_ALARMA.test(t) && (ctx.alarmas?.length ?? 0) > 0) {
    return { nombre: "alarmas_activas", args: {} };
  }
  const ped = /pedido|folio|como va|estatus|status/.test(t) ? RE_PEDIDO.exec(t) : null;
  if (ped && !/talla/.test(t)) {
    return {
      nombre: "estado_de_pedido",
      args: { serie: ped[1]!.toUpperCase(), folio: ped[2]! },
    };
  }
  if (RE_EXISTENCIA.test(t)) {
    const talla = /talla ([a-z0-9]{1,3})\b/.exec(t)?.[1]?.toUpperCase();
    return { nombre: "existencia_en_tiendas", args: talla ? { talla } : {} };
  }
  if (RE_HISTORIAL.test(t)) return { nombre: "historial_del_cliente", args: {} };
  if (RE_POSICIONES.test(t) && ctx.partidas.length > 0) {
    return { nombre: "posiciones_validas", args: {} };
  }
  if (RE_FECHA.test(t) && !RE_DUDA.test(t)) {
    return {
      nombre: "fecha_de_entrega",
      args: { modalidad: RE_FAST.test(t) ? "super-fast" : "normal" },
    };
  }
  return { nombre: "buscar_conocimiento", args: { pregunta } };
}

/* ── Contestar con lo que devolvió ───────────────────────────────────────── */

const fechaLegible = (yyyymmdd: string | null | undefined) =>
  yyyymmdd && /^\d{8}$/.test(yyyymmdd)
    ? `${yyyymmdd.slice(6, 8)}/${yyyymmdd.slice(4, 6)}/${yyyymmdd.slice(0, 4)}`
    : (yyyymmdd ?? "");

const NO_LO_SE =
  "No lo sé: no encontré respaldo en las reglas del ERP, lo definido ni las guías. Te lo confirma tu asesor.";

function noContesto(r: Json, que: string): string {
  return `El ERP no contestó ${que} (${String(r["motivo"] ?? r["porConfirmar"] ?? "sin respuesta")}). No te doy ${que === "la fecha" ? "una fecha" : "un número"} de memoria: revísalo en el NT o con tu asesor.`;
}

function redactar(
  nombre: NombreRag,
  pregunta: string,
  r: Json,
): Omit<RespuestaRag, "herramienta" | "args"> {
  if (r["is_error"]) {
    return { texto: String(r["error"]), fuentes: [], respaldo: false, acciones: [] };
  }
  switch (nombre) {
    case "buscar_conocimiento": {
      const fr = (r["fragmentos"] as Array<{ fuente: string; texto: string }> | undefined) ?? [];
      if (!r["respaldo"] || fr.length === 0) {
        return { texto: NO_LO_SE, fuentes: [], respaldo: false, acciones: [] };
      }
      const [a, b] = fr;
      const partes = [`${mejorPasaje(a!.texto, pregunta)} [${a!.fuente}]`];
      if (b && b.fuente.split(":")[0] !== a!.fuente.split(":")[0]) {
        partes.push(`También: ${mejorPasaje(b.texto, pregunta, 200)} [${b.fuente}]`);
      }
      /* Lo marcado pendiente se dice: no es regla confirmada. */
      if (/PENDIENTE|pendiente|no está confirmad/.test(`${a!.texto} ${b?.texto ?? ""}`)) {
        partes.push("Ojo: está marcado como pendiente; confírmalo con tu asesor.");
      }
      return {
        texto: partes.join("\n"),
        fuentes: fr.slice(0, 2).map((f) => f.fuente),
        respaldo: true,
        acciones: [],
      };
    }
    case "existencia_en_tiendas": {
      if (r["erpContesto"] === false) {
        return {
          texto: noContesto(r, "la existencia"),
          fuentes: [],
          respaldo: false,
          acciones: [],
        };
      }
      const tiendas =
        (r["tiendas"] as Array<{
          nombre: string;
          disponible: number;
          telefono: string | null;
          enConteo: boolean;
        }>) ?? [];
      const de = `${String(r["sku13"])}${r["talla"] ? ` talla ${String(r["talla"])}` : ""}`;
      const texto =
        tiendas.length === 0
          ? `Ninguna sucursal tiene disponible ${de} ahorita, según el ERP.`
          : `Disponible de ${de}: ${tiendas
              .slice(0, 5)
              .map(
                (s) =>
                  `${s.nombre.trim()} ${s.disponible}${s.enConteo ? " (en conteo)" : ""}${s.telefono ? ` · tel. ${s.telefono.trim()}` : ""}`,
              )
              .join("; ")}.`;
      return { texto, fuentes: [String(r["fuente"])], respaldo: true, acciones: [] };
    }
    case "fecha_de_entrega": {
      /* «Por confirmar» = el ERP no contestó algo que la fecha necesita. */
      if (!r["fechaFinal"] || r["estado"] === "por-confirmar") {
        return {
          texto: noContesto(r, "la fecha"),
          fuentes: r["fuente"] ? [String(r["fuente"])] : [],
          respaldo: false,
          acciones: [],
        };
      }
      const f = fechaLegible(String(r["fechaFinal"]));
      const modo = r["modalidad"] === "super-fast" ? "Super Fast" : "entrega normal";
      return {
        texto: `${modo}: ${r["esFechaMinima"] ? "a partir del" : "el"} ${f}. [${String(r["fuente"])}]`,
        fuentes: [String(r["fuente"])],
        respaldo: true,
        acciones: [],
      };
    }
    case "historial_del_cliente": {
      if (r["erpContesto"] === false) {
        return { texto: noContesto(r, "el historial"), fuentes: [], respaldo: false, acciones: [] };
      }
      const ps =
        (r["prendas"] as Array<{
          modelo: string;
          talla: string;
          piezas: number;
          pedidos: number;
        }>) ?? [];
      const texto =
        ps.length === 0
          ? "En el ERP no hay compras de este cliente en los últimos 24 meses."
          : `Lo que más ha comprado: ${ps
              .slice(0, 3)
              .map((p) => `${p.modelo} talla ${p.talla} (${p.piezas} pzas en ${p.pedidos} pedidos)`)
              .join("; ")}.`;
      return { texto, fuentes: [String(r["fuente"])], respaldo: true, acciones: [] };
    }
    case "posiciones_validas": {
      const ps = (r["posiciones"] as Array<{ nombre: string; maxCm: number | null }>) ?? [];
      const texto =
        ps.length === 0
          ? String(r["motivo"])
          : `Se puede bordar en: ${ps
              .slice(0, 8)
              .map((p) => `${p.nombre}${p.maxCm != null ? ` (hasta ${p.maxCm} cm)` : ""}`)
              .join(", ")}.`;
      return { texto, fuentes: [String(r["fuente"])], respaldo: ps.length > 0, acciones: [] };
    }
    case "estado_de_pedido": {
      if (r["erpContesto"] === false) {
        return { texto: noContesto(r, "el pedido"), fuentes: [], respaldo: false, acciones: [] };
      }
      if (!r["existe"]) {
        return { texto: String(r["nota"]), fuentes: [], respaldo: false, acciones: [] };
      }
      const entrega = r["fechaEntrega"]
        ? `, entrega ${String(r["fechaEntrega"]).slice(0, 10)}`
        : "";
      return {
        texto: `Pedido ${String(r["serie"])}-${String(r["folio"])}: ${String(r["estatus"] || r["status"])}${entrega}${r["superFast"] ? " (Super Fast)" : ""}.`,
        fuentes: [String(r["fuente"])],
        respaldo: true,
        acciones: [],
      };
    }
    case "alarmas_activas": {
      const al =
        (r["alarmas"] as Array<{
          id: string;
          severidad: string;
          queEstaPasando: string;
          tip: string;
          regla: string | null;
        }>) ?? [];
      if (al.length === 0) return { texto: NO_LO_SE, fuentes: [], respaldo: false, acciones: [] };
      const a = al[0]!;
      const mas = al.length > 1 ? ` Hay ${al.length - 1} más en la campana.` : "";
      return {
        texto: `${a.severidad === "bloquea" ? "No deja avanzar: " : ""}${a.queEstaPasando} Tip: ${a.tip}${mas} ¿Te llevo a arreglarlo?`,
        fuentes: a.regla ? [a.regla] : [String(r["fuente"])],
        respaldo: true,
        acciones: [{ tipo: "irAAlarma", id: a.id }],
      };
    }
  }
}

export async function contestarConRag(
  pregunta: string,
  ctx: ContextoRag,
  dep: DependenciasRag,
): Promise<RespuestaRag> {
  const { nombre, args } = elegirHerramienta(pregunta, ctx);
  const r = (await ejecutarLecturaRag(nombre, args, ctx, dep)) as Json;
  return { herramienta: nombre, args, ...redactar(nombre, pregunta, r) };
}
