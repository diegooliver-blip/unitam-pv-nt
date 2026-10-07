import { useEffect, useMemo, useState } from "react";
import { texturaDePuntada } from "@/lib/bordado-render";
import { escalaDelBordadoEnPx } from "@/lib/bordado-en-prenda";
import { CONFIANZA_MINIMA } from "@/lib/logo-compilador";
import { PASOS_GENERANDO, useTextoRotando } from "@/lib/motion";
import { Aviso } from "@/components/ficha/Aviso";
import type { ImagenLista } from "@/lib/logo-imagen";

/* Bordado en la prenda · el último eslabón de la cadena.
 *
 * El dueño del producto lo dijo así: "de ahí en adelante a esa imagen del
 * logo recortado por los puntos delimitados, será la imagen que se aplicará
 * el estilo de bordado y se generará la previsualización en la prenda". Este
 * componente hace exactamente esos dos pasos, y nada más:
 *
 *  1. Le aplica la textura de puntada al arte YA recortado y confirmado
 *     (`texturaDePuntada` de `bordado-render.ts`) — release build para poder
 *     firmar viendo bordado, no un recorte plano.
 *  2. Lo pone sobre la foto de la prenda al tamaño que de verdad va a
 *     quedar (`escalaDelBordadoEnPx` de `bordado-en-prenda.ts`).
 *
 * ES UNA VISTA PARA FIRMAR, NO EL ARTE QUE VIAJA AL ERP. Ver la cabecera de
 * `bordado-render.ts`: la textura se pinta aquí, encima del recorte, y esa
 * distinción se dice en pantalla, no se calla.
 *
 * PLACEHOLDER HONESTO, SIEMPRE. Si la confianza del trazo es baja, si el
 * recorte trae dudas, si la foto de la prenda es genérica, o si falta el
 * dato real para escalar de verdad (hoy CASI SIEMPRE falta: ver el hueco §8
 * de `datos-reales/MASTER-DATOS-REALES.md`), este componente lo DICE en vez
 * de mostrar una previsualización bonita de un ajuste dudoso. Alguien va a
 * firmar sobre esto.
 *
 * LOS 6 TAPS INTOCABLES. Este componente solo PREVISUALIZA: no marca nada
 * como aceptado, no avanza el flujo, no oculta ningún aviso detrás de un
 * clic implícito. El toque de "firmar" sigue siendo aparte, de quien
 * conecte este componente.
 */

export type PropsBordadoEnLaPrenda = {
  /** El arte YA recortado y confirmado — `Resultado.lista` de
   *  `logo-imagen.ts`. PNG con alfa, fondo transparente, margen cero.
   *  `null` cuando todavía no hay un recorte que mostrar. */
  arte: ImagenLista | null;
  /** El ancho real del bordado, en centímetros — `Resultado.anchoCm`.
   *  `null` cuando no se pudo medir. */
  anchoLogoCm: number | null;
  /** El aro donde se montó — `Resultado.aro`. Solo se enseña como parte de
   *  la ficha técnica; no participa en la escala. */
  aro: number | null;
  /** Qué tan seguro está el trazo — `Resultado.confianza`, contra
   *  `CONFIANZA_MINIMA` de `logo-compilador.ts`. */
  confianza: number;
  /** Lo que quedó sin resolver del recorte — `Resultado.dudas`. */
  dudas: { id: string; que: string }[];
  /** La foto real de la prenda, con la misma forma que entrega `fotoDe()`
   *  en `fotos.ts`. `null` cuando el modelo no tiene foto. */
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  /** Qué vista mostrar (Frente, Espalda…). Si la foto no trae esa vista,
   *  cae a `foto.principal`. */
  vista?: string;
  /** Si la foto que se está mostrando es GENÉRICA —no es la prenda real que
   *  se va a bordar—. Lo decide quien conecta este componente, contra su
   *  propio catálogo: aquí no hay forma de saberlo por cuenta propia. */
  fotoEsGenerica: boolean;
  /** Dónde va el centro del bordado, en porcentaje sobre la foto (0–100).
   *  Ya resuelto por quien conecta (misma idea que `encuadreEnVista` de
   *  `bordado.ts`, que este módulo no importa para no acoplarse a
   *  `Paso3Bordado`). */
  posicion: { xPct: number; yPct: number };
  /** El ancho real de la prenda TENDIDA, en centímetros. HUECO DECLARADO:
   *  ver `bordado-en-prenda.ts` y el §8 de `MASTER-DATOS-REALES.md`. Hoy
   *  casi siempre llega `null`. */
  anchoPrendaCm: number | null;
  /** Si se está componiendo el bordado (el mismo estado que ya usa
   *  `Paso3Bordado` para el botón "GENERAR MI BORDADO"). Mientras es `true`
   *  se ve el `skeleton` con el texto rotando, no el resultado. */
  generando: boolean;
  /** `true` cuando `arte.png` ya es la imagen elegida con el circulito
   *  (Diego, 2026-10-07): se enseña tal cual, sin pintarle puntada encima. */
  sinTextura?: boolean;
};

export function BordadoEnLaPrenda({
  arte,
  anchoLogoCm,
  aro,
  confianza,
  dudas,
  foto,
  vista = "Frente",
  fotoEsGenerica,
  posicion,
  anchoPrendaCm,
  generando,
  sinTextura = false,
}: PropsBordadoEnLaPrenda) {
  /* ── 1. Aplicar la textura de puntada al recorte ya confirmado ──────────
   *
   * Pasa por un canvas porque `texturaDePuntada` es un módulo puro que
   * trabaja sobre bytes ya leídos (`ImageData`), igual que `mascara.ts`: el
   * puente DOM vive aquí, no en el módulo. Se recalcula solo cuando cambia
   * el PNG de entrada. */
  const [conTextura, setConTextura] = useState<{ src: string } | null>(null);
  const [fallaTextura, setFallaTextura] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setConTextura(null);
    setFallaTextura(false);
    if (!arte || sinTextura) return;

    const img = new Image();
    img.onload = () => {
      if (cancelado) return;
      try {
        const lienzo = document.createElement("canvas");
        lienzo.width = arte.ancho;
        lienzo.height = arte.alto;
        const ctx = lienzo.getContext("2d");
        if (!ctx) throw new Error("sin contexto 2d");
        ctx.drawImage(img, 0, 0, arte.ancho, arte.alto);
        const datos = ctx.getImageData(0, 0, arte.ancho, arte.alto);
        const salida = texturaDePuntada(datos);
        /* Se escribe DENTRO del mismo `ImageData` que ya devolvió el canvas
         * —en vez de construir uno nuevo— porque el tipo exacto de
         * `Uint8ClampedArray` que exige `ImageData` en el DOM no es el mismo
         * que el que produce un módulo puro fuera de él; `.set()` copia los
         * bytes sin pelearse con esa diferencia de tipos. */
        datos.data.set(salida);
        ctx.putImageData(datos, 0, 0);
        if (!cancelado) setConTextura({ src: lienzo.toDataURL("image/png") });
      } catch {
        if (!cancelado) setFallaTextura(true);
      }
    };
    img.onerror = () => {
      if (!cancelado) setFallaTextura(true);
    };
    img.src = arte.png;

    return () => {
      cancelado = true;
    };
  }, [arte, sinTextura]);

  /* Sin textura calculada todavía, se cae al arte plano —mejor mostrar el
   * recorte tal cual, avisando, que no mostrar nada. */
  const srcDelBordado = conTextura?.src ?? arte?.png ?? null;

  /* ── 2. Medir la foto real y calcular la escala ──────────────────────── */
  const [anchoFotoPx, setAnchoFotoPx] = useState<number | null>(null);
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const srcFoto = foto ? (propia ?? foto.principal) : null;

  useEffect(() => {
    setAnchoFotoPx(null);
  }, [srcFoto]);

  const escala = useMemo(
    () => escalaDelBordadoEnPx({ anchoLogoCm, anchoPrendaCm, anchoFotoPx: anchoFotoPx ?? 0 }),
    [anchoLogoCm, anchoPrendaCm, anchoFotoPx],
  );

  /* ── 3. Qué tan lista está la vista ──────────────────────────────────── */
  const componiendo = generando || (arte !== null && srcDelBordado === null && !fallaTextura);
  const textoComponiendo = useTextoRotando(componiendo, PASOS_GENERANDO);
  /* La medida se escribe fija, sin contar desde cero: una cifra que corre
   * afirma medidas que no son. Sin medida, se dice. */
  const medidaDelBordado =
    anchoLogoCm != null ? `${anchoLogoCm.toFixed(1)} cm` : "medida sin determinar";

  const dudoso = confianza < CONFIANZA_MINIMA;
  /* Solo se declara "sin escala real" cuando ya se intentó medir la foto:
   * mientras `anchoFotoPx` todavía es `null` es que la foto no ha cargado,
   * no que falte el dato. */
  const sinEscalaReal = anchoFotoPx !== null && !escala.ok;

  /* SIN PRENDA NO SE DIBUJA UNA PRENDA VACIA.
   *
   * Cuando no hay foto -la ruta suelta del compilador, donde se prueban
   * logotipos reales sin levantar un pedido- pintar el recuadro 3:4 de una
   * prenda y dejarlo hueco es peor que no pintar nada: parece que algo fallo.
   * Lo que si tiene sentido enseñar ahi es el bordado SOLO, sobre el damero de
   * transparencia, porque el estilo de puntada ya se le aplico y es lo que la
   * persona quiere ver. Se dice que falta la prenda, no se finge que esta. */
  if (!srcFoto) {
    return (
      <div className="w-full">
        <div
          className="grid min-h-40 place-items-center rounded-xl border border-border p-4"
          style={{
            backgroundImage: "repeating-conic-gradient(var(--muted) 0% 25%, var(--card) 0% 50%)",
            backgroundSize: "16px 16px",
          }}
        >
          {componiendo ? (
            <span className="skeleton block aspect-square w-32 rounded" />
          ) : srcDelBordado ? (
            <img
              src={srcDelBordado}
              alt="El logotipo con textura de bordado"
              data-testid="bordado-sin-prenda"
              data-textura={conTextura ? "si" : "no"}
              className="reveal-y max-h-48 w-auto object-contain"
            />
          ) : null}
        </div>
        {componiendo && (
          <p role="status" className="mt-2 text-center text-xs font-semibold text-muted-foreground">
            {textoComponiendo}
          </p>
        )}
        {!componiendo && arte && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Bordado de {medidaDelBordado}
            {aro !== null ? ` · aro ${aro}` : ""} — vista para firmar, con textura de puntada; el
            archivo que va al ERP es otro.
          </p>
        )}
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Todavía no hay prenda elegida, así que se ve el bordado solo. Sobre la prenda se arma en
          el paso del pedido, donde ya hay modelo y talla.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-secondary">
        {srcFoto ? (
          <img
            src={srcFoto}
            alt=""
            className="absolute inset-0 size-full object-cover"
            onLoad={(e) => setAnchoFotoPx(e.currentTarget.naturalWidth)}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center px-4 text-center">
            <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
          </div>
        )}

        {/* El bordado, a escala real, solo cuando SÍ hay dato para escalarlo. */}
        {srcFoto && arte && escala.ok && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${posicion.xPct}%`,
              top: `${posicion.yPct}%`,
              width: `${escala.anchoPct}%`,
            }}
          >
            {componiendo ? (
              <span className="skeleton block aspect-square w-full rounded" />
            ) : srcDelBordado ? (
              <img src={srcDelBordado} alt="" className="reveal-y block w-full" />
            ) : null}
          </div>
        )}
      </div>

      {componiendo && (
        <p role="status" className="mt-2 text-center text-xs font-semibold text-muted-foreground">
          {textoComponiendo}
        </p>
      )}

      {!componiendo && arte && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Bordado de {medidaDelBordado}
          {aro !== null ? ` · aro ${aro}` : ""} — vista para firmar, con textura de puntada; el
          archivo que va al ERP es otro.
        </p>
      )}

      {/* ── Placeholder honesto: lo que este ajuste NO puede sostener ──── */}
      <div className="mt-2 flex flex-col gap-2">
        {!arte && (
          <Aviso tono="nota">Todavía no hay un arte recortado y confirmado para bordar.</Aviso>
        )}
        {arte && dudoso && (
          <Aviso tono="aviso">
            La confianza del trazo es baja ({Math.round(confianza * 100)} %): revisa el recorte
            antes de que alguien firme sobre esta vista.
          </Aviso>
        )}
        {arte && dudas.length > 0 && (
          <Aviso tono="aviso">
            El ajuste quedó con {dudas.length} duda{dudas.length === 1 ? "" : "s"} sin resolver:{" "}
            {dudas.map((d) => d.que).join(" · ")}
          </Aviso>
        )}
        {fotoEsGenerica && (
          <Aviso tono="aviso">
            Esta es una foto genérica, no la prenda real que se va a bordar: la posición se ve
            aproximada.
          </Aviso>
        )}
        {arte && sinEscalaReal && !escala.ok && <Aviso tono="aviso">{escala.motivo}</Aviso>}
      </div>
    </div>
  );
}
