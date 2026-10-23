import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { Editor } from "@/components/flujo/paso3/Editor";
import { useNivelAtras } from "@/lib/atras";
import { bordadosDe, usePedido } from "@/lib/pedido-erp";
import { abrirEnGenerar } from "@/lib/resolver-alarma";
import type { Partida } from "@/lib/calculo";

/* EL ESTUDIO DE UNA SOLA PRENDA, EN VENTANA (Diego, 2026-10-23): «en la hoja
 * del resumen del pedido, jala el botón azul que sale en el carrito y pon uno
 * en cada ficha de cada prenda; si le dan clic ahí, que les aparezca una
 * ventana para que puedan editar los logotipos en las posiciones que
 * quieran». Antes «Editar» regresaba al inicio del estudio y abría la PRIMERA
 * prenda, no la que se quería.
 *
 * Es el MISMO estudio (`paso3/Editor`), montado aquí con la partida enfocada:
 * sus vistas, sus puntos verdes, la bandeja de logotipos del pedido, tamaño y
 * ajustes. Escribe en el pedido como siempre, así que al cerrar la hoja ya
 * enseña lo nuevo, los totales los recalcula el servidor (`useCobro`) y la
 * firma se cae sola si algo de lo firmado cambió (`useEvidenciaFirma`).
 *
 * CERRAR: «Listo» guarda y cierra. La X, Escape y el atrás del navegador
 * cierran también; si hubo cambios, preguntan antes (`ConfirmarAccion`) y
 * «Descartar» deja la prenda como estaba al abrir. El atrás contesta en este
 * nivel antes que los sub-pasos del estudio (regla v62: un paso).
 *
 * «Generar» no se vuelve implícito (seis toques intocables): si el bordado de
 * la prenda cambió, el cierre lo vuelve a pedir como siempre; aquí está el
 * mismo botón, explícito, para quien quiera generar sin salir. */

function huella(p: Partida | undefined): string {
  return JSON.stringify(
    p?.renglones.map((r) =>
      Object.entries(r.elecciones)
        .filter(([, e]) => Boolean(e?.logo || e?.logoNombre || e?.texto))
        .map(([pos, e]) => [pos, e.modo, e.logo, e.logoNombre, e.tamano, e.texto])
        .sort(),
    ) ?? [],
  );
}

export function EstudioDeLaPrenda({
  partidaId,
  onCerrar,
}: {
  partidaId: string;
  onCerrar: () => void;
}) {
  const { partidas, actualizarPartida, marcarGenerado } = usePedido();
  const partida = partidas.find((p) => p.id === partidaId);
  /* Cómo estaba al abrir: para saber si hubo cambios y para «Descartar». */
  const [alAbrir] = useState<Partida | undefined>(() => {
    const p = partidas.find((x) => x.id === partidaId);
    /* Con bordado ya puesto, se entra directo a la prenda (posiciones y
     * tamaño), no a la recepción del logotipo. */
    if (p && bordadosDe(p).length > 0) abrirEnGenerar(p.id);
    return p;
  });
  const [preguntando, setPreguntando] = useState(false);
  /* Cambio = lo que se borda (posición, logotipo, texto, tamaño), no el estado
   * de trabajo que el estudio escribe al montarse. */
  /* La base se toma cuando el estudio terminó de montarse: al abrir escribe su
   * posición de trabajo y eso no es un cambio de quien atiende. */
  const [base, setBase] = useState<string | null>(null);
  const huellaAhora = huella(partida);
  const huellaRef = useRef(huellaAhora);
  huellaRef.current = huellaAhora;
  useEffect(() => {
    const t = window.setTimeout(() => setBase(huellaRef.current), 300);
    return () => window.clearTimeout(t);
  }, []);
  const huboCambios = base !== null && huellaAhora !== base;
  const cerrarBoton = useRef<HTMLButtonElement>(null);

  function pedirCerrar() {
    if (huboCambios) setPreguntando(true);
    else onCerrar();
  }
  const pedirCerrarRef = useRef(pedirCerrar);
  pedirCerrarRef.current = pedirCerrar;

  useNivelAtras({ profundidad: 100, puede: () => true, volver: () => pedirCerrarRef.current() });

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    cerrarBoton.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="alertdialog"]')) return;
      e.preventDefault();
      pedirCerrarRef.current();
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      previo?.focus?.();
    };
  }, []);

  if (!partida) return null;
  const titulo = `${partida.descripcion} · ${partida.modelo}`;

  return (
    <SobreLaPantalla>
      <div
        className="backdrop-in prenda-ventana"
        role="dialog"
        aria-modal="true"
        aria-label={`Personalizar el bordado de ${titulo}`}
        data-testid="estudio-de-la-prenda"
        data-partida={partida.id}
      >
        <div className="prenda-ventana__caja">
          <header className="prenda-ventana__barra">
            <div className="min-w-0">
              <p className="prenda-ventana__eyebrow">
                <Sparkles className="size-3.5" aria-hidden />
                Personalizar esta prenda
              </p>
              <p className="prenda-ventana__titulo">{titulo}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                data-testid="estudio-de-la-prenda-generar"
                disabled={bordadosDe(partida).length === 0}
                onClick={() => {
                  marcarGenerado();
                  onCerrar();
                }}
                className="tela-boton-hilo"
                data-variante="suave"
              >
                Generar el bordado
              </button>
              <button
                type="button"
                data-testid="estudio-de-la-prenda-listo"
                onClick={onCerrar}
                className="tela-boton-hilo"
              >
                Listo
              </button>
              <button
                ref={cerrarBoton}
                type="button"
                onClick={pedirCerrar}
                aria-label="Cerrar la ventana del bordado"
                data-testid="estudio-de-la-prenda-cerrar"
                className="prenda-ventana__x touch press"
              >
                <X className="size-5" />
              </button>
            </div>
          </header>
          <div className="prenda-ventana__cuerpo estudio-editor-y-acciones">
            <Editor key={partida.id} partida={partida} />
          </div>
        </div>
        {preguntando && (
          <ConfirmarAccion
            titulo="¿Cerrar sin guardar los cambios del bordado?"
            detalle="Si los descarta, esta prenda queda como estaba al abrir la ventana."
            seguro="Seguir editando"
            destruir="Descartar los cambios"
            testId="estudio-de-la-prenda-alarma"
            destruirTestId="estudio-de-la-prenda-descartar"
            onCancelar={() => setPreguntando(false)}
            onConfirmar={() => {
              setPreguntando(false);
              if (alAbrir) actualizarPartida(alAbrir.id, { renglones: alAbrir.renglones });
              onCerrar();
            }}
          />
        )}
      </div>
    </SobreLaPantalla>
  );
}
