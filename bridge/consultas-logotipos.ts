import {
  consultorCatalogo,
  type ConsultaSql,
  type Consultor,
  type FilaSql,
} from "./consultar-catalogo";
import { revisarSoloLectura } from "./guarda";
import { ErrorDeApi, type Ruta } from "./rutas";

/* API v1 · FICHA DE RECODIFICACIÓN DE UN LOGOTIPO · SELECT, sólo lectura.
 *
 * `conocimiento/negocio/recodificacion.md` §d/§f P1. Dada la clave y la
 * sucursal que pide, devuelve lo que `evaluarRecodificacion`
 * (`src/lib/erp/recodificacion.ts`) necesita:
 *  · dueña           `pvcatlogotipos.cve_sucursal` (B1, `LogosRepository.cs:356`)
 *  · estatus         último `pvcatlogstatus.TEst` → texto, igual que
 *                    `Spu_solLogObtieneLogos` (vivo): S/A/C, sin renglón = Solicitado
 *  · tipo            `pvcatlogotipos.tipo_Logo` (Bordado…/Impreso…)
 *  · fecha raíz      `fechagen` del original o, si éste ya era recodificación,
 *                    de su `logo_recod` (SP vivo `Spu_SolLogGeneraRecodificacion:151-157`)
 *  · lista negra     `LogosNoRecod.Logo` (SP vivo `:120-121`, sólo por Logo)
 *  · imagen          `FechaImagen` no nula (aproximación: el NT revisa
 *                    `item.Imagen`; `FechaImagen` la pone `Spu_SolActualizaFechaImagenLog`)
 *  · ya recodificado `pvcatlogotipos WHERE logo_recod = raíz AND cve_sucursal = pide`
 *
 * Doble guarda: `revisarConsulta` del consultor (SELECT con TOP, sin escritura)
 * y `revisarSoloLectura` de `guarda.ts` sobre el texto, al cargar el módulo. */

export const SQL_FICHA_RECOD = `SELECT TOP 1 lo.cve_logo, lo.cve_sucursal, lo.tipo_Logo, lo.tipo, lo.fechagen,
  lo.logo_recod, lo.cobrado, CASE WHEN lo.FechaImagen IS NULL THEN 0 ELSE 1 END AS tieneImagen,
  ISNULL((SELECT TOP 1 CASE s.TEst WHEN 'S' THEN 'Solicitado' WHEN 'A' THEN 'Autorizado' WHEN 'C' THEN 'Cancelado' END
    FROM pvcatlogstatus s WHERE s.cve_logo = lo.cve_logo ORDER BY s.DEX_ROW_ID DESC), 'Solicitado') AS estatus,
  (SELECT TOP 1 r.fechagen FROM pvcatlogotipos r WHERE r.cve_logo = NULLIF(lo.logo_recod, '')) AS fechaRaiz,
  (SELECT TOP 1 COUNT(n.Logo) FROM LogosNoRecod n WHERE n.Logo = lo.cve_logo) AS enListaNegra,
  (SELECT TOP 1 y.cve_logo FROM pvcatlogotipos y
     WHERE y.logo_recod = ISNULL(NULLIF(lo.logo_recod, ''), lo.cve_logo) AND y.cve_sucursal = @sucursal
     ORDER BY y.fechagen DESC) AS recodificadoAqui
FROM pvcatlogotipos lo WHERE lo.cve_logo = @clave`;

const veredicto = revisarSoloLectura(SQL_FICHA_RECOD);
if (!veredicto.ok) throw new Error(`SQL_FICHA_RECOD no pasa la guarda: ${veredicto.motivo}`);

export type FichaDeRecodificacion = {
  cveLogo: string;
  cveSucursal: string;
  estatus: "Solicitado" | "Autorizado" | "Cancelado";
  tipoLogo: string;
  impreso: boolean;
  /** Tipo de alta del ERP: N nuevo, R recodificación, M modificación. */
  tipoAlta: string;
  fechaOriginal: string | null;
  logoRecod: string | null;
  cobrado: string;
  tieneImagen: boolean;
  enListaNegra: boolean;
  recodificadoAqui: string | null;
};

let consultorPropio: Consultor | null = null;
export function configurarConsultorLogotipos(c: Consultor | null): void {
  consultorPropio = c;
}
const q = async (c: ConsultaSql): Promise<FilaSql[]> =>
  (consultorPropio ?? (await consultorCatalogo()))(c);

const txt = (v: unknown) => (v == null ? "" : String(v).trim());
const iso = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const CLAVE = /^[A-Za-z0-9-]{2,15}$/;

export async function fichaDeRecodificacion(
  clave: string,
  sucursal: string,
): Promise<FichaDeRecodificacion> {
  const c = clave.trim().toUpperCase();
  const s = sucursal.trim().toUpperCase();
  if (!CLAVE.test(c)) throw new ErrorDeApi(400, "validacion", "Clave de logotipo inválida.");
  if (!s || s.length > 15) throw new ErrorDeApi(400, "validacion", "Sucursal inválida.");
  const filas = await q({
    nombre: "logotipo_recodificacion",
    texto: SQL_FICHA_RECOD,
    parametros: [
      { nombre: "clave", tipo: "varchar", largo: 15, valor: c },
      { nombre: "sucursal", tipo: "varchar", largo: 15, valor: s },
    ],
    timeoutMs: 10_000,
  });
  const f = filas[0];
  if (!f) throw new ErrorDeApi(404, "no_encontrado", `No existe el logotipo ${c}.`);
  const tipoLogo = txt(f["tipo_Logo"]);
  const logoRecod = txt(f["logo_recod"]) || null;
  const est = txt(f["estatus"]);
  return {
    cveLogo: txt(f["cve_logo"]),
    cveSucursal: txt(f["cve_sucursal"]).toUpperCase(),
    estatus: est === "Cancelado" || est === "Autorizado" ? est : "Solicitado",
    tipoLogo,
    impreso: /^impreso/i.test(tipoLogo),
    tipoAlta: txt(f["tipo"]),
    fechaOriginal: iso(logoRecod ? f["fechaRaiz"] : f["fechagen"]) ?? iso(f["fechagen"]),
    logoRecod,
    cobrado: txt(f["cobrado"]) || "N",
    tieneImagen: Number(f["tieneImagen"]) === 1,
    enListaNegra: Number(f["enListaNegra"]) > 0,
    recodificadoAqui: txt(f["recodificadoAqui"]) || null,
  };
}

export const rutas: Ruta[] = [
  {
    plantilla: "/logotipos/:clave/recodificacion",
    scope: "logotipos:leer",
    ttlMs: 0,
    manejar: (ctx) =>
      fichaDeRecodificacion(ctx.params["clave"] ?? "", ctx.query.get("sucursal") || ctx.sucursal),
  },
];
