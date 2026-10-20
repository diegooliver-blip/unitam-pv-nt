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

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Esta pantalla no existe</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La dirección no lleva a ninguna pantalla del sistema. Regresa al inicio para seguir
          levantando pedidos.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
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
    reportarError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          La pantalla no cargó
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo falló al abrir esta pantalla. Toca «Reintentar»; si se repite, regresa al inicio y
          avisa a sistemas.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Reintentar
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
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
        /* PLAYFAIR DISPLAY ES LA TIPOGRAFIA DE MARCA, y hasta hoy no se cargaba.
         *
         * `packages/design-system/tokens.css` la declara desde el principio
         * (`--font-family-display: "Playfair Display"`), y la auditoria la
         * confirma leida EN VIVO de unitam.com, no elegida por gusto
         * (`docs/AUDITORIA GENERAL.md`). Pero la app solo pedia Geist, asi que
         * el token apuntaba a una fuente que el navegador nunca recibia y todo
         * caia al mismo palo seco.
         *
         * Se carga solo el peso 600: es para titulos y para enfasis, no para
         * leer parrafos, y cada peso extra es red que la tablet gasta en el
         * mostrador. */
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=Playfair+Display:wght@600&display=swap",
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

  /* LA MARCA DE HIDRATADO. El HTML del servidor trae los botones, pero hasta
   * que React hidrata no tienen manejador: un toque en ese hueco se pierde en
   * silencio. `e2e/entrar.ts` espera este atributo antes del primer toque. */
  useEffect(() => {
    document.documentElement.setAttribute("data-hidratado", "");
    /* Logotipos sin PNG en el blob: su imagen del NT por el bridge (2026-10-19). */
    instalarRespaldoDeArte();
    /* Con la pestaña oculta lo decorativo se queda quieto (styles-acabado.css). */
    const alVisibilidad = () =>
      document.documentElement.toggleAttribute("data-oculta", document.hidden);
    document.addEventListener("visibilitychange", alVisibilidad);
    return () => document.removeEventListener("visibilitychange", alVisibilidad);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
