import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireSession } from "../auth/plugin.js";
import { type Db, withUser } from "../db/pool.js";
import { env } from "../env.js";
import { olvidarNodo, retejerTarea } from "../lib/grafo.js";
import { badRequest, notFound, parseBody, parseParams, requireUser } from "../lib/http.js";
import { announceFileChange } from "../realtime/signaling.js";
import {
  buildStorageKey,
  deleteObject,
  headObject,
  signDownload,
  signUpload,
} from "../storage/s3.js";

const uuid = z.string().uuid();

const FILE_COLUMNS = `
  f.id, f.organization_id as "organizationId", f.workspace_id as "workspaceId",
  f.channel_id as "channelId", f.task_id as "taskId",
  -- De qué llamada salió, si salió de una. La columna existía desde la 0004 y
  -- se escribía al enlazar una grabación, pero no la leía nadie: en la
  -- biblioteca una grabación era indistinguible de cualquier otro archivo, y
  -- como tampoco se avisaba de que existía, grabar una llamada era para los
  -- demás como si no hubiera pasado.
  f.call_session_id as "callSessionId",
  -- En qué carpeta está (0053). La columna existía y no salía de la API, así
  -- que la biblioteca no podía enseñar carpetas por mucho que la base las
  -- tuviera: es la mitad que faltaba, no una función nueva.
  f.folder_id as "carpetaId",
  f.name, f.description, f.mime_type as "mimeType",
  f.size_bytes::bigint as "sizeBytes", f.status, f.sha256, f.uploaded_by as "uploadedBy",
  f.created_at as "createdAt",
  coalesce(p.display_name, 'cuenta eliminada') as "uploadedByName",
  coalesce(
    (select json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color)
                     order by t.name)
       from file_tags ft join tags t on t.id = ft.tag_id
      where ft.file_id = f.id),
    '[]'::json
  ) as tags`;

async function loadFile(db: Db, fileId: string): Promise<Record<string, unknown>> {
  const { rows } = await db.query(
    `select ${FILE_COLUMNS}
       from files f
       left join profiles p on p.id = f.uploaded_by
      where f.id = $1 and f.deleted_at is null`,
    [fileId],
  );
  if (!rows[0]) throw notFound("archivo no encontrado");
  return rows[0];
}

/**
 * Asocia etiquetas a un archivo, quedándose solo con las que pertenecen a la
 * organización del archivo.
 *
 * La política de file_tags comprueba que el archivo sea visible, pero no dice
 * nada de la etiqueta: con un `unnest` directo, un id de etiqueta de otra
 * organización entraría y su nombre aparecería luego en el listado. No es fácil
 * de acertar —los ids ajenos no se pueden listar— pero tampoco hay razón para
 * dejarlo abierto.
 */
async function attachTags(db: Db, fileId: string, tagIds: string[]): Promise<void> {
  if (tagIds.length === 0) return;
  await db.query(
    `insert into file_tags (file_id, tag_id)
     select $1, t.id
       from tags t
      where t.id = any($2::uuid[])
        and t.organization_id = (select organization_id from files where id = $1)
     on conflict do nothing`,
    [fileId, tagIds],
  );
}

export async function fileRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("onRequest", requireSession);

  // --- Etiquetas ------------------------------------------------------------
  app.get("/organizations/:orgId/tags", async (request) => {
    const userId = requireUser(request);
    const { orgId } = parseParams(z.object({ orgId: uuid }), request.params);
    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        // El nombre del jefe viene en la misma fila: la pantalla de Categorías
        // lo enseña siempre, y pedirlo aparte sería una consulta por categoría.
        `select t.id, t.name, t.color,
                t.owner_id as "ownerId",
                p.display_name as "ownerName",
                (select count(*)::int from file_tags ft where ft.tag_id = t.id) as "fileCount"
           from tags t
           left join profiles p on p.id = t.owner_id
          where t.organization_id = $1 order by t.name`,
        [orgId],
      );
      return { tags: rows };
    });
  });

  app.post("/organizations/:orgId/tags", async (request, reply) => {
    const userId = requireUser(request);
    const { orgId } = parseParams(z.object({ orgId: uuid }), request.params);
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(40),
        // Sin valor por defecto a propósito: «no me dices color» y «lo quiero
        // gris» tienen que poder distinguirse, o resolver una categoría por su
        // nombre le borra el color que ya tenía. Ver `asegurarEtiqueta`.
        color: z
          .enum(["slate", "blue", "green", "amber", "red", "violet", "pink", "teal"])
          .optional(),
      }),
      request.body,
    );

    const tag = await withUser(userId, async (db) => {
      return asegurarEtiqueta(db, orgId, body.name, body.color ?? null, userId);
    });

    return reply.status(201).send({ tag });
  });

  /**
   * Renombrar una categoría, o cambiarle el color.
   *
   * NO SE PODÍA, y desde que las categorías filtran el tablero eso pesa: una
   * escrita con una errata se quedaba así para siempre, porque la única salida
   * era borrarla —y borrarla se lleva por delante su vínculo con todas las
   * tareas y archivos que la llevaban, que es una pérdida real de trabajo por
   * arreglar una letra.
   *
   * El `unique (organization_id, name)` de la 0002 sigue mandando: renombrar a
   * uno que ya existe se rechaza, y hay que decirlo con una frase y no con un
   * error de Postgres.
   */
  app.patch("/tags/:tagId", async (request) => {
    const userId = requireUser(request);
    const { tagId } = parseParams(z.object({ tagId: uuid }), request.params);
    const body = parseBody(
      z
        .object({
          name: z.string().trim().min(1).max(40).optional(),
          color: z
            .enum(["slate", "blue", "green", "amber", "red", "violet", "pink", "teal"])
            .optional(),
          /**
           * Quién lleva la rama. `null` explícito la deja sin jefe, que es
           * distinto de no mandar el campo — de ahí `nullish` y el uso de `in`
           * más abajo en vez de comprobar si es falsy.
           */
          ownerId: uuid.nullish(),
        })
        // Un PATCH sin nada que cambiar devolvería un 200 indistinguible de
        // haber funcionado. Se rechaza.
        .refine((v) => Object.keys(v).length > 0, {
          message: "no hay nada que cambiar: manda «name», «color» u «ownerId»",
        }),
      request.body,
    );

    const cuerpo = body as Record<string, unknown>;
    const cambiaJefe = "ownerId" in cuerpo;

    return withUser(userId, async (db) => {
      /**
       * Que el jefe sea de la organización de la categoría.
       *
       * LA BASE NO PUEDE COMPROBARLO: una clave foránea solo mira `users`, que
       * no sabe de organizaciones. Sin esto, cualquiera con acceso a una
       * categoría podría nombrar jefe a una persona de otra empresa pasando su
       * identificador a mano — y su nombre aparecería en una pantalla donde no
       * pinta nada. Se mira bajo RLS, así que la consulta solo ve lo que quien
       * llama ya podía ver.
       */
      if (cambiaJefe && body.ownerId) {
        const { rows: vale } = await db.query<{ ok: boolean }>(
          `select exists (
             select 1
               from organization_members m
               join tags g on g.organization_id = m.organization_id
              where g.id = $1 and m.user_id = $2
           ) as ok`,
          [tagId, body.ownerId],
        );
        if (!vale[0]?.ok) {
          throw badRequest("esa persona no pertenece a la organización de la categoría");
        }
      }

      const { rows } = await db
        .query<{ id: string; name: string; color: string; ownerId: string | null }>(
          `update tags
              set name = coalesce($2, name),
                  color = coalesce($3, color),
                  owner_id = case when $4 then $5::uuid else owner_id end
            where id = $1
        returning id, name, color, owner_id as "ownerId"`,
          [tagId, body.name ?? null, body.color ?? null, cambiaJefe, body.ownerId ?? null],
        )
        .catch((fallo: unknown) => {
          // 23505 es la violación de unicidad. Traducirla aquí es la diferencia
          // entre «ya tenéis una categoría con ese nombre» y un volcado de
          // Postgres en la pantalla.
          if (typeof fallo === "object" && fallo !== null && (fallo as { code?: string }).code === "23505") {
            throw badRequest("ya hay una categoría con ese nombre en esta organización");
          }
          throw fallo;
        });
      if (!rows[0]) throw notFound("categoría no encontrada");
      return { tag: rows[0] };
    });
  });

  app.delete("/tags/:tagId", async (request, reply) => {
    const userId = requireUser(request);
    const { tagId } = parseParams(z.object({ tagId: uuid }), request.params);
    await withUser(userId, (db) => db.query("delete from tags where id = $1", [tagId]));
    return reply.status(204).send();
  });

  /**
   * Los adjuntos de una tarea.
   *
   * Ruta propia y no un filtro del listado del espacio: quien abre una tarea
   * no sabe —ni tiene por qué— en qué espacio vive, y el aislamiento ya lo
   * pone RLS sobre `files`. Solo los que llegaron a subirse: un adjunto en
   * 'pending' es una reserva que puede no haber terminado nunca.
   */
  app.get("/tasks/:taskId/files", async (request) => {
    const userId = requireUser(request);
    const { taskId } = parseParams(z.object({ taskId: uuid }), request.params);

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `select ${FILE_COLUMNS}
           from files f
           left join profiles p on p.id = f.uploaded_by
          where f.task_id = $1 and f.status = 'ready' and f.deleted_at is null
          order by f.created_at asc`,
        [taskId],
      );
      return { files: rows };
    });
  });

  // --- Listado y búsqueda ---------------------------------------------------
  app.get("/workspaces/:workspaceId/files", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const query = parseBody(
      z.object({
        q: z.string().trim().max(200).optional(),
        channelId: uuid.optional(),
        tags: z.string().optional(), // ids separados por coma
        /**
         * En qué carpeta mirar. `raiz` es lo que no está en ninguna.
         *
         * AUSENTE NO ES LO MISMO QUE `raiz`, y esa diferencia es la que hace
         * que buscar siga funcionando: sin el parámetro se mira la biblioteca
         * ENTERA, que es lo que hay que hacer cuando alguien escribe en el
         * buscador — si buscar solo mirara la carpeta abierta, lo que se busca
         * sería justo lo que no se encuentra.
         */
        carpeta: z.union([z.literal("raiz"), uuid]).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(60),
        offset: z.coerce.number().int().min(0).default(0),
      }),
      request.query,
    );

    const tagIds = (query.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter((t) => /^[0-9a-f-]{36}$/i.test(t));

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `select ${FILE_COLUMNS}
           from files f
           left join profiles p on p.id = f.uploaded_by
          where f.workspace_id = $1
            and f.deleted_at is null
            and f.status = 'ready'
            and ($2::uuid is null or f.channel_id = $2)
            and (
              $7::text is null
              or ($7 = 'raiz' and f.folder_id is null)
              or f.folder_id::text = $7
            )
            and (
              $3::text is null
              or to_tsvector('simple', coalesce(f.name,'') || ' ' || coalesce(f.description,''))
                 @@ plainto_tsquery('simple', $3)
              or f.name ilike '%' || $3 || '%'
            )
            and (
              cardinality($4::uuid[]) = 0
              or (
                select count(distinct ft.tag_id) from file_tags ft
                 where ft.file_id = f.id and ft.tag_id = any($4::uuid[])
              ) = cardinality($4::uuid[])
            )
          order by f.created_at desc
          limit $5 offset $6`,
        [
          workspaceId,
          query.channelId ?? null,
          query.q && query.q.length > 0 ? query.q : null,
          tagIds,
          query.limit,
          query.offset,
          query.carpeta ?? null,
        ],
      );
      return { files: rows };
    });
  });

  app.get("/files/:fileId", async (request) => {
    const userId = requireUser(request);
    const { fileId } = parseParams(z.object({ fileId: uuid }), request.params);
    return withUser(userId, async (db) => ({ file: await loadFile(db, fileId) }));
  });

  // --- Comprobación de deduplicación SHA-256 (0074) ------------------------
  app.post("/workspaces/:workspaceId/files/dedup-check", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        hashes: z
          .array(z.string().trim().toLowerCase().regex(/^[0-9a-f]{64}$/))
          .min(1)
          .max(200),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      const { rows: ws } = await db.query<{ organizationId: string }>(
        `select organization_id as "organizationId" from workspaces where id = $1`,
        [workspaceId],
      );
      const organizationId = ws[0]?.organizationId;
      if (!organizationId) throw notFound("workspace no encontrado");

      const { rows } = await db.query<{
        sha256: string;
        id: string;
        name: string;
        sizeBytes: string;
        mimeType: string;
      }>(
        `select distinct on (sha256)
                sha256, id, name, size_bytes::bigint as "sizeBytes", mime_type as "mimeType"
           from files
          where organization_id = $1
            and sha256 = any($2::text[])
            and status = 'ready'
            and deleted_at is null
          order by sha256, created_at asc`,
        [organizationId, body.hashes],
      );

      const existentes: Record<
        string,
        { fileId: string; name: string; sizeBytes: string; mimeType: string }
      > = {};
      for (const r of rows) {
        existentes[r.sha256] = {
          fileId: r.id,
          name: r.name,
          sizeBytes: r.sizeBytes,
          mimeType: r.mimeType,
        };
      }
      return { existentes };
    });
  });

  // --- Subida ---------------------------------------------------------------
  /**
   * Paso 1: reservar la fila y devolver una URL firmada — o deduplicar al vuelo
   * si el mismo hash SHA-256 ya existe en S3 dentro de la misma organización.
   *
   * El orden —fila antes que objeto— es deliberado y contrario a lo que decía
   * el plan original. Ver la cabecera de db/migrations/0002_files.sql: con
   * subida directa al almacén, la API nunca se entera de si el cliente
   * terminó, así que reservar primero es lo único que mantiene todo objeto
   * referenciado por una fila.
   */
  app.post("/workspaces/:workspaceId/files", async (request, reply) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(255),
        mimeType: z.string().trim().max(255).default("application/octet-stream"),
        sizeBytes: z.number().int().min(0).max(env.MAX_UPLOAD_BYTES),
        channelId: uuid.nullish(),
        // Adjunto de una tarea del tablero. Que la tarea sea de ESTE espacio
        // lo comprueba la política de alta (0028), no esto: aquí solo se
        // valida la forma.
        taskId: uuid.nullish(),
        // La carpeta ABIERTA cuando se soltó el archivo. Null = la raíz. Antes
        // esta ruta no aceptaba ninguna, así que un archivo nacía siempre en la
        // raíz: subir dentro de una carpeta lo dejaba fuera de ella, sin avisar
        // — el archivo aparecía, solo que en el sitio equivocado.
        folderId: uuid.nullish(),
        description: z.string().trim().max(2000).default(""),
        /** Hash SHA-256 (64 hex) para evitar subir duplicados a S3 dentro de la org (0074). */
        sha256: z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[0-9a-f]{64}$/)
          .nullish(),
        /** Etiquetas iniciales, aplicadas de inmediato si el archivo se deduplica sin PUT. */
        tagIds: z.array(uuid).max(20).optional(),
      }),
      request.body,
    );

    const candidato = await withUser(userId, async (db) => {
      // La organización sale del workspace bajo RLS: si no se tiene acceso,
      // aquí no hay fila y la petición muere sin llegar a firmar nada.
      const { rows: ws } = await db.query<{ organizationId: string }>(
        `select organization_id as "organizationId" from workspaces where id = $1`,
        [workspaceId],
      );
      const organizationId = ws[0]?.organizationId;
      if (!organizationId) throw notFound("workspace no encontrado");

      if (body.folderId) {
        const { rows: carpeta } = await db.query(
          "select 1 from file_folders where id = $1 and workspace_id = $2",
          [body.folderId, workspaceId],
        );
        if (carpeta.length === 0) throw badRequest("esa carpeta no es de este espacio");
      }

      let existente: { storage_key: string; size_bytes: string; mime_type: string } | null = null;
      if (body.sha256) {
        const { rows: dup } = await db.query<{
          storage_key: string;
          size_bytes: string;
          mime_type: string;
        }>(
          `select storage_key, size_bytes::text, mime_type
             from files
            where organization_id = $1
              and sha256 = $2
              and status = 'ready'
              and deleted_at is null
            order by created_at asc
            limit 1`,
          [organizationId, body.sha256],
        );
        existente = dup[0] ?? null;
      }

      return { organizationId, existente };
    });

    // Verificamos fuera de la transacción que el objeto físico sigue existiendo
    // en S3 antes de crear una referencia deduplicada.
    if (candidato.existente) {
      const head = await headObject(candidato.existente.storage_key);
      if (head) {
        const deduplicado = await withUser(userId, async (db) => {
          const { rows } = await db.query<{ id: string; task_id: string | null }>(
            `insert into files
               (organization_id, workspace_id, channel_id, task_id, folder_id, storage_key, name,
                description, mime_type, size_bytes, sha256, uploaded_by, status)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'ready')
             returning id, task_id`,
            [
              candidato.organizationId,
              workspaceId,
              body.channelId ?? null,
              body.taskId ?? null,
              body.folderId ?? null,
              candidato.existente!.storage_key,
              body.name,
              body.description,
              body.mimeType || head.contentType,
              head.size,
              body.sha256 ?? null,
              userId,
            ],
          );
          const creadoId = rows[0]!.id;
          if (body.tagIds && body.tagIds.length > 0) {
            await attachTags(db, creadoId, body.tagIds);
          }
          if (rows[0]?.task_id) await retejerTarea(db, rows[0].task_id);
          const file = await loadFile(db, creadoId);
          announceFileChange(workspaceId, "created", creadoId);
          return file;
        });

        return reply.status(201).send({
          fileId: deduplicado.id,
          deduplicated: true,
          uploadUrl: null,
          expiresIn: 0,
          file: deduplicado,
        });
      }
    }

    const reserved = await withUser(userId, async (db) => {
      const storageKey = buildStorageKey(candidato.organizationId, workspaceId, body.name);
      const { rows } = await db.query<{ id: string; storage_key: string }>(
        `insert into files
           (organization_id, workspace_id, channel_id, task_id, folder_id, storage_key, name,
            description, mime_type, size_bytes, sha256, uploaded_by, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending')
         returning id, storage_key`,
        [
          candidato.organizationId,
          workspaceId,
          body.channelId ?? null,
          body.taskId ?? null,
          body.folderId ?? null,
          storageKey,
          body.name,
          body.description,
          body.mimeType,
          body.sizeBytes,
          body.sha256 ?? null,
          userId,
        ],
      );
      return rows[0]!;
    });

    return reply.status(201).send({
      fileId: reserved.id,
      deduplicated: false,
      uploadUrl: await signUpload(reserved.storage_key, body.mimeType),
      expiresIn: env.S3_SIGNED_URL_TTL,
    });
  });

  /**
   * Paso 2: confirmar. El tamaño y el tipo se toman del objeto real, no de lo
   * que dijo el cliente al reservar — quien firma la subida puede mentir sobre
   * ambas cosas.
   */
  app.post("/files/:fileId/confirm", async (request) => {
    const userId = requireUser(request);
    const { fileId } = parseParams(z.object({ fileId: uuid }), request.params);
    const body = parseBody(
      z.object({ tagIds: z.array(uuid).max(20).default([]) }),
      request.body ?? {},
    );

    const storageKey = await withUser(userId, async (db) => {
      const { rows } = await db.query<{ storage_key: string; status: string }>(
        "select storage_key, status from files where id = $1",
        [fileId],
      );
      if (!rows[0]) throw notFound("archivo no encontrado");
      return rows[0].storage_key;
    });

    const head = await headObject(storageKey);
    if (!head) {
      // La subida no llegó. Se retira la reserva para que no quede una fila
      // fantasma esperando al barrendero.
      await withUser(userId, (db) => db.query("delete from files where id = $1", [fileId]));
      throw badRequest("la subida no llegó a completarse");
    }

    if (head.size > env.MAX_UPLOAD_BYTES) {
      await withUser(userId, (db) => db.query("delete from files where id = $1", [fileId]));
      await deleteObject(storageKey);
      throw badRequest("el archivo supera el tamaño máximo permitido");
    }

    return withUser(userId, async (db) => {
      const { rows: confirmado } = await db.query<{ task_id: string | null }>(
        `update files set status = 'ready', size_bytes = $2, mime_type = $3
          where id = $1 returning task_id`,
        [fileId, head.size, head.contentType],
      );
      await attachTags(db, fileId, body.tagIds);

      // Aquí —y no al reservar— es donde el archivo empieza a existir de verdad:
      // `retejerTarea` solo mira los que están en `ready`, así que tejer antes
      // no habría encontrado nada.
      if (confirmado[0]?.task_id) await retejerTarea(db, confirmado[0].task_id);
      const file = await loadFile(db, fileId);
      announceFileChange(String(file.workspaceId), "created", fileId);
      return { file };
    });
  });

  // --- Carpetas (0053) ------------------------------------------------------
  //
  // Una carpeta es DÓNDE vive un archivo; las etiquetas son lo que cruza. La
  // misma división que ramas y etiquetas en el tablero, a propósito: el
  // producto se explica mejor con una regla que con dos parecidas.

  app.get("/workspaces/:workspaceId/carpetas", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `select f.id, f.name as nombre, f.parent_id as "padreId",
                (select count(*) from files a
                  where a.folder_id = f.id and a.status = 'ready' and a.deleted_at is null
                )::int as archivos,
                (select count(*) from file_folders h where h.parent_id = f.id)::int as subcarpetas
           from file_folders f
          where f.workspace_id = $1
          order by f.name`,
        [workspaceId],
      );
      // El árbol se arma en el cliente a partir de `padreId`. Devolverlo ya
      // anidado obligaría a recorrerlo aquí para que la pantalla lo desarmara y
      // lo volviera a armar a su manera.
      return { carpetas: rows };
    });
  });

  app.post("/workspaces/:workspaceId/carpetas", async (request, reply) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        nombre: z.string().trim().min(1).max(60),
        padreId: uuid.nullish(),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `insert into file_folders (workspace_id, parent_id, name, created_by)
         values ($1,$2,$3,$4)
         returning id, name as nombre, parent_id as "padreId"`,
        [workspaceId, body.padreId ?? null, body.nombre, userId],
      );
      return reply.status(201).send({ carpeta: rows[0] });
    });
  });

  /**
   * Renombrar o mover una carpeta.
   *
   * Mover es cambiarle el padre, y ahí es donde puede aparecer un anillo: A
   * dentro de B y B dentro de A son dos gestos normales por separado. Lo impide
   * el disparador de la 0053, no un `if` de aquí — porque también se puede
   * escribir la tabla por otras puertas, y una regla que solo vive en una ruta
   * es una regla que se salta por cualquier otra.
   */
  app.patch("/carpetas/:carpetaId", async (request) => {
    const userId = requireUser(request);
    const { carpetaId } = parseParams(z.object({ carpetaId: uuid }), request.params);
    const body = parseBody(
      z.object({
        nombre: z.string().trim().min(1).max(60).optional(),
        padreId: uuid.nullish(),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `update file_folders
            set name = coalesce($2, name),
                parent_id = case when $3::boolean then $4::uuid else parent_id end
          where id = $1
          returning id, name as nombre, parent_id as "padreId"`,
        [
          carpetaId,
          body.nombre ?? null,
          // `padreId` presente y nulo significa «llévala a la raíz», que no es
          // lo mismo que «no lo toques». Sin este booleano las dos cosas se
          // escriben igual y mover algo a la raíz sería imposible.
          "padreId" in body,
          body.padreId ?? null,
        ],
      );
      if (!rows[0]) throw notFound("esa carpeta no existe o no está a tu alcance");
      return { carpeta: rows[0] };
    });
  });

  app.delete("/carpetas/:carpetaId", async (request, reply) => {
    const userId = requireUser(request);
    const { carpetaId } = parseParams(z.object({ carpetaId: uuid }), request.params);

    await withUser(userId, async (db) => {
      // Los archivos NO se van con ella (0053, `on delete set null`): suben a la
      // raíz. Las subcarpetas sí. Reorganizar no puede borrar lo que alguien
      // subió.
      const { rowCount } = await db.query("delete from file_folders where id = $1", [carpetaId]);
      if (rowCount === 0) throw notFound("esa carpeta no existe o no está a tu alcance");
    });
    return reply.status(204).send();
  });

  // --- Descarga -------------------------------------------------------------
  app.get("/files/:fileId/download-url", async (request) => {
    const userId = requireUser(request);
    const { fileId } = parseParams(z.object({ fileId: uuid }), request.params);
    const { disposition } = parseBody(
      z.object({ disposition: z.enum(["inline", "attachment"]).default("inline") }),
      request.query,
    );

    // Firmar sin comprobar antes la pertenencia sería la fuga entre clientes
    // que las políticas de almacenamiento evitaban en el diseño anterior. La
    // comprobación es este SELECT: si RLS no devuelve la fila, no se firma.
    const file = await withUser(userId, async (db) => {
      const { rows } = await db.query<{ storage_key: string; name: string }>(
        "select storage_key, name from files where id = $1 and deleted_at is null",
        [fileId],
      );
      if (!rows[0]) throw notFound("archivo no encontrado");
      return rows[0];
    });

    return {
      url: await signDownload(file.storage_key, file.name, disposition),
      expiresIn: env.S3_SIGNED_URL_TTL,
    };
  });

  /**
   * Firmar varias de golpe, para poder pintar miniaturas en una rejilla.
   *
   * POR QUÉ NO VALE LA DE ARRIBA REPETIDA. La biblioteca enseña veinte archivos
   * a la vez: veinte peticiones para pintar una pantalla es lo que convierte
   * «se ve la imagen» en «la pantalla tarda». Y meterlas en el listado tampoco
   * vale — firmaría cada vez que alguien ordena o filtra, gaste o no las
   * miniaturas.
   *
   * SE FIRMA SOLO LO QUE SE PUEDE VER, y eso no es una comprobación aparte: es
   * el mismo SELECT. Lo que RLS no devuelva no sale en el mapa, así que pedir
   * el identificador de un archivo ajeno no devuelve un error que confirme que
   * existe — devuelve un hueco, igual que uno inventado.
   *
   * `inline` y no `attachment`: esto es para MIRAR. El tope de cincuenta es el
   * de una pantalla larga, no un límite de seguridad.
   */
  app.post("/files/urls", async (request) => {
    const userId = requireUser(request);
    const { ids } = parseBody(
      z.object({ ids: z.array(uuid).min(1).max(50) }),
      request.body,
    );

    const archivos = await withUser(userId, async (db) => {
      const { rows } = await db.query<{ id: string; storage_key: string; name: string }>(
        `select id, storage_key, name from files
          where id = any($1::uuid[]) and deleted_at is null and status = 'ready'`,
        [ids],
      );
      return rows;
    });

    const urls: Record<string, string> = {};
    // En serie y no con Promise.all: firmar es cálculo local, no red, y cuando
    // una firma falla queremos saber cuál — con `all` se pierde el resto.
    for (const archivo of archivos) {
      urls[archivo.id] = await signDownload(archivo.storage_key, archivo.name, "inline");
    }

    return { urls, expiresIn: env.S3_SIGNED_URL_TTL };
  });

  // --- Edición y borrado ----------------------------------------------------
  app.patch("/files/:fileId", async (request) => {
    const userId = requireUser(request);
    const { fileId } = parseParams(z.object({ fileId: uuid }), request.params);
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(255).optional(),
        description: z.string().trim().max(2000).optional(),
        tagIds: z.array(uuid).max(20).optional(),
        /** Nulo explícito = a la raíz. Ausente = no se toca. */
        carpetaId: uuid.nullish(),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      if (body.name !== undefined || body.description !== undefined) {
        const { rowCount } = await db.query(
          `update files set name = coalesce($2, name), description = coalesce($3, description)
            where id = $1`,
          [fileId, body.name ?? null, body.description ?? null],
        );
        if (rowCount === 0) throw notFound("archivo no encontrado");
      }

      if ("carpetaId" in body) {
        const { rowCount } = await db.query(
          "update files set folder_id = $2 where id = $1",
          [fileId, body.carpetaId ?? null],
        );
        if (rowCount === 0) throw notFound("archivo no encontrado");
      }

      if (body.tagIds) {
        await db.query("delete from file_tags where file_id = $1 and tag_id <> all($2::uuid[])", [
          fileId,
          body.tagIds,
        ]);
        await attachTags(db, fileId, body.tagIds);
      }

      const file = await loadFile(db, fileId);
      announceFileChange(String(file.workspaceId), "updated", fileId);
      return { file };
    });
  });

  app.delete("/files/:fileId", async (request, reply) => {
    const userId = requireUser(request);
    const { fileId } = parseParams(z.object({ fileId: uuid }), request.params);

    const removed = await withUser(userId, async (db) => {
      // El borrado de un archivo es DEFINITIVO —la fila se va— y `graph_links`
      // no guarda clave ajena hacia él. Se limpia ANTES por lo que explica
      // `olvidarNodo`: en cuanto la fila no está, la política de enlaces exige
      // ver los dos extremos, contesta que no, y esas aristas quedan sin forma
      // de borrarse ni de leerse. Si el borrado de abajo acaba no ocurriendo
      // —RLS decide quién puede: el que subió o un administrador—, se lanza y
      // la transacción de `withUser` devuelve los enlaces a su sitio.
      await olvidarNodo(db, "archivo", fileId);

      const { rows } = await db.query<{
        storage_key: string;
        workspace_id: string;
        task_id: string | null;
      }>("delete from files where id = $1 returning storage_key, workspace_id, task_id", [fileId]);

      if (!rows[0]) throw notFound("archivo no encontrado");

      // Y la tarea se retejé porque le falta un adjunto: `retejerTarea` mira lo
      // que hay ahora, así que la arista que sobraba no se vuelve a escribir.
      if (rows[0].task_id) await retejerTarea(db, rows[0].task_id);

      // Solo borramos el objeto físico en S3 si ninguna otra fila de la
      // organización sigue apuntando a la misma `storage_key` (0074).
      const { rows: uso } = await db.query<{ en_uso: boolean }>(
        "select public.storage_key_in_use($1) as en_uso",
        [rows[0].storage_key],
      );
      return { ...rows[0], sigueEnUso: Boolean(uso[0]?.en_uso) };
    });

    if (!removed.sigueEnUso) {
      await deleteObject(removed.storage_key);
    }
    announceFileChange(removed.workspace_id, "deleted", fileId);
    return reply.status(204).send();
  });
}

/**
 * Da de alta una etiqueta, o devuelve la que ya hubiera.
 *
 * Crear una etiqueta que ya existe devuelve la existente en vez de un
 * conflicto: quien escribe «diseño» en el selector quiere esa etiqueta, no un
 * error. Extraida porque el asistente tambien la necesita — marca con
 * «agente» todo lo que crea, y esa marca es lo que hace revisable y
 * reversible que un modelo escriba en el tablero de un equipo.
 */
export async function asegurarEtiqueta(
  db: Db,
  organizationId: string,
  nombre: string,
  /**
   * Null cuando quien llama solo sabe el NOMBRE de la categoría.
   *
   * POR QUÉ IMPORTA LA DIFERENCIA. El color tenía valor por defecto y el
   * `do update` lo escribía siempre, así que resolver por nombre una categoría
   * que ya existía le borraba a la organización el color que alguien le había
   * puesto: «Ventas» en verde volvía a gris. Mientras solo lo llamaba la
   * etiqueta «agente» —que siempre manda violeta— no se notaba; con la puerta
   * MCP poniendo categorías, pasaría en cada tarea que creara un agente.
   *
   * Ahora null quiere decir «no toques el color», y un color de verdad sigue
   * mandando, que es lo que hace falta cuando lo elige una persona.
   */
  color: string | null,
  autor: string,
): Promise<{ id: string; name: string; color: string }> {
  const { rows } = await db.query<{ id: string; name: string; color: string }>(
    `insert into tags (organization_id, name, color, created_by)
     values ($1, $2, coalesce($3, 'slate'), $4)
     on conflict (organization_id, name) do update set color = coalesce($3, tags.color)
     returning id, name, color`,
    [organizationId, nombre, color, autor],
  );
  return rows[0]!;
}
