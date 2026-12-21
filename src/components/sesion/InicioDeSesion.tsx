import { ElegirDeLista } from "@/components/ElegirDeLista";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { MarcaUnitam } from "@/components/MarcaUnitam";
import { Aviso } from "@/components/ficha/Aviso";
import { bridge, olvidarConsultas, type RespuestaDeInicio } from "@/lib/erp/bridge-cliente";
import {
  abrirSesion,
  fijarEnvioReal,
  nombreParaMostrar,
  useSesion,
  type EstadoDeSesion,
  type SucursalDeSesion,
} from "@/lib/sesion";

/* EL ACCESO · la primera pantalla de la plataforma (Diego, 2026-12-07).
 *
 * Los mismos tres campos del punto de venta: USUARIO, CONTRASEÑA y SUCURSAL.
 * A la izquierda, a toda la altura y media pantalla, la foto de los hilos; a
 * la derecha la marca arriba y el acceso (rediseño del 2026-12-07, mismo día:
 * «más color, más vividez, más minimalista… ultra high end»).
 *
 * LA SUCURSAL SE PONE SOLA (Diego, 2026-12-07; antes salía fija en PRUEBAS).
 * Al escribir usuario y contraseña el ERP contesta las sucursales de esa
 * persona y cuál le toca; el desplegable deja cambiarla por otra de las suyas.
 * Sin contraseña correcta el bridge no le dice a nadie a qué sucursales entra
 * un usuario.
 *
 * SIN ERP NO SE ENTRA: no hay con qué validar a nadie y no se inventa un
 * acceso. Se dice tal cual. */

const ULTIMO_USUARIO = "unitam:ultimo-usuario";
/** La sucursal que esa persona eligió A MANO en esta tablet (por usuario). */
const SUCURSAL_ELEGIDA = "unitam:sucursal-de:";
function leerSucursalElegida(usuario: string): string | null {
  try {
    return localStorage.getItem(SUCURSAL_ELEGIDA + usuario.trim().toUpperCase());
  } catch {
    return null;
  }
}

const MENSAJES: Record<Exclude<RespuestaDeInicio, { ok: true }>["motivo"], string> = {
  credenciales: "Usuario o contraseña incorrectos. Son los mismos del punto de venta.",
  baja: "Tu usuario está dado de baja en el ERP. Pide a Sistemas que lo reactive.",
  sin_sucursales: "Tu usuario no tiene ninguna sucursal asignada en el ERP. Avisa a Sistemas.",
  sucursal: "Esa sucursal no está entre las tuyas. Elige una de la lista.",
  demasiados_intentos: "Demasiados intentos equivocados. Espera 15 minutos y vuelve a probar.",
  sin_erp:
    "No hay conexión con el ERP, y sin él no se puede validar tu acceso. Revisa la red y vuelve a intentar.",
};

function leerUltimoUsuario(): string {
  try {
    return localStorage.getItem(ULTIMO_USUARIO) ?? "";
  } catch {
    return "";
  }
}

/** Desde cuántas sucursales se busca en vez de recorrer la lista. */
const SUCURSALES_PARA_BUSCAR = 8;
const rotuloDeSucursal = (s: SucursalDeSesion | undefined): string =>
  !s ? "" : s.nombre && s.nombre !== s.clave ? `${s.clave} · ${s.nombre}` : s.clave;
const camposDeSucursal = (s: SucursalDeSesion) => ({
  nombre: s.nombre && s.nombre !== s.clave ? s.nombre : s.clave,
  clave: s.clave,
});
const llaveDeSucursal = (s: SucursalDeSesion) => s.clave;

export function InicioDeSesion({ revelado = true }: { revelado?: boolean }) {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  /** "" = todavía no se sabe: se pone sola con el usuario y la contraseña. */
  const [sucursal, setSucursal] = useState<string>("");
  /** null = todavía no se conocen las del usuario. */
  const [sucursales, setSucursales] = useState<SucursalDeSesion[] | null>(null);
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campoContrasena = useRef<HTMLInputElement>(null);
  const campoUsuario = useRef<HTMLInputElement>(null);
  /* Candado inmediato: salir del campo y dar Enter disparan a la vez. */
  const enCurso = useRef(false);
  /** La cambió a mano en el desplegable: esa se recuerda para la próxima. */
  const eligioAMano = useRef(false);
  const quiereEntrar = useRef(false);

  /* La tablet recuerda quién entró la última vez (sólo el usuario). */
  useEffect(() => {
    const u = leerUltimoUsuario();
    if (u) {
      setUsuario(u);
      campoContrasena.current?.focus();
    } else campoUsuario.current?.focus();
  }, []);

  /** Cambiar usuario o contraseña invalida la sucursal y la lista leídas. */
  function alTeclear(cambio: () => void) {
    cambio();
    setError(null);
    if (sucursales) {
      setSucursales(null);
      setSucursal("");
      eligioAMano.current = false;
    }
  }

  function entrar(r: Extract<RespuestaDeInicio, { ok: true }>) {
    try {
      localStorage.setItem(ULTIMO_USUARIO, r.usuario.clave);
      if (eligioAMano.current)
        localStorage.setItem(SUCURSAL_ELEGIDA + r.usuario.clave, r.sucursal.clave);
    } catch {
      /* sin almacenamiento: la próxima vez se teclea */
    }
    olvidarConsultas();
    abrirSesion({
      usuario: r.usuario,
      sucursal: r.sucursal,
      sucursales: r.sucursales,
      permisos: r.permisos,
      firma: r.sesion,
      envioReal: r.envioReal,
      vendedores: r.vendedores,
    });
  }

  /** LA SUCURSAL SE PONE SOLA. Con usuario y contraseña el ERP contesta las
   *  sucursales de esa persona y cuál le toca (`bridge/sesion.ts`,
   *  `sucursalSugerida`); si en esta tablet ya había elegido otra a mano, gana
   *  esa. `entrar` = además de ponerla, inicia la sesión con ella. */
  async function pedir(modo: "consultar" | "entrar"): Promise<void> {
    if (enCurso.current) {
      /* Tocó «Entrar» mientras la sucursal se estaba poniendo sola (salir del
       * campo y tocar el botón son el mismo gesto): se entra al terminar. */
      if (modo === "entrar") quiereEntrar.current = true;
      return;
    }
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    const u = usuario.trim();
    try {
      let elegida = sucursales ? sucursal : "";
      if (!elegida) {
        const r = await bridge.iniciarSesion({ usuario: u, contrasena, sucursal: "" });
        if (r.ok) return entrar(r);
        if (r.motivo !== "sucursal" || !r.sucursales?.length) return setError(MENSAJES[r.motivo]);
        const suyas = r.sucursales;
        const esSuya = (c: string | null | undefined) => !!c && suyas.some((s) => s.clave === c);
        const recordada = leerSucursalElegida(u);
        elegida = esSuya(recordada)
          ? (recordada as string)
          : esSuya(r.sugerida)
            ? (r.sugerida as string)
            : (suyas[0]?.clave ?? "");
        setSucursales(suyas);
        setSucursal(elegida);
      }
      if (modo === "consultar" && !quiereEntrar.current) return;
      const r = await bridge.iniciarSesion({ usuario: u, contrasena, sucursal: elegida });
      if (r.ok) entrar(r);
      else setError(MENSAJES[r.motivo]);
    } finally {
      quiereEntrar.current = false;
      enCurso.current = false;
      setOcupado(false);
    }
  }

  function alEnviar(ev: FormEvent) {
    ev.preventDefault();
    if (!usuario.trim() || !contrasena) {
      setError("Escribe tu usuario y tu contraseña.");
      return;
    }
    void pedir("entrar");
  }

  const listos = usuario.trim() !== "" && contrasena !== "";
  return (
    <div
      className="tela-mundo acceso"
      data-testid="inicio-de-sesion"
      data-revelado={revelado ? "si" : "no"}
    >
      {/* La foto: carretes de hilo de bordar. Unsplash (licencia Unsplash),
       * photo-1775476794603-28b01a911958; el archivo vive en /public/inicio. */}
      <aside className="acceso__marca" aria-hidden="true">
        <picture>
          <source srcSet="/inicio/acceso-hilos.avif" type="image/avif" />
          <img
            src="/inicio/acceso-hilos.webp"
            alt=""
            width={1400}
            height={2100}
            draggable={false}
            className="acceso__foto"
          />
        </picture>
        <span className="acceso__velo" />
        <span className="acceso__insignia">
          <span className="acceso__punto" />
          Punto de venta
        </span>
      </aside>
      <main className="acceso__panel">
        <span className="acceso__luz acceso__luz--a" aria-hidden="true" />
        <span className="acceso__luz acceso__luz--b" aria-hidden="true" />
        <form className="acceso__hoja" onSubmit={alEnviar} noValidate>
          <MarcaUnitam tamano="portada" className="acceso__logo" />
          <header className="acceso__titulos">
            <h1 className="acceso__titulo">Inicia sesión</h1>
            <p className="acceso__ayuda">Con tu usuario y contraseña del punto de venta.</p>
          </header>

          <label className="acceso__campo">
            <span className="acceso__etiqueta">Usuario</span>
            <input
              ref={campoUsuario}
              name="usuario"
              className="tela-campo acceso__mayusculas"
              value={usuario}
              onChange={(ev) => alTeclear(() => setUsuario(ev.target.value.toUpperCase()))}
              autoComplete="username"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={15}
              aria-invalid={error !== null && !usuario.trim()}
            />
          </label>

          <label className="acceso__campo">
            <span className="acceso__etiqueta">Contraseña</span>
            <span className="acceso__con-boton">
              <input
                ref={campoContrasena}
                name="contrasena"
                type={ver ? "text" : "password"}
                className="tela-campo"
                value={contrasena}
                onChange={(ev) => alTeclear(() => setContrasena(ev.target.value))}
                /* Al terminar de escribirla, la sucursal se pone sola. */
                onBlur={(ev) => {
                  /* Si el foco se va al botón «Entrar», ese toque ya hace las
                   * dos cosas: consultar aquí cambiaba la pantalla debajo del
                   * dedo y el toque se perdía. */
                  const destino = ev.relatedTarget as HTMLElement | null;
                  if (destino?.closest(".acceso__entrar")) return;
                  if (listos && !sucursales) void pedir("consultar");
                }}
                autoComplete="current-password"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={64}
                aria-invalid={error !== null && !contrasena}
              />
              <button
                type="button"
                className="acceso__ver"
                onClick={() => setVer((v) => !v)}
                aria-pressed={ver}
                aria-label={ver ? "Ocultar contraseña" : "Ver contraseña"}
              >
                {ver ? (
                  <EyeOff aria-hidden className="size-5" />
                ) : (
                  <Eye aria-hidden className="size-5" />
                )}
              </button>
            </span>
          </label>

          {/* Con más de 8 sucursales, el buscador único (C4, 2026-12-21); con
           * menos, la lista de siempre. */}
          <div className="acceso__campo">
            <span className="acceso__etiqueta">Sucursal</span>
            {sucursales && sucursales.length > SUCURSALES_PARA_BUSCAR ? (
              <ElegirDeLista
                etiquetaDelCampo="Sucursal"
                testidDelBoton="elegir-sucursal"
                valor={
                  <span className="min-w-0 truncate">
                    {rotuloDeSucursal(sucursales.find((s) => s.clave === sucursal)) ||
                      "Elige tu sucursal"}
                  </span>
                }
                items={sucursales}
                campos={camposDeSucursal}
                llave={llaveDeSucursal}
                elegida={sucursal || null}
                onElegir={(s) => {
                  setSucursal(s.clave);
                  eligioAMano.current = true;
                  setError(null);
                }}
                etiqueta="Buscar sucursal"
                placeholder={`Buscar entre tus ${sucursales.length} sucursales`}
                testids={{ opcion: "opcion-de-sucursal" }}
              />
            ) : (
              <select
                name="sucursal"
                aria-label="Sucursal"
                className="tela-campo acceso__select"
                value={sucursal}
                disabled={!sucursales}
                onChange={(ev) => {
                  setSucursal(ev.target.value);
                  eligioAMano.current = true;
                  setError(null);
                }}
              >
                {!sucursales && <option value="">Se pone sola con tu usuario</option>}
                {sucursales?.map((s) => (
                  <option key={s.clave} value={s.clave}>
                    {s.nombre && s.nombre !== s.clave ? `${s.clave} · ${s.nombre}` : s.clave}
                  </option>
                ))}
              </select>
            )}
            <span className="acceso__nota">
              {sucursales
                ? sucursales.length === 1
                  ? "Es tu sucursal en el punto de venta."
                  : `Puedes cambiarla por otra de tus ${sucursales.length} sucursales.`
                : "Aparece al escribir tu usuario y contraseña."}
            </span>
          </div>

          <div aria-live="polite" className="acceso__aviso">
            {error && <Aviso tono="error">{error}</Aviso>}
          </div>

          <button type="submit" className="acceso__entrar" aria-busy={ocupado}>
            <span>Entrar</span>
            {ocupado ? (
              <LoaderCircle aria-hidden className="size-5 animate-spin" />
            ) : (
              <ArrowRight aria-hidden className="acceso__flecha size-5" />
            )}
          </button>
        </form>
      </main>
    </div>
  );
}

/* ── LOS TELONES ─────────────────────────────────────────────────────────────
 * Diego, 2026-12-07: «una animación bonita… que las letras se vean como se van
 * cargando, poco a poco… como si fuera una app súper cara» y «cuando vaya
 * pasando de pantalla, se apliquen animaciones de movimiento».
 *
 *  · Telón de carga: el reno y las letras de la marca entran una por una
 *    mientras la plataforma carga; un hilo se cose debajo y el telón sube.
 *  · Telón de bienvenida: al entrar, un saludo con su nombre cubre el cambio
 *    de pantalla y sube para dejar ver la plataforma.
 *
 * El logotipo es el archivo de siempre: se muestra en siete recortes (el reno
 * y cada letra, medidos sobre el PNG), no se redibuja. */

/** Dónde empieza y termina cada pieza del logotipo, en % de su ancho. */
const PIEZAS: readonly (readonly [number, number])[] = [
  [0, 18.1], // el reno
  [18.1, 33.65], // u
  [33.65, 49.06], // n
  [49.06, 56.36], // i
  [56.36, 64.84], // t
  [64.84, 76.11], // a
  [76.11, 100], // m
];

/** Lo que dura el telón de carga, contado desde que la página SE PINTÓ (ahí
 *  arrancan las letras): entran todas, se cose el hilo y se sostiene un momento. */
const TELON_MS = 2700;
const TELON_SALE_MS = 750;
const SALUDO_MS = 1900;

/** El telón de carga sale una vez por pestaña: «Siguiente cliente» recarga la
 *  portada y no debe costar dos segundos cada vez. No lleva el prefijo
 *  `unitam`, que es el que esa recarga limpia. */
const TELON_VISTO = "acceso:telon-visto";
let conTelon: boolean | null = null;
function tocaTelon(): boolean {
  if (conTelon !== null) return conTelon;
  let visto = false;
  try {
    visto = sessionStorage.getItem(TELON_VISTO) === "1";
    sessionStorage.setItem(TELON_VISTO, "1");
  } catch {
    /* sin almacenamiento: sale cada vez */
  }
  conTelon = !visto && !movimientoReducido();
  return conTelon;
}
const movimientoReducido = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function TelonDeCarga({ saliendo }: { saliendo: boolean }) {
  return (
    <div className="telon" data-saliendo={saliendo ? "si" : "no"} aria-hidden="true">
      <span className="telon__luz" />
      <div className="telon__centro">
        <div className="telon__marca">
          {PIEZAS.map(([de, a], i) => (
            <img
              key={de}
              src="/logo-unitam-ajustado.png"
              alt=""
              width={1061}
              height={247}
              draggable={false}
              className={i === 0 ? "telon__pieza telon__pieza--reno" : "telon__pieza"}
              style={{
                clipPath: `inset(-20% ${100 - a}% -20% ${de}%)`,
                ["--i" as string]: i,
              }}
            />
          ))}
        </div>
        <span className="telon__hilo" />
        <span className="telon__rotulo">Levantamiento de pedidos</span>
      </div>
    </div>
  );
}

function TelonDeBienvenida({ nombre, sucursal }: { nombre: string; sucursal: string }) {
  return (
    <div className="telon telon--bienvenida" role="status">
      <span className="telon__luz" />
      <div className="telon__centro">
        <p className="telon__saludo">
          {`Hola, ${nombre}`.split(" ").map((palabra, i) => (
            <span key={i} style={{ ["--i" as string]: i }}>
              {palabra}
            </span>
          ))}
        </p>
        <span className="telon__hilo" />
        <span className="telon__rotulo">Sucursal {sucursal}</span>
      </div>
    </div>
  );
}

/** Nada de la plataforma se monta sin saber quién está trabajando. */
export function CompuertaDeSesion({ children }: { children: ReactNode }) {
  const sesion = useSesion();
  const [telon, setTelon] = useState<"puesto" | "sale" | "fuera">("puesto");
  const [saludo, setSaludo] = useState<{ nombre: string; sucursal: string } | null>(null);
  const antes = useRef<EstadoDeSesion>(undefined);

  /* El telón de carga: se queda lo que tarden las letras y luego sube. */
  useEffect(() => {
    if (!tocaTelon()) {
      setTelon("fuera");
      return;
    }
    const pintada = performance
      .getEntriesByType("paint")
      .find((e) => e.name === "first-contentful-paint")?.startTime;
    const falta = Math.max(0, (pintada ?? performance.now()) + TELON_MS - performance.now());
    const a = window.setTimeout(() => setTelon("sale"), falta);
    const b = window.setTimeout(() => setTelon("fuera"), falta + TELON_SALE_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);

  /* ¿EL ERP YA GUARDA EL PEDIDO EN LA SUCURSAL DE LA CUENTA? Se pregunta en
   * cada carga: el día que Sistemas instale el procedimiento v4.8 la tablet
   * se entera sola, sin volver a iniciar sesión. */
  const hay = !!sesion;
  useEffect(() => {
    if (!hay) return;
    let vivo = true;
    void bridge.envioReal().then((real) => {
      if (vivo && real !== null) fijarEnvioReal(real);
    });
    return () => {
      vivo = false;
    };
  }, [hay]);

  /* El telón de bienvenida: sólo cuando ALGUIEN ACABA DE ENTRAR (de «sin
   * sesión» a «con sesión»), no al recargar con la sesión ya abierta. */
  useEffect(() => {
    const acabaDeEntrar = antes.current === null && !!sesion;
    antes.current = sesion;
    if (!acabaDeEntrar || !sesion || movimientoReducido()) return;
    setSaludo({
      nombre: nombreParaMostrar(sesion.usuario.nombre),
      sucursal: sesion.sucursal.clave,
    });
  }, [sesion]);
  useEffect(() => {
    if (!saludo) return;
    const t = window.setTimeout(() => setSaludo(null), SALUDO_MS);
    return () => window.clearTimeout(t);
  }, [saludo]);

  return (
    <>
      {sesion === undefined ? null : sesion === null ? (
        <InicioDeSesion revelado={telon !== "puesto"} />
      ) : (
        /* Otra persona, o el pedido cambia de destino: el pedido se monta de
         * nuevo con SU cuenta (lo capturado queda en el borrador). */
        <Fragment key={`${sesion.usuario.clave}|${sesion.envioReal ? "real" : "pruebas"}`}>
          {children}
        </Fragment>
      )}
      {telon !== "fuera" && <TelonDeCarga saliendo={telon === "sale"} />}
      {saludo && <TelonDeBienvenida nombre={saludo.nombre} sucursal={saludo.sucursal} />}
    </>
  );
}
