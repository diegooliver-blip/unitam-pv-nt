import { readFileSync } from "node:fs";
import { FichaClienteDelErp } from "@/lib/erp/contrato-bridge";
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f, "utf8")).datos;
  const r = FichaClienteDelErp.safeParse(d);
  console.log(f, r.success ? "OK" : JSON.stringify(r.error.issues).slice(0, 600));
}
