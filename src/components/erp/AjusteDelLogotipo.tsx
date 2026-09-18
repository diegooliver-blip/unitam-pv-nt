import { useEffect, useMemo, useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";
import {
  ajustarLogotipo,
  compararPosiciones,
  describirMaximo,
  esFallo,
  posicionesDelModelo,
  tallasDePosicion,
  buscarPosicion,
  clavePosicion,
  COBERTURA,
  type AjusteDeLogotipo,
} from "@/lib/ajuste-logo";
import { formatoMXN } from "@/lib/datos-reales";
import { PreviaDelAro } from "@/components/erp/PreviaDelAro";
import type { Encaje } from "@/lib/encajar";

/* Lo que el sistema le ajustó al logotipo, y por qué.
 *
 * ESTA ES LA PANTALLA QUE CONTESTA LA PREGUNTA DEL MOSTRADOR: el cliente sube
 * su arte, ¿de qué tamaño va a quedar, con qué aro se borda y cuánto cuesta?
 * La respuesta no existe hasta que hay POSICIÓN, MODELO y TALLA, porque las
 * tres la cambian.
 *
 * Lo que se ve aquí no es un resumen bonito: es la lista de cada cosa que el
 * sistema decidió sobre el arte del cliente, con la regla del ERP que lo
 * obligó. Si algún día un logotipo sale mal medido, esta lista dice en qué paso
 * se torció.
 *
 * La tabla de comparación existe porque es lo que la colaboradora hace a mano:
 * probar la misma imagen en varias posiciones para ver dónde cabe mejor y qué
 * cuesta cada una. Aquí se ven las tres de un golpe.
 */

type Props = {
  /** El arte ya medido. Sin medida no hay nada que ajustar. */
  anchoCm: number | null;
  altoCm: number | null;
  onAjuste?: (a: AjusteDeLogotipo | null) => void;
  /** Posición y talla controladas desde fuera. Sin esto el panel las maneja
   *  solo; con esto comparte la elección con el mapa de posiciones del frente,
   *  para que tocar una posición en el mapa mueva el ajuste y al revés. */
  posicion?: string;
  talla?: string;
  onPosicion?: (clave: string) => void;
  onTalla?: (talla: string) => void;
  /** Oculta los dos selectores cuando ya hay un selector mejor arriba. */
  sinSelectores?: boolean;
  /** El arte ya recortado y preparado (`Resultado.lista.jpeg`), para verlo
   *  DENTRO del bastidor y no un rectángulo gris. Opcional: quien no lo
   *  manda sigue viendo el rectángulo, como antes. */
  src?: string | null;
  /** El arte COMO LLEGÓ (`Resultado.original`), para el antes-y-después. */
  srcOriginal?: string | null;
  /** El aro que ya eligió el pipeline de `logo-imagen.ts` (`Resultado.aro`).
   *  Se lo pasa a `PreviaDelAro` para que no lo recalcule por su cuenta: ver
   *  el comentario ahí de por qué manda el de afuera. */
  aroDecidido?: number | null;
  /** Cuánto tuvo que achicar el pipeline el arte para que cupiera
   *  (`Resultado.encaje`). `null` cuando no hizo falta tocarlo. */
  encaje?: Pick<Encaje, "factor" | "tope"> | null;
};

/* El modelo de ejemplo es un genérico REAL del catálogo. El catálogo de
 * posiciones que tenemos cubre un solo tipo de prenda —Polo Caballero—, y eso
 * se dice en pantalla en vez de disimularlo con un selector de modelos vacío. */
const MODELO_DEMO = "PLCGCCFJ62";

export function AjusteDelLogotipo({
  anchoCm,
  altoCm,
  onAjuste,
  posicion,
  talla: tallaFuera,
  onPosicion,
  onTalla,
  sinSelectores = false,
  src = null,
  srcOriginal = null,
  aroDecidido = null,
  encaje = null,
}: Props) {
  const posiciones = useMemo(() => posicionesDelModelo(MODELO_DEMO), []);
  const [clavePropia, setClavePropia] = useState<string>(() =>
    posiciones[0] ? clavePosicion(posiciones[0]) : "",
  );
  const [tallaPropia, setTallaPropia] = useState("0L");
  const clave = posicion ?? clavePropia;
  const talla = tallaFuera ?? tallaPropia;
  const setClave = onPosicion ?? setClavePropia;
  const setTalla = onTalla ?? setTallaPropia;

  const delCatalogo = buscarPosicion(clave);
  const tallas = delCatalogo ? tallasDePosicion(delCatalogo) : [];

  const resultado = useMemo(() => {
    if (anchoCm == null || altoCm == null || !clave) return null;
    return ajustarLogotipo({
      anchoCm,
      altoCm,
      posicion: clave,
      talla,
      modelo: MODELO_DEMO,
      tipo: 1,
      lista: "MENUDEO",
    });
  }, [anchoCm, altoCm, clave, talla]);

  const ajuste = resultado && !esFallo(resultado) ? resultado : null;

  useEffect(() => {
    onAjuste?.(ajuste);
  }, [ajuste, onAjuste]);

  /* Tres posiciones representativas del catálogo real: una de manga (aro
   * chico), una de espalda (recuadro grande) y la elegida. */
  const comparacion = useMemo(() => {
    if (anchoCm == null || altoCm == null) return [];
    const claves = [...new Set(["08014C", "080198", clave])].filter(Boolean);
    return compararPosiciones(
      { anchoCm, altoCm, talla, modelo: MODELO_DEMO, tipo: 1, lista: "MENUDEO" },
      claves,
    );
  }, [anchoCm, altoCm, talla, clave]);

  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-card p-4"
      data-testid="ajuste-del-logotipo"
    >
      {/* TÍTULO DE APARTADO EN font-marca (Playfair Display, peso 600): el
       * mismo contraste que ya usa Paso3Bordado.tsx para el título de etapa.
       * Antes iba en font-display (Geist), igual que cualquier texto — no se
       * distinguía de un vistazo dónde empieza este bloque. */}
      <h2 className="font-marca text-2xl font-semibold text-foreground">Ajuste del logotipo</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Qué le ajustó el sistema al arte para esta posición, prenda y talla — y cuánto cuesta.
      </p>

      {(anchoCm == null || altoCm == null) && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="ajuste-sin-medida">
          Sube el logotipo y ajústalo primero: sin medida en centímetros no hay nada que comparar
          contra el máximo de la posición.
        </p>
      )}

      {/* ── Posición y talla ───────────────────────────────────────────── */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="block text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Posición ({posiciones.length} del catálogo real)
          </span>
          <select
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            data-testid="elegir-posicion"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            {posiciones.map((p) => (
              <option key={clavePosicion(p)} value={clavePosicion(p)}>
                {p.clave} · {p.descripcion.slice(0, 64)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Talla
          </span>
          <select
            value={talla}
            onChange={(e) => setTalla(e.target.value)}
            data-testid="elegir-talla"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            {tallas.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      {resultado && esFallo(resultado) && (
        <p
          className="mt-3 flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
          data-testid="ajuste-fallo"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{resultado.motivo}</span>
        </p>
      )}

      {ajuste && (
        <>
          {/* ── El antes y el después ────────────────────────────────── */}
          {/* LA MEDIDA FINAL ES EL DATO PROTAGONISTA de esta pantalla: por
           * eso lleva su propio tamaño y color, más grande que el máximo, el
           * tamaño de catálogo y el precio que la acompañan en la misma
           * tarjeta. Tarjeta con acento de marca (border-primary/30 +
           * bg-brand-50), igual que en AjustarLogotipo.tsx. */}
          <div
            className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-primary/30 bg-brand-50 p-3"
            data-testid="ajuste-medidas"
          >
            {/* Enseñar «8.5 × 8.5 → 8.5 × 8.5» se lee como que el sistema no
             * hizo nada. Hizo lo correcto: comprobó que cabe y no lo tocó. Eso
             * es lo que hay que decir, no dos números iguales con una flecha
             * en medio. */}
            {ajuste.cabiaSinAjustar ? (
              <span className="text-sm">
                <span className="block text-[10px] font-bold text-primary uppercase">
                  Cabe sin cambios
                </span>
                <b
                  className="font-mono text-2xl font-bold text-foreground"
                  data-testid="medida-final"
                >
                  {ajuste.final.anchoCm.toFixed(1)} × {ajuste.final.altoCm.toFixed(1)} cm
                </b>
              </span>
            ) : (
              <>
                <span className="text-sm">
                  <span className="block text-[10px] text-muted-foreground uppercase">
                    Como llegó
                  </span>
                  <b className="font-mono text-muted-foreground line-through">
                    {ajuste.original.anchoCm.toFixed(1)} × {ajuste.original.altoCm.toFixed(1)} cm
                  </b>
                </span>
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                <span className="text-sm">
                  <span className="block text-[10px] font-bold text-primary uppercase">
                    Se redujo a
                  </span>
                  <b
                    className="font-mono text-2xl font-bold text-foreground"
                    data-testid="medida-final"
                  >
                    {ajuste.final.anchoCm.toFixed(1)} × {ajuste.final.altoCm.toFixed(1)} cm
                  </b>
                </span>
              </>
            )}
            <span className="ml-auto text-sm">
              <span className="block text-[10px] text-muted-foreground uppercase">
                Máximo de la posición
              </span>
              <b className="font-mono" data-testid="maximo-aplicado">
                {describirMaximo(ajuste.maximo)}
              </b>
            </span>
            <span className="text-sm">
              <span className="block text-[10px] text-muted-foreground uppercase">Tamaño</span>
              <b data-testid="tamano-resuelto">
                {ajuste.tamano.nombre ?? "—"}
                {ajuste.tamano.clave && (
                  <span className="ml-1 font-mono text-xs text-muted-foreground">
                    {ajuste.tamano.clave}
                  </span>
                )}
              </b>
            </span>
            <span className="text-sm">
              <span className="block text-[10px] text-muted-foreground uppercase">Precio</span>
              <b data-testid="precio-resuelto">
                {ajuste.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "—"}
              </b>
            </span>
          </div>

          {/* ── El bastidor, a escala ────────────────────────────────── */}
          <h3 className="mt-5 font-marca text-lg font-semibold text-foreground">El bastidor</h3>
          <div className="mt-1.5 rounded-xl border border-border bg-background p-3">
            <PreviaDelAro
              posicion={ajuste.posicion.clave}
              anchoCm={ajuste.final.anchoCm}
              altoCm={ajuste.final.altoCm}
              src={src}
              srcOriginal={srcOriginal}
              aroDecidido={aroDecidido}
              encaje={encaje}
            />
          </div>

          {/* ── Qué se le ajustó, y por qué ──────────────────────────── */}
          <h3 className="mt-5 font-marca text-lg font-semibold text-foreground">
            Lo que se le ajustó
          </h3>
          <ul className="mt-1.5 grid gap-2" data-testid="cambios-del-ajuste">
            {ajuste.cambios.map((c) => (
              <li
                key={c.id}
                data-testid={`cambio-${c.id}`}
                className="rounded-xl border border-border bg-background p-3"
              >
                <p className="text-sm font-medium text-foreground">{c.que}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{c.porQue}</p>
              </li>
            ))}
          </ul>

          <p className="mt-3 text-xs text-muted-foreground" data-testid="especificacion-posicion">
            <b className="text-foreground">Instrucción para producción:</b>{" "}
            {ajuste.posicion.especificacion || ajuste.posicion.descripcion}
          </p>

          {ajuste.pendientes.length > 0 && (
            <ul
              className="mt-3 grid gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
              data-testid="pendientes-del-ajuste"
            >
              {ajuste.pendientes.map((p) => (
                <li key={p}>• {p}</li>
              ))}
            </ul>
          )}

          {/* ── La misma imagen en otras posiciones ──────────────────── */}
          <h3 className="mt-5 font-marca text-lg font-semibold text-foreground">
            La misma imagen en otras posiciones
          </h3>
          <div className="mt-1.5 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm" data-testid="comparacion-posiciones">
              <thead>
                <tr className="text-left text-[11px] text-muted-foreground uppercase">
                  <th className="py-1 pr-3 font-semibold">Posición</th>
                  <th className="py-1 pr-3 font-semibold">Queda</th>
                  <th className="py-1 pr-3 font-semibold">Tamaño</th>
                  <th className="py-1 pr-3 font-semibold">Aro</th>
                  <th className="py-1 font-semibold">Precio</th>
                </tr>
              </thead>
              <tbody>
                {comparacion.map((c) => (
                  <tr
                    key={c.clave}
                    data-testid={`comparacion-${c.clave}`}
                    className={c.clave === ajuste.posicion.clave ? "font-semibold" : ""}
                  >
                    <td className="py-1 pr-3">
                      <span className="font-mono text-xs">{c.clave}</span>{" "}
                      <span className="text-muted-foreground">{c.descripcion.slice(0, 44)}</span>
                    </td>
                    <td className="py-1 pr-3 font-mono text-xs">
                      {c.final.anchoCm.toFixed(1)} × {c.final.altoCm.toFixed(1)}
                      {!c.cabiaSinAjustar && (
                        <span className="ml-1 text-muted-foreground">(reducido)</span>
                      )}
                    </td>
                    <td className="py-1 pr-3">{c.tamano ?? "—"}</td>
                    <td className="py-1 pr-3">{c.aroCm != null ? `${c.aroCm} cm` : "—"}</td>
                    <td className="py-1">{c.precio != null ? formatoMXN(c.precio) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            El precio no es del logotipo: lo decide la posición. En el catálogo real hay posiciones
            que solo admiten Chico y otras que admiten Grande, y entre las dos hay
            <b className="text-foreground"> 2.87 veces </b> de diferencia con el mismo arte.
          </p>
        </>
      )}

      <p className="mt-4 text-[11px] text-muted-foreground" data-testid="cobertura-matriz">
        Reglas cargadas: {COBERTURA.posiciones} posiciones y {COBERTURA.combinacionesPosicionTalla}{" "}
        combinaciones posición × talla del ERP, para {COBERTURA.tiposDePrenda.join(", ")}. Los demás
        tipos de prenda siguen pendientes.
      </p>
    </section>
  );
}
