/* CAMBIAR UN LOGOTIPO QUE YA EXISTE ES RECODIFICARLO (Diego, 2026-10-23).
 *
 * Órdenes de Diego en el estudio de bordado:
 *  A1 · Un escalado distinto (otro tamaño o una medida escrita a mano) o un
 *       cambio de hilos sobre un logotipo YA EXISTENTE (del índice, con clave)
 *       es una NUEVA RECODIFICACIÓN, y se cobra y viaja como tal con la regla
 *       de precio que ya existe (`recodificacion.ts`: LG012A bordado / LG013A
 *       impreso a precio de lista, una vez por logotipo y pedido).
 *  A2 · Si el logotipo es de OTRA sucursal, tamaño e hilos NO se editan: se
 *       ven deshabilitados con la razón.
 *
 * ── LO QUE DICE EL ERP ────────────────────────────────────────────────────
 *  · Recodificar en la MISMA sucursal (`@MismaTienda=1`) da clave = original +
 *    letra A-Z (`Spu_SolLogGeneraRecodificacion` vivo, ~66-110;
 *    conocimiento/negocio/recodificacion.md §a). Por eso la recodificación por
 *    cambio se marca con `deSucursal` = la sucursal del pedido.
 *  · B9 · Una recodificación de otra tienda sólo admite cambio de color, no de
 *    medidas (`Usp_VerificaModRecos:33-35`, recodificacion.md §b). Diego va más
 *    lejos (A2): tampoco hilos, porque cambiarlos sería una digitalización nueva.
 *  A3 · (Diego, 2026-11-12) Un logotipo que entra por «Comprar otra vez» es
 *       RECODIFICACIÓN con la medida de la compra anterior (`deCompra`):
 *       tamaño, medida y técnica NO se cambian; hilos y textos sí.
 *  · Cambiar la TÉCNICA es otra regla (D2 de `digitalizacion.ts`): cobra
 *    digitalización y no se marca además como recodificación, para no cobrar
 *    dos veces el mismo arte.
 *
 * Puro. Eval: evals/datos/reglas-recodificacion-por-cambio.ts. */

import type { Eleccion } from "@/lib/calculo";
import type { Recodificar } from "@/lib/erp/recodificacion";
import { sucursalDelEnvio } from "@/lib/erp/identidad";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";

const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

export type CambiosDelLogo = { escala: boolean; hilos: boolean };

/** Un logotipo del índice (con clave), no el arte que trajo el cliente. */
export const esLogoExistente = (e: Pick<Eleccion, "modo" | "arteDelCliente" | "logo">) =>
  e.modo === "imagen" && !e.arteDelCliente && Boolean(e.logo.trim());

/** El logotipo es de otra sucursal y se recodifica de allá (AvisoDeRecodificacion).
 *  La recodificación POR CAMBIO no cuenta: ésa nace en esta sucursal. La de
 *  «Comprar otra vez» tampoco: tiene su propia regla (A3, `esDeCompra`). */
export const esDeOtraSucursal = (recodificar: Recodificar | null | undefined): boolean =>
  Boolean(
    recodificar && !recodificar.porCambio && !recodificar.deCompra && norm(recodificar.deSucursal),
  );

/** El logotipo entró por «Comprar otra vez» como recodificación con su medida (A3). */
export const esDeCompra = (recodificar: Recodificar | null | undefined): boolean =>
  Boolean(recodificar && !recodificar.porCambio && recodificar.deCompra);

/** «Ancho × Largo cm» de la medida guardada, o null si no se conoce (C45:
 *  sale de `medida-del-logotipo-cm`). */
export const medidaEnTexto = (arte: Eleccion["arte"] | null | undefined): string | null =>
  arte?.anchoCm != null && arte.altoCm != null && arte.anchoCm > 0 && arte.altoCm > 0
    ? medidaCm({ ancho: arte.anchoCm, largo: arte.altoCm })
    : null;

/** Texto del bloqueo de «Comprar otra vez» (A3). */
export const motivoBloqueoDeCompra = (
  r: Recodificar,
  arte: Eleccion["arte"] | null | undefined,
) => {
  const c = r.deCompra!;
  const m = medidaEnTexto(arte);
  return `Viene de la compra ${String(c.serie).trim()}-${String(c.folio).trim()}: es recodificación de ${r.cveLogo.trim()} con su medida original (${m ?? "medida del original pendiente"}); la medida no se cambia.`;
};

/** Texto corto del bloqueo (A2), igual en tamaño e hilos. */
export const motivoBloqueoOtraSucursal = (r: Pick<Recodificar, "cveLogo" | "deSucursal">) =>
  `${r.cveLogo.trim()} es de la sucursal ${norm(r.deSucursal)}: no se cambia tamaño ni hilos. Si se cambiaran, tendría que cobrarse como una digitalización nueva.`;

export type EdicionDelLogo =
  | { tamano: true; tecnica: true; hilos: true; motivo: null }
  | { tamano: false; tecnica: boolean; hilos: boolean; motivo: string };

/** ¿Se pueden editar tamaño (y medida), técnica e hilos de esta elección?
 *  A2 · otra sucursal: sólo la técnica (DEFINIDO 2026-10-23: «sin tamaño ni
 *  hilos»; cambiarla se cobra como digitalización). A3 · «Comprar otra vez»:
 *  sólo hilos (y textos). */
export function edicionDelLogo(e: Pick<Eleccion, "recodificar" | "arte">): EdicionDelLogo {
  const r = e.recodificar;
  if (r && esDeCompra(r))
    return { tamano: false, tecnica: false, hilos: true, motivo: motivoBloqueoDeCompra(r, e.arte) };
  if (r && esDeOtraSucursal(r))
    return { tamano: false, tecnica: true, hilos: false, motivo: motivoBloqueoOtraSucursal(r) };
  return { tamano: true, tecnica: true, hilos: true, motivo: null };
}

/** MEDIDA CONGELADA (Diego, 2026-11-14): un logotipo cuyo tamaño no se cambia
 *  (A2 otra sucursal, A3 «Comprar otra vez») y que YA tiene medida NUNCA cambia
 *  de medida ni de escalón al moverlo de posición. La sugerida de la posición
 *  nueva lo llevaba de 8.4×2.5 a 18.3×5.5 cm al pasar LN14787B a la espalda, y
 *  la hoja decía a la vez «no se cambia tamaño» y «Se cobra una digitalización
 *  · Cambio de tamaño chico→mediano». */
export const medidaCongelada = (e: Pick<Eleccion, "recodificar" | "arte">): boolean =>
  !edicionDelLogo(e).tamano &&
  e.arte?.anchoCm != null &&
  e.arte.altoCm != null &&
  e.arte.anchoCm > 0 &&
  e.arte.altoCm > 0;

/** El número de una tarjeta Chico/Mediano/Grande. Con la medida congelada, la
 *  tarjeta del escalón que se cobra dice la medida CONGELADA («8.5 × 2.6 cm») y
 *  las demás ningún número: «Chico 18.3 cm» junto a un logotipo de 8.5 × 2.6
 *  que no se puede cambiar era una medida que no se va a bordar (2026-11-14).
 *  Sin congelar, la del escalón (`delEscalon`). */
export const numeroDeLaTarjeta = (
  e: Pick<Eleccion, "recodificar" | "arte" | "tamano">,
  tamanoDeLaTarjeta: Eleccion["tamano"],
  delEscalon: string | null,
): string | null =>
  medidaCongelada(e) ? (e.tamano === tamanoDeLaTarjeta ? medidaEnTexto(e.arte) : null) : delEscalon;

/** El arte sigue con la medida registrada del logotipo en el ERP (REV-6). */
export const conLaMedidaDelErp = (
  a: Pick<NonNullable<Eleccion["arte"]>, "anchoCm" | "altoCm" | "medidaDelErp"> | null | undefined,
): boolean =>
  Boolean(
    a?.medidaDelErp && a.anchoCm === a.medidaDelErp.anchoCm && a.altoCm === a.medidaDelErp.altoCm,
  );

/** Qué se le cambió a un logotipo existente respecto de como se eligió (A1).
 *  Escala: otro tamaño que el de la clave (`origenDeLaClave`) o una medida
 *  fijada a mano. Hilos: algún área con hilo puesto a mano o agregada (lo
 *  «sugerido» es la lectura del arte, no un cambio). */
export function cambiosDelLogo(e: Eleccion): CambiosDelLogo {
  if (!esLogoExistente(e)) return { escala: false, hilos: false };
  const o = e.origenDeLaClave;
  /* La medida SUGERIDA la pone el sistema (`medidaSugerida`), no quien
   * atiende: no es un cambio. Con ella, «Comprar otra vez» sin tocar nada
   * cobraba una recodificación y daba una clave nueva (PB453 → PB510,
   * entrenamiento de pedidos, 2026-10-27). */
  /* Ni la medida REGISTRADA en el ERP (bitácora REV-6, 2026-12-04): el
   * logotipo existente entra con ella (`medidaDelErp`) y mientras no se toque
   * es el mismo logotipo, no una recodificación. */
  const escala = Boolean(
    (o && o.tamano !== e.tamano) ||
    (e.arte?.medidaFijada && !e.arte.medidaSugerida && !conLaMedidaDelErp(e.arte)),
  );
  const hilos = Boolean(e.mapaHilos?.areas.some((a) => a.origen !== "sugerido"));
  return { escala, hilos };
}

const QUE_CAMBIO = (c: CambiosDelLogo) =>
  [c.escala ? "tamaño" : "", c.hilos ? "hilos" : ""].filter(Boolean).join(" e ");

export const observacionPorCambio = (cveLogo: string, c: CambiosDelLogo) =>
  `Recodificación de ${cveLogo.trim()} por cambio de ${QUE_CAMBIO(c)}`;

/** Marca (o desmarca) la recodificación por cambio. Se llama en cada
 *  `setEleccion`: si el cambio se deshace, la recodificación se va con él. */
export function conRecodificacionPorCambio(e: Eleccion, impreso: boolean): Eleccion {
  /* Otra sucursal o «Comprar otra vez»: ya es recodificación, nunca «por cambio». */
  if (esDeOtraSucursal(e.recodificar) || esDeCompra(e.recodificar)) return e;
  const c = cambiosDelLogo(e);
  const cambioDeTecnica = Boolean(e.origenDeLaClave && e.origenDeLaClave.tipo !== e.tipo);
  const toca = (c.escala || c.hilos) && !cambioDeTecnica;
  if (!toca) {
    if (!e.recodificar?.porCambio) return e;
    const { recodificar: _fuera, ...resto } = e;
    return resto as Eleccion;
  }
  const previa = e.recodificar?.porCambio ? e.recodificar : null;
  const auto = previa ? observacionPorCambio(previa.cveLogo, previa.porCambio!) : "";
  const observacion =
    previa?.observacion && previa.observacion !== auto
      ? previa.observacion
      : observacionPorCambio(e.logo, c);
  return {
    ...e,
    recodificar: {
      deSucursal: sucursalDelEnvio(),
      cveLogo: e.logo.trim(),
      impreso,
      porCambio: { escala: c.escala, hilos: c.hilos },
      observacion,
    },
  };
}

/** Lo que se dice en el estudio cuando la elección ya es recodificación. */
export const avisoDeNuevaRecodificacion = (r: Recodificar) =>
  r.porCambio
    ? `Cambiaste ${QUE_CAMBIO(r.porCambio)} de ${r.cveLogo}: se registra como NUEVA RECODIFICACIÓN, sin costo (la recodificación es gratis siempre).`
    : null;
