/* LA GUARDA DE SOLO LECTURA (v41 · 7-A) · el bridge nunca escribe en el ERP.
 *
 * La lista blanca de SP no basta: el nombre de un SP no garantiza lo que hace,
 * y la versión que corre en producción puede no ser la del checkout del SVN
 * (mapa-erp.md lo advierte en R2.1 y R7). Por eso, antes de ejecutar un SP por
 * primera vez, el bridge lee su definición REAL de `sys.sql_modules` y la pasa
 * por esta guarda. Si escribe en una tabla que no sea temporal (`#tabla`) o
 * variable de tabla (`@tabla`), no se ejecuta. El veredicto se cachea.
 *
 * Lo que se permite, porque no toca datos del ERP:
 *   - INSERT / UPDATE / DELETE / TRUNCATE / DROP / CREATE sobre `#tabla` o `@tabla`
 *     (spu_ConsultaArticulo.sql:21-40 llena `#ValidaExi_1` y `#Plan`).
 *   - UPDATE con alias cuando el alias resuelve a una temporal:
 *     `Update a Set ... From #Plan a` (spu_ConsultaArticulo.sql:39-40).
 *   - `INSERT INTO #x EXEC otro_sp`: el SP anidado se devuelve en `llamadas` y
 *     quien usa la guarda lo revisa también (spu_PedidoPartida_Sel llama a
 *     spu_SucursalLib así).
 * Lo que se rechaza siempre: SQL dinámico (`EXEC (@sql)`, `sp_executesql`),
 * `SELECT ... INTO tabla_real`, ALTER/CREATE de objetos que no sean temporales.
 * Las funciones (`fncPlaneado`) no se revisan: SQL Server no deja que una
 * función escriba.
 */

export interface VeredictoDeLectura {
  ok: boolean;
  /** Por qué se rechazó, con la sentencia que lo causó. `null` si pasó. */
  motivo: string | null;
  /** SP que este SP ejecuta: también deben pasar la guarda. */
  llamadas: string[];
}

const ESCRITURA = /\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|DROP|ALTER|CREATE)\b/gi;

/** Quita comentarios y el contenido de las cadenas, para que una palabra
 *  dentro de un comentario o de un texto no cuente como sentencia. */
export function limpiarSql(def: string): string {
  return def
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/N?'(?:[^']|'')*'/g, "''");
}

function esTemporal(objetivo: string | undefined): boolean {
  if (!objetivo) return false;
  const t = objetivo.replace(/^\[|\]$/g, "");
  return t.startsWith("#") || t.startsWith("@");
}

/** `UPDATE a SET ... FROM #Plan a`: busca a qué tabla apunta el alias. */
function resolverAlias(resto: string, alias: string): string | undefined {
  const a = alias.replace(/[[\]]/g, "").replace(/[.*+?^${}()|\\]/g, "\\$&");
  const re = new RegExp(
    `\\b(?:FROM|JOIN)\\s+([#@]?[\\w.\\[\\]]+)\\s+(?:AS\\s+)?\\[?${a}\\]?(?![\\w])`,
    "i",
  );
  return re.exec(resto.slice(0, 2000))?.[1];
}

function palabra(texto: string, desde: number): { valor: string; fin: number } | null {
  const m = /^\s*([#@]?[\w.[\]]+)/.exec(texto.slice(desde));
  return m?.[1] ? { valor: m[1], fin: desde + m[0].length } : null;
}

export function revisarSoloLectura(definicion: string): VeredictoDeLectura {
  const llamadas = new Set<string>();
  let sql = limpiarSql(definicion);

  // El encabezado `CREATE PROC[EDURE] nombre` (o ALTER) es el SP mismo, no una escritura.
  sql = sql.replace(/^\s*(?:CREATE|ALTER)\s+(?:OR\s+ALTER\s+)?PROC(?:EDURE)?\b/i, " ");

  const rechazo = (motivo: string): VeredictoDeLectura => ({
    ok: false,
    motivo,
    llamadas: [...llamadas],
  });

  if (/\bsp_executesql\b/i.test(sql) || /\bEXEC(?:UTE)?\s*\(/i.test(sql)) {
    return rechazo("usa SQL dinámico (EXEC(...) o sp_executesql): no se puede revisar");
  }
  if (/\b(?:OPENQUERY|OPENROWSET|OPENDATASOURCE)\b/i.test(sql)) {
    return rechazo("consulta servidores externos (OPENQUERY/OPENROWSET)");
  }

  // SP anidados: `EXEC nombre` / `EXECUTE nombre` (con o sin `@r =`).
  for (const m of sql.matchAll(/\bEXEC(?:UTE)?\s+(?:@\w+\s*=\s*)?([\w.[\]]+)/gi)) {
    const nombre = (m[1] ?? "").replace(/[[\]]/g, "").split(".").pop() ?? "";
    if (nombre) llamadas.add(nombre);
  }

  // `SELECT ... INTO tabla` crea una tabla real si no es temporal.
  for (const m of sql.matchAll(/\bINTO\s+([#@]?[\w.[\]]+)/gi)) {
    if (!esTemporal(m[1])) return rechazo(`escribe en ${m[1]} (INTO)`);
  }

  for (const m of sql.matchAll(ESCRITURA)) {
    const verbo = (m[1] ?? "").toUpperCase();
    const inicio = (m.index ?? 0) + (m[0]?.length ?? 0);
    const resto = sql.slice(inicio);
    let p = palabra(sql, inicio);
    const sig = () => (p ? palabra(sql, p.fin) : null);

    switch (verbo) {
      case "INSERT": {
        if (p && /^INTO$/i.test(p.valor)) p = sig();
        if (!esTemporal(p?.valor)) return rechazo(`INSERT en ${p?.valor ?? "?"}`);
        break;
      }
      case "UPDATE": {
        if (p && /^STATISTICS$/i.test(p.valor)) return rechazo("UPDATE STATISTICS");
        if (esTemporal(p?.valor)) break;
        const real = p ? resolverAlias(resto, p.valor) : undefined;
        if (!esTemporal(real)) return rechazo(`UPDATE en ${real ?? p?.valor ?? "?"}`);
        break;
      }
      case "DELETE": {
        if (p && /^FROM$/i.test(p.valor)) p = sig();
        if (esTemporal(p?.valor)) break;
        const real = p ? resolverAlias(resto, p.valor) : undefined;
        if (!esTemporal(real)) return rechazo(`DELETE en ${real ?? p?.valor ?? "?"}`);
        break;
      }
      case "MERGE": {
        if (p && /^INTO$/i.test(p.valor)) p = sig();
        if (!esTemporal(p?.valor)) return rechazo(`MERGE en ${p?.valor ?? "?"}`);
        break;
      }
      case "TRUNCATE":
      case "DROP":
      case "ALTER": {
        if (!p || !/^TABLE$/i.test(p.valor)) return rechazo(`${verbo} ${p?.valor ?? ""}`.trim());
        p = sig();
        if (p && /^IF$/i.test(p.valor)) p = palabra(sql, (sig()?.fin ?? p.fin) as number);
        if (!esTemporal(p?.valor)) return rechazo(`${verbo} TABLE ${p?.valor ?? "?"}`);
        break;
      }
      case "CREATE": {
        if (p && /^TABLE$/i.test(p.valor)) {
          p = sig();
          if (!esTemporal(p?.valor)) return rechazo(`CREATE TABLE ${p?.valor ?? "?"}`);
          break;
        }
        // CREATE [UNIQUE] [CLUSTERED|NONCLUSTERED] INDEX nombre ON #tabla
        const idx =
          /^\s*(?:UNIQUE\s+)?(?:(?:NON)?CLUSTERED\s+)?INDEX\s+[\w[\]]+\s+ON\s+([#@]?[\w.[\]]+)/i.exec(
            resto,
          );
        if (idx && esTemporal(idx[1])) break;
        return rechazo(`CREATE ${p?.valor ?? "?"}`);
      }
    }
  }

  return { ok: true, motivo: null, llamadas: [...llamadas] };
}

/** La guarda con memoria: lee cada definición una vez, revisa también los SP
 *  anidados y recuerda el veredicto mientras el proceso viva. */
export class GuardaDeSoloLectura {
  private readonly veredictos = new Map<string, VeredictoDeLectura>();

  constructor(private readonly leerDefinicion: (sp: string) => Promise<string | null>) {}

  async revisar(sp: string, profundidad = 0): Promise<VeredictoDeLectura> {
    const clave = sp.toLowerCase();
    const previo = this.veredictos.get(clave);
    if (previo) return previo;

    let veredicto: VeredictoDeLectura;
    const def = await this.leerDefinicion(sp);
    if (!def) {
      // Sin permiso VIEW DEFINITION, SP cifrado o inexistente: por precaución, no.
      veredicto = {
        ok: false,
        motivo: "no se pudo leer su definición (¿existe? ¿permiso VIEW DEFINITION?)",
        llamadas: [],
      };
    } else {
      veredicto = revisarSoloLectura(def);
      if (veredicto.ok) {
        for (const anidado of veredicto.llamadas) {
          if (profundidad >= 3) {
            veredicto = {
              ...veredicto,
              ok: false,
              motivo: `anidamiento demasiado profundo (${anidado})`,
            };
            break;
          }
          const v = await this.revisar(anidado, profundidad + 1);
          if (!v.ok) {
            veredicto = { ...veredicto, ok: false, motivo: `llama a ${anidado}, que ${v.motivo}` };
            break;
          }
        }
      }
    }
    this.veredictos.set(clave, veredicto);
    return veredicto;
  }

  /** Cuántas definiciones se han leído (para probar que el veredicto se cachea). */
  get revisados(): number {
    return this.veredictos.size;
  }
}
