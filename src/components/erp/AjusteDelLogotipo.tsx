import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Ruler, TriangleAlert } from "lucide-react";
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
import { BastidorClaro } from "@/components/erp/bordado/portal/BastidorClaro";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { encuadreDe } from "@/lib/bordado";
import { useLlaveDeCambio } from "@/lib/motion";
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
  encaje?: Pick<Encaje, "factor" | "tope" | "agrandado" | "avisoDeResolucion"> | null;
  /** Ver `BastidorClaro`: `false` cuando `src` ya es la imagen elegida. */
  pintarPuntada?: boolean;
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
  pintarPuntada = true,
}: Props) {
  const posiciones = useMemo(() => posicionesDelModelo(MODELO_DEMO), []);
  const [clavePropia, setClavePropia] = useState<string>(() => {
    const deBordado = posiciones.filter((x) => x.sublinea !== "05" && x.sublinea !== "09");
    const izquierdo = deBordado.find((x) => encuadreDe(x.descripcion).nombre === "Pecho izquierdo");
    const elegida = izquierdo ?? deBordado[0] ?? posiciones[0];
    return elegida ? clavePosicion(elegida) : "";
  });
  const [tallaPropia, setTallaPropia] = useState("0L");
  const clave = posicion ?? clavePropia;
  const talla = tallaFuera ?? tallaPropia;
  const setClave = onPosicion ?? setClavePropia;
  const setTalla = onTalla ?? setTallaPropia;

  const delCatalogo = buscarPosicion(clave, MODELO_DEMO);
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

  /* LOS CINCO LUGARES DE VERDAD, agrupados del catálogo real.
   *
   * El desplegable tiene 131 posiciones y en mostrador se piden cinco. Los
   * chips son el atajo a esas cinco; el desplegable se queda debajo, rotulado,
   * para la vez que hace falta una de las otras ciento veintiséis. No es el
   * mismo control dos veces: es un atajo y la lista completa. */
  const porLugar = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of posiciones) {
      const nombre = encuadreDe(p.descripcion).nombre;
      if (!m.has(nombre)) m.set(nombre, clavePosicion(p));
    }
    return m;
  }, [posiciones]);
  const lugarActual = delCatalogo ? encuadreDe(delCatalogo.descripcion).nombre : null;

  /* La tabla comparativa y la cobertura de la matriz arrancan cerradas: son el
   * dato de quien está decidiendo dónde conviene poner el logotipo, no el de
   * quien lo está ajustando. Cerradas siguen en el documento —lo que se ahorra
   * es espacio, no información—. */
  const [verComparacion, setVerComparacion] = useState(false);

  return (
    <section className="grid gap-5" data-testid="ajuste-del-logotipo">
      {(anchoCm == null || altoCm == null) && (
        <p
          className="flex gap-2.5 rounded-2xl border border-dashed border-[color:var(--tela-azure)] bg-azure-soft px-4 py-3 text-[13px] leading-relaxed font-medium text-foreground"
          data-testid="ajuste-sin-medida"
        >
          <Ruler className="mt-0.5 size-4 shrink-0 text-azure" aria-hidden />
          <span>
            Sube el logotipo y ajústalo primero: sin medida en centímetros no hay nada que comparar
            contra el máximo de la posición.
          </span>
        </p>
      )}

      {resultado && esFallo(resultado) && (
        <p
          className="flex gap-2.5 rounded-2xl border border-dashed border-[color:var(--tela-aviso)] bg-warning/10 px-4 py-3 text-[13px] leading-relaxed font-medium text-warning-foreground"
          data-testid="ajuste-fallo"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{resultado.motivo}</span>
        </p>
      )}

      {/* ═══ LA RESPUESTA DE MOSTRADOR ═══════════════════════════════════
       * Era una tarjeta de papel blanco con cinco datos del mismo tamaño
       * —cómo llegó, se redujo a, máximo, tamaño, precio— repartidos en una
       * fila que se partía en dos en tablet. Cuatro números sobre el mismo
       * papel que los controles que los producen dejan de leerse como LA
       * RESPUESTA y pasan a ser cuatro cajas más.
       *
       * Ahora es la única superficie oscura de la pantalla, con la medida final
       * al doble que las otras tres —es la pregunta del mostrador— y con cada
       * cifra subiendo cuando cambia, para que se vea cuál se movió. */}
      {ajuste && (
        <div
          className="overflow-hidden rounded-2xl bg-navy shadow-[var(--shadow-glow)]"
          data-testid="ajuste-medidas"
        >
          <div className="grid grid-cols-2 gap-px bg-white/12 sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <Cifra
              destacado
              etiqueta={ajuste.cabiaSinAjustar ? "Cabe sin cambios" : "Se redujo a"}
              valor={`${ajuste.final.anchoCm.toFixed(1)} × ${ajuste.final.altoCm.toFixed(1)} cm`}
              pie={
                ajuste.cabiaSinAjustar
                  ? "el arte entró tal cual"
                  : `llegó de ${ajuste.original.anchoCm.toFixed(1)} × ${ajuste.original.altoCm.toFixed(1)} cm`
              }
              testid="medida-final"
            />
            <Cifra
              etiqueta="Máximo aquí"
              valor={describirMaximo(ajuste.maximo)}
              pie={`talla ${ajuste.talla}`}
              testid="maximo-aplicado"
            />
            <Cifra
              etiqueta="Tamaño"
              valor={ajuste.tamano.nombre ?? "—"}
              pie={ajuste.tamano.clave ?? "sin clave"}
              testid="tamano-resuelto"
            />
            {/* El pie dice la lista: un monto sin su lista, en la pantalla que
             * el cliente aprueba, es el único dato de aquí que se presentaría
             * como cierto sin serlo. El precio es lista × SKU × talla. */}
            <Cifra
              etiqueta="Cuesta"
              valor={ajuste.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "—"}
              pie="lista MENUDEO"
              testid="precio-resuelto"
            />
          </div>
        </div>
      )}

      {/* ═══ DÓNDE VA ════════════════════════════════════════════════════ */}
      {!sinSelectores && (
        <div>
          <Pregunta>¿Dónde va en la prenda?</Pregunta>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
            El lugar decide el máximo y el bastidor, y con ellos el precio: el mismo arte cuesta
            distinto en el pecho que en la espalda.
          </p>

          <div className="mt-2.5 flex flex-wrap gap-2" data-testid="lugares-del-ajuste">
            {["Pecho izquierdo", "Pecho derecho", "Frente centrado", "Manga", "Espalda"]
              .filter((l) => porLugar.has(l))
              .map((l, i) => {
                const es = l === lugarActual;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setClave(porLugar.get(l)!)}
                    aria-pressed={es}
                    data-testid={`lugar-${l.replace(/\s+/g, "-")}`}
                    style={{ ["--i" as string]: String(i) }}
                    className={`pildora brota touch press min-h-14 rounded-2xl border-2 px-3.5 text-[13px] font-bold transition-colors duration-200 ${
                      es
                        ? "border-azure bg-azure-soft text-foreground"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {l}
                  </button>
                );
              })}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="block min-w-0">
              <span className="block text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                O busca entre las {posiciones.length} del catálogo
              </span>
              <select
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                data-testid="elegir-posicion"
                className="mt-1 h-12 w-full rounded-xl border-2 border-input bg-card px-3 text-sm font-semibold text-foreground outline-none focus:border-azure focus:ring-4 focus:ring-ring/20"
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
                Con qué talla
              </span>
              <select
                value={talla}
                onChange={(e) => setTalla(e.target.value)}
                data-testid="elegir-talla"
                className="mt-1 h-12 w-full rounded-xl border-2 border-input bg-card px-3 text-sm font-semibold text-foreground outline-none focus:border-azure focus:ring-4 focus:ring-ring/20 sm:w-28"
              >
                {tallas.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {ajuste && (
        <>
          {/* ═══ EL BASTIDOR, A ESCALA ═════════════════════════════════ */}
          <div>
            <Pregunta>Cómo entra en el bastidor</Pregunta>
            <div className="mt-2.5 rounded-2xl border border-border bg-card p-4">
              <BastidorClaro
                posicion={ajuste.posicion.clave}
                anchoCm={ajuste.final.anchoCm}
                altoCm={ajuste.final.altoCm}
                src={src}
                srcOriginal={srcOriginal}
                pintarPuntada={pintarPuntada}
                aroDecidido={aroDecidido}
                encaje={encaje}
                maximo={ajuste.maximo}
                origen={{
                  prenda: ajuste.posicion.tipoPrenda || null,
                  talla: ajuste.talla,
                  posicion: ajuste.posicion.descripcion,
                  tamano: ajuste.tamano.nombre,
                  medidaSinVerificar: posicionesDeLaPrenda(ajuste.modelo ?? MODELO_DEMO, {
                    soloBordado: true,
                  }).medidaSinVerificar,
                }}
              />
            </div>
          </div>

          {/* ═══ QUÉ SE LE AJUSTÓ, Y POR QUÉ ═══════════════════════════
           * No va detrás de un desplegable: es lo que respalda el número que
           * el cliente firma. Si algún día un logotipo sale mal medido, esta
           * lista dice en qué paso se torció. */}
          <div>
            <Pregunta>Lo que el sistema le hizo</Pregunta>
            <ul className="mt-2.5 grid gap-2" data-testid="cambios-del-ajuste">
              {ajuste.cambios.map((c, i) => (
                <li
                  key={c.id}
                  data-testid={`cambio-${c.id}`}
                  style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                  className="brota flex gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5"
                >
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[9px] font-bold text-muted-foreground"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-foreground">{c.que}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                      {c.porQue}
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <p
              className="mt-2.5 rounded-xl border border-border bg-background px-3.5 py-3 text-[13px] leading-snug text-foreground"
              data-testid="especificacion-posicion"
            >
              <b className="block text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Instrucción para producción
              </b>
              {ajuste.posicion.especificacion || ajuste.posicion.descripcion}
            </p>

            {ajuste.pendientes.length > 0 && (
              <ul className="mt-2.5 grid gap-1.5" data-testid="pendientes-del-ajuste">
                {ajuste.pendientes.map((p) => (
                  <li
                    key={p}
                    className="flex gap-2.5 rounded-xl border border-dashed border-[color:var(--tela-aviso)] bg-warning/10 px-3.5 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                  >
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {/* ═══ EL DETALLE QUE CASI NUNCA SE ABRE ═══════════════════════════
       * La tabla de la misma imagen en otras posiciones y la cobertura de la
       * matriz. Son ciertas y hacen falta, pero son de quien está DECIDIENDO
       * dónde conviene poner el logotipo, no de quien lo está ajustando: al
       * final, cerradas, y con el dato que de verdad importa —2.87 veces de
       * diferencia de precio por dónde se pone— en el propio botón. */}
      <div>
        <button
          type="button"
          onClick={() => setVerComparacion((v) => !v)}
          aria-expanded={verComparacion}
          data-testid="ver-comparacion"
          className="press inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-azure"
        >
          <ChevronRight
            className={`size-4 transition-transform duration-200 ${verComparacion ? "rotate-90" : ""}`}
            aria-hidden
          />
          {verComparacion
            ? "Ocultar la comparación"
            : "El mismo arte en otras posiciones · hasta 2.87× de diferencia"}
        </button>

        <div className="disclose" data-abierto={verComparacion}>
          <div className="pt-2">
            {comparacion.length > 0 && (
              <div className="overflow-x-auto">
                <table
                  className="w-full min-w-[520px] text-sm"
                  data-testid="comparacion-posiciones"
                >
                  <thead>
                    <tr className="text-left text-[11px] text-muted-foreground uppercase">
                      <th className="py-1.5 pr-3 font-semibold">Posición</th>
                      <th className="py-1.5 pr-3 font-semibold">Queda</th>
                      <th className="py-1.5 pr-3 font-semibold">Tamaño</th>
                      <th className="py-1.5 pr-3 font-semibold">Aro</th>
                      <th className="py-1.5 font-semibold">Precio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparacion.map((c) => (
                      <tr
                        key={c.clave}
                        data-testid={`comparacion-${c.clave}`}
                        className={`border-t border-border ${
                          c.clave === ajuste?.posicion.clave ? "bg-azure-soft font-semibold" : ""
                        }`}
                      >
                        <td className="py-1.5 pr-3">
                          <span className="font-mono text-xs">{c.clave}</span>{" "}
                          <span className="text-muted-foreground">
                            {c.descripcion.slice(0, 44)}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-xs">
                          {c.final.anchoCm.toFixed(1)} × {c.final.altoCm.toFixed(1)}
                          {!c.cabiaSinAjustar && (
                            <span className="ml-1 text-muted-foreground">(reducido)</span>
                          )}
                        </td>
                        <td className="py-1.5 pr-3">{c.tamano ?? "—"}</td>
                        <td className="py-1.5 pr-3">{c.aroCm != null ? `${c.aroCm} cm` : "—"}</td>
                        <td className="py-1.5 font-semibold">
                          {c.precio != null ? formatoMXN(c.precio) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">
              El precio no es del logotipo: lo decide la posición. En el catálogo real hay
              posiciones que solo admiten Chico y otras que admiten Grande, y entre las dos hay
              <b className="text-foreground"> 2.87 veces </b> de diferencia con el mismo arte.
            </p>

            <p
              className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground"
              data-testid="cobertura-matriz"
            >
              Reglas cargadas: {COBERTURA.posiciones} posiciones y{" "}
              {COBERTURA.combinacionesPosicionTalla} combinaciones posición × talla del ERP, para{" "}
              {COBERTURA.tiposDePrenda.join(", ")}. Los demás tipos de prenda siguen pendientes.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** El nombre de una pregunta, en Playfair. Es el mapa de la pantalla y tiene
 *  que distinguirse a simple vista del texto de control de al lado, que se
 *  queda en Geist. Lo que separa una de la siguiente es AIRE. */
function Pregunta({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-marca text-[19px] leading-tight font-semibold text-foreground">{children}</p>
  );
}

/** Un dato de la franja de respuesta.
 *
 *  La llave rearma la animación cada vez que el valor cambia: sin ella el
 *  keyframe corre una sola vez, al montar, y los cambios siguientes —que son
 *  los que importan, porque cambiar de posición mueve los cuatro— pasarían en
 *  silencio.
 *
 *  Los secundarios se tiñen DEL PROPIO NAVY —blanco a media opacidad sobre él—
 *  y no de un gris de paleta: un gris neutro sobre una superficie azulada se ve
 *  sucio, y además no seguiría al fondo si el navy cambiara. */
function Cifra({
  etiqueta,
  valor,
  pie,
  testid,
  destacado = false,
}: {
  etiqueta: string;
  valor: string;
  pie: string;
  testid: string;
  destacado?: boolean;
}) {
  const llave = useLlaveDeCambio(valor);
  return (
    <div className={`bg-navy px-3.5 ${destacado ? "py-3" : "py-2.5"}`}>
      <p className="text-[10px] font-bold tracking-[0.14em] text-white/70 uppercase">{etiqueta}</p>
      <p
        key={llave}
        data-testid={testid}
        className={`cifra-sube mt-0.5 font-display leading-tight font-semibold text-white ${
          destacado ? "text-[26px] tracking-[-0.01em]" : "text-[17px]"
        }`}
      >
        {valor}
      </p>
      <p className="mt-0.5 text-[10px] leading-snug text-white/60">{pie}</p>
    </div>
  );
}
