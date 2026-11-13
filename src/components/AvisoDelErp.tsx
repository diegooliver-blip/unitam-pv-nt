import { useEffect, useState } from "react";
import {
  bridge,
  textoDelAviso,
  tonoDelAviso,
  useEstadoDelBridge,
  VIVO_RECIENTE_MS,
} from "@/lib/erp/bridge-cliente";

/** En reposo (nadie tocó la pantalla desde el último dato), la salud del ERP
 *  se pregunta a lo más una vez cada 5 min. */
export const SALUD_EN_REPOSO_MS = 5 * 60_000;
/** Cuándo tocó o tecleó alguien por última vez (0 = nunca). */
let ultimaInteraccion = 0;
if (typeof window !== "undefined") {
  const marcar = () => {
    ultimaInteraccion = Date.now();
  };
  window.addEventListener("pointerdown", marcar, { capture: true, passive: true });
  window.addEventListener("keydown", marcar, { capture: true, passive: true });
}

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
  /* Si nadie consulta el ERP en un rato, la edad crece sola: pasado el umbral
   * de «en vivo» se pregunta la salud (barata) para que la pastilla diga la
   * verdad —en vivo otra vez, o sin conexión— en vez de envejecer. */
  const al = estado.modo === "vivo" ? estado.al : null;
  useEffect(() => {
    if (!al) return;
    const t = new Date(al).getTime();
    if (!Number.isFinite(t)) return;
    /* EN REPOSO, UNA CADA 5 MIN (cierre 2026-11-14): si nadie tocó la
     * pantalla desde el último dato, la salud no se pregunta a los 2 min
     * sino a los 5; la pastilla dice «conectado · último dato hace N»
     * mientras tanto, que es verdad. Con alguien atendiendo, a los 2 min. */
    const enReposo = ultimaInteraccion < t;
    const id = setTimeout(
      () => void bridge.salud().catch(() => undefined),
      enReposo
        ? Math.max(SALUD_EN_REPOSO_MS, t + SALUD_EN_REPOSO_MS - Date.now())
        : Math.max(15_000, t + VIVO_RECIENTE_MS - Date.now()),
    );
    return () => clearTimeout(id);
  }, [al]);
  const texto = textoDelAviso(estado, ahora);
  const tono = tonoDelAviso(estado, ahora);
  if (!texto) return null;
  return (
    <span
      className="armazon__pie-aviso pop-in"
      role="status"
      data-testid="aviso-erp"
      data-modo={estado.modo}
      data-tono={tono ?? undefined}
    >
      {texto}
    </span>
  );
}
