import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  REFRESH_COOKIE,
  clearSessionCookies,
  requireSession,
  setSessionCookies,
} from "../auth/plugin.js";
import {
  type IdentidadGoogle,
  type TransitoGoogle,
  canjear,
  comenzar,
  googleConfigurado,
} from "../auth/google.js";
import {
  canjearParaEscritorio,
  guardarParaEscritorio,
  puertoValido,
  retoValido,
  urlDeVuelta,
} from "../auth/escritorio.js";
import { burnTime, hashPassword, verifyPassword } from "../auth/password.js";
import {
  hashRefreshToken,
  newRefreshToken,
  refreshTtlSeconds,
  signAccessToken,
} from "../auth/tokens.js";
import { type Db, withUser } from "../db/pool.js";
import { env, modulosEncendidos } from "../env.js";
import { signDownload } from "../storage/s3.js";
import {
  HttpError,
  forbidden,
  limiteEstricto,
  notFound,
  parseBody,
  parseParams,
  requireUser,
  unauthorized,
} from "../lib/http.js";
import { enviarVerificacion, hashToken } from "./account.js";

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("correo inválido").max(254),
  password: z
    .string()
    .min(10, "la contraseña necesita al menos 10 caracteres")
    .max(200, "contraseña demasiado larga"),
});

const registration = credentials.extend({
  displayName: z.string().trim().max(80).default(""),
  /** Obligatorio salvo en modo abierto o para la primera cuenta. */
  inviteToken: z.string().min(10).optional(),
});

export type Me = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  /** Si su cara es el personaje de DevVerse en vez de una foto (0058). */
  usaPersonaje: boolean;
  /**
   * Si ya vio el recorrido de bienvenida (0059).
   *
   * Va en la sesión y no en una ruta aparte porque lo necesita el armazón para
   * decidir si abrirlo, y eso pasa ANTES de que la pantalla de dentro monte:
   * una petición más ahí sería medio segundo de aplicación normal antes de que
   * el recorrido se abriera encima, que es peor que no tenerlo.
   */
  recorridoVisto: boolean;
  emailVerified: boolean;
  /** La cartelera. Viaja con la sesión porque el selector de presencia
   *  vive en la barra y está en pantalla siempre. */
  presence: "available" | "busy_open" | "do_not_disturb";
  title: string | null;
  /**
   * El huso de esta persona (0056). Nulo = no lo ha dicho, y entonces manda
   * UTC.
   *
   * Va en la sesión y no en una ruta aparte porque lo necesita cualquier
   * pantalla que pinte una fecha, y pedirlo por su cuenta obligaría a cada una
   * a esperar una petición más para saber en qué día vive quien mira.
   */
  timezone: string | null;
};

async function loadMe(db: Db, userId: string): Promise<Me> {
  const { rows } = await db.query<Me>(
    `select u.id, u.email::text as "email",
            p.display_name as "displayName",
            p.avatar_key    as "avatarKey",
            p.avatar_url    as "avatarUrl",
            p.usa_personaje as "usaPersonaje",
            (p.recorrido_visto is not null) as "recorridoVisto",
            p.presence, p.title, p.timezone,
            (u.email_verified_at is not null) as "emailVerified"
       from users u
       join profiles p on p.id = u.id
      where u.id = $1`,
    [userId],
  );
  const me = rows[0] as (Me & { avatarKey: string | null }) | undefined;
  if (!me) throw unauthorized("la cuenta ya no existe");

  /**
   * La foto, YA RESUELTA, y la clave no sale de aquí.
   *
   * LA SUBIDA GANA A LA DE GOOGLE (0057): si alguien se molestó en poner una
   * foto, esa es la que quiere — la de Google llegó sola. Se decide en este
   * único sitio para que ninguna pantalla tenga que conocer la regla: la que
   * se la olvidara enseñaría la de Google a quien acaba de cambiarla, y se
   * vería perfectamente normal.
   *
   * Firmar cuesta un HMAC local, no una llamada al almacén, y esto corre una
   * vez por sesión y no por cada pintada.
   */
  const { avatarKey, ...resto } = me;
  return {
    ...resto,
    // Si eligió el personaje, no se manda ninguna foto: quien pinta la chapa
    // decide por lo que RECIBE, no por una regla que tenga que recordar.
    avatarUrl: resto.usaPersonaje
      ? null
      : avatarKey
        ? await signDownload(avatarKey, "foto", "inline")
        : resto.avatarUrl,
  };
}

/** Abre sesión: token de acceso corto y token de refresco rotatorio. */
async function openSession(
  db: Db,
  userId: string,
  userAgent: string,
  /**
   * El nombre y la marca de conexión de agente, que tienen que sobrevivir a la
   * rotación. Al renovar se consume la sesión y se abre otra; si no se
   * arrastraran, la primera renovación convertiría una conexión de agente en
   * una sesión anónima: seguiría viva y con todo el acceso, pero desaparecería
   * de la lista de conexiones y ya no habría forma de encontrarla para
   * revocarla.
   */
  etiqueta: { label: string; isAgent: boolean } = { label: "", isAgent: false },
): Promise<{ accessToken: string; refreshToken: string }> {
  const { token, hash } = newRefreshToken();
  const expiresAt = new Date(Date.now() + refreshTtlSeconds * 1000);
  await db.query("select public.session_open($1, $2, $3, $4, $5, $6)", [
    userId,
    hash,
    expiresAt.toISOString(),
    userAgent.slice(0, 300),
    etiqueta.label,
    etiqueta.isAgent,
  ]);
  return { accessToken: await signAccessToken(userId), refreshToken: token };
}

/**
 * La puerta de las altas, en un solo sitio.
 *
 * Devuelve el hash de la invitación a canjear, o null si el alta no necesita
 * ninguna. Lanza si esta instancia no admite el alta.
 *
 * ESTÁ EXTRAÍDA A PROPÓSITO. Desde que hay dos maneras de darse de alta —con
 * contraseña y con Google— hay dos sitios que podrían olvidarse de comprobar
 * esto, y el que se olvide convierte una instancia de equipo en una donde entra
 * cualquiera que tenga una cuenta de Google. Una sola copia es la única forma
 * de que las dos digan siempre lo mismo.
 *
 * `SIGNUP_MODE=open` Y UNA INVITACIÓN NO SON EXCLUYENTES. Son dos preguntas
 * distintas: «¿puede esta persona tener una cuenta?» la responde `SIGNUP_MODE`,
 * y «¿entra a MI organización?» la responde la invitación. Con el registro
 * abierto, cualquiera puede darse de alta y aterriza sin organización, a crear
 * la suya — pero si trae un token, es porque alguien lo invitó a una concreta,
 * y ese token se canjea igual: si `SIGNUP_MODE=open` lo saltara, quien invitas
 * tú a tu organización se registraría como un desconocido más, flotando sin
 * ella, y la invitación se habría escrito para nada.
 */
export async function puertaDeAlta(
  db: Db,
  email: string,
  inviteToken?: string,
): Promise<string | null> {
  const { rows: conteo } = await db.query<{ user_count: string }>("select public.user_count()");
  const esPrimera = Number(conteo[0]!.user_count) === 0;

  // La primera cuenta siempre puede entrar y sin invitación que canjear: no
  // existe todavía ninguna organización desde la que alguien pudiera haberla
  // emitido. Si no fuera así, no habría nadie que pudiera invitar a nadie y la
  // instancia quedaría cerrada para siempre.
  if (esPrimera) return null;

  if (!inviteToken) {
    // Sin token, la pregunta es solo «¿admite esta instancia altas sueltas?».
    if (env.SIGNUP_MODE === "open") return null;
    throw forbidden("esta instancia solo admite altas por invitación");
  }

  // Con token, se valida y se canjea SIEMPRE, sea cual sea SIGNUP_MODE: es la
  // única manera de que una invitación a una organización concreta siga
  // significando algo cuando el registro general está abierto.
  const { rows: invitaciones } = await db.query<{
    email: string;
    expired: boolean;
    accepted: boolean;
  }>(
    `select email::text as email, expired, accepted
       from public.invitation_by_token($1)`,
    [hashToken(inviteToken)],
  );
  const invitacion = invitaciones[0];

  if (!invitacion || invitacion.expired || invitacion.accepted) {
    throw forbidden("la invitación no es válida o ha caducado");
  }
  // La invitación es para una dirección concreta. Sin esto, reenviar el correo
  // a otra persona le daría acceso a la organización.
  if (invitacion.email.toLowerCase() !== email) {
    throw forbidden(`esa invitación es para ${invitacion.email}`);
  }
  return hashToken(inviteToken);
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  /**
   * Alta.
   *
   * Por defecto solo por invitación: una instancia de equipo con el registro
   * abierto es una instancia donde entra cualquiera que encuentre la URL. Las
   * dos excepciones son `SIGNUP_MODE=open` y la primera cuenta de la
   * instancia, porque si no, no habría nadie que pudiera invitar.
   */
  app.post("/auth/register", limiteEstricto, async (request, reply) => {
    const { email, password, displayName, inviteToken } = parseBody(registration, request.body);
    const passwordHash = await hashPassword(password);

    const { me, tokens } = await withUser(null, async (db) => {
      const invitacionHash = await puertaDeAlta(db, email, inviteToken);

      const { rows } = await db.query<{ register_user: string }>(
        "select public.register_user($1, $2, $3)",
        [email, passwordHash, displayName],
      );
      const userId = rows[0]!.register_user;

      // Canjear la invitación en la misma transacción que el alta: si fallara
      // después, quedaría una cuenta creada fuera de toda organización y con
      // la invitación gastada.
      if (invitacionHash) {
        await db.query("select public.accept_invitation($1,$2)", [invitacionHash, userId]);
      }

      await enviarVerificacion(db, userId, email);

      const tokens = await openSession(db, userId, request.headers["user-agent"] ?? "");
      return {
        me: { id: userId, email, displayName, avatarUrl: null, emailVerified: false },
        tokens,
      };
    });

    setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
    return reply.status(201).send({ user: me, accessToken: tokens.accessToken });
  });

  app.post("/auth/login", limiteEstricto, async (request, reply) => {
    const { email, password } = parseBody(credentials, request.body);

    const result = await withUser(null, async (db) => {
      const { rows } = await db.query<{ user_id: string; password_hash: string | null }>(
        "select user_id, password_hash from public.auth_credentials($1)",
        [email],
      );
      const found = rows[0];

      // Sin cuenta, o con una que solo entra por Google y no tiene contraseña.
      // Las dos gastan el mismo tiempo que una comprobación real: sin eso, la
      // diferencia de latencia deja enumerar qué correos tienen cuenta, y
      // ahora además cuáles de ellos usan Google.
      if (!found || found.password_hash === null) {
        await burnTime(password);
        return null;
      }

      if (!(await verifyPassword(password, found.password_hash))) return null;

      const tokens = await openSession(db, found.user_id, request.headers["user-agent"] ?? "");
      return { userId: found.user_id, tokens };
    });

    if (!result) {
      // Un solo mensaje para «no existe» y «contraseña incorrecta».
      throw new HttpError(401, "correo o contraseña incorrectos", "credenciales_invalidas");
    }

    const me = await withUser(result.userId, (db) => loadMe(db, result.userId));

    if (env.REQUIRE_EMAIL_VERIFICATION && !me.emailVerified) {
      // Sin cookies: la sesión no llega a abrirse. El token de refresco que se
      // creó arriba queda huérfano y caduca solo.
      throw forbidden("confirma tu correo antes de entrar");
    }

    setSessionCookies(reply, result.tokens.accessToken, result.tokens.refreshToken);
    return reply.send({ user: me, accessToken: result.tokens.accessToken });
  });

  /**
   * Rotación del token de refresco: se canjea y se revoca en la misma
   * sentencia (ver session_consume), así que reutilizar uno ya gastado no
   * devuelve nada. Un token robado sirve una sola vez y deja de valer en
   * cuanto el dueño legítimo refresque.
   */
  app.post("/auth/refresh", async (request, reply) => {
    const presented = request.cookies[REFRESH_COOKIE];
    if (!presented) throw unauthorized("no hay token de refresco");

    const result = await withUser(null, async (db) => {
      const { rows } = await db.query<{
        user_id: string;
        label: string;
        is_agent: boolean;
      }>("select user_id, label, is_agent from public.session_consume($1)", [
        hashRefreshToken(presented),
      ]);
      const consumed = rows[0];
      if (!consumed) return null;
      const tokens = await openSession(db, consumed.user_id, request.headers["user-agent"] ?? "", {
        label: consumed.label,
        isAgent: consumed.is_agent,
      });
      return { userId: consumed.user_id, tokens };
    });

    if (!result) {
      clearSessionCookies(reply);
      throw unauthorized("la sesión ha caducado");
    }

    const me = await withUser(result.userId, (db) => loadMe(db, result.userId));

    if (env.REQUIRE_EMAIL_VERIFICATION && !me.emailVerified) {
      // Sin cookies: la sesión no llega a abrirse. El token de refresco que se
      // creó arriba queda huérfano y caduca solo.
      throw forbidden("confirma tu correo antes de entrar");
    }

    setSessionCookies(reply, result.tokens.accessToken, result.tokens.refreshToken);
    return reply.send({ user: me, accessToken: result.tokens.accessToken });
  });

  app.post("/auth/logout", async (request, reply) => {
    const presented = request.cookies[REFRESH_COOKIE];
    if (presented) {
      await withUser(null, (db) =>
        db.query("select public.session_revoke($1)", [hashRefreshToken(presented)]),
      );
    }
    clearSessionCookies(reply);
    return reply.status(204).send();
  });

  /**
   * Quién soy, y qué sabe hacer ESTA instalación.
   *
   * `capacidades` viaja aquí y no en una ruta propia porque la pantalla ya pide
   * esto al cargar: una petición más solo para preguntar si una entrada del
   * menú se enseña se haría en todas las pantallas y no contestaría nada que no
   * se pudiera contestar en la primera.
   *
   * DOS CLASES DE CAPACIDAD, Y CONVIENE NO MEZCLARLAS.
   *
   * Las primeras dicen si esta instalación SABE hacer algo. Los repositorios
   * alojados y el MCP remoto vienen apagados porque sin volumen y sin esa ruta
   * no funcionan: el menú llevaría a una pantalla que contesta 404, que es la
   * forma equivocada de que falte algo.
   *
   * Las segundas —`modulosEncendidos()`— dicen qué se ha DECIDIDO enseñar.
   * Esos módulos funcionan; se quitan del menú para recortar la navegación, y
   * vienen encendidos porque el valor que no rompe nada es que sigan estando.
   * Apagar uno no lo borra: su ruta sigue contestando a quien entre directo,
   * que es lo que permite volver a encenderlo sin devolver código.
   *
   * Para la pantalla las dos son lo mismo —una entrada del menú que sale o no—
   * y por eso viajan juntas. Quien las pone es quien tiene que distinguirlas.
   */
  app.get("/auth/me", { onRequest: requireSession }, async (request) => {
    const userId = requireUser(request);
    const me = await withUser(userId, (db) => loadMe(db, userId));
    return {
      user: me,
      capacidades: {
        reposAlojados: env.REPOS_ALOJADOS,
        // Si esta instalación atiende el MCP por URL. Sin esto, la pantalla
        // enseñaría una dirección para pegar en Claude que contesta 404 —peor
        // que no enseñar nada, porque parece que lo roto es el Claude de quien
        // lo intenta.
        mcpRemoto: env.MCP_REMOTE_ENABLED,
        ...modulosEncendidos(),
      },
    };
  });

  /**
   * Token efímero para el WebSocket.
   *
   * El navegador no deja fijar cabeceras en `new WebSocket()`, así que la
   * alternativa habitual es mandar el token en la URL — donde acaba en los
   * registros del servidor y del proxy. Este token dura un minuto y sirve solo
   * para abrir la conexión.
   */
  app.get("/auth/ws-ticket", { onRequest: requireSession }, async (request) => {
    const userId = requireUser(request);
    return { ticket: await signAccessToken(userId), expiresIn: 60 };
  });

  // ---------------------------------------------------------------------------
  // Entrar con Google
  //
  // Solo existen si las tres variables están puestas. Una ruta a medias que
  // falla en el viaje de vuelta es peor que una que no existe: el botón se
  // enseña, la persona sale a Google, y vuelve a un error que no puede
  // interpretar.
  // ---------------------------------------------------------------------------
  if (googleConfigurado()) {
    const COOKIE_TRANSITO = "devup_google";

    const volverAlLogin = (reply: FastifyReply, motivo: string) =>
      reply.redirect(`${env.APP_BASE_URL}/login?error=${encodeURIComponent(motivo)}`);

    app.get("/auth/google", limiteEstricto, async (request, reply) => {
      const q = request.query as { invite?: string; escritorio?: string; reto?: string };
      // DevUp de escritorio: los dos van juntos o no va ninguno.
      let escritorio: { puerto: number; reto: string } | undefined;
      if (q.escritorio !== undefined || q.reto !== undefined) {
        const puerto = puertoValido(q.escritorio);
        const reto = retoValido(q.reto);
        if (!puerto || !reto) return volverAlLogin(reply, "la app de escritorio pidió una entrada no válida");
        escritorio = { puerto, reto };
      }
      const { url, transito } = comenzar(q.invite, escritorio);

      void reply.setCookie(COOKIE_TRANSITO, JSON.stringify(transito), {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        // `lax` y no `strict`: el navegador vuelve de Google por una navegación
        // de nivel superior, y con `strict` no mandaría la cookie — el callback
        // no encontraría el estado y el viaje fallaría siempre.
        sameSite: "lax",
        path: "/auth",
        maxAge: 600,
      });

      return reply.redirect(url);
    });

    app.get("/auth/google/callback", limiteEstricto, async (request, reply) => {
      const { code, state, error } = request.query as {
        code?: string;
        state?: string;
        error?: string;
      };

      // Cancelar en la pantalla de Google es un caso normal, no una avería.
      if (error) return volverAlLogin(reply, "se canceló la entrada con Google");

      const crudo = request.cookies[COOKIE_TRANSITO];
      void reply.clearCookie(COOKIE_TRANSITO, { path: "/auth" });
      if (!crudo || !code || !state) {
        return volverAlLogin(reply, "la sesión de entrada caducó, inténtalo otra vez");
      }

      let transito: TransitoGoogle;
      try {
        transito = JSON.parse(crudo) as TransitoGoogle;
      } catch {
        return volverAlLogin(reply, "la sesión de entrada no es válida");
      }

      // El anti-CSRF. Sin esta comparación, alguien puede hacer que tu
      // navegador complete el callback con SU código, y acabarías dentro de la
      // cuenta de otra persona creyendo que es la tuya.
      if (transito.estado !== state) {
        return volverAlLogin(reply, "la sesión de entrada no coincide");
      }

      let identidad: IdentidadGoogle;
      try {
        identidad = await canjear(code, transito.verificador);
      } catch (fallo) {
        request.log.warn(
          { err: fallo instanceof Error ? fallo.message : fallo },
          "falló el canje con Google",
        );
        return volverAlLogin(reply, "Google no completó la entrada");
      }

      // Sin esto, cualquiera puede crear una cuenta de Google declarando una
      // dirección que no es suya y entrar aquí como esa persona. Es la
      // diferencia entre que Google lo haya comprobado y que alguien lo haya
      // escrito en un formulario.
      if (!identidad.emailVerificado) {
        return volverAlLogin(reply, "Google no ha verificado ese correo");
      }

      try {
        const tokens = await withUser(null, async (db) => {
          // 1. ¿Es alguien que ya entró con este mismo Google?
          const { rows: porSub } = await db.query<{ auth_by_google_sub: string | null }>(
            "select public.auth_by_google_sub($1)",
            [identidad.sub],
          );
          let userId = porSub[0]?.auth_by_google_sub ?? null;

          if (!userId) {
            // 2. ¿Existe ya una cuenta con ese correo? Entonces se enlaza, en
            //    vez de crear una segunda cuenta para la misma persona.
            const { rows: existentes } = await db.query<{
              user_id: string;
              google_sub: string | null;
            }>("select user_id, google_sub from public.auth_identity($1)", [identidad.email]);
            const existente = existentes[0];

            if (existente) {
              if (existente.google_sub) {
                // Ya tiene OTRO Google enlazado. Reapuntarlo sería dejar que
                // quien controle una cuenta de Google se quede con la de otra
                // persona que use el mismo correo.
                throw new HttpError(409, "esa cuenta ya está enlazada con otro Google");
              }
              await db.query("select public.link_google($1,$2)", [existente.user_id, identidad.sub]);
              userId = existente.user_id;
            } else {
              // 3. Es un alta nueva, y pasa por la misma puerta que la de
              //    contraseña. Sin esto, tener una cuenta de Google bastaría
              //    para entrar en una instancia que es solo por invitación.
              const invitacionHash = await puertaDeAlta(db, identidad.email, transito.invitacion);

              const { rows } = await db.query<{ register_google_user: string }>(
                "select public.register_google_user($1,$2,$3,$4)",
                [identidad.email, identidad.sub, identidad.nombre, identidad.avatar],
              );
              userId = rows[0]!.register_google_user;

              if (invitacionHash) {
                await db.query("select public.accept_invitation($1,$2)", [invitacionHash, userId]);
              }
            }
          }

          return openSession(db, userId, request.headers["user-agent"] ?? "");
        });

        // Desde el escritorio: sin cookies. La sesión espera bajo un código de un
        // solo uso que solo canjea quien tiene el verificador (auth/escritorio.ts).
        if (transito.escritorio) {
          const codigo = guardarParaEscritorio(transito.escritorio.reto, tokens);
          return reply.redirect(urlDeVuelta(transito.escritorio.puerto, codigo));
        }
        setSessionCookies(reply, tokens.accessToken, tokens.refreshToken);
        // `/app` y no la base a secas: desde que la landing vive en la raíz,
        // `APP_BASE_URL` por sí solo es la portada pública, no el producto.
        // El acceso por correo ya hace `router.replace("/app")` en el cliente
        // tras entrar (login/page.tsx); a este viaje, que termina en el
        // servidor y no en React, le faltaba el mismo destino.
        return reply.redirect(`${env.APP_BASE_URL}/app`);
      } catch (fallo) {
        if (fallo instanceof HttpError) return volverAlLogin(reply, fallo.message);
        request.log.error({ err: fallo }, "falló la entrada con Google");
        return volverAlLogin(reply, "no se pudo completar la entrada");
      }
    });
  }

  /**
   * DevUp de escritorio canjea aquí el código que le llegó al volver de Google.
   * Devuelve los tokens en el cuerpo (la app los guarda cifrados con el almacén
   * del sistema) en vez de cookies. Existe aunque Google no esté configurado:
   * sin códigos guardados, siempre responde 401.
   */
  app.post("/auth/escritorio/canjear", limiteEstricto, async (request, reply) => {
    const cuerpo = (request.body ?? {}) as { codigo?: unknown; verificador?: unknown };
    const tokens = canjearParaEscritorio(cuerpo.codigo, cuerpo.verificador);
    if (!tokens) throw unauthorized("el código de entrada no es válido o caducó");
    void reply.header("cache-control", "no-store");
    return tokens;
  });

  app.get("/auth/sessions", { onRequest: requireSession }, async (request) => {
    const userId = requireUser(request);
    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `select id, user_agent as "userAgent", label, is_agent as "isAgent",
                created_at as "createdAt",
                expires_at as "expiresAt", revoked_at as "revokedAt"
           from sessions
          where revoked_at is null and expires_at > now()
          order by created_at desc`,
      );
      return { sessions: rows };
    });
  });

  /**
   * Conexiones de agente: la credencial con la que alguien conecta su propio
   * Claude a DevUP por MCP.
   *
   * NO ES UN TIPO DE TOKEN NUEVO. Es una sesión con nombre, de las mismas que
   * abre el navegador: mismo hash guardado, misma caducidad de 30 días, misma
   * rotación, misma revocación. Lo que cambia es que lleva un nombre para
   * poder distinguirla en la lista, y que el token se le enseña a la persona
   * una vez para que lo pegue en su configuración.
   *
   * EL TOKEN SE ENSEÑA UNA SOLA VEZ, y no por ceremonia: en la base solo hay
   * su hash, así que no es que no queramos volver a mostrarlo — es que no
   * podemos. Si se pierde, se revoca y se crea otra.
   */
  app.post(
    "/auth/agent-connections",
    { onRequest: requireSession, ...limiteEstricto },
    async (request) => {
      const userId = requireUser(request);
      const { label } = parseBody(
        z.object({ label: z.string().trim().min(1).max(60) }),
        request.body,
      );

      const { token, hash } = newRefreshToken();
      const expiresAt = new Date(Date.now() + refreshTtlSeconds * 1000);

      const connection = await withUser(userId, async (db) => {
        const { rows } = await db.query<{ agent_connection_open: string }>(
          "select public.agent_connection_open($1, $2, $3)",
          [label, hash, expiresAt.toISOString()],
        );
        return rows[0]!.agent_connection_open;
      });

      return {
        connection: { id: connection, label, expiresAt: expiresAt.toISOString() },
        // La única vez que este valor sale del servidor.
        token,
      };
    },
  );

  /**
   * Revocar una sesión por su id, que es lo que hace falta para poder cortar
   * una conexión de agente desde la pantalla.
   *
   * Sin función de base: la política `sessions_update` de la 0001 ya limita el
   * UPDATE a las filas propias, así que un id ajeno no encuentra fila y se va
   * en 404. El aislamiento lo pone RLS, no una comprobación aquí.
   */
  app.delete("/auth/sessions/:id", { onRequest: requireSession }, async (request, reply) => {
    const userId = requireUser(request);
    const { id } = parseParams(z.object({ id: z.string().uuid() }), request.params);

    const revocada = await withUser(userId, async (db) => {
      const { rowCount } = await db.query(
        "update sessions set revoked_at = now() where id = $1 and revoked_at is null",
        [id],
      );
      return (rowCount ?? 0) > 0;
    });

    if (!revocada) throw notFound("esa sesión no existe o ya estaba cortada");
    return reply.status(204).send();
  });
}
