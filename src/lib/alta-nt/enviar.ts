import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CONTRATO_DEL_ALTA, HILOS_MAXIMOS, type AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { entornoServidor } from "@/lib/entorno-servidor";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import {
  PuertoHttp,
  PuertoSimulado,
  type PuertoNT,
  type ResultadoAlta,
} from "@/lib/alta-nt/puerto";

/* EL ENVÍO, DEL LADO DEL SERVIDOR.
 *
 * El token del NT vive en el entorno del servidor (`NT_ALTA_URL`,
 * `NT_ALTA_TOKEN`) y este es el único lugar que lo lee: el navegador manda el
 * alta, nunca la credencial. Sin las dos variables se usa el puerto simulado,
 * que valida y contesta «endpoint no conectado» — que es la verdad de hoy.
 *
 * El servidor vuelve a validar lo que llega (`validarAlta` corre dentro de
 * los dos puertos): un alta armada en la tablet no se da por buena solo porque
 * la tablet la haya armado. */

/* ── La forma de lo que llega ─────────────────────────────────────────────
 *
 * ANTES solo se revisaba que fuera un objeto (auditoría H3). Ahora se revisa
 * la ESTRUCTURA con topes de tamaño; el CONTENIDO —largos de columna, tipos
 * SQL, hilos, lado de la imagen, reglas del ERP— lo sigue revisando
 * `validarAlta` dentro del puerto, que es la fuente de esas reglas. Aquí no se
 * duplican: se impide que llegue basura de 50 MB o un objeto con otra forma. */
const TEXTO = 8_000;
const XML = 200_000;
/** El JPG del NT mide 350 px de lado: 2 M caracteres de base64 es de sobra. */
const BASE64 = 2_000_000;

const pendienteZ = z.object({
  pendiente: z.literal(true),
  motivo: z.string().max(1_000),
  candidato: z.string().max(TEXTO).optional(),
});
const campoZ = <T extends z.ZodType>(valor: T) =>
  z.union([z.object({ pendiente: z.literal(false).optional(), valor }), pendienteZ]);

const CAMPOS_DEL_CONTRATO = new Set<string>(CONTRATO_DEL_ALTA.map((r) => r.campo));

const EntradaDeAlta = z.object({
  alta: z.object({
    parametros: z
      .record(
        z.string().max(40),
        campoZ(z.union([z.string().max(XML), z.number().finite(), z.null()])),
      )
      .refine(
        (p) => Object.keys(p).every((k) => CAMPOS_DEL_CONTRATO.has(k)),
        "parámetro fuera del contrato",
      ),
    hilos: z.object({
      xml: campoZ(z.string().max(TEXTO)),
      cuantos: z.number().int().min(0).max(HILOS_MAXIMOS),
      claves: z.array(z.string().max(32)).max(HILOS_MAXIMOS),
    }),
    imagen: campoZ(
      z.object({
        /* Que sea JPG lo dice `validarAlta` con su propio mensaje. */
        mime: z.string().max(40),
        base64: z.string().max(BASE64),
        anchoPx: z.number().int().min(1).max(10_000),
        altoPx: z.number().int().min(1).max(10_000),
        origen: z.object({
          anchoPx: z.number().int().min(1).max(50_000),
          altoPx: z.number().int().min(1).max(50_000),
        }),
      }),
    ),
    formularioDeImagen: z.object({
      Sucursal: z.string().max(16),
      sucursalLogo: z.literal(""),
      NombreLogo: z.null(),
      logosOriginal: z.literal(""),
    }),
    contexto: z.object({
      clienteEsMostrador: z.boolean(),
      tipoLogotipo: z.number().int().min(1).max(8),
      reglasDelErp: z.array(z.custom<unknown>((v) => typeof v === "object" && v !== null)).max(100),
      idempotencia: z.string().min(1).max(128),
    }),
  }),
});

const validarEntrada = validarCon(EntradaDeAlta);

function puertoDelEntorno(): PuertoNT {
  const nt = entornoServidor().nt;
  return nt ? new PuertoHttp({ url: nt.url, token: nt.token }) : new PuertoSimulado();
}

export const enviarAltaAlNT = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  /* Quien llama sigue viendo el tipo del contrato; el esquema revisa la
   * estructura y lo que devuelve es lo mismo que llegó, ya comprobado. */
  .inputValidator((d: { alta: AltaDeLogotipoNT }) => {
    validarEntrada(d as unknown as z.input<typeof EntradaDeAlta>);
    return d;
  })
  .handler(({ data }): Promise<ResultadoAlta> => puertoDelEntorno().alta(data.alta));
