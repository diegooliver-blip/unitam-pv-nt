/* Eval: restricciones del logotipo (conocimiento/negocio/restricciones-logotipos.md). */
import { readFileSync } from "node:fs";
import { adaptarLogotipos } from "../../bridge/adaptadores";
import { SP_PERMITIDOS } from "../../bridge/sql";
import { revisarSoloLectura } from "../../bridge/guarda";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { LogotipoDelCliente } from "../../src/lib/erp/contrato-bridge";
import {
  anchoParaTextoCm,
  aInicialMayuscula,
  avisoDeLogoExistente,
  idTamanoSegunGrid,
  ordenarLogosDelCliente,
  textoCabe,
} from "../../src/lib/restricciones-logotipo";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

const fx = JSON.parse(readFileSync("bridge/fixtures/spu_pvCatLogotipos_Grd.json", "utf8"));
const logos = adaptarLogotipos(fx.recordsets);
ok(
  logos.every((l) => LogotipoDelCliente.safeParse(l).success),
  "adaptador cumple el contrato",
);
ok(logos[0]?.claveTamano === "LG001A" && logos[0]?.idTamano === 4, "AC148 = LG001A chico (4)");
ok("spu_pvCatLogotipos_Grd" in SP_PERMITIDOS, "SP en la lista blanca");
ok(
  revisarSoloLectura(
    "create proc x as select a into #TmpLogosGrd from pvcatlogotipos; select * from #TmpLogosGrd",
  ).ok,
  "la guarda acepta SELECT INTO #temporal",
);
ok(avisoDeLogoExistente(logos[1]!) === "Tamaño fuera de catálogo", "fotobotón: IdTamano 0 avisa");
ok(avisoDeLogoExistente(logos[0]!) === null, "logo normal: sin aviso");
ok(ordenarLogosDelCliente([...logos].reverse())[0]?.clave === "AC148", "orden estable por clave");
ok(idTamanoSegunGrid("LG020A", 4) === 0, "LG020A (gorra 3D) no reporta IdTamano");
ok(idTamanoSegunGrid("LG001X", 1) === 0, "Extra Grande (1) no reporta IdTamano");
ok(idTamanoSegunGrid("LG001A", 4) === 4, "Chico reporta 4");
ok(anchoParaTextoCm({ ancho: null, diametro: null }) === 13, "sin medida: 13 cm");
ok(anchoParaTextoCm({ ancho: null, diametro: 9 }) === 9, "sin ancho: diámetro");
ok(textoCabe(120, 10, { ancho: 13, diametro: null }), "130 mm caben en 13 cm");
ok(!textoCabe(125, 10, { ancho: 13, diametro: null }), "135 mm no caben en 13 cm");
ok(aInicialMayuscula("JUAN pérez") === "Juan Pérez", "letra script: Mayúscula Inicial");

// Servicio en modo simulado: valida parámetros y filtra por cliente.
const svc = crearServicio({ ejecutor: new EjecutorSimulado(), simulado: true } as never);
const r400 = await svc.logotiposDelCliente({});
ok(r400.status === 400, "sin cliente ni búsqueda: 400");
const r = await svc.logotiposDelCliente({ cliente: "hotelromanop" });
const datos = (r.cuerpo as { datos: unknown[] }).datos;
ok(r.status === 200 && datos.length === 1, "filtra por cliente (1 logo)");

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
