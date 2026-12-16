import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { reducido } from "../../lib/motion";
import {
  LLAVE_DEL_MODO,
  acentuar,
  acentuarLaAnterior,
  aceptaDecimal,
  borrar,
  debeAparecer,
  distribucionDelCampo,
  escribir,
  escribirEnNumero,
  leerModo,
  mayusculasTrasEscribir,
  siguienteMayusculas,
  tipoSeEscribe,
  traeTecladoNativo,
  valorParaNumero,
  type EstadoDelCampo,
  type Mayusculas,
  type ModoDelTeclado,
  type UltimaEntrada,
} from "./teclado-logica";
import "./teclado-en-pantalla.css";

/* EL TECLADO EN PANTALLA (Diego, 2026-12-16: «un teclado digital siempre que le
 * den click a un buscador o alguna sección que requiera escribir algo»).
 *
 * La pantalla touch de mostrador es un monitor con Windows en modo escritorio:
 * tocar un campo no saca teclado. Este es el de la aplicación, uno solo para
 * todas las pantallas (se monta una vez en `__root.tsx`).
 *
 * CUÁNDO APARECE (`debeAparecer`, teclado-logica.ts). En `auto`: el equipo no
 * trae teclado propio (iOS, iPadOS y Android sí) y lo último que tocó la
 * pantalla fue un dedo o una pluma; se abre al TOCAR un campo, y sigue abierto
 * cuando el foco pasa solo al campo siguiente (los turnos del alta). Un foco
 * que la pantalla pone sola sin que nadie esté escribiendo no lo abre: no tapa
 * el catálogo al entrar. `localStorage["unitam:teclado"]` = `siempre` lo saca
 * con cualquier foco (también con mouse) y `nunca` lo apaga; `?teclado=…` en
 * la dirección deja guardado el interruptor.
 *
 * CÓMO ESCRIBE. Con el setter nativo de `value` y un evento `input`, que es lo
 * que React escucha; respeta cursor, selección y `maxLength`.
 *
 * NO QUITA EL FOCO. Las teclas se atienden con escuchas nativas en el panel
 * (no las de React): así se puede cortar la propagación antes del documento y
 * un diálogo que se cierra «al tocar afuera» no se cierra por teclear. */

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const GRACIA_AL_PERDER_FOCO_MS = 220;
const CONTINUIDAD_MS = 1500;
const TOQUE_VIGENTE_MS = 1200;
const REPETIR_DESDE_MS = 420;
const REPETIR_CADA_MS = 70;
const ACENTO_AL_MANTENER_MS = 480;
const MARGEN = 16;

const NUMEROS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const LETRAS: string[][] = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ"],
  ["z", "x", "c", "v", "b", "n", "m"],
];
const SIMBOLOS: string[][] = [
  ["@", "#", "$", "%", "&", "/", "(", ")", "=", "?"],
  ["!", "¡", "¿", '"', "'", ":", ";", "+", "*", "ü"],
  ["<", ">", "[", "]", "{", "}", "°"],
];
const VOCALES = new Set(["a", "e", "i", "o", "u"]);

function campoEditable(n: EventTarget | null): Campo | null {
  if (!(n instanceof HTMLElement)) return null;
  if (n.closest("[data-sin-teclado]")) return null;
  if (n instanceof HTMLTextAreaElement) return n.readOnly || n.disabled ? null : n;
  if (n instanceof HTMLInputElement)
    return tipoSeEscribe(n.getAttribute("type")) && !n.readOnly && !n.disabled ? n : null;
  if (n.isContentEditable) return n.closest<HTMLElement>("[contenteditable]") ?? n;
  return null;
}

/** El campo que se tocó: él mismo, o el de la etiqueta que lo envuelve. */
function campoTocado(n: EventTarget | null): Campo | null {
  const directo = campoEditable(n);
  if (directo) return directo;
  if (!(n instanceof Element)) return null;
  const etiqueta = n.closest("label");
  return etiqueta ? campoEditable(etiqueta.control) : null;
}

const esDeValor = (c: Campo): c is HTMLInputElement | HTMLTextAreaElement =>
  c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement;

function leerEstado(c: HTMLInputElement | HTMLTextAreaElement): EstadoDelCampo {
  const valor = c.value;
  let inicio: number | null = null;
  let fin: number | null = null;
  try {
    inicio = c.selectionStart;
    fin = c.selectionEnd;
  } catch {
    /* `type=email|number` no dan selección: se escribe al final */
  }
  return { valor, inicio: inicio ?? valor.length, fin: fin ?? valor.length };
}

function ponerCursor(c: HTMLInputElement | HTMLTextAreaElement, e: EstadoDelCampo) {
  try {
    c.setSelectionRange(e.inicio, e.fin);
  } catch {
    /* sin selección en este tipo de campo */
  }
}

/** Asienta el valor como lo haría una tecla de verdad: setter nativo + `input`. */
function asentar(c: HTMLInputElement | HTMLTextAreaElement, e: EstadoDelCampo) {
  if (c.value === e.valor) {
    ponerCursor(c, e);
    return;
  }
  const proto =
    c instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const poner = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (poner) poner.call(c, e.valor);
  else c.value = e.valor;
  ponerCursor(c, e);
  c.dispatchEvent(new Event("input", { bubbles: true }));
  /* Si el campo no transformó el largo (p. ej. sólo pasó a mayúsculas), el
   * cursor se queda donde iba aunque React haya vuelto a pintar el valor. */
  if (c.value.length === e.valor.length) ponerCursor(c, e);
}

function contenedoresConScroll(c: HTMLElement): HTMLElement[] {
  const lista: HTMLElement[] = [];
  for (let p = c.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") lista.push(p);
  }
  return lista;
}

function enviarFormulario(c: HTMLInputElement) {
  const f = c.form;
  if (!f) return;
  const boton = f.querySelector<HTMLButtonElement | HTMLInputElement>(
    'button:not([type]), button[type="submit"], input[type="submit"]',
  );
  /* Como el Enter de verdad: con botón de envío apagado no se envía; sin
   * botón, sólo si es el único campo de texto. */
  if (boton) {
    if (!boton.disabled) f.requestSubmit(boton);
    return;
  }
  const campos = Array.from(f.elements).filter(
    (x) => x instanceof HTMLInputElement && tipoSeEscribe(x.getAttribute("type")),
  );
  if (campos.length === 1) f.requestSubmit();
}

function IconoBorrar() {
  return (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true" fill="none">
      <path
        d="M9 1.5h15.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9L1.5 10 9 1.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="m13 6.5 7 7m0-7-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function IconoMayus() {
  return (
    <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true" fill="none">
      <path
        className="teclado__mayus-flecha"
        d="M11 2.5 2.5 11.5h4.6v5h7.8v-5h4.6L11 2.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        className="teclado__mayus-raya"
        d="M7.1 20h7.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
function IconoEnter() {
  return (
    <svg viewBox="0 0 24 20" width="24" height="20" aria-hidden="true" fill="none">
      <path
        d="M21 3v7a2 2 0 0 1-2 2H4m0 0 4.5-4.5M4 12l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Tecla({
  id,
  etiqueta,
  clase,
  children,
  activa,
}: {
  id: string;
  etiqueta?: string;
  clase?: string;
  children: ReactNode;
  activa?: boolean;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`teclado__tecla${clase ? ` ${clase}` : ""}`}
      data-tecla={id}
      data-testid={`tecla-${id}`}
      aria-label={etiqueta}
      aria-pressed={activa}
    >
      {children}
    </button>
  );
}

export function TecladoEnPantalla() {
  const [objetivo, setObjetivo] = useState<Campo | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [capa, setCapa] = useState<"letras" | "simbolos">("letras");
  const [completo, setCompleto] = useState(false); // «ABC» desde el numérico
  const [mayus, setMayus] = useState<Mayusculas>("no");
  const [acento, setAcento] = useState(false);
  const [lado, setLado] = useState<"abajo" | "arriba">("abajo");

  const objetivoRef = useRef<Campo | null>(null);
  const entrada = useRef<UltimaEntrada>(null);
  const tocado = useRef<{ campo: Campo | null; t: number }>({ campo: null, t: 0 });
  const cerradoPorFoco = useRef(0);
  const gracia = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const repetir = useRef<{
    espera?: ReturnType<typeof setTimeout>;
    cada?: ReturnType<typeof setInterval>;
  }>({});
  const pulsada = useRef<Element | null>(null);
  const numero = useRef<{ campo: Campo | null; texto: string; asentado: string }>({
    campo: null,
    texto: "",
    asentado: "",
  });
  const relleno = useRef<{ el: HTMLElement; previo: string } | null>(null);
  const estado = useRef({ mayus, acento });
  estado.current = { mayus, acento };

  const modo = useCallback((): ModoDelTeclado => {
    try {
      return leerModo(localStorage.getItem(LLAVE_DEL_MODO));
    } catch {
      return "auto";
    }
  }, []);
  const permitido = useCallback(
    () =>
      debeAparecer(
        modo(),
        entrada.current,
        traeTecladoNativo(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
      ),
    [modo],
  );

  const quitarRelleno = useCallback(() => {
    if (!relleno.current) return;
    relleno.current.el.style.paddingBottom = relleno.current.previo;
    relleno.current = null;
  }, []);

  const abrir = useCallback((c: Campo) => {
    clearTimeout(gracia.current);
    if (objetivoRef.current === c) return;
    objetivoRef.current = c;
    setObjetivo(c);
    setCapa("letras");
    setCompleto(false);
    setMayus("no");
    setAcento(false);
  }, []);

  const cerrar = useCallback(
    (porFoco = false) => {
      clearTimeout(gracia.current);
      const c = objetivoRef.current;
      if (!c) return;
      c.removeAttribute("virtualkeyboardpolicy");
      if (porFoco) cerradoPorFoco.current = Date.now();
      objetivoRef.current = null;
      setObjetivo(null);
      quitarRelleno();
    },
    [quitarRelleno],
  );

  /* ── Quién tiene el foco y con qué se tocó ─────────────────────────────── */
  useEffect(() => {
    try {
      const pedido = new URLSearchParams(window.location.search).get("teclado");
      if (pedido === "auto" || pedido === "siempre" || pedido === "nunca" || pedido === "touch")
        localStorage.setItem(LLAVE_DEL_MODO, pedido);
    } catch {
      /* sin storage: se queda en auto */
    }

    const enElPanel = (n: EventTarget | null) =>
      n instanceof Element && n.closest(".teclado") !== null;

    const alBajar = (e: PointerEvent) => {
      if (enElPanel(e.target)) return;
      entrada.current =
        e.pointerType === "touch" || e.pointerType === "pen" ? e.pointerType : "mouse";
      const c = campoTocado(e.target);
      tocado.current = { campo: c, t: Date.now() };
      /* Que Windows no saque además el suyo encima del nuestro (Chrome). */
      if (c && permitido()) c.setAttribute("virtualkeyboardpolicy", "manual");
    };
    const alSubir = (e: PointerEvent) => {
      if (enElPanel(e.target)) return;
      /* Tocar un campo que YA tenía el foco (el teclado se cerró, o el foco lo
       * puso la pantalla sola) también lo abre. */
      const c = campoTocado(e.target);
      if (c && c === document.activeElement && permitido()) abrir(c);
    };
    const alEnfocar = (e: FocusEvent) => {
      if (enElPanel(e.target)) return;
      const c = campoEditable(e.target);
      if (!c) return;
      if (!permitido()) {
        cerrar();
        return;
      }
      const ahora = Date.now();
      const loTocaron = tocado.current.campo === c && ahora - tocado.current.t < TOQUE_VIGENTE_MS;
      const sigue = objetivoRef.current !== null || ahora - cerradoPorFoco.current < CONTINUIDAD_MS;
      if (modo() === "siempre" || loTocaron || sigue) abrir(c);
    };
    const alDesenfocar = (e: FocusEvent) => {
      const c = objetivoRef.current;
      if (!c) return;
      /* Si una tecla se llevó el foco, se le regresa al campo. */
      if (enElPanel(e.relatedTarget)) {
        c.focus({ preventScroll: true });
        return;
      }
      clearTimeout(gracia.current);
      gracia.current = setTimeout(() => {
        if (!campoEditable(document.activeElement)) cerrar(true);
      }, GRACIA_AL_PERDER_FOCO_MS);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (!e.isTrusted) return; // el Enter que despacha este teclado no cuenta
      if (e.key === "Escape" && objetivoRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cerrar();
        return;
      }
      if (e.key.length !== 1) return;
      entrada.current = "teclado";
      if (objetivoRef.current && modo() !== "siempre") cerrar();
    };
    /* El campo desapareció de la pantalla sin avisar (no hay `blur`). */
    const vigia = setInterval(() => {
      const c = objetivoRef.current;
      if (!c) return;
      if (c.isConnected && document.activeElement === c) return;
      const otro = campoEditable(document.activeElement);
      if (otro && permitido()) abrir(otro);
      else if (!otro) cerrar(true);
    }, 400);

    document.addEventListener("pointerdown", alBajar, true);
    document.addEventListener("pointerup", alSubir, true);
    document.addEventListener("focusin", alEnfocar, true);
    document.addEventListener("focusout", alDesenfocar, true);
    window.addEventListener("keydown", alTeclear, true);
    return () => {
      clearInterval(vigia);
      clearTimeout(gracia.current);
      document.removeEventListener("pointerdown", alBajar, true);
      document.removeEventListener("pointerup", alSubir, true);
      document.removeEventListener("focusin", alEnfocar, true);
      document.removeEventListener("focusout", alDesenfocar, true);
      window.removeEventListener("keydown", alTeclear, true);
    };
  }, [abrir, cerrar, modo, permitido]);

  /* ── Lo que hace cada tecla ────────────────────────────────────────────── */
  const pulsar = (id: string): void => {
    const c = objetivoRef.current;
    if (!c || !c.isConnected) {
      cerrar();
      return;
    }
    if (document.activeElement !== c) c.focus({ preventScroll: true });
    const tope = esDeValor(c) && c.maxLength >= 0 ? c.maxLength : null;
    const esNumero = c instanceof HTMLInputElement && c.type === "number";

    const numeroAlDia = () => {
      const n = numero.current;
      const v = (c as HTMLInputElement).value;
      if (n.campo !== c || v !== n.asentado) numero.current = { campo: c, texto: v, asentado: v };
      return numero.current;
    };
    const asentarNumero = (texto: string) => {
      const valor = valorParaNumero(texto) ?? valorParaNumero(texto.replace(/\.$/, "")) ?? "";
      asentar(c as HTMLInputElement, { valor, inicio: valor.length, fin: valor.length });
      numero.current = { campo: c, texto, asentado: (c as HTMLInputElement).value };
    };

    switch (id) {
      case "cerrar":
        cerrar();
        return;
      case "mayus":
        setMayus(siguienteMayusculas);
        return;
      case "simbolos":
        setCapa((x) => (x === "letras" ? "simbolos" : "letras"));
        return;
      case "abc":
        setCompleto(true);
        return;
      case "123":
        setCompleto(false);
        return;
      case "acento":
        setAcento((x) => !x);
        return;
      case "borrar":
        if (!esDeValor(c)) document.execCommand("delete");
        else if (esNumero) asentarNumero(numeroAlDia().texto.slice(0, -1));
        else asentar(c, borrar(leerEstado(c)));
        return;
      case "enter": {
        const baja = new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          bubbles: true,
          cancelable: true,
        });
        const sigue = c.dispatchEvent(baja);
        if (sigue && c.isConnected) {
          if (c instanceof HTMLTextAreaElement) asentar(c, escribir(leerEstado(c), "\n", tope));
          else if (c instanceof HTMLInputElement) enviarFormulario(c);
          else document.execCommand("insertParagraph");
        }
        c.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", bubbles: true }));
        return;
      }
    }

    let texto = id === "espacio" ? " " : id;
    const esLetra = texto.toLowerCase() !== texto.toUpperCase();
    if (esLetra && estado.current.mayus !== "no") texto = texto.toUpperCase();
    if (estado.current.acento) {
      texto = acentuar(texto);
      setAcento(false);
    }
    if (!esDeValor(c)) document.execCommand("insertText", false, texto);
    else if (esNumero) {
      const n = numeroAlDia();
      const nuevo = escribirEnNumero(n.texto, texto);
      if (nuevo !== n.texto) asentarNumero(nuevo);
    } else asentar(c, escribir(leerEstado(c), texto, tope));
    if (esLetra) setMayus(mayusculasTrasEscribir);
  };
  const pulsarRef = useRef(pulsar);
  pulsarRef.current = pulsar;

  /* ── Las teclas, con escuchas nativas (ver cabecera) ───────────────────── */
  useEffect(() => {
    if (!panel) return;
    const soltar = () => {
      clearTimeout(repetir.current.espera);
      clearInterval(repetir.current.cada);
      repetir.current = {};
      pulsada.current?.removeAttribute("data-pulsada");
      pulsada.current = null;
    };
    const alBajar = (e: PointerEvent) => {
      e.stopPropagation();
      e.preventDefault(); // el foco se queda en el campo
      if (e.button > 0) return;
      const b = e.target instanceof Element ? e.target.closest("button[data-tecla]") : null;
      const id = b?.getAttribute("data-tecla");
      if (!b || !id) return;
      soltar();
      b.setAttribute("data-pulsada", "");
      pulsada.current = b;
      pulsarRef.current(id);
      if (id === "borrar") {
        repetir.current.espera = setTimeout(() => {
          repetir.current.cada = setInterval(() => pulsarRef.current("borrar"), REPETIR_CADA_MS);
        }, REPETIR_DESDE_MS);
      } else if (VOCALES.has(id)) {
        /* Mantener presionada la vocal: se cambia por la acentuada. */
        repetir.current.espera = setTimeout(() => {
          const c = objetivoRef.current;
          if (!c || !esDeValor(c) || (c instanceof HTMLInputElement && c.type === "number")) return;
          const con = acentuarLaAnterior(leerEstado(c), id, c.maxLength >= 0 ? c.maxLength : null);
          if (con) {
            asentar(c, con);
            b.setAttribute("data-acentuada", "");
            setTimeout(() => b.removeAttribute("data-acentuada"), 260);
          }
        }, ACENTO_AL_MANTENER_MS);
      }
    };
    const sinFoco = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    const callar = (e: Event) => e.stopPropagation();
    const alClic = (e: MouseEvent) => {
      e.stopPropagation();
      /* Sólo la activación sin puntero (lector de pantalla, `click()`). */
      if (e.detail !== 0) return;
      const id =
        e.target instanceof Element
          ? e.target.closest("button[data-tecla]")?.getAttribute("data-tecla")
          : null;
      if (id) pulsarRef.current(id);
    };
    panel.addEventListener("pointerdown", alBajar);
    panel.addEventListener("mousedown", sinFoco);
    panel.addEventListener("touchstart", callar, { passive: true });
    panel.addEventListener("click", alClic);
    panel.addEventListener("contextmenu", sinFoco);
    window.addEventListener("pointerup", soltar, true);
    window.addEventListener("pointercancel", soltar, true);
    window.addEventListener("blur", soltar);
    return () => {
      soltar();
      panel.removeEventListener("pointerdown", alBajar);
      panel.removeEventListener("mousedown", sinFoco);
      panel.removeEventListener("touchstart", callar);
      panel.removeEventListener("click", alClic);
      panel.removeEventListener("contextmenu", sinFoco);
      window.removeEventListener("pointerup", soltar, true);
      window.removeEventListener("pointercancel", soltar, true);
      window.removeEventListener("blur", soltar);
    };
  }, [panel]);

  const tipo = objetivo?.tagName === "INPUT" ? objetivo.getAttribute("type") : null;
  const modoDeEntrada = objetivo?.getAttribute("inputmode") ?? null;
  const esTipoNumero = (tipo ?? "").toLowerCase() === "number";
  const distribucion =
    objetivo && distribucionDelCampo(tipo, modoDeEntrada) === "numerico" && !completo
      ? "numerico"
      : "texto";
  const conDecimal = aceptaDecimal(tipo, modoDeEntrada);
  const vieneDelNumerico =
    objetivo !== null && distribucionDelCampo(tipo, modoDeEntrada) === "numerico";

  /* ── Que el campo no quede tapado ──────────────────────────────────────── */
  useLayoutEffect(() => {
    if (!objetivo || !panel) return;
    const acomodar = () => {
      quitarRelleno();
      if (!objetivo.isConnected) return;
      const alto = panel.offsetHeight;
      const ancho = panel.offsetWidth;
      const izquierda = (window.innerWidth - ancho) / 2;
      const tope = window.innerHeight - alto;
      const tapado = () => {
        const r = objetivo.getBoundingClientRect();
        const encima = r.right > izquierda && r.left < izquierda + ancho;
        return encima && r.bottom + MARGEN > tope ? r.bottom + MARGEN - tope : 0;
      };
      const subir = (cont: HTMLElement, cuanto: number) => {
        /* Nunca tanto que el campo se salga por arriba. */
        const r = objetivo.getBoundingClientRect();
        cont.scrollTop += Math.max(0, Math.min(cuanto, r.top - MARGEN));
      };
      let falta = tapado();
      if (falta > 0) {
        const conts = contenedoresConScroll(objetivo);
        for (const cont of conts) {
          if (falta <= 0) break;
          subir(cont, falta);
          falta = tapado();
        }
        /* Sin recorrido suficiente (el campo es lo último de la lista): se le
         * da al contenedor el alto del teclado como relleno y se sube. */
        const cercano = conts[0];
        if (falta > 0 && cercano) {
          relleno.current = { el: cercano, previo: cercano.style.paddingBottom };
          const base = parseFloat(getComputedStyle(cercano).paddingBottom) || 0;
          cercano.style.paddingBottom = `${base + alto}px`;
          subir(cercano, falta);
          falta = tapado();
          if (falta > 0) quitarRelleno();
        }
      }
      /* Hoja o diálogo fijo abajo, sin scroll que mover: el teclado se pasa
       * arriba si ahí no tapa el campo. */
      const r = objetivo.getBoundingClientRect();
      setLado(falta > 0 && r.top >= alto + MARGEN ? "arriba" : "abajo");
    };
    acomodar();
    /* Segunda pasada: el campo pudo llegar a media transición de escena. */
    const luego = setTimeout(acomodar, 380);
    window.addEventListener("resize", acomodar);
    return () => {
      clearTimeout(luego);
      window.removeEventListener("resize", acomodar);
    };
  }, [objetivo, panel, distribucion, quitarRelleno]);

  useEffect(() => {
    const raiz = document.documentElement;
    raiz.toggleAttribute("data-teclado-abierto", objetivo !== null);
    return () => raiz.removeAttribute("data-teclado-abierto");
  }, [objetivo]);

  if (!objetivo) return null;

  const cara = (t: string) =>
    mayus !== "no" && t.toLowerCase() !== t.toUpperCase() ? t.toUpperCase() : t;
  const conAcento = (t: string) => (acento ? acentuar(cara(t)) : cara(t));
  const filas = capa === "letras" ? LETRAS : SIMBOLOS;
  const teclaDeTexto = (t: string) => (
    <Tecla key={t} id={t}>
      {conAcento(t)}
    </Tecla>
  );

  return (
    <div
      ref={setPanel}
      className="teclado"
      role="group"
      aria-label="Teclado en pantalla"
      data-testid="teclado-en-pantalla"
      data-distribucion={distribucion}
      data-lado={lado}
      data-capa={capa}
      data-mayus={mayus}
      data-animado={reducido() ? "no" : "si"}
    >
      {distribucion === "numerico" ? (
        <div className="teclado__numerico">
          {["1", "2", "3"].map(teclaDeTexto)}
          <Tecla id="borrar" etiqueta="Borrar" clase="teclado__tecla--funcion">
            <IconoBorrar />
          </Tecla>
          {["4", "5", "6"].map(teclaDeTexto)}
          <Tecla id="cerrar" etiqueta="Cerrar teclado" clase="teclado__tecla--funcion">
            Cerrar
          </Tecla>
          {["7", "8", "9"].map(teclaDeTexto)}
          <Tecla id="enter" etiqueta="Enter" clase="teclado__tecla--enter teclado__tecla--alta">
            <IconoEnter />
          </Tecla>
          {conDecimal ? (
            teclaDeTexto(".")
          ) : esTipoNumero ? (
            <span aria-hidden="true" />
          ) : (
            <Tecla id="abc" etiqueta="Letras" clase="teclado__tecla--funcion">
              ABC
            </Tecla>
          )}
          {teclaDeTexto("0")}
          {conDecimal && !esTipoNumero ? (
            <Tecla id="abc" etiqueta="Letras" clase="teclado__tecla--funcion">
              ABC
            </Tecla>
          ) : (
            <span aria-hidden="true" />
          )}
        </div>
      ) : (
        <div className="teclado__completo">
          <div className="teclado__fila">
            {NUMEROS.map(teclaDeTexto)}
            <Tecla
              id="borrar"
              etiqueta="Borrar"
              clase="teclado__tecla--funcion teclado__tecla--ancha"
            >
              <IconoBorrar />
            </Tecla>
          </div>
          <div className="teclado__fila">{(filas[0] ?? []).map(teclaDeTexto)}</div>
          <div className="teclado__fila">{(filas[1] ?? []).map(teclaDeTexto)}</div>
          <div className="teclado__fila">
            <Tecla
              id="mayus"
              etiqueta={
                mayus === "fija"
                  ? "Mayúsculas fijas"
                  : mayus === "una"
                    ? "Mayúscula una vez"
                    : "Mayúsculas"
              }
              clase="teclado__tecla--funcion teclado__tecla--ancha"
              activa={mayus !== "no"}
            >
              <IconoMayus />
            </Tecla>
            {(filas[2] ?? []).map(teclaDeTexto)}
            {teclaDeTexto(",")}
            {teclaDeTexto(".")}
          </div>
          <div className="teclado__fila">
            <Tecla
              id={vieneDelNumerico ? "123" : "simbolos"}
              etiqueta={vieneDelNumerico ? "Números" : capa === "letras" ? "Símbolos" : "Letras"}
              clase="teclado__tecla--funcion teclado__tecla--ancha"
            >
              {vieneDelNumerico ? "123" : capa === "letras" ? "#+=" : "ABC"}
            </Tecla>
            {vieneDelNumerico && (
              <Tecla
                id="simbolos"
                etiqueta={capa === "letras" ? "Símbolos" : "Letras"}
                clase="teclado__tecla--funcion"
              >
                {capa === "letras" ? "#+=" : "ABC"}
              </Tecla>
            )}
            <Tecla
              id="acento"
              etiqueta="Acento para la siguiente vocal"
              clase="teclado__tecla--funcion"
              activa={acento}
            >
              ´
            </Tecla>
            {teclaDeTexto("@")}
            <Tecla id="espacio" etiqueta="Espacio" clase="teclado__tecla--espacio">
              espacio
            </Tecla>
            {teclaDeTexto("-")}
            {teclaDeTexto("_")}
            {teclaDeTexto("/")}
            <Tecla id="enter" etiqueta="Enter" clase="teclado__tecla--enter teclado__tecla--doble">
              <IconoEnter />
              <span>Enter</span>
            </Tecla>
            <Tecla
              id="cerrar"
              etiqueta="Cerrar teclado"
              clase="teclado__tecla--funcion teclado__tecla--ancha"
            >
              Cerrar
            </Tecla>
          </div>
        </div>
      )}
    </div>
  );
}
