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

import { pendiente, conValor, type Campo } from "@/lib/alta-nt/contrato";
import { SUCURSAL_DEL_ENVIO, USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";

/** Sucursal dueña de los logotipos del índice de la plataforma. */
export const SUCURSAL_DEL_INDICE = "NORTE";

/** El SP que recodifica (`Spu_SolLogGeneraRecodificacion.cs:12`; la base viva
 *  tiene además la `v2`, que es la que se leyó). */
export const SP_RECODIFICACION = "Spu_SolLogGeneraRecodificacion";

/** Lo que se marca en la elección cuando se aceptó recodificar. */
export type Recodificar = { deSucursal: string; cveLogo: string };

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
  sucursalDelPedido: string = SUCURSAL_DEL_ENVIO,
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

/** El cargo de la recodificación: SKU y monto PENDIENTES (ver arriba). */
export type CargoDeRecodificacion = {
  cveLogo: string;
  deSucursal: string;
  sku: null;
  monto: null;
  motivo: string;
};

export const MOTIVO_CARGO_RECODIFICACION =
  "El ERP no tiene artículo ni precio de recodificación (cobrar_digit='' / cobrado='S' en Spu_SolLogGeneraRecodificacionv2); falta que Diego defina SKU y monto.";

type ConRecodificar = { recodificar?: Recodificar | null | undefined };

/** Un cargo por logotipo recodificado en el pedido (la recodificación es del
 *  logotipo, no de cada prenda: una sola solicitud por clave). */
export function cargosDeRecodificacion(
  elecciones: Iterable<ConRecodificar>,
): CargoDeRecodificacion[] {
  const vistos = new Map<string, CargoDeRecodificacion>();
  for (const e of elecciones) {
    const r = e.recodificar;
    if (!r || !r.cveLogo.trim()) continue;
    const k = norm(r.cveLogo);
    if (!vistos.has(k))
      vistos.set(k, {
        cveLogo: r.cveLogo.trim(),
        deSucursal: norm(r.deSucursal),
        sku: null,
        monto: null,
        motivo: MOTIVO_CARGO_RECODIFICACION,
      });
  }
  return [...vistos.values()];
}

/** Los cargos de recodificación de TODO el pedido (carrito, cierre, PDF). */
export function recodificacionesDelPedido(
  partidas: readonly { renglones: readonly { elecciones: Record<string, ConRecodificar> }[] }[],
): CargoDeRecodificacion[] {
  return cargosDeRecodificacion(
    partidas.flatMap((p) => p.renglones.flatMap((r) => Object.values(r.elecciones))),
  );
}

/** El texto con que se nombra el cargo en pantalla y en papel. */
export const textoDelCargo = (c: CargoDeRecodificacion) =>
  `Recodificación de ${c.cveLogo} (de ${c.deSucursal})`;

/** La solicitud que viaja al NT ANTES del pedido: un `Spu_SolLogGeneraRecodificacion`
 *  por logotipo, con los parámetros reales del SP (`v2`, líneas 1-13). La clave
 *  que devuelve (`@cve_logo` OUTPUT) es la que el pedido usa en `pvPedKitLog`. */
export function solicitudDeRecodificacion(
  r: Recodificar,
  extra: { observacion?: string; art?: string; cveTipoTela?: string; tieneImagen?: boolean } = {},
): Record<string, Campo<unknown>> {
  const obs = (extra.observacion ?? "").trim();
  return {
    cve_logo: conValor(r.cveLogo.trim()),
    Sucursal: conValor(SUCURSAL_DEL_ENVIO),
    qgenera: conValor(USUARIO_DEL_ERP),
    MismaTienda: conValor(norm(r.deSucursal) === norm(SUCURSAL_DEL_ENVIO) ? 1 : 0),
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
    opcionTamano: pendiente("OpcionTamano del original: no viaja en el índice de logotipos."),
    cargo: pendiente(MOTIVO_CARGO_RECODIFICACION),
  };
}
