/* ALTA COSTURA · ola 2 E (2026-11-16) — docs/rediseno/09-alta-costura.md.
 *
 * DOS GESTOS DEL CATÁLOGO QUE NO CABEN EN CSS:
 *
 * 1. `recordarFotoDeLaTarjeta` + `abrirFotoDesdeLaTarjeta`: la foto de la tarjeta
 *    viaja a su lugar en la hoja de la prenda (FLIP con un clon fijo). El
 *    catálogo se desmonta al abrir la hoja, así que el clon es el puente.
 * 2. `volarConHilo`: al agregar, una miniatura de la prenda viaja en arco hacia
 *    `#icono-carrito` jalando un hilo de puntadas azure, y el carrete late al
 *    recibirla. Total ≤ 700 ms.
 *
 * Ninguno bloquea un toque (C38): todo es `pointer-events: none`, fuera del
 * árbol de React, y se borra solo aunque la animación no termine. Con
 * movimiento reducido no vuela nada: el carrete sólo confirma con opacidad.
 */

const reducido = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

const EASE_EXPO = "cubic-bezier(0.16, 1, 0.3, 1)";

/* ── 1 · La foto de la tarjeta a la hoja ─────────────────────────────────── */

let origen: { rect: DOMRect; src: string } | null = null;

/** Se llama al tocar la tarjeta, antes de que el catálogo se desmonte. */
export function recordarFotoDeLaTarjeta(tarjeta: HTMLElement | null): void {
  origen = null;
  const img = tarjeta?.querySelector("img");
  if (!img || reducido()) return;
  origen = { rect: img.getBoundingClientRect(), src: img.currentSrc || img.src };
}

/** Desde la hoja ya montada: el clon va del cuadro de la tarjeta al de la foto
 *  grande, y la foto real aparece debajo cuando llega. `desfaseY` descuenta el
 *  desplazamiento con el que la hoja entra (`sube-hoja`, 24 px). */
export function abrirFotoDesdeLaTarjeta(destino: HTMLElement | null, desfaseY = 24): void {
  const o = origen;
  origen = null;
  if (!o || !destino || reducido()) return;
  const b = destino.getBoundingClientRect();
  if (b.width < 8 || b.height < 8) return;
  const top = b.top - desfaseY;

  const clon = document.createElement("img");
  clon.src = o.src;
  clon.alt = "";
  clon.setAttribute("aria-hidden", "true");
  clon.className = "catalogo-foto-viajera";
  document.body.appendChild(clon);

  const de = { left: o.rect.left, top: o.rect.top, width: o.rect.width, height: o.rect.height };
  const a = { left: b.left, top, width: b.width, height: b.height };
  const px = (r: typeof de) => ({
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
  });
  destino.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], {
    duration: 460,
    easing: "linear",
  });
  const anim = clon.animate(
    [
      { ...px(de), opacity: 1 },
      { ...px(a), opacity: 1, offset: 0.82 },
      { ...px(a), opacity: 0 },
    ],
    { duration: 460, easing: EASE_EXPO, fill: "forwards" },
  );
  const quitar = () => clon.remove();
  anim.onfinish = quitar;
  setTimeout(quitar, 700);
}

/* ── 2 · La prenda vuela al carrete con su hilo ──────────────────────────── */

const SVG = "http://www.w3.org/2000/svg";

/** Punto de la curva cuadrática p0 → (control) → p2. */
const enCurva = (t: number, p0: number, c: number, p2: number) =>
  (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2;

export function volarConHilo(fuente: HTMLElement | null, destinoId = "icono-carrito"): void {
  const destino = document.getElementById(destinoId);
  if (!destino) return;
  if (reducido()) {
    destino.animate([{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }], { duration: 320 });
    return;
  }
  if (!fuente) return;
  const a = fuente.getBoundingClientRect();
  const b = destino.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x2 = b.left + b.width / 2;
  const y2 = b.top + b.height / 2;
  /* El arco sube por encima de los dos: el hilo se tensa hacia arriba. */
  const cx = (x0 + x2) / 2 - (x2 - x0) * 0.12;
  const cy = Math.min(y0, y2) - Math.max(80, Math.abs(x2 - x0) * 0.18);

  const VUELO = 440;
  const LATIDO = 260;

  /* El hilo: puntadas azure que se descubren detrás de la miniatura. */
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "catalogo-hilo-vuelo");
  svg.setAttribute("aria-hidden", "true");
  const d = `M ${x0} ${y0} Q ${cx} ${cy} ${x2} ${y2}`;
  const mascaraId = `hilo-${Math.random().toString(36).slice(2, 8)}`;
  svg.innerHTML =
    `<defs><mask id="${mascaraId}" maskUnits="userSpaceOnUse"><path d="${d}" pathLength="100" ` +
    `stroke="#fff" stroke-width="8" fill="none" stroke-dasharray="100 100" stroke-dashoffset="100"/></mask></defs>` +
    `<path d="${d}" class="catalogo-hilo-vuelo__sombra" mask="url(#${mascaraId})"/>` +
    `<path d="${d}" class="catalogo-hilo-vuelo__puntadas" mask="url(#${mascaraId})"/>`;
  document.body.appendChild(svg);
  const trazo = svg.querySelector("mask path") as SVGPathElement | null;
  trazo?.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], {
    duration: VUELO,
    easing: EASE_EXPO,
    fill: "forwards",
  });
  svg.animate([{ opacity: 1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], {
    duration: VUELO + LATIDO,
    fill: "forwards",
  });

  /* La miniatura: la foto en una etiqueta redonda de papel. */
  const lado = 76;
  const mini = document.createElement("span");
  mini.className = "catalogo-mini-vuelo";
  mini.setAttribute("aria-hidden", "true");
  const img = fuente.querySelector("img");
  if (img) {
    const i = document.createElement("img");
    i.src = img.currentSrc || img.src;
    i.alt = "";
    mini.appendChild(i);
  }
  mini.style.left = `${x0 - lado / 2}px`;
  mini.style.top = `${y0 - lado / 2}px`;
  document.body.appendChild(mini);
  const pasos = 10;
  const cuadros: Keyframe[] = [];
  for (let k = 0; k <= pasos; k++) {
    /* El tiempo de la curva se adelanta (sale rápido, llega suave). */
    const t = 1 - Math.pow(1 - k / pasos, 2.2);
    const x = enCurva(t, x0, cx, x2) - x0;
    const y = enCurva(t, y0, cy, y2) - y0;
    const s = 1 - 0.7 * t;
    cuadros.push({
      transform: `translate3d(${x}px, ${y}px, 0) scale(${s}) rotate(${-8 * t}deg)`,
      opacity: k === pasos ? 0.2 : 1,
      offset: k / pasos,
    });
  }
  cuadros[0] = { ...cuadros[0], transform: "translate3d(0,0,0) scale(0.6)", opacity: 0 };
  cuadros.splice(1, 0, {
    transform: "translate3d(0,-6px,0) scale(1.04)",
    opacity: 1,
    offset: 0.06,
  });
  const vuelo = mini.animate(cuadros, { duration: VUELO, easing: "linear", fill: "forwards" });

  const latir = () => {
    mini.remove();
    destino.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.22)", offset: 0.35 },
        { transform: "scale(0.95)", offset: 0.7 },
        { transform: "scale(1)" },
      ],
      { duration: LATIDO, easing: "ease-out" },
    );
  };
  vuelo.onfinish = latir;
  /* El hilo ya se apagó (opacidad 0, sin toques): esto sólo limpia el nodo. */
  const hilo = svg.getAnimations()[0];
  if (hilo) hilo.onfinish = () => svg.remove();
  setTimeout(() => {
    mini.remove();
    svg.remove();
  }, 2500);
}
