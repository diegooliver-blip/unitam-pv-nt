import { useEffect, useRef, useState } from "react";
import {
  Check,
  Crop,
  Eraser,
  FlipHorizontal,
  RotateCcw,
  RotateCw,
  Undo2,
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
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import {
  SIN_MARGENES,
  girar,
  luz,
  quitarFondoClaro,
  recortarAlContenido,
  recortarMargenes,
  voltear,
  type Margenes,
} from "@/lib/arreglo-local";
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
 * Nada se escribe en el pedido hasta «Guardar cambios»; salir con cambios sin
 * guardar se pregunta. Al guardar, `Logo.guardarArreglo` compone el fondo,
 * vuelve a trazar el contorno y escribe una sola vez. */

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
}: {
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
  onGuardar: (a: ArregloGuardado) => void;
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
  const [ancho, setAncho] = useState(anchoCm != null ? String(anchoCm) : "");
  const [alto, setAlto] = useState(altoCm != null ? String(altoCm) : "");
  /* EL RETOQUE LOCAL (Diego, 2026-11-25: «si recorto la imagen, NO me la
   * guarda… que me permita hacer de todo SIN necesitar una API»). Cada
   * operación hornea un PNG nuevo con canvas (`arreglo-local.ts`) y se apila:
   * «Deshacer» quita el último, «Restablecer» vuelve al de entrada. El tope
   * de la pila es el arte que «Guardar cambios» escribe en la elección. */
  const [historial, setHistorial] = useState<string[]>([base]);
  const arte = historial[historial.length - 1] ?? base;
  const [trabajando, setTrabajando] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [margenes, setMargenes] = useState<Margenes>(SIN_MARGENES);
  const [brillo, setBrillo] = useState(0);
  const [contraste, setContraste] = useState(0);
  const aplicar = async (f: (src: string) => Promise<string>) => {
    setTrabajando(true);
    setErrorLocal(null);
    try {
      const nuevo = await f(arte);
      if (nuevo !== arte) setHistorial((h) => [...h, nuevo]);
    } catch (e) {
      setErrorLocal(e instanceof Error ? e.message : "No se pudo aplicar el cambio");
    } finally {
      setTrabajando(false);
    }
  };
  const hayRecorte = margenes.izq + margenes.der + margenes.arr + margenes.aba > 0;
  const pendiente = hayRecorte || brillo !== 0 || contraste !== 0;
  /* Sin editor, el arte sólo cambia por fuera (la vía HD, otro guardado) o
   * con «Continuar con la imagen del cliente»: sin ediciones pendientes se
   * toma el nuevo; con ediciones, se respetan. */
  const baseAnterior = useRef(base);
  useEffect(() => {
    const antes = baseAnterior.current;
    baseAnterior.current = base;
    setHistorial((h) => (h.length === 1 && h[0] === antes ? [base] : h));
  }, [base]);
  const [escala, setEscala] = useState<number>(ESCALA_INICIAL);
  const [antes, setAntes] = useState(false);
  const [preguntar, setPreguntar] = useState<null | "salir">(null);

  const anchoNuevo = aNumero(ancho);
  const altoNuevo = aNumero(alto);
  const proporcion = anchoCm && altoCm ? altoCm / anchoCm : null;
  const cambiaArte = arte !== base;
  const hayCambios =
    pendiente ||
    cambiaArte ||
    (anchoNuevo != null && anchoNuevo !== anchoCm) ||
    (altoNuevo != null && altoNuevo !== altoCm);

  /* La medida guarda la proporción del arte: un logo no se estira. */
  const cambiarAncho = (s: string) => {
    setAncho(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAlto(String(Math.round(n * proporcion * 10) / 10));
  };
  const cambiarAlto = (s: string) => {
    setAlto(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAncho(String(Math.round((n / proporcion) * 10) / 10));
  };

  const guardar = (conArte = arte) =>
    onGuardar({
      fondo,
      anchoCm: anchoNuevo ?? anchoCm,
      altoCm: altoNuevo ?? altoCm,
      ...(conArte !== base ? { arte: conArte } : {}),
    });

  const paso = (d: 1 | -1) => {
    const i = ESCALAS.findIndex((s) => s >= escala - 1e-6);
    const j = Math.max(0, Math.min(ESCALAS.length - 1, (i < 0 ? ESCALAS.length - 1 : i) + d));
    setEscala(ESCALAS[j]!);
  };

  const areas = mapa?.areas ?? [];
  const visto = antes ? base : arte;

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
              onClick={() => (hayCambios ? setPreguntar("salir") : onSalir())}
            >
              <X className="size-4" />
              Salir sin cambios
            </button>
          </div>
        </header>

        <figure
          className="arreglo__lienzo"
          data-fondo={fondo}
          data-testid="arreglo-vista"
          data-escala={escala}
        >
          <img
            src={visto}
            alt={`Logotipo ${nombre}`}
            draggable={false}
            style={{
              transform: `scale(${escala})`,
              /* El recorte y la luz se ven ANTES de aplicarlos. */
              ...(!antes && hayRecorte
                ? {
                    clipPath: `inset(${margenes.arr * 100}% ${margenes.der * 100}% ${margenes.aba * 100}% ${margenes.izq * 100}%)`,
                  }
                : {}),
              ...(!antes && (brillo !== 0 || contraste !== 0)
                ? { filter: `brightness(${1 + brillo}) contrast(${1 + contraste})` }
                : {}),
            }}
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
          {cambiaArte && (
            <div
              className="arreglo__flotante arreglo__flotante--antes vidrio"
              role="radiogroup"
              aria-label="Comparar"
            >
              {(["Antes", "Ahora"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={(t === "Antes") === antes}
                  data-testid={`arreglo-${t.toLowerCase()}`}
                  onClick={() => setAntes(t === "Antes")}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </figure>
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
                aria-label="Ancho en centímetros"
                data-testid="arreglo-ancho"
              />
              <span aria-hidden>×</span>
              <input
                inputMode="decimal"
                value={alto}
                onChange={(e) => cambiarAlto(e.target.value)}
                aria-label="Alto en centímetros"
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

        <div className="arreglo__bloque" data-testid="arreglo-retoque">
          <p className="arreglo__etiqueta">
            Retocar aquí <span className="arreglo__cuenta">sin internet</span>
          </p>
          <div className="arreglo__deslizadores">
            {(
              [
                ["izq", "Recortar izquierda"],
                ["der", "Recortar derecha"],
                ["arr", "Recortar arriba"],
                ["aba", "Recortar abajo"],
              ] as const
            ).map(([k, t]) => (
              <label key={k}>
                <span>{t}</span>
                <input
                  type="range"
                  min={0}
                  max={45}
                  value={Math.round(margenes[k] * 100)}
                  onChange={(e) =>
                    setMargenes((m) => ({ ...m, [k]: Number(e.target.value) / 100 }))
                  }
                  aria-label={t}
                  data-testid={`arreglo-recorte-${k}`}
                />
              </label>
            ))}
            <label>
              <span>Brillo</span>
              <input
                type="range"
                min={-50}
                max={50}
                value={Math.round(brillo * 100)}
                onChange={(e) => setBrillo(Number(e.target.value) / 100)}
                aria-label="Brillo"
                data-testid="arreglo-brillo"
              />
            </label>
            <label>
              <span>Contraste</span>
              <input
                type="range"
                min={-50}
                max={50}
                value={Math.round(contraste * 100)}
                onChange={(e) => setContraste(Number(e.target.value) / 100)}
                aria-label="Contraste"
                data-testid="arreglo-contraste"
              />
            </label>
          </div>
          <div className="arreglo__herramientas">
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-aplicar-recorte"
              disabled={trabajando || !pendiente}
              onClick={() => {
                const m = margenes;
                const b = brillo;
                const c = contraste;
                void aplicar(async (s) => {
                  let r = s;
                  if (m.izq + m.der + m.arr + m.aba > 0) r = await recortarMargenes(r, m);
                  if (b !== 0 || c !== 0) r = await luz(r, b, c);
                  return r;
                }).then(() => {
                  setMargenes(SIN_MARGENES);
                  setBrillo(0);
                  setContraste(0);
                });
              }}
            >
              <Crop className="size-4" />
              Aplicar
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-recortar-al-logo"
              disabled={trabajando}
              onClick={() => void aplicar(recortarAlContenido)}
            >
              <Scan className="size-4" />
              Quitar bordes vacíos
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-quitar-fondo-claro"
              disabled={trabajando}
              onClick={() => void aplicar((s) => quitarFondoClaro(s))}
            >
              <Eraser className="size-4" />
              Quitar fondo blanco
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-girar"
              disabled={trabajando}
              onClick={() => void aplicar((s) => girar(s, 90))}
            >
              <RotateCw className="size-4" />
              Girar
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-voltear"
              disabled={trabajando}
              onClick={() => void aplicar(voltear)}
            >
              <FlipHorizontal className="size-4" />
              Voltear
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-deshacer"
              disabled={trabajando || historial.length < 2}
              onClick={() => setHistorial((h) => (h.length > 1 ? h.slice(0, -1) : h))}
            >
              <Undo2 className="size-4" />
              Deshacer
            </button>
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="arreglo-restablecer"
              disabled={trabajando || (historial.length < 2 && !pendiente)}
              onClick={() => {
                setHistorial([base]);
                setMargenes(SIN_MARGENES);
                setBrillo(0);
                setContraste(0);
              }}
            >
              <RotateCcw className="size-4" />
              Restablecer
            </button>
          </div>
          {errorLocal && (
            <p className="arreglo__error" role="alert" data-testid="arreglo-error">
              {errorLocal}
            </p>
          )}
        </div>

        <div className="arreglo__acciones">
          <button
            type="button"
            className="arreglo__guardar"
            data-testid="arreglo-guardar"
            disabled={guardando || trabajando || pendiente}
            title={pendiente ? "Toca «Aplicar» antes de guardar" : undefined}
            onClick={() => guardar()}
          >
            {hayCambios ? <Save className="size-5" /> : <Check className="size-5" />}
            {guardando ? "Guardando…" : hayCambios ? "Guardar cambios" : "Así está bien, seguir"}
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
                onClick={() => guardar(original)}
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
      </aside>

      {preguntar === "salir" && (
        <ConfirmarAccion
          titulo="¿Salir sin guardar? Se pierden los cambios que hiciste al logotipo."
          detalle="El logotipo se queda como estaba antes de entrar aquí."
          seguro="Seguir arreglando"
          destruir="Salir sin guardar"
          onCancelar={() => setPreguntar(null)}
          onConfirmar={() => {
            setPreguntar(null);
            onSalir();
          }}
          testId="confirmar-salir-arreglo"
          seguroTestId="seguir-arreglando"
        />
      )}
    </section>
  );
}
