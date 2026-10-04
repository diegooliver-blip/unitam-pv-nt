import { useEstadoDelBridge } from "@/lib/erp/bridge-cliente";

/* LA PASTILLA DEL ERP (v41) · vive en el pie del armazón, nunca en el header.
 *
 * Solo aparece cuando el bridge está configurado y NO responde: si hay copia
 * guardada dice de qué hora son los datos; si no, solo «ERP sin conexión».
 * Sin `VITE_ERP_BRIDGE_URL`, o con el ERP vivo, no pinta nada: la plataforma
 * se ve exactamente como antes. Entra con opacidad, sin mover lo demás.
 */
export function AvisoDelErp() {
  const estado = useEstadoDelBridge();
  if (estado.modo !== "copia" && estado.modo !== "caido") return null;
  const hora =
    estado.modo === "copia"
      ? new Date(estado.al).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })
      : null;
  return (
    <span className="armazon__pie-aviso pop-in" role="status" data-testid="aviso-erp">
      {hora ? `ERP sin conexión · datos de la última consulta ${hora}` : "ERP sin conexión"}
    </span>
  );
}
