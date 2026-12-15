import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireSession } from "../auth/plugin.js";
import { withUser } from "../db/pool.js";
import { notFound, parseBody, parseParams, parseQuery, requireUser } from "../lib/http.js";
import {
  construirGrafoNotas,
  extraerWikilinks,
  normalizarSlugNota,
  sha256Texto,
  type NotaResumenPkm,
} from "../lib/notas-pkm.js";
import { normalizarSlugTag } from "../lib/plan-md.js";

const uuid = z.string().uuid();

export async function notasRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("onRequest", requireSession);

  /** Lista las notas PKM del workspace y calcula su grafo de `[[wikilinks]]`. */
  app.get("/workspaces/:workspaceId/notes", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const { repoSlug } = parseQuery(
      z.object({ repoSlug: z.string().trim().max(64).optional() }),
      request.query,
    );

    return withUser(userId, async (db) => {
      const params: unknown[] = [workspaceId];
      let where = "workspace_id = $1";
      if (repoSlug) {
        params.push(normalizarSlugTag(repoSlug));
        where += ` and repo_slug = $${params.length}`;
      }

      const { rows } = await db.query<{
        id: string;
        repoSlug: string;
        slug: string;
        title: string;
        contentMd: string;
        links: string[];
        sha256: string;
        updatedAt: string;
      }>(
        `select id, repo_slug as "repoSlug", slug, title,
                content_md as "contentMd", links, sha256, updated_at as "updatedAt"
           from workspace_notes
          where ${where}
          order by repo_slug, title`,
        params,
      );

      const notes: NotaResumenPkm[] = rows.map((r) => ({
        id: r.id,
        repoSlug: r.repoSlug,
        slug: r.slug,
        title: r.title,
        links: Array.isArray(r.links) ? r.links : [],
        sha256: r.sha256,
        updatedAt: r.updatedAt,
        excerpt: r.contentMd
          .replace(/^#+\s+/gm, "")
          .replace(/```[\s\S]*?```/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 180),
      }));

      return { notes, grafo: construirGrafoNotas(notes) };
    });
  });

  /** Lee una nota PKM completa por `slug` (y opcional `repoSlug`). */
  app.get("/workspaces/:workspaceId/notes/:slug", async (request) => {
    const userId = requireUser(request);
    const { workspaceId, slug } = parseParams(
      z.object({ workspaceId: uuid, slug: z.string().trim().min(1).max(160) }),
      request.params,
    );
    const { repoSlug } = parseQuery(
      z.object({ repoSlug: z.string().trim().max(64).optional() }),
      request.query,
    );

    return withUser(userId, async (db) => {
      const params: unknown[] = [workspaceId, slug];
      let sql = `select id, repo_slug as "repoSlug", slug, title,
                        content_md as "contentMd", links, sha256,
                        updated_by as "updatedBy", updated_at as "updatedAt"
                   from workspace_notes
                  where workspace_id = $1 and slug = $2`;
      if (repoSlug !== undefined) {
        params.push(normalizarSlugTag(repoSlug));
        sql += ` and repo_slug = $3`;
      }
      sql += " order by updated_at desc limit 1";

      const { rows } = await db.query(sql, params);
      if (!rows[0]) throw notFound("nota no encontrada");
      return { note: rows[0] };
    });
  });

  /** Sincronización en lote deduplicada por SHA-256 desde DevUp Desktop o subida web. */
  app.post("/workspaces/:workspaceId/notes/sync", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        repoSlug: z.string().trim().max(64).default(""),
        notas: z
          .array(
            z.object({
              slug: z.string().trim().min(1).max(160),
              title: z.string().trim().min(1).max(200),
              contentMd: z.string().max(400_000),
              links: z.array(z.string().trim().max(160)).max(200).optional(),
              sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
            }),
          )
          .max(250),
      }),
      request.body,
    );

    const repoSlug = normalizarSlugTag(body.repoSlug);

    return withUser(userId, async (db) => {
      const { rows: ws } = await db.query<{ organization_id: string }>(
        "select organization_id from workspaces where id = $1",
        [workspaceId],
      );
      if (!ws[0]) throw notFound("workspace no encontrado");
      const orgId = ws[0].organization_id;

      const { rows: existentes } = await db.query<{ slug: string; sha256: string; updated_at: string }>(
        "select slug, sha256, updated_at from workspace_notes where workspace_id = $1 and repo_slug = $2",
        [workspaceId, repoSlug],
      );
      const porSlug = new Map(existentes.map((e) => [e.slug, e]));

      let creadas = 0;
      let actualizadas = 0;
      let sinCambios = 0;

      for (const n of body.notas) {
        const slug = normalizarSlugNota(n.slug) || n.slug.trim();
        const sha = n.sha256 ?? sha256Texto(n.contentMd);
        const links = n.links && n.links.length > 0 ? n.links : extraerWikilinks(n.contentMd);
        const prev = porSlug.get(slug);

        if (prev && prev.sha256 === sha) {
          sinCambios += 1;
          continue;
        }

        await db.query(
          `insert into workspace_notes
             (workspace_id, organization_id, repo_slug, slug, title, content_md, links, sha256, updated_by, updated_at)
           values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, now())
           on conflict (workspace_id, repo_slug, slug)
           do update set
             title = excluded.title,
             content_md = excluded.content_md,
             links = excluded.links,
             sha256 = excluded.sha256,
             updated_by = excluded.updated_by,
             updated_at = now()`,
          [workspaceId, orgId, repoSlug, slug, n.title.trim(), n.contentMd, JSON.stringify(links), sha, userId],
        );

        if (prev) actualizadas += 1;
        else creadas += 1;
      }

      if (repoSlug) {
        await db.query(
          `update workspace_linked_repos
              set last_synced_at = now(), updated_at = now()
            where workspace_id = $1 and slug = $2`,
          [workspaceId, repoSlug],
        );
      }

      return { creadas, actualizadas, sinCambios, total: body.notas.length, repoSlug };
    });
  });

  /** Crea o edita una nota PKM directamente desde DevUP Web. */
  app.put("/workspaces/:workspaceId/notes/:slug", async (request) => {
    const userId = requireUser(request);
    const { workspaceId, slug: rawSlug } = parseParams(
      z.object({ workspaceId: uuid, slug: z.string().trim().min(1).max(160) }),
      request.params,
    );
    const body = parseBody(
      z.object({
        repoSlug: z.string().trim().max(64).default(""),
        title: z.string().trim().min(1).max(200),
        contentMd: z.string().max(400_000),
      }),
      request.body,
    );

    const slug = normalizarSlugNota(rawSlug) || rawSlug.trim();
    const repoSlug = normalizarSlugTag(body.repoSlug);
    const links = extraerWikilinks(body.contentMd);
    const sha = sha256Texto(body.contentMd);

    return withUser(userId, async (db) => {
      const { rows: ws } = await db.query<{ organization_id: string }>(
        "select organization_id from workspaces where id = $1",
        [workspaceId],
      );
      if (!ws[0]) throw notFound("workspace no encontrado");

      const { rows } = await db.query(
        `insert into workspace_notes
           (workspace_id, organization_id, repo_slug, slug, title, content_md, links, sha256, updated_by, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, now())
         on conflict (workspace_id, repo_slug, slug)
         do update set
           title = excluded.title,
           content_md = excluded.content_md,
           links = excluded.links,
           sha256 = excluded.sha256,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning id, repo_slug as "repoSlug", slug, title,
                   content_md as "contentMd", links, sha256, updated_at as "updatedAt"`,
        [workspaceId, ws[0].organization_id, repoSlug, slug, body.title, body.contentMd, JSON.stringify(links), sha, userId],
      );

      return { note: rows[0] };
    });
  });

  /** Elimina una nota PKM del workspace. */
  app.delete("/workspaces/:workspaceId/notes/:slug", async (request) => {
    const userId = requireUser(request);
    const { workspaceId, slug } = parseParams(
      z.object({ workspaceId: uuid, slug: z.string().trim().min(1).max(160) }),
      request.params,
    );
    const { repoSlug } = parseQuery(
      z.object({ repoSlug: z.string().trim().max(64).optional() }),
      request.query,
    );

    return withUser(userId, async (db) => {
      const params: unknown[] = [workspaceId, slug];
      let sql = "delete from workspace_notes where workspace_id = $1 and slug = $2";
      if (repoSlug !== undefined) {
        params.push(normalizarSlugTag(repoSlug));
        sql += " and repo_slug = $3";
      }
      const res = await db.query(sql, params);
      return { eliminadas: res.rowCount ?? 0 };
    });
  });
}
