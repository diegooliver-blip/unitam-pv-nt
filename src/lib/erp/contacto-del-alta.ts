/* CONTACTO PARA LA AUTORIZACIÓN DEL LOGOTIPO NUEVO · celular y correo del alta.
 *
 * El alta de un logotipo manda `celular` y `correo` (Spu_SolLogInsertaNvoLog,
 * parámetros 18 y 19) para que el CLIENTE autorice el diseño. Con la casilla
 * SMS o Correo marcada, el ERP no deja pasar un contacto inservible:
 *
 * Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:1906-1951
 *   if (this.uickSMS.Checked) {
 *     if (this.uiEmail.Text.Trim() == "" || this.uiCelular.GetValueAsDecimal() != 0) {
 *       if (celular == 0)            "Debe capturar el Número de Celular para el envío de SMS"
 *       if (celular.Length < 10)     "Número de Celular debe de contener 10 números"
 *       if (ChecaListaNegra(celular)) "Número de Celular se encuentra en la lista negra" } }
 *   if (this.uickCorreo.Checked) {
 *     if (celular == 0 || this.uiEmail.Text.Trim() != "") {
 *       if (correo == "")             "Debe capturar el Correo Electrónico"
 *       if (correo.Contains("unitam") || correo.Contains("uniformesdetampico")) "Correo Electrónico no válido" } }
 *
 * HUECOS DEL ERP, REPORTADOS (no se replican en silencio):
 *  1. Con SMS marcado, celular en 0 y correo escrito, la guarda externa
 *     (`correo == "" || celular != 0`) es falsa y NO se valida nada: el alta sale
 *     con SMS y sin celular. Lo mismo, al revés, con Correo. Aquí se replica
 *     igual (decisión de una persona) y se avisa con `huecoDelErp`.
 *  2. «menos de 10» deja pasar 11 o más dígitos. Se replica.
 *  3. `Contains` distingue mayúsculas: «@UNITAM.com» pasa en el ERP. Aquí se
 *     rechaza también (mismo criterio que `correoInterno` de `sat.ts`): es más
 *     duro, nunca más blando.
 *  4. La lista negra (`Spu_ListaNegra`, LogosModel.cs:321-324) vive en la base:
 *     PENDIENTE. Sin la respuesta, el resultado de esa revisión es «no se sabe». */

import { correoInterno } from "@/lib/sat";

export type ContactoDelAlta = {
  sms: boolean;
  correoMarcado: boolean;
  celular: string;
  correo: string;
  /** Respuesta de Spu_ListaNegra para este celular; `null` = no se preguntó. */
  enListaNegra: boolean | null;
};

export type FaltaDeContacto = { id: string; que: string; bloquea: boolean };

const digitos = (s: string): string => s.replace(/\D/g, "");

export function faltaDeContacto(c: ContactoDelAlta): FaltaDeContacto[] {
  const out: FaltaDeContacto[] = [];
  const cel = digitos(c.celular);
  const celularCero = Number(cel || "0") === 0;
  const correo = c.correo.trim();

  if (c.sms) {
    if (correo === "" || !celularCero) {
      if (celularCero)
        out.push({
          id: "sin-celular",
          que: "Para avisarle por mensaje al cliente falta su número de celular.",
          bloquea: true,
        });
      else if (cel.length < 10)
        out.push({
          id: "celular-corto",
          que: "El celular debe tener 10 números.",
          bloquea: true,
        });
      else if (c.enListaNegra === true)
        out.push({
          id: "lista-negra",
          que: "Ese celular está en la lista negra: pide otro número al cliente.",
          bloquea: true,
        });
      else if (c.enListaNegra === null)
        out.push({
          id: "lista-negra-sin-revisar",
          que: "No se pudo revisar si el celular está en la lista negra (PENDIENTE: consulta Spu_ListaNegra).",
          bloquea: false,
        });
    } else {
      out.push({
        id: "hueco-sms-sin-celular",
        que: "Va marcado para mensaje pero sin celular; el sistema anterior lo deja pasar porque hay correo.",
        bloquea: false,
      });
    }
  }

  if (c.correoMarcado) {
    if (celularCero || correo !== "") {
      if (correo === "")
        out.push({ id: "sin-correo", que: "Falta el correo del cliente.", bloquea: true });
      else if (correoInterno(correo))
        out.push({
          id: "correo-interno",
          que: "Ese correo es de la empresa: tiene que ser el del cliente, que es quien autoriza.",
          bloquea: true,
        });
    } else {
      out.push({
        id: "hueco-correo-vacio",
        que: "Va marcado para correo pero sin correo; el sistema anterior lo deja pasar porque hay celular.",
        bloquea: false,
      });
    }
  }
  return out;
}

export const contactoBloquea = (f: readonly FaltaDeContacto[]): boolean => f.some((x) => x.bloquea);
