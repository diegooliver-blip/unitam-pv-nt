import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/* Escena · el paso que sale y el que llega.
 *
 *   <Escena clave={paso} direccion="adelante">{…}</Escena>
 *
 * Mientras `clave` no cambie, los hijos se re-renderizan en el mismo lugar y
 * conservan su estado. Cuando cambia, el paso viejo se congela con lo último
 * que mostró y se va (a la izquierda al avanzar, a la derecha al volver), y
 * el nuevo llega del lado contrario; ~620 ms con easing expo.
 *
 * EL TRANSFORM VIVE SOLO EN `.tela-escena__paso`, y solo mientras anima: al
 * terminar pasa a `data-fase="quieto"` sin transform residual. Aun así, los
 * modales `position: fixed` de un paso deben ir por <SobreLaPantalla> (portal
 * al <body>), porque durante los 620 ms el paso SÍ tiene transform. */

type Direccion = "adelante" | "atras";
type Capa = { clave: string; hijos: ReactNode; fase: "entra" | "sale" | "quieto"; dir: Direccion };

const DURACION_MS = 620;

/* LA CAPA QUE SALE NO ACTÚA (auditoría, 2026-11-12). Durante los 620 ms la
 * capa vieja sigue montada y re-renderiza con el contexto: al levantar, la
 * capa «cerrar» se vuelve a pintar como comprobante y su envío al punto de
 * venta salía solo, dos veces. `inert` no detiene efectos; esto sí: lo que
 * manda o festeja pregunta `useEnCapaQueSale()` y se queda quieto. */
const CapaQueSale = createContext(false);
export const useEnCapaQueSale = () => useContext(CapaQueSale);

export function Escena({
  clave,
  direccion = "adelante",
  children,
  className,
}: {
  clave: string;
  direccion?: Direccion;
  children: ReactNode;
  className?: string;
}) {
  const [capas, setCapas] = useState<Capa[]>([
    { clave, hijos: children, fase: "quieto", dir: direccion },
  ]);
  /* Una Escena dentro de una capa que sale también sale toda. */
  const padreSale = useEnCapaQueSale();
  const anterior = useRef(clave);
  // Lo último que mostró el paso vivo: es lo que se congela cuando se va.
  const ultimos = useRef<ReactNode>(children);
  useEffect(() => {
    ultimos.current = children;
  });
  // Con movimiento reducido no hay transición: el paso viejo se va en el acto
  // (si no, durante 620 ms hay dos copias vivas en el DOM, p. ej. el comprobante).
  const reducido = useRef(false);
  useEffect(() => {
    reducido.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  // Al cambiar la clave: la vieja sale congelada, la nueva entra.
  if (anterior.current !== clave) {
    const viejo = anterior.current;
    anterior.current = clave;
    if (reducido.current) {
      setCapas([{ clave, hijos: children, fase: "quieto", dir: direccion }]);
    } else {
      const siguen = capas
        .filter((c) => c.clave !== clave)
        .map((c) => ({
          ...c,
          hijos: c.clave === viejo ? ultimos.current : c.hijos,
          fase: "sale" as const,
          dir: direccion,
        }));
      setCapas([...siguen, { clave, hijos: children, fase: "entra", dir: direccion }]);
    }
  }

  useEffect(() => {
    if (!capas.some((c) => c.fase !== "quieto")) return;
    const id = window.setTimeout(() => {
      setCapas((cs) =>
        cs.filter((c) => c.fase !== "sale").map((c) => ({ ...c, fase: "quieto" as const })),
      );
    }, DURACION_MS);
    return () => window.clearTimeout(id);
  }, [capas]);

  return (
    <div className={className ? `tela-escena ${className}` : "tela-escena"}>
      {capas.map((c) => {
        const viva = c.clave === clave;
        return (
          <div
            key={c.clave}
            className="tela-escena__paso"
            data-fase={c.fase}
            data-direccion={c.dir}
            aria-hidden={viva ? undefined : true}
            inert={viva ? undefined : true}
          >
            {/* Siempre el mismo Provider (sólo cambia el valor): la capa no se
             * desmonta al pasar de viva a la que sale. */}
            <CapaQueSale.Provider value={!viva || padreSale}>
              {viva ? children : c.hijos}
            </CapaQueSale.Provider>
          </div>
        );
      })}
    </div>
  );
}
