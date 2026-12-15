-- =============================================================================
-- DevUP · 0076 · Tokens de sincronización CI (GitHub Actions -> Workspace)
--
-- Permite que un workflow de GitHub Actions envíe en cada `git push` el
-- `PLAN.md`, `.devup/arquitectura.json` y `docs/notas/*.md` de un repositorio
-- sin abrir DevUp Desktop manualmente ni exponer sesiones de usuario.
--
-- Solo se guarda el hash SHA-256 (`token_hash`). La resolución de un token
-- entrante usa una función SECURITY DEFINER acotada exactamente al workspace
-- dueño del token y ejecuta la escritura bajo el `actor_user_id` que lo creó
-- (con RLS intacto).
-- =============================================================================

create table if not exists public.workspace_sync_tokens (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (length(btrim(name)) between 1 and 80),
  token_hash      text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  token_prefix    text not null check (length(token_prefix) between 6 and 24),
  created_by      uuid references public.users(id) on delete set null,
  last_used_at    timestamptz,
  revoked_at      timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists workspace_sync_tokens_ws_idx
  on public.workspace_sync_tokens (workspace_id, created_at desc);

alter table public.workspace_sync_tokens enable row level security;

drop policy if exists workspace_sync_tokens_select on public.workspace_sync_tokens;
create policy workspace_sync_tokens_select on public.workspace_sync_tokens for select
  using (public.can_access_workspace(workspace_id));

drop policy if exists workspace_sync_tokens_insert on public.workspace_sync_tokens;
create policy workspace_sync_tokens_insert on public.workspace_sync_tokens for insert
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_sync_tokens.organization_id
    )
  );

drop policy if exists workspace_sync_tokens_update on public.workspace_sync_tokens;
create policy workspace_sync_tokens_update on public.workspace_sync_tokens for update
  using (public.can_access_workspace(workspace_id))
  with check (
    public.can_access_workspace(workspace_id)
    and exists (
      select 1 from public.workspaces w
       where w.id = workspace_id and w.organization_id = workspace_sync_tokens.organization_id
    )
  );

drop policy if exists workspace_sync_tokens_delete on public.workspace_sync_tokens;
create policy workspace_sync_tokens_delete on public.workspace_sync_tokens for delete
  using (public.can_access_workspace(workspace_id));

create or replace function public.resolve_workspace_sync_token(_token_hash text)
returns table (
  token_id uuid,
  workspace_id uuid,
  organization_id uuid,
  actor_user_id uuid
)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  return query
  update public.workspace_sync_tokens t
     set last_used_at = now()
   where t.token_hash = _token_hash
     and t.revoked_at is null
     and t.created_by is not null
  returning t.id, t.workspace_id, t.organization_id, t.created_by;
end;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'devup_app') then
    grant select, insert, update, delete on public.workspace_sync_tokens to devup_app;
    grant execute on function public.resolve_workspace_sync_token(text) to devup_app;
  end if;
end $$;
