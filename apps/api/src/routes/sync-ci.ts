import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireSession } from "../auth/plugin.js";
import {
  devupJsonAFusion,
  fusionarPreguntas,
  fusionarRequerimientos,
  type PreguntaArquitectura,
  type RequerimientoArquitectura,
} from "../connectors/arquitectura.js";
import { withUser } from "../db/pool.js";
import { notFound, parseBody, parseParams, requireUser, unauthorized } from "../lib/http.js";
import { extraerWikilinks, normalizarSlugNota, sha256Texto } from "../lib/notas-pkm.js";
import {
  calcularDiferenciasPlan,
  clasificarColumnasTablero,
  normalizarSlugTag,
  parsearPlanMarkdown,
  type ItemChecklistPlan,
} from "../lib/plan-md.js";
import { announceBoardChange } from "../realtime/signaling.js";
import { fusionarArquitectura } from "./arquitectura.js";
import { crearTareaEnDb, moverTareaEnDb } from "./tasks.js";

const uuid = z.string().uuid();
const ROL_REPO = z.enum(["frontend", "backend", "mobile", "infra", "docs", "fullstack", "otro"]);

function hashToken(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

function plantillaWorkflowGithub(apiBaseUrl: string): string {
  return `name: Sincronizar con DevUP
on:
  push:
    branches: [update, main, develop]
jobs:
  devup-sync:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Enviar PLAN, Arquitectura y Cerebro PKM a DevUP
        env:
          DEVUP_SYNC_TOKEN: \${{ secrets.DEVUP_SYNC_TOKEN }}
          DEVUP_API_URL: ${apiBaseUrl}
        run: |
          node -e '
            const fs = require("fs"), path = require("path");
            const slug = (process.env.GITHUB_REPOSITORY || "repo").split("/").pop().toLowerCase();
            const branch = process.env.GITHUB_REF_NAME || "main";
            const remoteUrl = "https://github.com/" + (process.env.GITHUB_REPOSITORY || "");
            const planMarkdown = fs.existsSync("PLAN.md") ? fs.readFileSync("PLAN.md", "utf8") : undefined;
            const arquitectura = fs.existsSync(".devup/arquitectura.json")
              ? JSON.parse(fs.readFileSync(".devup/arquitectura.json", "utf8")) : undefined;
            const notasDir = "docs/notas";
            const notas = fs.existsSync(notasDir)
              ? fs.readdirSync(notasDir).filter(f => f.endsWith(".md")).map(f => {
                  const contentMd = fs.readFileSync(path.join(notasDir, f), "utf8");
                  const h1 = /^#\\s+(.+)$/m.exec(contentMd)?.[1]?.trim();
                  return { slug: f.replace(/\\.md$/i, ""), title: h1 || f.replace(/\\.md$/i, ""), contentMd };
                }) : [];
            fetch(process.env.DEVUP_API_URL + "/ci/sync", {
              method: "POST",
              headers: { "content-type": "application/json", authorization: "Bearer " + process.env.DEVUP_SYNC_TOKEN },
              body: JSON.stringify({ repoSlug: slug, repoName: slug, activeBranch: branch, remoteUrl, planMarkdown, arquitectura, notas }),
            }).then(async r => { console.log(r.status, await r.text()); if (!r.ok) process.exit(1); });
          '
`;
}

export async function syncCiRoutes(app: FastifyInstance): Promise<void> {
  /** Rutas de administración de tokens (requieren sesión de usuario). */
  app.register(async (priv) => {
    priv.addHook("onRequest", requireSession);

    priv.get("/workspaces/:workspaceId/sync-tokens", async (request) => {
      const userId = requireUser(request);
      const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);

      return withUser(userId, async (db) => {
        const { rows } = await db.query(
          `select id, name, token_prefix as "tokenPrefix",
                  last_used_at as "lastUsedAt", created_at as "createdAt"
             from workspace_sync_tokens
            where workspace_id = $1 and revoked_at is null
            order by created_at desc`,
          [workspaceId],
        );
        const host = request.headers.host || "api-production-efb101f3.up.railway.app";
        const proto = String(request.headers["x-forwarded-proto"] || "https").split(",")[0]!.trim();
        return { tokens: rows, workflowYaml: plantillaWorkflowGithub(`${proto}://${host}`) };
      });
    });

    priv.post("/workspaces/:workspaceId/sync-tokens", async (request, reply) => {
      const userId = requireUser(request);
      const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
      const body = parseBody(
        z.object({ name: z.string().trim().min(1).max(80).default("GitHub Actions Sync") }),
        request.body,
      );

      const rawToken = `dvup_sync_${randomBytes(24).toString("hex")}`;
      const tokenHash = hashToken(rawToken);
      const tokenPrefix = rawToken.slice(0, 16);

      const record = await withUser(userId, async (db) => {
        const { rows: ws } = await db.query<{ organization_id: string }>(
          "select organization_id from workspaces where id = $1",
          [workspaceId],
        );
        if (!ws[0]) throw notFound("workspace no encontrado");

        const { rows } = await db.query(
          `insert into workspace_sync_tokens
             (workspace_id, organization_id, name, token_hash, token_prefix, created_by)
           values ($1, $2, $3, $4, $5, $6)
           returning id, name, token_prefix as "tokenPrefix", created_at as "createdAt"`,
          [workspaceId, ws[0].organization_id, body.name, tokenHash, tokenPrefix, userId],
        );
        return rows[0]!;
      });

      const host = request.headers.host || "api-production-efb101f3.up.railway.app";
      const proto = String(request.headers["x-forwarded-proto"] || "https").split(",")[0]!.trim();
      return reply.status(201).send({
        token: rawToken,
        record,
        workflowYaml: plantillaWorkflowGithub(`${proto}://${host}`),
      });
    });

    priv.delete("/workspaces/:workspaceId/sync-tokens/:tokenId", async (request) => {
      const userId = requireUser(request);
      const { workspaceId, tokenId } = parseParams(
        z.object({ workspaceId: uuid, tokenId: uuid }),
        request.params,
      );
      return withUser(userId, async (db) => {
        const res = await db.query(
          `update workspace_sync_tokens
              set revoked_at = now()
            where id = $1 and workspace_id = $2 and revoked_at is null`,
          [tokenId, workspaceId],
        );
        return { revocados: res.rowCount ?? 0 };
      });
    });
  });

  /**
   * Endpoint público autenticado exclusivamente con `Authorization: Bearer dvup_sync_...`
   * para sincronizar PLAN.md, .devup/arquitectura.json y docs/notas/*.md desde CI/CD.
   */
  app.post("/ci/sync", async (request) => {
    const authHeader = String(request.headers.authorization || "");
    const match = /^Bearer\s+(dvup_sync_[0-9a-f]{32,64})$/i.exec(authHeader.trim());
    if (!match?.[1]) {
      throw unauthorized("falta token válido de sincronización (Authorization: Bearer dvup_sync_...)");
    }

    const tokenHash = hashToken(match[1]);
    const resolved = await withUser(null, async (db) => {
      const { rows } = await db.query<{
        token_id: string;
        workspace_id: string;
        organization_id: string;
        actor_user_id: string;
      }>("select token_id, workspace_id, organization_id, actor_user_id from public.resolve_workspace_sync_token($1)", [
        tokenHash,
      ]);
      return rows[0] ?? null;
    });
    if (!resolved) {
      throw unauthorized("token de sincronización inválido o revocado");
    }

    const body = parseBody(
      z.object({
        repoSlug: z.string().trim().min(1).max(64),
        repoName: z.string().trim().max(120).optional(),
        repoRole: ROL_REPO.optional(),
        activeBranch: z.string().trim().max(100).default("main"),
        remoteUrl: z.string().trim().max(400).default(""),
        planMarkdown: z.string().max(250_000).optional(),
        arquitectura: z
          .object({
            version: z.number().int().min(1).default(1),
            titulo: z.string().trim().max(160).optional(),
            reemplazar: z.boolean().default(false),
            nodos: z
              .array(
                z.object({
                  id: z.string().trim().min(1).max(120),
                  titulo: z.string().trim().min(1).max(120),
                  capa: z.string().trim().max(40).default("logica"),
                  detalle: z.string().trim().max(2000).optional(),
                  color: z.string().trim().max(32).optional(),
                }),
              )
              .max(200),
            aristas: z
              .array(
                z.object({
                  origen: z.string().trim().min(1).max(120),
                  destino: z.string().trim().min(1).max(120),
                  etiqueta: z.string().trim().max(60).optional(),
                }),
              )
              .max(600)
              .default([]),
            requerimientos: z
              .array(
                z.object({
                  id: z.string().trim().min(1).max(80),
                  tipo: z.string().trim().max(40).default("Funcional"),
                  texto: z.string().trim().min(1).max(1000),
                }),
              )
              .max(200)
              .default([]),
            preguntas: z
              .array(
                z.object({
                  id: z.string().trim().min(1).max(80),
                  texto: z.string().trim().min(1).max(1000),
                  respondida: z.union([z.boolean(), z.string().trim().max(400), z.null()]).optional(),
                  respuesta: z.string().trim().max(2000).optional(),
                }),
              )
              .max(100)
              .default([]),
          })
          .optional(),
        notas: z
          .array(
            z.object({
              slug: z.string().trim().min(1).max(160),
              title: z.string().trim().min(1).max(200),
              contentMd: z.string().max(400_000),
            }),
          )
          .max(250)
          .default([]),
      }),
      request.body,
    );

    const workspaceId = resolved.workspace_id;
    const orgId = resolved.organization_id;
    const actorId = resolved.actor_user_id;
    const repoSlug = normalizarSlugTag(body.repoSlug);
    const repoRole =
      body.repoRole ??
      (repoSlug.includes("back") ? "backend" : repoSlug.includes("front") ? "frontend" : "fullstack");

    return withUser(actorId, async (db) => {
      // 1. Registrar / actualizar repo vinculado
      await db.query(
        `insert into workspace_linked_repos
           (workspace_id, organization_id, slug, name, role, remote_url, active_branch, last_synced_at, created_by, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, now(), $8, now())
         on conflict (workspace_id, slug)
         do update set
           name = excluded.name,
           role = excluded.role,
           remote_url = case when excluded.remote_url <> '' then excluded.remote_url else workspace_linked_repos.remote_url end,
           active_branch = excluded.active_branch,
           last_synced_at = now(),
           updated_at = now()`,
        [workspaceId, orgId, repoSlug, body.repoName?.trim() || repoSlug, repoRole, body.remoteUrl, body.activeBranch, actorId],
      );

      // 2. PLAN.md
      const planRes = { creadas: 0, cerradas: 0, enCurso: 0, actualizadas: 0 };
      if (body.planMarkdown) {
        const tareasPlan = parsearPlanMarkdown(body.planMarkdown);
        const [{ rows: columns }, { rows: tasks }] = await Promise.all([
          db.query<{ id: string; name: string; isTerminal: boolean }>(
            `select id, name, is_terminal as "isTerminal" from task_columns where workspace_id = $1 order by position, created_at`,
            [workspaceId],
          ),
          db.query<{
            id: string;
            columnId: string;
            title: string;
            repoSlug: string;
            dueDate: string | null;
            prioridad: number;
            checklist: ItemChecklistPlan[];
            tags: string[];
          }>(
            `select t.id, t.column_id as "columnId", t.title, t.repo_slug as "repoSlug",
                    t.due_date::text as "dueDate", t.prioridad, t.checklist,
                    coalesce((select array_agg(g.name order by g.name) from task_tags tt join tags g on g.id = tt.tag_id where tt.task_id = t.id), '{}'::text[]) as tags
               from tasks t where t.workspace_id = $1 order by t.position, t.created_at`,
            [workspaceId],
          ),
        ]);
        const { inicial, enCurso, terminal } = clasificarColumnasTablero(columns);
        if (inicial) {
          const diff = calcularDiferenciasPlan(tareasPlan, tasks, columns, repoSlug);
          const resolverTags = async (nombres: string[]) => {
            const unicos = [...new Set(nombres.map((n) => normalizarSlugTag(n)).filter(Boolean))].slice(0, 12);
            if (!unicos.length) return [];
            const { rows: ex } = await db.query<{ id: string; name: string }>(
              "select id, lower(name) as name from tags where organization_id = $1 and lower(name) = any($2::text[])",
              [orgId, unicos],
            );
            const map = new Map(ex.map((r) => [r.name, r.id]));
            const out: string[] = [];
            for (const nombre of unicos) {
              if (map.has(nombre)) {
                out.push(map.get(nombre)!);
                continue;
              }
              try {
                const { rows: cr } = await db.query<{ id: string }>(
                  "insert into tags (organization_id, name, created_by) values ($1, $2, $3) on conflict do nothing returning id",
                  [orgId, nombre, actorId],
                );
                if (cr[0]?.id) out.push(cr[0].id);
              } catch {
                // Continuar si no hay permiso de creación de tags
              }
            }
            return out;
          };

          for (const item of diff.crearEnNube) {
            const est = item.estado ?? (item.hecha ? "hecha" : "pendiente");
            const destino =
              est === "hecha" && terminal ? terminal.id : est === "en_curso" && enCurso ? enCurso.id : inicial.id;
            const tagIds = await resolverTags([...(item.tags ?? []), repoSlug]);
            await crearTareaEnDb(
              db,
              {
                workspaceId,
                columnId: destino,
                title: item.texto.slice(0, 200),
                description: item.fase ? `Sincronizada vía CI (${item.fase})` : "Sincronizada vía CI",
                assigneeId: null,
                dueDate: item.dueDate ?? null,
                tagIds,
                prioridad: item.prioridad ?? 1,
                repoSlug,
                checklist: item.checklist ?? [],
                autor: actorId,
              },
              request.log,
            );
            planRes.creadas += 1;
          }
          if (terminal) {
            for (const t of diff.cerrarEnNube) {
              await moverTareaEnDb(db, t.id, terminal.id, null, { userId: actorId });
              planRes.cerradas += 1;
            }
          }
          if (enCurso) {
            for (const t of diff.moverEnCursoEnNube) {
              await moverTareaEnDb(db, t.id, enCurso.id, null, { userId: actorId });
              planRes.enCurso += 1;
            }
          }
          for (const upd of diff.actualizarMetaEnNube) {
            await db.query(
              `update tasks set
                 due_date  = coalesce($2::date, due_date),
                 prioridad = coalesce($3, prioridad),
                 checklist = case when $4::jsonb is not null then $4::jsonb else checklist end,
                 repo_slug = case when $5 <> '' and repo_slug = '' then $5 else repo_slug end
               where id = $1`,
              [upd.id, upd.dueDate ?? null, upd.prioridad ?? null, upd.checklist ? JSON.stringify(upd.checklist) : null, upd.repoSlug ?? ""],
            );
            announceBoardChange(workspaceId, "updated", upd.id);
            planRes.actualizadas += 1;
          }
        }
      }

      // 3. Arquitectura (.devup/arquitectura.json)
      const arqRes = { creados: 0, reutilizados: 0, enlazados: 0, requerimientos: 0 };
      if (body.arquitectura) {
        const { componentes, conexiones } = devupJsonAFusion({
          nodos: body.arquitectura.nodos,
          aristas: body.arquitectura.aristas,
        });
        const fus = await fusionarArquitectura(
          db,
          workspaceId,
          actorId,
          { componentes, conexiones, reemplazar: body.arquitectura.reemplazar },
          `devup:${repoSlug}`,
        );
        arqRes.creados = fus.creados.length;
        arqRes.reutilizados = fus.reutilizados.length;
        arqRes.enlazados = fus.enlazados.length;

        const { rows: prevMeta } = await db.query<{
          titulo: string;
          requerimientos: RequerimientoArquitectura[];
          preguntas: PreguntaArquitectura[];
        }>("select titulo, requerimientos, preguntas from workspace_architecture_meta where workspace_id = $1", [
          workspaceId,
        ]);
        const reqs = fusionarRequerimientos(
          Array.isArray(prevMeta[0]?.requerimientos) ? prevMeta[0]!.requerimientos : [],
          body.arquitectura.requerimientos,
        );
        const pregs = fusionarPreguntas(
          Array.isArray(prevMeta[0]?.preguntas) ? prevMeta[0]!.preguntas : [],
          body.arquitectura.preguntas,
        );
        await db.query(
          `insert into workspace_architecture_meta
             (workspace_id, organization_id, titulo, requerimientos, preguntas, updated_by, updated_at)
           values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, now())
           on conflict (workspace_id) do update set
             titulo = excluded.titulo,
             requerimientos = excluded.requerimientos,
             preguntas = excluded.preguntas,
             updated_by = excluded.updated_by,
             updated_at = now()`,
          [workspaceId, orgId, body.arquitectura.titulo || prevMeta[0]?.titulo || "", JSON.stringify(reqs), JSON.stringify(pregs), actorId],
        );
        arqRes.requerimientos = reqs.length;
      }

      // 4. Notas PKM (SHA-256)
      const notasRes = { creadas: 0, actualizadas: 0, sinCambios: 0 };
      if (body.notas.length > 0) {
        const { rows: ex } = await db.query<{ slug: string; sha256: string }>(
          "select slug, sha256 from workspace_notes where workspace_id = $1 and repo_slug = $2",
          [workspaceId, repoSlug],
        );
        const porSlug = new Map(ex.map((e) => [e.slug, e.sha256]));
        for (const n of body.notas) {
          const slug = normalizarSlugNota(n.slug) || n.slug;
          const sha = sha256Texto(n.contentMd);
          if (porSlug.get(slug) === sha) {
            notasRes.sinCambios += 1;
            continue;
          }
          const links = extraerWikilinks(n.contentMd);
          await db.query(
            `insert into workspace_notes
               (workspace_id, organization_id, repo_slug, slug, title, content_md, links, sha256, updated_by, updated_at)
             values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, now())
             on conflict (workspace_id, repo_slug, slug) do update set
               title = excluded.title,
               content_md = excluded.content_md,
               links = excluded.links,
               sha256 = excluded.sha256,
               updated_by = excluded.updated_by,
               updated_at = now()`,
            [workspaceId, orgId, repoSlug, slug, n.title, n.contentMd, JSON.stringify(links), sha, actorId],
          );
          if (porSlug.has(slug)) notasRes.actualizadas += 1;
          else notasRes.creadas += 1;
        }
      }

      return { ok: true, workspaceId, repoSlug, plan: planRes, arquitectura: arqRes, notas: notasRes };
    });
  });
}
