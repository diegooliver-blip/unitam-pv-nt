import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportarError } from "../lib/reporte-errores";
import { instalarRespaldoDeArte } from "../lib/erp/imagen-del-nt";
import { instalarRecargaPorChunk, recargarSiEsChunk } from "../lib/recarga-por-chunk";
import { instalarSinFantasmas } from "../lib/sin-fantasmas";
import { MarcaUnitam } from "../components/MarcaUnitam";
import { leerSesion } from "../lib/sesion";
import { AvisoDePedidoCaducado } from "../components/AvisoDePedidoCaducado";
import { TecladoEnPantalla } from "../components/teclado/TecladoEnPantalla";

/* EL HILO SUELTO · el dibujo de la 404 y del error, en el lenguaje de la
 * tela (auditoría 07, A3): una aguja con su hilo que se fue de la puntada.
 * SVG en línea con los tokens; se dibuja una vez y con movimiento reducido
 * queda quieto. */
function HiloSuelto() {
  return (
    <svg className="sin-ruta__dibujo" viewBox="0 0 240 120" aria-hidden="true">
      <path
        className="sin-ruta__puntada"
        d="M8 92 Q 60 60 112 84 T 200 54"
        fill="none"
        stroke="var(--tela-azure)"
        strokeWidth="2"
        strokeDasharray="8 9"
        strokeLinecap="round"
      />
      <path
        className="sin-ruta__hilo"
        d="M200 54 C 214 50 226 30 229 9"
        fill="none"
        stroke="var(--tela-navy)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* La aguja: el cuerpo navy y su ojo, donde termina el hilo. */}
      <line
        x1="206"
        y1="30"
        x2="234"
        y2="4"
        stroke="var(--tela-navy)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="227"
        y1="11"
        x2="231"
        y2="7"
        stroke="var(--tela-fondo)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NotFoundComponent() {
  return (
    <div className="tela-mundo sin-ruta">
      <div className="sin-ruta__hoja">
        <MarcaUnitam tamano="etiqueta" className="mb-4" />
        <HiloSuelto />
        <p className="sin-ruta__clave">404</p>
        <h1 className="sin-ruta__titulo">Esta pantalla no existe</h1>
        <p className="sin-ruta__ayuda">
          La dirección no lleva a ninguna pantalla del sistema. Regresa al inicio para seguir
          levantando pedidos.
        </p>
        <div className="sin-ruta__acciones">
          <Link to="/" className="tela-boton-hilo">
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    /* Un chunk de la versión anterior (deploy a media sesión): recarga una vez
     * en vez de quedarse aquí. El pedido no se pierde (borrador / levantado). */
    if (recargarSiEsChunk(error)) return;
    reportarError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="tela-mundo sin-ruta">
      <div className="sin-ruta__hoja">
        <MarcaUnitam tamano="etiqueta" className="mb-4" />
        <HiloSuelto />
        <h1 className="sin-ruta__titulo">La pantalla no cargó</h1>
        <p className="sin-ruta__ayuda">
          Algo falló al abrir esta pantalla. Toca «Reintentar»; si se repite, regresa al inicio y
          avisa a sistemas.
        </p>
        <div className="sin-ruta__acciones">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="tela-boton-hilo"
          >
            Reintentar
          </button>
          <a href="/" className="tela-boton-hilo" data-variante="suave">
            Volver al inicio
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "UNITAM · Levantamiento de Pedidos" },
      {
        name: "description",
        content:
          "Plataforma de levantamiento de pedidos en sucursal de Uniformes de Tampico (UNITAM).",
      },
      { name: "author", content: "Uniformes de Tampico" },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "UNITAM · Levantamiento de Pedidos" },
      {
        property: "og:description",
        content: "Plataforma interna de pedidos en sucursal de Uniformes de Tampico.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        /* SIN PLAYFAIR (Diego, 2026-12-02): toda la plataforma va en Geist,
         * la letra de los botones; ya no se descarga la serif.
         *
         * GEIST MONO 600 Y 700 (2026-11-13): las cifras de cantidades y precios
         * usan `font-mono font-bold` (y `hoja-del-pedido.css`, 600); sin esos
         * pesos el navegador inventaba un negrito falso, borroso en la tablet. */
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600;700&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      // Iconos de la marca UNITAM. El .ico lleva 16, 32 y 48 px para la
      // pestaña; el PNG de 32 lo prefieren los navegadores modernos y el de
      // 180 es el que usa iOS al anclar la app en la pantalla de inicio.
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/icono-32.png", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/icono-180.png", sizes: "180x180" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  /* LA SESIÓN, EN TODAS LAS RUTAS (2026-12-15). La firma que acompaña cada
   * consulta al servidor sólo existe después de `leerSesion()`, y sólo la
   * ruta del pedido la llamaba: en `/logotipo` el relevo del QR salía sin
   * sesión y el servidor lo rechazaba aunque la tablet ya hubiera entrado. Se
   * lee aquí, antes de los efectos de cualquier ruta. No pinta nada. */
  if (typeof window !== "undefined") leerSesion();

  /* LA MARCA DE HIDRATADO. El HTML del servidor trae los botones, pero hasta
   * que React hidrata no tienen manejador: un toque en ese hueco se pierde en
   * silencio. `e2e/entrar.ts` espera este atributo antes del primer toque. */
  useEffect(() => {
    document.documentElement.setAttribute("data-hidratado", "");
    /* Logotipos sin PNG en el blob: su imagen del NT por el bridge (2026-10-19). */
    instalarRespaldoDeArte();
    /* Deploy a media sesión: un chunk viejo recarga una vez (recarga-por-chunk.ts). */
    instalarRecargaPorChunk();
    /* Con la pestaña oculta lo decorativo se queda quieto (styles-acabado.css). */
    const alVisibilidad = () =>
      document.documentElement.toggleAttribute("data-oculta", document.hidden);
    document.addEventListener("visibilitychange", alVisibilidad);
    /* Sin la foto de la prenda pegada en la esquina (sin-fantasmas.ts, 2026-11-27). */
    const quitarFantasmas = instalarSinFantasmas();
    return () => {
      document.removeEventListener("visibilitychange", alVisibilidad);
      quitarFantasmas();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <AvisoDePedidoCaducado />
      {/* El teclado en pantalla de la aplicación, uno para todas las rutas (2026-12-16). */}
      <TecladoEnPantalla />
    </QueryClientProvider>
  );
}
