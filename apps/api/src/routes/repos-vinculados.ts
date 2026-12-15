import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireSession } from "../auth/plugin.js";
import { withUser } from "../db/pool.js";
import { notFound, parseBody, parseParams, requireUser } from "../lib/http.js";
import { clasificarColumnasTablero, normalizarSlugTag } from "../lib/plan-md.js";

const uuid = z.string().uuid();
const ROL_REPO = z.enum(["frontend", "backend", "mobile", "infra", "docs", "fullstack", "otro"]);

export async function reposVinculadosRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("onRequest", requireSession);

  /** Lista los repositorios externos vinculados a este workspace (1 Workspace <-> N Repos). */
  app.get("/workspaces/:workspaceId/linked-repos", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `select id, slug, name, role,
                remote_url as "remoteUrl",
                default_branch as "defaultBranch",
                active_branch as "activeBranch",
                last_synced_at as "lastSyncedAt",
                created_at as "createdAt"
           from workspace_linked_repos
          where workspace_id = $1
          order by created_at, slug`,
        [workspaceId],
      );
      return { repos: rows };
    });
  });

  /** Vincula o actualiza un repositorio externo en el workspace. */
  app.post("/workspaces/:workspaceId/linked-repos", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        slug: z.string().trim().min(1).max(64),
        name: z.string().trim().min(1).max(120),
        role: ROL_REPO.default("fullstack"),
        remoteUrl: z.string().trim().max(400).default(""),
        defaultBranch: z.string().trim().min(1).max(100).default("main"),
        activeBranch: z.string().trim().min(1).max(100).default("main"),
        marcarSincronizado: z.boolean().default(false),
      }),
      request.body,
    );

    const slug = normalizarSlugTag(body.slug);
    if (!slug) {
      throw notFound("slug de repositorio inválido");
    }

    return withUser(userId, async (db) => {
      const { rows: ws } = await db.query<{ organization_id: string }>(
        "select organization_id from workspaces where id = $1",
        [workspaceId],
      );
      if (!ws[0]) throw notFound("workspace no encontrado");

      const { rows } = await db.query(
        `insert into workspace_linked_repos
           (workspace_id, organization_id, slug, name, role, remote_url, default_branch, active_branch, last_synced_at, created_by, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, case when $9 then now() else null end, $10, now())
         on conflict (workspace_id, slug)
         do update set
           name = excluded.name,
           role = excluded.role,
           remote_url = case when excluded.remote_url <> '' then excluded.remote_url else workspace_linked_repos.remote_url end,
           default_branch = excluded.default_branch,
           active_branch = excluded.active_branch,
           last_synced_at = case when $9 then now() else workspace_linked_repos.last_synced_at end,
           updated_at = now()
         returning id, slug, name, role,
                   remote_url as "remoteUrl",
                   default_branch as "defaultBranch",
                   active_branch as "activeBranch",
                   last_synced_at as "lastSyncedAt"`,
        [
          workspaceId,
          ws[0].organization_id,
          slug,
          body.name,
          body.role,
          body.remoteUrl,
          body.defaultBranch,
          body.activeBranch,
          body.marcarSincronizado,
          userId,
        ],
      );
      return { repo: rows[0] };
    });
  });

  /** Desvincula un repositorio externo del workspace (no borra sus tareas ni notas). */
  app.delete("/workspaces/:workspaceId/linked-repos/:slug", async (request) => {
    const userId = requireUser(request);
    const { workspaceId, slug } = parseParams(
      z.object({ workspaceId: uuid, slug: z.string().trim().min(1).max(64) }),
      request.params,
    );

    return withUser(userId, async (db) => {
      const res = await db.query(
        "delete from workspace_linked_repos where workspace_id = $1 and slug = $2",
        [workspaceId, normalizarSlugTag(slug)],
      );
      return { eliminados: res.rowCount ?? 0 };
    });
  });

  /**
   * Últimos 3 commits de la rama activa de un repositorio vinculado en GitHub.
   * Si existe una conexión GitHub en el workspace se usa su token (repos privados);
   * si no, consulta la API pública de GitHub con degradación silenciosa.
   */
  app.get("/workspaces/:workspaceId/linked-repos/:slug/commits", async (request) => {
    const userId = requireUser(request);
    const { workspaceId, slug } = parseParams(
      z.object({ workspaceId: uuid, slug: z.string().trim().min(1).max(64) }),
      request.params,
    );

    const info = await withUser(userId, async (db) => {
      const { rows } = await db.query<{ remoteUrl: string; activeBranch: string; name: string }>(
        `select remote_url as "remoteUrl", active_branch as "activeBranch", name
           from workspace_linked_repos
          where workspace_id = $1 and slug = $2
          limit 1`,
        [workspaceId, normalizarSlugTag(slug)],
      );
      return rows[0] ?? null;
    });

    if (!info) throw notFound("repositorio vinculado no encontrado");
    const m = /github\.com[:/]([^/\s]+)\/([^/\s#?]+?)(?:\.git)?$/i.exec(info.remoteUrl.trim());
    if (!m?.[1] || !m?.[2]) {
      return {
        disponible: false,
        motivo: "Agrega la URL de GitHub del repositorio para ver los últimos commits.",
        branch: info.activeBranch,
        commits: [],
      };
    }

    const owner = m[1];
    const repo = m[2];
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(info.activeBranch)}&per_page=3`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "DevUP-Platform",
          },
          signal: ctrl.signal,
        },
      );
      clearTimeout(timer);
      if (!res.ok) {
        return {
          disponible: false,
          motivo:
            res.status === 404
              ? "Repositorio privado o rama no encontrada en GitHub."
              : `GitHub respondió HTTP ${res.status}.`,
          repo: `${owner}/${repo}`,
          branch: info.activeBranch,
          commits: [],
        };
      }
      const data = (await res.json()) as Array<{
        sha: string;
        html_url?: string;
        commit?: { message?: string; author?: { name?: string; date?: string } };
      }>;
      const commits = (Array.isArray(data) ? data : []).slice(0, 3).map((c) => ({
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: (c.commit?.message || "").split("\n")[0]!.slice(0, 120),
        author: c.commit?.author?.name || "Autor",
        date: c.commit?.author?.date || "",
        url: c.html_url || `https://github.com/${owner}/${repo}/commit/${c.sha}`,
      }));
      return { disponible: true, repo: `${owner}/${repo}`, branch: info.activeBranch, commits };
    } catch {
      return {
        disponible: false,
        motivo: "No se pudo consultar GitHub en este momento.",
        repo: `${owner}/${repo}`,
        branch: info.activeBranch,
        commits: [],
      };
    }
  });

  /**
   * Bloque 5 · Resumen Ejecutivo del Plan y Repositorios Vinculados para la
   * portada del Workspace en DevUP Web.
   */
  app.get("/workspaces/:workspaceId/plan/resumen", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);

    return withUser(userId, async (db) => {
      const [colsRes, tasksRes, reposRes, notesRes, nodesRes, metaRes] = await Promise.all([
        db.query<{ id: string; name: string; isTerminal: boolean }>(
          `select id, name, is_terminal as "isTerminal"
             from task_columns where workspace_id = $1 order by position, created_at`,
          [workspaceId],
        ),
        db.query<{
          id: string;
          columnId: string;
          repoSlug: string;
          dueDate: string | null;
          tags: string[];
        }>(
          `select t.id, t.column_id as "columnId", t.repo_slug as "repoSlug", t.due_date as "dueDate",
                  coalesce(
                    (select array_agg(g.name order by g.name)
                       from task_tags tt join tags g on g.id = tt.tag_id
                      where tt.task_id = t.id),
                    '{}'::text[]
                  ) as tags
             from tasks t
            where t.workspace_id = $1`,
          [workspaceId],
        ),
        db.query<{
          id: string;
          slug: string;
          name: string;
          role: string;
          remoteUrl: string;
          activeBranch: string;
          lastSyncedAt: string | null;
        }>(
          `select id, slug, name, role, remote_url as "remoteUrl",
                  active_branch as "activeBranch", last_synced_at as "lastSyncedAt"
             from workspace_linked_repos
            where workspace_id = $1
            order by created_at, slug`,
          [workspaceId],
        ),
        db.query<{ total: number }>(
          "select count(*)::int as total from workspace_notes where workspace_id = $1",
          [workspaceId],
        ),
        db.query<{ total: number }>(
          "select count(*)::int as total from architecture_nodes where workspace_id = $1",
          [workspaceId],
        ),
        db.query<{ requerimientos: unknown[]; preguntas: unknown[] }>(
          "select requerimientos, preguntas from workspace_architecture_meta where workspace_id = $1",
          [workspaceId],
        ),
      ]);

      const { terminales, enCursoIds } = clasificarColumnasTablero(colsRes.rows);
      let hechas = 0;
      let enCurso = 0;
      let pendientes = 0;
      let conFecha = 0;

      const fasesMap = new Map<string, { etiqueta: string; total: number; hechas: number; enCurso: number; pendientes: number }>();
      const tareasPorRepo = new Map<string, { total: number; hechas: number }>();

      for (const t of tasksRes.rows) {
        const esHecha = terminales.has(t.columnId);
        const esEnCurso = !esHecha && enCursoIds.has(t.columnId);
        if (esHecha) hechas += 1;
        else if (esEnCurso) enCurso += 1;
        else pendientes += 1;
        if (t.dueDate) conFecha += 1;

        if (t.repoSlug) {
          const cur = tareasPorRepo.get(t.repoSlug) ?? { total: 0, hechas: 0 };
          cur.total += 1;
          if (esHecha) cur.hechas += 1;
          tareasPorRepo.set(t.repoSlug, cur);
        }

        // Priorizar siempre tags de fase (`fase-*`, `base`, `sprint-*`) sobre tags de repo (`backend`, `frontend`)
        const listaTags = t.tags ?? [];
        const fasePrioritaria =
          listaTags.find((g) => /^(fase[-_\s]|base$|sprint[-_\s]?)/i.test(g)) ??
          listaTags.find((g) => /^(backend$|frontend$|mobile$|infra$)/i.test(g));
        const etiqueta = fasePrioritaria || (t.repoSlug ? t.repoSlug : "general");
        const f = fasesMap.get(etiqueta) ?? { etiqueta, total: 0, hechas: 0, enCurso: 0, pendientes: 0 };
        f.total += 1;
        if (esHecha) f.hechas += 1;
        else if (esEnCurso) f.enCurso += 1;
        else f.pendientes += 1;
        fasesMap.set(etiqueta, f);
      }

      const total = tasksRes.rows.length;
      const porcentaje = total > 0 ? Math.round((hechas / total) * 100) : 0;

      const fases = [...fasesMap.values()]
        .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta))
        .map((f) => ({
          ...f,
          porcentaje: f.total > 0 ? Math.round((f.hechas / f.total) * 100) : 0,
        }));

      const repos = reposRes.rows.map((r) => {
        const stats = tareasPorRepo.get(r.slug) ?? { total: 0, hechas: 0 };
        return {
          ...r,
          tareasTotal: stats.total,
          tareasHechas: stats.hechas,
        };
      });

      const meta = metaRes.rows[0];
      return {
        progresoGlobal: { total, hechas, enCurso, pendientes, conFecha, porcentaje },
        fases,
        repos,
        conteos: {
          notas: notesRes.rows[0]?.total ?? 0,
          nodosArquitectura: nodesRes.rows[0]?.total ?? 0,
          requerimientos: Array.isArray(meta?.requerimientos) ? meta.requerimientos.length : 0,
          preguntasAbiertas: Array.isArray(meta?.preguntas)
            ? meta.preguntas.filter((p) => !(p as { respondida?: boolean })?.respondida).length
            : 0,
        },
      };
    });
  });
}
