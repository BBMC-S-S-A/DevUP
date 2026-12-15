import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import formbody from "@fastify/formbody";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyError } from "fastify";
import { authPlugin } from "./auth/plugin.js";
import { closePool, withUser } from "./db/pool.js";
import { env, webOrigins } from "./env.js";
import { HttpError, translateDbError } from "./lib/http.js";
import { version } from "./lib/version.js";
import { escucharElBus, bus } from "./realtime/bus.js";
import { signalingRoutes } from "./realtime/signaling.js";
import { worldSocketRoutes } from "./realtime/world.js";
import { accountRoutes } from "./routes/account.js";
import { announcementRoutes } from "./routes/announcements.js";
import { arquitecturaRoutes } from "./routes/arquitectura.js";
import { asistenteRoutes } from "./routes/asistente.js";
import { actividadRoutes } from "./routes/actividad.js";
import { inicioRoutes } from "./routes/inicio.js";
import { panoramaRoutes } from "./routes/panorama.js";
import { puntosRoutes } from "./routes/puntos.js";
import { grafoRoutes } from "./routes/grafo.js";
import { auditoriaRoutes } from "./routes/auditoria.js";
import { authRoutes } from "./routes/auth.js";
import { prepararAlmacen } from "./git/almacen.js";
import { enlacesRoutes } from "./routes/enlaces.js";
import { gitRoutes } from "./routes/git.js";
import { reposRoutes } from "./routes/repos.js";
import { basedatosRoutes } from "./routes/basedatos.js";
import { connectionRoutes } from "./routes/connections.js";
import { fileRoutes } from "./routes/files.js";
import { githubRoutes, refreshRepo } from "./routes/github.js";
import { infraestructuraRoutes } from "./routes/infraestructura.js";
import { iceRoutes } from "./routes/ice.js";
import { mcpRoutes } from "./routes/mcp.js";
import { messageRoutes } from "./routes/messages.js";
import { notasRoutes } from "./routes/notas.js";
import { notificationRoutes } from "./routes/notifications.js";
import { reposVinculadosRoutes } from "./routes/repos-vinculados.js";
import { syncCiRoutes } from "./routes/sync-ci.js";
import { oauthRoutes } from "./routes/oauth.js";
import { preferenceRoutes } from "./routes/preferences.js";
import { recordingRoutes } from "./routes/recordings.js";
import { reunionesRoutes } from "./routes/reuniones.js";
import { sesionesRoutes } from "./routes/sesiones.js";
import { salesRoutes } from "./routes/sales.js";
import { searchRoutes } from "./routes/search.js";
import { spotifyRoutes } from "./routes/spotify.js";
import { youtubeRoutes } from "./routes/youtube.js";
import { taskRoutes } from "./routes/tasks.js";
import { worldRoutes } from "./routes/world.js";
import { workspaceRoutes } from "./routes/workspaces.js";
import { decryptSecret } from "./security/vault.js";
import { deleteObjects, ensureBucket } from "./storage/s3.js";

const SWEEP_INTERVAL_MS = 15 * 60 * 1000;
const SWEEP_AGE = "2 hours";
const GITHUB_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const app = Fastify({
  logger: {
    level: env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug"),
    transport:
      env.NODE_ENV === "production"
        ? undefined
        : { target: "pino-pretty", options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" } },
    // Nunca en los registros: la cookie lleva la sesión y el ticket del
    // WebSocket viaja en la URL.
    redact: ["req.headers.cookie", "req.headers.authorization", "req.query.ticket"],
  },
  trustProxy: true,
});

await app.register(cors, {
  origin: webOrigins,
  // Sin esto el navegador no manda la cookie de sesión y todo responde 401
  // sin explicar por qué.
  credentials: true,
});

await app.register(cookie);

// Solo lo necesita /oauth/token: RFC 6749 exige que el canje de código viaje
// como application/x-www-form-urlencoded, no JSON.
await app.register(formbody);

// La API solo devuelve JSON, así que la mayor parte de helmet sobra; lo que
// aporta es impedir que un navegador adivine el tipo de una respuesta y la
// trate como HTML. La CSP se desactiva porque aquí no se sirven páginas.
await app.register(helmet, { contentSecurityPolicy: false });

/**
 * Límite de peticiones.
 *
 * El global es generoso: lo que de verdad protege es el límite específico de
 * /auth/login y /auth/register, más abajo. Sin él, probar contraseñas contra
 * una cuenta conocida es cuestión de dejar un script corriendo — scrypt hace
 * caro cada intento para el servidor, pero no impide que se intenten miles.
 *
 * El contador vive en memoria. Con varias instancias detrás de un balanceador
 * cada una cuenta por su cuenta y el límite efectivo se multiplica; ahí hay
 * que pasarle un almacén en Redis.
 */
await app.register(rateLimit, {
  global: true,
  max: 300,
  timeWindow: "1 minute",
  // Detrás de un proxy, `ip` ya viene de X-Forwarded-For porque trustProxy
  // está activo. Sin eso, todas las peticiones parecerían venir del balanceador
  // y el límite caería sobre todo el mundo a la vez.
  keyGenerator: (request) => request.ip,
  // El plugin lanza tal cual lo que devuelva esto, así que el `statusCode`
  // tiene que venir dentro: sin él, Fastify no sabe que es un 429 y acaba
  // respondiendo 500 a algo que solo pedía esperar un minuto.
  errorResponseBuilder: (_request, context) => ({
    statusCode: 429,
    // `code` y no `error`: es lo que lee el manejador global para componer la
    // respuesta, y así el cliente distingue un 429 de una validación fallida.
    code: "demasiadas_peticiones",
    message: `demasiadas peticiones seguidas; vuelve a intentarlo en ${context.after}`,
  }),
});

// Solo si esta instancia sirve tiempo real. Registrar el plugin sin ninguna
// ruta que lo use no rompe nada, pero tampoco aporta: es la señal más directa
// de que esta instancia es «de las ligeras».
if (env.REALTIME_ENABLED) {
  await app.register(websocket, { options: { maxPayload: 256 * 1024 } });
}
await app.register(authPlugin);

app.setErrorHandler((error: FastifyError, request, reply) => {
  if (error instanceof HttpError) {
    return reply.status(error.status).send({ error: error.code, message: error.message });
  }

  const translated = translateDbError(error);
  if (translated) {
    return reply
      .status(translated.status)
      .send({ error: translated.code, message: translated.message });
  }

  if (error.validation) {
    return reply.status(400).send({ error: "solicitud_invalida", message: error.message });
  }

  // Los 4xx que genera el propio Fastify —límite de peticiones, ruta
  // inexistente, cuerpo demasiado grande— ya traen su código y su mensaje.
  // Sin esto se convertían en un 500 genérico, y el cliente que recibía un 429
  // no tenía forma de saber que solo tenía que esperar.
  const status = error.statusCode ?? 500;
  if (status >= 400 && status < 500) {
    return reply.status(status).send({
      error: error.code ?? "solicitud_invalida",
      message: error.message,
    });
  }

  // Lo que llega aquí es un fallo nuestro: se registra entero y se responde
  // genérico, porque el mensaje de Postgres suele describir el esquema.
  request.log.error({ err: error }, "error no controlado");
  return reply.status(500).send({ error: "error_interno", message: "algo ha ido mal" });
});

/**
 * La comprobación de vida, y además QUÉ está vivo (ARQ-04).
 *
 * SIGUE SIENDO PÚBLICA Y SIGUE SIN PEDIR SESIÓN: la usa el propio hosting para
 * decidir si el contenedor arrancó, así que no puede depender de nada que
 * pueda fallar. Lo que devuelve tampoco es secreto — el identificador de un
 * commit de un repositorio público, el nombre del entorno y la región — y a
 * cambio permite contestar «¿está desplegado lo que creo?» con una petición en
 * vez de con una captura de pantalla.
 */
app.get("/health", async () => ({ status: "ok", now: new Date().toISOString(), ...version() }));

await app.register(authRoutes);
await app.register(accountRoutes);
await app.register(connectionRoutes);
await app.register(workspaceRoutes);
await app.register(fileRoutes);
await app.register(githubRoutes);
await app.register(infraestructuraRoutes);
await app.register(arquitecturaRoutes);
// `actividadRoutes` estaba aquí DOS VECES, una a cada lado de `auditoria`, y
// eso no es una línea de más: Fastify rechaza declarar dos veces la misma ruta,
// así que el proceso se caía al arrancar. No lo cazó nada porque nada arrancaba
// el servidor — compilar y pasar las pruebas no lo toca. Ahora hay un paso de
// CI que sí lo hace (`npm run arranca --workspace apps/api`).
await app.register(actividadRoutes);
await app.register(puntosRoutes);
await app.register(auditoriaRoutes);
await app.register(inicioRoutes);
await app.register(panoramaRoutes);
await app.register(grafoRoutes);
await app.register(iceRoutes);
await app.register(taskRoutes);
await app.register(notasRoutes);
await app.register(reposVinculadosRoutes);
await app.register(syncCiRoutes);
await app.register(messageRoutes);
await app.register(reunionesRoutes);
await app.register(sesionesRoutes);
await app.register(basedatosRoutes);
await app.register(enlacesRoutes);
// Los repositorios alojados, solo donde se enciendan — y vienen apagados. Su
// contenido vive en disco, así que encenderlos donde `GIT_ROOT` no sea un
// volumen haría que cada despliegue se llevara el código de la gente sin que
// nada lo dijera. Ver el porqué entero en `env.ts`.
if (env.REPOS_ALOJADOS) {
  await app.register(reposRoutes);
  // El protocolo de git va aparte y SIN sesión: quien llama es el programa
  // git, que solo sabe mandar usuario y contraseña por Basic. Ver routes/git.ts.
  await app.register(gitRoutes);
}
await app.register(notificationRoutes);
await app.register(oauthRoutes);

// La puerta MCP remota, solo donde se encienda. El servidor de autorización de
// arriba va siempre: emitir un token no depende de que esta instancia sea la
// que atiende el protocolo.
if (env.MCP_REMOTE_ENABLED) {
  await app.register(mcpRoutes);
}
await app.register(announcementRoutes);
await app.register(asistenteRoutes);
await app.register(preferenceRoutes);
await app.register(recordingRoutes);
await app.register(salesRoutes);
await app.register(searchRoutes);
await app.register(spotifyRoutes);
await app.register(youtubeRoutes);
await app.register(worldRoutes);

// Los cinco WebSockets y el reloj de DevVerse, solo en la instancia que los
// sirve.
//
// AQUÍ ANTES PONÍA QUE EL RESTO DE RUTAS NO DEPENDEN DE ESTO —«avisar a un hub
// sin nadie escuchando es una vuelta sobre un mapa vacío, no un error»— y era
// verdad solo mientras hubo UNA instancia: si no hay sockets en ningún sitio,
// no se pierde nada. Partido en dos servicios, los sockets están en el OTRO
// proceso, y ese mapa vacío era exactamente la avería: se escribía en `api` y
// se repartía en el hub de `api`, donde no había nadie, mientras la gente
// estaba conectada a `live`. De ahí que el chat, la campana, el tablero y la
// biblioteca dejaran de moverse solos sin un solo error en los registros.
// Lo cose `realtime/bus.ts`, que va más abajo.
if (env.REALTIME_ENABLED) {
  await app.register(signalingRoutes);
  await app.register(worldSocketRoutes);
}

/**
 * Barrendero de subidas abandonadas.
 *
 * Una reserva que nunca se confirmó —pestaña cerrada a mitad, red caída— deja
 * una fila 'pending' y, a veces, un objeto en el almacén. Aquí se borran
 * ambos. Que la fila exista es justo lo que hace posible encontrar el objeto:
 * con el orden inverso, el objeto sería inencontrable y se pagaría para
 * siempre.
 */
async function sweep(): Promise<void> {
  try {
    const keys = await withUser(null, async (db) => {
      const { rows } = await db.query<{ storage_key: string }>(
        "select storage_key from public.sweep_abandoned_uploads($1::interval)",
        [SWEEP_AGE],
      );
      return rows.map((r) => r.storage_key);
    });
    if (keys.length > 0) {
      await deleteObjects(keys);
      app.log.info(`[barrendero] ${keys.length} subida(s) abandonada(s) retirada(s)`);
    }
  } catch (error) {
    app.log.warn({ error }, "[barrendero] pasada fallida");
  }
}

/**
 * Refresco periódico de los repositorios de GitHub conectados.
 *
 * No en cada carga de pantalla: un token normal tiene 5000 peticiones por
 * hora, y una organización con varios repos abiertos a la vez los agota
 * rápido si cada visita dispara una llamada nueva.
 *
 * `withUser(null, ...)` corre sin identidad, así que las dos consultas que
 * leen a través de organizaciones ajenas tienen que ser `security definer`
 * (`list_github_repos_for_refresh`, `get_connection_secret_for_refresh`) —
 * ver la cabecera de 0016_github.sql. Un repo que falle (token revocado,
 * repo borrado) no debe frenar el resto.
 */
async function refreshGithubRepos(): Promise<void> {
  try {
    const repos = await withUser(null, async (db) => {
      const { rows } = await db.query<{ repo_id: string; connection_id: string; full_name: string }>(
        "select repo_id, connection_id, full_name from public.list_github_repos_for_refresh()",
      );
      return rows;
    });

    for (const repo of repos) {
      try {
        await withUser(null, async (db) => {
          const { rows } = await db.query<{ get_connection_secret_for_refresh: Buffer | null }>(
            "select public.get_connection_secret_for_refresh($1)",
            [repo.connection_id],
          );
          const packed = rows[0]?.get_connection_secret_for_refresh;
          if (!packed) return;
          const token = decryptSecret(packed);
          await refreshRepo(db, repo.repo_id, token, repo.full_name);
        });
      } catch (error) {
        app.log.warn({ error, repo: repo.full_name }, "[github] no se pudo refrescar un repositorio");
      }
    }
  } catch (error) {
    app.log.warn({ error }, "[github] pasada de refresco fallida");
  }
}

await ensureBucket();

// Que la carpeta de los repositorios exista ANTES de aceptar peticiones. Si el
// volumen no está montado, se sabe aquí y el arranque falla — que es mucho
// mejor que enterarse en el primer `git push` de alguien, cuando el error llega
// disfrazado de «no existe ese repositorio».
//
// SOLO DONDE ESTÉN ENCENDIDOS, y esto costó un despliegue. Sin el `if`, una
// instalación con los repositorios APAGADOS hacía igualmente `mkdir` de
// `GIT_ROOT` al arrancar; en la imagen de producción eso es `/app/.datos`, que
// pertenece a root mientras el proceso corre como `devup`. La API moría antes
// de escuchar, el healthcheck de Railway no encontró a nadie y el despliegue se
// cayó — por una carpeta que nadie había pedido. Un interruptor apagado tiene
// que significar «esto no existe» también al arrancar.
if (env.REPOS_ALOJADOS) await prepararAlmacen();

/**
 * A la escucha de lo que reparten las demás instancias.
 *
 * ANTES DE ESCUCHAR PETICIONES y con `await`: si la base no deja abrir esta
 * conexión, es mejor que el arranque falle diciéndolo que quedarse en pie
 * repartiendo solo la mitad de los avisos — que es justo el fallo silencioso
 * que esto viene a cerrar. En la instancia de solo REST no hace nada: no tiene
 * sockets a los que repartir. Ver `realtime/bus.ts`.
 */
await escucharElBus();

const sweeper = setInterval(() => void sweep(), SWEEP_INTERVAL_MS);
void sweep();
const githubSweeper = setInterval(() => void refreshGithubRepos(), GITHUB_REFRESH_INTERVAL_MS);
void refreshGithubRepos();

async function shutdown(signal: string): Promise<void> {
  app.log.info(`${signal} recibido, cerrando`);
  clearInterval(sweeper);
  clearInterval(githubSweeper);
  await app.close();
  await bus.cerrar();
  await closePool();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({ port: env.API_PORT, host: env.API_HOST });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
