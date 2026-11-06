import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* EL RELEVO DEL LOGOTIPO · lo que sí se puede comprobar en una sola máquina.
 *
 * Aquí se prueba lo que un navegador de verdad puede demostrar: que la subida
 * funciona, que valida, y que no le habla al cliente de la configuración.
 * Lo que NO se puede probar aquí es el defecto que motivó todo esto, y conviene
 * decirlo en voz alta: el fallo aparece cuando el celular y la tablet hablan
 * con instancias distintas del servidor, y en esta prueba hay una sola. Una
 * prueba local siempre pasa, y por eso engaña. El guion de la de verdad está
 * al final de este comentario.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * GUION DE LA PRUEBA EN DISPOSITIVO · celular real, en otra red
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Complementa a «D1 · El QR desde un celular de verdad, en otra red» de
 * `docs/pruebas-en-dispositivo-v36.md`. Lo de aquí es lo que hay que revisar
 * ANTES de correr D1, porque sin esto D1 falla siempre y no por lo que se cree.
 *
 * ── ANTES DE SALIR AL MOSTRADOR: EL ALMACÉN ────────────────────────────────
 *
 * En producción el almacén compartido es el Blob store PRIVADO de Vercel
 * «unitam-relevo-logo», conectado al proyecto: deja BLOB_READ_WRITE_TOKEN en
 * Production, Preview y Development. (Si algún día hay SUPABASE_SERVICE_ROLE_KEY
 * y la migración relevo_logo, Supabase va primero.)
 *
 * CÓMO SE SABE QUE FALTA: las pantallas ya NO lo dicen (DEFINIDO-POR-DIEGO,
 * 2026-10-05). Lo dice el log de funciones de Vercel con una línea
 * «[relevo] El servidor no tiene almacén compartido …» o «[relevo] Vercel
 * Blob está configurado pero no contestó (…)». Si aparece, D1 va a fallar
 * por configuración: arregla eso primero.
 *
 * ── LA PRUEBA ──────────────────────────────────────────────────────────────
 *
 *   0. Celular con WIFI APAGADO y datos móviles encendidos. Es el punto de la
 *      prueba: tiene que estar en otra red.
 *   1. En la tablet, abre `/logotipo` en producción. Comprueba que DEBAJO del
 *      QR no hay ningún recuadro de aviso amarillo (si lo hay, habla de la
 *      dirección del código, no del almacén).
 *   2. Anota la hora y los cuatro últimos caracteres de la dirección que se
 *      muestra bajo el código (esa es la sesión).
 *   3. Escanea con el celular. La página de subida tiene que cargar SIN
 *      recuadro amarillo.
 *   4. Sube una imagen. El celular dice «Enviamos tu logotipo a la tablet».
 *   5. SIN TOCAR LA TABLET, cuenta los segundos hasta que la imagen aparece.
 *   6. Repítelo TRES veces, con tres imágenes distintas, y —esto es nuevo—
 *      deja pasar un par de minutos entre la segunda y la tercera: el fallo
 *      por instancias recicladas necesita que el servidor se enfríe para
 *      aparecer. Tres subidas seguidas pueden caer las tres en la instancia
 *      caliente y pasar sin probar nada.
 *   7. Una cuarta, a propósito, DIEZ MINUTOS DESPUÉS de sacar el código: la
 *      tablet tiene que decir «Este código ya venció» y el arte no debe
 *      llegar. El TTL no es decorativo.
 *
 *   PASA SI: las tres llegaron en menos de 15 segundos, y la cuarta no llegó.
 *   FALLA SI: una no llegó, o tardó más, o la tablet se quedó esperando sin
 *   decir nada, o el celular dijo «No se pudo leer esta imagen» (ese mensaje
 *   ahora SOLO puede salir por el archivo; si sale, la imagen es la culpable).
 *
 *   QUÉ ANOTAR SI FALLA: cuál de las cuatro, cuántos segundos, qué decía la
 *   pantalla del celular al terminar, y si había recuadro amarillo en alguna
 *   de las dos pantallas.
 *
 * ESTA PRUEBA NO SE PUEDE DAR POR PASADA DESDE AQUÍ. Hasta que alguien la
 * corra con el aparato en la mano, el relevo entre dispositivos se reporta
 * como pendiente.
 */

/** Una sesión con la forma que el servidor acepta (`PATRON_SESION`). */
const SESION = "e2eqr0123456789abc";

/** Un PNG de 1×1 de verdad: el celular lo decodifica con `createImageBitmap`
 *  antes de subirlo, así que tiene que ser una imagen real, no un texto. */
const PNG_1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("El relevo del logotipo no le habla al cliente del servidor", () => {
  /* DEFINIDO-POR-DIEGO (2026-10-05): ni el celular ni la tablet enseñan avisos
   * de Supabase, de «almacén no compartido» ni de variables de entorno. Esos
   * motivos van al log del servidor (`console.warn("[relevo] …")`). Esta
   * máquina corre SIN almacén compartido, que es justo el caso que antes
   * pintaba el aviso: si aquí no sale, en ningún lado sale. */
  test("el celular no muestra avisos de Supabase ni del almacén", async ({ page }) => {
    await page.goto(`/subir/${SESION}`);
    await expect(page.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();
    await expect(page.getByTestId("aviso-del-relevo")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/SUPABASE|Supabase|almacén/);
  });

  test("la tablet no menciona Supabase debajo del QR", async ({ page }) => {
    await page.goto("/logotipo");
    await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
    /* El recuadro de alcance puede seguir saliendo (habla de la DIRECCIÓN,
     * p. ej. «localhost no sale de la tablet»), pero nunca del almacén. */
    await expect(page.locator("body")).not.toContainText(/SUPABASE|Supabase/);
  });

  test("la subida funciona y no deja advertencias del almacén", async ({ page }) => {
    await page.goto(`/subir/${SESION}`);
    await expect(page.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();

    await page.locator("input[type=file]").setInputFiles({
      name: "logotipo-del-cliente.png",
      mimeType: "image/png",
      buffer: PNG_1x1,
    });

    /* 2026-11-06 · Antes de subir se pregunta cómo usarla; ninguna opción va
     * marcada y sin respuesta no sube nada. */
    const ventanita = page.getByRole("dialog", { name: /cómo usamos esta imagen/i });
    await expect(ventanita).toBeVisible();
    await expect(ventanita.getByRole("img")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /enviamos tu logotipo a la tablet/i }),
    ).toHaveCount(0);
    await expect(ventanita.getByRole("button", { name: /limpie y recorte/i })).not.toBeFocused();
    await expect(ventanita.getByRole("button", { name: /como la subí/i })).not.toBeFocused();
    await ventanita.getByRole("button", { name: /como la subí/i }).click();
    await expect(ventanita).toBeHidden();

    /* Que llegue aquí demuestra que las funciones de servidor arrancan y que
     * `publicarLogo` validó formato y tamaño y guardó el arte. */
    /* F2: el título ya no promete que «llegó»; dice que se envió. */
    await expect(
      page.getByRole("heading", { name: /enviamos tu logotipo a la tablet/i }),
    ).toBeVisible();
    await expect(page.getByTestId("relevo-no-compartido")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/SUPABASE|Supabase/);
  });
});

test.describe("¿La limpiamos o así? (Diego, 2026-11-06)", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("cada imagen pregunta, una por una, a ancho de celular", async ({ page }) => {
    await page.goto(`/subir/${SESION}b`);
    await page.locator("input[type=file]").setInputFiles([
      { name: "uno.png", mimeType: "image/png", buffer: PNG_1x1 },
      { name: "dos.png", mimeType: "image/png", buffer: PNG_1x1 },
    ]);
    const ventanita = page.getByRole("dialog", { name: /cómo usamos esta imagen/i });
    await expect(ventanita.getByRole("img", { name: /uno\.png/ })).toBeVisible();
    /* Cabe en 360 px: ningún botón se sale de la pantalla. */
    for (const nombre of [/limpie y recorte/i, /como la subí/i]) {
      const caja = (await ventanita.getByRole("button", { name: nombre }).boundingBox())!;
      expect(caja.x).toBeGreaterThanOrEqual(0);
      expect(caja.x + caja.width).toBeLessThanOrEqual(360);
      expect(caja.height).toBeGreaterThanOrEqual(44);
    }
    await ventanita.getByRole("button", { name: /limpie y recorte/i }).click();
    await expect(ventanita.getByRole("img", { name: /dos\.png/ })).toBeVisible();
    await ventanita.getByRole("button", { name: /como la subí/i }).click();
    await expect(
      page.getByRole("heading", { name: /enviamos 2 logotipos a la tablet/i }),
    ).toBeVisible();
  });
});
