"use client";

import {
  BookOpen,
  CalendarClock,
  ClipboardList,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  KanbanSquare,
  KeyRound,
  Music,
  Plus,
  Server,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { SpotifyWidget } from "@/components/spotify/SpotifyWidget";
import { YoutubeWidget } from "@/components/spotify/YoutubeWidget";
import { EstadoVacio, Rotulo } from "@/components/ui/Superficies";
import {
  type BoardColumn,
  type Despliegue,
  type Entorno,
  type EstadoDespliegue,
  type OrganizationMember,
  type Presencia,
  type ResumenPlanWorkspace,
  type Workspace,
  api,
} from "@/lib/api";
import { invalidar, useRecurso } from "@/lib/datos";
import { useSession } from "@/lib/session";
import { useSpotify } from "@/lib/spotify/SpotifyProvider";
import { tinte } from "@/lib/tinte";
import { diasHasta, hoyLocal } from "@/lib/fechas";
import { dineroRedondo } from "@/lib/dinero";
import { TarjetaPersona } from "@/components/perfil/TarjetaPersona";
import { EnlaceDelProyecto } from "@/components/organizacion/EnlaceDelProyecto";

/**
 * El panel personal.
 *
 * ANTES ERA UNA REJILLA CONFIGURABLE, y el mock (SalaPanel) proponía en su
 * lugar una composición fija en tres columnas. La primera pasada de la
 * dirección Sala trasladó el material a esa rejilla pero conservó la
 * composición (e7e81bf), razonando que sustituir algo configurable por una
 * pantalla estática sería peor que no tocarla. Juan pidió después fidelidad
 * literal a los mocks, así que esta es la segunda pasada: la composición de
 * SalaPanel, con datos reales detrás de cada columna en vez de la rejilla que
 * cada quien se armaba.
 *
 * LAS TRES COLUMNAS Y DE DÓNDE SALE CADA UNA:
 *  - «Te espera»: TUS tareas sin terminar (`/workspaces/:id/board`, columnas
 *    sin la marca de terminal de la 0037) y ventas abiertas que vencen pronto
 *    (`/organizations/:id/pipeline`, el mismo umbral de tres días que ya usa el
 *    embudo). No hay menciones de PR ni de commits porque no existe ese dato en
 *    el producto — el mock lo dibuja, aquí no se inventa.
 *
 *    ANTES ERAN NOTIFICACIONES SIN LEER, y estaba mal: un aviso es un hecho que
 *    ocurrió y se queda aunque la tarea esté hecha, así que lo ya terminado
 *    seguía apareciendo como pendiente. Lo que se completa desaparece al
 *    completarlo; lo que solo se lee desaparece al leerlo. Los avisos están en
 *    la campana, que es suya.
 *  - «Infraestructura»: los entornos reales (`/organizations/:id/environments`),
 *    los mismos que ve la pantalla de infraestructura.
 *  - «Quién está»: los miembros de la organización con su presencia
 *    (`/organizations/:id/members`), que hasta hoy solo se leía de uno mismo
 *    en `/auth/me` — se amplió el SELECT para que la propia fila ya la trajera.
 *
 * LO QUE SE RETIRÓ: la rejilla arrastrable, `/me/dashboard` y el catálogo de
 * widgets. El endpoint y la tabla siguen en pie por si hace falta volver atrás,
 * pero nada del frontend los llama ya.
 */

/** «Buenos días» / «Buenas tardes» / «Buenas noches», según la hora local. */
function saludo(): string {
  const hora = new Date().getHours();
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** «hace 4 min», igual que en la pantalla de infraestructura. */
function hace(iso: string | null): string {
  if (!iso) return "sin desplegar todavía";
  const segundos = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (segundos < 60) return "hace un momento";
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? "ayer" : `hace ${dias} días`;
}

const ESTADO_TONO: Record<EstadoDespliegue, { color: string; label: string }> = {
  pending: { color: "var(--c-faint)", label: "en cola" },
  running: { color: "var(--c-accent)", label: "desplegando" },
  success: { color: "var(--c-live)", label: "en pie" },
  failure: { color: "var(--c-danger)", label: "falló" },
  cancelled: { color: "var(--c-warn)", label: "cancelado" },
};

const PRESENCIA: Record<Presencia, { color: string; label: string }> = {
  available: { color: "var(--c-live)", label: "disponible" },
  busy_open: { color: "var(--c-warn)", label: "ocupado" },
  do_not_disturb: { color: "var(--c-danger)", label: "no molestar" },
};

const UMBRAL_URGENCIA = 3;

type Venta = {
  id: string;
  title: string;
  clientName: string;
  amountCents: number;
  expectedClose: string | null;
  stage: string;
};

type Espera =
  | { tipo: "venta"; id: string; dias: number; titulo: string; subtitulo: string }
  | {
      tipo: "tarea";
      id: string;
      titulo: string;
      columna: string;
      /** Días hasta el vencimiento, o `null` si no tiene fecha. */
      dias: number | null;
    };


// Sin decimales, que es lo que pide una cifra de cabecera. La regla vive en
// `lib/dinero.ts` junto con la del embudo, para que no vuelvan a separarse.
const money = dineroRedondo;

export default function PanelPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { canal, sesion, pistaYt, youtube } = useSpotify();
  const { user } = useSession();
  /** A quién se le está mirando la ficha, si a alguien. */
  const [mirando, setMirando] = useState<OrganizationMember | null>(null);

  const espacio = useRecurso<{ workspace: Workspace }>(`/workspaces/${workspaceId}`);
  const orgId = espacio.datos?.workspace.organizationId ?? null;

  // El tablero, para saber qué tienes SIN TERMINAR. Antes esta columna listaba
  // notificaciones sin leer, y eso es otra cosa: un aviso es un hecho que
  // ocurrió —«te han asignado una tarea»— y se queda ahí aunque la tarea esté
  // hecha, porque lo que pasó pasó. Por eso una tarea ya cerrada seguía
  // apareciendo como pendiente.
  //
  // Lo que se puede completar desaparece al completarlo; lo que solo se puede
  // leer desaparece al leerlo. No son lo mismo y no comparten sitio: los avisos
  // están en la campana, que es suya.
  //
  // Se puede hacer desde la migración 0037, que es la que dio a una columna la
  // marca de «aquí se termina». Sin ella no había forma de saber qué está
  // pendiente sin adivinar por el nombre de la columna.
  const tablero = useRecurso<{ columns: BoardColumn[] }>(`/workspaces/${workspaceId}/board`);
  const ventas = useRecurso<{ opportunities: Venta[] }>(
    orgId ? `/organizations/${orgId}/pipeline` : null,
  );
  // Del workspace y no de la organización (0035): el panel de un proyecto
  // enseña la infraestructura de ese proyecto. Y no espera a que cargue el
  // espacio, porque el id ya viene en la URL.
  const entornos = useRecurso<{ environments: Entorno[] }>(
    `/workspaces/${workspaceId}/environments`,
  );
  const miembros = useRecurso<{ members: OrganizationMember[] }>(
    orgId ? `/organizations/${orgId}/members` : null,
  );
  const claveResumenPlan = `/workspaces/${workspaceId}/plan/resumen`;
  const resumenPlan = useRecurso<ResumenPlanWorkspace>(claveResumenPlan);
  const [vinculandoRepo, setVinculandoRepo] = useState(false);
  const [nuevoRepoSlug, setNuevoRepoSlug] = useState("");
  const [nuevoRepoNombre, setNuevoRepoNombre] = useState("");
  const [nuevoRepoRol, setNuevoRepoRol] = useState<"frontend" | "backend" | "mobile" | "infra" | "docs" | "fullstack">("frontend");
  const [nuevoRepoRama, setNuevoRepoRama] = useState("main");
  const [nuevoRepoUrl, setNuevoRepoUrl] = useState("");
  const [repoCommitsActivo, setRepoCommitsActivo] = useState<string | null>(null);
  const [commitsRepo, setCommitsRepo] = useState<{
    disponible: boolean;
    motivo?: string;
    branch?: string;
    commits: Array<{ sha: string; shortSha: string; message: string; author: string; date: string; url: string }>;
  } | null>(null);
  const [cargandoCommits, setCargandoCommits] = useState(false);
  const [panelCiAbierto, setPanelCiAbierto] = useState(false);
  const [tokensCi, setTokensCi] = useState<Array<{ id: string; name: string; tokenPrefix: string; lastUsedAt: string | null }>>([]);
  const [workflowYaml, setWorkflowYaml] = useState("");
  const [tokenRecienCreado, setTokenRecienCreado] = useState<string | null>(null);
  const [copiadoCi, setCopiadoCi] = useState<string | null>(null);

  async function guardarRepoVinculado() {
    const slug = nuevoRepoSlug.trim();
    const name = nuevoRepoNombre.trim() || slug;
    if (!slug) return;
    await api.post(`/workspaces/${workspaceId}/linked-repos`, {
      slug,
      name,
      role: nuevoRepoRol,
      activeBranch: nuevoRepoRama.trim() || "main",
      remoteUrl: nuevoRepoUrl.trim(),
    });
    setNuevoRepoSlug("");
    setNuevoRepoNombre("");
    setNuevoRepoUrl("");
    setVinculandoRepo(false);
    invalidar(claveResumenPlan);
  }

  async function abrirCommitsRepo(slug: string) {
    if (repoCommitsActivo === slug) {
      setRepoCommitsActivo(null);
      setCommitsRepo(null);
      return;
    }
    setRepoCommitsActivo(slug);
    setCargandoCommits(true);
    setCommitsRepo(null);
    try {
      const res = await api.get<{
        disponible: boolean;
        motivo?: string;
        branch?: string;
        commits: Array<{ sha: string; shortSha: string; message: string; author: string; date: string; url: string }>;
      }>(`/workspaces/${workspaceId}/linked-repos/${encodeURIComponent(slug)}/commits`);
      setCommitsRepo(res);
    } catch {
      setCommitsRepo({ disponible: false, motivo: "No se pudieron cargar los commits.", commits: [] });
    } finally {
      setCargandoCommits(false);
    }
  }

  async function cargarTokensCi() {
    const res = await api.get<{
      tokens: Array<{ id: string; name: string; tokenPrefix: string; lastUsedAt: string | null }>;
      workflowYaml: string;
    }>(`/workspaces/${workspaceId}/sync-tokens`);
    setTokensCi(res.tokens ?? []);
    setWorkflowYaml(res.workflowYaml ?? "");
  }

  async function crearTokenCi() {
    const res = await api.post<{
      token: string;
      record: { id: string; name: string; tokenPrefix: string };
      workflowYaml: string;
    }>(`/workspaces/${workspaceId}/sync-tokens`, { name: "GitHub Actions Sync" });
    setTokenRecienCreado(res.token);
    setWorkflowYaml(res.workflowYaml);
    await cargarTokensCi();
  }

  async function revocarTokenCi(id: string) {
    await api.delete(`/workspaces/${workspaceId}/sync-tokens/${id}`);
    await cargarTokensCi();
  }

  if (espacio.error) {
    return (
      <div className="grid min-h-[60svh] place-items-center px-6">
        <EstadoVacio icono={<TriangleAlert size={20} className="text-danger" />} titulo={espacio.error} />
      </div>
    );
  }

  if (espacio.cargando || !espacio.datos) return <EsqueletoPanel />;

  // En calendario, no un instante. `expectedClose` es una columna `date` y
  // llega sin hora: `new Date(iso)` la sitúa en medianoche UTC, y restar eso
  // contra la hora actual daba un día de más o de menos según cuándo se
  // mirara. Era la tercera copia de esta misma cuenta. Ver `lib/fechas.ts`.
  const hoy = hoyLocal();

  // Ventas abiertas a punto de vencer, la más urgente primero.
  const ventasUrgentes: Espera[] = (ventas.datos?.opportunities ?? [])
    .filter((v) => v.stage !== "won" && v.stage !== "lost" && v.expectedClose)
    .map((v) => ({ ...v, dias: diasHasta(v.expectedClose!, hoy) }))
    .filter((v) => v.dias <= UMBRAL_URGENCIA)
    .sort((a, b) => a.dias - b.dias)
    .map((v) => ({
      tipo: "venta" as const,
      id: v.id,
      dias: v.dias,
      titulo: v.title,
      subtitulo: `${v.clientName} · ${money(v.amountCents)}`,
    }));

  // Tuyas y sin terminar. El orden es por urgencia real: lo vencido primero,
  // después lo que vence pronto, y al final lo que no tiene fecha — que no es
  // menos importante, es que no hay nada que diga cuándo.
  const mias: Espera[] = (tablero.datos?.columns ?? [])
    .filter((c) => !c.isTerminal)
    .flatMap((c) =>
      c.tasks
        .filter((t) => t.assigneeId === user?.id)
        .map((t) => ({
          tipo: "tarea" as const,
          id: t.id,
          titulo: t.title,
          columna: c.name,
          dias: t.dueDate ? diasHasta(t.dueDate, hoy) : null,
        })),
    )
    .sort((a, b) => {
      if (a.dias === null) return b.dias === null ? 0 : 1;
      if (b.dias === null) return -1;
      return a.dias - b.dias;
    });

  const espera = [...ventasUrgentes, ...mias].slice(0, 5);

  const lista = entornos.datos?.environments ?? [];
  const todoEnPie = lista.length > 0 && lista.every((e) => e.ultimo?.state !== "failure");
  const ultimoDespliegue = lista
    .map((e) => e.ultimo)
    .filter((d): d is Despliegue => d !== null)
    .sort((a, b) => new Date(b.startedAt ?? 0).getTime() - new Date(a.startedAt ?? 0).getTime())[0];

  const listaMiembros = miembros.datos?.members ?? [];

  return (
    // `alto-util-fijo` y no `h-full`. `h-full` es `height: 100%`, y el `<main>`
    // que lo contiene solo declara `min-height`: sin una altura definida en el
    // padre, ese 100 % resuelve a `auto`. Resultado, el panel no llenaba la
    // pantalla — las tres columnas se quedaban del alto de su contenido, con
    // todo el hueco de abajo vacío, y sus `flex-1` y `overflow-y-auto` no
    // hacían nada porque no había altura que repartir.
    //
    // La clase existía desde el principio para esto, y lo dice su propio
    // comentario: «para lo que se desplaza por dentro y no debe crecer con su
    // contenido». El panel es exactamente eso y era el único sitio que no la
    // usaba.
    // NO USA `Pagina`, Y NO ES UN OLVIDO. Esta pantalla es de alto fijo y se
    // desplaza por dentro; el marco pinta una cabecera y un <main> que crecen
    // con su contenido, así que meterla ahí devolvería el fallo que explica el
    // comentario de aquí abajo: las tres columnas quedándose del alto de su
    // contenido, con todo el hueco de abajo vacío.
    //
    // Su cabecera tampoco es una cabecera de pantalla: es un saludo con la
    // fecha. No tiene título que repetir ni acciones que colocar.
    //
    // Lo que sí se alinea es el ancho. Tenía un `100rem` propio —un sexto valor
    // en una escala que acaba de bajar a tres— y pasa al tope de `trabajo`.
    <div className="alto-util-fijo mx-auto flex min-h-0 max-w-[90rem] flex-col gap-4 px-6 py-6">
      <header className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {saludo()}
            {user ? `, ${user.displayName.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-1 text-xs text-faint">
            {new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}
            {" · "}
            {espera.length === 0
              ? "nada pendiente"
              : `${espera.length} ${espera.length === 1 ? "cosa te espera" : "cosas te esperan"}`}
          </p>
        </div>
      </header>

      {/* Bloque 5 · Resumen Ejecutivo del Plan y Repositorios Vinculados */}
      {resumenPlan.datos && (
        <section className="capa-flotante shrink-0 rounded-2xl p-4 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <Rotulo>Estado del Plan</Rotulo>
              <span className="font-mono text-xs font-semibold text-ink">
                {resumenPlan.datos.progresoGlobal.hechas}/{resumenPlan.datos.progresoGlobal.total} tareas (
                {resumenPlan.datos.progresoGlobal.porcentaje}%)
              </span>
              {resumenPlan.datos.progresoGlobal.enCurso > 0 && (
                <span className="rounded-full border border-accent/40 bg-accent-soft/50 px-2 py-0.5 font-mono text-[10px] text-accent">
                  {resumenPlan.datos.progresoGlobal.enCurso} en curso
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Link
                href={`/app/w/${workspaceId}/board`}
                className="presionable inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1 text-ink hover:border-accent"
              >
                <KanbanSquare size={12} className="text-accent" /> Tablero / Gantt
              </Link>
              <Link
                href={`/app/w/${workspaceId}/infraestructura`}
                className="presionable inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1 text-ink hover:border-accent"
              >
                <Server size={12} className="text-accent" /> Arquitectura ({resumenPlan.datos.conteos.nodosArquitectura} ·{" "}
                {resumenPlan.datos.conteos.requerimientos} req)
              </Link>
              <Link
                href={`/app/w/${workspaceId}/cerebro`}
                className="presionable inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1 text-ink hover:border-accent"
              >
                <BookOpen size={12} className="text-accent" /> Cerebro ({resumenPlan.datos.conteos.notas})
              </Link>
            </div>
          </div>

          {resumenPlan.datos.progresoGlobal.total > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${resumenPlan.datos.progresoGlobal.porcentaje}%` }}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {resumenPlan.datos.fases.map((f) => (
                <span
                  key={f.etiqueta}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas/70 px-2 py-0.5 font-mono text-[10px] text-muted"
                >
                  <strong className="text-ink">{f.etiqueta}</strong> {f.hechas}/{f.total}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {resumenPlan.datos.repos.map((r) => {
                const activo = repoCommitsActivo === r.slug;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void abrirCommitsRepo(r.slug)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] cursor-pointer transition ${
                      activo
                        ? "border-accent bg-accent text-white"
                        : "border-accent/35 bg-accent-soft/35 text-ink hover:border-accent"
                    }`}
                    title="Ver últimos 3 commits de la rama activa"
                  >
                    <GitBranch size={10} className={activo ? "text-white" : "text-accent"} />
                    {r.slug}
                    <span className={activo ? "text-white/80" : "text-faint"}>({r.activeBranch})</span>
                    {typeof r.tareasTotal === "number" && r.tareasTotal > 0 && (
                      <span className={activo ? "text-white" : "text-live"}>
                        {r.tareasHechas}/{r.tareasTotal}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setVinculandoRepo((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-0.5 font-mono text-[10px] text-muted hover:text-ink cursor-pointer"
              >
                <Plus size={10} /> Vincular repo
              </button>
              <button
                type="button"
                onClick={() => {
                  const sig = !panelCiAbierto;
                  setPanelCiAbierto(sig);
                  if (sig) void cargarTokensCi();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-raised px-2.5 py-0.5 font-mono text-[10px] text-muted hover:border-accent hover:text-ink cursor-pointer"
              >
                <KeyRound size={10} className="text-accent" /> Auto-Sync CI
              </button>
            </div>
          </div>

          {repoCommitsActivo && (
            <div className="rounded-xl border border-line bg-canvas/70 p-3 grid gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-ink flex items-center gap-1.5">
                  <GitCommitHorizontal size={13} className="text-accent" />
                  Últimos commits · {repoCommitsActivo}
                  {commitsRepo?.branch ? ` (${commitsRepo.branch})` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRepoCommitsActivo(null);
                    setCommitsRepo(null);
                  }}
                  className="text-[11px] text-faint hover:text-ink cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
              {cargandoCommits ? (
                <span className="text-[11px] text-faint">Consultando GitHub…</span>
              ) : commitsRepo?.disponible && commitsRepo.commits.length > 0 ? (
                <div className="grid gap-1.5">
                  {commitsRepo.commits.map((c) => (
                    <a
                      key={c.sha}
                      href={c.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg border border-line bg-raised/50 px-2.5 py-1.5 hover:border-accent/60 transition"
                    >
                      <span className="min-w-0 truncate text-ink">
                        <code className="mr-2 font-mono text-[10px] text-accent">{c.shortSha}</code>
                        {c.message}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-faint">
                        {c.author} · {c.date ? hace(c.date) : ""}
                      </span>
                    </a>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-faint">
                  {commitsRepo?.motivo || "Sin commits recientes disponibles."}
                </span>
              )}
            </div>
          )}

          {panelCiAbierto && (
            <div className="rounded-xl border border-accent/30 bg-canvas/70 p-3 grid gap-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-ink">Sincronización automática por GitHub Actions</strong>
                  <p className="text-[11px] text-faint">
                    Genera un secreto <code className="font-mono">DEVUP_SYNC_TOKEN</code> y pega el workflow en tu repo para actualizar Tablero, Arquitectura y Cerebro en cada <code className="font-mono">git push</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void crearTokenCi()}
                  className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white cursor-pointer hover:brightness-110"
                >
                  Generar token CI
                </button>
              </div>

              {tokenRecienCreado && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-live/40 bg-live/10 px-3 py-2 font-mono text-[11px] text-ink">
                  <span className="break-all">DEVUP_SYNC_TOKEN={tokenRecienCreado}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(tokenRecienCreado).catch(() => {});
                      setCopiadoCi("token");
                    }}
                    className="inline-flex items-center gap-1 rounded bg-surface px-2 py-1 text-[10px] text-ink cursor-pointer"
                  >
                    <Copy size={11} /> {copiadoCi === "token" ? "Copiado" : "Copiar token"}
                  </button>
                </div>
              )}

              {tokensCi.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {tokensCi.map((tk) => (
                    <span
                      key={tk.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-0.5 font-mono text-[10px] text-muted"
                    >
                      {tk.tokenPrefix}… ({tk.name})
                      <button
                        type="button"
                        onClick={() => void revocarTokenCi(tk.id)}
                        className="text-faint hover:text-danger cursor-pointer"
                        title="Revocar token"
                      >
                        <Trash2 size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {workflowYaml && (
                <div className="grid gap-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-faint">.github/workflows/devup-sync.yml</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(workflowYaml).catch(() => {});
                        setCopiadoCi("yaml");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline cursor-pointer"
                    >
                      <Copy size={11} /> {copiadoCi === "yaml" ? "Workflow copiado" : "Copiar YAML"}
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-line bg-surface p-2 font-mono text-[10px] text-muted">
                    {workflowYaml}
                  </pre>
                </div>
              )}
            </div>
          )}

          {vinculandoRepo && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5 text-xs">
              <input
                type="text"
                placeholder="slug (ej. gestor-eventos-frontend)"
                value={nuevoRepoSlug}
                onChange={(e) => setNuevoRepoSlug(e.target.value)}
                className="w-48 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
              />
              <input
                type="text"
                placeholder="Nombre visible"
                value={nuevoRepoNombre}
                onChange={(e) => setNuevoRepoNombre(e.target.value)}
                className="w-36 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
              />
              <input
                type="text"
                placeholder="https://github.com/org/repo"
                value={nuevoRepoUrl}
                onChange={(e) => setNuevoRepoUrl(e.target.value)}
                className="w-56 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
              />
              <select
                value={nuevoRepoRol}
                onChange={(e) => setNuevoRepoRol(e.target.value as typeof nuevoRepoRol)}
                className="rounded-lg border border-line bg-canvas px-2 py-1 text-xs text-ink"
              >
                <option value="frontend">frontend</option>
                <option value="backend">backend</option>
                <option value="mobile">mobile</option>
                <option value="infra">infra</option>
                <option value="docs">docs</option>
                <option value="fullstack">fullstack</option>
              </select>
              <input
                type="text"
                placeholder="rama (ej. update)"
                value={nuevoRepoRama}
                onChange={(e) => setNuevoRepoRama(e.target.value)}
                className="w-24 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
              />
              <button
                type="button"
                onClick={() => void guardarRepoVinculado()}
                className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white cursor-pointer hover:brightness-110"
              >
                Guardar
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr_21rem]">
        {/* Te espera */}
        <section className="capa-flotante flex min-h-0 flex-col gap-3.5 rounded-2xl p-4">
          <div className="flex shrink-0 items-center gap-2">
            <Rotulo>Te espera</Rotulo>
            <span className="ml-auto font-mono text-[11px] text-faint">{espera.length}</span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto">
            {espera.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-faint">
                No tienes tareas sin terminar ni ventas a punto de vencer. Los avisos están en la
                campana.
              </p>
            ) : (
              espera.map((item) =>
                item.tipo === "venta" ? (
                  <div
                    key={`venta-${item.id}`}
                    className="rounded-xl border border-warn/30 bg-gradient-to-br from-warn/15 to-transparent p-3"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarClock size={12} className="shrink-0 text-warn" />
                      <Rotulo className="!text-warn">
                        vence en {Math.max(item.dias, 0)} día{item.dias === 1 ? "" : "s"}
                      </Rotulo>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-ink">{item.titulo}</p>
                    <p className="mt-0.5 text-xs text-faint">{item.subtitulo}</p>
                  </div>
                ) : (
                  <Link
                    key={`tarea-${item.id}`}
                    href={`/app/w/${workspaceId}/board`}
                    className="presionable block rounded-xl bg-raised/40 p-3 hover:bg-raised/70"
                  >
                    <div className="flex items-center gap-2">
                      <ClipboardList size={12} className="shrink-0 text-accent" />
                      <Rotulo>{item.columna}</Rotulo>
                      {item.dias !== null && (
                        <span
                          className={`ml-auto shrink-0 font-mono text-[10px] tabular-nums ${
                            item.dias < 0 ? "text-danger" : item.dias <= UMBRAL_URGENCIA ? "text-warn" : "text-faint"
                          }`}
                        >
                          {item.dias < 0
                            ? `${-item.dias} d de retraso`
                            : item.dias === 0
                              ? "hoy"
                              : `${item.dias} d`}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm font-medium text-ink">{item.titulo}</p>
                  </Link>
                ),
              )
            )}
          </div>
        </section>

        {/* Infraestructura */}
        <section className="capa-flotante flex min-h-0 flex-col gap-3.5 rounded-2xl p-4">
          <div className="flex shrink-0 items-center gap-2">
            <Rotulo>Infraestructura</Rotulo>
            {lista.length > 0 && (
              <span
                className="ml-auto flex items-center gap-1.5 text-[11px]"
                style={{ color: todoEnPie ? "var(--c-live)" : "var(--c-danger)" }}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{
                    background: "currentColor",
                    boxShadow: `0 0 8px ${todoEnPie ? "var(--c-live)" : "var(--c-danger)"}`,
                  }}
                />
                {todoEnPie ? "todo en pie" : "algo falló"}
              </span>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
            {lista.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                <Server size={18} className="text-faint" />
                <p className="text-xs text-faint">
                  Sin entornos conectados todavía. Revisa la arquitectura y conexiones del espacio.
                </p>
              </div>
            ) : (
              lista.map((entorno) => {
                const estado = entorno.ultimo ? ESTADO_TONO[entorno.ultimo.state] : ESTADO_TONO.pending;
                return (
                  <div
                    key={entorno.id}
                    className="flex items-center gap-2.5 rounded-xl bg-raised/30 px-3 py-2"
                  >
                    <span
                      aria-hidden
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ background: estado.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-xs">{entorno.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-faint">{estado.label}</span>
                  </div>
                );
              })
            )}
          </div>

          {ultimoDespliegue && (
            <div className="shrink-0 rounded-xl border border-accent/20 bg-gradient-to-br from-accent-soft/60 to-transparent p-3">
              <Rotulo className="!text-accent">Último despliegue</Rotulo>
              <p className="mt-1 truncate text-xs text-ink">
                {ultimoDespliegue.commitMessage ?? "sin mensaje de commit"}
              </p>
              <p className="mt-1 font-mono text-[10px] text-faint">
                {hace(ultimoDespliegue.startedAt)}
                {ultimoDespliegue.author ? ` · ${ultimoDespliegue.author}` : ""}
              </p>
            </div>
          )}
        </section>

        {/* Quién está + música */}
        <div className="flex min-h-0 flex-col gap-4">
          {/* Meter al equipo en el proyecto, justo encima de quién está ya: es
              la misma pregunta —quién trabaja aquí— vista desde los dos lados. */}
          <EnlaceDelProyecto workspaceId={workspaceId} />

          <section className="capa-flotante flex shrink-0 flex-col gap-3 rounded-2xl p-4">
            <div className="flex items-center gap-2">
              <Rotulo>Quién está</Rotulo>
              <span className="ml-auto font-mono text-[11px] text-faint">{listaMiembros.length}</span>
            </div>

            <div className="flex flex-col gap-2.5">
              {listaMiembros.length === 0 ? (
                <p className="text-xs text-faint">Sin compañeros todavía en esta organización.</p>
              ) : (
                listaMiembros.slice(0, 5).map((miembro) => {
                  const p = PRESENCIA[miembro.presence];
                  return (
                    // Pulsar a alguien enseña quién es y en qué anda, sin salir
                    // de aquí. El tablero ya está cargado en esta pantalla, así
                    // que se le pasa: pedirlo otra vez sería una consulta por
                    // cada clic para enseñar lo mismo.
                    <button
                      type="button"
                      key={miembro.userId}
                      onClick={() => setMirando(miembro)}
                      className="presionable -mx-1.5 flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-raised/60"
                    >
                      <span
                        aria-hidden
                        style={{ backgroundImage: tinte(miembro.displayName) }}
                        className="grid size-7 shrink-0 place-items-center rounded-full font-display text-[11px] font-semibold text-canvas"
                      >
                        {miembro.displayName.trim().charAt(0).toUpperCase() || "?"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs">{miembro.displayName}</span>
                      {miembro.title && (
                        <span className="hidden shrink-0 truncate text-[10px] text-faint xl:block">
                          {miembro.title}
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ background: p.color, boxShadow: `0 0 7px ${p.color}` }}
                        title={p.label}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section
            className="capa-flotante flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl transition-[box-shadow,border-color] duration-200"
            style={
              sesion?.isPlaying || youtube.estado.reproduciendo
                ? {
                    borderColor: "color-mix(in oklab, var(--c-accent) 45%, transparent)",
                    boxShadow: "var(--halo-accent), inset 0 1px 0 var(--brillo-canto)",
                  }
                : undefined
            }
          >
            <div className="flex shrink-0 items-center gap-2 border-b border-line/70 px-4 py-2.5">
              <Music size={13} className="shrink-0 text-muted" />
              <Rotulo>Suena en la sala</Rotulo>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {canal ? (
                // Cuando lo que suena es de YouTube, `SpotifyWidget` seguiría
                // enseñando su propia interfaz —Cola/Buscar de Spotify— sobre
                // una pista que no es suya. El mismo par (`pistaYt` +
                // `videoId`) que ya usa SpotifyProvider para decidir si publica
                // el «qué suena» de YouTube decide aquí qué tarjeta pintar.
                pistaYt && youtube.estado.videoId ? (
                  <YoutubeWidget />
                ) : (
                  <SpotifyWidget channelId={canal} variante="expandido" />
                )
              ) : (
                // Decía solo «para compartir música», y una sala de voz hace
                // bastante más: cámara, compartir pantalla y grabar la llamada
                // están construidos y con su botón desde hace meses, dentro del
                // canal. Nombrarlos aquí es la diferencia entre tenerlos y que
                // se usen — quien no entra nunca a un canal de voz no tiene
                // forma de saber que ahí dentro hay algo más que música.
                <div className="flex h-full flex-col items-center justify-center gap-2 px-4 py-6 text-center">
                  <Music size={18} className="text-faint" />
                  <p className="text-[11px] leading-relaxed text-faint">
                    Entra a un canal de voz para hablar, poner la cámara, compartir pantalla o poner
                    música para todos.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
      {mirando && (
        <TarjetaPersona
          miembro={mirando}
          workspaceId={workspaceId}
          columnas={tablero.datos?.columns}
          onCerrar={() => setMirando(null)}
        />
      )}
    </div>
  );
}

function EsqueletoPanel() {
  return (
    <div className="mx-auto max-w-[90rem] px-6 py-6">
      <div className="devup-esqueleto h-7 w-56 rounded-lg" />
      <div className="devup-esqueleto mt-2 h-3.5 w-72 rounded" />
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr_21rem]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="devup-esqueleto h-96 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
