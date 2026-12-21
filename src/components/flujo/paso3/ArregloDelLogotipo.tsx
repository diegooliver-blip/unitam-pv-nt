import { useEffect, useRef, useState } from "react";
import { redondearMedida } from "@/lib/medida-del-logotipo-cm";
import { usePedido } from "@/lib/pedido-erp";
import { huellaCorta } from "@/lib/personalizacion/grupos-de-piezas";
import {
  Check,
  Crop,
  ImagePlus,
  ImageUp,
  Minus,
  Palette,
  Plus,
  Save,
  Scan,
  Wand2,
  X,
} from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { GuardarCambios } from "@/components/GuardarCambios";
import { alPedirPaso } from "@/lib/pasos-del-logo";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import type { CajaPx } from "@/lib/recorte-del-logotipo";
import { RecorteDelLogotipo } from "./RecorteDelLogotipo";
import "./arreglo-del-logotipo.css";

/* EL ARREGLO DEL LOGOTIPO (Diego, 2026-10-29: «TODA esta sección de ARREGLO
 * DE LOGOTIPO debe de REESTRUCTURARSE COMPLETAMENTE… quiero sentir que el
 * website es CARO… efectos tipo glass… diseño minimalista HIGH END»). Sustituye
 * al «Estudio de arreglo de bordado» del 2026-10-23 y al pop-up «Estudio de
 * logotipos», que se quitó.
 *
 * Es lo que se ve cuando el arte del cliente YA está subido y se regresa a él
 * («Corregir algo», o la flecha de atrás desde 4.2). Una sola lámina de
 * vidrio:
 *   IZQUIERDA  el logotipo COMPLETO, alejado («se ve muy enfocado, que se le
 *              haga un poco de zoom out»), sobre el fondo elegido, con su
 *              acercar/alejar y «Antes / Ahora».
 *   DERECHA    el panel alto: medida, hilos y las acciones, entre ellas
 *              «Continuar con la imagen del cliente» por si el sistema no lo
 *              detectó bien.
 *
 * SIN EDITOR EN VIVO NI FONDOS (Diego, 2026-11-13: «quita el EDITOR EN VIVO y
 * las opciones de transparente, claro y oscuro, ponlas en la sección del
 * estudio de los hilos»). El fondo se elige en el estudio de los hilos
 * («Hilos y fondo» lo abre); aquí se ve el que ya tiene y se guarda igual.
 * «Convertir en una imagen nueva», que vivía en el editor, queda como botón.
 *
 * SÓLO RECORTAR (Diego, 2026-11-30: «quiero que elimines toda esa pestaña, no
 * quiero que las personas puedan editar la imagen en la plataforma, solo
 * permíteles RECORTAR la imagen, y que REALMENTE se guarde»). «Retocar aquí»
 * (brillo, contraste, girar, voltear, quitar fondo, quitar bordes, deshacer)
 * se retiró entero. Queda «Recortar» (`RecorteDelLogotipo`), que se guarda en
 * el pedido al tocar «Aplicar recorte» (`Logo.guardarRecorte`).
 *
 * La medida se escribe hasta «Guardar cambios»; salir con una medida sin
 * guardar se pregunta. */

export type FondoDelArreglo = "transparente" | "claro" | "oscuro";

export type ArregloGuardado = {
  fondo: FondoDelArreglo;
  anchoCm: number | null;
  altoCm: number | null;
  /** El arte nuevo SIN fondo: la foto del cliente, si se eligió. */
  arte?: string | undefined;
};

const aNumero = (s: string): number | null => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
};

/** Cuánto se aleja el logotipo al abrir: entero y con aire alrededor. */
const ESCALA_INICIAL = 0.82;
const ESCALAS = [0.5, 0.65, 0.82, 1, 1.25, 1.6, 2] as const;

export function ArregloDelLogotipo({
  base,
  original,
  nombre,
  lugar,
  fondoInicial,
  anchoCm,
  altoCm,
  mapa,
  guardando,
  onGuardar,
  onReconstruir,
  onSubirOtro,
  onAgregarOtro,
  onHilosYFondo,
  onSalir,
  recorte,
  onRecortar,
}: {
  /** Lo que abre «Recortar»: la imagen de antes de cualquier recorte y el
   *  último rectángulo aplicado (px de esa imagen). */
  recorte: { src: string; caja: CajaPx | null };
  /** «Aplicar recorte»: hornea el PNG y lo escribe en el pedido. */
  onRecortar: (caja: CajaPx) => Promise<void>;
  /** El PNG sin fondo: la vista le pone el fondo elegido por CSS. */
  base: string;
  /** La foto tal como la subió el cliente, si se tiene. */
  original: string | null;
  nombre: string;
  /** Dónde va, si ya se eligió («Pecho izquierdo»…). */
  lugar: string;
  fondoInicial: FondoDelArreglo;
  anchoCm: number | null;
  altoCm: number | null;
  mapa: MapaDeHilos | null;
  guardando: boolean;
  /** C44 (2026-12-21): guardar NO sale; sólo «Continuar» pasa `salir`. */
  onGuardar: (a: ArregloGuardado, salir: boolean) => void;
  /** «Convertir en una imagen nueva»: vuelve a trabajar la foto del cliente. */
  onReconstruir?: (() => void) | undefined;
  onSubirOtro: () => void;
  onAgregarOtro?: (() => void) | undefined;
  /** Abre el estudio de los hilos, donde se elige el fondo. */
  onHilosYFondo?: (() => void) | undefined;
  /** Sale sin escribir nada (ya se preguntó si había cambios). */
  onSalir: () => void;
}) {
  /* El fondo ya no se cambia aquí: se ve y se guarda el que trae. */
  const fondo = fondoInicial;
  /* LA MEDIDA ESCRITA SIN GUARDAR NO SE PIERDE (C38, 2026-12-21): vive en el
   * borrador del pedido, por arte, hasta que se guarda o se descarta con
   * «Salir sin guardar». */
  const { borradorDeEstudio, setBorradorDeEstudio, guardarAhora } = usePedido();
  const claveDeLaMedida = `medida:${huellaCorta(base)}`;
  const [medidaAMedias] = useState(() => {
    const m = borradorDeEstudio<{ ancho?: unknown; alto?: unknown }>(claveDeLaMedida);
    return m && typeof m.ancho === "string" && typeof m.alto === "string"
      ? { ancho: m.ancho, alto: m.alto }
      : null;
  });
  const [ancho, setAncho] = useState(
    medidaAMedias?.ancho ?? (anchoCm != null ? String(anchoCm) : ""),
  );
  const [alto, setAlto] = useState(medidaAMedias?.alto ?? (altoCm != null ? String(altoCm) : ""));
  /* La medida sigue a la del pedido cuando cambia por fuera (un recorte la
   * recalcula): sin esto, «Guardar cambios» se encendía solo. */
  const medidaDelPedido = useRef({ anchoCm, altoCm });
  /* C46 (2026-12-21): lo que se está escribiendo no se pisa. Se resincroniza
   * sólo si ningún campo tiene foco y no hay edición pendiente (lo escrito
   * sigue igual a la medida anterior del pedido). */
  const conFocoMedida = useRef(false);
  useEffect(() => {
    /* Sólo cuando CAMBIA la del pedido: al abrir con una medida a medias
     * manda la que se dejó escrita. */
    const previa = medidaDelPedido.current;
    if (previa.anchoCm === anchoCm && previa.altoCm === altoCm) return;
    const txt = (v: number | null | undefined) => (v != null ? String(v) : "");
    const pendiente = ancho !== txt(previa.anchoCm) || alto !== txt(previa.altoCm);
    if (conFocoMedida.current || pendiente) return;
    medidaDelPedido.current = { anchoCm, altoCm };
    setAncho(anchoCm != null ? String(anchoCm) : "");
    setAlto(altoCm != null ? String(altoCm) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lo escrito se lee al cambiar la del pedido
  }, [anchoCm, altoCm]);
  /* EL ARTE ES EL DEL PEDIDO: sin retoques locales, lo que se ve es `base`. */
  const arte = base;
  /* EL RECORTE A MEDIAS SE REABRE SOLO (C16, 2026-12-21): si hay un rectángulo
   * sin aplicar de esta imagen en el borrador, se vuelve a donde se dejó. */
  const claveDelRecorte = `recorte:${huellaCorta(recorte.src)}`;
  const [recortando, setRecortando] = useState(
    () => borradorDeEstudio(claveDelRecorte) !== undefined,
  );
  /* La barra de pasos pide «Recortar»: se abre aquí. Otro paso lo cierra (el
   * rectángulo a medias se queda en el borrador). */
  useEffect(
    () =>
      alPedirPaso((paso) => {
        setRecortando(paso === "recortar");
        return paso === "recortar";
      }),
    [],
  );
  const [aplicando, setAplicando] = useState(false);
  const [errorRecorte, setErrorRecorte] = useState<string | null>(null);
  const aplicarRecorte = async (caja: CajaPx) => {
    setAplicando(true);
    setErrorRecorte(null);
    try {
      await onRecortar(caja);
      setRecortando(false);
    } catch (e) {
      setErrorRecorte(e instanceof Error ? e.message : "No se pudo guardar el recorte");
    } finally {
      setAplicando(false);
    }
  };
  const [escala, setEscala] = useState<number>(ESCALA_INICIAL);
  const [preguntar, setPreguntar] = useState<null | "salir">(null);
  /* «Guardado ✓» tras guardar sin salir (C44); se apaga al volver a cambiar. */
  const [recienGuardado, setRecienGuardado] = useState(false);

  const anchoNuevo = aNumero(ancho);
  const altoNuevo = aNumero(alto);
  const proporcion = anchoCm && altoCm ? altoCm / anchoCm : null;
  const hayCambios =
    (anchoNuevo != null && anchoNuevo !== anchoCm) || (altoNuevo != null && altoNuevo !== altoCm);

  useEffect(() => {
    setBorradorDeEstudio(claveDeLaMedida, hayCambios ? { ancho, alto } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al cambiar la medida escrita
  }, [ancho, alto, hayCambios]);

  /* La medida guarda la proporción del arte: un logo no se estira. */
  const cambiarAncho = (s: string) => {
    setAncho(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAlto(String(redondearMedida(n * proporcion)));
  };
  const cambiarAlto = (s: string) => {
    setAlto(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAncho(String(redondearMedida(n / proporcion)));
  };

  const guardar = (conArte = arte, salir = false) =>
    onGuardar(
      {
        fondo,
        anchoCm: anchoNuevo ?? anchoCm,
        altoCm: altoNuevo ?? altoCm,
        ...(conArte !== base ? { arte: conArte } : {}),
      },
      salir,
    );

  const paso = (d: 1 | -1) => {
    const i = ESCALAS.findIndex((s) => s >= escala - 1e-6);
    const j = Math.max(0, Math.min(ESCALAS.length - 1, (i < 0 ? ESCALAS.length - 1 : i) + d));
    setEscala(ESCALAS[j]!);
  };

  const areas = mapa?.areas ?? [];

  return (
    <section
      className="arreglo vidrio entra-escena"
      data-testid="estudio-de-arreglo"
      aria-label="Arreglo del logotipo"
    >
      {/* ── El escenario ─────────────────────────────────────────────── */}
      <div className="arreglo__escenario">
        <header className="arreglo__cabeza">
          <div>
            <p className="arreglo__ceja">Arte del cliente</p>
            <h3 className="arreglo__nombre">{nombre}</h3>
          </div>
          <div className="arreglo__cabeza-der">
            {lugar && (
              <span className="arreglo__lugar" data-testid="arreglo-lugar">
                {lugar}
              </span>
            )}
            <button
              type="button"
              className="arreglo__salir"
              data-testid="arreglo-salir"
              onClick={() =>
                hayCambios || borradorDeEstudio(claveDelRecorte) !== undefined
                  ? setPreguntar("salir")
                  : onSalir()
              }
            >
              <X className="size-4" />
              Salir sin cambios
            </button>
          </div>
        </header>

        {recortando ? (
          <RecorteDelLogotipo
            src={recorte.src}
            cajaGuardada={recorte.caja}
            aplicando={aplicando}
            error={errorRecorte}
            onAplicar={(c) => void aplicarRecorte(c)}
            onCancelar={() => {
              setErrorRecorte(null);
              setRecortando(false);
            }}
          />
        ) : (
          <figure
            className="arreglo__lienzo"
            data-fondo={fondo}
            data-testid="arreglo-vista"
            data-escala={escala}
          >
            <img
              src={arte}
              alt={`Logotipo ${nombre}`}
              draggable={false}
              style={{ transform: `scale(${escala})` }}
              data-testid="arreglo-imagen"
            />
            <div className="arreglo__flotante arreglo__flotante--zoom vidrio">
              <button
                type="button"
                onClick={() => paso(-1)}
                disabled={escala <= ESCALAS[0]}
                aria-label="Alejar"
                data-testid="arreglo-alejar"
              >
                <Minus className="size-4" />
              </button>
              <button
                type="button"
                className="arreglo__porcentaje"
                onClick={() => setEscala(ESCALA_INICIAL)}
                aria-label="Ver completo"
                title="Ver completo"
              >
                {Math.round(escala * 100)} %
              </button>
              <button
                type="button"
                onClick={() => paso(1)}
                disabled={escala >= ESCALAS[ESCALAS.length - 1]!}
                aria-label="Acercar"
                data-testid="arreglo-acercar"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </figure>
        )}
      </div>

      {/* ── El panel ─────────────────────────────────────────────────── */}
      <aside className="arreglo__panel">
        <div className="arreglo__fila">
          <div className="arreglo__bloque">
            <p className="arreglo__etiqueta">Medida en la prenda</p>
            <div className="arreglo__medida">
              <input
                inputMode="decimal"
                value={ancho}
                onChange={(e) => cambiarAncho(e.target.value)}
                onFocus={() => (conFocoMedida.current = true)}
                onBlur={() => (conFocoMedida.current = false)}
                aria-label="Ancho en centímetros"
                data-testid="arreglo-ancho"
              />
              <span aria-hidden>×</span>
              <input
                inputMode="decimal"
                value={alto}
                onChange={(e) => cambiarAlto(e.target.value)}
                onFocus={() => (conFocoMedida.current = true)}
                onBlur={() => (conFocoMedida.current = false)}
                aria-label="Largo en centímetros"
                data-testid="arreglo-alto"
              />
              <span className="arreglo__unidad">cm</span>
            </div>
          </div>
          {areas.length > 0 && (
            <div className="arreglo__bloque" data-testid="arreglo-hilos">
              <p className="arreglo__etiqueta">
                Hilos <span className="arreglo__cuenta">{areas.length}</span>
              </p>
              <ul className="arreglo__hilos">
                {areas.slice(0, 10).map((a) => (
                  <li key={a.id} title={a.hiloNombre ?? "sin hilo"}>
                    <span
                      aria-hidden
                      style={{
                        background: a.hiloRgb ?? `rgb(${a.color.r}, ${a.color.g}, ${a.color.b})`,
                      }}
                    />
                    {a.hiloNombre ?? "sin hilo"}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="arreglo__bloque" data-testid="arreglo-recortar-bloque">
          <p className="arreglo__etiqueta">Recorte</p>
          <button
            type="button"
            className="arreglo__secundario"
            data-testid="arreglo-recortar"
            disabled={guardando || recortando}
            onClick={() => setRecortando(true)}
          >
            <Crop className="size-4" />
            {recorte.caja ? "Volver a recortar" : "Recortar"}
          </button>
        </div>

        <div className="arreglo__acciones">
          {/* C44 (Diego, 2026-12-21): SOLO «CONTINUAR» AVANZA. «Guardar
           * cambios» guarda, dice «Guardado ✓» y se queda; «Continuar» guarda
           * y sale. Sustituye «Guardar cambios y volver al estudio» (23-oct) y
           * «Así está bien, seguir». */}
          <button
            type="button"
            className="arreglo__guardar"
            data-testid="arreglo-continuar"
            data-avanza="si"
            disabled={guardando || recortando}
            onClick={() => guardar(arte, true)}
          >
            <Check className="size-5" />
            {guardando ? "Guardando…" : "Continuar"}
          </button>
          <button
            type="button"
            className="arreglo__secundario"
            data-testid="arreglo-guardar"
            data-guardado={recienGuardado && !hayCambios ? "si" : "no"}
            disabled={guardando || recortando || !hayCambios}
            onClick={() => {
              guardar();
              setRecienGuardado(true);
            }}
          >
            <Save className="size-4" />
            {recienGuardado && !hayCambios ? "Guardado ✓" : "Guardar cambios"}
          </button>
          <div className="arreglo__trio">
            {onHilosYFondo && (
              <button
                type="button"
                className="arreglo__secundario"
                data-testid="arreglo-hilos-y-fondo"
                /* Guardar sale al tamaño: con la medida cambiada, primero se
                 * guarda; si no, el cambio se perdería al abrir los hilos. */
                disabled={guardando || hayCambios}
                title={hayCambios ? "Guarda primero la medida" : undefined}
                onClick={onHilosYFondo}
              >
                <Palette className="size-4" />
                Hilos y fondo
              </button>
            )}
            {onReconstruir && (
              <button
                type="button"
                className="arreglo__secundario"
                data-testid="arreglo-reconstruir"
                disabled={guardando}
                onClick={onReconstruir}
              >
                <Wand2 className="size-4" />
                Convertir en una imagen nueva
              </button>
            )}
            {original && (
              <button
                type="button"
                className="arreglo__secundario"
                data-testid="arreglo-imagen-del-cliente"
                disabled={guardando}
                onClick={() => {
                  /* C44: usa la imagen del cliente y se queda aquí. */
                  guardar(original);
                  setRecienGuardado(true);
                }}
              >
                <Scan className="size-4" />
                Usar la imagen del cliente
              </button>
            )}
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-subir-otro"
              onClick={onSubirOtro}
            >
              <ImageUp className="size-4" />
              Cambiar logotipo
            </button>
            {onAgregarOtro && (
              <button
                type="button"
                className="arreglo__secundario"
                data-testid="arreglo-agregar-otro"
                onClick={onAgregarOtro}
              >
                <ImagePlus className="size-4" />
                Agregar otro logotipo
              </button>
            )}
          </div>
        </div>
        <GuardarCambios className="mt-3" />
      </aside>

      {preguntar === "salir" && (
        <ConfirmarAccion
          titulo="Tienes cambios sin guardar"
          detalle="«Guardar» conserva la medida que escribiste y deja el recorte a medias para retomarlo; «Descartar» los deja como estaban. Un recorte aplicado ya está guardado."
          seguro="Seguir aquí"
          destruir="Descartar"
          alterna={{
            texto: "Guardar",
            testId: "arreglo-salir-guardar",
            onClick: () => {
              setPreguntar(null);
              /* La medida escrita se guarda como con «Guardar cambios»; el
               * rectángulo sin aplicar se queda en el borrador del pedido. */
              if (hayCambios) guardar(arte, true);
              else void guardarAhora().then(onSalir);
            },
          }}
          onCancelar={() => setPreguntar(null)}
          onConfirmar={() => {
            setPreguntar(null);
            setBorradorDeEstudio(claveDeLaMedida, undefined);
            setBorradorDeEstudio(claveDelRecorte, undefined);
            onSalir();
          }}
          destruirTestId="arreglo-salir-descartar"
          testId="confirmar-salir-arreglo"
          seguroTestId="seguir-arreglando"
        />
      )}
    </section>
  );
}
