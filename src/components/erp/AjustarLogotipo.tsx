import { useMemo, useState, type CSSProperties } from "react";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Loader2,
  MessageSquare,
  PencilRuler,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { ajustarLogotipo, LADO_DEL_ERP, type Resultado } from "@/lib/logo-imagen";
import { CONFIANZA_MINIMA, NOMBRE_ID_TAMANO, type TipoLogotipo } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";
import { POSICIONES_PREVIA, POSICION_DEFAULT, encuadreDe, enMostrador } from "@/lib/bordado";
import { esPosicionDeTexto, posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { AVISO_SIN_POSICIONES } from "@/lib/posiciones-de-la-prenda";
import { buscarPosicion } from "@/lib/ajuste-logo";
import { describirTope, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { formatoMXN } from "@/lib/datos-reales";
import { PASOS_GENERANDO, useTextoRotando } from "@/lib/motion";
import { porqueDe } from "@/lib/porque-del-ajuste";
import { motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import { PreviaDelAro } from "@/components/erp/PreviaDelAro";
import type { PreAnalisis } from "@/lib/vector/pre-analisis";
import { prepararLogotipo, type LogotipoPreparado } from "@/lib/vector/preparar-logotipo";

/** El damero de "esto es transparencia", con los tokens de siempre. Si el
 *  PNG de verdad se quedó sin fondo, aquí se ve a cuadros; si no, se ve liso
 *  —esa diferencia es la única prueba honesta de que el fondo se fue. */
const DAMERO_TRANSPARENCIA: CSSProperties = {
  backgroundColor: "var(--card)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(-45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(45deg, transparent 75%, var(--border) 75%), " +
    "linear-gradient(-45deg, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

/** Toma como mucho `objetivo` puntos, repartidos parejo. Enseñar los
 *  cuatrocientos puntos de un contorno no enseña nada; enseñar uno de cada
 *  N, con el total dicho aparte, sí. */
function muestrear<T>(items: T[], objetivo: number): { puntos: T[]; paso: number; total: number } {
  const total = items.length;
  const paso = Math.max(1, Math.round(total / objetivo));
  return { puntos: items.filter((_, i) => i % paso === 0), paso, total };
}

/* AJUSTAR LOGOTIPO · el panel del compilador.
 *
 * Es el mismo en los dos lugares donde hace falta —la pantalla aislada y el
 * paso 3 del pedido— para que no haya dos versiones de la verdad. Recibe el
 * arte tal como llegó y devuelve el logotipo listo para el sistema.
 *
 * LO QUE REEMPLAZA, en las palabras del proceso real: captura de pantalla,
 * Paint, pegar, recortar al contorno, guardar respaldo, convertir el archivo, subir,
 * elegir técnica, abrir el Manual de medidas, ajustar dentro del círculo,
 * marcar los puntos a mano, recortar, definir la medida y capturar la clave.
 *
 * El editor manual sigue existiendo, pero como EXCEPCIÓN: solo cuando la
 * automatización no está segura de lo que hizo.
 */

/* El catálogo de hilos llega vacío a propósito: no lo tenemos y proponer un
 * color inventado haría creer que la sugerencia sirve. Ver
 * datos-reales/negocio/colores-hilo.json y §6 de contrato-existencia.md. */
const CATALOGO_HILOS: never[] = [];

/** Lo que más se pide, para no tener que escribirlo. */
const SUGERENCIAS = [
  "quítale el fondo",
  "recórtalo",
  "déjalo en un solo color",
  "súbele el contraste",
  "gíralo",
];

/** Las técnicas con su NOMBRE del catálogo: el ERP filtra por la primera letra
 *  de ese nombre, así que no es una etiqueta decorativa. */
export const TECNICAS: { valor: TipoLogotipo; nombre: string }[] = [
  { valor: 1, nombre: "Bordado" },
  { valor: 3, nombre: "Impreso" },
  { valor: 5, nombre: "Gorra" },
  { valor: 8, nombre: "Vinil" },
];

/** De qué técnica del compilador habla un nombre del catálogo de bordado.
 *
 * El estudio maneja nombres largos y reales —«Bordado dry action», «Bordado con
 * Aplicación»— y el compilador maneja las cuatro claves que el ERP filtra por
 * la primera letra del nombre. El emparejamiento es por prefijo y cae en
 * Bordado, que es lo que se pide en 7 de cada 10 pedidos. */
export function tecnicaDelCompilador(nombre: string): TipoLogotipo {
  const n = nombre.trim().toLowerCase();
  const exacta = TECNICAS.find((t) => t.nombre.toLowerCase() === n);
  if (exacta) return exacta.valor;
  const porPrefijo = TECNICAS.find((t) => n.startsWith(t.nombre.toLowerCase()));
  return porPrefijo?.valor ?? 1;
}

export function AjustarLogotipo({
  src,
  onUsar,
  onResultado,
  onAjustarAMano,
  posicionFijada,
  modelo,
  tecnicaFijada,
  lugarDeOtraSeccion,
}: {
  /** El arte tal como llegó. Nunca se sobrescribe (R13). */
  src: string;
  /* ── DÓNDE VA Y CON QUÉ, CUANDO YA LO DECIDIÓ QUIEN NOS MONTA ───────────
   *
   * ESTE PANEL VIVE EN TRES SITIOS: la pantalla suelta de /logotipo, el paso 3
   * del pedido, y el estudio de bordado. En los dos primeros es el único que
   * sabe dónde va el bordado, así que pregunta. En el estudio NO: ahí la
   * posición y la técnica ya están elegidas en la pantalla de al lado.
   *
   * EL DEFECTO QUE ESTO CIERRA. Mientras este panel guardaba su propia
   * posición, el estudio tenía DOS respuestas vivas a «¿dónde va?» a un dedo
   * de distancia, y ninguna sabía de la otra. USAR LOGOTIPO devolvía una
   * medida calculada contra ESTA posición y este aro, y el estudio la
   * guardaba como la medida definitiva de un bordado que su propio panel
   * decía que iba en otro lado. Se borda, y un bordado no se deshace.
   *
   * Cuando llegan fijadas, los controles correspondientes NO se dibujan: un
   * control que no manda es peor que ninguno. En su lugar se dice de dónde
   * vienen. */
  posicionFijada?: string | undefined;
  /** El genérico de la prenda. La misma clave de posición tiene medidas y
   *  descripción distintas según el tipo de prenda (08-01-4C: aro 11 en Polo
   *  Caballero, 8.5 en Polo Prime Dama): sin modelo se toma la primera vigente. */
  modelo?: string | null | undefined;
  tecnicaFijada?: TipoLogotipo | undefined;
  /** EL LUGAR SE ELIGE EN OTRA SECCIÓN DE LA MISMA PANTALLA (/logotipo). Allí
   *  se preguntaba dos veces «¿dónde va?»: aquí y en «De qué tamaño queda, y
   *  dónde». Con esto definido, este panel no pregunta: usa ese lugar —o el
   *  de siempre mientras no haya uno— y dice de dónde sale. El aro y la
   *  técnica se siguen eligiendo aquí. `undefined` = pregunta como antes. */
  lugarDeOtraSeccion?: string | null;
  /** Se llama con el resultado cuando quien atiende lo da por bueno. */
  onUsar: (r: Resultado) => void;
  /** Se llama en cuanto el ajuste termina, ANTES de que nadie lo dé por bueno.
   *  Existe para que el bastidor de al lado enseñe el arte ya preparado en el
   *  mismo momento en que se genera: mirar el resultado en la miniatura de aquí
   *  y tener que aceptarlo para verlo en el aro era pedir un acto de fe. No
   *  aplica nada — eso sigue siendo cosa de `onUsar`. */
  onResultado?: (r: Resultado) => void;
  /** El escape para cuando la automatización no alcanza. */
  onAjustarAMano?: () => void;
}) {
  const [tipoPropio, setTipoPropio] = useState<TipoLogotipo>(1);
  const [aroPropio, setAroPropio] = useState<number | "auto">("auto");
  /* DÓNDE va. Manda sobre el aro: en un pecho no se puede montar un bastidor
   * de 28 cm. Arranca en pecho izquierdo, que es el default del pedido y el
   * más restrictivo de los comunes — equivocarse hacia lo chico se corrige;
   * hacia lo grande se descubre en el área de bordado. */
  const tipoParaLista = tecnicaFijada ?? tipoPropio;
  /* SÓLO POSICIONES DEL ERP para esta prenda y esta técnica (Diego,
   * 2026-10-08). Antes este selector ofrecía las cinco claves cortas de
   * `POSICIONES_PREVIA` («98», «NX»…), que no siempre existen en el ERP. */
  const posicionesDelErp = useMemo(
    () =>
      modelo
        ? posicionesDelMapa(
            modelo,
            TECNICAS.find((t) => t.valor === tipoParaLista)?.nombre,
            /* Aquí se ajusta un LOGOTIPO: la parte que sólo tiene posiciones
             * de «TEXTO» no se ofrece, como el punto que el ERP no dibuja
             * (Diego, 2026-10-08; UscImagenPrendaPosicion.cs:305, :355). */
          ).filter((p) => !esPosicionDeTexto(p.descripcion))
        : [],
    [modelo, tipoParaLista],
  );
  const [posicionElegida, setPosicionPropia] = useState<string | null>(null);
  const posicionPropia =
    posicionElegida && posicionesDelErp.some((p) => p.clave === posicionElegida)
      ? posicionElegida
      : ((posicionesDelErp.find((p) => p.nombre === POSICION_DEFAULT.nombre) ?? posicionesDelErp[0])
          ?.clave ?? "");

  /** Lo que de verdad se usa para ajustar. Lo fijado por quien nos monta gana
   *  siempre: es el único que puede saber si hay otra pantalla decidiendo. */
  const lugarAbajo = lugarDeOtraSeccion !== undefined;
  const posicion =
    posicionFijada ??
    (lugarAbajo ? (lugarDeOtraSeccion ?? POSICION_DEFAULT.clave) : posicionPropia);
  const tipo = tecnicaFijada ?? tipoPropio;
  /* EL ARO SIGUE A LA POSICIÓN. Con la posición fijada, forzar un bastidor
   * aquí sería reabrir la misma contradicción por otra puerta: el estudio ya
   * calcula el suyo con `aroParaLaPosicion`. «auto» es justo lo que hace el
   * ERP —el más chico donde quepa— así que los dos llegan al mismo aro. */
  const aro = posicionFijada != null ? "auto" : aroPropio;
  const decideElEstudio = posicionFijada != null;

  /** El nombre de la posición COMO SE DICE EN MOSTRADOR.
   *
   * `POSICIONES_PREVIA` solo conoce las cinco claves del flujo rápido; el
   * estudio trabaja con las del catálogo completo —`0801DZ`—, así que buscar
   * ahí devolvía la clave cruda. Eso lo lee el cliente por encima del
   * mostrador, y una clave del ERP no le dice nada. Se resuelve contra el
   * catálogo real y se traduce al nombre de sucursal («Lado izquierdo»). */
  const nombreDeLaPosicion = useMemo(() => {
    const previa = POSICIONES_PREVIA.find((p) => p.clave === posicion);
    if (previa) return enMostrador(previa.nombre);
    const delCatalogo = buscarPosicion(posicion, modelo);
    return delCatalogo ? enMostrador(encuadreDe(delCatalogo.descripcion).nombre) : posicion;
  }, [posicion, modelo]);
  const [descripcion, setDescripcion] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [r, setR] = useState<Resultado | null>(null);
  /* El tamaño real de la foto ORIGINAL, para poder ubicar `verticesTrazados`
   * en su sitio: esos puntos viven en el lienzo de trabajo (hasta
   * `LADO_DEL_ERP` de lado), que es la foto reducida en la misma proporción.
   * Sin el tamaño real no hay con qué reconstruir esa proporción. */
  const [medidaOriginal, setMedidaOriginal] = useState<{ w: number; h: number } | null>(null);

  /* POR QUE ESTE ESTADO EXISTE.
   *
   * `ajustarLogotipo` LANZA cuando el navegador no puede decodificar el
   * archivo, y el caso de todos los dias es un HEIC: es como el iPhone guarda
   * las fotos de fabrica, y Chrome no lo abre. Aqui habia un `try/finally` sin
   * `catch`, asi que el error se perdia, el boton volvia a decir AJUSTAR
   * LOGOTIPO y la pantalla se quedaba EXACTAMENTE IGUAL. Quien atiende lo
   * vuelve a oprimir, pasa lo mismo, y no hay nada que leer: ni un error, ni un
   * aviso, ni una pista. Un sistema que no puede hacer algo tiene que decirlo. */
  const [noSePudo, setNoSePudo] = useState<string | null>(null);
  /* EL PIPELINE DE LA FOTO (`prepararLogotipo`): el mismo punto de entrada que
   * usan el pedido y el portal. Corre junto a la medición del ERP y enseña lo
   * que hizo con la foto —original contra el recorte limpio y centrado— o, si
   * la foto no alcanza, qué volver a tomar. Si falla, la medición sigue y se
   * dice por qué. */
  const [preparado, setPreparado] = useState<LogotipoPreparado | null>(null);
  const [pipelineRoto, setPipelineRoto] = useState<string | null>(null);

  async function ajustar() {
    setTrabajando(true);
    setNoSePudo(null);
    setMedidaOriginal(null);
    setPreparado(null);
    setPipelineRoto(null);
    const pipeline = prepararLogotipo(src, { posicion })
      .then((p) => setPreparado(p))
      .catch((e: unknown) =>
        setPipelineRoto(e instanceof Error ? e.message : "El pipeline de la foto no terminó."),
      );
    try {
      const hecho = await ajustarLogotipo(src, {
        tipo,
        aro,
        catalogoHilos: CATALOGO_HILOS,
        observaciones: "",
        descripcion,
        tecnica: TECNICAS.find((t) => t.valor === tipo)?.nombre ?? "Bordado",
        posicionClave: posicion,
      });
      setR(hecho);
      onResultado?.(hecho);
    } catch {
      /* No se nombra el archivo porque aqui ya solo hay un data URL: el nombre
       * se perdio al leerlo. `motivoNoSePudoLeer` sin datos sigue diciendo que
       * se acepta y que hacer, que es lo minimo que se le debe a quien esta
       * parada frente al cliente. */
      setNoSePudo(motivoNoSePudoLeer());
    } finally {
      /* Los dos corren a la vez; la pantalla enseña los dos juntos. */
      await pipeline;
      setTrabajando(false);
    }
  }

  const dudoso = r !== null && r.confianza < CONFIANZA_MINIMA;
  /* EL NOMBRE YA NO SE PIDE. El logo del cliente entra sin nombre: el alta
   * del NT lo lleva en la descripción y, si nadie lo escribe, se va vacía y
   * así se ve en «Lo que queda registrado». Pedirlo aquí bloqueaba «Usar
   * logotipo» por un dato que el cliente no trae. */

  /* MIENTRAS TRABAJA, un texto que dice QUÉ está pasando —no un spinner
   * mudo—, igual que el resto del sistema (Paso3Bordado). */
  const textoTrabajando = useTextoRotando(trabajando, PASOS_GENERANDO);

  /* LA MEDIDA SE ESCRIBE FIJA. Contaba de 0 a su valor: durante medio
   * segundo la pantalla afirmaba medidas que no eran, justo la cifra que se le
   * lee al cliente. */

  /* EL CONTORNO PARA DIBUJAR ENCIMA DEL RESULTADO.
   *
   * `r.vertices` vive en las coordenadas del lienzo de trabajo del ERP (ver
   * `LADO_DEL_ERP` en logo-imagen.ts), y el PNG final es exactamente el
   * recorte a la caja que encierra esos mismos vértices, escalado sin
   * deformar. Por eso basta con normalizar los puntos a su propia caja —
   * restarles el mínimo— y usarlos como viewBox: encajan sobre la imagen
   * sin tener que rehacer ninguna cuenta de las que ya hizo el compilador. */
  const contorno = useMemo(() => {
    if (!r || r.vertices.length < 3) return null;
    const xs = r.vertices.map((p) => p.x);
    const ys = r.vertices.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const ancho = Math.max(...xs) - minX || 1;
    const alto = Math.max(...ys) - minY || 1;
    const normalizados = r.vertices.map((p) => ({ x: p.x - minX, y: p.y - minY }));
    const puntos = normalizados.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    let largo = 0;
    for (let i = 0; i < r.vertices.length; i++) {
      const a = r.vertices[i]!;
      const b = r.vertices[(i + 1) % r.vertices.length]!;
      largo += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return { ancho, alto, puntos, normalizados, largo: Math.max(1, Math.round(largo)) };
  }, [r]);

  /* LOS PUNTOS DEL CONTORNO SOBRE EL RESULTADO, no solo la línea: es lo que
   * pidió el dueño del producto, con todas sus letras. Un radio proporcional
   * al tamaño del recorte para que se vea igual de bien en un logo chico que
   * en uno que casi llena el lienzo de trabajo. */
  const marcasResultado = useMemo(() => {
    if (!contorno) return null;
    const radio = Math.max(2, Math.max(contorno.ancho, contorno.alto) * 0.02);
    return { ...muestrear(contorno.normalizados, 40), radio };
  }, [contorno]);

  /* EL TRAZO SOBRE LA FOTO TAL COMO LLEGÓ, no sobre el recorte.
   *
   * `verticesTrazados` vive en el lienzo de trabajo (hasta `LADO_DEL_ERP` de
   * lado) —la misma reducción que hace `logo-imagen.ts` antes de medir—, así
   * que para ubicarlo hay que reconstruir ESA MISMA reducción a partir del
   * tamaño real de la foto. Como en esta pantalla no hay observaciones que
   * puedan transformar el arte antes de trazarlo, la foto que se ve es
   * siempre la misma que se trazó: no hace falta ninguna otra cuenta. */
  const trazado = useMemo(() => {
    if (!r || !medidaOriginal || r.verticesTrazados.length < 3) return null;
    /* Si el pre-análisis recortó o enderezó la foto, el trazo vive en ESE
     * recorte y no en la foto que se ve: dibujarlo aquí lo pondría chueco. */
    if (r.preAnalisis?.aplicado) return null;
    const escala = Math.min(1, LADO_DEL_ERP / Math.max(medidaOriginal.w, medidaOriginal.h));
    const ancho = Math.max(1, Math.round(medidaOriginal.w * escala));
    const alto = Math.max(1, Math.round(medidaOriginal.h * escala));
    const puntos = r.verticesTrazados.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    return { ancho, alto, puntos };
  }, [r, medidaOriginal]);

  const marcasOriginal = useMemo(() => {
    if (!r || !trazado) return null;
    const radio = Math.max(1.5, Math.max(trazado.ancho, trazado.alto) * 0.014);
    return { ...muestrear(r.verticesTrazados, 40), radio };
  }, [r, trazado]);

  const bloqueantes = r?.reparos.filter((x) => x.bloquea) ?? [];

  /* EL BASTIDOR, AQUÍ MISMO, SOLO CUANDO NADIE MÁS LO ENSEÑA.
   *
   * `onResultado` existe para que la pantalla que envuelve a este panel
   * (el Estudio de bordado) pinte su PROPIO aro en cuanto el ajuste termina,
   * sin esperar a que se acepte. Cuando nadie lo escucha —el compilador
   * suelto en /logotipo, o el de paso 3— no hay ningún otro bastidor en la
   * pantalla, y ahí es donde el dueño se quedó sin ver "el logo recortado,
   * dentro del aro" al terminar: se enseña aquí mismo, con el arte FINAL. */
  const mostrarAroPropio = !onResultado;

  return (
    <div>
      {/* ── Con qué se va a hacer ──────────────────────────────────────── */}
      <section className="mt-3 flex flex-wrap items-end gap-4 rounded-2xl border border-border bg-card p-4">
        {!decideElEstudio && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">Técnica</span>
            <div className="flex flex-wrap gap-1.5">
              {TECNICAS.map((t) => (
                <button
                  key={t.valor}
                  type="button"
                  onClick={() => setTipoPropio(t.valor)}
                  className={`touch press rounded-xl border-2 px-3 text-xs font-bold ${
                    tipo === t.valor
                      ? "border-primary bg-brand-50 text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {t.nombre}
                </button>
              ))}
            </div>
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold text-foreground">
            Nombre del logotipo{" "}
            <span className="font-normal text-muted-foreground">(opcional)</span>
          </span>
          <input
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Mantenimiento y Montaje"
            aria-label="Nombre del logotipo"
            className="min-h-11 w-56 rounded-xl border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary"
          />
        </label>
        {!decideElEstudio && lugarAbajo && (
          <p
            data-testid="lugar-de-otra-seccion"
            className="max-w-[34ch] self-center text-[12px] leading-snug text-muted-foreground"
          >
            Se prepara para{" "}
            <span className="font-semibold text-foreground">{nombreDeLaPosicion}</span>. El lugar se
            elige en «De qué tamaño queda, y dónde».
          </p>
        )}
        {!decideElEstudio && !lugarAbajo && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">¿Dónde va?</span>
            {posicionesDelErp.length === 0 ? (
              <p
                role="alert"
                data-testid="prenda-sin-posiciones"
                className="max-w-[34ch] text-[12px] leading-snug font-medium text-warning-foreground"
              >
                {AVISO_SIN_POSICIONES}
              </p>
            ) : (
              <select
                value={posicion}
                onChange={(e) => setPosicionPropia(e.target.value)}
                aria-label="Dónde va el bordado"
                className="min-h-11 rounded-xl border border-input bg-card px-3 text-sm"
              >
                {posicionesDelErp.map((p) => (
                  <option key={p.clave} value={p.clave}>
                    {enMostrador(p.nombre)}
                    {p.maxCm != null ? ` · hasta ${p.maxCm} cm` : ""}
                  </option>
                ))}
              </select>
            )}
          </label>
        )}
        {!decideElEstudio && (
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">
              Aro (bastidor, ⌀ cm)
            </span>
            <select
              value={String(aro)}
              onChange={(e) =>
                setAroPropio(e.target.value === "auto" ? "auto" : Number(e.target.value))
              }
              aria-label="Aro"
              className="min-h-11 rounded-xl border border-input bg-card px-3 text-sm"
            >
              {/* El automático es lo que hace el ERP: el más chico donde quepa. */}
              <option value="auto">El que le quede</option>
              {AROS_CONOCIDOS.map((a) => (
                <option key={a} value={a}>
                  {a} cm
                </option>
              ))}
            </select>
          </label>
        )}

        {/* DE DÓNDE VIENEN, CUANDO NO SE ELIGEN AQUÍ. El control desaparece,
         * el dato no: quien ajusta tiene que poder ver contra qué se está
         * calculando sin cambiar de pantalla. */}
        {decideElEstudio && (
          <p className="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground">
            Se ajusta para{" "}
            <span className="font-semibold text-foreground">{nombreDeLaPosicion}</span> en{" "}
            <span className="font-semibold text-foreground">
              {TECNICAS.find((t) => t.valor === tipo)?.nombre ?? "Bordado"}
            </span>
            , como quedó elegido arriba. El bastidor lo decide la posición.
          </p>
        )}

        <button
          type="button"
          onClick={ajustar}
          disabled={trabajando}
          aria-busy={trabajando}
          className="touch press cta-primario ml-auto inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
        >
          {trabajando ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <Sparkles className="size-5" />
          )}
          {trabajando ? "Procesando…" : "Ajustar logotipo"}
        </button>

        {/* NO SE PUDO ABRIR. Va pegado al boton que lo intento, no arriba en
         * una franja: es la respuesta a ESE toque. */}
        {noSePudo && (
          <p
            role="alert"
            data-testid="no-se-pudo-leer"
            className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/8 px-3 py-2.5 text-[13px] leading-relaxed text-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <span>{noSePudo}</span>
          </p>
        )}
      </section>

      {/* ── Mientras trabaja ───────────────────────────────────────────── */}
      {trabajando && (
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          <div className="skeleton h-3.5 w-52 rounded" />
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="skeleton h-40 w-full rounded-xl" />
            <div className="skeleton h-40 w-full rounded-xl" />
          </div>
          <p role="status" className="mt-3 text-center text-xs font-bold text-primary">
            {textoTrabajando}
          </p>
        </section>
      )}

      {/* ── El resultado ───────────────────────────────────────────────── */}
      {r && !trabajando && (
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          {/* TÍTULOS DE APARTADO EN font-marca (Playfair Display, peso 600):
           * el mismo contraste que ya usa Paso3Bordado.tsx para separar, de
           * un vistazo, dónde termina un bloque y empieza el siguiente. Esta
           * pantalla encadena varios —resultado, antes y después, medida,
           * bitácora, reparos— que antes pesaban todos igual. */}
          <h3 className="font-marca text-xl font-semibold text-primary">
            {dudoso ? "Hace falta revisarlo" : "Logotipo ajustado"}
          </h3>

          {r.preAnalisis && <DiagnosticoDeLaFoto pre={r.preAnalisis} foto={r.original} />}

          <LoQueHizoElPipeline preparado={preparado} roto={pipelineRoto} />

          {/* Antes y después, para que se valide de un vistazo. El contorno
           * detectado se dibuja ENCIMA del resultado: es la prueba de que el
           * sistema no solo quitó el fondo, sino que sabe dónde termina el
           * arte. */}
          <h4 className="mt-3 font-marca text-base font-semibold text-foreground">
            Antes y después
          </h4>
          <div className="mt-2 grid grid-cols-2 gap-4">
            <figure>
              <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
                Original
              </figcaption>
              {/* MISMO TAMAÑO EN PANTALLA QUE EL RESULTADO —h-48 fijo en los
               * dos, no un max-h que cada quien llena a su aire—, para que de
               * verdad se puedan comparar uno junto al otro. */}
              <div className="relative h-48 w-full overflow-hidden rounded-xl border border-border bg-card">
                <img
                  src={r.original}
                  alt="Original"
                  className="absolute inset-0 h-full w-full object-contain p-2"
                  onLoad={(e) =>
                    setMedidaOriginal({
                      w: e.currentTarget.naturalWidth,
                      h: e.currentTarget.naturalHeight,
                    })
                  }
                />
                {trazado && (
                  <svg
                    aria-hidden
                    viewBox={`0 0 ${trazado.ancho} ${trazado.alto}`}
                    className="pointer-events-none absolute inset-0 h-full w-full p-2"
                  >
                    <polygon
                      points={trazado.puntos}
                      fill="none"
                      stroke="var(--primary)"
                      strokeOpacity={0.55}
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                    {marcasOriginal?.puntos.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r={marcasOriginal.radio}
                        fill="var(--primary)"
                      />
                    ))}
                  </svg>
                )}
              </div>
              {marcasOriginal && (
                <p className="mt-1 text-[10px] leading-tight text-muted-foreground">
                  Se detectaron {marcasOriginal.total} puntos de contorno
                  {marcasOriginal.paso > 1 ? ` (se marca 1 de cada ${marcasOriginal.paso})` : ""}.
                </p>
              )}
            </figure>
            <figure>
              <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
                Listo para el sistema
              </figcaption>
              {r.lista ? (
                <>
                  {/* SOBRE EL DAMERO, no sobre blanco: es la única forma de ver
                   * si el fondo de verdad se fue, porque un PNG transparente y
                   * uno blanco se ven idénticos sobre papel blanco. */}
                  <div
                    className="relative h-48 w-full overflow-hidden rounded-xl border-2 border-success"
                    style={DAMERO_TRANSPARENCIA}
                  >
                    <img
                      src={r.lista.png}
                      alt="Resultado"
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                    {contorno && (
                      <svg
                        aria-hidden
                        viewBox={`0 0 ${contorno.ancho} ${contorno.alto}`}
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <polygon
                          points={contorno.puntos}
                          fill="none"
                          stroke="var(--primary)"
                          strokeWidth={3}
                          strokeLinejoin="round"
                          className="draw-stroke-slow"
                          style={{ ["--largo" as string]: String(contorno.largo) }}
                        />
                        {marcasResultado?.puntos.map((p, i) => (
                          <circle
                            key={i}
                            cx={p.x}
                            cy={p.y}
                            r={marcasResultado.radio}
                            fill="var(--card)"
                            stroke="var(--primary)"
                            strokeWidth={marcasResultado.radio * 0.4}
                          />
                        ))}
                      </svg>
                    )}
                  </div>
                  {marcasResultado && (
                    <p className="mt-1 text-[10px] leading-tight text-muted-foreground">
                      Contorno con {marcasResultado.total} puntos
                      {marcasResultado.paso > 1
                        ? ` (se marca 1 de cada ${marcasResultado.paso})`
                        : ""}
                      .
                    </p>
                  )}
                </>
              ) : (
                <p className="rounded-xl border border-destructive bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                  No se pudo preparar.
                </p>
              )}
            </figure>
          </div>

          {/* ── Dentro del bastidor, con el arte YA TERMINADO ─────────────────
           * Solo cuando nadie más lo enseña ya (ver `mostrarAroPropio`
           * arriba): si no, el mismo bastidor aparecería dos veces en la
           * misma pantalla. */}
          {mostrarAroPropio && r.lista && r.anchoCm != null && r.altoCm != null && (
            <div className="mt-4 rounded-xl border border-border bg-background p-3">
              <p className="mb-2 font-marca text-base font-semibold text-foreground">
                Dentro del bastidor
              </p>
              <PreviaDelAro
                posicion={posicion}
                anchoCm={r.anchoCm}
                altoCm={r.altoCm}
                src={r.lista.png}
                srcOriginal={r.original}
                aroDecidido={r.aro}
                encaje={r.encaje}
              />
            </div>
          )}

          {/* LA MEDIDA ES EL DATO PROTAGONISTA... PERO SOLO CUANDO ESTE PANEL
           * ES LA PANTALLA.
           *
           * En `/logotipo` este panel es todo lo que hay, y la medida tiene
           * que leerse de un vistazo. Dentro del estudio de bordado NO: ahí
           * arriba ya está la franja navy que contesta lo mismo —medida,
           * bastidor, tamaño y precio— y este bloque la repetía cuarenta
           * píxeles más abajo, con su propio número gigante y sus cuatro
           * datos. Dos respuestas a la misma pregunta en la misma pantalla es
           * lo que hay que quitar, aunque hoy coincidan: el día que no
           * coincidan, quien atiende no sabrá a cuál hacerle caso.
           *
           * Retocar el arte sí cambia la medida —cambia la proporción— y por
           * eso la franja de arriba se recalcula sola. Lo que este panel
           * aporta aquí es lo que la franja no puede enseñar: el antes y el
           * después del recorte. */}
          {decideElEstudio ? (
            <p
              data-testid="medida-la-decide-el-estudio"
              className="mt-4 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
            >
              La medida, el bastidor y el precio se recalcularon con este recorte y están{" "}
              <b className="text-foreground">arriba, en la franja azul</b>. Aquí abajo solo se
              revisa el arte: que el recorte siga el logotipo y que el fondo se haya ido.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-6 rounded-xl border border-primary/30 bg-brand-50 p-4">
              <div>
                <span className="block text-[11px] font-bold tracking-wide text-primary uppercase">
                  Medida
                </span>
                <p className="font-mono text-4xl font-bold tabular-nums text-foreground">
                  {r.anchoCm != null && r.altoCm != null
                    ? `${r.anchoCm.toFixed(1)} × ${r.altoCm.toFixed(1)} cm`
                    : "sin determinar"}
                </p>
              </div>
              {r.aro != null && (
                <div>
                  <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                    Aro
                  </span>
                  <p className="font-mono text-2xl font-bold tabular-nums text-foreground">
                    {r.aro} cm
                  </p>
                </div>
              )}
            </div>
          )}

          <dl
            className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-4"
            hidden={decideElEstudio}
          >
            <Dato
              titulo="Tamaño"
              valor={r.idTamano ? NOMBRE_ID_TAMANO[r.idTamano] : "sin determinar"}
            />
            <Dato titulo="Clave del tamaño" valor={r.claveTamano?.clave ?? "hay que elegirla"} />
            <Dato
              titulo="Formato"
              valor={r.lista ? `PNG ${r.lista.ancho} × ${r.lista.alto}` : "sin archivo preparado"}
            />
            {/* EL NOMBRE SALE DE `nombreDeLaPosicion`, que ya está calculado
             * arriba y sí resuelve las claves del catálogo completo.
             *
             * Aquí se buscaba otra vez contra `POSICIONES_PREVIA`, que solo
             * conoce las cinco claves del flujo rápido. Montado dentro del
             * estudio —donde la posición llega como `0801DZ`— no encontraba
             * nada y el renglón decía «Dónde va: —» junto a una medida
             * calculada precisamente PARA esa posición. */}
            <Dato
              titulo="Dónde va"
              valor={`${nombreDeLaPosicion}${
                topeDeLaPosicionElegida(posicion)
                  ? ` · ${describirTope(topeDeLaPosicionElegida(posicion)!)}`
                  : ""
              }`}
            />
          </dl>

          {/* La clave del artículo también la resuelve el estudio —su franja
           * ya dice LG001A— así que aquí este aviso solo repetía la duda de
           * un cálculo que no manda, y encima proponía artículos que no
           * vienen al caso para un pecho (cubrebocas, servilleta). */}
          {r.claveTamano?.estado === "preguntar" && !decideElEstudio && (
            <div className="mt-3 rounded-xl border border-warning bg-warning/10 p-3">
              <p className="text-[11px] font-bold tracking-wide text-warning-foreground uppercase">
                Hay más de un artículo para esta combinación
              </p>
              <p className="mt-1 text-xs text-warning-foreground">{r.claveTamano.mensaje}</p>
              <ul className="mt-1.5 space-y-0.5">
                {r.claveTamano.candidatas.map((c) => (
                  <li key={c.clave} className="text-xs text-foreground">
                    <span className="font-mono font-bold">{c.clave}</span> · {c.descripcion} ·{" "}
                    <span className="font-bold tabular-nums">{formatoMXN(c.precio)} + IVA</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Lo que se pidió por escrito, y qué se hizo con cada cosa. */}
          {r.encargos && r.encargos.tareas.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-background p-3">
              <p className="font-marca text-base font-semibold text-foreground">
                Lo que pediste por escrito
              </p>
              <ul className="mt-1.5 space-y-1">
                {r.encargos.tareas.map((t, i) => (
                  <li key={`${t.encargo}-${i}`} className="text-xs text-foreground">
                    <span className="font-semibold">“{t.encargo}”</span> — {t.respuesta}
                    {t.estado === "no-entendida" && (
                      <span className="font-semibold text-warning-foreground">
                        {" "}
                        (no se entendió)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* LA BITÁCORA ES LA PRUEBA DEL TRABAJO: cada paso que el sistema le
           * hizo a la imagen, en el orden en que ocurrió. Antes era letra
           * chica debajo del reparo en rojo; aquí es lo primero que se lee
           * después de ver el antes y el después. Cada renglón se puede abrir
           * para ver su porqué, citado o declarado como decisión propia — ver
           * `porqueDe` en src/lib/porque-del-ajuste.ts. LA LISTA Y SUS
           * ETIQUETAS ("Regla del ERP" / "Decisión nuestra") SE QUEDAN
           * SIEMPRE A LA VISTA: solo se agranda el título, nunca se esconde
           * el contenido detrás de un clic. */}
          <h4 className="mt-5 font-marca text-lg font-semibold text-foreground">
            Esto es lo que le hice a tu imagen
          </h4>
          <ol className="mt-2 space-y-1.5">
            {r.bitacora.map((paso, i) => (
              <PasoDeBitacora key={`${paso}-${i}`} paso={paso} indice={i} />
            ))}
          </ol>

          {/* PLACEHOLDER HONESTO: si la confianza no alcanza o quedaron dudas,
           * se dice con todas sus letras. No se esconde por limpieza visual. */}
          {r.dudas.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {r.dudas.map((d) => (
                <li
                  key={d.id}
                  className="flex items-start gap-1.5 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] font-semibold text-warning-foreground"
                >
                  <CircleAlert className="mt-px size-3.5 shrink-0" />
                  {d.que}
                </li>
              ))}
            </ul>
          )}

          {/* El reparo va al final, y en tono de aviso —no de rechazo—: es lo
           * último que se revisa, no lo primero que asusta. Cuando no hay
           * nada que reparar, se dice: el hueco vacío también sería
           * esconder información. */}
          {bloqueantes.length > 0 ? (
            <div className="mt-4 rounded-xl border border-warning bg-warning/10 p-3">
              <p className="text-[11px] font-bold tracking-wide text-warning-foreground uppercase">
                Así el sistema lo rechazaría
              </p>
              <ul className="mt-1.5 space-y-1">
                {bloqueantes.map((x) => (
                  <li key={x.id} className="text-xs font-semibold text-warning-foreground">
                    {x.que}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-success">
              <Check className="size-3.5 shrink-0" strokeWidth={3} />
              El logotipo pasa limpio: nada de esto lo rechazaría el sistema.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            {dudoso ? (
              <>
                {onAjustarAMano && (
                  <button
                    type="button"
                    onClick={onAjustarAMano}
                    className="touch press inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-warning bg-card px-5 text-sm font-bold text-warning-foreground"
                  >
                    <PencilRuler className="size-4" />
                    Ajustar a mano
                  </button>
                )}
                {/* SALIDA, NO ATAJO. Cuando el recorte sale dudoso —una foto que
                 * llena el cuadro es el caso de todos los días— antes no quedaba
                 * NINGÚN botón: quien atiende llegaba a un callejón sin salida y
                 * el arte preparado no se podía usar. El resultado se puede usar
                 * igual, pero con su nombre puesto y en tono de aviso, con los
                 * reparos de arriba a la vista. Marcado, nunca en silencio. */}
                <button
                  type="button"
                  onClick={() => onUsar(r)}
                  data-testid="usar-aunque-dudoso"
                  className="touch press inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-warning bg-card px-5 text-sm font-bold text-warning-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="size-4" strokeWidth={3} />
                  Usarlo así, ya lo revisé
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onUsar(r)}
                className="touch press cta-primario inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
              >
                <Check className="size-5" strokeWidth={3} />
                Usar logotipo
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

const VEREDICTO_DE_FOTO: Record<PreAnalisis["veredicto"], { texto: string; clase: string }> = {
  apta: { texto: "Foto apta", clase: "border-success text-success" },
  "con-reservas": {
    texto: "Foto con reservas",
    clase: "border-warning bg-warning/10 text-warning-foreground",
  },
  "volver-a-tomar": {
    texto: "Volver a tomar la foto",
    clase: "border-destructive bg-destructive/10 text-destructive",
  },
};

/** LO QUE EL PRE-ANÁLISIS VIO EN LA FOTO, antes de medir nada: el veredicto,
 *  lo que corrigió, lo que hay que volver a tomar y dónde encontró el logotipo.
 *  La caja se dibuja sobre la foto tal como llegó: `diagnostico.logo.caja`
 *  está en las coordenadas de la foto leída (`anchoPx × altoPx`), y un viewBox
 *  con esa misma medida encaja igual que el `object-contain` de la imagen. */
function DiagnosticoDeLaFoto({ pre, foto }: { pre: PreAnalisis; foto: string }) {
  const v = VEREDICTO_DE_FOTO[pre.veredicto];
  const d = pre.diagnostico;
  const caja = d.logo.caja;
  const volver = pre.problemas.filter((p) => p.volverATomar);
  const avisos = pre.problemas.filter((p) => !p.volverATomar);
  const grosor = Math.max(2, Math.max(d.anchoPx, d.altoPx) * 0.006);
  return (
    <div
      data-testid="diagnostico-de-la-foto"
      data-veredicto={pre.veredicto}
      className="mt-3 grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-[9rem_1fr]"
    >
      <div className="relative h-36 w-full overflow-hidden rounded-lg border border-border bg-card">
        <img
          src={foto}
          alt="Foto recibida, con la caja del logotipo"
          className="absolute inset-0 h-full w-full object-contain"
        />
        {caja && d.anchoPx > 0 && d.altoPx > 0 && (
          <svg
            viewBox={`0 0 ${d.anchoPx} ${d.altoPx}`}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
          >
            <rect
              x={caja.x}
              y={caja.y}
              width={caja.ancho}
              height={caja.alto}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={grosor}
              strokeDasharray={`${grosor * 3} ${grosor * 2}`}
            />
          </svg>
        )}
      </div>
      <div className="min-w-0 text-xs">
        <span
          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase ${v.clase}`}
        >
          {v.texto}
        </span>
        <p className="mt-1.5 leading-snug text-muted-foreground">{pre.resumen}</p>
        {pre.hecho.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {pre.hecho.map((h) => (
              <li key={h.id} className="flex items-start gap-1.5 text-foreground">
                <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                {h.que}
              </li>
            ))}
          </ul>
        )}
        {volver.length > 0 && (
          <>
            <p className="mt-2 text-[11px] font-bold tracking-wide text-destructive uppercase">
              Qué volver a tomar
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {volver.map((p) => (
                <li key={p.id} className="flex items-start gap-1.5 font-semibold text-foreground">
                  <TriangleAlert className="mt-0.5 size-3 shrink-0 text-destructive" aria-hidden />
                  {p.volverATomar}
                </li>
              ))}
            </ul>
          </>
        )}
        {avisos.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {avisos.map((p) => (
              <li key={p.id} className="text-warning-foreground">
                {p.que}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {titulo}
      </dt>
      <dd className="font-semibold text-foreground">{valor}</dd>
    </div>
  );
}

/** UN RENGLÓN DE LA BITÁCORA, con su porqué a un toque de distancia.
 *
 * Cerrado por omisión: la bitácora sigue leyéndose de un vistazo, como
 * siempre. Al abrirse, `porqueDe` (src/lib/porque-del-ajuste.ts) dice si el
 * paso es una regla del ERP —con su cita— o una decisión propia —con su
 * porqué y, si aplica, lo que sigue pendiente de confirmar—. Si no hay nada
 * que respaldarlo, se dice así: sin inventar una cita que no se leyó.
 *
 * LA ETIQUETA JUNTO AL TEXTO ES LA REGLA DURA: quien atiende tiene que poder
 * distinguir fidelidad al ERP de criterio propio SIN abrir nada. */
function PasoDeBitacora({ paso, indice }: { paso: string; indice: number }) {
  const [abierto, setAbierto] = useState(false);
  const respaldo = useMemo(() => porqueDe(paso), [paso]);

  return (
    <li className="stagger text-xs text-foreground" style={{ ["--i" as string]: String(indice) }}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="press flex min-h-6 w-full items-start gap-2 text-left"
      >
        <svg viewBox="0 0 24 24" className="mt-0.5 size-3.5 shrink-0" fill="none" aria-hidden>
          <path
            d="M4 12.5 9.5 18 20 6.5"
            stroke="var(--success)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="draw-stroke"
            style={{ ["--largo" as string]: "26", animationDelay: `${indice * 55}ms` }}
          />
        </svg>
        <span className="flex-1">{paso}</span>
        {respaldo.clase === "regla-del-erp" && (
          <span className="shrink-0 rounded-full border border-primary/30 bg-brand-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-primary uppercase">
            Regla del ERP
          </span>
        )}
        {respaldo.clase === "decision-nuestra" && (
          <span className="shrink-0 rounded-full border border-warning bg-warning/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-warning-foreground uppercase">
            Decisión nuestra
          </span>
        )}
        <ChevronDown
          className={`mt-0.5 size-3 shrink-0 text-muted-foreground transition-transform duration-300 ${
            abierto ? "rotate-180" : ""
          }`}
        />
      </button>
      <div className="disclose" data-abierto={abierto}>
        <div className="mt-1.5 ml-5 rounded-lg border border-border bg-background px-2.5 py-2">
          {respaldo.clase === "sin-respaldo" ? (
            <p className="text-[11px] leading-snug text-muted-foreground">
              Sin respaldo: no hay una regla del ERP ni una decisión documentada para este paso.
            </p>
          ) : (
            <>
              <p className="text-[11px] leading-snug text-foreground">{respaldo.porque}</p>
              {respaldo.clase === "regla-del-erp" && (
                <p className="mt-1 font-mono text-[10px] leading-snug text-muted-foreground">
                  {respaldo.cita}
                </p>
              )}
              {respaldo.clase === "decision-nuestra" && respaldo.pendiente && (
                <p className="mt-1.5 rounded-md border border-warning bg-warning/10 px-2 py-1 text-[10px] leading-snug text-warning-foreground">
                  {respaldo.pendiente}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/** LO QUE HIZO EL PIPELINE CON LA FOTO: la original contra el logotipo solo,
 *  sin fondo y centrado con margen parejo. Si la foto no alcanzó, no se
 *  inventa un recorte: se dice qué volver a tomar. */
function LoQueHizoElPipeline({
  preparado,
  roto,
}: {
  preparado: LogotipoPreparado | null;
  roto: string | null;
}) {
  if (roto) {
    return (
      <p
        data-testid="pipeline-roto"
        className="mt-3 rounded-xl border border-warning/60 bg-card p-3 text-xs text-foreground"
      >
        El recorte automático no terminó: {roto}
      </p>
    );
  }
  if (!preparado) return null;
  if (preparado.estado === "volver-a-tomar" || !preparado.imagenes.final) {
    return (
      <section
        data-testid="pipeline-volver-a-tomar"
        className="mt-3 rounded-xl border-2 border-warning/60 bg-card p-3"
      >
        <h4 className="font-marca text-base font-semibold text-foreground">
          Hay que volver a tomar la foto
        </h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-foreground">
          {preparado.volverATomar.map((v) => (
            <li key={v}>{v}</li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section data-testid="pipeline-del-logotipo" data-estado={preparado.estado} className="mt-3">
      <h4 className="font-marca text-base font-semibold text-foreground">
        Lo que hizo el sistema con la foto
      </h4>
      <div className="mt-2 grid grid-cols-2 gap-4">
        <figure>
          <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
            Como llegó
          </figcaption>
          <div className="relative h-40 w-full overflow-hidden rounded-xl border border-border bg-card">
            <img
              src={preparado.imagenes.original}
              alt="La foto como llegó"
              className="absolute inset-0 h-full w-full object-contain p-2"
            />
          </div>
        </figure>
        <figure>
          <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
            Recortado, sin fondo y centrado
          </figcaption>
          <div
            className="relative h-40 w-full overflow-hidden rounded-xl border border-border"
            style={DAMERO_TRANSPARENCIA}
          >
            <img
              data-testid="pipeline-final"
              src={preparado.imagenes.final}
              alt="El logotipo recortado, sin fondo y centrado"
              className="absolute inset-0 h-full w-full object-contain p-2"
            />
          </div>
        </figure>
      </div>
      {preparado.estado === "sin-vector" && preparado.motivoSinVector && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          Sin vector: {preparado.motivoSinVector}
        </p>
      )}
    </section>
  );
}
