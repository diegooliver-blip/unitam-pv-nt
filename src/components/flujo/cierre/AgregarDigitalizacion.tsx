import { HojaDigitalizacion } from "@/components/flujo/DigitalizacionDelCatalogo";

/* PUENTE DE «AGREGAR DIGITALIZACIÓN» EN EL RESUMEN (comentario 6, P6-R4).
 *
 * ESTE ES EL ÚNICO PUNTO DONDE SE CONECTA LA VENTANA DE SOLICITUDES.
 * Hoy abre `HojaDigitalizacion` (la del catálogo), que agrega la digitalización
 * como servicio dentro del pedido. Cuando exista
 * `@/components/solicitudes/VentanaDeSolicitudes` (props `abierta`, `onCerrar`,
 * `origen="resumen"`), el orquestador:
 *   1. pone `USAR_VENTANA_DE_SOLICITUDES = true`;
 *   2. sustituye el cuerpo marcado «PUNTO DE MONTAJE» por
 *        const Ventana = lazy(() => import("@/components/solicitudes/VentanaDeSolicitudes")
 *          .then((m) => ({ default: m.VentanaDeSolicitudes })));
 *        <Suspense fallback={null}><Ventana abierta onCerrar={onCerrar} origen="resumen" /></Suspense>
 * No se deja escrito el `import()` porque el módulo todavía no existe en esta
 * rama y el compilador lo rechazaría. Quien llama (`AgregarAlResumen`) no cambia. */
export const USAR_VENTANA_DE_SOLICITUDES = false;

export function AgregarDigitalizacion({
  onCerrar,
  onListo,
}: {
  /** Se cerró sin agregar nada. */
  onCerrar: () => void;
  /** Se agregó la digitalización al pedido. */
  onListo: () => void;
}) {
  /* PUNTO DE MONTAJE · hoy, la hoja del catálogo en ventana. */
  return (
    <div data-testid="resumen-agregar-digitalizacion" data-ventana="hoja-del-catalogo">
      <HojaDigitalizacion onCerrar={onCerrar} onListo={onListo} />
    </div>
  );
}
