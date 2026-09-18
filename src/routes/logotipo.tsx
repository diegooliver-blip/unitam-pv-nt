import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, QrCode, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
import { consultarLogo, nuevaSesion } from "@/lib/relay-logo";
import { EstudioLogo } from "@/components/erp/EstudioLogo";
import { EnvioAlSistema } from "@/components/erp/EnvioAlSistema";
import { MapaDeHilos } from "@/components/erp/MapaDeHilos";
import { CorteEnElAro } from "@/components/erp/CorteEnElAro";
import { BordadoEnLaPrenda } from "@/components/erp/BordadoEnLaPrenda";
import type { EncuadreConfirmado } from "@/lib/corte-en-el-aro";
import { FichaDelLogotipo } from "@/components/erp/FichaDelLogotipo";
import { AjusteDelLogotipo } from "@/components/erp/AjusteDelLogotipo";
import type { AjusteDeLogotipo } from "@/lib/ajuste-logo";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { Resultado } from "@/lib/logo-imagen";

/* /logotipo · el compilador de logotipos, de punta a punta.
 *
 * EL CAMINO COMPLETO: el cliente escanea el código desde su celular y sube el
 * logotipo como lo tenga. Aparece aquí solo. Quien atiende escribe lo que haya
 * que hacerle, pica AJUSTAR LOGOTIPO, revisa, y listo.
 *
 * QUÉ REEMPLAZA. Hoy, cuando llega un logotipo nuevo: se pide por WhatsApp, se
 * toma captura de pantalla, se abre Paint, se pega, se recorta al contorno, se
 * guarda respaldo, se convierte a JPG, se entra a Solicitud de logotipos, se
 * sube, se elige técnica, se abre el Manual de medidas, se ajusta dentro del
 * círculo, se marcan los puntos a mano, se recorta, se define la medida y se
 * captura la clave.
 *
 * ESTÁ AISLADA A PROPÓSITO. El mismo panel corre dentro del paso 3 del pedido;
 * aquí vive suelto para poder probarlo con logotipos reales sin levantar un
 * pedido de mentiras.
 */

export const Route = createFileRoute("/logotipo")({
  head: () => ({ meta: [{ title: "UNITAM · Ajustar logotipo" }] }),
  component: Logotipo,
});

function Logotipo() {
  const [src, setSrc] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [listo, setListo] = useState(false);
  /* El resultado se conserva para poder enseñar QUÉ se le mandaría al ERP.
   * Mientras no haya conexión, esa pantalla es la prueba. */
  const [resultado, setResultado] = useState<Resultado | null>(null);
  /* El estudio manual es la EXCEPCION: solo cuando el ajuste automatico no
   * esta seguro de lo que hizo. */
  const [estudio, setEstudio] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  /* El mapa de hilos por area (v33 T4/T5). Vive aqui y no dentro del panel
   * porque la Ficha lo necesita: es el mismo objeto, no una copia. */
  const [mapa, setMapa] = useState<Mapa | null>(null);
  /* El ajuste contra las reglas del ERP: posicion x modelo x talla. Vive aqui
   * porque la Ficha lo imprime, y tiene que ser el MISMO objeto, no una copia
   * recalculada. */
  const [ajuste, setAjuste] = useState<AjusteDeLogotipo | null>(null);
  /* EL CORTE CONFIRMADO ES EL ESLABON, no un adorno.
   *
   * Hasta aqui el sistema decidio solo: quito el fondo, marco los puntos,
   * recorto y encajo. Este es el punto donde una persona mira el resultado
   * dentro del bastidor, lo acomoda si hace falta y DICE QUE SI. De ahi en
   * adelante, esa medida confirmada es la que manda sobre los hilos, sobre el
   * estilo de bordado y sobre lo que el cliente firma. */
  const [corte, setCorte] = useState<EncuadreConfirmado | null>(null);

  function recibir(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      setSrc(String(lector.result));
      setNombre(f.name);
      setListo(false);
      setResultado(null);
    };
    lector.readAsDataURL(f);
  }

  const desdeElCelular = useCallback((dataUrl: string, n: string) => {
    setSrc(dataUrl);
    setNombre(n);
    setListo(false);
    setResultado(null);
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="font-display text-2xl font-semibold text-foreground">Logotipo del cliente</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Que lo suba desde su celular con el código, o súbelo tú. No hace falta recortarlo, ni
        convertirlo, ni saber de qué tamaño va.
      </p>

      {/* ── De dónde llega ─────────────────────────────────────────────── */}
      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
          <DesdeElCelular onRecibido={desdeElCelular} />

          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              O súbelo tú
            </p>
            {/* AQUI SE ACEPTA MAS DE LO QUE EL ERP ACEPTA, Y ES A PROPOSITO.
             *
             * El ERP solo admite JPG en la subida (`reglas-del-erp.md`, grupo
             * SolicitudLogotipos). Aqui entra cualquier imagen, incluido PNG
             * con transparencia y WEBP, porque es lo que de verdad manda un
             * cliente por WhatsApp — y el PNG con alfa es ademas el mejor
             * material que puede llegar: trae el recorte ya hecho.
             *
             * Rechazar aqui lo que despues vamos a convertir seria pasarle al
             * cliente una limitacion que ya resolvimos: entre cualquier imagen
             * y el compilador la normaliza al formato de salida.
             *
             * ESE FORMATO DE SALIDA YA NO ES JPG. Se midieron 210 logotipos
             * REALES del blob de produccion y los 210 son PNG con canal alfa.
             * Lo que sale de aqui ahora es eso.
             *
             * Y hay que decirlo bien: el ERP guarda DOS archivos por logotipo
             * -el crudo de mostrador, que si va a JPG de 350 px, y la muestra ya
             * digitalizada que deposita diseno/bordados, que es la del alfa-.
             * Estamos produciendo la segunda. No es que antes estuviera mal el
             * formato: es que antes haciamos el archivo crudo y ahora hacemos el
             * digitalizado, que es el trabajo que de verdad ahorra tiempo.
             *
             * Si alguien "corrige" esto para parecerse mas al ERP, estara
             * quitando una capacidad, no arreglando un incumplimiento. */}
            <input
              ref={archivo}
              type="file"
              accept="image/*"
              aria-label="Subir el logotipo"
              onChange={(e) => recibir(e.target.files?.[0])}
              className="mt-2 block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-primary file:px-4 file:py-2.5 file:text-sm file:font-bold file:text-primary-foreground"
            />

            {src && (
              <div className="mt-4">
                <img
                  src={src}
                  alt="Logotipo recibido"
                  className="max-h-40 rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0_25%,transparent_0_50%)] bg-[length:16px_16px] object-contain p-2"
                />
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-success">
                  <Check className="size-4" strokeWidth={3} />
                  Logo recibido correctamente
                  {nombre && <span className="font-normal text-muted-foreground">· {nombre}</span>}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {src && (
        <div className="mt-4">
          <AjustarLogotipo
            src={src}
            onUsar={(r) => {
              setResultado(r);
              setListo(true);
            }}
            onAjustarAMano={() => setEstudio(true)}
          />
        </div>
      )}

      {estudio && src && (
        <EstudioLogo
          src={src}
          nombre={nombre || "Arte del cliente"}
          cmDestino={null}
          onCerrar={() => setEstudio(false)}
          onAplicar={(dataUrl) => {
            /* Lo que sale del estudio vuelve a entrar al compilador: el arte
             * cambio, asi que la medida y el tamano tienen que recalcularse. */
            setSrc(dataUrl);
            setEstudio(false);
            setListo(false);
          }}
        />
      )}

      {listo && (
        <p className="mt-4 rounded-2xl border-2 border-success bg-success/10 px-4 py-3 text-sm font-bold text-success">
          Listo. Este logotipo ya se puede usar en el pedido.
        </p>
      )}

      {listo && resultado && <EnvioAlSistema r={resultado} />}

      <AjusteDelLogotipo
        anchoCm={resultado?.anchoCm ?? null}
        altoCm={resultado?.altoCm ?? null}
        onAjuste={setAjuste}
        /* EL ARTE, NO SOLO LA MEDIDA.
         * `resultado` ya trae el JPG recortado y preparado (`lista.jpeg`, lo
         * que de verdad se va a bordar) y el original tal como llegó
         * (`original`). Sin mandarlos, "Cómo entra en el bastidor" solo podía
         * dibujar un rectángulo gris: recortaba bien pero no enseñaba nada. */
        src={resultado?.lista?.png ?? null}
        srcOriginal={resultado?.original ?? null}
        /* EL PIPELINE YA ELIGIÓ EL ARO (ver comentario en PreviaDelAro): se
         * manda tal cual para que esta pantalla no lo recalcule por su cuenta
         * y termine diciendo un bastidor distinto al que de verdad se usó. */
        aroDecidido={resultado?.aro ?? null}
        /* Cuánto tuvo que achicar el pipeline el arte para que cupiera. */
        encaje={resultado?.encaje ?? null}
      />
      {/* EL CORTE FINAL DENTRO DEL BASTIDOR. Solo existe cuando ya hay un arte
       * recortado que encuadrar: antes de eso no hay nada que confirmar. */}
      {resultado?.lista && resultado.anchoCm != null && resultado.altoCm != null && (
        <CorteEnElAro
          arte={{
            src: resultado.lista.png,
            anchoCm: resultado.anchoCm,
            altoCm: resultado.altoCm,
          }}
          aroCm={resultado.aro ?? 13}
          onConfirmar={setCorte}
        />
      )}

      {/* LA CONFIRMACION TIENE QUE TENER CONSECUENCIA VISIBLE.
       *
       * Un boton que se oprime y no cambia nada en pantalla ensena que oprimirlo
       * da igual. Aqui la medida confirmada se escribe: es la que va a mandar de
       * los hilos en adelante, y la que el cliente va a firmar. */}
      {corte && (
        <p
          className="entra-escena mt-3 rounded-2xl border border-success bg-success/10 px-4 py-3 text-sm text-foreground"
          data-testid="corte-confirmado"
        >
          Corte confirmado:{" "}
          <b>
            {corte.anchoCm.toFixed(1)} × {corte.altoCm.toFixed(1)} cm
          </b>{" "}
          dentro del bastidor de {resultado?.aro ?? 13} cm. Esta es la medida que sigue al bordado.
        </p>
      )}

      {/* EL ESTILO DE BORDADO, SOBRE EL CORTE YA CONFIRMADO.
       *
       * Este es el eslabon que cierra la cadena: el arte recortado por los
       * puntos, encuadrado en el aro y confirmado por una persona, es el que
       * recibe la textura de puntada. No el original, y no el que estaba antes
       * de confirmar.
       *
       * AQUI NO HAY PRENDA, y no es un descuido: esta ruta existe para probar el
       * compilador con logotipos reales sin levantar un pedido de mentiras, asi
       * que no hay modelo ni talla de donde sacar una foto. El componente lo
       * dice y ensena el bordado solo. Sobre la prenda se monta en el paso 3 del
       * pedido, que es donde si hay prenda elegida. */}
      {corte && resultado?.lista && (
        <section className="mt-4">
          <h2 className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Asi se va a ver bordado
          </h2>
          <div className="mt-2 max-w-sm">
            <BordadoEnLaPrenda
              arte={resultado.lista}
              anchoLogoCm={corte.anchoCm}
              aro={resultado.aro}
              confianza={resultado.confianza}
              dudas={resultado.dudas}
              foto={null}
              fotoEsGenerica={false}
              posicion={{ xPct: 50, yPct: 50 }}
              anchoPrendaCm={null}
              generando={false}
            />
          </div>
        </section>
      )}

      {/* LOS COLORES SALEN DEL ARTE RECORTADO, NO DEL ORIGINAL.
       *
       * Este era el defecto de fondo: `MapaDeHilos` leia la imagen como la subio
       * el cliente, con su fondo puesto, asi que proponia hilos sacados de
       * pixeles que el recorte acababa de quitar -un logotipo azul sobre fondo
       * verde proponia hilo verde-. Los colores de un logotipo son los del
       * logotipo. */}
      <MapaDeHilos
        src={src}
        srcAjustado={resultado?.lista?.png ?? null}
        /* Y AQUI SE VE BORDADO. La vista con puntada la calcula el pipeline al
         * ajustar, asi que llega hecha: elegir los hilos mirando un recorte
         * plano es decidir sobre algo que no se parece al resultado. Los
         * colores se siguen leyendo del arte limpio -ver `srcBordado`. */
        srcBordado={resultado?.bordado?.png ?? null}
        onMapa={setMapa}
      />
      <FichaDelLogotipo codigo={resultado?.descripcion ?? null} mapa={mapa} ajuste={ajuste} />
    </main>
  );
}

/* ── El QR ──────────────────────────────────────────────────────────────
 * La tablet abre una sesión, muestra el código, y el celular publica contra
 * esa misma sesión. El id es aleatorio y de un solo uso, con diez minutos de
 * vida: la imagen no puede filtrarse a la tablet de otra sucursal.
 */
function DesdeElCelular({ onRecibido }: { onRecibido: (dataUrl: string, nombre: string) => void }) {
  const [sesion] = useState(() => nuevaSesion());
  const [png, setPng] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/subir/${sesion}`, {
      width: 320,
      margin: 1,
      color: { dark: "#081d3e", light: "#ffffff" },
    })
      .then(setPng)
      .catch(() => setPng(null));
  }, [sesion]);

  useEffect(() => {
    let vivo = true;
    const t = setInterval(() => {
      consultarLogo({ data: { sesion } })
        .then((r) => {
          if (!vivo || !r.listo) return;
          clearInterval(t);
          onRecibido(r.dataUrl, r.nombre);
        })
        .catch(() => {});
    }, 1500);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [sesion, onRecibido]);

  return (
    <div className="text-center">
      <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
        <QrCode className="size-3.5" />
        Que lo mande el cliente
      </p>
      {png ? (
        <img
          src={png}
          alt="Código para subir el logotipo desde el celular"
          className="mx-auto mt-2 size-40 rounded-xl border border-border"
        />
      ) : (
        <div className="mx-auto mt-2 size-40 animate-pulse rounded-xl bg-muted" />
      )}
      <p className="mx-auto mt-2 flex max-w-40 items-center justify-center gap-1 text-[11px] leading-snug text-muted-foreground">
        <Smartphone className="size-3 shrink-0" />
        Que lo escanee y suba su logotipo. Aparece aquí solo.
      </p>
    </div>
  );
}
