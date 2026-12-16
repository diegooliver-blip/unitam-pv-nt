import { useEffect, useRef, useState } from "react";
import { Minus, Plus, TriangleAlert } from "lucide-react";
import { aroParaLaPosicion, topeDeLaPosicionElegida, noCabeEnLaPosicion } from "@/lib/aro-posicion";
import { describirTope } from "@/lib/posicion-talla";

/* El bastidor, dibujado a escala.
 *
 * POR QUÉ SE DIBUJA Y NO SE ESCRIBE. Un aro de 11 cm y un logotipo de 9.5 × 6.8
 * son dos números que no dicen nada juntos hasta que se ven uno dentro del otro.
 * Aquí el círculo es el bastidor donde se monta la prenda y el rectángulo es el
 * logotipo, los dos a la misma escala: si el rectángulo se sale, se ve que se
 * sale.
 *
 * LA REGLA QUE APLICA. Con bastidor manda la DIAGONAL del logotipo contra el
 * diámetro —un círculo no distingue ancho de alto—, y el aro sale del más chico
 * donde quepa sin pasarse del que la posición admite
 * (`aroParaLaPosicion`, leída del ERP). Cuando no cabe en ninguno, se dice con
 * todas sus letras en vez de dibujar algo que no se va a poder bordar.
 *
 * LA RUEDA NO ES UN ZOOM. Rodar el mouse sobre el logotipo cambia su TAMAÑO
 * REAL, no el del dibujo: el bastidor se queda del tamaño que es y el logotipo
 * crece o se achica dentro de él, que es la única manera de que el dibujo siga
 * queriendo decir algo. Por eso el mismo gesto mueve la medida en centímetros,
 * el tamaño cobrable y el precio. Si se pide más de lo que la posición admite,
 * el dibujo deja de crecer porque el sistema ya lo redujo, y ahí mismo se dice.
 */

/** Cuánto crece o se achica por cada muesca de la rueda. Suficiente para
 *  notarlo de un empujón y chico para no pasarse de largo del máximo. */
const PASO_RUEDA = 1.04;

type Props = {
  /** Clave de la posición del catálogo (`linea+sublinea+clave` o la clave). */
  posicion: string;
  anchoCm: number;
  altoCm: number;
  /** El arte, para verlo DENTRO del aro. Sin él se dibuja un rectángulo, que
   *  sirve para medir pero no para decidir: lo que se quiere ver es si el
   *  logotipo del cliente entra en ese bastidor. */
  src?: string | null;
  /** El arte COMO LLEGÓ, cuando ya no es el que se va a bordar. Con los dos se
   *  puede ver el antes y el después: recortado, aplanado y sin fondo, un
   *  logotipo cambia lo bastante como para que valga la pena poder comparar. */
  srcOriginal?: string | null;
  /** Rodar la rueda sobre el logotipo pide agrandarlo o achicarlo. Quien
   *  recibe decide qué hacer con el factor: aquí no se toca la medida. */
  onEscalar?: (factor: number) => void;
  /** El aro que YA ELIGIÓ el pipeline (`Resultado.aro` en `logo-imagen.ts`).
   *  Cuando llega, gana él y no el cálculo propio de aquí abajo: ver el
   *  comentario en el cuerpo del componente. `undefined`/`null` conserva el
   *  cálculo de siempre, para no romper a quien no lo manda (por ejemplo el
   *  Estudio de bordado, donde el aro se está eligiendo en esta pantalla). */
  aroDecidido?: number | null;
  /** Cuánto tuvo que achicar el pipeline el arte para que cupiera
   *  (`Resultado.encaje`), y contra qué tope. `null` = no hizo falta tocarlo. */
  encaje?: { factor: number; tope: "aro" | "posicion" | null } | null;
};

export function PreviaDelAro({
  posicion,
  anchoCm,
  altoCm,
  src = null,
  srcOriginal = null,
  onEscalar,
  aroDecidido = null,
  encaje = null,
}: Props) {
  /* Con el aro ya decidido por el compilador (2026-12-15) no se consulta la
   * tabla estática de topes, retirada el 2026-12-14 (`logo-imagen.ts`): decía
   * «sólo entra un aro de 13 cm» junto a «se agrandó para llenar el aro de 28». */
  const tope = aroDecidido != null ? null : topeDeLaPosicionElegida(posicion);
  const diagonal = Math.sqrt(anchoCm ** 2 + altoCm ** 2);
  const propio = aroParaLaPosicion(tope, diagonal);

  /* UNA SOLA VERDAD SOBRE EL ARO.
   *
   * Este componente sabe elegir su propio aro —el más chico donde quepa la
   * diagonal, sin pasarse del que admite la posición— y lo sigue haciendo
   * cuando nadie le dice otra cosa: lo necesita, por ejemplo, el Estudio de
   * bordado, donde el aro se está decidiendo en esta misma pantalla y todavía
   * no existe ningún `Resultado`.
   *
   * Pero cuando el pipeline de `logo-imagen.ts` YA CORRIÓ, `Resultado.aro` es
   * el aro con el que de verdad se va a bordar: el mismo número que entra al
   * XML de producción y el que fijó la escala de la medida en centímetros que
   * ya se le mostró al cliente. Recalcularlo aquí —con la posición y talla que
   * esta pantalla tenga elegidas en ESE momento, que pueden no ser las mismas
   * con las que corrió el pipeline— puede dar un aro DISTINTO, y ahí nadie
   * sabría cuál de los dos creer. Por eso, cuando llega `aroDecidido`, gana
   * el de afuera y el cálculo propio ni se usa. */
  const aro = aroDecidido ?? propio.aro;
  const motivo = aroDecidido != null ? null : propio.motivo;
  const noCabe = noCabeEnLaPosicion(tope, anchoCm, altoCm);

  /* Hay antes y después solo cuando de verdad son dos imágenes distintas: un
   * botón que enseña lo mismo dos veces es peor que no tenerlo. */
  const hayDosVersiones = Boolean(src && srcOriginal && srcOriginal !== src);
  const [verOriginal, setVerOriginal] = useState(false);
  const alAro = hayDosVersiones && verOriginal ? srcOriginal : src;

  /* La rueda se escucha en el elemento y NO de forma pasiva, porque hay que
   * cancelar el desplazamiento de la página: si no, agrandar el logotipo se
   * lleva la pantalla hacia abajo y se pierde de vista justo lo que se está
   * mirando. React registra `onWheel` como pasivo, así que no sirve aquí. */
  const lienzo = useRef<HTMLDivElement | null>(null);
  const escalar = useRef(onEscalar);
  escalar.current = onEscalar;
  useEffect(() => {
    const el = lienzo.current;
    if (!el) return;
    const alRodar = (e: WheelEvent) => {
      if (!escalar.current || e.deltaY === 0) return;
      e.preventDefault();
      escalar.current(e.deltaY < 0 ? PASO_RUEDA : 1 / PASO_RUEDA);
    };
    el.addEventListener("wheel", alRodar, { passive: false });
    return () => el.removeEventListener("wheel", alRodar);
  }, []);

  /* El lienzo se escala al mayor de los dos, para que nunca se salga del marco
   * aunque el logotipo exceda al aro: justo ese caso es el que hay que ver. */
  const mayor = Math.max(aro ?? 0, diagonal, 1);
  const LADO = 232;
  const pxPorCm = (LADO * 0.86) / mayor;
  const dAro = (aro ?? 0) * pxPorCm;
  const wLogo = anchoCm * pxPorCm;
  const hLogo = altoCm * pxPorCm;
  const seSale = aro != null && diagonal > aro;

  return (
    <div className="flex flex-wrap items-start gap-4" data-testid="previa-del-aro">
      <div className="mx-auto shrink-0">
        <div
          ref={lienzo}
          className={`relative rounded-2xl border-2 border-border bg-background ${
            onEscalar ? "lienzo-vivo" : ""
          }`}
          style={{ width: LADO, height: LADO, overscrollBehavior: "contain" }}
          role="group"
          aria-label={`Logotipo de ${anchoCm.toFixed(1)} por ${altoCm.toFixed(1)} centímetros dentro del bastidor`}
          data-testid="lienzo-del-aro"
        >
          {aro != null && (
            <span
              aria-hidden
              className={`absolute rounded-full border-2 border-dashed ${
                seSale ? "aro-alerta border-destructive" : "aro-respira border-azure/65"
              }`}
              style={{
                width: dAro,
                height: dAro,
                left: (LADO - dAro) / 2,
                top: (LADO - dAro) / 2,
              }}
            />
          )}
          {alAro ? (
            <img
              src={alAro}
              alt=""
              aria-hidden
              data-testid="logo-en-el-aro"
              data-version={hayDosVersiones && verOriginal ? "antes" : "despues"}
              className={`aterriza absolute object-contain ${seSale ? "ring-2 ring-destructive" : ""}`}
              style={{
                width: wLogo,
                height: hLogo,
                left: (LADO - wLogo) / 2,
                top: (LADO - hLogo) / 2,
              }}
            />
          ) : (
            <span
              aria-hidden
              className={`absolute rounded-sm ${seSale ? "bg-destructive/40" : "bg-primary/30"}`}
              style={{
                width: wLogo,
                height: hLogo,
                left: (LADO - wLogo) / 2,
                top: (LADO - hLogo) / 2,
              }}
            />
          )}
        </div>

        {/* ── Agrandar y achicar ───────────────────────────────────────
         * La rueda es el gesto cómodo en el mostrador con mouse; los dos
         * botones existen porque el punto de venta corre en tablet, donde no
         * hay rueda que rodar. Es la misma acción por dos caminos, no dos
         * maneras distintas de medir. */}
        {onEscalar && (
          <div className="mt-1.5 flex items-center gap-1.5" data-testid="escalar-en-el-aro">
            <button
              type="button"
              onClick={() => onEscalar(1 / PASO_RUEDA)}
              data-testid="achicar-logo"
              aria-label="Achicar el logotipo"
              className="press grid size-11 place-items-center rounded-xl border-2 border-border bg-card text-foreground active:border-azure"
            >
              <Minus className="size-4.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onEscalar(PASO_RUEDA)}
              data-testid="agrandar-logo"
              aria-label="Agrandar el logotipo"
              className="press grid size-11 place-items-center rounded-xl border-2 border-border bg-card text-foreground active:border-azure"
            >
              <Plus className="size-4.5" aria-hidden />
            </button>
            <span className="text-[10px] leading-tight text-muted-foreground">
              o rueda el mouse
              <br />
              sobre el logotipo
            </span>
          </div>
        )}

        {/* ── El antes y el después ─────────────────────────────────── */}
        {hayDosVersiones && (
          <div className="mt-1.5" data-testid="antes-y-despues">
            <div className="flex gap-1">
              <BotonVersion
                activo={!verOriginal}
                onClick={() => setVerOriginal(false)}
                testid="ver-despues"
                texto="Después"
              />
              <BotonVersion
                activo={verOriginal}
                onClick={() => setVerOriginal(true)}
                testid="ver-antes"
                texto="Antes"
              />
            </div>
            <p className="mt-1 text-[10px] leading-tight text-muted-foreground">
              {verOriginal
                ? "Así lo subió el cliente."
                : "Así se va a bordar: ya recortado y preparado."}
            </p>
          </div>
        )}
      </div>

      <div className="min-w-[13rem] flex-1 text-xs">
        <p className="font-semibold text-foreground" data-testid="aro-elegido">
          {aro != null ? `Bastidor de ${aro} cm` : "Sin bastidor posible"}
        </p>
        <p className="mt-0.5 text-muted-foreground">
          Logotipo {anchoCm.toFixed(1)} × {altoCm.toFixed(1)} cm · diagonal {diagonal.toFixed(1)} cm
        </p>
        {tope && (
          <p className="mt-0.5 text-muted-foreground">
            Máximo de la posición: {describirTope(tope)}
          </p>
        )}
        {/* EL ENCAJE SE DICE, NO SE ESCONDE. El arte que se ve arriba ya es el
         * achicado —es el que se va a bordar—, pero "se ve más chico" y "se
         * achicó porque no cabía" son dos lecturas distintas de lo mismo, y
         * solo la segunda es honesta con lo que de verdad pasó. */}
        {encaje && encaje.factor < 1 && (
          <p className="mt-0.5 text-muted-foreground" data-testid="encaje-del-aro">
            Se achicó al {Math.round(encaje.factor * 100)}% de su tamaño para caber
            {encaje.tope === "aro"
              ? ` en el aro de ${aro ?? "—"} cm`
              : tope
                ? ` en el máximo de esta posición (${describirTope(tope)})`
                : ""}
            .
          </p>
        )}
        {(motivo || noCabe) && (
          <p
            className="mt-2 flex gap-1.5 rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-[11px] text-destructive"
            data-testid="alerta-aro"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{motivo ?? noCabe}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function BotonVersion({
  activo,
  onClick,
  testid,
  texto,
}: {
  activo: boolean;
  onClick: () => void;
  testid: string;
  texto: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testid}
      aria-pressed={activo}
      className={`press min-h-11 flex-1 rounded-xl border-2 px-2 text-[12px] font-bold transition-colors duration-200 ${
        activo
          ? "border-azure bg-azure-soft text-foreground"
          : "border-border bg-card text-muted-foreground"
      }`}
    >
      {texto}
    </button>
  );
}
