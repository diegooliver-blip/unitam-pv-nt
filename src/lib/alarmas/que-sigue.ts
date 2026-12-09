import type { Encabezado, Partida } from "@/lib/calculo";
import { tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import { logosSinPosicion } from "@/lib/logo-sin-posicion";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { ordenarAlarmas, type AlarmaDelPedido } from "./modelo";
import type { Alerta, PasoDeAlerta } from "@/lib/reglas/catalogo";

const ORDEN_DE_PASOS: PasoDeAlerta[] = ["cliente", "prendas", "bordado", "cerrar"];

/* v46 · hallazgo 17 (campana). */
/** El paso más avanzado donde ya hay trabajo: con bordado definido, el
 *  bordado; con prendas, prendas; sin nada, el cliente. */
export function pasoDelPedido(partidas: readonly Partida[]): PasoDeAlerta {
  if (partidas.some(tieneBordadoDefinido)) return "bordado";
  if (partidas.length > 0) return "prendas";
  return "cliente";
}

/** ¿Cuenta en el número de la campana? Lo que una edición rompió, el ERP y
 *  los avisos siempre; el checklist del cierre sólo para un paso que el pedido
 *  ya dejó atrás (p. ej. pasó a prendas sin WhatsApp). Lo del paso actual y
 *  los siguientes es lo pendiente normal: se ve en el panel, no se cuenta. */
export function cuentaEnLaCampana(a: Alerta, frontera: PasoDeAlerta): boolean {
  if (a.nivel === "info") return false;
  if (a.regla !== "cierre") return true;
  return ORDEN_DE_PASOS.indexOf(a.paso) < ORDEN_DE_PASOS.indexOf(frontera);
}

/* «QUÉ SIGUE» (v46 · Diego, 2026-12-01: «que la misma plataforma te GUÍE a
 * través de tu pedido… prepárate para que la página la usen personas sin
 * conocimientos»). Una sola frase con el SIGUIENTE paso concreto del pedido.
 * No inventa reglas: lo concreto sale del pedido (prendas, logotipos sin
 * lugar, textos sin hilo) y lo demás del mismo modelo de alarmas de la
 * campana (`alarmas/`), con su tip y su destino. */

export type QueSigue = {
  /** «Siguiente: …», en lenguaje de mostrador. */
  frase: string;
  /** Si hay una alarma detrás, tocar la frase lleva a resolverla. */
  alarma: AlarmaDelPedido | null;
};

const nombreCorto = (descripcion: string) =>
  descripcion.trim().split(/\s+/).slice(0, 2).join(" ").toLowerCase() || "la prenda";

/** El primer texto con renglón escrito y sin hilo. */
function textoSinHilo(partidas: readonly Partida[]): { texto: string; prenda: string } | null {
  for (const p of partidasPorGrupos(partidas)) // todos los grupos de piezas
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      for (const e of Object.values(r.elecciones)) {
        if (!e || e.modo !== "texto") continue;
        const lineas = e.texto.texto
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean);
        const i = lineas.findIndex(
          (_, k) => !(e.texto.porRenglon?.[k]?.hiloClave ?? e.texto.hiloClave),
        );
        if (i >= 0) return { texto: lineas[i]!, prenda: nombreCorto(p.descripcion) };
      }
    }
  return null;
}

export function queSigue(
  encabezado: Pick<Encabezado, "cliente"> & Partial<Pick<Encabezado, "telefono" | "correo">>,
  partidas: readonly Partida[],
  alarmas: readonly AlarmaDelPedido[],
  /** La pantalla sigue en el paso del cliente (alta: correo, factura…). */
  enCliente = false,
): QueSigue {
  const bloquea = ordenarAlarmas(alarmas).find((a) => a.severidad === "bloquea") ?? null;
  if (!encabezado.cliente?.trim())
    return { frase: "Siguiente: escribe el nombre del cliente", alarma: null };
  /* El alta va en el contacto (basta WhatsApp o correo, Diego 2026-11-13). */
  if (
    partidas.length === 0 &&
    encabezado.telefono !== undefined &&
    !encabezado.telefono.replace(/\D/g, "") &&
    !encabezado.correo?.trim()
  )
    return { frase: "Siguiente: el WhatsApp o el correo del cliente", alarma: null };
  /* Mientras la hoja del cliente aún pregunta (correo, factura), lo que sigue
   * es terminarla, no las prendas (v46, 1-dic: decía «agrega las prendas»
   * con el correo todavía pendiente). */
  if (partidas.length === 0 && enCliente)
    return { frase: "Siguiente: termina los datos del cliente", alarma: null };
  if (partidas.length === 0)
    return { frase: "Siguiente: agrega las prendas del pedido", alarma: null };
  const sinLugar = logosSinPosicion(partidas)[0];
  if (sinLugar) {
    const p = partidas.find((x) => x.id === sinLugar.partida);
    return {
      /* Un arte recién subido no tiene nombre todavía: su «nombre» es la imagen
       * misma (`data:image/…`) y salía tal cual en la frase (v46, 390×844). */
      frase: `Siguiente: ponle lugar al logotipo ${/^(data|blob):/.test(sinLugar.nombre) ? "nuevo" : sinLugar.nombre} en ${nombreCorto(p?.descripcion ?? sinLugar.descripcion)}`,
      alarma: null,
    };
  }
  const sinHilo = textoSinHilo(partidas);
  if (sinHilo)
    return {
      frase: `Siguiente: elige el hilo de «${sinHilo.texto}» en ${sinHilo.prenda}`,
      alarma: null,
    };
  if (!partidas.some(tieneBordadoDefinido))
    return {
      frase: "Siguiente: personaliza el logotipo",
      alarma: null,
    };
  if (bloquea) return { frase: `Siguiente: ${minuscula(bloquea.tip)}`, alarma: bloquea };
  return { frase: "Siguiente: revisa el pedido y toca «Pagar ahora»", alarma: null };
}

const minuscula = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s);
