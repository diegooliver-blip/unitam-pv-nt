import { expect, test } from "@playwright/test";

/* EL RELEVO DEL LOGOTIPO · lo que sí se puede comprobar en una sola máquina.
 *
 * Aquí se prueba lo que un navegador de verdad puede demostrar: que la subida
 * funciona, que valida, y —sobre todo— QUE CUANDO NO PUEDE FUNCIONAR LO DICE.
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
 * ── ANTES DE SALIR AL MOSTRADOR: LAS CUATRO VARIABLES ──────────────────────
 *
 * En el entorno del despliegue (Vercel → Settings → Environment Variables)
 * tienen que existir, para Production Y para Preview:
 *
 *   · SUPABASE_URL                     ← el servidor escribe y lee la tabla
 *   · SUPABASE_SERVICE_ROLE_KEY        ← la tabla solo la toca service_role
 *   · VITE_SUPABASE_URL                ← el navegador, para saber que SÍ hay
 *   · VITE_SUPABASE_PUBLISHABLE_KEY      almacén y no advertir de más
 *
 * Y la migración `supabase/migrations/…_relevo_logo.sql` aplicada.
 *
 * CÓMO SE SABE QUE FALTAN, sin entrar al panel:
 *
 *   1. El build lo grita: «[seguridad] Sin SUPABASE_URL/VITE_SUPABASE_URL:
 *      connect-src queda en 'self' y el navegador bloqueará las llamadas a
 *      Supabase». Búscalo en el log del despliegue.
 *   2. La tablet lo dice en el recuadro de aviso debajo del QR, nombrando las
 *      variables.
 *   3. El celular lo dice al abrir `/subir/…`, antes de pedir la foto.
 *
 * Si alguna de las tres aparece, D1 va a fallar por configuración. Arregla eso
 * primero; no hay nada que depurar en el código.
 *
 * ── LA PRUEBA ──────────────────────────────────────────────────────────────
 *
 *   0. Celular con WIFI APAGADO y datos móviles encendidos. Es el punto de la
 *      prueba: tiene que estar en otra red.
 *   1. En la tablet, abre `/logotipo` en producción. Comprueba que DEBAJO del
 *      QR no hay ningún recuadro de aviso amarillo. Si lo hay, léelo: dice
 *      exactamente qué falta.
 *   2. Anota la hora y los cuatro últimos caracteres de la dirección que se
 *      muestra bajo el código (esa es la sesión).
 *   3. Escanea con el celular. La página de subida tiene que cargar SIN
 *      recuadro amarillo.
 *   4. Sube una imagen. El celular dice «Listo, tu logo ya llegó a la tablet».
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

test.describe("El relevo del logotipo dice la verdad sobre sí mismo", () => {
  test("el celular avisa ANTES de pedir la foto cuando el arte no tiene dónde caer", async ({
    page,
  }) => {
    await page.goto(`/subir/${SESION}`);
    await expect(page.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();

    /* En esta máquina no hay Supabase configurado, así que el relevo cae al
     * respaldo en memoria. Eso funciona aquí y NO funciona en la sucursal: la
     * pantalla tiene que decirlo antes de que el cliente busque su logotipo en
     * la galería, no después de subirlo. */
    const aviso = page.getByTestId("aviso-del-relevo");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("SUPABASE_URL");
    await expect(aviso).toContainText("SUPABASE_SERVICE_ROLE_KEY");
  });

  test("la tablet lo dice en el mismo renglón donde ya dice hasta dónde llega el código", async ({
    page,
  }) => {
    await page.goto("/logotipo");
    await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

    /* UN SOLO SITIO QUE MIRAR. El recuadro que ya existía para «esta dirección
     * no sale de la tablet» es el mismo que dice «y además no hay dónde dejar
     * el arte». Un segundo aviso en otra esquina sería un aviso que nadie
     * mira. */
    const aviso = page.getByTestId("alcance-del-codigo");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("SUPABASE_URL");
  });

  test("la subida funciona, y una subida que no va a llegar no se festeja en silencio", async ({
    page,
  }) => {
    await page.goto(`/subir/${SESION}`);
    await expect(page.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();

    await page.locator("input[type=file]").setInputFiles({
      name: "logotipo-del-cliente.png",
      mimeType: "image/png",
      buffer: PNG_1x1,
    });

    /* Que llegue aquí demuestra tres cosas de una: las funciones de servidor
     * arrancan, `publicarLogo` validó formato y tamaño, y el arte quedó
     * guardado. */
    /* Sin almacén compartido no se afirma «ya llegó»: se dice «lo enviamos». */
    await expect(page.getByRole("heading", { name: /lo enviamos a la tablet/i })).toBeVisible();

    /* Y demuestra la cuarta, que es la que costó media hora: «listo» no es lo
     * mismo que «llegó». Sin almacén compartido esto se guardó en la memoria
     * de una instancia, y se dice. */
    const advertencia = page.getByTestId("relevo-no-compartido");
    await expect(advertencia).toBeVisible();
    await expect(advertencia).toContainText(/avísale a quien te atiende/i);
  });
});
