/* RECODIFICACIÓN DE UN LOGOTIPO DE OTRA SUCURSAL (Diego, 2026-10-06).
 *
 * Pedido de Diego: si se elige del buscador un logotipo que ESTA sucursal no
 * tiene digitalizado porque le corresponde a OTRA, se avisa que sí se puede
 * usar pero hay que RECODIFICARLO, y si sigue, se manda a recodificar y se
 * agrega el cargo.
 *
 * ── LO QUE DICE EL ERP (leído de la base viva, SELECT de solo lectura) ─────
 *
 *  R1 · «Es de otra sucursal» = `pvcatlogotipos.cve_sucursal` ≠ sucursal de
 *       quien pide. `LogosRepository.cs:355-363`: `if (sucursal != sucursalLogo)
 *       sp.MismaTienda = 0; else 1;`, con `sucursalLogo = item.cve_sucursal`
 *       (`AccionesLogotipos.cs:416,463,486,2501`).
 *  R2 · No se recodifica un logotipo Cancelado (`AccionesLogotipos.cs:2474-2478`)
 *       ni uno «Solicitado» de otra sucursal (`:2480-2484`); el de la misma
 *       sucursal sin imagen tampoco (`:2486-2490`).
 *  R3 · Los de la lista negra `LogosNoRecod` salen sin recodificar
 *       (`Spu_SolLogGeneraRecodificacionv2.sql:113-114`, `Goto Salir`).
 *  R4 · De otra sucursal (`@MismaTienda=0`) la clave entra VACÍA y el SP da
 *       una NUEVA en la sucursal que pide: `Spu_SolLogInsertaNvoLogv2 … 'R'`
 *       (`Spu_SolLogGeneraRecodificacionv2.sql:105-121`), con `cobrar_digit=''`
 *       (`Spu_SolLogInsertaNvoLogv2.sql:77-80`) y `logo_recod` = la clave raíz
 *       del original (`Spu_SolLogGeneraRecodificacionv2.sql:132-148`).
 *  R5 · Si el original es de 2017 o después, la recodificación sale
 *       AUTORIZADA y COBRADA (`status='A'`, `cobrado='S'`, clave + '*')
 *       (`Spu_SolLogGeneraRecodificacionv2.sql:142-161`); si no, queda por
 *       autorizar. Si el original ya estaba cobrado, la nueva también
 *       (`:171-172`).
 *  R6 · La observación es OBLIGATORIA en modificación/recodificación
 *       (`conocimiento/logotipo/06-alta-y-uso-en-pedido.md:55`,
 *       `AccionesLogotipos.cs:1793-1798`).
 *  R7 · Plazo de entrega «06 recodificado» = 4 días en NORTE
 *       (`conocimiento/negocio/restricciones-sucursales.md:21`).
 *
 * ── EL CARGO: NO EXISTE EN EL ERP ──────────────────────────────────────────
 *
 * Ni la Lista OFICIAL de la plataforma (`src/lib/precios.ts`: sólo LG012A y
 * LG013A son digitalización) ni el ERP tienen un artículo de recodificación,
 * y el SP la deja con `cobrar_digit=''` o `cobrado='S'` (R4, R5;
 * `conocimiento/negocio/digitalizacion.md:25`, regla 10: «nunca aparece como
 * cobrable»). Diego pide un cargo: aquí queda declarado con SKU y monto
 * PENDIENTES. No se usa LG012A en su lugar: sería cobrar una digitalización
 * que el ERP dice que no hay. En pantalla va con <MarcaDemo>.
 *
 * ── LA SUCURSAL DEL PEDIDO ─────────────────────────────────────────────────
 *
 * Es `SUCURSAL_DEL_ENVIO` (PRUEBAS): la recodificación es una escritura y
 * nace en la sucursal que pide (`@Sucursal`, R4). El índice de logotipos de la
 * plataforma es el de Sucursal Norte (`server/logotipos/catalogo.ts:11`), así
 * que en el piloto TODO logotipo del índice es de otra sucursal.
 *
 * Todo lo de este archivo es puro. Eval: evals/datos/reglas-recodificacion.ts. */

import type { RenglonTalla } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { pendiente, conValor, type Campo } from "@/lib/alta-nt/contrato";
import { usuarioDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import type { TamanoBordado } from "@/lib/bordado";
import type { ArteAjustado } from "@/lib/calculo";
import { TIPOS_PERSONALIZACION } from "@/lib/datos-reales";
import type { OrigenDeLaMedida } from "@/lib/erp/medida-del-logotipo";

/** Sucursal dueña de los logotipos del índice de la plataforma. */
export const SUCURSAL_DEL_INDICE = "NORTE";

/** El SP que recodifica: la NO-v2 (`Spu_SolLogGeneraRecodificacion.cs:12`; leída
 *  en la base viva el 2026-10-16). La `v2` existe pero el NT no la llama y no
 *  tiene `@idTipoVinil`, `@xmlPosiciones` ni `@xmlContorno` (recodificacion.md §d). */
export const SP_RECODIFICACION = "Spu_SolLogGeneraRecodificacion";

/** Lo que se marca en la elección cuando se aceptó recodificar. */
export type Recodificar = {
  deSucursal: string;
  cveLogo: string;
  /** Técnica del original (`tipo_Logo` Impreso…): decide LG013A vs LG012A. */
  impreso?: boolean;
  /** Original 2017+ ⇒ autorizada al instante (SP vivo :151-170); null = no se sabe. */
  autorizaAlInstante?: boolean | null;
  /** Ya hay recodificación de este original en la sucursal que pide: se usa esa
   *  clave y NO se cobra otra vez. */
  claveExistente?: string | null;
  /** EN QUÉ SUCURSAL existe `claveExistente` (2026-12-09). «Aquí» era la
   *  sucursal del pedido cuando se eligió el logotipo; si el pedido termina en
   *  otra (cambio de sucursal, o de PRUEBAS a la real), esa copia NO es de la
   *  sucursal del pedido y no se usa (`recodificacionAlArmar`). Sin el dato no
   *  se sabe de dónde es: tampoco se usa. */
  claveExistenteEn?: string | null;
  /** Observación obligatoria (B7), armada sola y editable. */
  observacion?: string;
  /** NUEVA RECODIFICACIÓN POR CAMBIO (Diego, 2026-10-23): un logotipo existente
   *  al que se le cambió tamaño o hilos. Nace en esta sucursal
   *  (`recodificacion-por-cambio.ts`). Ausente = de otra sucursal. */
  porCambio?: { escala: boolean; hilos: boolean };
  /** OPCIÓN B (2026-10-23): contorno re-recortado del original cuando el suyo es
   *  malo (`contornoQueViaja`); viaja en `pedidoLogos[].contorno` y el SP v4.5
   *  lo escribe en la clave recodificada. Ausente = el SP copia el del original. */
  contorno?: { LinIniX: number; LinIniY: number; LinFinX: number; LinFinY: number; Aro: number }[];
  /** La recodificación nace de Comprar otra vez (Diego, 2026-11-12). */
  deCompra?: { serie: string; folio: number | string };
};

export type LogoParaRecodificar = {
  cveLogo: string;
  /** `pvcatlogotipos.cve_sucursal`. Vacía = no se sabe: no se supone. */
  cveSucursal: string;
  /** `pvcatlogotipos.status`/estatus en texto, si se conoce. */
  estatus?: string | null;
};

export type Veredicto =
  | { requiere: false; motivo: string }
  | { requiere: true; deSucursal: string; cveLogo: string }
  | { requiere: "no-se-puede"; motivo: string };

const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

/** R1 + R2: ¿hay que recodificar este logotipo para usarlo en `sucursalDelPedido`? */
export function requiereRecodificacion(
  logo: LogoParaRecodificar,
  sucursalDelPedido: string = sucursalDelEnvio(),
): Veredicto {
  const dueña = norm(logo.cveSucursal);
  const pide = norm(sucursalDelPedido);
  if (!dueña) return { requiere: false, motivo: "No se sabe de qué sucursal es el logotipo." };
  if (dueña === pide) return { requiere: false, motivo: "El logotipo es de esta sucursal." };
  const est = norm(logo.estatus);
  if (est === "CANCELADO")
    return {
      requiere: "no-se-puede",
      motivo: `No es posible recodificar el logotipo, tiene estatus de Cancelado.`,
    };
  if (est === "SOLICITADO")
    return {
      requiere: "no-se-puede",
      motivo:
        "No es posible recodificar el logotipo, tiene estatus de Solicitado (es de otra sucursal).",
    };
  return { requiere: true, deSucursal: dueña, cveLogo: logo.cveLogo.trim() };
}

/** LA RECODIFICACIÓN SE DECIDE AL ARMAR EL PEDIDO (2026-12-09), no al elegir
 *  el logotipo. La marca `recodificar` guarda de qué sucursal ES el logotipo
 *  (`deSucursal`), que no cambia; lo que cambia es la sucursal del pedido
 *  (se cambia de sucursal en la tablet, o el borrador nació cuando todo caía
 *  en PRUEBAS). R1 con la sucursal de HOY:
 *   · el logotipo es de la sucursal del pedido → su clave, sin recodificar;
 *   · es de otra y hay una copia en la sucursal del pedido → esa copia;
 *   · es de otra y no la hay (o la copia es de otra sucursal, o no se sabe de
 *     cuál) → se recodifica desde la suya.
 *  La de «por cambio» (tamaño o hilos) nace en la sucursal del pedido por
 *  definición: no pasa por aquí. */
export function recodificacionAlArmar(
  rec: {
    deSucursal: string;
    cveLogo: string;
    claveExistente?: string | null | undefined;
    claveExistenteEn?: string | null | undefined;
  },
  sucursalDelPedido: string = sucursalDelEnvio(),
): { recodificar: boolean; clave: string; deSucursal: string } {
  const dueña = norm(rec.deSucursal);
  const pide = norm(sucursalDelPedido);
  const original = rec.cveLogo.trim();
  if (dueña && dueña === pide) return { recodificar: false, clave: original, deSucursal: "" };
  const copia = rec.claveExistente?.trim() || "";
  if (copia && norm(rec.claveExistenteEn) === pide)
    return { recodificar: false, clave: copia, deSucursal: "" };
  return { recodificar: true, clave: original, deSucursal: dueña };
}

/** El cargo de la recodificación: SKU y monto PENDIENTES (ver arriba). */
export type CargoDeRecodificacion = {
  cveLogo: string;
  deSucursal: string;
  /** La digitalización de referencia (LG012A bordado / LG013A impreso). Desde
   *  el 2026-11-24 NO se cobra: la recodificación es gratis siempre. */
  sku: "LG012A" | "LG013A";
  /** Sin IVA; desde el 2026-11-24 siempre 0 (`recodificacionesConPrecio`). */
  monto: number | null;
  motivo: string;
  /** Recodificación por cambio de tamaño/hilos (2026-10-23). */
  porCambio?: { escala: boolean; hilos: boolean };
};

export const MOTIVO_CARGO_RECODIFICACION =
  "Decisión de Diego (2026-11-24): la recodificación de otra sucursal es GRATIS siempre, con o sin Fast (sustituye el cobro como digitalización del 2026-10-16). El NT de escritorio tampoco la cobra (recodificacion.md §c).";

export const MOTIVO_CARGO_POR_CAMBIO =
  "Decisión de Diego (2026-11-24): la nueva recodificación por cambio de tamaño o hilos es GRATIS siempre (sustituye el cobro como digitalización del 2026-10-23).";

type ConRecodificar = { recodificar?: Recodificar | null | undefined };

/** Un cargo por logotipo recodificado en el pedido (la recodificación es del
 *  logotipo, no de cada prenda: una sola solicitud por clave). */
export function cargosDeRecodificacion(
  elecciones: Iterable<ConRecodificar>,
  sucursalDelPedido: string = sucursalDelEnvio(),
): CargoDeRecodificacion[] {
  const vistos = new Map<string, CargoDeRecodificacion>();
  for (const e of elecciones) {
    const r = e.recodificar;
    if (!r || !r.cveLogo.trim()) continue;
    /* Comprar otra vez (2026-11-12): la marca sólo fija la medida; el logotipo
     * se reusa por su LN… y no se cobra ni se recodifica (§2026-10-06). */
    if (r.deCompra && !r.porCambio) continue;
    /* LO MISMO QUE VIAJA (2026-12-09): la de otra sucursal se decide con la
     * sucursal del pedido de hoy (`recodificacionAlArmar`, igual que
     * `pedido-pv/partidas.ts`); la copia sólo cuenta si es de ESTA sucursal.
     * La de «por cambio» nace aquí: sigue leyendo su `claveExistente`. */
    if (r.porCambio ? !!r.claveExistente : !recodificacionAlArmar(r, sucursalDelPedido).recodificar)
      continue;
    const k = norm(r.cveLogo);
    if (!vistos.has(k))
      vistos.set(k, {
        cveLogo: r.cveLogo.trim(),
        deSucursal: norm(r.deSucursal),
        sku: r.impreso ? "LG013A" : "LG012A",
        monto: null,
        motivo: r.porCambio ? MOTIVO_CARGO_POR_CAMBIO : MOTIVO_CARGO_RECODIFICACION,
        ...(r.porCambio ? { porCambio: r.porCambio } : {}),
      });
  }
  return [...vistos.values()];
}

/** Los cargos de recodificación de TODO el pedido (carrito, cierre, PDF). */
export function recodificacionesDelPedido(
  partidas: readonly { renglones: readonly { elecciones: Record<string, ConRecodificar> }[] }[],
): CargoDeRecodificacion[] {
  /* GRUPOS DE PIEZAS (2026-12-09): la recodificación es del LOGOTIPO; uno que
   * sólo vive en un grupo apartado de la talla cuenta igual que en el activo
   * (es lo que viaja al PV: `renglonesPorGrupo`). Sin grupos, los mismos
   * renglones (la misma referencia) y la misma lista de siempre. */
  return cargosDeRecodificacion(
    partidas.flatMap((p) =>
      (
        renglonesPorGrupo(p.renglones as unknown as RenglonTalla[]) as unknown as {
          elecciones: Record<string, ConRecodificar>;
        }[]
      ).flatMap((r) => Object.values(r.elecciones)),
    ),
  );
}

/** El texto con que se nombra el cargo en pantalla y en papel. */
export const textoDelCargo = (c: CargoDeRecodificacion) =>
  c.porCambio
    ? `Nueva recodificación de ${c.cveLogo} (cambio de ${[c.porCambio.escala ? "tamaño" : "", c.porCambio.hilos ? "hilos" : ""].filter(Boolean).join(" e ")}) · sin costo`
    : `Recodificación de ${c.cveLogo} (de sucursal ${c.deSucursal}) · sin costo`;

/** Pone el precio de lista (sin IVA): `precio(impreso)` = `cargoDigitalizacion(lista, impreso)`. */
export const conPrecio = (
  cargos: readonly CargoDeRecodificacion[],
  precio: (impreso: boolean) => number,
): CargoDeRecodificacion[] => cargos.map((c) => ({ ...c, monto: precio(c.sku === "LG013A") }));

/** Observación obligatoria (B7) armada sola; la colaboradora la puede editar. */
export const observacionDeRecodificacion = (cveLogo: string, deSucursal: string) =>
  `Recodificación de ${cveLogo.trim()} de sucursal ${norm(deSucursal)}`;

/* ── VEREDICTO COMPLETO (recodificacion.md §b, B1-B9) ─────────────────────── */

/** Lo que devuelve el bridge (`/api/v1/logotipos/:clave/recodificacion`). */
export type FichaDelLogotipo = {
  cveLogo: string;
  cveSucursal: string;
  estatus: string;
  impreso: boolean;
  fechaOriginal: string | null;
  tieneImagen: boolean;
  enListaNegra: boolean;
  recodificadoAqui: string | null;
  /* DEL ORIGINAL (PB 10609, 2026-10-27). Opcionales: el bridge viejo y la ficha
   * del índice no los traen, y entonces no se supone nada. */
  /** `pvcatlogotipos.tipo_Logo` (Bordado, Impreso…). */
  tipoLogo?: string;
  /** La medida registrada, en cm. Orden REV-6 (2026-12-04): `pvlogoobserv2.AnchoX`/
   *  `AltoY` → X/Y de `observaciones` → `pvcatlogotipos.ancho`/`alto`
   *  (`medida-del-logotipo.ts`). */
  anchoCm?: number | null;
  altoCm?: number | null;
  origenDeLaMedida?: OrigenDeLaMedida | null;
  /** `pvcatlogotipos.tamano` (Chico/Mediano/Grande) y `cve_tamano` (LG001A…). */
  tamano?: string;
  cveTamano?: string;
};

/* ── LA MEDIDA DEL ORIGINAL (PB 10609, 2026-10-27) ─────────────────────────
 *
 * Una recodificación de otra tienda «No es posible hacer modificación de
 * medidas» (`Usp_VerificaModRecos:33-35`, recodificacion.md B9): el SP la copia
 * del original con su ancho, alto, tamaño y `cve_tamano` (`Spu_SolLogGenera
 * Recodificacion:48-51`). La elección tiene que nacer igual —técnica, escalón y
 * medida del original, medida fijada— para que el estudio enseñe esa medida,
 * el kit se cobre con ese escalón y, si no cabe en la posición, avise el
 * «fuera de límite» de siempre (avisa, no detiene). Sin dato, no se supone. */

const ESCALON_DE_TEXTO: Record<string, TamanoBordado> = {
  CHICO: "chico",
  MEDIANO: "mediano",
  GRANDE: "grande",
};
/** Bordado: LG001A Chico, LG001C Mediano, LG001B Grande (`tamanos-logotipos-precios.json`). */
const ESCALON_DE_CLAVE: Record<string, TamanoBordado> = {
  LG001A: "chico",
  LG001C: "mediano",
  LG001B: "grande",
};

export function escalonDelOriginal(
  f: Pick<FichaDelLogotipo, "tamano" | "cveTamano">,
): TamanoBordado | null {
  return ESCALON_DE_TEXTO[norm(f.tamano)] ?? ESCALON_DE_CLAVE[norm(f.cveTamano)] ?? null;
}

export type EleccionDelOriginal = {
  /** La sucursal dueña, cuando el logotipo es de la que pide (2026-12-09):
   *  se guarda en `Eleccion.logoDeSucursal`. */
  deSucursal?: string;
  tipo?: string;
  tamano?: TamanoBordado;
  arte?: ArteAjustado;
};

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** `pvcatlogotipos.tipo_Logo` → la técnica de la plataforma (`TIPOS_PERSONALIZACION`,
 *  los mismos nombres que `pvuCatTipoLogotipo.Descripcion`). El campo es texto
 *  libre en el ERP («Bordado Chico», «Bordado con aplicacion», «.», nulo: unos
 *  2 400 de 682 689 no son un tipo del catálogo, base viva 2026-12-04): lo que
 *  no se reconoce no se supone. */
export function tecnicaDelErp(tipoLogo: string | null | undefined): string | null {
  const t = sinAcentos(norm(tipoLogo));
  if (!t) return null;
  return TIPOS_PERSONALIZACION.find((x) => sinAcentos(x.toUpperCase()) === t) ?? null;
}

/** Lo que la elección toma del logotipo existente al usarlo: recodificado de
 *  otra tienda (PB 10609) y, desde el 2026-12-04, también el de la MISMA
 *  sucursal (bitácora REV-6 y Prueba 6): entra con su técnica real
 *  (`tipo_Logo`) y su medida registrada, no con la técnica que estaba puesta ni
 *  con el máximo de la posición. `medidaDelErp` marca que esa medida es la del
 *  ERP: mientras no se cambie no es «cambio de tamaño» (`cambiosDelLogo`) ni se
 *  encoge sola (REV-7: si no cabe en una talla, se detiene y se dice). */
export function eleccionDelOriginal(f: FichaDelLogotipo): EleccionDelOriginal {
  const out: EleccionDelOriginal = {};
  const tipo = tecnicaDelErp(f.tipoLogo) ?? (f.tipoLogo ?? "").trim();
  if (tipo) out.tipo = tipo;
  const tamano = escalonDelOriginal(f);
  if (tamano) out.tamano = tamano;
  const ancho = f.anchoCm ?? null;
  const alto = f.altoCm ?? null;
  if (ancho != null && alto != null && ancho > 0 && alto > 0)
    out.arte = {
      aro: null,
      anchoCm: ancho,
      altoCm: alto,
      vertices: [],
      segmentos: [],
      claveTamano: (f.cveTamano ?? "").trim().toUpperCase(),
      confianza: 0,
      anchoPx: 0,
      altoPx: 0,
      medidaFijada: true,
      medidaDelErp: { anchoCm: ancho, altoCm: alto },
    };
  return out;
}

export type Evaluacion = {
  tipo: "misma-sucursal" | "recodificacion" | "ya-recodificado-aqui" | "bloqueado";
  motivo: string;
  /** true 2017+, false anterior (pasa por Diseño), null no se sabe / no aplica. */
  autorizaAlInstante: boolean | null;
  cargo: { articulo: "LG012A" | "LG013A"; precio: number } | null;
  /** Clave que usará el pedido (la existente si ya se recodificó aquí). */
  claveAUsar: string;
  /** Sucursal dueña del original (vacía = no se sabe). */
  deSucursal: string;
};

/** `precio(impreso)` = `cargoDigitalizacion(lista, impreso)` de `src/lib/precios.ts`. */
export function evaluarRecodificacion(
  ficha: FichaDelLogotipo,
  sucursalQuePide: string,
  precio: (impreso: boolean) => number,
): Evaluacion {
  const dueña = norm(ficha.cveSucursal);
  const pide = norm(sucursalQuePide);
  const est = norm(ficha.estatus);
  const clave = ficha.cveLogo.trim();
  const bloqueo = (motivo: string): Evaluacion => ({
    tipo: "bloqueado",
    motivo,
    autorizaAlInstante: null,
    cargo: null,
    claveAUsar: clave,
    deSucursal: dueña,
  });
  // B2 · AccionesLogotipos.cs:2474-2478 (cualquier sucursal)
  if (est === "CANCELADO")
    return bloqueo("No es posible recodificar el logotipo, tiene estatus de Cancelado.");
  if (!dueña || dueña === pide) {
    /* B4 NO APLICA AQUÍ (bitácora REV-3, 2026-12-04). `AccionesLogotipos.cs:2486-2490`
     * («de la misma sucursal y sin imagen, no») es de la pantalla de RECODIFICAR
     * (`AccionLogotipo == 3`), no de usar el logotipo en un pedido: PB10 de
     * PRUEBAS, con su imagen a la vista, quedaba bloqueado por tener
     * `FechaImagen` nula. Usar un logotipo de la propia sucursal no se detiene
     * por la imagen; la regla queda escrita en `bloqueoAlRecodificarAqui`. */
    return {
      tipo: "misma-sucursal",
      motivo: dueña ? "El logotipo es de esta sucursal." : "No se sabe de qué sucursal es.",
      autorizaAlInstante: null,
      cargo: null,
      claveAUsar: clave,
      deSucursal: dueña,
    };
  }
  // B3 · AccionesLogotipos.cs:2480-2484
  if (est === "SOLICITADO")
    return bloqueo(
      `No es posible recodificar el logotipo: es de la sucursal ${dueña} y sigue Solicitado (Diseño no lo ha terminado).`,
    );
  // B5/B6 · SP vivo :120-121 — el NT sale con clave vacía en silencio; aquí se dice.
  if (ficha.enListaNegra)
    return bloqueo(
      `No es posible recodificar el logotipo: ${clave} está en la lista de logotipos que no se recodifican (LogosNoRecod).`,
    );
  // G8 · mejora propuesta (no regla del ERP): reusar la recodificación existente.
  if (ficha.recodificadoAqui)
    return {
      tipo: "ya-recodificado-aqui",
      motivo: `Esta sucursal ya tiene la recodificación ${ficha.recodificadoAqui} de ${clave}: se usa esa clave, sin costo.`,
      autorizaAlInstante: null,
      cargo: null,
      claveAUsar: ficha.recodificadoAqui,
      deSucursal: dueña,
    };
  // B8 · SP vivo :151-178
  const año = ficha.fechaOriginal ? Number(ficha.fechaOriginal.slice(0, 4)) : NaN;
  return {
    tipo: "recodificacion",
    motivo: `Este logotipo es de la sucursal ${dueña}. Se tomará como RECODIFICACIÓN, sin costo (la recodificación es gratis siempre).`,
    autorizaAlInstante: Number.isFinite(año) ? año >= 2017 : null,
    cargo: { articulo: ficha.impreso ? "LG013A" : "LG012A", precio: precio(ficha.impreso) },
    claveAUsar: clave,
    deSucursal: dueña,
  };
}

/** B4 · `AccionesLogotipos.cs:2486-2490`: RECODIFICAR (acción 3) un logotipo de
 *  la MISMA sucursal exige que tenga imagen. Sólo para esa acción; hoy ninguna
 *  pantalla de la plataforma recodifica dentro de la misma sucursal. */
export function bloqueoAlRecodificarAqui(
  ficha: Pick<FichaDelLogotipo, "cveSucursal" | "tieneImagen">,
  sucursalQuePide: string,
): string | null {
  const dueña = norm(ficha.cveSucursal);
  return dueña && dueña === norm(sucursalQuePide) && !ficha.tieneImagen
    ? "No es posible recodificar el logotipo: es de esta sucursal y no tiene imagen."
    : null;
}

/** La solicitud que viaja al NT ANTES del pedido: un `Spu_SolLogGeneraRecodificacion`
 *  por logotipo, con los parámetros reales del SP (`v2`, líneas 1-13). La clave
 *  que devuelve (`@cve_logo` OUTPUT) es la que el pedido usa en `pvPedKitLog`. */
export function solicitudDeRecodificacion(
  r: Recodificar,
  extra: { observacion?: string; art?: string; cveTipoTela?: string; tieneImagen?: boolean } = {},
): Record<string, Campo<unknown>> {
  const obs = (extra.observacion ?? r.observacion ?? "").trim();
  return {
    cve_logo: conValor(r.cveLogo.trim()),
    Sucursal: conValor(sucursalDelEnvio()),
    qgenera: conValor(usuarioDeLaSesion()),
    MismaTienda: conValor(norm(r.deSucursal) === norm(sucursalDelEnvio()) ? 1 : 0),
    tieneImagen: conValor(extra.tieneImagen === false ? 0 : 1),
    cve_tipotela: extra.cveTipoTela
      ? conValor(extra.cveTipoTela)
      : pendiente(
          "Tela de la muestra (cve_tipotela): la plataforma no la captura para recodificar.",
        ),
    art: extra.art
      ? conValor(extra.art)
      : pendiente("Artículo de la muestra (@art): sin captura en la plataforma."),
    observacion: obs
      ? conValor(obs)
      : pendiente(
          "Observación obligatoria en recodificación (AccionesLogotipos.cs:1793-1798).",
          `Recodificación de ${r.cveLogo.trim()} (${norm(r.deSucursal)}) desde la plataforma`,
        ),
    celular: conValor(0),
    correo: conValor(""),
    opcionTamano: pendiente("OpcionTamano del original: no viaja en el índice de logotipos."),
    colorRibete: conValor(""),
    idTipoVinil: conValor(0),
    xmlPosiciones: pendiente(
      "@xmlPosiciones (XML, sin default): aún no se arma para la recodificación.",
    ),
    xmlContorno: pendiente(
      "@xmlContorno (XML, sin default): aún no se arma para la recodificación.",
    ),
    cargo: conValor({
      articulo: r.impreso ? "LG013A" : "LG012A",
      motivo: MOTIVO_CARGO_RECODIFICACION,
    }),
    autorizaAlInstante: conValor(r.autorizaAlInstante ?? null),
    escritura: pendiente(
      "Sin camino de escritura al NT: la solicitud viaja sólo en el JSON del plan.",
    ),
  };
}
