/* EL BANCO DE LAS REGLAS DEL ERP · para poder probarlas en un navegador real.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUÉ EXISTE. Ni el aviso del express ni el corte de manga están enganchados
 * todavía a una pantalla del pedido: ese enganche es de `src/components/flujo/`,
 * que es de otro agente. Sin este banco, la única manera de «verificar» estos
 * componentes sería leer su código, y leer el código no es verificar nada.
 *
 * Con esto, Playwright abre el sitio ya construido —con sus tokens, sus tipos de
 * letra y su CSS real— y monta el componente encima, contra pedidos y prendas
 * armados aquí mismo. Los datos son de forma, no de cliente: ningún dato
 * personal entra al repo, ni siquiera para probar.
 *
 * NO SE EMPAQUETA CON LA APLICACIÓN: ninguna ruta lo importa.
 */

import { createRoot, type Root } from "react-dom/client";
import type { BordadoColocado, PrendaParaCortar } from "@/lib/erp/corte-de-manga";
import type { PedidoParaSuperFast, PiezaDelPedido } from "@/lib/erp/super-fast";
import { AvisoDelExpress } from "./AvisoDelExpress";
import { CorteDeManga } from "./CorteDeManga";

/* ── Piezas de pedido de mentira, con la forma exacta que pide el módulo ── */

const pieza = (p: Partial<PiezaDelPedido> & { sku: string }): PiezaDelPedido => ({
  esPrenda: true,
  cantidad: 1,
  corteDeManga: false,
  cintas: 0,
  bordados: [],
  ...p,
});

/** Una prenda normal con un bordado que el express sí acepta. */
const conBordado = (sku: string, descripcion: string, cantidad = 6): PiezaDelPedido =>
  pieza({
    sku,
    descripcion,
    cantidad,
    bordados: [{ idTipoLogotipo: 1, idTamano: 3, cantidad }],
  });

export type CasoDelExpress =
  | "limpio"
  | "corte-de-manga"
  | "dos-iguales"
  | "cintas"
  | "danadas"
  | "fuera-de-hora"
  | "sin-bordado";

export function pedidoDePrueba(caso: CasoDelExpress): PedidoParaSuperFast {
  const base = conBordado("CAMOXBL01", "Camisa Oxford blanca", 6);
  switch (caso) {
    case "limpio":
      return { idSucursal: "CENTRO", piezas: [base], hora: 11 };
    case "corte-de-manga":
      return {
        idSucursal: "CENTRO",
        hora: 11,
        piezas: [
          base,
          pieza({
            sku: "BLUSALO07",
            descripcion: "Blusa línea de oro",
            cantidad: 2,
            corteDeManga: true,
            bordados: [{ idTipoLogotipo: 1, idTamano: 3, cantidad: 2 }],
          }),
        ],
      };
    /* DOS PARTIDAS CON LA MISMA ETIQUETA. Es el caso que obliga a actuar por
     * índice: mismo modelo en dos colores comparte descripción, y casar por
     * texto quitaría la que no era. */
    case "dos-iguales":
      return {
        idSucursal: "CENTRO",
        hora: 11,
        piezas: [
          base,
          pieza({ sku: "FILIPAZ02", descripcion: "Filipina", cantidad: 1, cintas: 2 }),
          pieza({ sku: "FILIPRJ03", descripcion: "Filipina", cantidad: 1, cintas: 1 }),
        ],
      };
    case "cintas":
      return {
        idSucursal: "CENTRO",
        hora: 11,
        piezas: [base, pieza({ sku: "FILIPAZ02", descripcion: "Filipina", cintas: 3 })],
      };
    case "danadas":
      return { idSucursal: "CENTRO", hora: 11, piezas: [base], prendasDaniadas: true };
    case "fuera-de-hora":
      return { idSucursal: "CENTRO", piezas: [base], hora: 18 };
    case "sin-bordado":
      return {
        idSucursal: "CENTRO",
        hora: 11,
        piezas: [pieza({ sku: "PLAYBL09", descripcion: "Playera lisa", cantidad: 12 })],
      };
  }
}

/* ── Prendas para el corte de manga ─────────────────────────────────────── */

export type CasoDelCorte =
  "permitido" | "linea-de-oro" | "no-elegible" | "con-bordado-en-la-manga" | "incierto";

const PECHO: BordadoColocado = {
  clavePosicion: "PI01",
  descripcionPosicion: "BORDAR LOGOTIPO PECHO IZQUIERDO",
  idLogotipo: "LOG-1180",
};

const MANGA: BordadoColocado = {
  clavePosicion: "MD07",
  descripcionPosicion: "BORDAR LOGOTIPO MANGA DERECHA A 2CM DE LA BASTILLA",
  idLogotipo: "LOG-1181",
};

export function prendaDePrueba(caso: CasoDelCorte): {
  prenda: PrendaParaCortar;
  bordados: BordadoColocado[];
} {
  const camisa: PrendaParaCortar = {
    sku: "CAMOXBL01234",
    clase: "PT_CAMISA",
    descripcion: "CAMISA OXFORD MANGA LARGA",
    idTipoPrenda: 5,
  };
  switch (caso) {
    case "permitido":
      return { prenda: camisa, bordados: [PECHO] };
    case "linea-de-oro":
      return {
        prenda: {
          sku: "BLLOROBL678",
          clase: "PT_BLUSA",
          descripcion: "BLUSA LINEA DE ORO MANGA LARGA",
          idTipoPrenda: 5,
        },
        bordados: [PECHO],
      };
    case "no-elegible":
      return {
        prenda: {
          sku: "PLAYBL09876",
          clase: "PT_PLAYERA",
          descripcion: "PLAYERA CUELLO REDONDO",
          idTipoPrenda: 5,
        },
        bordados: [PECHO],
      };
    case "con-bordado-en-la-manga":
      return { prenda: camisa, bordados: [PECHO, MANGA] };
    case "incierto":
      return { prenda: { ...camisa, idTipoPrenda: null }, bordados: [PECHO] };
  }
}

/* ── El montaje ─────────────────────────────────────────────────────────── */

let raiz: Root | null = null;

export type Acciones = {
  quitadas: number[];
  activado: number;
  corteQuitado: number;
  movidos: number[];
  bordadosQuitados: number[];
};

function caja(ancho?: number): HTMLElement {
  document.getElementById("banco-de-reglas")?.remove();
  /* La aplicación de abajo se esconde en vez de taparse: una capa encima deja
   * el resto del sitio dentro de las capturas de pantalla completas. */
  for (const hijo of Array.from(document.body.children)) {
    (hijo as HTMLElement).style.display = "none";
  }
  const c = document.createElement("div");
  c.id = "banco-de-reglas";
  c.style.cssText = "background:var(--background);padding:16px;min-height:100vh";
  document.body.appendChild(c);
  if (!ancho) return c;
  const estrecha = document.createElement("div");
  estrecha.id = "hoja-estrecha";
  estrecha.style.cssText = `width:${ancho}px;outline:1px dashed var(--border)`;
  c.appendChild(estrecha);
  return estrecha;
}

const w = () => window as unknown as { ACCIONES?: Acciones };

function nuevasAcciones(): Acciones {
  const a: Acciones = {
    quitadas: [],
    activado: 0,
    corteQuitado: 0,
    movidos: [],
    bordadosQuitados: [],
  };
  w().ACCIONES = a;
  return a;
}

/** Monta el aviso del express con uno de los casos. */
export function montarExpress(opciones: {
  caso?: CasoDelExpress;
  ancho?: number;
  /** Sin esto, el componente explica las causas y no ofrece «Quitar». */
  conAccion?: boolean;
}): void {
  const destino = caja(opciones.ancho);
  const a = nuevasAcciones();
  raiz?.unmount();
  raiz = createRoot(destino);
  raiz.render(
    <AvisoDelExpress
      pedido={pedidoDePrueba(opciones.caso ?? "limpio")}
      {...(opciones.conAccion === false
        ? {}
        : { alQuitarPieza: (i: number) => a.quitadas.push(i) })}
    />,
  );
}

/** Monta el corte de manga con uno de los casos. */
export function montarCorte(opciones: {
  caso?: CasoDelCorte;
  cortado?: boolean;
  ancho?: number;
}): void {
  const destino = caja(opciones.ancho);
  const a = nuevasAcciones();
  const { prenda, bordados } = prendaDePrueba(opciones.caso ?? "permitido");
  raiz?.unmount();
  raiz = createRoot(destino);
  raiz.render(
    <CorteDeManga
      prenda={prenda}
      bordados={bordados}
      cortado={opciones.cortado ?? false}
      alActivar={() => (a.activado += 1)}
      alQuitarCorte={() => (a.corteQuitado += 1)}
      alMoverBordado={(i) => a.movidos.push(i)}
      alQuitarBordado={(i) => a.bordadosQuitados.push(i)}
    />,
  );
}
