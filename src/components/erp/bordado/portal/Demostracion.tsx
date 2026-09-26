/* EL BANCO DEL PORTAL · para poder probarlo en un navegador de verdad.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUÉ EXISTE. El portal todavía no está enganchado a ninguna pantalla del
 * pedido: ese enganche es de `AjusteDelBordado.tsx`, que es de otro agente. Sin
 * este banco, la única manera de «verificar» el portal sería leer su código, y
 * leer el código no es verificar nada.
 *
 * Con esto, Playwright abre el sitio ya construido —con sus tokens, sus tipos
 * de letra y su CSS real— y monta el portal encima, contra un logotipo DIBUJADO
 * aquí mismo. Dibujado, no de archivo: el arte de un cliente no entra al repo.
 *
 * NO SE EMPAQUETA CON LA APLICACIÓN: ninguna ruta lo importa.
 */

import { createRoot, type Root } from "react-dom/client";
import { PortalDelLogotipo, type SalidaDelPortal } from "./PortalDelLogotipo";

export type CondicionDePrueba =
  "normal" | "sobre-papel" | "en-blanco" | "en-una-esquina" | "a-sangre";

/** Un logotipo de mentira, dibujado: un escudo de dos colores, una barra de
 *  texto gruesa y un eslogan fino —el eslogan existe para que la advertencia de
 *  grosor mínimo tenga algo que encontrar—, todo sobre una hoja con margen,
 *  para que la detección del recorte tenga trabajo que hacer.
 *
 *  `en-una-esquina` deja el arte arrinconado y el resto de la hoja en blanco.
 *  No es un capricho: es la condición con la que se puede comprobar la ruta de
 *  escape SIN falsear nada, arrastrando el recorte a la parte vacía y pidiendo
 *  «sin fondo». Ahí el trazo se queda sin una sola forma y el portal tiene que
 *  ofrecer seguir con el recorte plano marcado. */
export function logoDePrueba(condicion: CondicionDePrueba = "normal"): string {
  const W = 640;
  const H = 480;
  /* SE DIBUJA A ×3. El portal ya pasa por `prepararLogotipo`, y el
   * pre-análisis rechaza con «logo-muy-chico» un logotipo de 240 px: no hay
   * píxeles para distinguir las letras. El dibujo es el mismo, en coordenadas
   * de 640 × 480; sólo tiene la resolución de una foto de verdad. */
  const ESCALA = 3;
  const lienzo = document.createElement("canvas");
  lienzo.width = W * ESCALA;
  lienzo.height = H * ESCALA;
  const c = lienzo.getContext("2d");
  if (!c) throw new Error("sin canvas");
  c.scale(ESCALA, ESCALA);

  const papel = condicion === "sobre-papel" ? "#efe7d8" : "#ffffff";
  c.fillStyle = papel;
  c.fillRect(0, 0, W, H);
  if (condicion === "en-blanco") return lienzo.toDataURL("image/png");

  /* A SANGRE · el caso en el que el sistema SÍ propone dejar el fondo.
   *
   * Tres bandas de color de orilla a orilla: el arte llega ya recortado, sin
   * margen. La inundación arranca sobre el propio arte y no encuentra fondo que
   * separar, así que el color de atrás es tan emblema como el de adelante. Es
   * la condición con la que se comprueba que el arte llega SIN FONDO aunque la
   * propuesta diga lo contrario, y que «Dejar fondo» lo regresa de un toque. */
  if (condicion === "a-sangre") {
    c.fillStyle = "#1f4e79";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#b3252b";
    c.fillRect(0, 0, Math.round(W / 3), H);
    c.fillStyle = "#e8b647";
    c.fillRect(Math.round((W * 2) / 3), 0, Math.round(W / 3), H);
    return lienzo.toDataURL("image/png");
  }

  if (condicion === "en-una-esquina") {
    c.fillStyle = "#1f4e79";
    c.fillRect(40, 40, 150, 100);
    c.fillStyle = papel;
    c.fillRect(70, 70, 40, 40);
    c.fillStyle = "#b3252b";
    c.fillRect(130, 70, 40, 40);
    return lienzo.toDataURL("image/png");
  }

  /* El emblema: un bloque azul con una ventana blanca adentro, para que el
   * trazo tenga que resolver un hueco (la O de una letra es el mismo caso). */
  c.fillStyle = "#1f4e79";
  c.fillRect(200, 120, 240, 150);
  c.fillStyle = condicion === "sobre-papel" ? "#efe7d8" : "#ffffff";
  c.fillRect(250, 165, 60, 60);

  /* Un segundo color, para que el mapa de hilos tenga más de una capa. */
  c.fillStyle = "#b3252b";
  c.fillRect(340, 165, 60, 60);

  /* La barra gruesa: el "nombre". Se borda sin problema. */
  c.fillStyle = "#1f4e79";
  c.fillRect(200, 290, 240, 26);

  /* El eslogan: 3 px de alto en una imagen de 640 px de ancho. A la medida
   * final va a quedar por debajo del grosor mínimo, y de eso se trata. */
  c.fillRect(200, 330, 240, 3);

  return lienzo.toDataURL("image/png");
}

let raiz: Root | null = null;

/** Monta el portal dentro de un contenedor nuevo, encima del sitio real. */
export function montar(opciones: {
  condicion?: CondicionDePrueba;
  posicion?: string | null;
  src?: string;
  /** Ancho en píxeles de la CAJA que se le da al portal, para poder reproducir
   *  la composición estrecha —la hoja del pedido da 516— sin encoger el
   *  viewport. El portal se compone por el ancho que recibe, no por el de la
   *  pantalla, y esta opción es lo que permite probarlo. */
  ancho?: number;
}): void {
  const anterior = document.getElementById("banco-del-portal");
  anterior?.remove();

  /* La aplicación de abajo se esconde en vez de taparse: una capa fija encima
   * deja el resto del sitio dentro de las capturas de pantalla completas, y
   * entonces la evidencia del portal viene con media pantalla de otra cosa. */
  for (const hijo of Array.from(document.body.children)) {
    (hijo as HTMLElement).style.display = "none";
  }

  const caja = document.createElement("div");
  caja.id = "banco-del-portal";
  caja.style.cssText = "background:var(--background);padding:16px;min-height:100vh";
  document.body.appendChild(caja);

  /* La caja estrecha se marca con `outline` y no con `border`: el borde se
   * come píxeles del ancho que se está midiendo, y el ancho es justo lo que
   * esta caja existe para probar. */
  let destino = caja;
  if (opciones.ancho) {
    destino = document.createElement("div");
    destino.id = "hoja-estrecha";
    destino.style.cssText = `width:${opciones.ancho}px;outline:1px dashed var(--border)`;
    caja.appendChild(destino);
  }

  const w = window as unknown as { SALIDA_DEL_PORTAL?: SalidaDelPortal };
  raiz?.unmount();
  raiz = createRoot(destino);
  raiz.render(
    <PortalDelLogotipo
      src={opciones.src ?? logoDePrueba(opciones.condicion ?? "normal")}
      posicion={opciones.posicion ?? null}
      alConfirmar={(s) => {
        w.SALIDA_DEL_PORTAL = s;
      }}
    />,
  );
}
