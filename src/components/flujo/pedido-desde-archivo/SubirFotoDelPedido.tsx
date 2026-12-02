import { useRef, useState } from "react";
import { Camera, Check, Loader2, TriangleAlert } from "lucide-react";

import { MAX_BYTES_DEL_RELEVO, publicarLogo } from "@/lib/relay-logo";
import { nuevoIdDeImagen } from "@/lib/destino-de-subida";
import { MarcaUnitam } from "@/components/MarcaUnitam";

/* v49 · `/subir/<sesion>?modo=pedido`: la página que abre el celular de la
 * colaboradora para mandar la FOTO DEL PEDIDO a la tablet. Usa el mismo relevo
 * que el logotipo (`publicarLogo`, misma sesión aleatoria de 10 min y mismo
 * tope), pero sin la pregunta del tratamiento: aquí no hay arte que preparar,
 * solo una hoja que la tablet va a leer. */
const TOPE = Math.floor(MAX_BYTES_DEL_RELEVO * 0.97);

type Estado =
  | { t: "listo-para-tomar" }
  | { t: "subiendo" }
  | { t: "enviado"; dataUrl: string }
  | { t: "error"; mensaje: string };

export function SubirFotoDelPedido({ sesion }: { sesion: string }) {
  const [estado, setEstado] = useState<Estado>({ t: "listo-para-tomar" });
  const input = useRef<HTMLInputElement | null>(null);

  async function mandar(file: File | undefined) {
    if (!file) return;
    setEstado({ t: "subiendo" });
    let dataUrl: string;
    try {
      const { prepararParaElRelevo } = await import("@/lib/entrada-de-imagen");
      dataUrl = (await prepararParaElRelevo(file, TOPE)).dataUrl;
    } catch (e) {
      setEstado({
        t: "error",
        mensaje:
          e instanceof Error && e.name === "ImagenQueNoEntra"
            ? e.message
            : "No se pudo leer la foto. Toma otra.",
      });
      return;
    }
    try {
      const r = await publicarLogo({
        data: {
          sesion,
          dataUrl,
          nombre: file.name || "foto-del-pedido.jpg",
          id: nuevoIdDeImagen(),
        },
      });
      if (!r.ok) {
        setEstado({ t: "error", mensaje: r.error ?? "No se pudo mandar la foto." });
        return;
      }
      setEstado({ t: "enviado", dataUrl });
    } catch {
      setEstado({
        t: "error",
        mensaje:
          "Sin conexión con el sistema de la sucursal. Revisa tu señal y vuelve a intentarlo.",
      });
    }
  }

  return (
    <main className="tela-mundo subir grid min-h-screen place-items-center px-5 py-10">
      <div className="subir__hoja w-full max-w-sm text-center" data-testid="subir-foto-del-pedido">
        <MarcaUnitam tamano="portada" />
        <h1 className="subir__titulo mt-8">Foto del pedido</h1>
        {estado.t === "enviado" ? (
          <>
            <span className="subir__listo animate-pop mx-auto mt-6 grid size-16 place-items-center rounded-full">
              <Check className="size-8 text-success" strokeWidth={3} />
            </span>
            <p className="subir__ayuda mt-3">
              Enviamos la foto a la tablet. Mira la pantalla: ahí se revisa lo que se leyó.
            </p>
            <img
              src={estado.dataUrl}
              alt="La foto que mandaste"
              className="mx-auto mt-4 max-h-56 rounded-lg border border-border"
            />
          </>
        ) : (
          <p className="subir__ayuda mt-2">
            Toma la foto de la hoja del pedido, derecha y con buena luz, para que se lean modelos,
            tallas y piezas.
          </p>
        )}
        {estado.t === "error" && (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-destructive p-3 text-left text-sm"
          >
            <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
            {estado.mensaje}
          </p>
        )}
        <button
          type="button"
          className="subir__boton mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-60"
          disabled={estado.t === "subiendo"}
          onClick={() => input.current?.click()}
        >
          {estado.t === "subiendo" ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden /> Mandando…
            </>
          ) : (
            <>
              <Camera className="size-5" aria-hidden />
              {estado.t === "enviado" ? "Tomar otra foto" : "Tomar foto"}
            </>
          )}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          data-testid="foto-del-pedido-archivo"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void mandar(f);
          }}
        />
      </div>
    </main>
  );
}
