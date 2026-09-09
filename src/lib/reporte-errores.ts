// Reporte de errores de runtime del cliente. Punto único de salida: si más
// adelante se conecta Sentry / el panel interno de UNITAM, se cambia solo aquí.
type ErrorHook = (payload: {
  message: string;
  stack: string | undefined;
  context: Record<string, unknown>;
}) => void;

declare global {
  interface Window {
    __unitamReportError?: ErrorHook;
  }
}

export function reportarError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;

  const err = error instanceof Error ? error : new Error(String(error));
  console.error("[UNITAM]", err.message, context);

  try {
    window.__unitamReportError?.({
      message: err.message,
      stack: err.stack,
      context,
    });
  } catch {
    // Nunca dejar que el reporte de errores rompa la pantalla de error.
  }
}
