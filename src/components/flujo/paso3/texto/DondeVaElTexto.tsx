import { useState } from "react";
import { avisoDelLado, type LadoDelLogo } from "@/lib/texto-lado-del-logo";
import {
  destinoDelTexto,
  lugarDeLaClave,
  nombreJuntoAlLogotipo,
  repartoDeLugares,
  type DestinoDelTexto,
  type LugarDelTexto,
  type ZonaParaUbicar,
} from "@/lib/posicion-del-texto";
import "./donde-va-el-texto.css";

/* «¿DÓNDE VA EL TEXTO?» EN EL ESTUDIO (Diego, 2026-12-09: «después de
 * preguntarme la clave, me pregunte exactamente dónde quiero agregarlo, que
 * identifique si ya hay un logotipo ahí y, si sí hay, me pregunte si irá
 * arriba o abajo; luego ya, realmente lo escribe»).
 *
 * Tres caras, una a la vez:
 *   1. los lugares reales del ERP para esa clave (nada elegido de antemano);
 *   2. si el lugar ya lleva logotipo: «Arriba del logotipo / Abajo del
 *      logotipo» (cada uno con SU clave del ERP; el que no tiene clave sale
 *      deshabilitado con su motivo);
 *   3. contestado: «Va en …» con «Cambiar», que vuelve a preguntar.
 * La lógica (qué lugares, qué clave por lado) es `@/lib/posicion-del-texto`.
 * La previa la marca `FantasmaDelTexto` con las coordenadas de la escena. */

/** El estado que guarda el Editor mientras se ubica un texto. */
export type UbicandoTexto = {
  /** La clave donde vive hoy el texto (su casilla, aunque aún no se conteste). */
  clave: string;
  /** `true` cuando ya se contestó dónde va. */
  puesto: boolean;
  /** La fila con logotipo que se tocó y espera «arriba / abajo». */
  fila: string | null;
};

export function DondeVaElTexto({
  zonas,
  lugares,
  estado,
  ladoActual,
  separacionActualCm,
  usos,
  onFila,
  onUbicar,
  onCambiar,
  onSenalar,
}: {
  zonas: readonly ZonaParaUbicar[];
  lugares: readonly LugarDelTexto[];
  estado: UbicandoTexto;
  /** El lado guardado en el texto (para decir «Va en … · abajo del logotipo»). */
  ladoActual: LadoDelLogo | null;
  separacionActualCm: number | null;
  /** Usos reales por clave de posición en esta prenda: ordena qué lugares
   *  quedan a la vista (`repartoDeLugares`). Sin él, el orden del ERP. */
  usos?: (clave: string) => number | null;
  /** Se tocó un lugar con logotipo (o «Otro lugar» = `null`): aún no se guarda nada. */
  onFila: (fila: string | null) => void;
  /** Ya se sabe exactamente dónde: se guarda. */
  onUbicar: (d: DestinoDelTexto) => void;
  /** «Cambiar»: vuelve a preguntar. */
  onCambiar: () => void;
  /** Se pasa o se enfoca «Arriba / Abajo del logotipo»: la previa lo resalta. */
  onSenalar?: (lado: LadoDelLogo | null) => void;
}) {
  /* «Más lugares»: el resto de las posiciones del ERP, plegado por omisión. */
  const [todos, setTodos] = useState(false);
  if (lugares.length === 0)
    return (
      <p className="dvt-aviso mt-3" data-testid="sin-posicion-de-texto" role="note">
        Esta prenda no trae en el ERP una posición de texto en el pecho para esta clave.
      </p>
    );

  if (estado.puesto) {
    const lugar = lugarDeLaClave(lugares, zonas, estado.clave);
    const nombre = !lugar
      ? "su posición"
      : lugar.tipo === "junto-al-logotipo" && ladoActual
        ? nombreJuntoAlLogotipo(lugar.fila, ladoActual)
        : lugar.nombre;
    const aviso =
      lugar?.tipo === "junto-al-logotipo" && ladoActual
        ? avisoDelLado(ladoActual, lugar[ladoActual])
        : null;
    return (
      <div className="dvt" data-testid="ubicar-texto" data-estado="puesto">
        <div className="dvt-lugar">
          <span data-testid="ubicar-texto-va-en">
            <span className="dvt-lugar__eti">Va en</span> {nombre}
          </span>
          <button
            type="button"
            className="dvt-cambiar"
            data-testid="ubicar-texto-cambiar"
            onClick={onCambiar}
          >
            Cambiar
          </button>
        </div>
        {aviso && (
          <p className="dvt-aviso" data-testid="ubicar-texto-aviso" role="note">
            {aviso}
          </p>
        )}
      </div>
    );
  }

  const conLogo = estado.fila
    ? (lugares.find((l) => l.tipo === "junto-al-logotipo" && l.fila === estado.fila) ?? null)
    : null;

  if (conLogo && conLogo.tipo === "junto-al-logotipo") {
    return (
      <div
        className="dvt"
        role="group"
        aria-label="¿Arriba o abajo del logotipo?"
        data-testid="ubicar-texto"
        data-estado="arriba-o-abajo"
        data-fila={conLogo.fila}
      >
        <h3 className="dvt-pregunta" data-testid="ubicar-texto-pregunta">
          ¿Arriba o abajo del logotipo?
        </h3>
        <p className="dvt-ayuda">{conLogo.fila} ya lleva un logotipo.</p>
        <div className="dvt-opciones">
          {(["arriba", "abajo"] as const).map((lado) => {
            const d = destinoDelTexto(conLogo, lado, separacionActualCm, ladoActual);
            const aviso = avisoDelLado(lado, conLogo[lado]);
            return (
              <button
                key={lado}
                type="button"
                className="dvt-opcion dvt-opcion--lado touch"
                data-testid={`ubicar-texto-${lado}`}
                data-clave={d?.clave}
                data-exacta={d ? (d.exacta ? "si" : "no") : undefined}
                disabled={!d}
                title={
                  conLogo[lado] ? conLogo[lado]!.zona.descripcion.trim() : (aviso ?? undefined)
                }
                onPointerEnter={() => onSenalar?.(lado)}
                onPointerLeave={() => onSenalar?.(null)}
                onFocus={() => onSenalar?.(lado)}
                onBlur={() => onSenalar?.(null)}
                onClick={() => {
                  onSenalar?.(null);
                  if (d) onUbicar(d);
                }}
              >
                {lado === "arriba" ? "Arriba del logotipo" : "Abajo del logotipo"}
                {/* Sin clave del ERP para ese lado: se dice, no se inventa. */}
                {!d && <small>{aviso}</small>}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="dvt-volver"
          data-testid="ubicar-texto-otro-lugar"
          onClick={() => onFila(null)}
        >
          Otro lugar
        </button>
      </div>
    );
  }

  const { principales, resto } = repartoDeLugares(lugares, usos ?? (() => null));
  const aLaVista = todos ? [...principales, ...resto] : principales;
  return (
    <div
      className="dvt"
      role="group"
      aria-label="¿Dónde va el texto?"
      data-testid="ubicar-texto"
      data-estado="lugar"
      data-lugares={lugares.length}
    >
      <h3 className="dvt-pregunta" data-testid="ubicar-texto-pregunta">
        ¿Dónde va el texto?
      </h3>
      <p className="dvt-ayuda">Elige el lugar y enseguida escribes el texto.</p>
      <div className="dvt-opciones" data-todos={todos && resto.length > 0 ? "si" : undefined}>
        {aLaVista.map((l) => (
          <button
            key={l.id}
            type="button"
            className="dvt-opcion touch"
            data-testid="ubicar-texto-lugar"
            data-fila={l.fila}
            data-lado={l.lado}
            data-con-logotipo={l.tipo === "junto-al-logotipo" ? "si" : "no"}
            data-clave={l.tipo === "libre" ? l.zona.clave : undefined}
            data-principal={principales.includes(l) ? "si" : "no"}
            disabled={l.ocupada}
            title={l.tipo === "libre" ? `${l.zona.descripcion.trim()} · ${l.zona.clave}` : l.fila}
            onClick={() => {
              if (l.tipo === "junto-al-logotipo") return onFila(l.fila);
              const d = destinoDelTexto(l, null);
              if (d) onUbicar(d);
            }}
          >
            {l.nombre}
            <small>
              {l.ocupada
                ? "Ya ocupada"
                : l.tipo === "junto-al-logotipo"
                  ? "Ya lleva un logotipo: arriba o abajo"
                  : `${l.zona.descripcion.trim()} · ${l.zona.clave}`}
            </small>
          </button>
        ))}
      </div>
      {resto.length > 0 && (
        <button
          type="button"
          className="dvt-volver"
          data-testid="ubicar-texto-mas-lugares"
          aria-expanded={todos}
          onClick={() => setTodos((v) => !v)}
        >
          {todos ? "Menos lugares" : `Más lugares (${resto.length})`}
        </button>
      )}
    </div>
  );
}

/* EL FANTASMA EN LA PREVIA (rehecho el 2026-12-09). Una caja punteada y
 * discreta del TAMAÑO REAL del texto (la caja en % de la escena del estudio,
 * `ItemDeEscena.cajaPct`: la misma fuente que las marcas), con una etiqueta
 * chica «Aquí va el texto». Nunca la pregunta, nunca letras de muestra.
 *
 * Son DOS cajas que no se desmontan: mientras se pregunta «¿Arriba o abajo?»
 * una va arriba y otra abajo del logotipo (la que se señala con el botón, con
 * más énfasis); al contestar, las dos viajan a la definitiva (`left`/`top`
 * transicionan) y la segunda se apaga.
 *
 * LA LENTE: la previa se acerca con `transform: scale` y todo lo de adentro
 * crece con ella. La caja debe crecer (es la medida real sobre la prenda); el
 * trazo y la etiqueta NO: se contra-escalan con `--contra`, igual que las demás
 * señales del estudio. Antes la etiqueta salía a 8× tapando la prenda. */
export type CajaDelFantasma = { cx: number; cy: number; ancho: number; alto: number };

export function FantasmaDelTexto({
  definitiva,
  arriba,
  abajo,
  estado,
  senalado,
}: {
  /** Donde va (o iría) el texto: centro y medidas en % del marco de la prenda. */
  definitiva: CajaDelFantasma;
  /** Las dos candidatas mientras se pregunta arriba/abajo del logotipo. */
  arriba?: CajaDelFantasma | null;
  abajo?: CajaDelFantasma | null;
  /** oculto = aún sin lugar (montado para que el viaje salga de ahí);
   *  preguntando = las dos candidatas junto al logotipo; puesto = en su lugar,
   *  aún sin escribir; llego = ya hay texto real debajo: se desvanece. */
  estado: "oculto" | "preguntando" | "puesto" | "llego";
  /** El lado cuyo botón se está señalando (pasar o enfocar). */
  senalado?: "arriba" | "abajo" | null;
}) {
  const preguntando = estado === "preguntando";
  const cajas = [
    { lado: "arriba" as const, caja: (preguntando && arriba) || definitiva },
    { lado: "abajo" as const, caja: (preguntando && abajo) || definitiva },
  ];
  return (
    <>
      {cajas.map(({ lado, caja }, i) => {
        /* Fuera de la pregunta sólo se ve la primera; la otra espera encima. */
        const apagada = !preguntando && i === 1;
        const enfasis = preguntando ? senalado === lado : !apagada;
        return (
          <span
            key={lado}
            className="dvt-fantasma"
            data-testid={i === 0 ? "fantasma-del-texto" : "fantasma-del-texto-2"}
            data-estado={apagada ? "oculto" : estado}
            data-lado={preguntando ? lado : undefined}
            data-enfasis={enfasis ? "si" : undefined}
            data-cx={caja.cx.toFixed(2)}
            data-cy={caja.cy.toFixed(2)}
            data-ancho={caja.ancho.toFixed(2)}
            data-alto={caja.alto.toFixed(2)}
            aria-hidden
            style={{
              left: `${caja.cx}%`,
              top: `${caja.cy}%`,
              width: `${caja.ancho}%`,
              height: `${caja.alto}%`,
            }}
          >
            {enfasis && (
              <span
                className="dvt-fantasma__eti"
                data-testid="fantasma-del-texto-etiqueta"
                data-hacia={preguntando && lado === "arriba" ? "arriba" : "abajo"}
              >
                Aquí va el texto
              </span>
            )}
          </span>
        );
      })}
    </>
  );
}
