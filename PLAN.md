# Plan de Desarrollo · DevUP Nube (`BBMC-S-S-A/DevUP`)

Parte **Nube / Web** del proyecto unificado **DevUP (Nube + Local)**.
Stack: Next.js 15 + Cloudflare Workers (OpenNext) + Fastify + PostgreSQL 18 (RLS) + S3.

## Fase 1 · Infraestructura Económica (< $10/mes) y Google OAuth (U0)
- [x] Provisionar Postgres privado en Railway con 73/73 migraciones y privilegios `devup_app` (RLS)
- [x] Provisionar bucket S3 nativo `devup-files` y consolidar servicio único `api` con App Sleeping
- [x] Activar inicio de sesión con Google OAuth para Web y Desktop (`/auth/google`)
- [x] Configurar GitHub Actions (`desplegar.yml`) para despliegue rápido a Cloudflare Workers (`solo_web`)
- [ ] Fusionar PR #100 (`feat/google-escritorio`) y configurar subdominio propio de API (`COOKIE_SAME_SITE=lax`)
- [ ] Configurar los 4 secretos de respaldo cifrado en `.github/workflows/respaldo.yml`

## Fase 2 · Nueva Landing Profesional y Estética Unificada (L1 – L4)
- [x] Reformar Landing full-width con logo oficial, grafo interactivo de nodos e Inteligencia de Tokenización
- [x] Agregar Ecosistema de 21 herramientas reales con logos y filtro por categoría
- [x] Crear páginas dedicadas `/producto`, `/devverse`, `/precios`, `/terminos` y `/privacidad`
- [x] Unificar `/login` con la Landing y footer completo de 4 columnas
- [x] Llevar animaciones `LoadingD`, apertura iris, transiciones de ruta y KPIs animados al interior `/app/*`

## Fase 3 · Paridad Funcional Web ↔ Desktop (U2 + U4)
- [x] Sincronización bidireccional de `PLAN.md` y diagrama `.devup/arquitectura.json` con `/infraestructura`
- [x] Deduplicación de archivos en Biblioteca S3 por hash SHA-256
- [x] Replicar tablero editable de Inicio, Guardrails/Zona Dev y aviso de consola local en el interior de Web
- [x] Activar enlaces reales de descarga `.exe` / `.dmg` en `/precios` apuntando a GitHub Releases

## Fase 4 · Paridad Avanzada Web (Tablero PLAN.md, Inteligencia de Tokens y Diagramas)
- [x] Botones **Sincronizar PLAN.md** y **Exportar PLAN.md** en el Tablero Web (`/app/w/[workspaceId]/board`) conectados a `POST /plan/sync` y `GET /plan/export`
- [x] Pestaña **Tokens y Diff** en Zona Dev Web (`/app/w/[workspaceId]/dev`) con filtro de `git diff` por rol, redacción de secretos y prefijo estable SHA-256 (`apps/web/src/lib/tokens-diff.ts`)
- [x] Importador nativo en navegador para **Draw.io** (`.drawio`/`.xml`, plano y comprimido), **Excalidraw** (`.excalidraw`), **Mermaid** (`.mmd`/`.md`) y `.devup/arquitectura.json` en `/infraestructura` (`apps/web/src/lib/importar-diagramas.ts`)
