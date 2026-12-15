-- =============================================================================
-- DevUP · 0075 · Proyectos multi-repo, Cerebro PKM y metadatos de arquitectura
--
-- Habilita en un mismo workspace:
--   1. `tasks.repo_slug` y `tasks.checklist` para sincronizar varios `PLAN.md`
--      (p. ej. frontend + backend) sin colisiones y con subtareas estructuradas.
--      Reutiliza `tasks.prioridad` (0045) y `tasks.due_date` (0004).
--   2. `workspace_notes` para alojar en la nube el Cerebro PKM (`docs/notas/*.md`)
--      deduplicado por hash SHA-256 con enlaces `[[wikilinks]]`.
--   3. `workspace_architecture_meta` para conservar y fusionar `requerimientos`
--      y `preguntas` de `.devup/arquitectura.json` junto a los nodos del lienzo.
--   4. `workspace_linked_repos` para vincular N repositorios externos al mismo
--      workspace sin mezclarlos con `hosted_repos` (git alojado en disco).
-- =============================================================================

-- 1. Columnas aditivas en `tasks`
alter table public.tasks
  add column if not exists repo_slug text not null default '';

alter table public.tasks
  drop constraint if exists tasks_repo_slug_len_chk;
alter table public.tasks
  add constraint tasks_repo_slug_len_chk
  check (length(repo_slug) <= 64);

alter table public.tasks
  add column if not exists checklist jsonb not null default '[]'::jsonb;

alter table public.tasks
  drop constraint if exists tasks_checklist_array_chk;
alter table public.tasks
  add constraint tasks_checklist_array_chk
  check (jsonb_typeof(checklist) = 'array');

create index if not exists tasks_workspace_repo_slug_idx
  on public.tasks (workspace_id, repo_slug);

-- 2. Notas PKM del workspace (`docs/notas/*.md`)
create table if not exists public.workspace_notes (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  repo_slug       text not null default '' check (length(repo_slug) <= 64),
  slug            text not null check (length(btrim(slug)) between 1 and 160),
  title           text not null check (length(btrim(title)) between 1 and 200),
  content_md      text not null default '',
  links           jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  updated_by      uuid references public.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (workspace_id, repo_slug, slug)
);

create index if not exists workspace_notes_ws_updated_idx
  on public.workspace_notes (workspace_id, updated_at desc);

alter table public.workspace_notes enable row level security;

drop policy if exists workspace_notes_select on public.workspace_notes;
create policy workspace_notes_select on public.workspace_notes for select
  using (public.can_access_workspace(workspace_id));

drop policy if exists workspace_notes_insert on public.workspace_notes;
create policy workspace_notes_insert on public.workspace_notes for insert
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_notes.organization_id
    )
  );

drop policy if exists workspace_notes_update on public.workspace_notes;
create policy workspace_notes_update on public.workspace_notes for update
  using (public.can_access_workspace(workspace_id))
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_notes.organization_id
    )
  );

drop policy if exists workspace_notes_delete on public.workspace_notes;
create policy workspace_notes_delete on public.workspace_notes for delete
  using (public.can_access_workspace(workspace_id));

-- 3. Metadatos de arquitectura del workspace (`requerimientos` y `preguntas`)
create table if not exists public.workspace_architecture_meta (
  workspace_id    uuid primary key references public.workspaces(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  titulo          text not null default '' check (length(titulo) <= 160),
  requerimientos  jsonb not null default '[]'::jsonb check (jsonb_typeof(requerimientos) = 'array'),
  preguntas       jsonb not null default '[]'::jsonb check (jsonb_typeof(preguntas) = 'array'),
  updated_by      uuid references public.users(id) on delete set null,
  updated_at      timestamptz not null default now()
);

alter table public.workspace_architecture_meta enable row level security;

drop policy if exists workspace_arch_meta_select on public.workspace_architecture_meta;
create policy workspace_arch_meta_select on public.workspace_architecture_meta for select
  using (public.can_access_workspace(workspace_id));

drop policy if exists workspace_arch_meta_insert on public.workspace_architecture_meta;
create policy workspace_arch_meta_insert on public.workspace_architecture_meta for insert
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_architecture_meta.organization_id
    )
  );

drop policy if exists workspace_arch_meta_update on public.workspace_architecture_meta;
create policy workspace_arch_meta_update on public.workspace_architecture_meta for update
  using (public.can_access_workspace(workspace_id))
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_architecture_meta.organization_id
    )
  );

drop policy if exists workspace_arch_meta_delete on public.workspace_architecture_meta;
create policy workspace_arch_meta_delete on public.workspace_architecture_meta for delete
  using (public.can_access_workspace(workspace_id));

-- 4. Repositorios externos vinculados al workspace (1 Workspace <-> N Repos)
create table if not exists public.workspace_linked_repos (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  slug            text not null check (slug ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  name            text not null check (length(btrim(name)) between 1 and 120),
  role            text not null default 'fullstack'
                  check (role in ('frontend', 'backend', 'mobile', 'infra', 'docs', 'fullstack', 'otro')),
  remote_url      text not null default '' check (length(remote_url) <= 400),
  default_branch  text not null default 'main' check (length(default_branch) between 1 and 100),
  active_branch   text not null default 'main' check (length(active_branch) between 1 and 100),
  last_synced_at  timestamptz,
  created_by      uuid references public.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (workspace_id, slug)
);

create index if not exists workspace_linked_repos_ws_idx
  on public.workspace_linked_repos (workspace_id, created_at);

alter table public.workspace_linked_repos enable row level security;

drop policy if exists workspace_linked_repos_select on public.workspace_linked_repos;
create policy workspace_linked_repos_select on public.workspace_linked_repos for select
  using (public.can_access_workspace(workspace_id));

drop policy if exists workspace_linked_repos_insert on public.workspace_linked_repos;
create policy workspace_linked_repos_insert on public.workspace_linked_repos for insert
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_linked_repos.organization_id
    )
  );

drop policy if exists workspace_linked_repos_update on public.workspace_linked_repos;
create policy workspace_linked_repos_update on public.workspace_linked_repos for update
  using (public.can_access_workspace(workspace_id))
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_linked_repos.organization_id
    )
  );

drop policy if exists workspace_linked_repos_delete on public.workspace_linked_repos;
create policy workspace_linked_repos_delete on public.workspace_linked_repos for delete
  using (public.can_access_workspace(workspace_id));

-- Permisos explícitos para el rol de aplicación `devup_app`
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'devup_app') then
    grant select, insert, update, delete on public.workspace_notes to devup_app;
    grant select, insert, update, delete on public.workspace_architecture_meta to devup_app;
    grant select, insert, update, delete on public.workspace_linked_repos to devup_app;
  end if;
end $$;
