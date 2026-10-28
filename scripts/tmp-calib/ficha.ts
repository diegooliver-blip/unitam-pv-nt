import { readFileSync } from "node:fs";
import { encabezadoDesdeFicha } from "@/lib/erp/ficha-del-cliente";
const f = JSON.parse(readFileSync(process.argv[2]!, "utf8")).datos;
console.log(JSON.stringify({ regimen: f.regimen, uso: f.usoCfdi }), encabezadoDesdeFicha(f));
