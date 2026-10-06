/* DIGITALIZACIÓN DEL NT · qué logotipo se puede cobrar y con qué SKU.
 *
 * Dos reglas del ERP que deciden lo que se manda al NT en `pDigitalizaciones`
 * y en la partida de servicio DIGIT*. Funciones puras: entran los campos del
 * catálogo de logotipos, sale la decisión con su motivo en palabras de
 * mostrador. Rutas relativas a `~/Documents/NT-ventas`. */

/* ── 1. EsDupli: el «tipo de cobro» del logotipo ───────────────────────────
 * BD/Stored Procedures/Spu_solLogObtieneLogos.sql:16
 *   case when ISNULL(lo.Duplicado, '') <> '' Then 1
 *        when SUBSTRING(lo.cve_tamano, 1, 3) = 'LGF' Then 2
 *        When lo.cve_tamano = 'LG020A' Then 3 Else 0 End EsDupli
 * El orden importa: un duplicado de fotobotón es 1, no 2. */
export type EsDupli = 0 | 1 | 2 | 3;

export function esDupliDe(logo: { duplicado: string | null; cveTamano: string | null }): EsDupli {
  if ((logo.duplicado ?? "") !== "") return 1;
  const t = logo.cveTamano ?? "";
  if (t.substring(0, 3) === "LGF") return 2;
  if (t === "LG020A") return 3;
  return 0;
}

/* ── 2. Qué SKU de digitalización acepta cada logotipo ──────────────────────
 * Unitam.UI/Pedidos/UscServicioEdit.cs:337-365 (ValidaDig), repetido literal
 * en Unitam.UI/Facturas/UscLogos.cs:126-155:
 *   if (item.ID == "DIGITALIZAFOTST" && this.EsDupli != 2) "El logo no es Fotobotón"
 *   if (item.ID == "DIGITALIZAPREFE" && this.EsDupli != 1) "...no se puede asignar en preferencial"
 *   if (item.ID == "DIGITALIZAC3DST" && this.EsDupli != 3) "...no se puede asignar en cobro de 3D"
 *   if (item.ID == "DIGITALIZACION"  && this.EsDupli == 3) "El logo 3D no se puede asignar en cobro normal"
 * No es simétrico: los tres primeros EXIGEN su tipo; el normal sólo prohíbe el 3D.
 *
 * HUECO DEL ERP, REPORTADO: `EsDupli` no llega a la base (`<Digit><Item logo=…/>`,
 * PedidosCRUDRepository.cs:421-440). La regla vive sólo en pantalla. */
export const SKUS_DE_DIGITALIZACION = [
  "DIGITALIZACION",
  "DIGITALIZAPREFE",
  "DIGITALIZAFOTST",
  "DIGITALIZAC3DST",
] as const;
export type SkuDeDigitalizacion = (typeof SKUS_DE_DIGITALIZACION)[number];

export type DecisionSku = { admite: boolean; motivo: string };

export function skuAdmiteLogo(sku: SkuDeDigitalizacion, esDupli: EsDupli): DecisionSku {
  switch (sku) {
    case "DIGITALIZAFOTST":
      return esDupli === 2
        ? { admite: true, motivo: "Es un fotobotón: se cobra con la digitalización de fotobotón." }
        : {
            admite: false,
            motivo: "Este logotipo no es fotobotón; no se cobra con esa digitalización.",
          };
    case "DIGITALIZAPREFE":
      return esDupli === 1
        ? {
            admite: true,
            motivo: "Es un logotipo duplicado: entra en la digitalización preferencial.",
          }
        : {
            admite: false,
            motivo:
              "Sólo los logotipos duplicados de otro entran en la digitalización preferencial.",
          };
    case "DIGITALIZAC3DST":
      return esDupli === 3
        ? { admite: true, motivo: "Es gorra 3D: se cobra con la digitalización de 3D." }
        : { admite: false, motivo: "Este logotipo no es de gorra 3D; no va en el cobro de 3D." };
    case "DIGITALIZACION":
      return esDupli === 3
        ? {
            admite: false,
            motivo: "Un logotipo de gorra 3D no va en la digitalización normal: lleva la de 3D.",
          }
        : { admite: true, motivo: "Entra en la digitalización normal." };
  }
}

/** Los SKU que el NT acepta para un logotipo, en el orden de la lista. */
export const skusAdmitidos = (esDupli: EsDupli): SkuDeDigitalizacion[] =>
  SKUS_DE_DIGITALIZACION.filter((s) => skuAdmiteLogo(s, esDupli).admite);

/* ── 3. ¿Este logotipo del catálogo todavía debe su digitalización? ────────
 * El buscador del servicio de digitalización sólo ofrece logotipos NUEVOS,
 * de la sucursal, y NO cobrados:
 * BD/Stored Procedures/Spu_solLogObtieneLogos.sql:21
 *   ... and lo.cve_sucursal = @sucursal and lo.Tipo = 'N' and isnull(lo.cobrado, 'N') = 'N'
 * `cobrado = 'S'` lo ponen la factura y la asignación (spu_GenerarFactPed.sql:642-644,
 * Spu_AsignarPedido.sql:37-39). Ojo: el SP trata NULL como 'N' (se puede cobrar),
 * mientras la pantalla de solicitudes pinta el vacío como «ANTIGUO»
 * (Unitam.Core/SolicitudLogotipos/DTO/LogosGeneral.cs:44). Aquí manda el SP, que
 * es lo que decide qué se puede ligar al cobro; la diferencia queda reportada. */
export type LogoParaCobro = {
  tipo: string | null; // pvcatlogotipos.Tipo: N nuevo, R recodificación, M modificación
  cobrado: string | null; // pvcatlogotipos.cobrado: S, N o NULL
  cveSucursal: string;
};

export type DeudaDeDigitalizacion =
  | { estado: "por-cobrar"; motivo: string }
  | { estado: "no-se-cobra"; motivo: string }
  | { estado: "no-se-sabe"; motivo: string };

export function deudaDeDigitalizacion(
  logo: LogoParaCobro | null,
  sucursalDelPedido: string,
): DeudaDeDigitalizacion {
  if (!logo || logo.tipo == null)
    return {
      estado: "no-se-sabe",
      motivo:
        "No sabemos si este logotipo ya se cobró: el catálogo no trajo su tipo ni su estado de cobro.",
    };
  if (logo.cveSucursal.trim().toUpperCase() !== sucursalDelPedido.trim().toUpperCase())
    return {
      estado: "no-se-cobra",
      motivo: "Es de otra sucursal: su digitalización no se cobra desde aquí.",
    };
  if (logo.tipo.trim().toUpperCase() !== "N")
    return {
      estado: "no-se-cobra",
      motivo:
        "No es un logotipo nuevo (recodificación o modificación): no se cobra digitalización.",
    };
  if ((logo.cobrado ?? "N").trim().toUpperCase() !== "N")
    return { estado: "no-se-cobra", motivo: "Su digitalización ya se cobró en otro pedido." };
  return {
    estado: "por-cobrar",
    motivo: "Es un logotipo nuevo y su digitalización todavía no se cobra: va en este pedido.",
  };
}
