/* LAS PIEZAS CHICAS DE LAS REGLAS DEL ERP · un solo sitio para lo que se repite.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Estas dos pantallas —el aviso del express y el corte de manga— enseñan el
 * mismo tipo de cosa: un veredicto que salió de una regla del NT, con lo que se
 * pudo comprobar, lo que NO se pudo, y qué se puede hacer al respecto. Las
 * piezas de aquí son las tres formas en que eso se dice:
 *
 *   · `Luz`      — el veredicto, con su palabra y su color.
 *   · `Hueco`    — lo que no se pudo comprobar. NO es un «no»: es una pregunta
 *                  sin contestar, y se ve distinto a propósito.
 *   · `Boton`    — 44 px de alto como piso. Es un iPad de mostrador.
 *
 * COLORES: ninguno propio. Clases semánticas del repo (`text-foreground`,
 * `bg-card`, `border-border`, `text-success`, `text-warning-foreground`,
 * `text-destructive`, `text-azure`), que salen de
 * `packages/design-system/tokens.css`.
 */

import type { ReactNode } from "react";
import { Ban, Check, CircleHelp, TriangleAlert } from "lucide-react";

/** 44 px. El piso de todo lo que se toca aquí, sin excepción. */
export const BLANCO_DE_TOQUE = "min-h-11 min-w-11";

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
 * LA LUZ
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Tres estados, no dos. El tercero —`hueco`— es el que hace que esta pieza
 * valga la pena: «no podemos prometerlo porque no tenemos el dato» NO es «no se
 * puede». Pintarlos igual convierte un pendiente de datos en una negativa al
 * cliente, y esa negativa no la tomó nadie.
 */
export type EstadoDeLuz = "si" | "no" | "hueco";

const LUCES = {
  si: { Icono: Check, clase: "border-success/50 text-success" },
  no: { Icono: Ban, clase: "border-destructive/50 text-destructive" },
  hueco: { Icono: CircleHelp, clase: "border-warning/60 text-warning-foreground" },
} as const;

export function Luz({
  testid,
  rotulo,
  estado,
  texto,
  detalle,
}: {
  testid: string;
  rotulo: string;
  estado: EstadoDeLuz;
  texto: string;
  detalle?: string | undefined;
}) {
  const { Icono, clase } = LUCES[estado];
  return (
    <div
      data-testid={testid}
      data-estado={estado}
      className={`min-w-0 flex-1 rounded-2xl border-2 bg-card p-3 ${clase}`}
    >
      <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        {rotulo}
      </p>
      <p className="mt-1 flex items-center gap-2 text-[15px] leading-tight font-bold">
        <Icono className="size-4 shrink-0" aria-hidden />
        {texto}
      </p>
      {detalle && <p className="mt-1 text-[12px] leading-snug text-foreground">{detalle}</p>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL HUECO DECLARADO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Los dos módulos contestan `sinDatos: true` cuando la regla no se pudo
 * evaluar —los topes diarios viven en `pvTopeSF` y la lista de sucursales con
 * express no está exportada—. Eso se enseña, con el nombre de lo que falta. Lo
 * que no se hace nunca es callarlo ni rellenarlo por parecido.
 */
export function Hueco({
  testid,
  titulo,
  children,
}: {
  testid?: string | undefined;
  titulo: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-testid={testid}
      data-hueco="declarado"
      className="rounded-2xl border-2 border-dashed border-warning/70 bg-card p-3"
    >
      <p className="flex items-center gap-2 text-[13px] font-bold text-warning-foreground">
        <CircleHelp className="size-4 shrink-0" aria-hidden />
        {titulo}
      </p>
      {children && <div className="mt-1 text-[12px] leading-snug text-foreground">{children}</div>}
    </div>
  );
}

/** Un renglón de advertencia: lo que sí se comprobó y sí estorba. */
export function Renglon({
  testid,
  tono = "rojo",
  children,
}: {
  testid?: string | undefined;
  tono?: "rojo" | "ambar" | undefined;
  children: ReactNode;
}) {
  return (
    <div
      data-testid={testid}
      className={`flex gap-2.5 rounded-2xl border-2 bg-card p-3 ${
        tono === "rojo" ? "border-destructive/50" : "border-warning/60"
      }`}
    >
      <TriangleAlert
        className={`mt-0.5 size-4 shrink-0 ${
          tono === "rojo" ? "text-destructive" : "text-warning-foreground"
        }`}
        aria-hidden
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** El botón. Un solo tamaño, 44 px de piso, tres pesos. Ninguno se esconde
 *  detrás de un menú y ninguno viene preseleccionado. */
export function Boton({
  onClick,
  tono = "segundo",
  testid,
  disabled,
  children,
}: {
  onClick: () => void;
  tono?: "principal" | "segundo" | "peligro";
  testid?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const clase =
    tono === "principal"
      ? "border-azure bg-azure text-white"
      : tono === "peligro"
        ? "border-destructive bg-card text-destructive"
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

/** El SKU, en monoespaciada: es lo que se cotea contra el NT y tiene que poder
 *  leerse carácter por carácter. */
export function Sku({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{children}</span>
  );
}
