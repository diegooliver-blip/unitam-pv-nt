import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ImageUp, RefreshCw, Smartphone, TriangleAlert, Upload } from "lucide-react";
import QRCode from "qrcode";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import {
  consultarLogo,
  destinoDeSubida,
  nuevaSesion,
  type EstadoDelAlmacen,
} from "@/lib/relay-logo";
import { EstudioLogo } from "@/components/erp/EstudioLogo";
import { EnvioAlSistema } from "@/components/erp/EnvioAlSistema";
import { MapaDeHilos } from "@/components/erp/MapaDeHilos";
import { CorteEnElAro } from "@/components/erp/CorteEnElAro";
import { BordadoEnLaPrenda } from "@/components/erp/BordadoEnLaPrenda";
import type { EncuadreConfirmado } from "@/lib/corte-en-el-aro";
import { FichaDelLogotipo } from "@/components/erp/FichaDelLogotipo";
import { AjusteDelLogotipo } from "@/components/erp/AjusteDelLogotipo";
import type { AjusteDeLogotipo } from "@/lib/ajuste-logo";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { Resultado } from "@/lib/logo-imagen";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { ACCEPT_DE_ARCHIVO, motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import type { LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import { EstacionDeBordado } from "@/components/erp/bordado/portal/automatico/EstacionDeBordado";
import { ResultadoDelLogotipo } from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";
import type { EtapaAutomatica } from "@/components/erp/bordado/portal/automatico/tipos";
import {
  cerrarPendientes,
  conAviso,
  etapasIniciales,
  resultadoDeUnFallo,
  resultadoDesdeElPipeline,
} from "@/components/erp/bordado/portal/automatico/desde-el-pipeline";
import {
  notaDeReconstruccion,
  type ProcedenciaReconstruida,
} from "@/lib/vector/reconstruir-logotipo";

/* ═══════════════════════════════════════════════════════════════════════════
 * /logotipo · AJUSTE DEL BORDADO, de punta a punta
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ESTA ES LA PANTALLA. No la de dentro del pedido: ESTA. Es la que se abre
 * directo, la que se llama «Ajustar logotipo», y la que se usa para dejar listo
 * el arte de un cliente nuevo. El camino completo: el cliente escanea el código
 * desde su celular y sube el logotipo como lo tenga, aparece aquí solo, y quien
 * atiende lo ajusta, le pone hilos y lo manda al sistema.
 *
 * QUÉ ERA. Una columna de 768 px con DOCE bloques apilados uno debajo de otro
 * —el QR arrinconado en una esquina de 160 px, un `input file` nativo, el panel
 * del compilador, el ajuste con dos desplegables grises de 34 px, el corte en
 * el aro, la vista bordada, el mapa de hilos, la ficha, el envío al sistema— y
 * todos del mismo tamaño, del mismo color y con el mismo peso. Para llegar al
 * final había que bajar cinco pantallas, y nada decía por dónde empezar.
 *
 * QUÉ ES AHORA. Dos columnas con un reparto que no cambia:
 *
 *   · A LA IZQUIERDA, EL ARTE, y se queda ahí. Cuando no hay nada, es el código
 *     para que el cliente lo mande —grande, con las cuatro escuadras del visor
 *     de cámara, porque el gesto se provoca y no se explica en un párrafo— más
 *     los tres pasos escritos PARA EL CLIENTE, que es quien tiene que hacerlos.
 *     Cuando ya llegó, es el logotipo, grande y aterrizando.
 *   · A LA DERECHA, EL TRABAJO. Los mismos bloques, con aire entre ellos, con
 *     un título en Playfair que dice de qué va cada uno, y con lo que casi
 *     nunca se toca —la tabla comparativa, la cobertura de la matriz— cerrado
 *     hasta que se pide.
 *
 * El movimiento sale de `styles-bordado.css`, que es la capa de esta sección.
 * Ninguna tipografía ni color nuevos: Playfair dice dónde estás, Geist dice qué
 * tocar, y navy/azure/success/warning son los tokens que ya existían.
 */

export const Route = createFileRoute("/logotipo")({
  head: () => ({ meta: [{ title: "UNITAM · Ajustar logotipo" }] }),
  component: Logotipo,
});

function Logotipo() {
  const [src, setSrc] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [nombre, setNombre] = useState("");
  const [listo, setListo] = useState(false);
  /* El resultado se conserva para poder enseñar QUÉ se le mandaría al ERP.
   * Mientras no haya conexión, esa pantalla es la prueba. */
  const [resultado, setResultado] = useState<Resultado | null>(null);
  /* El estudio manual es la EXCEPCION: solo cuando el ajuste automatico no
   * esta seguro de lo que hizo. */
  const [estudio, setEstudio] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  /* El mapa de hilos por area (v33 T4/T5). Vive aqui y no dentro del panel
   * porque la Ficha lo necesita: es el mismo objeto, no una copia. */
  const [mapa, setMapa] = useState<Mapa | null>(null);
  /* El ajuste contra las reglas del ERP: posicion x modelo x talla. Vive aqui
   * porque la Ficha lo imprime, y tiene que ser el MISMO objeto, no una copia
   * recalculada. */
  const [ajuste, setAjuste] = useState<AjusteDeLogotipo | null>(null);
  /* EL CORTE CONFIRMADO ES EL ESLABON, no un adorno.
   *
   * Hasta aqui el sistema decidio solo: quito el fondo, marco los puntos,
   * recorto y encajo. Este es el punto donde una persona mira el resultado
   * dentro del bastidor, lo acomoda si hace falta y DICE QUE SI. De ahi en
   * adelante, esa medida confirmada es la que manda sobre los hilos, sobre el
   * estilo de bordado y sobre lo que el cliente firma. */
  const [corte, setCorte] = useState<EncuadreConfirmado | null>(null);

  /* ── EL CAMINO AUTOMÁTICO, que es el de siempre ─────────────────────────
   *
   * El cliente sólo sube su logo —aquí mismo o por QR— y el sistema hace todo:
   * `prepararLogotipo` avisa cada etapa en vivo (la estación la anima), luego
   * corre el ajuste del ERP sobre el logotipo YA recortado
   * (`ajustarParaElErpDesde`) y lee los hilos del final. Al terminar, el
   * resultado queda a la vista por default. El compilador manual de antes
   * («Prepáralo para bordar») sólo se abre con «Corregir algo». */
  const [etapas, setEtapas] = useState<EtapaAutomatica[]>(etapasIniciales);
  const [terminado, setTerminado] = useState(false);
  const [preparado, setPreparado] = useState<LogotipoPreparado | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [mapaAuto, setMapaAuto] = useState<Mapa | null>(null);
  const [verResultado, setVerResultado] = useState(false);
  const [corregir, setCorregir] = useState(false);
  /* LA RECONSTRUCCIÓN POR IA, sólo tras «volver a tomar». `reconstruyendo`:
   * se le está pidiendo al modelo. `propuesta`: regresó, pasó la compuerta y
   * el pipeline, y espera el «Usar este» del cliente. `procedencia`: ya la
   * aceptó; viaja a la ficha y al alta. `notaReconstruccion`: se intentó y no
   * salió igual. */
  const [reconstruyendo, setReconstruyendo] = useState(false);
  const [propuesta, setPropuesta] = useState<{
    reconstruida: string;
    preparado: LogotipoPreparado;
    etapas: EtapaAutomatica[];
    procedencia: ProcedenciaReconstruida;
  } | null>(null);
  const [procedencia, setProcedencia] = useState<ProcedenciaReconstruida | null>(null);
  const [notaReconstruccion, setNotaReconstruccion] = useState<string | null>(null);
  const alTerminar = useCallback(() => setVerResultado(true), []);
  /* Si alguien ya usó el resultado del compilador manual, el ajuste
   * automático que llegue tarde no lo pisa. */
  const usadoAMano = useRef(false);
  /* La posición con la que se ajusta sale de «De qué tamaño queda, y dónde»;
   * se lee de una ref para que moverla no vuelva a correr el pipeline. */
  const posicionActual = useRef<string>(POSICION_DEFAULT.clave);
  posicionActual.current = ajuste?.posicion.clave ?? POSICION_DEFAULT.clave;

  useEffect(() => {
    setEtapas(etapasIniciales());
    setTerminado(false);
    setPreparado(null);
    setFallo(null);
    setMapaAuto(null);
    setVerResultado(false);
    setCorregir(false);
    setReconstruyendo(false);
    setPropuesta(null);
    setProcedencia(null);
    setNotaReconstruccion(null);
    usadoAMano.current = false;
    if (!src) return;
    let vivo = true;
    void (async () => {
      const { prepararLogotipo } = await import("@/lib/vector/preparar-logotipo");
      let logotipo: LogotipoPreparado;
      try {
        logotipo = await prepararLogotipo(src, {
          posicion: posicionActual.current,
          onEtapa: (a) => {
            if (vivo) setEtapas((e) => conAviso(e, a));
          },
        });
      } catch (e) {
        if (!vivo) return;
        setEtapas((x) => cerrarPendientes(x));
        setFallo(e instanceof Error && e.message ? e.message : motivoNoSePudoLeer());
        setTerminado(true);
        return;
      }
      if (!vivo) return;
      setEtapas((x) => cerrarPendientes(x));
      setPreparado(logotipo);
      if (logotipo.estado === "volver-a-tomar") {
        /* LA FOTO NO ALCANZÓ: se intenta reconstruir (nunca antes). La estación
         * se queda esperando con «Reconstruyendo tu logotipo…». Apagado, falla
         * o rechazo: «Necesitamos otra foto», como siempre. */
        setReconstruyendo(true);
        setTerminado(true);
        const { reconstruirEnElNavegador } =
          await import("@/lib/vector/reconstruir-en-el-navegador");
        let etapasDeLaReconstruccion = etapasIniciales();
        const d = await reconstruirEnElNavegador(logotipo, src, async (s) => {
          const l = await prepararLogotipo(s, {
            posicion: posicionActual.current,
            onEtapa: (a) => {
              etapasDeLaReconstruccion = conAviso(etapasDeLaReconstruccion, a);
            },
          });
          return { aceptado: l.estado !== "volver-a-tomar", valor: l };
        }).catch((e: unknown) => {
          console.error("[reconstruccion-ia]", e);
          return { tipo: "fallo" as const, motivo: "" };
        });
        if (!vivo) return;
        if (d.tipo === "aceptada")
          setPropuesta({
            reconstruida: d.reconstruida,
            preparado: d.preparado,
            etapas: cerrarPendientes(etapasDeLaReconstruccion),
            procedencia: d.procedencia,
          });
        else if (d.tipo === "rechazada") setNotaReconstruccion(d.nota);
        setReconstruyendo(false);
        return;
      }
      setTerminado(true);
      await ajustarYLeer(logotipo, () => vivo);
    })();
    return () => {
      vivo = false;
    };
  }, [src, vuelta]);

  /** El ajuste del ERP y los hilos, sobre el logotipo final. Lo que salga
   *  alimenta los apartados de abajo como si se hubiera tocado «Usar». */
  async function ajustarYLeer(logotipo: LogotipoPreparado, vigente: () => boolean) {
    const { ajustarParaElErpDesde, leerHilosDelLogotipo } =
      await import("@/lib/vector/preparar-logotipo");
    const [r, m] = await Promise.all([
      ajustarParaElErpDesde(logotipo, posicionActual.current).catch(() => null),
      leerHilosDelLogotipo(logotipo).catch(() => null),
    ]);
    if (!vigente()) return;
    if (r && !usadoAMano.current) {
      setResultado(r);
      setListo(true);
    }
    setMapaAuto(m);
  }

  /** «Usar este»: el cliente dijo que la reconstrucción ES su logotipo. Recién
   *  aquí se vuelve el arte; la procedencia queda anotada para Diseño y el NT.
   *  Es ANTES de «generar» y «firmar», y no sustituye a ninguno. */
  const srcActual = useRef<string | null>(null);
  srcActual.current = src;
  function usarLaReconstruccion() {
    if (!propuesta) return;
    const p = propuesta;
    const arteDe = src;
    setPropuesta(null);
    setProcedencia(p.procedencia);
    setPreparado(p.preparado);
    setEtapas(p.etapas);
    void ajustarYLeer(p.preparado, () => arteDe === srcActual.current);
  }

  /* ARTE NUEVO, TODO NUEVO. Aquí se limpiaban el resultado y la palomita,
   * pero no el corte, el ajuste ni los hilos: con el archivo B en pantalla
   * seguía el «Corte confirmado» de A, y la ficha imprimía la medida y los
   * hilos del logotipo anterior. Todo lo que se decidió sobre un arte se va
   * con él. (Los paneles además se montan con `key` del arte: su estado
   * interno tampoco sobrevive al cambio.) */
  const nuevoArte = useCallback((dataUrl: string | null, n: string) => {
    /* El MISMO archivo otra vez también vuelve a correr el pipeline: sin esta
     * vuelta, `src` no cambiaba y el efecto no corría con lo de arriba ya
     * limpio (sin medida ni hilos). */
    setVuelta((v) => v + 1);
    setSrc(dataUrl);
    setNombre(n);
    setListo(false);
    setResultado(null);
    setCorte(null);
    setAjuste(null);
    setMapa(null);
  }, []);

  /* LA MISMA PUERTA PARA TODO. Era un `FileReader` sin `onerror`: un HEIC, un
   * PDF o un JPG en CMYK se leían como data URL, y la falla aparecía después,
   * muda, en el pipeline. Ahora el archivo pasa por `normalizarImagen` —la
   * misma que usan el pedido y el celular— y lo que no se pueda abrir se dice
   * aquí, con el motivo, antes de tocar el arte que ya había. */
  const [noSeLeyo, setNoSeLeyo] = useState<string | null>(null);
  const [avisosDeEntrada, setAvisosDeEntrada] = useState<string[]>([]);
  async function recibir(f: File | undefined) {
    if (!f) return;
    setNoSeLeyo(null);
    try {
      const { normalizarImagen } = await import("@/lib/entrada-de-imagen");
      const n = await normalizarImagen(f);
      setAvisosDeEntrada(n.avisos);
      nuevoArte(n.dataUrl, f.name);
    } catch (e) {
      setNoSeLeyo(
        e instanceof Error && e.name === "ImagenQueNoEntra"
          ? e.message
          : motivoNoSePudoLeer(f.name, f.type),
      );
    }
  }

  const resultadoBase =
    !terminado || !src
      ? null
      : preparado
        ? resultadoDesdeElPipeline(preparado, etapas, {
            medidaCm:
              resultado?.anchoCm != null && resultado.altoCm != null
                ? { ancho: resultado.anchoCm, alto: resultado.altoCm }
                : null,
            mapa: mapaAuto,
          })
        : fallo
          ? resultadoDeUnFallo(src, etapas, fallo)
          : null;
  const resultadoAuto =
    resultadoBase && src
      ? {
          ...resultadoBase,
          /* «Así llegó» es SIEMPRE la foto del cliente, aunque el arte salga
           * de la reconstrucción. */
          ...(procedencia ? { recibida: src, reconstruidoPorIA: true } : {}),
          ...(notaReconstruccion ? { notaReconstruccion } : {}),
          ...(propuesta
            ? {
                reconstruccion: {
                  original: src,
                  reconstruida: propuesta.preparado.imagenes.final ?? propuesta.reconstruida,
                  onUsar: usarLaReconstruccion,
                  onOtraFoto: () => archivo.current?.click(),
                },
              }
            : {}),
        }
      : null;

  /* EL NÚMERO SE CUENTA SOBRE LO QUE DE VERDAD SE PINTA. Cuatro de los seis
   * apartados son condicionales —no hay bastidor que acomodar sin arte
   * recortado, ni vista bordada sin corte confirmado—, así que con los números
   * escritos a mano la pantalla abría enseñando «2» y «5» y saltándose el 1, el
   * 3 y el 4. Un número que brinca es peor que no tener número: dice que falta
   * algo y no dice qué.
   *
   * Se cuenta en el orden del marcado, y los apartados que no se pintan no
   * gastan número porque `&&` ni evalúa su elemento. */
  let cuenta = 0;
  const paso = () => String(++cuenta);

  /** Quitar este arte: todo lo que era de él se va, y vuelve la entrada
   *  (el QR se monta de nuevo con una sesión nueva). */
  function quitarArte() {
    setNoSeLeyo(null);
    setAvisosDeEntrada([]);
    if (archivo.current) archivo.current.value = "";
    nuevoArte(null, "");
  }

  const desdeElCelular = useCallback(
    (dataUrl: string, n: string) => {
      setNoSeLeyo(null);
      setAvisosDeEntrada([]);
      nuevoArte(dataUrl, n);
    },
    [nuevoArte],
  );

  return (
    <main className="mx-auto w-full max-w-[1400px] px-5 py-7 sm:px-8">
      {/* ── La cabecera ──────────────────────────────────────────────────
       * El rótulo dice en qué sección estás; el título, de qué es la pantalla.
       * Antes el título iba en Geist a 24 px, igual que cualquier otro texto de
       * la página, y no se distinguía de los seis encabezados de abajo. */}
      <header>
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.18em] text-azure uppercase">
          <Smartphone className="size-3.5" aria-hidden />
          Ajuste del bordado
        </p>
        <h1 className="mt-1.5 font-marca text-[30px] leading-none font-semibold text-foreground sm:text-[40px]">
          Logotipo del cliente
        </h1>
        <p className="mt-2.5 max-w-[62ch] text-[15px] leading-relaxed text-muted-foreground">
          Que lo suba desde su celular con el código, o súbelo tú. No hace falta recortarlo, ni
          convertirlo, ni saber de qué tamaño va: eso lo hace el sistema y te dice qué hizo.
        </p>
      </header>

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-9">
        {/* ═══ IZQUIERDA · EL ARTE, Y SE QUEDA AHÍ ═══════════════════════
         * Pegado arriba en pantalla grande: es contra esto que se decide todo
         * lo de la derecha, y bajaba de la vista justo mientras se ajustaba. */}
        <div className="lg:sticky lg:top-6">
          {src ? (
            <ElArteQueLlego
              src={src}
              nombre={nombre}
              onOtro={() => archivo.current?.click()}
              onQuitar={quitarArte}
            />
          ) : (
            <TraeElLogotipo onRecibido={desdeElCelular} onSubir={() => archivo.current?.click()} />
          )}

          {/* EL CAMPO DE ARCHIVO, ESCONDIDO Y CON SU BOTÓN DE VERDAD.
           *
           * Era un `input type=file` nativo suelto en medio de la página, con su
           * «Seleccionar archivo · Sin archivos seleccionados» del sistema
           * operativo. Es el único control de toda la pantalla que no se podía
           * estilar y el único que no decía qué acepta.
           *
           * AQUI SE ACEPTA MAS DE LO QUE EL ERP ACEPTA, Y ES A PROPOSITO. El
           * ERP solo admite JPG en la subida (`reglas-del-erp.md`, grupo
           * SolicitudLogotipos). Aqui entra cualquier imagen, incluido PNG con
           * transparencia y WEBP, porque es lo que de verdad manda un cliente
           * por WhatsApp — y el PNG con alfa es ademas el mejor material que
           * puede llegar: trae el recorte ya hecho. Rechazar aqui lo que
           * despues vamos a convertir seria pasarle al cliente una limitacion
           * que ya resolvimos.
           *
           * ESE FORMATO DE SALIDA YA NO ES JPG. Se midieron 210 logotipos
           * REALES del blob de produccion y los 210 son PNG con canal alfa. El
           * ERP guarda DOS archivos por logotipo —el crudo de mostrador, que si
           * va a JPG de 350 px, y la muestra ya digitalizada que deposita
           * diseno/bordados, que es la del alfa—. Estamos produciendo la
           * segunda: el trabajo que de verdad ahorra tiempo. Si alguien
           * «corrige» esto para parecerse mas al ERP, estara quitando una
           * capacidad, no arreglando un incumplimiento. */}
          <input
            ref={archivo}
            type="file"
            accept={ACCEPT_DE_ARCHIVO}
            aria-label="Subir el logotipo"
            onChange={(e) => {
              void recibir(e.target.files?.[0]);
              /* Para que «Subir otra foto» acepte también el mismo archivo. */
              e.target.value = "";
            }}
            className="sr-only"
          />
          {noSeLeyo && (
            <p
              role="alert"
              data-testid="no-se-pudo-leer"
              className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/8 px-3 py-2.5 text-[13px] leading-relaxed font-semibold text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{noSeLeyo}</span>
            </p>
          )}
          {src && avisosDeEntrada.length > 0 && (
            <ul
              data-testid="avisos-de-entrada"
              className="mt-2 grid gap-1 text-[12px] text-muted-foreground"
            >
              {avisosDeEntrada.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </div>

        {/* ═══ DERECHA · EL TRABAJO ══════════════════════════════════════ */}
        <div className="min-w-0 grid gap-7">
          {src && (
            <Apartado titulo="Lo que hizo el sistema" n={paso()}>
              {verResultado && resultadoAuto ? (
                <>
                  <ResultadoDelLogotipo
                    {...resultadoAuto}
                    onCorregir={() => setCorregir(true)}
                    onOtraFoto={() => archivo.current?.click()}
                    onQuitar={quitarArte}
                  />
                  {/* «Necesitamos otra foto» no trae «Corregir algo»: aquí, que
                   * es la mesa de quien atiende, el compilador manual sigue
                   * siendo la salida cuando no hay otra foto que tomar. */}
                  {resultadoAuto.estado === "volver-a-tomar" &&
                    !resultadoAuto.reconstruccion &&
                    !corregir && (
                      <button
                        type="button"
                        onClick={() => setCorregir(true)}
                        className="touch press mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-border bg-background px-4 text-[13px] font-bold text-muted-foreground"
                      >
                        Corregir algo
                      </button>
                    )}
                </>
              ) : (
                <EstacionDeBordado
                  key={src}
                  foto={src}
                  etapas={etapas}
                  terminado={terminado}
                  reconstruyendo={reconstruyendo}
                  /* Saltar sólo salta la animación: con el trabajo sin
                   * terminar no hay resultado que enseñar. */
                  {...(terminado ? { onSaltar: alTerminar } : {})}
                  onListo={alTerminar}
                />
              )}
            </Apartado>
          )}

          {src && corregir && (
            <Apartado titulo="Prepáralo para bordar" n={paso()}>
              <div data-testid="compilador-manual">
                <AjustarLogotipo
                  key={src}
                  src={src}
                  onUsar={(r) => {
                    usadoAMano.current = true;
                    setResultado(r);
                    setListo(true);
                    /* Otro resultado, otro corte por confirmar. */
                    setCorte(null);
                  }}
                  onAjustarAMano={() => setEstudio(true)}
                  /* «¿Dónde va?» se pregunta UNA vez, en «De qué tamaño queda,
                   * y dónde»; este panel sigue esa respuesta. */
                  lugarDeOtraSeccion={ajuste?.posicion.clave ?? null}
                />
              </div>
            </Apartado>
          )}

          {listo && (
            <p className="pop-in flex items-center gap-2.5 rounded-2xl border-2 border-success bg-success/10 px-4 py-3.5 text-[15px] font-bold text-success">
              <Check className="palomea size-5 shrink-0" strokeWidth={3} aria-hidden />
              Listo. Este logotipo ya se puede usar en el pedido.
            </p>
          )}

          <Apartado titulo="De qué tamaño queda, y dónde" n={paso()}>
            <AjusteDelLogotipo
              /* LA MEDIDA CONFIRMADA EN EL BASTIDOR MANDA, en cuanto existe:
               * es la que «sigue al bordado», y la ficha se arma de aquí. */
              anchoCm={corte?.anchoCm ?? resultado?.anchoCm ?? null}
              altoCm={corte?.altoCm ?? resultado?.altoCm ?? null}
              onAjuste={setAjuste}
              /* EL ARTE, NO SOLO LA MEDIDA. `resultado` ya trae el PNG
               * recortado y preparado (`lista.png`, lo que de verdad se va a
               * bordar) y el original tal como llegó (`original`). Sin
               * mandarlos, «Cómo entra en el bastidor» solo podía dibujar un
               * rectángulo gris: recortaba bien pero no enseñaba nada. */
              src={resultado?.lista?.png ?? null}
              srcOriginal={resultado?.original ?? null}
              /* EL PIPELINE YA ELIGIÓ EL ARO (ver comentario en PreviaDelAro):
               * se manda tal cual para que esta pantalla no lo recalcule por su
               * cuenta y termine diciendo un bastidor distinto al que se usó. */
              aroDecidido={resultado?.aro ?? null}
              /* Cuánto tuvo que achicar el pipeline el arte para que cupiera. */
              encaje={resultado?.encaje ?? null}
            />
          </Apartado>

          {/* EL CORTE FINAL DENTRO DEL BASTIDOR. Solo existe cuando ya hay un
           * arte recortado que encuadrar: antes de eso no hay nada que
           * confirmar. */}
          {resultado?.lista && resultado.anchoCm != null && resultado.altoCm != null && (
            <Apartado titulo="Acomódalo en el bastidor" n={paso()}>
              <CorteEnElAro
                key={resultado.lista.png}
                arte={{
                  src: resultado.lista.png,
                  anchoCm: resultado.anchoCm,
                  altoCm: resultado.altoCm,
                }}
                aroCm={resultado.aro ?? 13}
                onConfirmar={setCorte}
              />

              {/* LA CONFIRMACION TIENE QUE TENER CONSECUENCIA VISIBLE.
               *
               * Un boton que se oprime y no cambia nada en pantalla ensena que
               * oprimirlo da igual. Aqui la medida confirmada se escribe: es la
               * que va a mandar de los hilos en adelante, y la que el cliente
               * va a firmar. */}
              {corte && (
                <p
                  className="pop-in mt-3 flex gap-2.5 rounded-2xl border-2 border-success bg-success/10 px-4 py-3 text-[13px] leading-relaxed text-foreground"
                  data-testid="corte-confirmado"
                >
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-success"
                    strokeWidth={3}
                    aria-hidden
                  />
                  <span>
                    Corte confirmado:{" "}
                    <b>
                      {corte.anchoCm.toFixed(1)} × {corte.altoCm.toFixed(1)} cm
                    </b>{" "}
                    dentro del bastidor de {resultado?.aro ?? 13} cm. Esta es la medida que sigue al
                    bordado.
                  </span>
                </p>
              )}
            </Apartado>
          )}

          {/* EL ESTILO DE BORDADO, SOBRE EL CORTE YA CONFIRMADO.
           *
           * Este es el eslabon que cierra la cadena: el arte recortado por los
           * puntos, encuadrado en el aro y confirmado por una persona, es el
           * que recibe la textura de puntada. No el original, y no el que
           * estaba antes de confirmar.
           *
           * AQUI NO HAY PRENDA, y no es un descuido: esta ruta existe para
           * probar el compilador con logotipos reales sin levantar un pedido de
           * mentiras, asi que no hay modelo ni talla de donde sacar una foto. El
           * componente lo dice y ensena el bordado solo. Sobre la prenda se
           * monta en el paso 3 del pedido, que es donde si hay prenda elegida. */}
          {corte && resultado?.lista && (
            <Apartado titulo="Así se va a ver bordado" n={paso()}>
              <div className="cortina-sube max-w-sm">
                <BordadoEnLaPrenda
                  arte={resultado.lista}
                  anchoLogoCm={corte.anchoCm}
                  aro={resultado.aro}
                  confianza={resultado.confianza}
                  dudas={resultado.dudas}
                  foto={null}
                  fotoEsGenerica={false}
                  posicion={{ xPct: 50, yPct: 50 }}
                  anchoPrendaCm={null}
                  generando={false}
                />
              </div>
            </Apartado>
          )}

          {/* LOS COLORES SALEN DEL ARTE RECORTADO, NO DEL ORIGINAL.
           *
           * Este era el defecto de fondo: `MapaDeHilos` leia la imagen como la
           * subio el cliente, con su fondo puesto, asi que proponia hilos
           * sacados de pixeles que el recorte acababa de quitar —un logotipo
           * azul sobre fondo verde proponia hilo verde—. Los colores de un
           * logotipo son los del logotipo. */}
          <Apartado titulo="De qué color va" n={paso()}>
            <MapaDeHilos
              key={src ?? ""}
              src={src}
              srcAjustado={resultado?.lista?.png ?? null}
              /* Y AQUI SE VE BORDADO. La vista con puntada la calcula el
               * pipeline al ajustar, asi que llega hecha: elegir los hilos
               * mirando un recorte plano es decidir sobre algo que no se parece
               * al resultado. Los colores se siguen leyendo del arte limpio
               * —ver `srcBordado`. */
              srcBordado={resultado?.bordado?.png ?? null}
              onMapa={setMapa}
            />
          </Apartado>

          <Apartado titulo="Lo que queda registrado" n={paso()}>
            {listo && resultado && (
              <div className="mb-4">
                <EnvioAlSistema
                  {...(procedencia ? { observacion: notaDeReconstruccion(procedencia) } : {})}
                  svg={preparado?.svgUrl ?? null}
                  fidelidad={preparado?.fidelidad ?? null}
                  r={
                    corte
                      ? { ...resultado, anchoCm: corte.anchoCm, altoCm: corte.altoCm }
                      : resultado
                  }
                />
              </div>
            )}
            <FichaDelLogotipo
              codigo={resultado?.descripcion ?? null}
              mapa={mapa}
              ajuste={ajuste}
              reconstruccion={procedencia}
            />
          </Apartado>
        </div>
      </div>

      {estudio && src && (
        <EstudioLogo
          src={src}
          nombre={nombre || "Arte del cliente"}
          cmDestino={null}
          onCerrar={() => setEstudio(false)}
          onAplicar={(dataUrl) => {
            /* Lo que sale del estudio vuelve a entrar al compilador: el arte
             * cambio, asi que la medida y el tamano tienen que recalcularse. */
            nuevoArte(dataUrl, nombre);
            setEstudio(false);
          }}
        />
      )}
    </main>
  );
}

/** Un apartado del trabajo, con su número y su título.
 *
 *  POR QUÉ LLEVA NÚMERO. Los seis bloques de la derecha son una secuencia —se
 *  prepara el arte, se le da tamaño, se acomoda en el aro, se eligen los hilos—
 *  y antes eran seis encabezados del mismo tamaño sin nada que dijera el orden.
 *  El número lo dice sin gastar un renglón.
 *
 *  LO QUE SEPARA UN APARTADO DEL SIGUIENTE ES AIRE, no un marco: los propios
 *  componentes ya traen su borde y su papel, y meterlos en otra tarjeta sería
 *  una caja dentro de una caja, que es el ruido que esta pantalla vino a quitar.
 */
function Apartado({
  n,
  titulo,
  children,
}: {
  n: string;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="apartado-tarjeta">
      <h2 className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-navy font-display text-[13px] font-bold text-white"
        >
          {n}
        </span>
        <span className="font-marca text-[21px] leading-tight font-semibold text-foreground">
          {titulo}
        </span>
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * «TRAE EL LOGOTIPO» · el estado vacío, que es casi toda la vida de la pantalla
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * El QR vivía en una celda de 160 px con un borde de 1 px, a la izquierda de un
 * `input file` nativo, los dos del mismo tamaño. Es el camino por el que llega
 * casi todo arte nuevo —el cliente trae su logo en el teléfono, no en una USB—
 * y estaba empatado con el explorador de archivos.
 *
 * Ahora es el protagonista del estado vacío: las cuatro escuadras del visor de
 * cámara —el lenguaje que todo el mundo reconoce—, la línea que barre el código
 * como lo barre un lector, el punto que orbita para decir que hay alguien
 * escuchando del otro lado, y los tres pasos escritos para el cliente, que es
 * quien tiene que hacerlos.
 */
function TraeElLogotipo({
  onRecibido,
  onSubir,
}: {
  onRecibido: (dataUrl: string, nombre: string) => void;
  onSubir: () => void;
}) {
  return (
    <div>
      <DesdeElCelular onRecibido={onRecibido} />

      {/* Y la otra manera, que existe y no se esconde, pero no pesa igual. */}
      <button
        type="button"
        onClick={onSubir}
        data-testid="subir-a-mano"
        className="tarjeta-invita press mt-3 flex w-full items-center gap-3.5 rounded-2xl border-2 border-border bg-card px-4 py-3.5 text-left"
      >
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground"
        >
          <Upload className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-marca text-[17px] leading-tight font-semibold text-foreground">
            O súbelo tú
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
            Si el archivo ya está en esta tablet o llegó por correo. PNG, JPG o WEBP.
          </span>
        </span>
      </button>

      {/* Los tres pasos, del lado del cliente. */}
      <ol className="mt-4 grid gap-2" data-testid="pasos-del-cliente">
        {(
          [
            [Camera, "Apunta la cámara al código"],
            [ImageUp, "Elige el logotipo de tu galería"],
            [Check, "Aparece aquí solo"],
          ] as const
        ).map(([Icono, texto], i) => (
          <li
            key={texto}
            style={{ ["--i" as string]: String(i) }}
            className="brota flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5"
          >
            <span
              aria-hidden
              className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                i === 0 ? "bg-navy text-white" : "bg-secondary text-muted-foreground"
              }`}
            >
              <Icono className="size-4" />
            </span>
            <span className="min-w-0 flex-1 text-[13px] leading-snug font-semibold text-foreground">
              <span aria-hidden className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                {i + 1}
              </span>
              {texto}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** El arte que ya llegó: grande, aterrizando, con su nombre de archivo.
 *
 *  Era una miniatura de 160 px de alto metida en la mitad derecha de la caja de
 *  entrada, debajo del `input file`. Es lo único que el cliente está mirando
 *  sobre el mostrador. */
function ElArteQueLlego({
  src,
  nombre,
  onOtro,
  onQuitar,
}: {
  src: string;
  nombre: string;
  onOtro: () => void;
  onQuitar: () => void;
}) {
  return (
    <div>
      <p className="text-[11px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
        El arte del cliente
      </p>
      <div className="mt-2 grid aspect-square w-full place-items-center overflow-hidden rounded-3xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/18px_18px] p-6 shadow-[var(--shadow-soft)]">
        <img
          src={src}
          alt="Logotipo recibido"
          className="aterriza max-h-full max-w-full object-contain"
        />
      </div>

      {/* El texto exacto que la pantalla decía antes, porque es el acuse que
       * quien atiende busca con la vista: «Logo recibido correctamente». */}
      <p className="mt-3 flex items-center gap-2 text-[15px] font-bold text-success">
        <Check className="palomea size-5 shrink-0" strokeWidth={3} aria-hidden />
        Logo recibido correctamente
      </p>
      {nombre && (
        <p className="mt-0.5 truncate font-mono text-[12px] text-muted-foreground">{nombre}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onOtro}
          className="touch press inline-flex items-center gap-2 rounded-xl border-2 border-border bg-card px-3.5 text-[13px] font-bold text-foreground"
        >
          <Upload className="size-4" aria-hidden />
          Cambiar el archivo
        </button>
        <button
          type="button"
          onClick={onQuitar}
          data-testid="empezar-de-nuevo"
          className="touch press inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-border bg-background px-3.5 text-[13px] font-bold text-muted-foreground"
        >
          <RefreshCw className="size-4" aria-hidden />
          Quitar este arte
        </button>
      </div>
    </div>
  );
}

/* ── El QR ──────────────────────────────────────────────────────────────
 * La tablet abre una sesión, muestra el código, y el celular publica contra
 * esa misma sesión. El id es aleatorio y de un solo uso, con diez minutos de
 * vida: la imagen no puede filtrarse a la tablet de otra sucursal.
 *
 * Y ESOS DIEZ MINUTOS AHORA SE VEN. `TTL_MS` en `relay-logo.ts` los aplica de
 * verdad —el servidor barre la sesión— y esta pantalla los contaba en ningún
 * lado: el sondeo seguía preguntando para siempre por una sesión muerta. El
 * anillo se vacía, el sondeo se detiene y se ofrece otro código.
 */
const VIVE_SEGUNDOS = 10 * 60;

/** Cuántos sondeos seguidos tienen que fallar antes de decirlo en pantalla.
 *  Uno no basta —una red pierde peticiones sueltas y un aviso por cada una es
 *  ruido que se aprende a ignorar—; tres seguidos ya no son la red. */
const FALLOS_PARA_DECIRLO = 3;

function DesdeElCelular({ onRecibido }: { onRecibido: (dataUrl: string, nombre: string) => void }) {
  const [sesion, setSesion] = useState(() => nuevaSesion());
  const [png, setPng] = useState<string | null>(null);
  /** El código no se pudo dibujar. Sin esto el recuadro se quedaba con la
   *  aguja corriendo para siempre, vacío y sin decir por qué. */
  const [qrRoto, setQrRoto] = useState(false);
  const [url, setUrl] = useState("");
  /* Hasta dónde llega la dirección que lleva el código. `null` = llega a
   * cualquier celular. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** El mismo aviso pero SOLO de la dirección: la mitad que habla del almacén
   *  la contesta el servidor en cada sondeo. */
  const [avisoDireccion, setAvisoDireccion] = useState<string | null>(null);
  /** Lo que el servidor dice de su propio almacén. Respuesta autoritativa: el
   *  navegador solo ve las `VITE_*` y avisa de más. */
  const [almacen, setAlmacen] = useState<EstadoDelAlmacen | null>(null);
  /** Por qué el sondeo dejó de contestar. `null` es lo normal. */
  const [sondeoRoto, setSondeoRoto] = useState<string | null>(null);
  const fallosSeguidos = useRef(0);
  const [restan, setRestan] = useState(VIVE_SEGUNDOS);
  const vencido = restan <= 0;

  /* El relevo por ref: con `onRecibido` en las dependencias, un padre que
   * recrea la función reinicia el intervalo en cada render y el sondeo nunca
   * llega a completar un ciclo. */
  const relevo = useRef(onRecibido);
  relevo.current = onRecibido;

  /* Al abrir el relevo por QR se precarga el detector (ver LlegaDelCelular). */
  useEffect(() => {
    precargarDetector();
  }, []);

  useEffect(() => {
    /* NO SE CODIFICA LA BARRA DE DIRECCIONES A CIEGAS. Ver `destinoDeSubida`
     * en `relay-logo.ts`: `localhost` en el QR manda al celular a sí mismo. */
    const d = destinoDeSubida(sesion);
    const u = d.url;
    setUrl(u);
    setAviso(d.aviso);
    /* `relevo = true` silencia la mitad que habla del almacén: esa la contesta
     * el servidor y llega con el primer sondeo. Ver `componerAviso`. */
    setAvisoDireccion(destinoDeSubida(sesion, undefined, true).aviso);
    let vivo = true;
    /* 420 px de lienzo para el PNG, no 320: se pinta a más resolución de la
     * que se enseña para que una cámara de gama baja a medio metro no tenga
     * que adivinar los módulos. */
    QRCode.toDataURL(u, {
      width: 420,
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#081d3e", light: "#ffffff" },
    })
      .then((d) => {
        if (!vivo) return;
        setPng(d);
        setQrRoto(false);
      })
      .catch(() => {
        if (!vivo) return;
        setPng(null);
        setQrRoto(true);
      });
    return () => {
      vivo = false;
    };
  }, [sesion]);

  useEffect(() => {
    if (vencido) return;
    const id = window.setInterval(() => setRestan((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [vencido, sesion]);

  useEffect(() => {
    /* Al vencer se PARA el sondeo: seguir preguntando por una sesión que el
     * servidor ya barrió es gastar una petición cada segundo y medio para
     * siempre. */
    if (vencido) return;
    let vivo = true;
    const t = window.setInterval(() => {
      consultarLogo({ data: { sesion } })
        .then((r) => {
          if (!vivo) return;
          /* CONTESTÓ: se limpia la cuenta y se cree lo que dice del almacén. */
          fallosSeguidos.current = 0;
          setSondeoRoto(null);
          setAlmacen(r.almacen);
          if (!r.listo) return;
          window.clearInterval(t);
          relevo.current(r.dataUrl, r.nombre);
        })
        .catch((err: unknown) => {
          /* NO SE TIRA EL ERROR. Uno suelto es red intermitente y se vuelve a
           * preguntar; varios seguidos son un relevo que no funciona, y
           * callarlo deja la tablet esperando para siempre. */
          if (!vivo) return;
          fallosSeguidos.current += 1;
          if (fallosSeguidos.current < FALLOS_PARA_DECIRLO) return;
          setSondeoRoto(
            `La tablet lleva ${fallosSeguidos.current} intentos sin poder preguntarle al sistema si ` +
              `el logotipo ya llegó, así que aunque el cliente lo haya subido, aquí no va a ` +
              `aparecer. No es culpa suya. ` +
              (err instanceof Error ? err.message : "El servidor no contestó."),
          );
        });
    }, 1500);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, [sesion, vencido]);

  const vuelta = useMemo(
    () => `${Math.max(0, Math.min(100, (restan / VIVE_SEGUNDOS) * 100)).toFixed(2)}%`,
    [restan],
  );
  const minutos = Math.floor(restan / 60);
  const segundos = restan % 60;
  const apremia = restan <= 60 && restan > 0;

  /* MANDA EL SERVIDOR EN CUANTO CONTESTA: del almacén sabe él, de la dirección
   * sabe el navegador. Mientras no haya contestado se enseña lo que el build
   * puede deducir, que se equivoca avisando de más. */
  const avisoEnPantalla = almacen
    ? [avisoDireccion, almacen.motivo].filter(Boolean).join(" Y hay algo más: ") || null
    : aviso;

  return (
    <div>
      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] text-azure uppercase">
        <Camera className="size-3.5" aria-hidden />
        Que lo mande el cliente
      </p>

      {vencido ? (
        <div
          className="mt-2 grid aspect-square w-full place-items-center rounded-3xl border-2 border-dashed border-warning bg-warning/8 p-8 text-center"
          data-testid="codigo-vencido"
        >
          <div>
            <p className="font-marca text-xl leading-tight font-semibold text-foreground">
              Este código ya venció
            </p>
            <p className="mx-auto mt-2 max-w-[30ch] text-[13px] leading-relaxed text-muted-foreground">
              Cada código sirve diez minutos. Saca otro y vuelve a apuntar la cámara; no se pierde
              nada de lo que ya hiciste.
            </p>
            <button
              type="button"
              onClick={() => {
                setSesion(nuevaSesion());
                setPng(null);
                setQrRoto(false);
                setRestan(VIVE_SEGUNDOS);
              }}
              data-testid="otro-codigo"
              className="touch press mt-5 inline-flex items-center gap-2 rounded-xl bg-navy px-5 text-sm font-bold text-white"
            >
              <RefreshCw className="size-4" aria-hidden />
              Sacar otro código
            </button>
          </div>
        </div>
      ) : (
        <div className="relative mt-2 aspect-square w-full rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)] sm:p-7">
          {/* LAS CUATRO ESCUADRAS. El visor de cámara que todo el mundo
           * reconoce: no son decoración, son la instrucción. */}
          {(
            [
              ["top-3 left-3", "border-t-[3px] border-l-[3px] rounded-tl-xl"],
              ["top-3 right-3", "border-t-[3px] border-r-[3px] rounded-tr-xl"],
              ["bottom-3 left-3", "border-b-[3px] border-l-[3px] rounded-bl-xl"],
              ["bottom-3 right-3", "border-b-[3px] border-r-[3px] rounded-br-xl"],
            ] as const
          ).map(([sitio, lados]) => (
            <span
              key={sitio}
              aria-hidden
              className={`qr-escuadra pointer-events-none absolute size-9 border-azure ${sitio} ${lados}`}
            />
          ))}

          <div className="qr-lector grid size-full place-items-center overflow-hidden rounded-xl bg-white">
            {/* SIN SERVIDOR, EL CÓDIGO NO LLEVA A NADA, y el recuadro lo dice
             * en vez de quedarse vacío. Pasa en desarrollo y en cualquier
             * instalación sin funciones de servidor: el sondeo no contesta y el
             * celular no tendría dónde dejar el logotipo. Es un hueco
             * declarado, no un fallo del cliente. */}
            {sondeoRoto || qrRoto ? (
              <div
                data-testid="qr-sin-servidor"
                className="grid size-full place-items-center rounded-xl border-2 border-dashed border-warning bg-warning/8 p-4 text-center"
              >
                <div>
                  <p className="font-marca text-lg leading-tight font-semibold text-foreground">
                    {sondeoRoto ? "Sin servidor de subida" : "El código no se pudo dibujar"}
                  </p>
                  <p className="mx-auto mt-2 max-w-[28ch] text-[12px] leading-snug text-muted-foreground">
                    {sondeoRoto
                      ? "Esta instalación no tiene el servidor que recibe el logotipo del celular. Súbelo desde la tablet."
                      : "Súbelo desde la tablet mientras tanto."}
                  </p>
                </div>
              </div>
            ) : png ? (
              <img
                src={png}
                alt={`Código para subir el logotipo desde el celular: ${url}`}
                className="pop-in size-full object-contain"
              />
            ) : (
              /* Mientras se pinta: la aguja, no un spinner. Es el oficio de la
               * casa y dura medio segundo. */
              <svg viewBox="0 0 120 60" className="w-2/3 text-azure" aria-hidden>
                <title>Preparando el código</title>
                <path
                  d="M4 44 C 24 8, 44 52, 60 30 S 96 8, 116 44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  className="puntada-corre"
                  style={{ ["--largo" as string]: "160" }}
                />
              </svg>
            )}
          </div>

          {/* El punto que orbita: hay alguien del otro lado escuchando. */}
          <span
            aria-hidden
            className="pointer-events-none absolute -right-1 -bottom-1 grid size-12 place-items-center"
          >
            <span className="orbita absolute inset-0">
              <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 rounded-full bg-azure" />
            </span>
            <span className="orbita-lenta absolute inset-1.5">
              <span className="absolute top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-azure/45" />
            </span>
            <span className="size-2 rounded-full bg-navy" />
          </span>
        </div>
      )}

      {!vencido && (
        <div className="mt-3 flex items-center gap-3">
          <span
            aria-hidden
            data-apremia={apremia}
            style={{ ["--vuelta" as string]: vuelta }}
            className="anillo-de-tiempo grid size-9 shrink-0 place-items-center rounded-full"
          >
            <span className="grid size-6 place-items-center rounded-full bg-background">
              <span className={`size-2 rounded-full ${apremia ? "bg-warning" : "bg-azure"}`} />
            </span>
          </span>
          <p
            className="text-[13px] leading-snug text-muted-foreground"
            aria-live="polite"
            data-testid="vence-el-codigo"
          >
            Que lo escanee y suba su logotipo. Aparece aquí solo.{" "}
            <span className="whitespace-nowrap">
              Sirve{" "}
              <b className="text-foreground tabular-nums">
                {minutos}:{String(segundos).padStart(2, "0")}
              </b>{" "}
              más.
            </span>
          </p>
        </div>
      )}

      {/* ── HASTA DÓNDE LLEGA ESTE CÓDIGO ──────────────────────────────────
       * Un código que el celular no puede abrir no se enseña como si pudiera.
       * Cuando la dirección no sale de la tablet —o solo sale a la Wi-Fi de la
       * sucursal— se dice, y la dirección se deja a la vista para poder
       * teclearla o dictarla. Ver `destinoDeSubida` en `relay-logo.ts`. */}
      {avisoEnPantalla && (
        <p
          className="mt-3 flex gap-2.5 rounded-xl border border-warning border-l-[5px] border-l-warning bg-warning/10 px-3.5 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
          data-testid="alcance-del-codigo"
          data-fuente={almacen ? "servidor" : "build"}
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{avisoEnPantalla}</span>
        </p>
      )}

      {/* ── EL SONDEO DEJÓ DE CONTESTAR ────────────────────────────────────
       * Aparte del aviso de arriba y en rojo: aquél habla de hasta dónde llega
       * el código; éste, de que el sistema no está contestando. */}
      {sondeoRoto && (
        <p
          className="mt-3 flex gap-2.5 rounded-xl border border-destructive border-l-[5px] border-l-destructive bg-destructive/10 px-3.5 py-2.5 text-[12px] leading-relaxed font-medium text-foreground"
          data-testid="sondeo-sin-respuesta"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
          <span>{sondeoRoto}</span>
        </p>
      )}
      {url && (
        <p className="mt-2 text-[11px] leading-snug break-all text-muted-foreground">
          <span className="font-bold tracking-[0.12em] uppercase">La dirección: </span>
          <span className="font-mono">{url}</span>
        </p>
      )}
    </div>
  );
}
