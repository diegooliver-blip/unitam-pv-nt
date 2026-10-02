import { porqueDe } from "@/lib/porque-del-ajuste";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* EL PORQUÉ DE LA BITÁCORA · se prueba contra renglones REALES, tal como los
 * escribe `logo-imagen.ts` (con cifras que cambian, porque así los emparienta
 * `porqueDe` en producción: por patrón, no por igualdad). */

console.log("\n— Paso 1: recepción, sin respaldo porque no hay nada que citar —");
{
  const r = porqueDe("Imagen recibida, 1200 × 900 px");
  comprobar("se declara sin-respaldo", r.clase === "sin-respaldo");
  comprobar("no trae porque inventado", !("porque" in r));
}

console.log("\n— Paso 2: observaciones escritas, decisión nuestra —");
for (const linea of [
  "Se atendieron las 2 observaciones",
  "Ninguna de las 3 observaciones se pudo atender",
  "Se atendieron 1 de 3 observaciones",
]) {
  const r = porqueDe(linea);
  comprobar(`«${linea}» es decision-nuestra`, r.clase === "decision-nuestra", linea);
  if (r.clase === "decision-nuestra") {
    comprobar("dice que el ERP no interpreta instrucciones escritas", r.porque.includes("ERP"));
  }
}

console.log("\n— Paso 3: lienzo de trabajo de 350 px, regla del ERP con cita —");
{
  const r = porqueDe("Llevada al lienzo de trabajo: 350 × 262 px");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp") {
    comprobar("cita UscManualMedidas.cs:202", r.cita.includes("UscManualMedidas.cs:202"));
    comprobar("explica por qué (resolución de la foto)", r.porque.length > 20);
  }
}

console.log("\n— Paso 4: separar el fondo, las tres variantes son decisión nuestra —");
for (const linea of [
  "El arte ya venía recortado del fondo",
  "Se le quitó el fondo siguiéndolo desde las orillas, sin tocar los claros de adentro",
  "Se separó el logotipo del fondo por color de las esquinas",
]) {
  const r = porqueDe(linea);
  comprobar(`«${linea}» es decision-nuestra`, r.clase === "decision-nuestra", linea);
  if (r.clase === "decision-nuestra") {
    comprobar("cita el hallazgo del reporte (00-REPORTE.md)", r.porque.includes("00-REPORTE.md"));
  }
}

console.log("\n— Paso 5: trazar el contorno, decisión nuestra —");
for (const linea of [
  "Contorno trazado con 84 puntos",
  "Se encontraron 2 piezas sueltas y se rodearon todas con 112 puntos",
]) {
  const r = porqueDe(linea);
  comprobar(`«${linea}» es decision-nuestra`, r.clase === "decision-nuestra", linea);
}

console.log("\n— Paso 6: recorte al recuadro, regla del ERP (mismo botón Recortar) —");
{
  const r = porqueDe("Recortado a 640 × 480 px, sin el margen vacío");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp") {
    comprobar("cita ManualMedidasEditor.cs:2495-2522", r.cita.includes("2495-2522"));
  }
}

console.log("\n— Paso 7: posición elegida, regla del ERP (ValidaExcedeMedidas) —");
{
  const r = porqueDe("Posicion elegida: pecho izquierdo · hasta 13 cm");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp")
    comprobar("cita ManualMedidasEditor.cs:684-713", r.cita.includes("684-713"));
}

console.log("\n— Paso 8: aro más chico donde cabe, regla del ERP (listArosPosc.Min) —");
for (const linea of [
  "Se monta en el aro de 13 cm, el mas chico donde el logotipo cabe en esta posicion",
  "Se monta en el aro de 13 cm, el mas chico donde cabe",
]) {
  const r = porqueDe(linea);
  comprobar(`«${linea}» es regla-del-erp`, r.clase === "regla-del-erp", linea);
  if (r.clase === "regla-del-erp")
    comprobar("cita 00-REPORTE.md", r.cita.includes("00-REPORTE.md"));
}

console.log("\n— Paso 9: el encaje que achica el arte, decisión nuestra (el ERP solo rechaza) —");
{
  const r = porqueDe("Se redujo al 84 % para que quepa en el aro de 13 cm: queda en 9.1 × 9.1 cm.");
  comprobar("es decision-nuestra", r.clase === "decision-nuestra");
  if (r.clase === "decision-nuestra")
    comprobar("dice que el ERP nunca achica", r.porque.includes("nunca achica"));
}

console.log(
  "\n— Pasos 8b, 9b, 9c: aro máximo de la posición, agrandar y aviso de resolución (decisión del 2026-10-02) —",
);
for (const linea of [
  "Se monta en el aro de 13 cm, el mas grande que admite esta posicion",
  "Se agrandó al 294 % para llenar el aro de 13 cm: queda en 9.1 × 9.1 cm.",
  "El arte llegó con poca resolución para este tamaño (11 px por cm; se recomiendan al menos 30): se agrandó igual, pero puede verse borroso al bordar.",
]) {
  const r = porqueDe(linea);
  comprobar(`«${linea.slice(0, 40)}…» es decision-nuestra`, r.clase === "decision-nuestra", linea);
}
{
  const r = porqueDe("El arte llegó con poca resolución para este tamaño (11 px por cm)");
  comprobar(
    "el umbral de resolución se declara pendiente",
    r.clase === "decision-nuestra" && !!r.pendiente,
  );
}

console.log("\n— Paso 10: medida truncada a un decimal, regla del ERP —");
{
  const r = porqueDe("Medido: 9.1 × 9.1 cm en el aro 13");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp")
    comprobar(
      "cita Truncate y CalculaMedida",
      r.cita.includes("Truncate") && r.cita.includes("CalculaMedida"),
    );
}

console.log("\n— Paso 11: clave del tamaño autoasignada, regla del ERP —");
{
  const r = porqueDe("Clave del tamano: LG001A");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp")
    comprobar("cita AccionesLogotipos.cs:1361-1367", r.cita.includes("1361-1367"));
}

console.log("\n— Paso 12: hilos propuestos, regla del ERP (ColorThief real) —");
{
  const r = porqueDe("5 colores de hilo propuestos");
  comprobar("es regla-del-erp", r.clase === "regla-del-erp");
  if (r.clase === "regla-del-erp")
    comprobar("cita GetColorPalette", r.cita.includes("GetColorPalette"));
}

console.log("\n— Paso 13: el PNG final, y por qué su respaldo cambió de clase —");
{
  /* ESTE PASO CAMBIÓ DE BANDO, Y ESE ES EL PUNTO.
   *
   * Cuando se escribió, el paso salía como "JPG aplanado sobre blanco" y era
   * una DECISIÓN NUESTRA con un pendiente colgando: el ERP no quita fondos, y
   * el color contra el que aplanábamos no estaba confirmado con Bordado.
   *
   * Después se midió el arte que el ERP YA TIENE digitalizado en producción, y
   * resultó ser PNG con alfa, fondo transparente y margen cero. O sea que no
   * había que confirmar ningún color de aplanado: no se aplana. El paso pasó a
   * estar respaldado por evidencia de campo, y el pendiente desapareció porque
   * la pregunta que lo sostenía dejó de existir.
   *
   * Se comprueban las DOS formas del renglón —la vieja y la nueva— porque un
   * pedido guardado antes del cambio sigue trayendo la palabra JPG en su
   * bitácora, y su porqué tiene que seguir apareciendo. */
  for (const renglon of [
    "Preparado el PNG del sistema: 640 × 480 px, con fondo transparente y margen cero",
    "Preparado el JPG del sistema: 640 × 480 px, sin fondo y sin transparencia",
  ]) {
    const r = porqueDe(renglon);
    comprobar(`está respaldado por el ERP — ${renglon.slice(13, 16)}`, r.clase === "regla-del-erp");
    if (r.clase === "regla-del-erp") {
      comprobar(
        "y la cita es la medición del arte real, no una regla inventada",
        r.cita.includes("blob de producción") && /\d{3} archivos/.test(r.cita),
        r.cita.slice(0, 60),
      );
    }
  }
}

console.log("\n— Un renglón que no existe en la bitácora real: sin respaldo, no se inventa nada —");
{
  const r = porqueDe("Este renglón no lo escribe logo-imagen.ts");
  comprobar("cae en sin-respaldo por default", r.clase === "sin-respaldo");
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} aserciones fallaron.\n`);
process.exit(fallas === 0 ? 0 : 1);
