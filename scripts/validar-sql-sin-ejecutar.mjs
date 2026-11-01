// Valida la sintaxis SIN ejecutar: SET PARSEONLY/NOEXEC ON en la misma sesión,
// comprueba que un SELECT ya no devuelve filas y sólo entonces manda el texto.
import sql from "mssql";
import fs from "fs";
const [, , envPath, sqlPath, modo] = process.argv;
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const cfg = {
  server: env.UNITAM_SQL_SERVER,
  database: env.UNITAM_SQL_DATABASE,
  user: env.UNITAM_SQL_USER,
  password: env.UNITAM_SQL_PASSWORD,
  port: +env.UNITAM_SQL_PORT || 1433,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    instanceName: env.UNITAM_SQL_INSTANCE || undefined,
  },
  requestTimeout: 60000,
  pool: { max: 1, min: 1 },
};
const texto = fs.readFileSync(sqlPath, "utf8");
const set = modo === "parseonly" ? "PARSEONLY" : "NOEXEC";
const pool = await new sql.ConnectionPool(cfg).connect();
const t = new sql.Transaction(pool); // una sola conexión física
await t.begin();
try {
  await new sql.Request(t).batch(`SET ${set} ON`);
  const g = await new sql.Request(t).batch("SELECT 1 AS guarda");
  const filas = (g.recordsets ?? []).reduce((a, r) => a + r.length, 0);
  if (filas !== 0) {
    console.error(`ABORTO: ${set} no tomó efecto. No se manda el texto.`);
  } else {
    await new sql.Request(t).batch(texto);
    console.log(`${set}: sin error (${texto.length} caracteres).`);
  }
} catch (e) {
  console.log(`${set}: ERROR ${e.number ?? ""} línea ${e.lineNumber ?? "?"}: ${e.message}`);
} finally {
  try {
    await new sql.Request(t).batch(`SET ${set} OFF`);
  } catch {}
  try {
    await t.rollback();
  } catch {}
  await pool.close();
}
