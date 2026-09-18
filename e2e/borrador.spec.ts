import { expect, test } from "@playwright/test";
import { cruzarUmbral, entrar } from "./entrar";

/* El borrador · que una recarga no borre el trabajo.
 *
 * Es la prueba que más importa de esta suite: el escenario que reproduce es
 * exactamente el que perdía un pedido de veinte renglones en mostrador.
 */

test("un pedido a medias sobrevive la recarga y se ofrece retomarlo", async ({ page }) => {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /ya es cliente/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page
    .getByPlaceholder(/nombre|cliente/i)
    .first()
    .fill("DIEGO CARTAGENA");
  await page.waitForTimeout(600); // el guardado va con cada cambio

  await page.reload();
  /* La recarga devuelve la tablet a su pantalla en reposo: el umbral no es un
   * estado que se guarde, es como arranca `/` siempre. Por eso se vuelve a
   * cruzar aqui y despues de cada recarga de este archivo -es lo que haria
   * quien retoma el pedido en la tablet que se reinicio-. */
  await cruzarUmbral(page);

  await expect(page.getByText(/qued[oó] un pedido a medias/i)).toBeVisible();
  await expect(page.getByText(/DIEGO CARTAGENA/i)).toBeVisible();

  /* Retomar devuelve el pedido, no una pantalla: lo que se comprueba es que el
   * dato capturado siga escrito en la ficha —el nombre, con la clave que le
   * cuelga— y no que reaparezca tal formulario, que ya cambió una vez. */
  await page.getByRole("button", { name: /retomar ese pedido/i }).click();
  await expect(page.getByText(/DIEGO CARTAGENA/i).first()).toBeVisible();
});

test("descartar el borrador lo borra de la tablet", async ({ page }) => {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await page.getByRole("button", { name: /ya es cliente/i }).click();
  await page
    .getByPlaceholder(/nombre|cliente/i)
    .first()
    .fill("CLIENTE PASAJERO");
  await page.waitForTimeout(600);

  await page.reload();
  await cruzarUmbral(page);
  await page.getByRole("button", { name: /descartarlo/i }).click();
  await expect(page.getByText(/qued[oó] un pedido a medias/i)).toHaveCount(0);

  // Y no vuelve tras otra recarga: se borró, no se ocultó.
  await page.reload();
  await cruzarUmbral(page);
  await expect(page.getByText(/qued[oó] un pedido a medias/i)).toHaveCount(0);
});

test("la firma no se restaura con el borrador", async ({ page }) => {
  await entrar(page);
  const guardado = await page.evaluate(() => {
    localStorage.setItem(
      "unitam:borrador",
      JSON.stringify({
        v: 1,
        en: Date.now(),
        encabezado: {
          cliente: "PRUEBA FIRMA",
          clienteClave: "",
          rfc: "",
          correo: "",
          telefono: "",
          ordenCompra: "",
          agente: "",
          sucursal: "EJERCITO",
          lista: "MENUDEO",
          condicionPago: "",
          tipoDocumento: "",
          montoApartado: 0,
          registrado: true,
          regimenFiscal: "",
          usoCfdi: "",
          tipoPersona: "",
        },
        opciones: {
          surtirParcial: true,
          prendasDanadas: false,
          todoMC: false,
          ivaDesglosado: true,
          incluirLogo: true,
          incluirCinta: false,
        },
        partidas: [],
        entrega: {
          tipo: "TIENDA",
          calle: "",
          numExt: "",
          numInt: "",
          colonia: "",
          codigoPostal: "",
          municipio: "",
          estado: "",
          referencia: "",
          telefono: "",
          paqueteria: "TIENDA",
        },
        observaciones: "",
      }),
    );
    return localStorage.getItem("unitam:borrador") !== null;
  });
  expect(guardado).toBe(true);

  await page.reload();
  await cruzarUmbral(page);
  await expect(page.getByText(/habr[áa] que volver a firmar/i)).toBeVisible();
});
