-- EL RELEVO DEL LOGOTIPO · la mesa donde el celular deja el arte y la tablet
-- lo recoge.
--
-- ── POR QUÉ ESTA TABLA EXISTE ───────────────────────────────────────────────
--
-- `src/lib/relay-logo.ts` guardaba la imagen en un `Map` de la memoria del
-- proceso. En desarrollo hay un solo proceso y funciona; en producción el POST
-- del celular y el GET de la tablet pueden caer en instancias distintas —y las
-- instancias se reciclan—, así que el arte se subía y no llegaba nunca. No era
-- un defecto de red ni de permisos: era que el almacén no se compartía.
--
-- ── POR QUÉ UNA TABLA Y NO STORAGE ──────────────────────────────────────────
--
-- Lo que viaja ya es una `data:` URL: el celular comprime en el navegador y lo
-- que sube es texto. Con una tabla eso es UN viaje de ida y UN viaje de vuelta,
-- el barrido por TTL es un `DELETE`, y el arte no sobrevive a su sesión. Con
-- Storage harían falta un bucket, una URL firmada, un segundo fetch para
-- traerse el binario y una regla de ciclo de vida para que el objeto no
-- sobreviva al pedido. Storage es mejor cuando el archivo es grande y dura; el
-- relevo es pequeño y dura diez minutos.
--
-- ── EL CONTRATO QUE ESTA TABLA TIENE QUE RESPETAR ───────────────────────────
--
--   · La sesión es aleatoria, de un solo uso, y es LO ÚNICO que separa el arte
--     de un cliente de la tablet de otra sucursal.
--   · Diez minutos de vida (`TTL_MS` en `relay-logo.ts`).
--   · Cuatro MB como tope, revalidados en el servidor.
--   · Lista blanca de MIME, que vive en `formato-para-el-erp.ts`.
--
-- Nada de eso se vuelve a escribir aquí. El formato de la sesión lo decide
-- `PATRON_SESION` (`destino-de-subida.ts`) y lo aplica `sesionValida` antes de
-- tocar esta tabla: un `CHECK` con el mismo patrón sería una segunda copia de
-- la misma regla, y el día que una de las dos cambie el celular subiría la
-- imagen para que la base la rechazara en silencio.

CREATE TABLE IF NOT EXISTS public.relevo_logo (
  -- El id que lleva el código QR. Clave primaria: volver a subir desde el
  -- mismo celular REEMPLAZA el arte anterior, que es justo lo que hace el
  -- botón «Subir otra imagen» de la pantalla del celular.
  sesion TEXT NOT NULL PRIMARY KEY,
  -- La imagen completa, ya comprimida por el celular, como `data:` URL.
  data_url TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT 'arte-del-cliente',
  creado_en TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- El barrido por TTL busca por fecha, no por sesión.
CREATE INDEX IF NOT EXISTS relevo_logo_creado_en_idx ON public.relevo_logo (creado_en);

-- ── QUIÉN PUEDE TOCARLA: SOLO EL SERVIDOR ───────────────────────────────────
--
-- RLS encendida y CERO políticas. Eso no es un olvido: sin política, `anon` y
-- `authenticated` no pueden leer ni escribir NADA, y `service_role` —que salta
-- la RLS— es el único que entra. La clave publicable viaja en el paquete del
-- navegador; si esta tabla aceptara `anon`, cualquiera con esa clave podría
-- leerse el arte de todas las sucursales o llenar la tabla de basura de 4 MB.
-- El arte del cliente entra y sale por las funciones de servidor, que son las
-- que ya validan tamaño, formato y sesión.
ALTER TABLE public.relevo_logo ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.relevo_logo FROM anon, authenticated;
GRANT ALL ON public.relevo_logo TO service_role;

COMMENT ON TABLE public.relevo_logo IS
  'Relevo del arte que el cliente sube por QR desde su celular. Efímero: diez minutos de vida, lo barre relay-logo.ts en cada publicación. Solo service_role.';

-- ── LA LIMPIEZA ─────────────────────────────────────────────────────────────
--
-- `relay-logo.ts` borra lo vencido en cada publicación y además NO DEVUELVE
-- nada que haya pasado su TTL, así que una fila vencida nunca se entrega
-- aunque el borrado haya fallado. Si algún día se quiere un barrido de fondo,
-- es una línea con pg_cron; hoy no hace falta y una extensión que nadie mira
-- es una pieza más que puede fallar callada:
--
--   SELECT cron.schedule('relevo-logo-barrido', '*/10 * * * *',
--     $$DELETE FROM public.relevo_logo WHERE creado_en < now() - interval '10 minutes'$$);
