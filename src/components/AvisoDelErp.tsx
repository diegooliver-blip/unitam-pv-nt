import { useEffect, useState } from "react";
import { textoDelAviso, useEstadoDelBridge } from "@/lib/erp/bridge-cliente";

/* LA PASTILLA DEL ERP (v41) · vive en el pie del armazón, nunca en el header.
 *
 * v44 · dice SIEMPRE de dónde salen los datos y de cuándo, si el bridge está
 * configurado: «ERP en vivo · hace 12 s», «ERP sin conexión · copia de las
 * 10:42» o «ERP sin conexión». La edad se refresca cada 10 s. Sin
 * `VITE_ERP_BRIDGE_URL` (o antes de la primera consulta) no pinta nada: la
 * plataforma se ve exactamente como antes. Entra con opacidad, sin mover lo demás.
 * El texto sale de `textoDelAviso` (bridge-cliente.ts), probado sin DOM.
 */
/** DE DÓNDE SALEN LAS PARTES DE LA PRENDA (v42; auditoría UX #9). En vivo,
 *  o sin ERP, no pinta nada: es lo normal y no hace falta decirlo. Con la
 *  copia de la última consulta o en modo de prueba, un punto ámbar junto al
 *  título, con el motivo en el tooltip (y para lectores de pantalla). */
export function OrigenDelErp({ origen }: { origen: "vivo" | "copia" | "simulado" | null }) {
  if (!origen || origen === "vivo") return null;
  const texto =
    origen === "copia"
      ? "Partes y posiciones del ERP · copia de la última consulta"
      : "Partes y posiciones del ERP · modo de prueba";
  return (
    <span
      className="ml-2 inline-block size-2 shrink-0 rounded-full bg-warning align-middle pop-in"
      role="img"
      aria-label={texto}
      title={texto}
      data-testid="origen-posiciones-erp"
      data-origen={origen}
    />
  );
}

export function AvisoDelErp() {
  const estado = useEstadoDelBridge();
  const [ahora, setAhora] = useState(() => Date.now());
  const vivo = estado.modo === "vivo";
  useEffect(() => {
    if (!vivo) return;
    setAhora(Date.now());
    const id = setInterval(() => setAhora(Date.now()), 10_000);
    return () => clearInterval(id);
  }, [vivo, estado]);
  const texto = textoDelAviso(estado, ahora);
  if (!texto) return null;
  return (
    <span
      className="armazon__pie-aviso pop-in"
      role="status"
      data-testid="aviso-erp"
      data-modo={estado.modo}
    >
      {texto}
    </span>
  );
}
