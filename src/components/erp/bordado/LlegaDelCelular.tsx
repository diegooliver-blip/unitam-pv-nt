import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  acusesEntregados,
  acusesPendientes,
  escuchaEnPantalla,
  ponerEnLaCola,
  primeraVezQueLlega,
  renovarSesionDelRelevo,
  sesionActualDelRelevo,
  sesionDelRelevo,
  VIVE_MS,
} from "@/lib/relevo-del-pedido";
import {
  ArrowLeftRight,
  Camera,
  Check,
  ImageUp,
  RefreshCw,
  Smartphone,
  TriangleAlert,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { consultarLogo, destinoDeSubida, type EstadoDelAlmacen } from "@/lib/relay-logo";
import {
  conTopeDelSondeo,
  esperaDelSondeo,
  type TratamientoDelCliente,
} from "@/lib/destino-de-subida";
import "./portal/logotipo-tela.css";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import { MarcaUnitam } from "@/components/MarcaUnitam";

/* ═══════════════════════════════════════════════════════════════════════════
 * «SUBE TU LOGOTIPO» · el puente entre el celular del cliente y el mostrador
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA. Un modal de 384 px con un título de 16 px, un párrafo, un QR de
 * 208 px dentro de un cuadro blanco, un spinner de 14 px con el texto
 * «Esperando la imagen…» y dos renglones de 11 px. Tres cosas fallaban, y las
 * tres son de fondo, no de adorno:
 *
 *   1. NO PARECÍA UN CÓDIGO PARA ESCANEAR. Un QR suelto en una caja blanca no
 *      pide el gesto. El visor de cualquier cámara del mundo enseña cuatro
 *      escuadras; esta pantalla las necesitaba porque el gesto que pide —que
 *      el cliente saque su teléfono y apunte— hay que provocarlo sin decirlo.
 *
 *   2. NO DECÍA AL CLIENTE QUÉ VA A PASAR. La única instrucción estaba en la
 *      pantalla de la TABLET, que mira la colaboradora, escrita para ella
 *      («pídele al cliente que…»). El cliente, que es quien tiene que hacer
 *      tres cosas seguidas, no tenía nada que leer. Ahora los tres pasos están
 *      grandes, numerados y del lado del cliente.
 *
 *   3. EL VENCIMIENTO ERA UNA MENTIRA POR OMISIÓN. El enlace vive diez minutos
 *      —`TTL_MS` en `relay-logo.ts`— y al vencer el servidor borra la sesión
 *      del `Map` y devuelve `{ listo: false }` para siempre. La tablet seguía
 *      sondeando indefinidamente con «Esperando la imagen…» puesto: un código
 *      muerto enseñado como si estuviera vivo, sin manera de sacar otro. El
 *      anillo ahora se vacía de verdad y al llegar a cero la pantalla lo dice
 *      y ofrece un código nuevo, que es un dato real del sistema honrado en la
 *      interfaz.
 *
 * Y LO QUE SÍ ES ADORNO, con su razón: cuando la imagen entra, se ve entrar.
 * `onRecibido` se llamaba en el mismo tick en que el sondeo contestaba, así
 * que el modal desaparecía de golpe y el logotipo aparecía ya montado en otra
 * pantalla. El cliente que acaba de subir su logo se queda sin ver que llegó.
 * Ahora aterriza aquí, con su nombre de archivo, y medio segundo después se
 * pasa el relevo. Ese medio segundo es el acuse de recibo.
 */

/** Los diez minutos de `TTL_MS` (`relay-logo.ts:15`), en segundos. No es un
 *  número de diseño: es el que el servidor aplica al barrer el almacén. */
const VIVE_SEGUNDOS = 10 * 60;

/** Cuándo el anillo deja de informar y empieza a avisar. Un minuto es el
 *  tiempo que todavía alcanza para que el cliente termine de buscar la foto. */
const APREMIA_DESDE = 60;

/** Cuánto se queda el logotipo en pantalla antes de pasar el relevo. Es el
 *  acuse de recibo del cliente: lo suficiente para verlo aterrizar, no tanto
 *  como para que quien atiende sienta que la pantalla se colgó. */
const ACUSE_MS = 500;

/** Cada cuánto se pregunta si ya llegó. Era 2 000 ms: en promedio un segundo
 *  de espera muerta y hasta dos, contra una meta de 5 s de punta a punta. La
 *  pregunta vacía es una lectura de una fila por llave primaria —barata—, y el
 *  siguiente sondeo no sale hasta que contesta el anterior (no se enciman ni
 *  con una red lenta). */
const SONDEO_MS = 800;

/** Cuántos sondeos seguidos tienen que fallar antes de decirlo en pantalla.
 *
 *  UNO NO BASTA —una red de sucursal pierde peticiones sueltas todo el día y
 *  un aviso por cada una sería ruido que se aprende a ignorar—. Los que quepan
 *  en SEIS SEGUNDOS sin respuesta (a `SONDEO_MS` cada uno): eso ya no es la red,
 *  es que el relevo no está funcionando. Y entonces hay que decirlo, porque
 *  el defecto que esto arregla es peor que un error: la tablet se quedaba
 *  esperando para siempre con «Esperando la imagen…» puesto, y la
 *  colaboradora acababa echándole la culpa al cliente por no haber subido
 *  nada. */
const FALLOS_PARA_DECIRLO = Math.ceil(6000 / SONDEO_MS);

type Estado = "esperando" | "llegando" | "vencido";

export function LlegaDelCelular({
  onCerrar,
  onCancelar,
  onRecibido,
  enLinea = false,
}: {
  /** Dentro del formulario, sin portal ni pantalla completa: es un paso de la
   *  entrevista del bordado, no una ventana encima de ella. */
  enLinea?: boolean;
  /** En línea: «Otra forma de subirlo» (vuelve a las tres formas). */
  onCerrar: () => void;
  /** En línea: «Cancelar», apaga el código sin subir nada. Opcional. */
  onCancelar?: () => void;
  /** El arte, ya como data URL. El nombre del archivo viaja aparte porque es
   *  lo que se le enseña al cliente como acuse: reconoce su archivo. */
  onRecibido: (dataUrl: string, nombre: string, tratamiento: TratamientoDelCliente) => void;
}) {
  /* La sesión se renueva al vencer, así que es estado y no un inicializador de
   * una sola vez. `intento` es la llave que rehace todo lo de abajo. */
  const [intento, setIntento] = useState(0);
  /* LA SESIÓN DEL PEDIDO, NO UNA POR APERTURA (Diego, 2026-10-26): «Agregar
   * otro logotipo» no pide escanear otra vez; el mismo código sigue
   * escuchando mientras le quede vida (`relevo-del-pedido.ts`). */
  const [inicial] = useState(() => sesionDelRelevo());
  const [sesion, setSesion] = useState(inicial.sesion);
  const [sigueEscuchando, setSigueEscuchando] = useState(inicial.reusada);
  const [png, setPng] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  /* Hasta dónde llega la dirección que lleva el código. `null` = llega a
   * cualquier celular. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** El mismo aviso pero SOLO de la dirección, sin la mitad que habla del
   *  almacén. Se usa en cuanto el servidor contesta: de la dirección sabe el
   *  navegador, del almacén sabe el servidor, y cada uno contesta lo suyo. */
  const [avisoDireccion, setAvisoDireccion] = useState<string | null>(null);
  /** LO QUE DICE EL SERVIDOR DE SU PROPIO ALMACÉN. Es la respuesta
   *  autoritativa: el navegador solo ve las `VITE_*` y se equivoca avisando
   *  de más cuando el entorno del servidor sí está completo. */
  const [almacen, setAlmacen] = useState<EstadoDelAlmacen | null>(null);
  /** Por qué el sondeo dejó de contestar, cuando lleva varios seguidos sin
   *  hacerlo. `null` es lo normal. */
  const [sondeoRoto, setSondeoRoto] = useState<string | null>(null);
  const fallosSeguidos = useRef(0);
  const [estado, setEstado] = useState<Estado>("esperando");
  const [restan, setRestan] = useState(() =>
    Math.max(1, Math.round((VIVE_MS - (Date.now() - inicial.desde)) / 1000)),
  );
  const [recibido, setRecibido] = useState<{
    dataUrl: string;
    nombre: string;
    /** Lo que pidió el cliente en el celular (Diego, 2026-11-06). */
    tratamiento: TratamientoDelCliente;
    /** La sesión del QR por la que llegó: si se cierra antes de enseñarla,
     *  sólo se encola si esa sesión sigue siendo la del relevo. */
    sesion: string;
  } | null>(null);
  /* Las imágenes ya entregadas (por `id`) y cuántas quedan en la cola. */
  const vistos = useRef(new Set<string>());
  const quedan = useRef(0);

  /* El relevo se guarda en una ref para que el efecto del sondeo no se
   * reinicie cada vez que quien nos monta vuelve a crear la función. Con
   * `onRecibido` en las dependencias, un `onElegir` recreado en cada render
   * limpiaba el intervalo y lo volvía a armar: el sondeo arrancaba de cero
   * cada dos segundos y en una red lenta la respuesta llegaba siempre después
   * de la limpieza. */
  const relevo = useRef(onRecibido);
  relevo.current = onRecibido;

  /* Al abrir el relevo se precarga el detector: mientras el cliente escanea,
   * el modelo ya viene en camino para cuando llegue la foto. */
  useEffect(() => {
    precargarDetector();
  }, []);
  /* Mientras este código esté montado escucha él; al cerrarse, el oyente de
   * fondo del pedido (`OyenteDelRelevo`) sigue recogiendo lo que llegue. */
  useEffect(() => escuchaEnPantalla(), []);

  const otroCodigo = useCallback(() => {
    setSesion(renovarSesionDelRelevo().sesion);
    setSigueEscuchando(false);
    setPng(null);
    setEstado("esperando");
    setRestan(VIVE_SEGUNDOS);
    setRecibido(null);
    setSondeoRoto(null);
    fallosSeguidos.current = 0;
    setIntento((n) => n + 1);
  }, []);

  /* ── El código ──────────────────────────────────────────────────────────
   * Navy sobre blanco, los dos tokens de marca. El `width` de 420 px es el
   * lienzo del PNG, no el tamaño en pantalla: se pinta a más resolución de la
   * que se enseña para que una cámara de gama baja a medio metro de distancia
   * no tenga que adivinar los módulos. */
  useEffect(() => {
    /* NO SE CODIFICA LA BARRA DE DIRECCIONES A CIEGAS. Ver `destinoDeSubida`
     * en `relay-logo.ts`: `localhost` en el QR manda al celular a sí mismo. */
    /* `relevo = true`: lo del almacén no se enseña en pantalla (lo anota el
     * servidor en su log); aquí sólo se dice hasta dónde llega la dirección. */
    const d = destinoDeSubida(sesion, undefined, true);
    const u = d.url;
    setUrl(u);
    setAviso(d.aviso);
    /* `relevo = true` silencia la mitad que habla del almacén: esa la contesta
     * el servidor y llega con el primer sondeo. Ver `componerAviso`. */
    setAvisoDireccion(destinoDeSubida(sesion, undefined, true).aviso);
    let vivo = true;
    QRCode.toDataURL(u, {
      width: 420,
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#081d3e", light: "#ffffff" },
    })
      .then((d) => vivo && setPng(d))
      .catch(() => vivo && setPng(null));
    return () => {
      vivo = false;
    };
  }, [sesion]);

  /* ── El reloj ───────────────────────────────────────────────────────────
   * Cuenta hacia atrás y, al llegar a cero, PARA EL SONDEO. Seguir preguntando
   * por una sesión que el servidor ya barrió es gastar una petición cada
   * `SONDEO_MS` para siempre. */
  useEffect(() => {
    if (estado !== "esperando") return;
    const id = window.setInterval(() => {
      setRestan((s) => {
        if (s <= 1) {
          setEstado("vencido");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [estado, intento]);

  /* ── El sondeo ──────────────────────────────────────────────────────────
   * Cada `SONDEO_MS`, y el siguiente sólo cuando contestó el anterior. Al
   * recibir no se pasa el relevo de inmediato: primero se enseña. */
  useEffect(() => {
    if (estado !== "esperando") return;
    let vivo = true;
    let id = 0;
    /* Con la pestaña oculta (pantalla apagada, otra app) no se sondea: nadie
     * ve el resultado y cada pregunta es una petición al almacén. Al volver,
     * se pregunta de inmediato. */
    let enPausa = false;
    const preguntar = () => {
      const acuse = acusesPendientes(sesion);
      conTopeDelSondeo(consultarLogo({ data: { sesion, acuse } }))
        .then((r) => {
          acusesEntregados(sesion, acuse);
          /* LO QUE LLEGA CON LA PANTALLA YA CERRADA NO SE TIRA (auditoría
           * 2026-11-12): va a la cola del pedido, si sigue siendo el mismo. */
          if (!vivo) {
            if (r.listo && sesionActualDelRelevo() === sesion && primeraVezQueLlega(sesion, r.id))
              ponerEnLaCola({ dataUrl: r.dataUrl, nombre: r.nombre, tratamiento: r.tratamiento });
            return;
          }
          /* CONTESTÓ: se limpia la cuenta y se cree lo que dice del almacén. */
          fallosSeguidos.current = 0;
          setSondeoRoto(null);
          setAlmacen(r.almacen);
          if (!r.listo) return;
          /* VARIAS IMÁGENES: se deduplica por `id`, se toman hasta 3, y si
           * quedan en la cola se vuelve a esperar tras el relevo de ésta. */
          /* Sin `vistos` aquí: un id ya visto que vuelve tiene que pasar por
           * `primeraVezQueLlega`, que es la que lo vuelve a acusar; si no, se
           * atora a la cabeza de la cola y tapa a las que vienen detrás. */
          if (!primeraVezQueLlega(sesion, r.id)) return;
          vistos.current.add(r.id);
          quedan.current = r.pendientes;
          setRecibido({
            dataUrl: r.dataUrl,
            nombre: r.nombre,
            tratamiento: r.tratamiento,
            sesion,
          });
          setEstado("llegando");
        })
        .catch((err: unknown) => {
          /* NO SE TIRA EL ERROR. Red intermitente: se vuelve a preguntar en el
           * siguiente ciclo, y un fallo suelto no es un fallo de la sesión.
           * Pero varios seguidos sí, y entonces se dice: esperar callado es
           * lo que hacía que la culpa acabara siendo del cliente. */
          if (!vivo) return;
          fallosSeguidos.current += 1;
          if (fallosSeguidos.current < FALLOS_PARA_DECIRLO) return;
          setSondeoRoto(
            `La tablet lleva ${fallosSeguidos.current} intentos sin poder preguntarle al sistema si ` +
              `el logotipo ya llegó, así que aunque el cliente lo haya subido, aquí no va a ` +
              `aparecer. No es culpa suya. ` +
              (err instanceof Error ? err.message : "El servidor no contestó."),
          );
        })
        .finally(() => {
          /* `vivo` cae al recibir (el estado pasa a «llegando») o al cerrar. */
          if (!vivo) return;
          if (document.hidden) {
            enPausa = true;
            return;
          }
          /* Tras avisar, se espacia (hasta 5 s) en vez de martillar cada 800 ms. */
          id = window.setTimeout(
            preguntar,
            esperaDelSondeo(SONDEO_MS, fallosSeguidos.current, FALLOS_PARA_DECIRLO),
          );
        });
    };
    const alVolver = () => {
      if (!vivo || !enPausa || document.hidden) return;
      enPausa = false;
      id = window.setTimeout(preguntar, 0);
    };
    document.addEventListener("visibilitychange", alVolver);
    /* La primera pregunta va de inmediato: si el logo ya está en el almacén
     * (volver a la pantalla, recargar) no se esperan los 800 ms. */
    id = window.setTimeout(preguntar, 0);
    return () => {
      vivo = false;
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [sesion, estado]);

  /* ── El relevo, después del acuse ───────────────────────────────────── */
  useEffect(() => {
    if (estado !== "llegando" || !recibido) return;
    /* LA MISMA PUERTA QUE UN ARCHIVO DE LA TABLET. El celular ya normalizó,
     * pero lo que viaja puede ser WEBP o JPEG (para caber en el relevo): aquí
     * se vuelve al PNG de trabajo, para que el pipeline reciba lo mismo venga
     * de donde venga. Si por algo no se puede, se pasa tal cual llegó. */
    let vivo = true;
    let entregado = false;
    const normalizado = import("@/lib/entrada-de-imagen")
      .then(({ normalizarImagen }) => normalizarImagen(recibido.dataUrl, recibido.nombre))
      .then((n) => n.dataUrl)
      .catch(() => recibido.dataUrl);
    const id = window.setTimeout(() => {
      void normalizado.then((dataUrl) => {
        if (!vivo) return;
        entregado = true;
        relevo.current(dataUrl, recibido.nombre, recibido.tratamiento);
        /* Una llamada a `onRecibido` POR IMAGEN: si quedan, a esperar la otra. */
        /* EL QR SIGUE ESCUCHANDO (Diego, 2026-10-26): haya o no más en la
         * cola, se vuelve a esperar. El celular sube en serie, así que al
         * recoger la primera la segunda casi nunca está aún (`pendientes` = 0)
         * y antes la tablet dejaba de preguntar: «no se agregan las demás». */
        setRecibido(null);
        setSigueEscuchando(true);
        setEstado("esperando");
      });
    }, ACUSE_MS);
    return () => {
      vivo = false;
      window.clearTimeout(id);
      /* Se cerró antes de enseñarla: la imagen ya se acusó, así que no se
       * pierde; espera en la cola del pedido. */
      if (!entregado && sesionActualDelRelevo() === recibido.sesion)
        ponerEnLaCola({
          dataUrl: recibido.dataUrl,
          nombre: recibido.nombre,
          tratamiento: recibido.tratamiento,
        });
    };
  }, [estado, recibido]);

  const vuelta = useMemo(
    () => `${Math.max(0, Math.min(100, (restan / VIVE_SEGUNDOS) * 100)).toFixed(2)}%`,
    [restan],
  );
  const minutos = Math.floor(restan / 60);
  const segundos = restan % 60;
  const apremia = restan <= APREMIA_DESDE && restan > 0;

  /* MANDA EL SERVIDOR EN CUANTO CONTESTA. Mientras no lo haya hecho se enseña
   * lo que el navegador puede deducir de sus variables de build, que se
   * equivoca siempre hacia el mismo lado —avisa de más—. Al primer sondeo
   * contestado, la mitad que habla del almacén la dice quien de verdad lo
   * sabe, y la de la dirección la sigue diciendo el navegador, que es quien
   * sabe por dónde se está abriendo. */
  const avisoEnPantalla = almacen ? avisoDireccion : aviso;

  const cuerpo = (
    <div
      className={enLinea ? "flex flex-col" : "fixed inset-0 z-50 flex flex-col bg-background"}
      data-testid="llega-del-celular"
      data-en-linea={enLinea}
    >
      {/* ── La cabecera ────────────────────────────────────────────────
       * Playfair para el título porque dice DÓNDE ESTÁS, que es el trabajo
       * que el sistema le asigna a la serif. El botón de cerrar es de 44 px
       * como todo lo que se toca. */}
      <header
        className={`flex shrink-0 items-start justify-between gap-4 ${
          enLinea ? "" : "border-b border-border px-5 py-4 sm:px-8"
        }`}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-azure">
            <Smartphone className="size-3.5" aria-hidden />
            Del celular del cliente
          </p>
          {!enLinea && (
            <h2 className="mt-1 font-marca text-2xl leading-tight font-semibold text-foreground sm:text-[32px]">
              Sube tu logotipo
            </h2>
          )}
        </div>
        {/* «OTRA FORMA DE SUBIRLO» (Diego, 2026-11-25): vuelve a las tres formas
         * (QR, índice de UNITAM, esta tablet) sin apagar el código; «Cancelar»
         * es lo único que lo apaga. */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {enLinea && onCancelar && (
            <button
              type="button"
              onClick={onCancelar}
              data-testid="qr-cancelar"
              aria-label="Cerrar el código sin subir el logotipo"
              className="press inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-muted-foreground"
            >
              <X className="size-4" aria-hidden />
              Cancelar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              /* «Otra forma» deja el código montado y escuchando (oculto): al
               * volver a él es el MISMO código, y lo dice. `inicial.reusada` sólo
               * se calcula al montar, así que sin esto la leyenda no salía. */
              if (enLinea) setSigueEscuchando(true);
              onCerrar();
            }}
            data-testid={enLinea ? "qr-otra-forma" : undefined}
            aria-label={
              enLinea
                ? "Volver a las otras maneras de traer el logotipo"
                : "Cerrar sin subir el logotipo"
            }
            className={
              enLinea
                ? "press inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-azure bg-azure-soft px-3.5 text-[14px] font-bold text-foreground"
                : "press inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-muted-foreground"
            }
          >
            {enLinea ? (
              <>
                <ArrowLeftRight className="size-4" aria-hidden />
                Otra forma de subirlo
              </>
            ) : (
              <X className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </header>

      <div
        className={
          enLinea ? "mt-3" : "flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8"
        }
      >
        <div
          className={`grid w-full gap-5 ${
            enLinea
              ? "items-start sm:grid-cols-[minmax(0,210px)_minmax(0,1fr)]"
              : "m-auto max-w-5xl gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-12"
          }`}
        >
          {/* ═══ EL CÓDIGO, O EL LOGOTIPO QUE YA LLEGÓ ═══════════════ */}
          <div className="mx-auto w-full max-w-sm lg:mx-0">
            <ElVisor
              estado={estado}
              png={png}
              url={url}
              recibido={recibido}
              onOtroCodigo={otroCodigo}
              queda={restan / VIVE_SEGUNDOS}
              apremia={apremia}
            />

            {/* «AGREGAR OTRO» NO PIDE ESCANEAR (Diego, 2026-10-26). */}
            {sigueEscuchando && estado === "esperando" && (
              <p
                className="mt-3 flex gap-2.5 rounded-xl border border-azure bg-azure-soft px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-foreground"
                role="status"
                data-testid="qr-sigue-escuchando"
              >
                <Smartphone className="mt-0.5 size-4 shrink-0 text-azure" aria-hidden />
                <span>
                  <b>El código QR sigue escuchando.</b> No hace falta escanearlo otra vez: desde la
                  misma página del celular, «Agregar más» manda otro logotipo a este pedido.
                </span>
              </p>
            )}

            {/* El reloj va debajo del código y no encima: lo primero que se
             * mira es el código. */}
            {estado === "esperando" && (
              <div className="mt-4 flex items-center justify-center gap-3">
                <span
                  aria-hidden
                  data-apremia={apremia}
                  style={{ ["--vuelta" as string]: vuelta }}
                  className="anillo-de-tiempo grid size-9 shrink-0 place-items-center rounded-full"
                >
                  <span className="grid size-6 place-items-center rounded-full bg-background">
                    <span
                      className={`size-2 rounded-full ${apremia ? "bg-warning" : "bg-azure"}`}
                    />
                  </span>
                </span>
                <p
                  className="text-[13px] leading-snug text-muted-foreground"
                  aria-live="polite"
                  data-testid="vence-el-codigo"
                >
                  {apremia ? (
                    <>
                      <b className="text-warning-foreground">Este código vence en {segundos} s.</b>{" "}
                      Después se saca otro.
                    </>
                  ) : (
                    <>
                      Sirve{" "}
                      <b className="text-foreground tabular-nums">
                        {minutos}:{String(segundos).padStart(2, "0")}
                      </b>{" "}
                      más, y solo para este pedido.
                    </>
                  )}
                </p>
              </div>
            )}

            {/* ── HASTA DÓNDE LLEGA ESTE CÓDIGO ────────────────────────────
             * Un código que el celular no puede abrir no se enseña como si
             * pudiera. Cuando la dirección no sale de la tablet —o solo sale a
             * la Wi-Fi de la sucursal— se dice, y la dirección se deja a la
             * vista para poder teclearla o dictarla. Ver `destinoDeSubida`. */}
            {avisoEnPantalla && (
              <p
                className="mt-3 flex gap-2.5 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3.5 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                data-testid="alcance-del-codigo"
                data-fuente={almacen ? "servidor" : "build"}
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{avisoEnPantalla}</span>
              </p>
            )}

            {/* ── EL SONDEO DEJÓ DE CONTESTAR ──────────────────────────────
             * Va en rojo y aparte del aviso de arriba: aquél habla de hasta
             * dónde llega el código, éste de que el sistema no está
             * contestando. Son dos problemas distintos y se atienden
             * distinto. */}
            {sondeoRoto && (
              <p
                className="mt-3 flex gap-2.5 rounded-xl border border-dashed border-destructive bg-destructive/10 px-3.5 py-2.5 text-[12px] leading-relaxed font-medium text-foreground"
                data-testid="sondeo-sin-respuesta"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
                <span>{sondeoRoto}</span>
              </p>
            )}
            {url && (
              <p className="mt-2 text-[11px] leading-snug break-all text-muted-foreground">
                <span className="font-semibold">La dirección: </span>
                <span className="font-mono">{url}</span>
              </p>
            )}
          </div>

          {/* ═══ LOS TRES PASOS, DEL LADO DEL CLIENTE ════════════════ */}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-muted-foreground">
              {estado === "llegando" ? "Ya está" : "Son tres pasos"}
            </p>

            <ol className="mt-2 grid gap-2" data-testid="pasos-del-celular">
              {(
                [
                  [
                    Camera,
                    "Apunta la cámara a este código",
                    "Con la cámara normal del teléfono. No hace falta instalar nada.",
                  ],
                  [
                    ImageUp,
                    "Elige el logotipo de tu galería",
                    "Una foto o una imagen: PNG, JPG o WEBP, hasta 4 MB.",
                  ],
                  [
                    Check,
                    "Aparece aquí solo",
                    "En esta pantalla, sin tocar nada más. Así lo vamos a bordar.",
                  ],
                ] as const
              ).map(([Icono, titulo, detalle], i) => {
                const hecho = estado === "llegando";
                return (
                  <li
                    key={titulo}
                    style={{ ["--i" as string]: String(i) }}
                    className={`brota flex items-start gap-3.5 rounded-2xl border-2 px-4 py-2.5 transition-colors duration-300 ${
                      hecho
                        ? "border-success/45 bg-success/8"
                        : i === 0
                          ? "border-azure/45 bg-azure-soft"
                          : "border-border bg-card"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors duration-300 ${
                        hecho
                          ? "bg-success text-white"
                          : i === 0
                            ? "bg-navy text-white"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {hecho ? (
                        <Check className="palomea size-5" strokeWidth={3} />
                      ) : (
                        <Icono className="size-5" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span
                          aria-hidden
                          className="font-mono text-[11px] font-bold text-muted-foreground"
                        >
                          {i + 1}
                        </span>
                        <span className="font-marca text-[17px] leading-tight font-semibold text-foreground">
                          {titulo}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                        {detalle}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* ── LO QUE CUESTA, DICHO ANTES Y NO DESPUÉS ──────────────
             * El cargo de digitalización aparecía en un renglón de 11 px
             * bajo los botones de la pantalla anterior, gris sobre blanco.
             * Es un cargo real que el cliente va a ver en su ticket: se dice
             * aquí, donde el cliente está mirando, y con su condición —una
             * sola vez por tamaño de logotipo—. El monto exacto lo pone
             * quien nos monta, porque depende de la tasa de IVA de la
             * sucursal y eso no se puede saber desde aquí. */}
            <p className="mt-3 flex gap-2.5 rounded-xl border border-dashed border-azure bg-azure-soft px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-foreground">
              <span>
                Tu logotipo se digitaliza <b>una sola vez</b> y queda guardado a tu nombre: la
                próxima vez que pidas uniformes ya no se cobra, y va idéntico.
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return enLinea ? cuerpo : <SobreLaPantalla>{cuerpo}</SobreLaPantalla>;
}

/* ── El visor ───────────────────────────────────────────────────────────────
 *
 * Tres caras de la misma superficie: el código esperando, el logotipo
 * aterrizando y el código vencido. Es una sola caja porque es un solo sitio:
 * lo que cambia es qué hay dentro, y que cambie ahí mismo es lo que hace
 * legible la transición.
 */
function ElVisor({
  estado,
  png,
  url,
  recibido,
  onOtroCodigo,
  queda = 1,
  apremia = false,
}: {
  estado: Estado;
  png: string | null;
  url: string;
  recibido: { dataUrl: string; nombre: string } | null;
  onOtroCodigo: () => void;
  /** Fracción de vida que le queda al código (0–1): la costura que lo rodea. */
  queda?: number;
  apremia?: boolean;
}) {
  if (estado === "llegando" && recibido) {
    return (
      <div
        className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-3xl border-2 border-success bg-card p-6 shadow-[var(--shadow-glow)]"
        data-testid="logo-aterrizo"
      >
        {/* El halo del aterrizaje. Va detrás del arte y se apaga solo. */}
        <span
          aria-hidden
          className="halo-llega pointer-events-none absolute inset-8 rounded-full bg-success/25"
        />
        <img
          src={recibido.dataUrl}
          alt="El logotipo que acabas de subir"
          className="aterriza relative max-h-full max-w-full object-contain"
        />
        <p className="absolute inset-x-4 bottom-4 truncate rounded-xl bg-success px-3 py-2 text-center text-[13px] font-bold text-white">
          <Check className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />
          {recibido.nombre}
        </p>
      </div>
    );
  }

  if (estado === "vencido") {
    return (
      <div
        className="grid aspect-square w-full place-items-center rounded-3xl border-2 border-dashed border-warning bg-warning/8 p-8 text-center"
        data-testid="codigo-vencido"
      >
        <div>
          <p className="font-marca text-xl leading-tight font-semibold text-foreground">
            Este código ya venció
          </p>
          <p className="mx-auto mt-2 max-w-[28ch] text-[13px] leading-relaxed text-muted-foreground">
            Cada código sirve diez minutos y solo para este pedido. Saca otro y vuelve a apuntar la
            cámara; no se pierde nada de lo que ya capturaste.
          </p>
          <button
            type="button"
            onClick={onOtroCodigo}
            data-testid="otro-codigo"
            className="touch press mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white"
          >
            <RefreshCw className="size-4" aria-hidden />
            Sacar otro código
          </button>
        </div>
      </div>
    );
  }

  /* LA ETIQUETA COLGANTE. El código cuelga de un cordón con su ojal, como
   * las etiquetas del mundo «El pedido se cose», y la cuenta regresiva es la
   * costura que lo rodea: se va descosiendo conforme el código envejece. */
  const costura = Math.max(0, Math.min(1, queda)) * 100;
  return (
    <div className="lt-etiqueta-qr" data-apremia={apremia}>
      <span aria-hidden className="lt-etiqueta-qr__cordon" />
      <span aria-hidden className="lt-etiqueta-qr__ojal" />
      {/* EL MARCO ABRAZA SÓLO AL CÓDIGO (Diego, 2026-10-26: «el borde azul se sale
       * del margen, se extiende de más hacia abajo»). La costura medía toda la
       * etiqueta y desde el 10-23 la etiqueta lleva la marca debajo: el hilo
       * azul bajaba hasta la firma. Ahora vive en su propio marco. */}
      <div className="lt-etiqueta-qr__marco" data-testid="marco-del-qr">
        <svg
          aria-hidden
          className="lt-etiqueta-qr__costura"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <defs>
            <mask id="lt-costura-viva">
              <rect
                x="3"
                y="3"
                width="94"
                height="94"
                rx="7"
                pathLength={100}
                fill="none"
                stroke="white"
                strokeWidth="6"
                strokeDasharray={`${costura.toFixed(2)} 100`}
              />
            </mask>
          </defs>
          <rect className="lt-costura-rastro" x="3" y="3" width="94" height="94" rx="7" />
          <rect
            className="lt-costura-hilo"
            x="3"
            y="3"
            width="94"
            height="94"
            rx="7"
            mask="url(#lt-costura-viva)"
          />
        </svg>
        <div className="relative aspect-square w-full rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)] sm:p-7">
          {/* ── LAS CUATRO ESCUADRAS ────────────────────────────────────────
           * El visor de cámara que todo el mundo reconoce. No son decoración: son
           * la instrucción. Respiran juntas para pedir el gesto. */}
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
            {png ? (
              <img
                src={png}
                alt={`Código para subir el logotipo desde el celular: ${url}`}
                className="pop-in size-full object-contain"
              />
            ) : (
              /* Mientras se pinta el código: la aguja, no un spinner. Es medio
               * segundo y es el oficio de la casa. */
              <svg
                viewBox="0 0 120 60"
                className="w-2/3 text-azure"
                aria-hidden
                role="presentation"
              >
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

          {/* El punto que orbita: hay alguien del otro lado escuchando. Se pone
           * sobre la esquina del código para no competir con él. */}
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
          <span className="sr-only" aria-live="polite" data-testid="esperando-la-imagen">
            Esperando la imagen del celular.
          </span>
        </div>
      </div>
      {/* La etiqueta es de la casa: la firma la marca (Diego, 2026-10-23). */}
      <MarcaUnitam tamano="etiqueta" className="mt-3" />
    </div>
  );
}
