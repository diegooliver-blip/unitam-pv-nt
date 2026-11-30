import { useState } from "react";
import { Copy, Sparkles } from "lucide-react";
import { usePedido, type Partida } from "@/lib/pedido-erp";
import { estadoDelLogotipo, TEXTO_PERSONALIZAR_LOGOTIPO } from "@/lib/estado-del-logotipo";
import { TEXTOS } from "@/lib/textos";
import {
  agruparPorFamilia,
  llevaBordado,
  marcadasSinBordado,
  origenDelBordado,
  origenGenerado,
  porVerificar,
  tieneBordadoDefinido,
  type RepartoPorFamilia,
} from "@/lib/bordado-para-todas";

/* ¿QUÉ PRENDAS LLEVAN BORDADO? · la misma pieza en el carrito y en el cierre.
 *
 * Dos partes, porque se montan en sitios distintos de cada pantalla:
 *
 *   · `BordadoDeLaPartida` va DENTRO de cada partida: su estado y su botón al
 *     estudio (sin «Lleva / Sin bordado» desde el 2026-11-23).
 *   · `BordadoParaTodas` va una vez, debajo de la lista: copiar un solo
 *     diseño a todas las marcadas, con la posición adaptada por familia, y el
 *     camino al estudio para las que todavía no tienen bordado.
 *
 * Ninguna de las dos genera, firma ni confirma: eso sigue siendo del estudio
 * y del cierre, en su orden. Copiar un bordado tira la firma. Dentro de la
 * familia del origen, si el origen ya se generó, la copia queda generada
 * (misma vista previa que el cliente ya vio; ver `bordado-para-todas.ts`); en
 * otra familia queda «Verifica este bordado», con su botón al estudio.
 *
 * La lógica vive en `bordado-para-todas.ts`; aquí solo se pinta.
 */

/** La última prenda cuyo estudio se abrió desde su renglón del carrito: el
 *  botón grande del carrito abre ESA si sigue sin bordado (Diego, 2026-10-15).
 *  Vive en el módulo y no en la hoja porque abrir el estudio cierra el
 *  carrito; al volver, la colaboradora sigue esperando esa prenda. */
let ultimaMarcada: string | null = null;

/** EL LOGOTIPO DE CADA PRENDA DEL CARRITO.
 *
 *  Sin interruptor (Diego, 2026-11-23: «elimina los botones de LLEVA BORDADO
 *  y SIN BORDADO, que ya no salgan»). El bordado se decide en el estudio: una
 *  prenda lleva bordado cuando tiene uno definido (`llevaBordado` lo deriva
 *  de sus renglones si nadie lo marcó), así que una prenda recién agregada va
 *  lisa y el pedido sin bordado se cierra sin firma.
 *
 *  Desde el 2026-11-30 el botón es UNO y dice siempre «Personalizar logotipo»
 *  (antes «Personalizar bordado» / «Editar bordado»). No es el toque «activar
 *  bordado» de los seis: sólo navega al estudio (4.1) en ESTA prenda; activar
 *  sigue siendo la casilla «Este pedido lleva bordado» del estudio. */
export function BordadoDeLaPartida({
  partida,
  onPersonalizar,
}: {
  partida: Partida;
  /** Lleva a personalizar el logotipo de ESTA partida. */
  onPersonalizar?: ((partidaId: string) => void) | undefined;
}) {
  const { folio } = usePedido();
  const lleva = llevaBordado(partida);
  const bloqueado = Boolean(folio);

  if (!lleva && (!onPersonalizar || bloqueado)) return null;
  return (
    <div className="mt-2 flex flex-col items-stretch gap-1">
      {onPersonalizar && !bloqueado && (
        <BotonPersonalizarPartida
          texto={TEXTO_PERSONALIZAR_LOGOTIPO}
          onClick={() => {
            ultimaMarcada = partida.id;
            onPersonalizar(partida.id);
          }}
        />
      )}
      <EstadoDelLogotipo partida={partida} />
    </div>
  );
}

/** La línea de estado, una sola, debajo del botón (carrito y hoja).
 *  `data-estado`: «sin» (lisa), «falta» (empezada sin posición, frena «Pagar
 *  ahora») o «definido»; las pruebas lo leen en vez de la leyenda vieja. */
export function EstadoDelLogotipo({ partida }: { partida: Partida }) {
  const estado = !llevaBordado(partida)
    ? "sin"
    : tieneBordadoDefinido(partida)
      ? "definido"
      : "falta";
  return (
    <p
      data-testid="estado-logotipo-partida"
      data-estado={estado}
      className={`truncate text-[11px] leading-snug ${
        estado === "falta"
          ? "text-warning-foreground"
          : estado === "definido"
            ? "text-primary"
            : "text-muted-foreground"
      }`}
    >
      {estadoDelLogotipo(partida)}
    </p>
  );
}

/** EL BOTÓN AZUL DE CADA PRENDA: el del carrito y, desde el 2026-10-23, el de
 *  cada ficha de la hoja «¿Así va tu pedido?» (Diego: «jala el botón azul que
 *  sale en el carrito y pon uno en cada ficha»). Mismo componente, mismo
 *  estilo (`.boton-personalizar--partida`). */
export function BotonPersonalizarPartida({
  texto,
  onClick,
  testId = "personalizar-bordado-partida",
}: {
  texto: string;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="boton-personalizar boton-personalizar--partida press"
    >
      <Sparkles className="size-4" aria-hidden="true" />
      {texto}
    </button>
  );
}

const COMO: Record<RepartoPorFamilia["como"], string> = {
  "del-origen": "mismas posiciones",
  "de-la-familia": "posición de la familia",
  adaptadas: "posiciones adaptadas a la prenda",
  "misma-posicion": "mismas posiciones",
  "por-equivalencia": "posiciones equivalentes de su familia",
};

/** EL BOTÓN «Personalizar logotipo (N faltan)» del pedido (Diego, 2026-10-15 tarde;
 *  hasta el 2026-11-30 decía «Personalizar el bordado», glosario v44 · P3):
 *  grande, centrado y en el azure de la marca. Vive pegado arriba de los
 *  totales del carrito (`CarritoHoja`), fuera del scroll: siempre a la vista.
 *
 *  QUÉ PRENDA ABRE (Diego, 2026-10-15): la ÚLTIMA cuyo estudio se abrió desde
 *  su renglón y que sigue sin bordado (p. ej. la bata); si no hay tal, la
 *  primera pendiente. El botón de cada partida sigue abriendo la suya. */
export function BotonPersonalizarElBordado({
  onPersonalizar,
}: {
  onPersonalizar: (partidaId?: string) => void;
}) {
  const { partidas, folio } = usePedido();
  if (folio || partidas.length === 0) return null;
  const marcadas = partidas.filter(llevaBordado);
  const faltan = marcadasSinBordado(partidas);
  const aPersonalizar = faltan.find((p) => p.id === ultimaMarcada) ?? faltan[0] ?? marcadas[0];
  return (
    <div className="flex justify-center">
      <button
        type="button"
        data-testid="personalizar-el-bordado"
        onClick={() => onPersonalizar(aPersonalizar?.id)}
        className="boton-personalizar press"
      >
        <Sparkles className="size-5" aria-hidden="true" />
        {faltan.length > 0
          ? TEXTOS.logotipo.personalizarFaltan(faltan.length)
          : TEXTOS.logotipo.personalizar}
      </button>
    </div>
  );
}

/** «PERSONALIZAR LOGOTIPO» al pie del pedido (Diego, 2026-10-16, segunda vuelta;
 *  hasta el 2026-11-30 decía «Editar logotipo nuevo», glosario v44 · P3): en el carrito,
 *  debajo de la lista, donde estaba el recuadro «Ninguna prenda lleva
 *  bordado»; azul claro vivo con letras blancas (`.boton-logotipo-nuevo`).
 *  Abre el estudio (4.1) en la misma prenda que «Personalizar el bordado»
 *  (`ultimaMarcada`, luego la primera pendiente, luego la primera marcada; sin
 *  ninguna, el estudio pregunta cuál). Sólo se pinta cuando ya no falta ningún
 *  bordado: mientras falte, el pie lo ocupa «Personalizar el bordado (N
 *  faltan)» y no hay dos botones azules que hagan lo mismo (`CarritoHoja`). */
export function BotonEditarLogotipoNuevo({
  onPersonalizar,
}: {
  onPersonalizar: (partidaId?: string) => void;
}) {
  const { partidas, folio } = usePedido();
  if (folio || partidas.length === 0) return null;
  const faltan = marcadasSinBordado(partidas);
  const destino =
    faltan.find((p) => p.id === ultimaMarcada) ??
    faltan[0] ??
    partidas.find((p) => p.id === ultimaMarcada) ??
    partidas.find(llevaBordado);
  return (
    <button
      type="button"
      data-testid="editar-logotipo-nuevo"
      onClick={() => onPersonalizar(destino?.id)}
      className="boton-logotipo-nuevo press"
    >
      <Sparkles className="size-5" aria-hidden="true" />
      {TEXTOS.logotipo.personalizar}
    </button>
  );
}

export function BordadoParaTodas({
  onPersonalizar,
  conBoton = true,
  sinRecuadro = false,
}: {
  /** Abre el estudio de bordado en esa partida; sin id, el estudio pregunta cuál. */
  onPersonalizar?: ((partidaId?: string) => void) | undefined;
  /** false: el botón grande lo pone quien llama (el carrito lo fija al pie). */
  conBoton?: boolean;
  /** true (carrito, Diego 2026-10-16 segunda vuelta): sin el recuadro ni su
   *  renglón «Ninguna prenda lleva bordado» / «N de M prendas llevan
   *  bordado»; sólo se pinta lo que se puede hacer (aplicar a todas las
   *  familias, verificar), y nada si no hay nada que hacer. */
  sinRecuadro?: boolean;
}) {
  const { partidas, opciones, folio, aplicarBordadoATodas } = usePedido();
  const [reparto, setReparto] = useState<RepartoPorFamilia[] | null>(null);
  if (folio || partidas.length === 0) return null;

  const marcadas = partidas.filter(llevaBordado);
  const faltan = marcadasSinBordado(partidas);
  const origen = origenDelBordado(partidas);
  const familias = agruparPorFamilia(marcadas).length;
  /* Las que hay que ver en el estudio: solo se señalan cuando ya hay alguna
   * lista con la cual compararlas; si ninguna está generada, el botón de
   * «Personalizar el bordado» ya dice lo que falta. */
  const verificar = porVerificar(partidas);
  const hayLista = marcadas.some((p) => tieneBordadoDefinido(p) && !verificar.includes(p));
  const origenListo = origen ? origenGenerado(origen) : false;
  const apagado = !opciones.incluirLogo && marcadas.length > 0;
  const aTodas = Boolean(origen) && partidas.length > 1;
  const porVerificarVisible = hayLista && verificar.length > 0;
  if (
    sinRecuadro &&
    !apagado &&
    !aTodas &&
    !(reparto && reparto.length > 0) &&
    !porVerificarVisible
  )
    return null;
  return (
    <section
      aria-label="Bordado de las prendas"
      className={sinRecuadro ? "" : "tela-tarjeta px-4 py-3"}
    >
      {!sinRecuadro && (
        <p className="text-xs font-bold text-foreground">
          {marcadas.length === 0
            ? "Ninguna prenda lleva bordado"
            : `${marcadas.length} de ${partidas.length} ${partidas.length === 1 ? "prenda lleva" : "prendas llevan"} bordado`}
          {marcadas.length > 1 && familias > 1 && (
            <span className="font-normal text-muted-foreground"> · {familias} familias</span>
          )}
        </p>
      )}

      {!opciones.incluirLogo && marcadas.length > 0 && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          El bordado está apagado en este pedido. Se enciende en el estudio de bordado.
        </p>
      )}

      {/* «Aplicar el mismo bordado a todas las prendas» salió el 2026-10-15
       * (limpieza del flujo): «Pagar ahora» ya copia el bordado a las marcadas
       * vacías (`routes/index.tsx`, soloVacias) y queda el de todas las familias. */}
      {/* EL BOTÓN DE PERSONALIZAR (Diego, 2026-10-15 tarde): grande, centrado y
       * en el azure de la marca, para que se vea. «Pagar ahora» sigue en navy
       * con su flecha al pie: el azure no compite con él. */}
      {onPersonalizar && conBoton && (
        <div className="mt-3">
          <BotonPersonalizarElBordado onPersonalizar={onPersonalizar} />
        </div>
      )}

      {/* A TODAS LAS FAMILIAS: marca todas las prendas del pedido, aunque aún no
       * lleven bordado, y les copia el juego ya trabajado (1, 3 o 4 posiciones).
       * Cada familia recibe la posición que le corresponde; la talla y la tela
       * las resuelve el ajuste de cada renglón. La vista previa y la firma se
       * vuelven a pedir: ninguno de los 6 toques se salta. */}
      {origen && partidas.length > 1 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setReparto(aplicarBordadoATodas(origen.id, { todasLasPrendas: true }))}
            data-testid="aplicar-a-todas-las-familias"
            className="touch press cta-primario inline-flex items-center gap-2 rounded-full px-5 text-xs font-bold text-primary-foreground"
          >
            <Copy className="size-4" />
            Aplicar bordado a todas las familias de prendas
          </button>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Copia el bordado de {origen.descripcion} a las {partidas.length} prendas del pedido, con
            la posición de cada familia.{" "}
            {origenListo
              ? "Las de su misma familia quedan listas, sin volver al estudio."
              : "Genera primero este bordado para que las de su familia queden listas."}
          </p>
        </div>
      )}

      {reparto && reparto.length > 0 && (
        <ul className="mt-2.5 space-y-1 border-t border-border/60 pt-2 text-[11px] leading-snug">
          {reparto.map((r) => (
            <li key={r.familia.clave} className="text-foreground">
              <span className="font-bold">{r.familia.nombre}</span> · {r.partidas.length}{" "}
              {r.partidas.length === 1 ? "prenda" : "prendas"} ·{" "}
              {r.posiciones.length > 0 ? (
                <>
                  {r.posiciones.join(", ")}{" "}
                  <span className="text-muted-foreground">({COMO[r.como]})</span>
                </>
              ) : (
                <span className="text-warning-foreground">{COMO[r.como]}</span>
              )}
              {r.posiciones.length > 0 &&
                (r.heredaGenerado ? (
                  <span className="text-primary"> · lista, misma vista previa</span>
                ) : (
                  <span className="text-warning-foreground"> · por verificar</span>
                ))}
              {r.posicionSinValidar && (
                <span className="text-warning-foreground">
                  {" "}
                  · posición sin confirmar en el catálogo de esta prenda (la confirma Bordados)
                </span>
              )}
              {r.medidaSinVerificar && !r.posicionSinValidar && (
                <span className="text-warning-foreground">
                  {" "}
                  · medida sin verificar contra el catálogo de esta prenda
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* VERIFICA ESTE BORDADO · las de otra familia (o cualquiera que quedó
       * sin generar) no se cobran a ciegas: una línea por prenda, con el camino
       * al estudio EN esa prenda. «Pagar ahora» también lleva ahí. */}
      {hayLista && verificar.length > 0 && (
        <ul
          aria-label="Bordados por verificar"
          className="mt-2.5 space-y-1.5 border-t border-border/60 pt-2"
        >
          {verificar.map((p) => (
            <li
              key={p.id}
              data-testid="verifica-este-bordado"
              className="flex flex-wrap items-center gap-2 text-[11px] leading-snug"
            >
              <span className="font-bold text-warning-foreground">Verifica este bordado</span>
              <span className="text-foreground">· {p.descripcion}</span>
              {onPersonalizar && (
                <button
                  type="button"
                  onClick={() => onPersonalizar(p.id)}
                  className="touch press ml-auto inline-flex items-center rounded-lg border border-primary/40 bg-card px-3 text-[11px] font-bold text-primary"
                >
                  Verificar en el estudio
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
