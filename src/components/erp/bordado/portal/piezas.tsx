/* LAS PIEZAS CHICAS DEL PORTAL · un solo sitio para las cosas que se repiten.
 *
 * Todo lo que hay aquí existe para que la misma idea se vea igual en las cinco
 * paradas: qué es una propuesta, qué tan seguro está el sistema, qué dice el
 * sello de fidelidad, qué es un blanco de toque.
 *
 * COLORES: ninguno propio. Todo sale de las clases semánticas del repo
 * —`text-foreground`, `bg-card`, `border-border`, `text-muted-foreground`,
 * `text-success`, `text-warning`, `text-azure`—, que a su vez salen de
 * `packages/design-system/tokens.css`. El único color crudo que se pinta en
 * todo el portal es el hex de un hilo o de una capa, y ése es dato de producto:
 * se pinta tal cual, dentro de un marco que sí obedece a los tokens.
 */

import type { ReactNode } from "react";
import { Check, CircleHelp, Sparkles, TriangleAlert } from "lucide-react";
import type { Fidelidad, Advertencia } from "@/lib/arte-vectorial";
import { BLANCO_DE_TOQUE } from "./estilos";

export function Titulo({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-marca text-[22px] leading-tight font-semibold text-foreground">
      {children}
    </h2>
  );
}

export function Rotulo({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
      {children}
    </p>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LA MARCA DE PROPUESTA
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Nada de lo que el sistema calcula entra solo. Lo que todavía no ha tocado una
 * persona lleva esta marca, y la marca dice dos cosas: que es una propuesta y
 * qué tan seguro está quien la hizo. Cuando el sistema no puede poner un
 * número —y pasa— se dice «sin medir», no se inventa un porcentaje.
 */
export function MarcaDePropuesta({
  confianza,
  children,
}: {
  confianza: number | null;
  children?: ReactNode;
}) {
  const pct = confianza === null ? null : Math.round(confianza * 100);
  const tono =
    pct === null
      ? "border-border text-muted-foreground"
      : pct >= 80
        ? "border-success/40 text-success"
        : pct >= 50
          ? "border-warning/50 text-warning-foreground"
          : "border-destructive/40 text-destructive";

  return (
    <span
      data-testid="marca-de-propuesta"
      data-confianza={pct === null ? "sin-medir" : String(pct)}
      className={`inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-[11px] font-bold ${tono}`}
    >
      <Sparkles className="size-3.5 shrink-0" aria-hidden />
      <span>Propuesta del sistema</span>
      <span className="tabular-nums opacity-80">
        {pct === null ? "· seguridad sin medir" : `· ${pct} % de seguridad`}
      </span>
      {children}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL SELLO DE FIDELIDAD
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `compuerta-fidelidad.ts` ya escribe el motivo en palabras de mostrador. Aquí
 * no se reescribe: se enseña tal cual, con el veredicto y las dos cifras que lo
 * produjeron. Que el motivo venga del módulo y no de la pantalla es lo que hace
 * que la ficha impresa y la pantalla digan lo mismo.
 */
const VEREDICTOS = {
  fiel: { texto: "Fiel al original", clase: "border-success/50 bg-card text-success" },
  revisar: {
    texto: "Hay que revisarlo",
    clase: "border-warning/60 bg-card text-warning-foreground",
  },
  descartado: { texto: "No se ofrece", clase: "border-destructive/50 bg-card text-destructive" },
  "no-aplica": { texto: "No aplica", clase: "border-border bg-card text-muted-foreground" },
} as const;

/** LA FORMA PASÓ, LAS LETRAS NO SE LEYERON. «Fiel al original» en verde
 *  afirmaba las tres pruebas cuando la de texto no corrió: se enseña neutro y
 *  dice qué falta. */
const FORMA_FIEL_SIN_TEXTO = {
  texto: "Sin verificar el texto",
  clase: "border-border bg-card text-foreground",
} as const;

export function SelloDeFidelidad({ fidelidad }: { fidelidad: Fidelidad | null }) {
  if (!fidelidad) {
    return (
      <div
        data-testid="sello-fidelidad"
        data-veredicto="midiendo"
        className="rounded-2xl border border-border bg-card p-3"
      >
        <p className="flex items-center gap-2 text-[13px] font-bold text-muted-foreground">
          <CircleHelp className="size-4 shrink-0" aria-hidden />
          Comparando el vector contra el recorte…
        </p>
        <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
          Hasta que termine, este vector no se puede declarar fiel.
        </p>
      </div>
    );
  }

  const textoSinVerificar = fidelidad.veredicto === "fiel" && fidelidad.texto.estado !== "medida";
  const v = textoSinVerificar ? FORMA_FIEL_SIN_TEXTO : VEREDICTOS[fidelidad.veredicto];
  const cifra = (n: number | null) => (n === null ? "sin medir" : `${(n * 100).toFixed(1)} %`);
  /* EL ICONO TIENE QUE DECIR LO MISMO QUE LA PALABRA. Una palomita junto a «hay
   * que revisarlo» es la clase de detalle que hace que nadie lea el texto: se
   * mira el símbolo, se entiende «aprobado» y se sigue. */
  const Icono = textoSinVerificar
    ? CircleHelp
    : fidelidad.veredicto === "fiel"
      ? Check
      : TriangleAlert;

  return (
    <div
      data-testid="sello-fidelidad"
      data-veredicto={fidelidad.veredicto}
      data-texto={fidelidad.texto.estado}
      className={`rounded-2xl border-2 p-3 ${v.clase}`}
    >
      <p className="flex items-center gap-2 text-[13px] font-bold">
        <Icono className="size-4 shrink-0" aria-hidden />
        {v.texto}
      </p>
      <p className="mt-1 text-[12px] leading-snug text-foreground">{fidelidad.motivo}</p>
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <div className="flex gap-1">
          <dt>Traslape por color</dt>
          <dd className="font-mono font-bold tabular-nums text-foreground">
            {cifra(fidelidad.iouPorColor)}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>Parecido de la forma</dt>
          <dd className="font-mono font-bold tabular-nums text-foreground">
            {cifra(fidelidad.perceptual)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LAS ADVERTENCIAS, CON SU MEDIDA REAL
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * No son errores y no bloquean nada: son lo que un digitalizador vería de
 * inmediato y mostrador no tiene por qué saber. La regla es que cada una salga
 * CON EL NÚMERO que la disparó —«a 8 cm de ancho, el eslogan queda de 2.9 mm»—,
 * porque una advertencia sin medida no se puede discutir con el cliente.
 */
export function Advertencias({ lista }: { lista: readonly Advertencia[] }) {
  if (lista.length === 0) {
    return (
      <p
        data-testid="sin-advertencias"
        className="rounded-2xl border border-success/40 bg-card p-3 text-[12px] font-bold text-success"
      >
        Nada que advertir: este arte se borda sin peros.
      </p>
    );
  }

  return (
    <ul data-testid="advertencias" className="space-y-2">
      {lista.map((a) => (
        <li
          key={a.codigo + (a.medidaMm ?? "")}
          data-testid={`advertencia-${a.codigo}`}
          data-severidad={a.severidad}
          className={`flex gap-2.5 rounded-2xl border-2 bg-card p-3 ${
            a.severidad === "rojo" ? "border-destructive/50" : "border-warning/60"
          }`}
        >
          <TriangleAlert
            className={`mt-0.5 size-4 shrink-0 ${
              a.severidad === "rojo" ? "text-destructive" : "text-warning-foreground"
            }`}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-[12px] leading-snug text-foreground">{a.mensaje}</p>
            {a.medidaMm != null && (
              <p className="mt-1 font-mono text-[12px] font-bold tabular-nums text-foreground">
                {a.medidaMm.toFixed(2)} mm
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** El botón grande del portal. Un solo tamaño, 44 px de alto como piso, y dos
 *  pesos: el que sigue la propuesta y el que la cambia. Los dos se ven; ninguno
 *  se esconde detrás de un menú. */
export function BotonGrande({
  onClick,
  tono = "principal",
  testid,
  disabled,
  children,
}: {
  onClick: () => void;
  tono?: "principal" | "segundo";
  testid?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const clase =
    tono === "principal"
      ? "border-azure bg-azure text-white"
      : "border-border bg-card text-foreground";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className={`press inline-flex ${BLANCO_DE_TOQUE} items-center justify-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-[15px] font-bold transition-colors duration-200 disabled:opacity-40 ${clase}`}
    >
      {children}
    </button>
  );
}
