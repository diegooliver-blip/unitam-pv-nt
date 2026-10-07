import { cargarEnvLocal } from "../bridge/config";
import {
  SCOPES,
  emitirLlave,
  listarLlaves,
  revocarLlave,
  rotarLlave,
  rutaDelAlmacen,
  type Scope,
} from "../bridge/llaves";

/* CLI de API keys del bridge (api/v1).
 *
 *   npm run erp:keys -- crear --nombre "Vercel prod" --scopes clientes:buscar,precios:leer --sucursal NORTE --dias 90 --rpm 120
 *   npm run erp:keys -- listar
 *   npm run erp:keys -- revocar <id>
 *   npm run erp:keys -- rotar <id>
 *
 * El secreto se imprime UNA sola vez al crear o rotar. En el almacén sólo queda su HMAC.
 */

cargarEnvLocal();

function opcion(args: string[], nombre: string): string | undefined {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 ? args[i + 1] : undefined;
}
function todas(args: string[], nombre: string): string[] {
  const salida: string[] = [];
  args.forEach((a, i) => {
    if (a === `--${nombre}` && args[i + 1]) salida.push(...args[i + 1]!.split(","));
  });
  return salida.map((x) => x.trim()).filter(Boolean);
}

function mostrarSecreto(secreto: string) {
  console.log("\n  ATENCIÓN: este es el ÚNICO momento en que se muestra el secreto.");
  console.log(
    "  Cópialo ahora al lugar donde vivirá (p. ej. ERP_API_KEY en el servidor). No se puede recuperar.\n",
  );
  console.log(`  ${secreto}\n`);
}

function ayuda(): never {
  console.log(`Uso:
  erp:keys crear --nombre <texto> --scopes a,b [--sucursal X[,Y]] [--dias 90] [--rpm 120]
  erp:keys listar
  erp:keys revocar <id>
  erp:keys rotar <id>
Scopes: ${SCOPES.join(", ")}
Almacén: ${rutaDelAlmacen()}`);
  process.exit(1);
}

function main() {
  const [comando, ...args] = process.argv.slice(2);
  switch (comando) {
    case "crear": {
      const nombre = opcion(args, "nombre");
      const scopes = todas(args, "scopes") as Scope[];
      if (!nombre || scopes.length === 0) ayuda();
      const dias = opcion(args, "dias");
      const rpm = opcion(args, "rpm");
      const { registro, secreto } = emitirLlave({
        nombre,
        scopes,
        sucursales: todas(args, "sucursal"),
        dias: dias ? Number(dias) : undefined,
        rpm: rpm ? Number(rpm) : undefined,
      });
      console.log(`Llave creada: ${registro.id} · ${registro.nombre} · vence ${registro.expira}`);
      console.log(`  scopes: ${registro.scopes.join(", ")}`);
      console.log(
        `  sucursales: ${registro.sucursales.join(", ") || "(todas)"} · rpm ${registro.rpm}`,
      );
      mostrarSecreto(secreto);
      return;
    }
    case "listar": {
      const llaves = listarLlaves();
      if (llaves.length === 0) console.log(`Sin llaves en ${rutaDelAlmacen()}`);
      const ahora = Date.now();
      for (const l of llaves) {
        const estado = l.revocada
          ? "REVOCADA"
          : Date.parse(l.expira) <= ahora
            ? "VENCIDA"
            : "activa";
        console.log(
          `${l.id}  ${estado.padEnd(8)}  ${l.nombre}  vence ${l.expira}  rpm ${l.rpm}  ` +
            `suc ${l.sucursales.join(",") || "todas"}  último uso ${l.ultimoUso ?? "nunca"}\n    ${l.scopes.join(", ")}`,
        );
      }
      return;
    }
    case "revocar": {
      const id = args[0];
      if (!id) ayuda();
      console.log(revocarLlave(id) ? `Llave ${id} revocada.` : `No existe la llave ${id}.`);
      return;
    }
    case "rotar": {
      const id = args[0];
      if (!id) ayuda();
      const { registro, secreto, viejaExpira } = rotarLlave(id);
      console.log(`Llave nueva: ${registro.id} · vence ${registro.expira}`);
      console.log(
        `La llave ${id} sigue válida hasta ${viejaExpira}; cambia el secreto antes de esa fecha.`,
      );
      mostrarSecreto(secreto);
      return;
    }
    default:
      ayuda();
  }
}

try {
  main();
} catch (e) {
  console.error(`Error: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
