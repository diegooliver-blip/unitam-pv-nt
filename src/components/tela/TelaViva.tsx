import { useEffect, useRef } from "react";
import { dibujarAguja, dibujarBoton, leerPaleta, prefiereQuieto, type Paleta } from "./dibujo";

/* TelaViva · el fondo vivo de «El pedido se cose».
 *
 * La trama es CSS (dos rayados finísimos en `.tela-viva`): no cuesta un solo
 * cuadro. El canvas solo pinta lo que se mueve: hilos que se cosen solos en
 * puntada corrida (azure y navy), y botones de camisa y agujas que flotan
 * con profundidad y se corren un poco hacia el puntero (o la inclinación de
 * la tablet).
 *
 * Presupuesto de tablet: DPR ≤ 2, densidad por área, pausa con la pestaña
 * oculta, sin blur. Si el cuadro promedio pasa de 22 ms, se quita la mitad de
 * lo que flota. Con movimiento reducido pinta un solo cuadro quieto.
 * Todo vive en useEffect: en el SSR solo sale el <div> vacío. */

type Hilo = {
  pts: Float32Array; // x,y intercalados, muestreados de una curva
  color: "azure" | "navy";
  progreso: number; // 0..1 de lo cosido
  vel: number; // por segundo
  vida: number; // segundos que se queda cosido antes de desvanecer
  alfa: number;
};

type Flotante = {
  tipo: "boton" | "aguja";
  x: number;
  y: number;
  z: number; // 0.35 (lejos) .. 1 (cerca)
  tam: number;
  giro: number;
  vgiro: number;
  fase: number;
  vx: number;
  vy: number;
  color: "azure" | "navy";
};

const MUESTRAS = 90;

const en = (a: Float32Array, i: number) => a[i] ?? 0;

function azar(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function nuevoHilo(w: number, h: number): Hilo {
  // Curva cúbica lenta que cruza una buena parte de la pantalla.
  const x0 = azar(-0.1, 0.5) * w;
  const y0 = azar(0.15, 0.95) * h;
  const x3 = x0 + azar(0.45, 0.9) * w;
  const y3 = y0 + azar(-0.35, 0.35) * h;
  const x1 = x0 + azar(0.1, 0.4) * w;
  const y1 = y0 + azar(-0.3, 0.3) * h;
  const x2 = x3 - azar(0.1, 0.4) * w;
  const y2 = y3 + azar(-0.3, 0.3) * h;
  const pts = new Float32Array(MUESTRAS * 2);
  for (let i = 0; i < MUESTRAS; i++) {
    const t = i / (MUESTRAS - 1);
    const u = 1 - t;
    pts[i * 2] = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
    pts[i * 2 + 1] = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
  }
  return {
    pts,
    color: Math.random() < 0.6 ? "azure" : "navy",
    progreso: 0,
    vel: azar(0.05, 0.09),
    vida: azar(3, 6),
    alfa: 1,
  };
}

function nuevoFlotante(w: number, h: number): Flotante {
  const z = azar(0.35, 1);
  const tipo = Math.random() < 0.62 ? "boton" : "aguja";
  return {
    tipo,
    x: Math.random() * w,
    y: Math.random() * h,
    z,
    tam: tipo === "boton" ? azar(7, 15) * (0.6 + z) : azar(34, 58) * (0.6 + z),
    giro: Math.random() * Math.PI * 2,
    vgiro: azar(-0.12, 0.12),
    fase: Math.random() * Math.PI * 2,
    vx: azar(-5, 5) * z,
    vy: azar(-7, -2) * z,
    color: Math.random() < 0.5 ? "azure" : "navy",
  };
}

/* La columna de lectura (x 20–80 %, y 25–85 %) es de la pregunta y las
 * burbujas: ahí lo que flota casi desaparece. Rampa suave de 6 % en el borde
 * para que una aguja se desvanezca al entrar, no que parpadee. */
const COLUMNA = { x0: 0.2, x1: 0.8, y0: 0.25, y1: 0.85, rampa: 0.06, piso: 0.08 };
function reserva(x: number, y: number, w: number, h: number): number {
  const nx = x / w;
  const ny = y / h;
  const r = COLUMNA.rampa;
  const dx = Math.min(nx - COLUMNA.x0, COLUMNA.x1 - nx);
  const dy = Math.min(ny - COLUMNA.y0, COLUMNA.y1 - ny);
  const dentro = Math.min(dx, dy); // > 0 dentro de la columna
  if (dentro <= -r) return 1;
  if (dentro >= 0) return COLUMNA.piso;
  const k = -dentro / r; // 0 en el borde, 1 a una rampa de distancia
  return COLUMNA.piso + (1 - COLUMNA.piso) * k;
}

/* FLUIDEZ (2026-11-30, Diego: «que se sienta muy smooth»): el fondo se pinta
 * UNA vez y se queda quieto. Animado costaba ~5 % de CPU en reposo en un iPad y
 * le quitaba cuadros a los arrastres y menús. `true` lo regresa. */
const FONDO_ANIMADO = false;

export function TelaViva({ intensidad = 1 }: { intensidad?: number }) {
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = lienzo.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    let paleta: Paleta = leerPaleta();
    const quieto = !FONDO_ANIMADO || prefiereQuieto();
    let w = 0;
    let h = 0;
    let hilos: Hilo[] = [];
    let flotan: Flotante[] = [];
    let raf = 0;
    let ultimo = 0;
    let t = 0;
    let promedio = 16;
    let recortado = false;
    // Puntero normalizado -1..1, con seguimiento suave.
    const meta = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };

    function medir() {
      /* 1.5 basta para hilos y botones tenues y es ~45 % menos píxeles que 2
       * en la tablet (rendimiento, 2026-11-27). */
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      cv!.width = Math.round(w * dpr);
      cv!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const area = (w * h) / 1e5; // ~ 9.7 en una tablet de 1180×820
      const nHilos = Math.max(2, Math.min(6, Math.round(area * 0.4 * intensidad)));
      const nFlot = Math.max(6, Math.min(22, Math.round(area * 1.6 * intensidad)));
      hilos = Array.from({ length: nHilos }, () => {
        const hh = nuevoHilo(w, h);
        hh.progreso = quieto ? 1 : Math.random() * 0.8;
        return hh;
      });
      flotan = Array.from({ length: nFlot }, () => nuevoFlotante(w, h));
      flotan.sort((a, b) => a.z - b.z);
      recortado = false;
    }

    function pintarHilo(hh: Hilo) {
      const n = Math.max(2, Math.floor(hh.progreso * (MUESTRAS - 1)) + 1);
      const c = hh.color === "azure" ? paleta.azure : paleta.navy;
      const alfa = (hh.color === "azure" ? 0.34 : 0.2) * hh.alfa;
      ctx!.strokeStyle = c;
      ctx!.lineWidth = 1.6;
      ctx!.setLineDash([9, 7]);
      ctx!.lineCap = "round";
      ctx!.beginPath();
      ctx!.moveTo(en(hh.pts, 0), en(hh.pts, 1));
      for (let i = 1; i < n; i++) ctx!.lineTo(en(hh.pts, i * 2), en(hh.pts, i * 2 + 1));
      // Dos pasadas recortadas: fuera de la columna de lectura con su alfa,
      // dentro casi transparente (la pregunta se lee sin hilos encima).
      const cx = w * COLUMNA.x0;
      const cy = h * COLUMNA.y0;
      const cw = w * (COLUMNA.x1 - COLUMNA.x0);
      const ch = h * (COLUMNA.y1 - COLUMNA.y0);
      ctx!.save();
      const fuera = new Path2D();
      fuera.rect(0, 0, w, h);
      fuera.rect(cx, cy, cw, ch);
      ctx!.clip(fuera, "evenodd");
      ctx!.globalAlpha = alfa;
      ctx!.stroke();
      ctx!.restore();
      ctx!.save();
      ctx!.beginPath();
      ctx!.rect(cx, cy, cw, ch);
      ctx!.clip();
      ctx!.beginPath();
      ctx!.moveTo(en(hh.pts, 0), en(hh.pts, 1));
      for (let i = 1; i < n; i++) ctx!.lineTo(en(hh.pts, i * 2), en(hh.pts, i * 2 + 1));
      ctx!.globalAlpha = alfa * 0.18;
      ctx!.stroke();
      ctx!.restore();
      ctx!.setLineDash([]);
      // La aguja que va cosiendo en la punta del hilo.
      if (hh.progreso < 1 && n >= 2) {
        const i = n - 1;
        const x = en(hh.pts, i * 2);
        const y = en(hh.pts, i * 2 + 1);
        const a = Math.atan2(y - en(hh.pts, (i - 1) * 2 + 1), x - en(hh.pts, (i - 1) * 2));
        ctx!.save();
        ctx!.translate(x, y);
        ctx!.rotate(a);
        ctx!.globalAlpha = 0.5 * hh.alfa * reserva(x, y, w, h);
        ctx!.translate(14, 0);
        dibujarAguja(ctx!, 30, paleta.navy, paleta.papel);
        ctx!.restore();
      }
    }

    function cuadro(ahora: number) {
      /* Todo aquí se mueve lento: a ~30 cuadros se ve igual y cuesta la mitad.
       * Mientras se arrastra algo (dedo o botón abajo) el fondo espera, para
       * que el arrastre tenga el procesador entero (2026-11-27). */
      if (!quieto && (presionado || (ultimo && ahora - ultimo < 30))) {
        raf = requestAnimationFrame(cuadro);
        return;
      }
      const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 0.016;
      ultimo = ahora;
      t += dt;
      promedio = promedio * 0.95 + dt * 1000 * 0.05;
      if (!recortado && t > 3 && promedio > 22) {
        flotan = flotan.filter((_, i) => i % 2 === 0);
        recortado = true;
      }
      pos.x += (meta.x - pos.x) * Math.min(1, dt * 2.5);
      pos.y += (meta.y - pos.y) * Math.min(1, dt * 2.5);
      const respira = 0.88 + Math.sin(t * 0.45) * 0.12;

      ctx!.clearRect(0, 0, w, h);

      for (let k = 0; k < hilos.length; k++) {
        const hh = hilos[k]!;
        if (!quieto) {
          if (hh.progreso < 1) hh.progreso = Math.min(1, hh.progreso + hh.vel * dt);
          else if (hh.vida > 0) hh.vida -= dt;
          else hh.alfa -= dt * 0.35;
          if (hh.alfa <= 0) hilos[k] = nuevoHilo(w, h);
        }
        pintarHilo(hilos[k]!);
      }

      for (const f of flotan) {
        if (!quieto) {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.giro += f.vgiro * dt;
          const m = 60;
          if (f.y < -m) f.y = h + m;
          if (f.x < -m) f.x = w + m;
          if (f.x > w + m) f.x = -m;
        }
        const px = f.x - pos.x * 26 * f.z + Math.sin(t * 0.6 + f.fase) * 6 * f.z;
        const py = f.y - pos.y * 18 * f.z + Math.cos(t * 0.5 + f.fase) * 5 * f.z;
        ctx!.save();
        ctx!.translate(px, py);
        ctx!.rotate(f.giro + Math.sin(t * 0.4 + f.fase) * 0.15);
        ctx!.globalAlpha = (0.1 + f.z * 0.26) * respira * reserva(px, py, w, h);
        const c = f.color === "azure" ? paleta.azure : paleta.navy;
        if (f.tipo === "boton") dibujarBoton(ctx!, f.tam, c, paleta.papel);
        else dibujarAguja(ctx!, f.tam, c, paleta.papel);
        ctx!.restore();
      }
      ctx!.globalAlpha = 1;

      if (!quieto) raf = requestAnimationFrame(cuadro);
    }

    function arrancar() {
      cancelAnimationFrame(raf);
      ultimo = 0;
      raf = requestAnimationFrame(cuadro);
    }

    let presionado = false;
    const alBajar = () => {
      presionado = true;
    };
    const alSubir = () => {
      presionado = false;
    };
    function alPuntero(e: PointerEvent) {
      meta.x = (e.clientX / w) * 2 - 1;
      meta.y = (e.clientY / h) * 2 - 1;
    }
    function alInclinar(e: DeviceOrientationEvent) {
      if (e.gamma == null || e.beta == null) return;
      meta.x = Math.max(-1, Math.min(1, e.gamma / 30));
      meta.y = Math.max(-1, Math.min(1, (e.beta - 40) / 30));
    }
    function alVisibilidad() {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!quieto) arrancar();
    }
    let espera = 0;
    function alRedimensionar() {
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        medir();
        if (quieto) cuadro(performance.now());
      }, 150);
    }
    function alTema() {
      paleta = leerPaleta();
    }

    medir();
    if (quieto) cuadro(performance.now());
    else {
      arrancar();
      window.addEventListener("pointermove", alPuntero, { passive: true });
      window.addEventListener("pointerdown", alBajar, { passive: true, capture: true });
      window.addEventListener("pointerup", alSubir, { passive: true, capture: true });
      window.addEventListener("pointercancel", alSubir, { passive: true, capture: true });
      window.addEventListener("deviceorientation", alInclinar, { passive: true });
      document.addEventListener("visibilitychange", alVisibilidad);
    }
    window.addEventListener("resize", alRedimensionar);
    const mo = new MutationObserver(alTema);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(espera);
      window.removeEventListener("pointermove", alPuntero);
      window.removeEventListener("pointerdown", alBajar, true);
      window.removeEventListener("pointerup", alSubir, true);
      window.removeEventListener("pointercancel", alSubir, true);
      window.removeEventListener("deviceorientation", alInclinar);
      document.removeEventListener("visibilitychange", alVisibilidad);
      window.removeEventListener("resize", alRedimensionar);
      mo.disconnect();
    };
  }, [intensidad]);

  return (
    <div className="tela-viva" aria-hidden="true">
      {/* El clima de cada paso: cuatro lavados quietos que el armazón enciende
       * por opacidad (`data-clima`, src/styles-acabado.css). */}
      {/* Luz de aparador (alta costura, ola 2): tres pozos de luz que derivan
       * muy lento y una viñeta navy en las orillas. Gradientes quietos que
       * sólo se mueven por transform (src/styles-alta-costura.css). */}
      <span className="tela-luz" data-pozo="1" />
      <span className="tela-luz" data-pozo="2" />
      <span className="tela-luz" data-pozo="3" />
      <span className="tela-vineta" />
      <span className="tela-clima" data-tono="cliente" />
      <span className="tela-clima" data-tono="prendas" />
      <span className="tela-clima" data-tono="bordado" />
      <span className="tela-clima" data-tono="cierre" />
      <canvas ref={lienzo} />
    </div>
  );
}
