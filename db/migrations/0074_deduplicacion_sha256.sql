-- =============================================================================
-- DevUP · 0074 · Deduplicación de archivos en S3 por hash SHA-256
--
-- POR QUÉ DENTRO DE LA ORGANIZACIÓN Y NO GLOBAL.
-- La primera carpeta de toda clave en S3 es `{organization_id}/...` (ver 0002).
-- Deduplicar solo dentro de la misma organización garantiza dos cosas:
--   1. Borrar una organización entera (`borrarPorPrefijo(orgId + '/')`) nunca
--      rompe archivos de otra organización.
--   2. Ningún usuario puede inferir por tiempos o respuestas si otra empresa
--      subió el mismo archivo.
--
-- QUÉ CAMBIA EN `files`:
--   - Se añade `sha256` (64 hex en minúsculas, opcional para compatibilidad
--     con clientes que no envían hash o archivos muy grandes).
--   - Se retira la restricción UNIQUE de `storage_key` para que varias filas
--     de la misma organización puedan apuntar al mismo objeto físico en S3.
--   - Se añade `public.storage_key_in_use(text)` (SECURITY DEFINER) para que
--     el borrado físico en S3 compruebe TODAS las filas (incluso las de canales
--     privados que RLS oculta al usuario que borra) antes de eliminar el blob.
-- =============================================================================

alter table public.files
  add column if not exists sha256 text;

alter table public.files
  drop constraint if exists files_sha256_hex_chk;

alter table public.files
  add constraint files_sha256_hex_chk
  check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$');

alter table public.files
  drop constraint if exists files_storage_key_key;

create index if not exists files_storage_key_idx
  on public.files (storage_key);

create index if not exists files_org_sha256_idx
  on public.files (organization_id, sha256)
  where sha256 is not null and status = 'ready' and deleted_at is null;

-- Comprueba si algún registro sigue referenciando un objeto en S3.
-- SECURITY DEFINER porque RLS podría ocultar otra fila de un canal privado de
-- la misma organización que comparte el mismo blob deduplicado.
create or replace function public.storage_key_in_use(_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.files
     where storage_key = _key
  );
$$;

grant execute on function public.storage_key_in_use(text) to devup_app;

-- El barrendero solo devuelve claves huérfanas que ya no referencia ninguna
-- otra fila viva en `files`.
create or replace function public.sweep_abandoned_uploads(_older_than interval)
returns table (storage_key text)
language sql
volatile
security definer
set search_path = public
as $$
  with eliminados as (
    delete from public.files
     where status = 'pending'
       and created_at < now() - _older_than
    returning files.storage_key
  )
  select distinct e.storage_key
    from eliminados e
   where not exists (
     select 1
       from public.files f
      where f.storage_key = e.storage_key
   );
$$;
