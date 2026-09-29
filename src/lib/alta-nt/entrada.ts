import { z } from "zod";
import {
  CONTRATO_DEL_ALTA,
  esPendiente,
  HILOS_MAXIMOS,
  type AltaDeLogotipoNT,
  type Campo,
} from "@/lib/alta-nt/contrato";
import { conUsuarioEnContorno, qgeneraDe } from "@/lib/alta-nt/armar";
import { faltaParaSolicitar, type FaltaAlta } from "@/lib/logo-alta";
import type { Punto, TipoLogotipo } from "@/lib/logo-compilador";
import { esMostrador } from "@/lib/sat";

/* LO QUE EL NAVEGADOR MANDA AL ALTA, LEÍDO POR EL SERVIDOR · puro.
 *
 * Vive fuera de `enviar.ts` para que un eval lo pruebe sin `createServerFn`.
 *
 *   1. ESTRUCTURA   zod ESTRICTO: un campo de más no pasa (antes `z.object`
 *                   lo dejaba pasar y lo que se reenviaba era la entrada sin
 *                   parsear, con el campo dentro).
 *   2. LO DECLARADO se recalcula aquí. El navegador dice si el cliente es
 *                   mostrador, qué reglas del ERP fallan y quién genera el
 *                   alta; el servidor no se lo cree:
 *        · `clienteEsMostrador`  lo que diga el navegador SOLO puede endurecer
 *          (un `true` se respeta), y además se prueba `cve_cte` contra el RFC
 *          genérico `XAXX010101000` (`sat.ts`, `esMostrador`). La clave del
 *          cliente mostrador de CADA sucursal (`SucursalCf.ClienteMostrador`,
 *          `AccionesLogotipos.cs:1954-1959`) no la tenemos: es hueco declarado
 *          en `conocimiento/negocio/reglas-del-erp.md`, y por eso un `false`
 *          del navegador no basta para descartar que lo sea… ni hay de dónde
 *          sacar que sí.
 *        · `reglasDelErp`  se tira lo que llegó y se vuelve a correr
 *          `faltaParaSolicitar` con lo que trae la propia alta: nombre, medida
 *          (`ancho`/`alto`), técnica, aro y vértices (del `xmlContorno`, que
 *          es lo mismo que recibiría el NT), hilos y clave de tamaño.
 *        · `qgenera`  es «el usuario de la sesión» (`contrato-logotipo-nt.md`
 *          §2, `varchar(15)`). Lo pone el servidor con el usuario verificado
 *          por la plataforma si cabe; si no hay sesión, o no cabe, va PENDIENTE
 *          con su motivo. Nunca se corta.
 *   3. `validarAlta` corre después, dentro del puerto, sobre ESTA alta. */

const TEXTO = 8_000;
const XML = 200_000;
/** El JPG del NT mide 350 px de lado: 2 M caracteres de base64 es de sobra. */
const BASE64 = 2_000_000;

const pendienteZ = z.strictObject({
  pendiente: z.literal(true),
  motivo: z.string().max(1_000),
  candidato: z.string().max(TEXTO).optional(),
});
const campoZ = <T extends z.ZodType>(valor: T) =>
  z.union([z.strictObject({ pendiente: z.literal(false).optional(), valor }), pendienteZ]);

const CAMPOS_DEL_CONTRATO = new Set<string>(CONTRATO_DEL_ALTA.map((r) => r.campo));

export const EntradaDeAlta = z.strictObject({
  alta: z.strictObject({
    parametros: z
      .record(
        z.string().max(40),
        /* `null` solo lo admite un parámetro de salida (`cve_logotipo`), y eso
         * lo dice `validarAlta` con su propio mensaje. */
        z.union([campoZ(z.union([z.string().max(XML), z.number().finite(), z.null()])), z.null()]),
      )
      .refine(
        (p) =>
          Object.keys(p).length === CAMPOS_DEL_CONTRATO.size &&
          Object.keys(p).every((k) => CAMPOS_DEL_CONTRATO.has(k)),
        "los parámetros tienen que ser exactamente los del contrato",
      ),
    hilos: z.strictObject({
      xml: campoZ(z.string().max(TEXTO)),
      cuantos: z.number().int().min(0).max(HILOS_MAXIMOS),
      claves: z.array(z.string().max(32)).max(HILOS_MAXIMOS),
    }),
    imagen: campoZ(
      z.strictObject({
        /* Que sea JPG lo dice `validarAlta` con su propio mensaje. */
        mime: z.string().max(40),
        base64: z.string().max(BASE64),
        anchoPx: z.number().int().min(1).max(10_000),
        altoPx: z.number().int().min(1).max(10_000),
        origen: z.strictObject({
          anchoPx: z.number().int().min(1).max(50_000),
          altoPx: z.number().int().min(1).max(50_000),
        }),
        fuenteDelJpg: z
          .strictObject({ fuente: z.enum(["vector", "foto"]), motivo: z.string().max(500) })
          .optional(),
      }),
    ),
    formularioDeImagen: z.strictObject({
      Sucursal: z.string().max(15),
      sucursalLogo: z.literal(""),
      NombreLogo: z.null(),
      logosOriginal: z.literal(""),
    }),
    contexto: z.strictObject({
      clienteEsMostrador: z.boolean(),
      tipoLogotipo: z.number().int().min(1).max(8),
      /* Se acepta para no romper a quien lo manda, pero NO se usa: el
       * servidor lo vuelve a calcular (`reglasDelServidor`). */
      reglasDelErp: z
        .array(
          z.strictObject({
            id: z.string().max(64),
            que: z.string().max(1_000),
            bloquea: z.boolean(),
          }),
        )
        .max(100),
      idempotencia: z.string().min(1).max(128),
    }),
  }),
});

const valorDe = <T>(c: Campo<T> | undefined): T | null => (c && !esPendiente(c) ? c.valor : null);

const cm = (c: Campo<string>): number | null => {
  const v = (valorDe(c) ?? "").trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Aro y vértices, tal como los recibiría el NT: los `<Partida>` del
 *  `xmlContorno` (`xmlDeContorno`, logo-compilador.ts). Cada segmento empieza
 *  en un vértice del polígono cerrado. */
export function contornoDelXml(xml: string): { aro: number | null; vertices: Punto[] } {
  const vertices: Punto[] = [];
  let aro: number | null = null;
  for (const m of xml.matchAll(/<Partida\b([^>]*)\/?>/g)) {
    const attr = (n: string) => new RegExp(`\\b${n}="([^"]*)"`).exec(m[1]!)?.[1];
    const x = Number(attr("LinIniX"));
    const y = Number(attr("LinIniY"));
    if (Number.isFinite(x) && Number.isFinite(y)) vertices.push({ x, y });
    const a = Number(attr("Aro"));
    if (aro == null && Number.isFinite(a) && a > 0) aro = a;
  }
  return { aro, vertices };
}

/** Las reglas del ERP, corridas en el servidor sobre la propia alta. Mismo
 *  criterio que `armarAltaDelLogotipo`: sin aro no hay revisión de aro (y un
 *  contorno sin puntos ya lo rechaza `validarAlta`). */
export function reglasDelServidor(a: AltaDeLogotipoNT): FaltaAlta[] {
  const p = a.parametros;
  const { aro, vertices } = contornoDelXml(valorDe(p.xmlContorno) ?? "");
  if (aro == null) return [];
  const clave = (valorDe(p.cvetamano) ?? "").trim();
  return faltaParaSolicitar({
    tipo: a.contexto.tipoLogotipo,
    aro,
    anchoCm: cm(p.ancho),
    altoCm: cm(p.alto),
    vertices,
    hilos: a.hilos.claves.map((clave) => ({ clave, nombre: "", rgb: "" })),
    ...(clave ? { claveTamano: clave } : {}),
    descripcion: valorDe(p.descripcion) ?? "",
  });
}

/** Lo que el navegador mandó, ya parseado, con lo declarado recalculado. */
export function altaDelServidor(
  entrada: z.output<typeof EntradaDeAlta>,
  ctx: { usuarioId: string | null },
): AltaDeLogotipoNT {
  /* La estructura ya la comprobó zod y los parámetros son exactamente los del
   * contrato; el contenido lo revisa `validarAlta`. */
  const a = entrada.alta as unknown as AltaDeLogotipoNT;
  const qgenera = qgeneraDe(ctx.usuarioId);
  const xml = a.parametros.xmlContorno;
  const parametros = {
    ...a.parametros,
    qgenera,
    /* El contorno lleva el mismo usuario que `qgenera`: lo que declaró el
     * navegador no cuenta. */
    xmlContorno:
      xml && !esPendiente(xml)
        ? { ...xml, valor: conUsuarioEnContorno(xml.valor, valorDe(qgenera) ?? "") }
        : xml,
  };
  const base: AltaDeLogotipoNT = {
    ...a,
    parametros,
    contexto: { ...a.contexto, tipoLogotipo: a.contexto.tipoLogotipo as TipoLogotipo },
  };
  return {
    ...base,
    contexto: {
      ...base.contexto,
      clienteEsMostrador:
        a.contexto.clienteEsMostrador || esMostrador(valorDe(a.parametros.cve_cte) ?? ""),
      reglasDelErp: reglasDelServidor(base),
    },
  };
}
