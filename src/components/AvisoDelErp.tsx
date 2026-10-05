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
