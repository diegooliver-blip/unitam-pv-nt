import { useState } from "react";
import { ArrowLeft, ArrowRight, TriangleAlert } from "lucide-react";
import { AVISO_CORTE_EN_POSICION, tallasConCorteEnConflicto } from "@/lib/manga-del-renglon";
import { bordadosDe, usePedido } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { useNivelAtras } from "@/lib/atras";
import { Modelado } from "./paso3/Modelado";
import { Editor } from "./paso3/Editor";
import { Celebracion } from "@/components/tela";

/* Estructura: todas las opciones a la izquierda, la prenda grande a la
 * derecha. El bordado se elige TALLA POR TALLA: las 5 M pueden llevar IMSS,
 * PEMEX y TELCEL, y las 8 XL del mismo modelo Alpura, CFE y Telmex. */

export function Paso3Bordado({
  onContinuar,
  onAtras,
  partidaInicial,
}: {
  onContinuar: () => void;
  onAtras: () => void;
  /** La prenda con la que se entra, cuando se llega desde el carrito o el
   *  cierre a bordar una prenda concreta. */
  partidaInicial?: string | undefined;
}) {
  const { partidas, opciones, toggle, marcarGenerado, marcarBordado } = usePedido();
  const [activa, setActiva] = useState(
    (partidaInicial && partidas.some((p) => p.id === partidaInicial) ? partidaInicial : null) ??
      partidas[0]?.id ??
      "",
  );
  /* YA SE CONTESTÓ «¿QUÉ PRENDAS VAN A LLEVAR BORDADO?», y vive AQUÍ, no en
   * `Editor`.
   *
   * EL CALLEJÓN QUE ESTO CIERRA. `Editor` se monta con `key={partida.id}`: cada
   * vez que se toca otra prenda se desmonta y nace de cero. Su estado
   * `prendaLista` nacía en `false` siempre que el pedido tuviera más de una
   * partida —y nada lo ponía nunca en `true`—, así que la entrevista se quedaba
   * clavada en el paso 1: se elegían las prendas, el paso 1 seguía abierto, y el
   * paso 2 («¿en qué parte va?») es un renglón pendiente que A PROPÓSITO no se
   * puede tocar. Resultado: en un pedido de dos prendas o más NO HABÍA MANERA
   * de ponerle un bordado a ninguna, y el botón de generar se quedaba apagado
   * para siempre. Con una sola prenda no se notaba, porque entonces no hay
   * pregunta que hacer y el paso 1 nace contestado.
   *
   * Vive en este componente porque tiene que sobrevivir al remonte de `Editor`:
   * quien ya eligió prenda no vuelve a la casilla de salida por cambiar de
   * prenda. */
  /* CON VARIAS PRENDAS SE PREGUNTA SIEMPRE, también al llegar desde el
   * carrito: «¿qué prendas van a llevar bordado?» es la primera pregunta
   * (pedido del negocio, 2026-09-29). Antes, llegar con la prenda dicha daba
   * el paso por contestado y la selección múltiple nunca se veía. La prenda
   * con la que se llegó ya viene marcada y es la que se ve; un «Seguir» basta.
   * Con una sola prenda no hay nada que preguntar. */
  const [prendaElegida, setPrendaElegida] = useState(partidas.length <= 1);
  /* EN QUÉ ORDEN SE MARCARON. La marca en sí es la del pedido
   * (`llevaBordado` / `marcarBordado`, la misma del carrito y del cierre); aquí
   * solo se recuerda el orden de los toques, porque la PRIMERA marcada es la
   * prenda activa y, si se desmarca, pasa a la siguiente. */
  const [orden, setOrden] = useState<string[]>(() => {
    const marcadas = partidas.filter(llevaBordado).map((p) => p.id);
    /* La prenda con la que se llegó va primero: es la que se está viendo. */
    return partidaInicial && marcadas.includes(partidaInicial)
      ? [partidaInicial, ...marcadas.filter((x) => x !== partidaInicial)]
      : marcadas;
  });
  const conmutar = (id: string) => {
    const pa = partidas.find((p) => p.id === id);
    if (!pa) return;
    const lleva = !llevaBordado(pa);
    marcarBordado(id, lleva);
    /* Las marcadas desde otro lado (carrito, cierre) entran detrás, en el orden
     * del pedido. */
    const vigentes = orden.filter(
      (x) => x !== id && partidas.some((p) => p.id === x && llevaBordado(p)),
    );
    const deFuera = partidas
      .filter((p) => p.id !== id && llevaBordado(p) && !vigentes.includes(p.id))
      .map((p) => p.id);
    const nuevo = lleva ? [...vigentes, ...deFuera, id] : [...vigentes, ...deFuera];
    setOrden(nuevo);
    /* La primera marcada es la que se ve AL EMPEZAR, o cuando se desmarca la
     * que se estaba viendo. Marcar otra no le quita la prenda de enfrente a
     * quien la está bordando (antes saltaba a la primera y cerraba el paso). */
    const sigueLaActiva = activa !== id && nuevo.includes(activa);
    if (!sigueLaActiva && nuevo[0]) setActiva(nuevo[0]);
  };
  /* «BORDAR EN TODAS» · marca de un toque todas las prendas del pedido con la
   * misma marca del carrito y del cierre (`marcarBordado`). Solo marca: no
   * copia ningún diseño —eso es «Aplicar el mismo bordado a todas» del
   * carrito—, y no tiene contraparte de «desmarcar todas» porque desmarcar
   * BORRA los bordados de la prenda (`marcarBordadoEn`). Las que se marcan
   * entran detrás, en el orden del pedido; la activa no cambia si ya lo era. */
  const marcarTodas = () => {
    const previas = [
      ...orden.filter((x) => partidas.some((p) => p.id === x && llevaBordado(p))),
      ...partidas.filter((p) => llevaBordado(p) && !orden.includes(p.id)).map((p) => p.id),
    ];
    const faltan = partidas.filter((p) => !llevaBordado(p)).map((p) => p.id);
    if (faltan.length === 0) return;
    for (const id of faltan) marcarBordado(id, true);
    const nuevo = [...previas, ...faltan];
    setOrden(nuevo);
    if (!previas.includes(activa) && nuevo[0]) setActiva(nuevo[0]);
  };
  const [vista, setVista] = useState<"editor" | "modelado">("editor");
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];

  /* Del modelado se vuelve al editor, no al momento anterior: el modelado es
   * un paso de esta pantalla, no una pantalla aparte. */
  useNivelAtras({
    profundidad: 2,
    puede: () => vista === "modelado",
    volver: () => setVista("editor"),
  });

  /* Un bordado en la manga que se va a recortar: se avisa UNA vez junto a
   * «Generar». Avisa, no bloquea: el ERP tampoco (`EditorPedido.cs:2112-2130`). */
  const [generados, setGenerados] = useState(0);
  const enCorte = tallasConCorteEnConflicto(partidas);
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const listos = conBordado.length > 0 && bordadosDe(partida ?? partidas[0]!).length > 0;

  if (!partida) return null;

  /* Del modelado se pasa DIRECTO al cierre. Antes había una pantalla más
   * —"Revisa tu bordado"— que repetía el desglose y pedía firma, y después el
   * paso 4 volvía a pedir leer y confirmar: dos lecturas del mismo pedido y
   * dos toques finales. Ahora el desglose, la entrega, la firma y el confirmar
   * viven juntos en una sola pantalla. La cadena de aprobación no se comprime:
   * los seis toques siguen ahí, solo que sin una pantalla de tránsito. */
  /* GENERAR ES EL MOMENTO GRANDE (rediseño): la prenda se revela bordada y
   * estallan puntadas. La celebración va por portal, así que sobrevive al
   * cambio de vista; con movimiento reducido solo se anuncia. */
  const festejo = (
    <Celebracion disparo={generados || null} motivo="logotipo" mensaje="Tu bordado está listo" />
  );
  if (vista === "modelado") {
    return (
      <>
        {festejo}
        <Modelado onVolver={() => setVista("editor")} onContinuar={onContinuar} />
      </>
    );
  }

  return (
    <div className="estudio-editor-y-acciones mx-auto w-full max-w-6xl">
      {/* TIPOGRAFÍA DE MARCA EN EL TÍTULO: font-marca es Playfair Display, el
       * mismo token --font-family-display leído en vivo de unitam.com. El
       * contraste con el Geist de todo lo demás es la señal de "esto es un
       * título", sin depender solo del tamaño. El texto de apoyo que había
       * aquí ("sigue los cuatro puntos...") se quita: los números 1,2,3,4 de
       * abajo, ahora grandes, ya dicen por sí solos que hay una secuencia. */}
      {/* El encabezado se vuelve un renglón chico: la pregunta grande es la
       * del paso abierto, no el nombre de la pantalla. */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[12px] font-semibold text-muted-foreground">Personaliza el bordado</h2>
        <label className="tela-chip cursor-pointer">
          <input
            type="checkbox"
            checked={opciones.incluirLogo}
            onChange={() => toggle("incluirLogo")}
            className="size-4 accent-[var(--primary)]"
          />
          <span className="text-xs font-bold text-foreground">Este pedido lleva bordado</span>
        </label>
      </header>

      {!opciones.incluirLogo ? (
        <>
          <p className="mt-6 px-5 py-10 text-center text-sm text-muted-foreground">
            Sin bordado. El pedido pasa directo a revisión.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAtras}
              data-variante="suave"
              className="tela-boton-hilo"
            >
              <ArrowLeft className="size-4" />
              Atrás
            </button>
            <button type="button" onClick={onContinuar} className="tela-boton-hilo flex-1">
              Revisar y cerrar
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
          </div>
        </>
      ) : (
        <>
          {/* LA TIRA DE PARTIDAS SE FUE AL PASO 1 DEL EDITOR. Vivía aquí
           * arriba, en chips de 7 px de foto, fuera de la secuencia y sin
           * número: se leía como un filtro, no como la primera pregunta. Ahora
           * "¿qué prendas van a llevar bordado?" es el paso 1, con la foto del
           * tamaño que merece una prenda que hay que reconocer. */}
          <Editor
            key={partida.id}
            partida={partida}
            partidas={partidas}
            onPartida={(id) => {
              setPrendaElegida(true);
              setActiva(id);
            }}
            onConmutar={conmutar}
            onMarcarTodas={marcarTodas}
            onSeguir={() => setPrendaElegida(true)}
            prendaElegida={prendaElegida}
          />

          {/* LA ACCIÓN VIVE PEGADA AL PIE del momento: con «Más opciones» abierto
           * o el índice de logos desplegado, «Atrás» y «Generar» siguen a la
           * vista sin que la colaboradora tenga que buscarlos. */}
          <div className="estudio-acciones mt-4">
            {enCorte.length > 0 && (
              <p
                role="alert"
                data-testid="aviso-corte-de-manga"
                className="mb-3 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {AVISO_CORTE_EN_POSICION} (
                  {enCorte.map((x) => `${x.modelo} talla ${x.talla}`).join(", ")})
                </span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAtras}
                data-variante="suave"
                className="tela-boton-hilo"
              >
                <ArrowLeft className="size-4" />
                Atrás
              </button>
              {/* «Generar» aparece solo cuando ya hay qué generar (rediseño). */}
              {listos && (
                <button
                  type="button"
                  disabled={!listos}
                  onClick={() => {
                    // El toque de generar se queda (es uno de los 6 intocables),
                    // pero ya no finge una espera: la vista bordada se arma al
                    // instante con lo que ya esta en pantalla.
                    marcarGenerado();
                    setGenerados((g) => g + 1);
                    setVista("modelado");
                    /* El que hace scroll es el momento del armazón, no la
                     * ventana (html va con overflow hidden). */
                    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
                  }}
                  className="tela-boton-hilo estudio-generar flex-1"
                >
                  Generar mi bordado personalizado
                </button>
              )}
            </div>
            {!listos && (
              <p
                role="status"
                className="estudio-acciones__ayuda mt-2 text-center text-xs font-semibold text-muted-foreground"
              >
                Elige al menos un logotipo o escribe un texto para continuar.
              </p>
            )}
            {listos && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Vas a ver la prenda ya bordada, vista por vista, antes de firmar.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
