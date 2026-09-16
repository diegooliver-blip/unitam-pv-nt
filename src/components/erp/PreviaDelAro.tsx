import { TriangleAlert } from "lucide-react";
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
 */

type Props = {
  /** Clave de la posición del catálogo (`linea+sublinea+clave` o la clave). */
  posicion: string;
  anchoCm: number;
  altoCm: number;
  /** El arte, para verlo DENTRO del aro. Sin él se dibuja un rectángulo, que
   *  sirve para medir pero no para decidir: lo que se quiere ver es si el
   *  logotipo del cliente entra en ese bastidor. */
  src?: string | null;
};

export function PreviaDelAro({ posicion, anchoCm, altoCm, src = null }: Props) {
  const tope = topeDeLaPosicionElegida(posicion);
  const diagonal = Math.sqrt(anchoCm ** 2 + altoCm ** 2);
  const { aro, motivo } = aroParaLaPosicion(tope, diagonal);
  const noCabe = noCabeEnLaPosicion(tope, anchoCm, altoCm);

  /* El lienzo se escala al mayor de los dos, para que nunca se salga del marco
   * aunque el logotipo exceda al aro: justo ese caso es el que hay que ver. */
  const mayor = Math.max(aro ?? 0, diagonal, 1);
  const LADO = 176;
  const pxPorCm = (LADO * 0.86) / mayor;
  const dAro = (aro ?? 0) * pxPorCm;
  const wLogo = anchoCm * pxPorCm;
  const hLogo = altoCm * pxPorCm;
  const seSale = aro != null && diagonal > aro;

  return (
    <div className="flex gap-3" data-testid="previa-del-aro">
      <div
        className="relative shrink-0 rounded-xl border border-border bg-background"
        style={{ width: LADO, height: LADO }}
        aria-hidden
      >
        {aro != null && (
          <span
            className={`absolute rounded-full border-2 border-dashed ${
              seSale ? "border-destructive" : "border-primary/60"
            }`}
            style={{
              width: dAro,
              height: dAro,
              left: (LADO - dAro) / 2,
              top: (LADO - dAro) / 2,
            }}
          />
        )}
        {src ? (
          <img
            src={src}
            alt=""
            data-testid="logo-en-el-aro"
            className={`absolute object-contain ${seSale ? "ring-2 ring-destructive" : ""}`}
            style={{
              width: wLogo,
              height: hLogo,
              left: (LADO - wLogo) / 2,
              top: (LADO - hLogo) / 2,
            }}
          />
        ) : (
          <span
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

      <div className="min-w-0 flex-1 text-xs">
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
