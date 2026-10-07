import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";

import { leerError } from "@/server/plataforma/errores";
import { entrarAPlataforma } from "@/server/plataforma/login";

/* /entrar · el login de la colaboradora (2026-10-07, login obligatorio).
 *
 * Pensado para tablet en mostrador: usuario (se recuerda el último en este
 * aparato) y PIN de 6 dígitos con teclado numérico grande; al sexto dígito se
 * entra solo. Quien tenga contraseña en vez de PIN la escribe en el campo de
 * texto. La sesión dura un turno (12 h). Colores y medidas: tokens de
 * `packages/design-system/tokens.css`. */

type Busqueda = { volver?: string };

export const Route = createFileRoute("/entrar")({
  validateSearch: (s: Record<string, unknown>): Busqueda =>
    typeof s["volver"] === "string" ? { volver: s["volver"] } : {},
  head: () => ({ meta: [{ title: "UNITAM · Entrar" }] }),
  component: Entrar,
});

const ULTIMO_USUARIO = "unitam.ultimoUsuario";

/** Sólo rutas internas: nada de `//otro-sitio` ni `https://…`. */
const destinoSeguro = (v: string | undefined): string =>
  v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/entrar") ? v : "/";

function Entrar() {
  const { volver } = Route.useSearch();
  const [usuario, setUsuario] = useState("");
  const [pin, setPin] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [conContrasena, setConContrasena] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const u = localStorage.getItem(ULTIMO_USUARIO);
      if (u) setUsuario(u);
    } catch {
      /* sin almacenamiento: se escribe a mano */
    }
  }, []);

  async function enviar(secreto: string) {
    if (enviando) return;
    if (usuario.trim().length < 3) {
      setError("Escribe tu usuario.");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await entrarAPlataforma({ data: { usuario: usuario.trim(), secreto } });
      try {
        localStorage.setItem(ULTIMO_USUARIO, usuario.trim().toLowerCase());
      } catch {
        /* no pasa nada */
      }
      window.location.assign(destinoSeguro(volver));
    } catch (e) {
      setError(leerError(e)?.mensaje ?? "No se pudo entrar. Revisa la conexión.");
      setPin("");
      setContrasena("");
      setEnviando(false);
    }
  }

  function tecla(d: string) {
    if (enviando) return;
    const nuevo = (pin + d).slice(0, 6);
    setPin(nuevo);
    if (nuevo.length === 6) void enviar(nuevo);
  }

  return (
    <main style={e.fondo}>
      <section style={e.tarjeta} aria-labelledby="titulo-entrar">
        <h1 id="titulo-entrar" style={e.titulo}>
          Entrar
        </h1>
        <p style={e.ayuda}>Tu sesión dura todo el turno.</p>

        <label style={e.etiqueta}>
          Usuario
          <input
            style={e.campo}
            value={usuario}
            onChange={(ev) => setUsuario(ev.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            spellCheck={false}
            maxLength={32}
          />
        </label>

        {conContrasena ? (
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              void enviar(contrasena);
            }}
          >
            <label style={e.etiqueta}>
              Contraseña
              <input
                style={e.campo}
                type="password"
                value={contrasena}
                onChange={(ev) => setContrasena(ev.target.value)}
                autoComplete="current-password"
                maxLength={128}
              />
            </label>
            <button
              type="submit"
              style={{ ...e.tecla, ...e.primaria, width: "100%" }}
              disabled={enviando}
            >
              {enviando ? "Entrando…" : "Entrar"}
            </button>
          </form>
        ) : (
          <>
            <div style={e.puntos} aria-label={`PIN: ${pin.length} de 6 dígitos`} role="status">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} style={{ ...e.punto, ...(i < pin.length ? e.puntoLleno : null) }} />
              ))}
            </div>
            <div style={e.teclado}>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  style={e.tecla}
                  onClick={() => tecla(d)}
                  disabled={enviando}
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                style={{ ...e.tecla, ...e.secundaria }}
                onClick={() => setPin(pin.slice(0, -1))}
                disabled={enviando || !pin}
                aria-label="Borrar un dígito"
              >
                Borrar
              </button>
              <button type="button" style={e.tecla} onClick={() => tecla("0")} disabled={enviando}>
                0
              </button>
              <button
                type="button"
                style={{ ...e.tecla, ...e.secundaria }}
                onClick={() => setPin("")}
                disabled={enviando || !pin}
              >
                Limpiar
              </button>
            </div>
          </>
        )}

        {error && (
          <p style={e.error} role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          style={e.cambio}
          onClick={() => {
            setConContrasena(!conContrasena);
            setError(null);
            setPin("");
            setContrasena("");
          }}
        >
          {conContrasena ? "Entrar con PIN" : "Tengo contraseña en vez de PIN"}
        </button>
      </section>
    </main>
  );
}

const e = {
  fondo: {
    minHeight: "100dvh",
    display: "grid",
    placeItems: "center",
    padding: "var(--space-4)",
    background: "var(--color-unitam-navy)",
    fontFamily: "var(--font-family-unitam-sans)",
  },
  tarjeta: {
    width: "min(100%, 420px)",
    background: "var(--color-neutral-0)",
    borderRadius: "var(--space-4)",
    padding: "var(--space-8) var(--space-6)",
    boxShadow: "var(--shadow-xl)",
    display: "grid",
    gap: "var(--space-4)",
  },
  titulo: {
    margin: 0,
    fontFamily: "var(--font-family-display)",
    fontSize: "var(--font-size-xl)",
    color: "var(--color-unitam-navy)",
  },
  ayuda: { margin: 0, color: "var(--color-neutral-600)", fontSize: "var(--font-size-sm)" },
  etiqueta: {
    display: "grid",
    gap: "var(--space-2)",
    color: "var(--color-neutral-700)",
    fontSize: "var(--font-size-sm)",
    fontWeight: 600,
  },
  campo: {
    font: "inherit",
    fontSize: "var(--font-size-lg)",
    padding: "var(--space-3) var(--space-4)",
    border: "1px solid var(--color-neutral-300)",
    borderRadius: "var(--space-2)",
    color: "var(--color-neutral-900)",
    background: "var(--color-neutral-50)",
    marginBottom: "var(--space-2)",
  },
  puntos: {
    display: "flex",
    justifyContent: "center",
    gap: "var(--space-3)",
    padding: "var(--space-2) 0",
  },
  punto: {
    width: 18,
    height: 18,
    borderRadius: "50%",
    border: "2px solid var(--color-unitam-navy)",
  },
  puntoLleno: { background: "var(--color-unitam-navy)" },
  teclado: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--space-3)" },
  tecla: {
    minHeight: 72,
    font: "inherit",
    fontSize: "var(--font-size-xl)",
    fontWeight: 600,
    border: "1px solid var(--color-neutral-200)",
    borderRadius: "var(--space-3)",
    background: "var(--color-neutral-50)",
    color: "var(--color-unitam-navy)",
    cursor: "pointer",
    touchAction: "manipulation",
  },
  secundaria: { fontSize: "var(--font-size-base)", color: "var(--color-neutral-600)" },
  primaria: {
    background: "var(--color-unitam-azure)",
    color: "var(--color-neutral-0)",
    border: "none",
  },
  error: {
    margin: 0,
    color: "var(--color-danger-500)",
    fontWeight: 600,
    fontSize: "var(--font-size-base)",
  },
  cambio: {
    background: "none",
    border: "none",
    color: "var(--color-unitam-azure)",
    font: "inherit",
    fontSize: "var(--font-size-sm)",
    padding: "var(--space-3)",
    cursor: "pointer",
  },
} satisfies Record<string, CSSProperties>;
