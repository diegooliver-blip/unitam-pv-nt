import { useEstadoDelBridge } from "@/lib/erp/bridge-cliente";

/* LA PASTILLA DEL ERP (v41) · vive en el pie del armazón, nunca en el header.
 *
 * Solo aparece cuando el bridge está configurado y NO responde: si hay copia
 * guardada dice de qué hora son los datos; si no, solo «ERP sin conexión».
 * Sin `VITE_ERP_BRIDGE_URL`, o con el ERP vivo, no pinta nada: la plataforma
 * se ve exactamente como antes. Entra con opacidad, sin mover lo demás.
 */
/** DE DÓNDE SALEN LAS PARTES DE LA PRENDA (v42) · el mismo criterio: sin ERP
 *  no pinta nada (la pantalla queda como siempre); con ERP dice, en una línea
 *  discreta, si las regiones y posiciones son en vivo o de la copia. */
export function OrigenDelErp({ origen }: { origen: "vivo" | "copia" | "simulado" | null }) {
  if (!origen) return null;
  const texto =
    origen === "vivo"
      ? "Partes y posiciones del ERP · en vivo"
      : origen === "copia"
        ? "Partes y posiciones del ERP · copia de la última consulta"
        : "Partes y posiciones del ERP · modo de prueba";
  return (
    <p
      className="mt-1 text-[11px] leading-snug text-muted-foreground pop-in"
      role="status"
      data-testid="origen-posiciones-erp"
      data-origen={origen}
    >
      {texto}
    </p>
  );
}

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
