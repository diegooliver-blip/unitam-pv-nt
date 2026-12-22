import { useEffect, useRef, useState } from "react";
import { Check, Crop, Save, Shirt } from "lucide-react";
import { marcarRecorteAbierto } from "@/lib/pasos-del-logo";
import type { CajaPx } from "@/lib/recorte-del-logotipo";
import {
  LARGO_NOMBRE_DEL_LOGO,
  claseYClave,
  cmEscrito,
  faltaParaContinuar,
  nombreDelLogo,
  type LoDeTuLogo,
} from "@/lib/tu-logo";
import { CamposDeMedida } from "./CamposDeMedida";
import { RecorteDelLogotipo } from "./RecorteDelLogotipo";
import { usePedido } from "@/lib/pedido-erp";
import { huellaCorta } from "@/lib/personalizacion/grupos-de-piezas";
import "./arreglo-del-logotipo.css";

/* «TU LOGO» (comentario 22, tanda 2 de sucursal · 2026-12-21). Entre el
 * recorte automático y los hilos: el logo recortado EN GRANDE sobre fondo
 * neutro (o sobre el color de la prenda, si se conoce), su nombre y su medida.
 *
 *  · «Recortar» afina el recorte automático sobre la imagen ORIGINAL; nada más
 *    (nov-2026: la persona sólo recorta, no edita). Al aplicar, la vista y la
 *    proporción salen del pedido ya recortado.
 *  · El nombre es `Eleccion.descripcion` (obligatorio, 60, primer campo).
 *  · Ancho × Largo con candado (`CamposDeMedida`) y la clase + clave del 9.
 *    No se valida contra la posición (aún no se eligió).
 *  · C44: «Guardar cambios» guarda y se queda; «Continuar» guarda y abre los
 *    hilos; sin nombre no avanza y lo dice. Lógica en `src/lib/tu-logo.ts`. */
export function TuLogo({
  imagen,
  recorte,
  onRecortar,
  nombreInicial,
  anchoCm,
  altoCm,
  tipo,
  colorDePrenda,
  guardando,
  onGuardar,
}: {
  /** El arte de trabajo (ya recortado) que se borda. */
  imagen: string;
  /** Lo que abre «Recortar»: la imagen de antes del recorte y el último aplicado. */
  recorte: { src: string; caja: CajaPx | null };
  onRecortar: (caja: CajaPx) => Promise<void>;
  nombreInicial: string;
  anchoCm: number | null;
  altoCm: number | null;
  /** Tipo de logotipo de la elección (para la clave de tamaño). */
  tipo: string;
  /** Color CSS de la prenda de la partida; `null`: «Verlo sobre la prenda» no aparece. */
  colorDePrenda: string | null;
  guardando: boolean;
  onGuardar: (lo: LoDeTuLogo, continuar: boolean) => void;
}) {
  const txt = (v: number | null) => (v != null ? String(v) : "");
  const [nombre, setNombre] = useState(nombreInicial);
  const [ancho, setAncho] = useState(txt(anchoCm));
  const [largo, setLargo] = useState(txt(altoCm));
  const [sobrePrenda, setSobrePrenda] = useState(false);
  /* EL RECORTE A MEDIAS SE REABRE SOLO (C16 + C22, 2026-12-21): como en el
   * arreglo, si hay un rectángulo sin aplicar de esta imagen en el borrador
   * (`RecorteDelLogotipo` lo guarda en `recorte:<huella>`), al volver —una
   * recarga incluida— se abre donde se dejó. */
  const { borradorDeEstudio } = usePedido();
  const [recortando, setRecortando] = useState(
    () => borradorDeEstudio(`recorte:${huellaCorta(recorte.src)}`) !== undefined,
  );
  const [aplicando, setAplicando] = useState(false);
  const [errorRecorte, setErrorRecorte] = useState<string | null>(null);
  const [falta, setFalta] = useState<string | null>(null);
  const [recienGuardado, setRecienGuardado] = useState(false);

  /* La barra de pasos dice «Tu logo» mientras esta pantalla está abierta. */
  useEffect(() => {
    marcarRecorteAbierto(true);
    return () => marcarRecorteAbierto(false);
  }, []);

  /* C46: la medida del pedido (la recalcula un recorte) sólo entra si nadie
   * escribió encima ni hay un campo con foco. */
  const conFoco = useRef(false);
  const delPedido = useRef({ anchoCm, altoCm });
  useEffect(() => {
    const previa = delPedido.current;
    if (previa.anchoCm === anchoCm && previa.altoCm === altoCm) return;
    /* Lo que se guardó desde aquí: ya es lo que dice el campo. */
    if (ancho === txt(anchoCm) && largo === txt(altoCm)) {
      delPedido.current = { anchoCm, altoCm };
      return;
    }
    const pendiente = ancho !== txt(previa.anchoCm) || largo !== txt(previa.altoCm);
    if (conFoco.current || pendiente) return;
    delPedido.current = { anchoCm, altoCm };
    setAncho(txt(anchoCm));
    setLargo(txt(altoCm));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al cambiar la del pedido
  }, [anchoCm, altoCm]);

  const proporcion = anchoCm && altoCm ? altoCm / anchoCm : null;
  const lo: LoDeTuLogo = { nombre, ancho, largo };
  const guardar = (continuar: boolean) => {
    if (continuar) {
      const f = faltaParaContinuar(lo);
      setFalta(f);
      if (f) {
        document.getElementById("tu-logo-nombre")?.focus();
        return;
      }
    }
    onGuardar(lo, continuar);
    if (!continuar) setRecienGuardado(true);
  };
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

  return (
    <section className="arreglo vidrio entra-escena" data-testid="tu-logo" aria-label="Tu logo">
      <div className="arreglo__escenario">
        <header className="arreglo__cabeza">
          <div>
            <p className="arreglo__ceja">Tu logo</p>
            <h3 className="arreglo__nombre">{nombre.trim() || "Sin nombre todavía"}</h3>
          </div>
          {colorDePrenda && !recortando && (
            <button
              type="button"
              className="arreglo__secundario"
              data-testid="tu-logo-sobre-prenda"
              aria-pressed={sobrePrenda}
              onClick={() => setSobrePrenda((v) => !v)}
            >
              <Shirt className="size-4" />
              {sobrePrenda ? "Verlo sobre fondo neutro" : "Verlo sobre la prenda"}
            </button>
          )}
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
            data-fondo={sobrePrenda ? "prenda" : "neutro"}
            data-testid="tu-logo-vista"
            style={sobrePrenda && colorDePrenda ? { background: colorDePrenda } : undefined}
          >
            <img
              src={imagen}
              alt={`Logotipo ${nombre.trim() || "sin nombre"}`}
              draggable={false}
              data-testid="tu-logo-imagen"
            />
            <figcaption className="arreglo__flotante vidrio" data-testid="tu-logo-tamano">
              {ancho && largo ? `${ancho} × ${largo} cm` : "Sin medida"}
            </figcaption>
          </figure>
        )}
      </div>

      <aside className="arreglo__panel">
        <label className="arreglo__bloque" htmlFor="tu-logo-nombre">
          <span className="arreglo__etiqueta">Nombre del logotipo</span>
          <input
            id="tu-logo-nombre"
            data-testid="tu-logo-nombre"
            value={nombre}
            maxLength={LARGO_NOMBRE_DEL_LOGO}
            required
            aria-invalid={!!falta}
            aria-describedby={falta ? "tu-logo-falta" : undefined}
            placeholder="Como lo quiere el cliente"
            onChange={(e) => {
              setNombre(nombreDelLogo(e.target.value));
              setFalta(null);
              setRecienGuardado(false);
            }}
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-card px-3 text-[15px] text-foreground"
          />
        </label>

        <div className="arreglo__bloque">
          <p className="arreglo__etiqueta">Medida en la prenda (Ancho × Largo)</p>
          <CamposDeMedida
            ancho={ancho}
            largo={largo}
            proporcion={proporcion}
            onCambiar={(a, l) => {
              setAncho(a);
              setLargo(l);
              setRecienGuardado(false);
            }}
            onFoco={(f) => (conFoco.current = f)}
            prefijo="tu-logo"
          />
          <p className="text-[12px] text-muted-foreground" data-testid="tu-logo-clase">
            {claseYClave(tipo, cmEscrito(ancho), cmEscrito(largo))}
          </p>
          <p className="text-[12px] text-muted-foreground">
            Se revisa contra la posición en el estudio de bordado, sin cambiar lo que escribas.
          </p>
        </div>

        <div className="arreglo__bloque">
          <p className="arreglo__etiqueta">Recorte</p>
          <button
            type="button"
            className="arreglo__secundario"
            data-testid="tu-logo-recortar"
            disabled={guardando || recortando}
            onClick={() => setRecortando(true)}
          >
            <Crop className="size-4" />
            {recorte.caja ? "Volver a recortar" : "Recortar"}
          </button>
        </div>

        {falta && (
          <p
            id="tu-logo-falta"
            role="alert"
            data-testid="tu-logo-falta"
            className="text-[13px] font-bold text-destructive"
          >
            {falta}
          </p>
        )}
        <div className="arreglo__acciones">
          <button
            type="button"
            className="arreglo__guardar"
            data-testid="tu-logo-continuar"
            data-avanza="si"
            disabled={guardando || recortando}
            onClick={() => guardar(true)}
          >
            <Check className="size-5" />
            {guardando ? "Guardando…" : "Continuar"}
          </button>
          <button
            type="button"
            className="arreglo__secundario"
            data-testid="tu-logo-guardar"
            data-guardado={recienGuardado ? "si" : "no"}
            disabled={guardando || recortando}
            onClick={() => guardar(false)}
          >
            <Save className="size-4" />
            {recienGuardado ? "Guardado ✓" : "Guardar cambios"}
          </button>
        </div>
      </aside>
    </section>
  );
}
