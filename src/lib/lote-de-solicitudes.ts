import { entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import type { ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import {
  armarSolicitud,
  enviarSolicitud,
  faltasDeSolicitud,
  CODIGO_SP_NO_INSTALADO,
  MOTIVO_SP_NO_INSTALADO,
  NOMBRE_MAXIMO,
  type EntradaDeSolicitud,
  type EstadoDeSolicitud,
  type FaltaDeSolicitud,
  type Transporte,
} from "@/lib/solicitud-sin-pedido";

/* EL LOTE DE SOLICITUDES DE LOGOTIPO (comentarios 12 y 7 de sucursal, 2026-12-21).
 *
 * La ventana única de solicitudes lleva un renglón por logotipo nuevo. Aquí vive
 * lo que se puede probar sin pantalla: la llave de cada renglón (una sola vez),
 * el reparto de varias imágenes a renglones, quién se manda y quién no (y por
 * qué), y el envío: UNA llamada por renglón, cada una con su llave; si una falla
 * las demás entran y la fallida se reintenta con la MISMA llave. Nunca se simula
 * un código y nunca cae a pedido: todo pasa por `enviarSolicitud`. */

/** El renglón como lo guarda la ventana (y la tablet, si queda pendiente). */
export type RenglonDeVentana = {
  /** Llave de idempotencia: nace con el renglón y no cambia nunca. */
  llave: string;
  nombre: string;
  /** La imagen como llegó (data URL), o `null` si todavía no hay. */
  imagen: string | null;
  tecnica: string;
  /** Lo que dejó el estudio («Ajustar»): recorte, hilos, medida, tela. */
  eleccion?: Eleccion | undefined;
  /** El JPG de 350 px ya armado para el NT. */
  jpg?: ImagenDelAlta | null | undefined;
  envio: EstadoDeSolicitud;
};

/** Lo común al lote: va una vez, abajo. Sale de la sesión y del pedido. */
export type ComunesDelLote = {
  cliente: { clave: string; nombre: string; esMostrador: boolean };
  celular: string;
  correo: string;
  sucursal: string;
  agente: string;
  usuario: string;
};

export const MAXIMO_DE_RENGLONES = 12;

export function nuevaLlave(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `sol-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function renglonNuevo(tecnica: string, imagen: string | null = null): RenglonDeVentana {
  return { llave: nuevaLlave(), nombre: "", imagen, tecnica, envio: { estado: "borrador" } };
}

/** El nombre como se escribe: sin pasar de 60 (el campo del ERP). */
export const nombreAcotado = (s: string): string => s.slice(0, NOMBRE_MAXIMO);

/** Varias imágenes de un lote o del QR: primero llenan los renglones sin imagen
 *  (que no se hayan enviado); las que sobran crean renglones. `sobran` = las que
 *  no cupieron en el tope de la ventana. */
export function repartirImagenes(
  renglones: readonly RenglonDeVentana[],
  imagenes: readonly string[],
  tecnica: string,
): { renglones: RenglonDeVentana[]; sobran: number } {
  const cola = [...imagenes];
  const out = renglones.map((r) =>
    !r.imagen && r.envio.estado !== "enviada" && r.envio.estado !== "enviando" && cola.length
      ? { ...r, imagen: cola.shift()!, jpg: undefined }
      : r,
  );
  while (cola.length && out.length < MAXIMO_DE_RENGLONES) out.push(renglonNuevo(tecnica, cola.shift()!));
  return { renglones: out, sobran: cola.length };
}

/** El renglón, en la entrada del módulo de la solicitud. */
export function entradaDeRenglon(r: RenglonDeVentana, c: ComunesDelLote): EntradaDeSolicitud {
  const eleccion: Eleccion = {
    ...(r.eleccion ?? { ...ELECCION_INICIAL, modo: "imagen" as const }),
    tipo: r.tecnica,
  };
  const tieneImagen = Boolean(r.imagen);
  return {
    nombre: r.nombre,
    alta: entradaDesdeEleccion(eleccion, {
      cliente: { clave: c.cliente.clave, esMostrador: c.cliente.esMostrador },
      sucursal: c.sucursal,
      usuario: c.agente,
      tipo: tecnicaDelCompilador(r.tecnica),
      imagen: r.jpg ?? null,
      ...(r.jpg ? {} : { motivoSinImagen: tieneImagen ? "Falta preparar la imagen." : "Falta la imagen." }),
      descripcion: r.nombre.trim(),
      ...((eleccion.nota ?? "").trim() ? { observacion: (eleccion.nota ?? "").trim() } : {}),
      celular: c.celular,
      correo: c.correo,
    }),
    general: {
      cve_sucursal: c.sucursal,
      cve_cte: c.cliente.esMostrador ? "" : c.cliente.clave,
      agente: c.agente,
      qgenera: c.usuario,
    },
    jpg: r.jpg?.base64 ?? null,
  };
}

/** ¿Faltan los datos comunes (cliente que no sea mostrador + celular o correo)? */
export function faltasDelCliente(c: ComunesDelLote): string[] {
  const out: string[] = [];
  if (c.cliente.esMostrador || !c.cliente.clave.trim())
    out.push("La solicitud no puede ir a nombre de mostrador: captura a nombre de quién queda el logotipo.");
  if (c.celular.replace(/\D/g, "").length !== 10 && !c.correo.includes("@"))
    out.push("Falta un celular de 10 dígitos o un correo para que el cliente autorice el diseño.");
  return out;
}

/** Las faltas del bordado llegan con el motivo técnico del alta (tabla, archivo
 *  y línea del ERP): en el renglón se dicen en palabras de mostrador y con qué
 *  botón se resuelven. Lo que no se reconoce pasa tal cual: nunca se calla. */
export function enPalabrasDeMostrador(f: FaltaDeSolicitud): FaltaDeSolicitud {
  if (f.paso !== "bordado") return f;
  if (/tela de muestra/i.test(f.que)) return { ...f, que: "Falta confirmar la tela de muestra." };
  if (/medida|ancho|alto|tama[nñ]o/i.test(f.que))
    return { ...f, que: "Falta la medida del logotipo: toca «Ajustar»." };
  if (/hilos?/i.test(f.que))
    return { ...f, que: "Faltan los hilos (de 1 a 12): toca «Ajustar»." };
  return f;
}

/** Lo que le falta a ESTE renglón (lo del cliente se dice una vez, abajo). */
export function faltasDelRenglon(r: RenglonDeVentana, c: ComunesDelLote): FaltaDeSolicitud[] {
  const vistas = new Set<string>();
  return faltasDeSolicitud(entradaDeRenglon(r, c))
    .map(enPalabrasDeMostrador)
    .filter((f) => {
      if (f.paso === "cliente" || vistas.has(f.que)) return false;
      vistas.add(f.que);
      return true;
    });
}

export type PlanDelLote = {
  /** Llaves que se mandan en este toque. */
  seMandan: string[];
  /** Incompletos: se quedan, cada uno con lo que le falta. */
  seQuedan: { llave: string; faltas: FaltaDeSolicitud[] }[];
  /** Ya tienen código: no se vuelven a mandar. */
  yaEntraron: string[];
  /** Lo común que falta: con esto no se manda ninguno. */
  delCliente: string[];
};

export function planDelLote(
  renglones: readonly RenglonDeVentana[],
  c: ComunesDelLote,
  faltasDe: (r: RenglonDeVentana) => FaltaDeSolicitud[] = (r) => faltasDelRenglon(r, c),
): PlanDelLote {
  const plan: PlanDelLote = { seMandan: [], seQuedan: [], yaEntraron: [], delCliente: faltasDelCliente(c) };
  for (const r of renglones) {
    if (r.envio.estado === "enviada") plan.yaEntraron.push(r.llave);
    else if (r.envio.estado === "enviando") continue;
    else {
      const faltas = faltasDe(r);
      if (faltas.length) plan.seQuedan.push({ llave: r.llave, faltas });
      else if (plan.delCliente.length === 0) plan.seMandan.push(r.llave);
    }
  }
  return plan;
}

export const textoDeEnviar = (n: number): string =>
  n <= 1 ? "Enviar solicitud" : `Enviar ${n} solicitudes`;

export type OpcionesDelLote = {
  transporte?: Transporte | undefined;
  /** `solicitudDeLogotipo` de `GET /erp/capacidades`. false = todos pendientes. */
  instalada?: boolean | undefined;
  concurrencia?: number | undefined;
  /** Sólo este renglón («Reintentar»). */
  soloLlave?: string | undefined;
  /** Otra medida de «completo» (las reglas la usan para medir sólo el lote). */
  faltasDe?: ((r: RenglonDeVentana) => FaltaDeSolicitud[]) | undefined;
  /** Cada cambio de estado, para pintarlo en vivo. */
  alCambiar?: ((llave: string, envio: EstadoDeSolicitud) => void) | undefined;
};

/** Manda los renglones completos: UNA llamada por renglón, con SU llave. Los
 *  incompletos y los ya enviados no se tocan. Si el punto de venta dice que la
 *  solicitud no está instalada, los que faltan quedan pendientes sin llamar. */
export async function enviarLote(
  renglones: readonly RenglonDeVentana[],
  c: ComunesDelLote,
  op: OpcionesDelLote = {},
): Promise<RenglonDeVentana[]> {
  const out = renglones.map((r) => ({ ...r }));
  const plan = planDelLote(out, c, op.faltasDe);
  const cola = out.filter(
    (r) => plan.seMandan.includes(r.llave) && (!op.soloLlave || r.llave === op.soloLlave),
  );
  let instalada = op.instalada;
  const poner = (r: RenglonDeVentana, envio: EstadoDeSolicitud) => {
    r.envio = envio;
    op.alCambiar?.(r.llave, envio);
  };
  const obrero = async () => {
    for (;;) {
      const r = cola.shift();
      if (!r) return;
      poner(r, { estado: "enviando" });
      const envio = await enviarSolicitud(armarSolicitud(entradaDeRenglon(r, c)), {
        llave: r.llave,
        instalada,
        ...(op.transporte ? { transporte: op.transporte } : {}),
      });
      if (envio.estado === "pendiente" && envio.motivo === MOTIVO_SP_NO_INSTALADO) instalada = false;
      poner(r, envio);
    }
  };
  const n = Math.max(1, Math.min(op.concurrencia ?? 2, cola.length));
  await Promise.all(Array.from({ length: n }, obrero));
  return out;
}

export type ResumenDelLote = {
  enviadas: { llave: string; nombre: string; codigo: string }[];
  pendientes: number;
  rechazadas: number;
  /** Ninguna en vuelo y al menos una con código. */
  hayCodigos: boolean;
};

export function resumenDelLote(renglones: readonly RenglonDeVentana[]): ResumenDelLote {
  const enviadas = renglones.flatMap((r) =>
    r.envio.estado === "enviada" ? [{ llave: r.llave, nombre: r.nombre.trim(), codigo: r.envio.codigo }] : [],
  );
  return {
    enviadas,
    pendientes: renglones.filter((r) => r.envio.estado === "pendiente").length,
    rechazadas: renglones.filter((r) => r.envio.estado === "rechazada").length,
    hayCodigos: enviadas.length > 0,
  };
}

/** Lee `solicitudDeLogotipo` de la respuesta de `GET /erp/capacidades`.
 *  `undefined` = no se sabe (se intenta y el bridge contesta). */
export function solicitudInstalada(cuerpo: unknown): boolean | undefined {
  const v = (cuerpo as { solicitudDeLogotipo?: unknown } | null)?.solicitudDeLogotipo;
  return typeof v === "boolean" ? v : undefined;
}

export { CODIGO_SP_NO_INSTALADO };
