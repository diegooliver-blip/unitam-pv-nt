import { useEffect, useState } from "react";
import { consultarLogo } from "@/lib/relay-logo";
import { conTopeDelSondeo } from "@/lib/destino-de-subida";
import {
  acusesEntregados,
  acusesPendientes,
  alLlegarALaCola,
  cuantasEnLaCola,
  ponerEnLaCola,
  primeraVezQueLlega,
  sesionActualDelRelevo,
  sesionParaElFondo,
} from "@/lib/relevo-del-pedido";

/* LA TABLET NO DEJA DE ESCUCHAR MIENTRAS SIGA EN EL PEDIDO (auditoría
 * 2026-11-12). Al tocar «Sí, continuar al estudio» el código se cierra, pero
 * el cliente puede seguir mandando imágenes: antes se quedaban en el servidor
 * y caducaban sin que nadie se enterara. Este oyente sondea la sesión del
 * pedido mientras el código NO está en pantalla y le quede vida; lo que llega
 * entra a la cola («Agrega otro logotipo» lo enseña) y se avisa un momento.
 * Sin sesión del relevo no pregunta nada. */
const SONDEO_DE_FONDO_MS = 2500;
const AVISO_MS = 6000;

export function OyenteDelRelevo() {
  const [aviso, setAviso] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    let id = 0;
    const preguntar = async () => {
      const sesion = document.hidden ? null : sesionParaElFondo();
      if (sesion) {
        const acuse = acusesPendientes(sesion);
        try {
          const r = await conTopeDelSondeo(consultarLogo({ data: { sesion, acuse } }));
          acusesEntregados(sesion, acuse);
          /* La respuesta es de un pedido que ya se olvidó: no entra a éste. */
          if (r.listo && sesionActualDelRelevo() === sesion && primeraVezQueLlega(sesion, r.id)) {
            const dataUrl = await import("@/lib/entrada-de-imagen")
              .then(({ normalizarImagen }) => normalizarImagen(r.dataUrl, r.nombre))
              .then((n) => n.dataUrl)
              .catch(() => r.dataUrl);
            if (sesionActualDelRelevo() === sesion)
              ponerEnLaCola({ dataUrl, nombre: r.nombre, tratamiento: r.tratamiento });
          }
        } catch {
          /* Red intermitente: se vuelve a preguntar en la siguiente vuelta. */
        }
      }
      if (vivo) id = window.setTimeout(() => void preguntar(), SONDEO_DE_FONDO_MS);
    };
    id = window.setTimeout(() => void preguntar(), SONDEO_DE_FONDO_MS);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, []);

  /* El aviso sale con lo que entra a la cola mientras el código no está en
   * pantalla (con el código abierto, «¿Así está bien?» ya lo cuenta). */
  useEffect(
    () =>
      alLlegarALaCola(() => {
        const n = cuantasEnLaCola();
        setAviso(n > 0 && sesionParaElFondo() ? n : null);
      }),
    [],
  );
  useEffect(() => {
    if (aviso === null) return;
    const t = window.setTimeout(() => setAviso(null), AVISO_MS);
    return () => window.clearTimeout(t);
  }, [aviso]);

  if (aviso === null) return null;
  return (
    <div
      role="status"
      data-testid="aviso-llego-del-celular"
      className="pop-in fixed bottom-4 left-1/2 z-[71] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-success bg-card px-4 py-2.5 text-center shadow-lg"
    >
      <p className="text-[13px] font-semibold text-foreground">
        {aviso === 1
          ? "Llegó otro logotipo del celular (1 en espera)."
          : `Llegó otro logotipo del celular (${aviso} en espera).`}
      </p>
      <p className="text-[12px] text-muted-foreground">Lo verás con «Agrega otro logotipo».</p>
    </div>
  );
}
