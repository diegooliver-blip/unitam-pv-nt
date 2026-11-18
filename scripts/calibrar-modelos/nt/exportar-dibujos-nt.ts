/* EXPORTAR LOS DIBUJOS DEL NT Y SUS REGIONES (2026-11-18).
 *
 * El NT pinta las posiciones de logotipo sobre un DIBUJO de la prenda, no sobre una foto:
 *   - dibujo:  http://172.16.0.17/POS/ImagenesPrendas/prendas/GruposSolicitud/{Id_Clase}/{vista}.jpg
 *              (VistaGrupoProducto.NombreArchivoSol = «GruposSolicitud\{Clase}\{Nombre}.jpg», que es
 *              el que cargan UscImagenPrendaPosicion.cs:206/278/412 y UscPosicionesEdit.cs:203 con
 *              ImagenesPVConfiguration.ObtenerRutaAgrupador; NombreArchivo sin «GruposSolicitud» no
 *              lo usa ningún PictureBox vivo). Raíz = llave «agrupadores» de UNITAM/framework.config;
 *              el host .12 del config no responde, el .17 sirve lo mismo.
 *   - regiones: UNITAM.dbo.pvuRegionPrenda (PoscTop/PoscLeft en px del control, ver nt-dibujo.ts)
 *   - vistas:   pvuVistasTiposPrenda (por tipo de prenda) y pvVistasPosicXClase (por clase)
 *   - clave→región: pvuPosicionPrenda.Id_Region
 *
 * Escribe datos-reales/derivados/nt-regiones.json y datos-reales/derivados/nt-dibujos/{Clase}/{vista}.jpg.
 * SOLO LECTURA contra el ERP (readOnlyIntent).
 *
 *   npx tsx scripts/calibrar-modelos/nt/exportar-dibujos-nt.ts
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cargarEnvLocal, leerConfig } from "../../../bridge/config";
import { configDelPool } from "../../../bridge/sql";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const SALIDA_JSON = `${RAIZ}/datos-reales/derivados/nt-regiones.json`;
const SALIDA_DIB = `${RAIZ}/datos-reales/derivados/nt-dibujos`;
const BASE_DIBUJOS = "http://172.16.0.17/POS/ImagenesPrendas/prendas/GruposSolicitud";
const CONCURRENCIA = 6;

const sql = createRequire(`${RAIZ}/package.json`)("mssql");

async function main() {
  cargarEnvLocal(`${RAIZ}/.env.local`);
  const cfg = leerConfig();
  if (!cfg.sql) throw new Error("sin config SQL (.env.local)");
  const base = configDelPool(cfg.sql);
  const pool = await new sql.ConnectionPool({
    ...base,
    options: { ...base.options, readOnlyIntent: true },
    requestTimeout: 120000,
  }).connect();
  const q = async <T>(t: string) => (await pool.request().query(t)).recordset as T[];

  const regiones = await q<{
    Id_Region: number;
    Id_Clase: string;
    vista_nombre: string;
    NombreRegion: string;
    PoscTop: number;
    PoscLeft: number;
  }>(
    `SELECT Id_Region, RTRIM(Id_Clase) Id_Clase, RTRIM(vista_nombre) vista_nombre, RTRIM(NombreRegion) NombreRegion,
            PoscTop, PoscLeft FROM UNITAM.dbo.pvuRegionPrenda ORDER BY Id_Clase, vista_nombre, Id_Region`,
  );
  const vistasTipo = await q<{
    Id_VistaTipoPrenda: number;
    Descripcion: string;
    Id_Clase: string;
    Id_TipoPrenda: number;
    NombreArchivoVista: string;
  }>(
    `SELECT Id_VistaTipoPrenda, RTRIM(Descripcion) Descripcion, RTRIM(Id_Clase) Id_Clase, Id_TipoPrenda,
            RTRIM(NombreArchivoVista) NombreArchivoVista FROM UNITAM.dbo.pvuVistasTiposPrenda ORDER BY Id_TipoPrenda, Id_VistaTipoPrenda`,
  );
  const vistasClase = await q<{
    id: number;
    clase: string;
    vista_nombre: string;
    vista_desc: string;
    orden: number;
    estado: number;
  }>(
    `SELECT id, RTRIM(clase) clase, RTRIM(vista_nombre) vista_nombre, RTRIM(vista_desc) vista_desc, orden, estado
       FROM UNITAM.dbo.pvVistasPosicXClase ORDER BY clase, orden`,
  );
  const claves = await q<{
    Id: number;
    ClavePosic: string;
    Lin: string;
    SubLin: string;
    Id_Region: number | null;
    Id_Clase: string;
    Id_TipoPrenda: number;
    Estatus: number;
  }>(
    `SELECT Id_PosicionPrenda Id, RTRIM(ClavePosic) ClavePosic, RTRIM(Lin) Lin, RTRIM(SubLin) SubLin, Id_Region,
            RTRIM(Id_Clase) Id_Clase, Id_TipoPrenda, CAST(Estatus AS int) Estatus
       FROM UNITAM.dbo.pvuPosicionPrenda ORDER BY Id_PosicionPrenda`,
  );
  await pool.close();

  // Todos los (clase, vista) que algún lado nombra.
  const pares = new Map<string, { clase: string; vista: string }>();
  const meter = (clase: string, vista: string) => {
    if (clase && vista) pares.set(`${clase}/${vista}`, { clase, vista });
  };
  for (const r of regiones) meter(r.Id_Clase, r.vista_nombre);
  for (const v of vistasTipo) meter(v.Id_Clase, v.NombreArchivoVista);
  for (const v of vistasClase) meter(v.clase, v.vista_nombre);

  const dibujos: Record<string, { archivo: string | null; bytes?: number; motivo?: string }> = {};
  const lista = [...pares.values()];
  let i = 0;
  async function obrero() {
    while (i < lista.length) {
      const { clase, vista } = lista[i++]!;
      const rel = `${clase}/${vista}.jpg`;
      const destino = `${SALIDA_DIB}/${rel}`;
      try {
        const r = await fetch(`${BASE_DIBUJOS}/${encodeURIComponent(clase)}/${encodeURIComponent(vista)}.jpg`);
        if (!r.ok) {
          dibujos[`${clase}/${vista}`] = { archivo: null, motivo: `HTTP ${r.status} en el servidor del NT` };
          continue;
        }
        const buf = Buffer.from(await r.arrayBuffer());
        mkdirSync(dirname(destino), { recursive: true });
        writeFileSync(destino, buf);
        dibujos[`${clase}/${vista}`] = { archivo: rel, bytes: buf.length };
      } catch (e) {
        dibujos[`${clase}/${vista}`] = {
          archivo: existsSync(destino) ? rel : null,
          motivo: `sin respuesta del NT: ${(e as Error).message}`,
        };
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCIA }, obrero));

  // Tamaño nativo de cada dibujo (lo necesita la inversión del Zoom).
  const sharp = createRequire(`${RAIZ}/package.json`)("sharp");
  for (const d of Object.values(dibujos)) {
    if (!d.archivo) continue;
    const m = await sharp(`${SALIDA_DIB}/${d.archivo}`).metadata();
    Object.assign(d, { ancho: m.width, alto: m.height });
  }

  const salida = {
    _fuente:
      "ERP vivo UNITAM.dbo.pvuRegionPrenda, pvuVistasTiposPrenda, pvVistasPosicXClase, pvuPosicionPrenda; dibujos de " +
      BASE_DIBUJOS +
      ". Generado por scripts/calibrar-modelos/nt/exportar-dibujos-nt.ts. PoscTop/PoscLeft están en px del " +
      "PictureBox del NT; para pasarlos al dibujo usar src/lib/calibracion/nt-dibujo.ts.",
    _generado: new Date().toISOString().slice(0, 10),
    regiones,
    vistasPorTipo: vistasTipo,
    vistasPorClase: vistasClase,
    claveARegion: claves.map((c) => ({
      id: c.Id,
      clave: `${c.Lin}${c.SubLin}${c.ClavePosic}`,
      idRegion: c.Id_Region,
      idClase: c.Id_Clase,
      idTipoPrenda: c.Id_TipoPrenda,
      estatus: c.Estatus,
    })),
    dibujos: Object.fromEntries(Object.entries(dibujos).sort(([a], [b]) => a.localeCompare(b))),
  };
  mkdirSync(dirname(SALIDA_JSON), { recursive: true });
  writeFileSync(SALIDA_JSON, JSON.stringify(salida, null, 1) + "\n");
  const ok = Object.values(dibujos).filter((d) => d.archivo).length;
  console.log(
    `regiones ${regiones.length} · vistas/tipo ${vistasTipo.length} · vistas/clase ${vistasClase.length} · ` +
      `claves ${claves.length} · dibujos ${ok}/${lista.length}`,
  );
  const tam = new Map<string, number>();
  for (const d of Object.values(dibujos) as { ancho?: number; alto?: number }[])
    if (d.ancho) tam.set(`${d.ancho}x${d.alto}`, (tam.get(`${d.ancho}x${d.alto}`) ?? 0) + 1);
  console.log("tamaños nativos:", [...tam].sort((a, b) => b[1] - a[1]));
  for (const [k, d] of Object.entries(dibujos)) if (!d.archivo) console.log("sin dibujo:", k, d.motivo);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
