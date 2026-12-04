// UNITAM PV-NT V8 - la aplicacion web sostiene sus conexiones mas que el proxy de IIS.
//
// IIS (ARR) reutiliza las conexiones que abre hacia Node. Node cierra una conexion
// ociosa a los 5 segundos; si ARR manda una peticion justo cuando Node la esta
// cerrando, IIS contesta 502 por una pagina que nunca llego a la aplicacion.
// Con esto Node espera 125 s (mas que los timeouts del proxy) y quien cierra es IIS.
//
// Lo carga el supervisor (instalar\servicio-node.ps1) con --import antes de la
// aplicacion. No cambia nada mas: solo los dos tiempos al empezar a escuchar.
import http from "node:http";
import net from "node:net";

const escuchar = net.Server.prototype.listen;
http.Server.prototype.listen = function (...args) {
  this.keepAliveTimeout = 125_000;
  this.headersTimeout = 130_000;
  return escuchar.apply(this, args);
};
