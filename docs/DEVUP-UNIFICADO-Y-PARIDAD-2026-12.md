# DevUP Unificado · Paridad Web ↔ Desktop y Deduplicación S3 (2026-12-05)

Documento vivo del estado unificado de **DevUP** (**Nube** `BBMC-S-S-A/DevUP` + **Local** `Sekkon0906/devUpDesktop` / `atenea`).

## 1. Principio arquitectónico vigente

> **Tu PC es tu servidor.** La capa gratuita corre 100 % en local con **DevUp Desktop** (proyectos, Git, `PLAN.md`, Cerebro PKM, DevDrawer, Zona Dev, Atenea con Ollama y DevVerse nativo); la nube en Railway (< \$10/mes con App Sleeping) guarda exclusivamente identidad, colaboración RLS multi-organización, almacenamiento S3 deduplicado y sincronización bajo demanda sin polling en segundo plano.

## 2. Estado de infraestructura Nube (`BBMC-S-S-A/DevUP`)

- **PostgreSQL 18 (Railway privado):** 74 migraciones (incluyendo `0074_deduplicacion_sha256.sql`), aislamiento estricto por Row Level Security (`devup_app`).
- **Almacenamiento S3 (`devup-files`):** URLs firmadas, frontera de seguridad por prefijo `{organization_id}/...` y deduplicación por hash **SHA-256** dentro de cada organización.
- **Autenticación:** Google OAuth 2.0 unificado para Web y Desktop (PKCE + `safeStorage`), PR #100 fusionado.
- **Web (Next.js 15 en Cloudflare Workers / OpenNext):** Landing full-width (`/`, `/producto`, `/devverse`, `/precios`, `/login`) con descarga real de `DevUp-Setup-0.8.0.exe` y enlace a GitHub Releases.

## 3. Paridad Funcional Web ↔ Desktop (Fase 3 completada)

### Deduplicación S3 por hash SHA-256 (`0074_deduplicacion_sha256.sql`)
- Columna `files.sha256` validada (`^[0-9a-f]{64}$`) e índice parcial `(organization_id, sha256)`.
- Retirada la restricción única sobre `storage_key` para permitir múltiples registros de la misma organización apuntando al mismo blob S3 sin duplicar bytes.
- Función `public.storage_key_in_use(text)` (`SECURITY DEFINER`) para verificar referencias (incluso en canales privados protegidos por RLS) antes de eliminar un objeto físico en S3; `sweep_abandoned_uploads` actualizado con la misma garantía.
- Endpoints:
  - `POST /workspaces/:workspaceId/files`: deduplica al vuelo sin `PUT` cuando `sha256` ya existe en S3 dentro de la organización.
  - `POST /workspaces/:workspaceId/files/dedup-check`: consulta por lotes (hasta 200 hashes) qué archivos locales ya están respaldados en S3.
- Web (`apps/web/src/lib/files/upload.ts`): calcula SHA-256 con `crypto.subtle.digest` en el navegador antes de subir.

### Sincronización bidireccional `PLAN.md` ↔ Tablero Web
- Módulo puro `apps/api/src/lib/plan-md.ts` (con 6 pruebas unitarias en `plan-md.test.ts`).
- `GET /workspaces/:workspaceId/plan/export`: serializa el tablero a formato `PLAN.md`.
- `POST /workspaces/:workspaceId/plan/sync`: reconcilia en un solo viaje HTTP tareas nuevas locales, cierres `[x]` locales hacia columna terminal en Web, y tareas cerradas en Web para tachar en local.

### Sincronización bidireccional `.devup/arquitectura.json` ↔ `/infraestructura`
- Módulo puro `apps/api/src/connectors/arquitectura.ts` (`devupJsonAFusion`, `diagramaADevUpJson`, 14 pruebas en `arquitectura.test.ts`).
- `GET /workspaces/:workspaceId/architecture/exportar-devup` y `POST /workspaces/:workspaceId/architecture/importar-devup`.
- Botones **Importar `.devup`** y **Exportar `.devup`** en `/infraestructura` (Web) y **Subir Nube** / **Traer Nube** en DevDrawer (Desktop).

## 4. Pendientes de infraestructura externa (2/15 en `PLAN.md`)

1. **Subdominio propio de API (`COOKIE_SAME_SITE=lax`)**: apuntar DNS a Railway y actualizar la variable en el servicio `api`.
2. **Respaldo cifrado (`.github/workflows/respaldo.yml`)**: cargar el secreto `BACKUP_PASSPHRASE` en GitHub Actions (los otros 4 secretos ya están configurados) y ejecutar una prueba manual de restauración.

## Enlaces relacionados

- [[INDICE]]
- [[CAMINOS]]
- [[PLAN-DE-PRODUCCION]]
- [[PLAN-DEVVERSE-TRES-MUNDOS-2026-09-24]]
