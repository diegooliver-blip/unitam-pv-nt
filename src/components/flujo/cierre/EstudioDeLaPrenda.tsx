import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import {
  bloqueosParaGenerar,
  BOTON_GENERAR_VENTANA,
  Editor,
  motivoParaRevisar,
  TiraDeSubpasos,
  todoGenerado,
} from "@/components/flujo/paso3/Editor";
import { Modelado } from "@/components/flujo/paso3/Modelado";
import { useNivelAtras } from "@/lib/atras";
import { bordadosDe, usePedido } from "@/lib/pedido-erp";
import { abrirEnGenerar, abrirEnLogotipo, type PasoDePersonalizar } from "@/lib/resolver-alarma";
import type { Partida } from "@/lib/calculo";
import { PosicionSinLogotipo } from "@/components/flujo/paso3/PosicionSinLogotipo";
import { logotipoParaAsignar, posicionesVacias, type PosicionVacia } from "@/lib/posiciones-vacias";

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

/** Prepara el montaje del estudio en el paso pedido (marcas de un solo uso). */
function prepararPaso(p: Partida | undefined, paso: PasoDePersonalizar) {
  if (!p) return;
  /* Cada paso arma SÓLO su marca y apaga la de los otros: «Revisar y
   * confirmar» no monta el Editor, y una marca suya viva se la comería el
   * siguiente estudio que se abriera (revisor, 2026-11-13). */
  abrirEnLogotipo(null);
  abrirEnGenerar(null);
  if (paso === "logotipo") abrirEnLogotipo(p.id);
  /* Con bordado ya puesto, «Estudio de bordado» entra directo a la prenda
   * (posiciones y tamaño), no a la recepción del logotipo. */ else if (
    paso === "estudio" &&
    bordadosDe(p).length > 0
  )
    abrirEnGenerar(p.id);
}

export function EstudioDeLaPrenda({
  partidaId,
  paso: pasoInicial = "estudio",
  onCerrar,
}: {
  partidaId: string;
  /** En qué paso abre (por omisión el estudio, como el 2026-10-23). Desde la
   *  hoja ya no se elige con un menú: se cambia con la tira del estudio. */
  paso?: PasoDePersonalizar;
  onCerrar: () => void;
}) {
  const { partidas, actualizarPartida, marcarGeneradoPartida, setEleccion, quitarPosicion } =
    usePedido();
  /* Las posiciones marcadas sin logotipo se preguntan antes de generar, igual
   * que en el flujo (`Paso3Bordado`): «3» y «Generar el bordado» son el mismo
   * toque y generan SÓLO esta prenda (revisor, 2026-11-14). */
  const [porPreguntar, setPorPreguntar] = useState<PosicionVacia[]>([]);
  const [alGenerar, setAlGenerar] = useState<"revisar" | "cerrar">("revisar");
  const partida = partidas.find((p) => p.id === partidaId);
  /* Abrir DIRECTO en «Revisar y confirmar» sin bordado generado no genera
   * solo (nadie tocó nada): va al estudio. */
  const [paso, setPasoCrudo] = useState<PasoDePersonalizar>(() => {
    const p = partidas.find((x) => x.id === partidaId);
    return pasoInicial === "revisar" && !todoGenerado(p) ? "estudio" : pasoInicial;
  });
  /* Cada cambio de paso vuelve a montar el estudio en ese paso. */
  const [montaje, setMontaje] = useState(0);
  const irAlPaso = (nuevo: PasoDePersonalizar) => {
    prepararPaso(partida, nuevo);
    setPasoCrudo(nuevo);
    setMontaje((m) => m + 1);
  };
  /* Cómo estaba al abrir: para saber si hubo cambios y para «Descartar». */
  const [alAbrir] = useState<Partida | undefined>(() => {
    const p = partidas.find((x) => x.id === partidaId);
    prepararPaso(p, pasoInicial === "revisar" && !todoGenerado(p) ? "estudio" : pasoInicial);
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
  const sinQueGenerar = bordadosDe(partida).length === 0;
  const generarBloqueado = !todoGenerado(partida) && bloqueosParaGenerar(partida).length > 0;

  function generarEstaPrenda(despues: "revisar" | "cerrar") {
    if (!partida) return;
    const vacias = posicionesVacias(partida);
    if (vacias.length > 0) {
      setAlGenerar(despues);
      return setPorPreguntar(vacias);
    }
    terminarDeGenerar(despues);
  }
  function terminarDeGenerar(despues: "revisar" | "cerrar") {
    if (!partida) return;
    marcarGeneradoPartida(partida.id);
    if (despues === "cerrar") onCerrar();
    else irAlPaso("revisar");
  }
  /** Contesta la posición en turno; al terminar, genera esta prenda. */
  function contestar(asignar: boolean) {
    const [v, ...resto] = porPreguntar;
    if (!v || !partida) return;
    const fuente = asignar ? logotipoParaAsignar(partida, v.sku) : null;
    if (fuente) {
      const actual = partida.renglones.find((r) => r.sku === v.sku)?.elecciones[v.clave];
      setEleccion(partida.id, v.sku, v.clave, {
        ...fuente,
        tamano: actual?.tamano ?? fuente.tamano,
        sinPosicion: undefined,
      });
    } else quitarPosicion(partida.id, v.sku, v.clave, true);
    setPorPreguntar(resto);
    if (resto.length === 0) terminarDeGenerar(alGenerar);
  }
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
        /* Para las pruebas: «Editar logotipo» tiene que tirar lo generado. */
        data-generado={String(
          partida.renglones.some((r) => Object.values(r.elecciones).some((e) => e?.generado)),
        )}
      >
        <div className="prenda-ventana__caja">
          <header className="prenda-ventana__barra">
            <div className="min-w-0">
              <p className="prenda-ventana__eyebrow">
                <Sparkles className="size-3.5" aria-hidden />
                Personalizar esta prenda
              </p>
              <p className="prenda-ventana__titulo">{titulo}</p>
              {/* En tablet no hay cursor: el motivo de un «Generar» apagado se
               * lee, no sólo vive en el title. */}
              {generarBloqueado && (
                <p
                  role="status"
                  data-testid="motivo-generar-bloqueado"
                  className="mt-0.5 text-xs font-semibold text-destructive"
                >
                  {motivoParaRevisar(partida, true, BOTON_GENERAR_VENTANA)}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                data-testid="estudio-de-la-prenda-generar"
                /* Se apaga con lo mismo que apaga «3»: nada que generar o un
                 * texto que el NT rechazaría. */
                disabled={sinQueGenerar || generarBloqueado}
                title={
                  generarBloqueado
                    ? (motivoParaRevisar(partida, true, BOTON_GENERAR_VENTANA) ?? undefined)
                    : undefined
                }
                onClick={() => {
                  if (generarBloqueado) return;
                  generarEstaPrenda("cerrar");
                }}
                className="tela-boton-hilo"
                data-variante="suave"
              >
                {BOTON_GENERAR_VENTANA}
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
          {/* SIN PESTAÑAS REPETIDAS (Diego, 2026-11-14: «salen esas 3 opciones
           * del estudio de bordado y salen las mismas 3 opciones arriba,
           * repetidas, se ve mal»). Los pasos se cambian con la MISMA tira del
           * estudio, que ahora se puede tocar (`TiraDeSubpasos`). */}
          <div
            className="prenda-ventana__cuerpo estudio-editor-y-acciones"
            data-paso={paso}
            data-testid="estudio-de-la-prenda-cuerpo"
          >
            {paso === "revisar" ? (
              <>
                <TiraDeSubpasos
                  actual="revisar"
                  onIr={(id) => irAlPaso(id === "logotipo" ? "logotipo" : "estudio")}
                />
                <Modelado
                  key={`${partida.id}-${montaje}`}
                  soloPartida={partida.id}
                  onVolver={() => irAlPaso("estudio")}
                  /* Como la «X»: si hubo cambios, pregunta antes de cerrar. */
                  onContinuar={pedirCerrar}
                />
              </>
            ) : (
              <Editor
                key={`${partida.id}-${montaje}`}
                partida={partida}
                nombreGenerar={BOTON_GENERAR_VENTANA}
                /* Generar es opcional (2026-11-14): si falta, tocar «3» es el
                 * mismo toque que «Generar el bordado» (pregunta por las
                 * posiciones vacías y genera SÓLO esta prenda) y abre la revisión. */
                onRevisar={() => {
                  if (motivoParaRevisar(partida, true, BOTON_GENERAR_VENTANA)) return;
                  if (todoGenerado(partida)) return irAlPaso("revisar");
                  generarEstaPrenda("revisar");
                }}
              />
            )}
          </div>
        </div>
        {porPreguntar[0] && (
          <PosicionSinLogotipo
            partida={partida}
            vacia={porPreguntar[0]}
            hayLogotipo={Boolean(logotipoParaAsignar(partida, porPreguntar[0].sku))}
            onSi={() => contestar(true)}
            onNo={() => contestar(false)}
          />
        )}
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
