/* EL BANCO DEL CAMINO AUTOMÁTICO · para verlo en un navegador de verdad.
 *
 * Igual que `portal/Demostracion.tsx`: NINGUNA RUTA LO IMPORTA. Playwright lo
 * empaqueta al vuelo con esbuild y lo monta encima del sitio construido, con
 * sus tokens y su CSS reales (`e2e/v36-portal-automatico.spec.ts`).
 *
 * LO QUE SE ENSEÑA ES REAL. La foto de prueba (`evals/logos-de-prueba/
 * fotos-malas/salida/`, sintética) pasa por `prepararLogotipo` de verdad; lo
 * único simulado es el RITMO con que llegan las etapas, para poder ver las dos
 * maneras en que llegan en la app: una por una («en-vivo») o todas juntas
 * («de-golpe»). La vista con puntada sale de `texturaDePuntada`. Los hilos
 * son los colores leídos del logotipo, SIN catálogo, y la pantalla lo dice. */

import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { prepararLogotipo, type LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import { texturaDePuntada } from "@/lib/bordado-render";
import { EstacionDeBordado } from "./EstacionDeBordado";
import { ResultadoDelLogotipo, type PropsResultadoDelLogotipo } from "./ResultadoDelLogotipo";
import { ORDEN_DE_ETAPAS, type EtapaAutomatica, type EstadoDeEtapa } from "./tipos";

export type OpcionesDelBanco = {
  foto: string;
  ritmo?: "en-vivo" | "de-golpe";
  /** Cada cuánto llega la siguiente etapa en «en-vivo». */
  cadaMs?: number;
  /** Para enseñar la tarjeta de «sin-vector» con una foto que sí traza. Se
   *  declara en pantalla. */
  forzarSinVector?: boolean;
};

type Registro = {
  fase: "trabajando" | "estacion-terminada" | "resultado";
  msPipeline?: number;
  tTerminado?: number;
  tListo?: number;
  estado?: string;
  error?: string;
};

const registro = (): Registro =>
  ((window as unknown as { BANCO_AUTOMATICO: Registro }).BANCO_AUTOMATICO ??= {
    fase: "trabajando",
  });

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error("no cargó la imagen"));
    i.src = src;
  });
}

async function vistaConPuntada(src: string): Promise<string> {
  const i = await cargar(src);
  const c = document.createElement("canvas");
  c.width = i.naturalWidth;
  c.height = i.naturalHeight;
  const cx = c.getContext("2d")!;
  cx.drawImage(i, 0, 0);
  const d = cx.getImageData(0, 0, c.width, c.height);
  const t = texturaDePuntada(d, { puntada: Math.max(4, Math.round(c.width / 120)) });
  cx.putImageData(new ImageData(new Uint8ClampedArray(t), c.width, c.height), 0, 0);
  return c.toDataURL("image/png");
}

const hex = (n: number) => n.toString(16).padStart(2, "0");

/** De `LogotipoPreparado` a las etapas que enseña la estación. */
async function etapasDe(r: LogotipoPreparado, foto: string): Promise<EtapaAutomatica[]> {
  const img = await cargar(foto);
  const c = r.preAnalisis.diagnostico.logo.caja;
  const mapa = (e: string): EstadoDeEtapa =>
    e === "no-corrio" ? "pendiente" : (e as EstadoDeEtapa);
  const puntada = r.imagenes.final ? await vistaConPuntada(r.imagenes.final) : undefined;
  const salida: EtapaAutomatica[] = r.etapas.map((e) => {
    const base: EtapaAutomatica = { id: e.id, estado: mapa(e.estado), que: e.que };
    if (e.id === "identificar" && c)
      base.caja = {
        x: c.x / img.naturalWidth,
        y: c.y / img.naturalHeight,
        w: c.ancho / img.naturalWidth,
        h: c.alto / img.naturalHeight,
      };
    if (e.id === "recortar") base.imagen = r.imagenes.recorte;
    if ((e.id === "quitar-fondo" || e.id === "centrar") && r.imagenes.final)
      base.imagen = r.imagenes.final;
    if (e.id === "vectorizar" && r.vectorOfrecible && r.svgUrl) base.imagen = r.svgUrl;
    return base;
  });
  salida.push({
    id: "bordar",
    estado: puntada ? "hecha" : "pendiente",
    que: puntada ? "Vista simulada de la puntada sobre el logotipo sin fondo." : "",
    ...(puntada ? { imagen: puntada } : {}),
  });
  return salida;
}

function Banco({ foto, ritmo = "en-vivo", cadaMs = 700, forzarSinVector }: OpcionesDelBanco) {
  const vacias = ORDEN_DE_ETAPAS.map((id, i): EtapaAutomatica => ({
    id,
    estado: i === 0 ? "empieza" : "pendiente",
    que: "",
  }));
  const [etapas, setEtapas] = useState<EtapaAutomatica[]>(vacias);
  const [terminado, setTerminado] = useState(false);
  const [resultado, setResultado] = useState<PropsResultadoDelLogotipo | null>(null);
  const [verResultado, setVerResultado] = useState(false);
  const arrancado = useRef(false);

  useEffect(() => {
    if (arrancado.current) return;
    arrancado.current = true;
    const reg = registro();
    (async () => {
      const t0 = performance.now();
      const r = await prepararLogotipo(foto);
      const finales = await etapasDe(r, foto);
      reg.msPipeline = Math.round(performance.now() - t0);
      const paleta = r.compilado?.trazo.paleta ?? [];
      const sinVector = forzarSinVector || r.estado === "sin-vector" || !r.vectorOfrecible;
      setResultado({
        recibida: foto,
        recortada: r.imagenes.final,
        recorte: r.imagenes.recorte,
        conPuntada: finales.find((e) => e.id === "bordar")?.imagen ?? null,
        vectorUrl: sinVector || !r.vectorOfrecible ? null : r.svgUrl,
        veredictoDelVector: r.fidelidad?.veredicto ?? null,
        etapas: finales,
        ...(r.anchoMm && r.altoMm
          ? { medidaCm: { ancho: r.anchoMm / 10, alto: r.altoMm / 10 } }
          : {}),
        hilos: paleta.map((p, i) => ({
          nombre: `Color ${i + 1} · #${hex(p.r)}${hex(p.g)}${hex(p.b)}`
            .toUpperCase()
            .replace("COLOR", "Color"),
          clave: "Sin clave",
          hex: `#${hex(p.r)}${hex(p.g)}${hex(p.b)}`,
        })),
        avisoHilos: "Colores leídos del logotipo: falta asignarles hilo del catálogo",
        confianza: {
          porcentaje: r.preAnalisis.confianza * 100,
          veredicto: r.preAnalisis.veredicto,
        },
        estado:
          r.estado === "volver-a-tomar" ? "volver-a-tomar" : sinVector ? "sin-vector" : "listo",
        volverATomar: r.volverATomar,
        onCorregir: () => {},
        onOtraFoto: () => {},
      });
      reg.estado = r.estado;
      if (ritmo === "de-golpe") {
        setEtapas(finales);
        setTerminado(true);
        reg.tTerminado = performance.now();
        return;
      }
      for (let i = 0; i < finales.length; i += 1) {
        await new Promise((ok) => setTimeout(ok, cadaMs));
        setEtapas(
          finales.map((e, k) =>
            k <= i
              ? e
              : k === i + 1
                ? { ...e, estado: "empieza", que: "" }
                : { ...e, estado: "pendiente", que: "" },
          ),
        );
      }
      setTerminado(true);
      reg.tTerminado = performance.now();
    })().catch((e: unknown) => {
      reg.error = e instanceof Error ? e.message : String(e);
    });
  }, [foto, ritmo, cadaMs, forzarSinVector]);

  const alListo = () => {
    const reg = registro();
    reg.tListo ??= performance.now();
    reg.fase = "estacion-terminada";
  };

  if (verResultado && resultado) {
    registro().fase = "resultado";
    return (
      <>
        {forzarSinVector && (
          <p style={{ fontSize: 13, color: "var(--muted-foreground)", margin: "0 0 12px" }}>
            Banco: «sin vector» forzado para enseñar la tarjeta.
          </p>
        )}
        <ResultadoDelLogotipo {...resultado} />
      </>
    );
  }
  return (
    <>
      <EstacionDeBordado
        foto={foto}
        etapas={etapas}
        terminado={terminado}
        onSaltar={() => setVerResultado(true)}
        onListo={alListo}
      />
      <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
        <button
          type="button"
          data-testid="banco-ver-resultado"
          disabled={!resultado || !terminado}
          onClick={() => setVerResultado(true)}
          style={{ minHeight: 44, padding: "0 20px", fontSize: 14 }}
        >
          Banco: ver el resultado
        </button>
      </div>
    </>
  );
}

let raiz: Root | null = null;

/** Monta el banco encima del sitio real, escondiendo la aplicación de abajo. */
export function montar(opciones: OpcionesDelBanco): void {
  document.getElementById("banco-automatico")?.remove();
  for (const hijo of Array.from(document.body.children))
    (hijo as HTMLElement).style.display = "none";
  (window as unknown as { BANCO_AUTOMATICO: Registro }).BANCO_AUTOMATICO = { fase: "trabajando" };
  const caja = document.createElement("div");
  caja.id = "banco-automatico";
  caja.style.cssText = "background:var(--background);padding:24px;min-height:100vh";
  document.body.appendChild(caja);
  raiz?.unmount();
  raiz = createRoot(caja);
  raiz.render(<Banco {...opciones} />);
}
