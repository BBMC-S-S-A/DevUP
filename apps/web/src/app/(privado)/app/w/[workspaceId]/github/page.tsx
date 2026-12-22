"use client";

import {
  ArrowLeft,
  CheckCircle2,
  CircleDot,
  Database,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Github,
  HardDrive,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  TriangleAlert,
  Unplug,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Boton, BotonIcono } from "@/components/ui/Boton";
import { Field } from "@/components/ui/Field";
import { EstadoVacio, Rotulo, Tarjeta } from "@/components/ui/Superficies";
import { useWorkspaceId } from "@/lib/workspace-context";
import {
  API_URL,
  ApiError,
  type Connection,
  type GithubRepo,
  type NodoArquitectura,
  type RepoDisponible,
  type SignupPolicy,
  api,
} from "@/lib/api";
import { useConfirmar } from "@/components/ui/Confirmar";
import { Pagina } from "@/components/ui/Pagina";

/**
 * Conector de GitHub (S7, primera pieza). Dos formas de conectar una cuenta:
 * un botón OAuth que da acceso a todos los repos en un click (0004, ampliado
 * después), o un token de acceso personal de alcance fino, repositorio por
 * repositorio, para quien prefiera no dar todo de una vez. Ambos terminan en
 * la misma bóveda de conexiones y sirven igual para leer sus repositorios.
 *
 * La pantalla se lee como un panel de telemetría porque eso es lo que es: nada
 * de aquí se edita, todo son lecturas que llegan de fuera y que pueden estar
 * viejas o rotas. De ahí que cada cifra vaya en mono y alineada, y que un error
 * guardado se pinte como una avería del instrumento y no como texto rojo.
 */

/**
 * El semáforo de CI.
 *
 * Tres estados y el reparto es exactamente el de siempre: `success`, `failure`
 * y «cualquier otra cosa gira». Una conclusión rara —`cancelled`, `skipped`—
 * cae en el tercero; dejarla de girar sería cambiar el comportamiento, y esto
 * es un cambio de piel.
 */
type Semaforo = { Icono: typeof CheckCircle2; gira: boolean; texto: string; color: string };

type RepoVinculado = {
  id: string;
  slug: string;
  name: string;
  role: string;
  remoteUrl: string;
  defaultBranch: string;
  activeBranch: string;
  lastSyncedAt: string | null;
};

type CommitsRepo = {
  disponible: boolean;
  motivo?: string;
  branch?: string;
  commits: Array<{ sha: string; shortSha: string; message: string; author: string; date: string; url: string }>;
};

function semaforo(conclusion: string | null): Semaforo {
  if (conclusion === "success") {
    return { Icono: CheckCircle2, gira: false, texto: "correcto", color: "var(--color-live)" };
  }
  if (conclusion === "failure") {
    return { Icono: XCircle, gira: false, texto: "fallo", color: "var(--color-danger)" };
  }
  return { Icono: Loader2, gira: true, texto: "en curso", color: "var(--color-accent)" };
}

export default function GithubPage() {
  const confirmar = useConfirmar();
  const workspaceId = useWorkspaceId();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [connection, setConnection] = useState<Connection | null | undefined>(undefined);
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [linkedRepos, setLinkedRepos] = useState<RepoVinculado[]>([]);
  const [nodosInfra, setNodosInfra] = useState<NodoArquitectura[]>([]);
  const [repoCommitsActivo, setRepoCommitsActivo] = useState<string | null>(null);
  const [commitsRepo, setCommitsRepo] = useState<CommitsRepo | null>(null);
  const [cargandoCommits, setCargandoCommits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [policy, setPolicy] = useState<SignupPolicy | null>(null);
  const [disponibles, setDisponibles] = useState<RepoDisponible[]>([]);

  useEffect(() => {
    api
      .get<SignupPolicy>("/auth/signup-policy")
      .then(setPolicy)
      .catch(() => setPolicy(null));
  }, []);

  const load = useCallback(async () => {
    try {
      const [{ connections }, { repos }, linked, arch] = await Promise.all([
        api.get<{ connections: Connection[] }>(`/workspaces/${workspaceId}/connections`),
        api.get<{ repos: GithubRepo[] }>(`/workspaces/${workspaceId}/github/repos`),
        api
          .get<{ repos: RepoVinculado[] }>(`/workspaces/${workspaceId}/linked-repos`)
          .catch(() => ({ repos: [] as RepoVinculado[] })),
        api
          .get<{ nodes: NodoArquitectura[] }>(`/workspaces/${workspaceId}/architecture`)
          .catch(() => ({ nodes: [] as NodoArquitectura[] })),
      ]);
      setConnection(connections.find((c) => c.provider === "github") ?? null);
      setRepos(repos);
      setLinkedRepos(linked.repos);
      setNodosInfra(arch.nodes);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "no se pudo cargar");
    }
  }, [workspaceId]);

  const abrirCommitsRepo = useCallback(
    async (slug: string) => {
      if (repoCommitsActivo === slug) {
        setRepoCommitsActivo(null);
        setCommitsRepo(null);
        return;
      }
      setRepoCommitsActivo(slug);
      setCargandoCommits(true);
      setCommitsRepo(null);
      try {
        const res = await api.get<CommitsRepo>(
          `/workspaces/${workspaceId}/linked-repos/${encodeURIComponent(slug)}/commits`,
        );
        setCommitsRepo(res);
      } catch {
        setCommitsRepo({
          disponible: false,
          motivo: "No se pudieron cargar los commits recientes.",
          commits: [],
        });
      } finally {
        setCargandoCommits(false);
      }
    },
    [repoCommitsActivo, workspaceId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Solo tiene sentido preguntar cuando hay una conexión: sin ella no hay
  // token con qué listar nada, y la ruta del servidor devuelve vacío igual —
  // pero evitarlo aquí ahorra la petición de balde en el caso común.
  useEffect(() => {
    if (!connection) {
      setDisponibles([]);
      return;
    }
    api
      .get<{ repos: RepoDisponible[] }>(`/workspaces/${workspaceId}/github/available-repos`)
      .then(({ repos }) => setDisponibles(repos))
      .catch(() => setDisponibles([]));
  }, [connection, workspaceId]);

  // El viaje de ida y vuelta del OAuth termina en esta misma pantalla, con
  // `?connected=1` o `?error=...` en la URL — el servidor no tiene otra forma
  // de avisar. Se limpia enseguida para que recargar la página no repita el
  // toast ni deje el error pegado en la barra de direcciones.
  useEffect(() => {
    const conectado = searchParams.get("connected");
    const motivo = searchParams.get("error");
    if (!conectado && !motivo) return;

    if (conectado) {
      toast.success("GitHub conectado");
      void load();
    } else if (motivo) {
      toast.error(motivo);
    }
    router.replace(`/app/w/${workspaceId}/github`);
  }, [searchParams, router, workspaceId, load]);

  const refresh = useCallback(
    async (repoId: string) => {
      setRefreshing(repoId);
      try {
        const { repo } = await api.post<{ repo: GithubRepo }>(`/github/repos/${repoId}/refresh`);
        setRepos((prev) => prev.map((r) => (r.id === repoId ? repo : r)));
      } catch (caught) {
        toast.error(caught instanceof ApiError ? caught.message : "no se pudo refrescar");
      } finally {
        setRefreshing(null);
      }
    },
    [],
  );

  /**
   * El resumen de la flota. Solo suma lo que viene de una lectura completa —
   * un repositorio cuyo primer intento falló guarda `{}` y sus ceros no son
   * ceros de verdad, son «no lo sé»: contarlos hundiría el total sin avisar.
   */
  const flota = useMemo(() => {
    let pr = 0;
    let issues = 0;
    let rojos = 0;
    for (const repo of repos) {
      if (!repo.data?.defaultBranch) continue;
      pr += repo.data.openPullRequests;
      issues += repo.data.openIssues;
      if (repo.data.latestRun?.conclusion === "failure") rojos += 1;
    }
    return { pr, issues, rojos };
  }, [repos]);

  return (
    <Pagina
      titulo="Código y despliegues"
      rotulo="Servidores, ramas de producción y desarrollo, y repositorios"
      icono={<Github size={20} />}
      ancho="trabajo"
      acciones={
          connection && (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-raised/50 py-1.5 pl-3.5 pr-1.5">
              <span className="flex items-center gap-2">
                <span className="animate-pulse-slow size-1.5 rounded-full bg-live" aria-hidden />
                <span className="text-xs text-muted">
                  {connection.displayName || "cuenta sin nombre"}
                </span>
              </span>
              <Boton
                variante="fantasma"
                tamano="sm"
                icono={<Unplug size={13} />}
                onClick={async () => {
                  if (
                    !(await confirmar({
                      titulo: "¿Desconectar esta cuenta de GitHub?",
                      descripcion:
                        "Se quitan también sus repositorios de esta organización.",
                      accion: "Desconectar",
                      peligro: true,
                    }))
                  )
                    return;
                  try {
                    await api.delete(`/connections/${connection.id}`);
                    toast.success("GitHub desconectado");
                    await load();
                  } catch (caught) {
                    toast.error(caught instanceof ApiError ? caught.message : "no se pudo desconectar");
                  }
                }}
              >
                Desconectar
              </Boton>
            </div>
          )
      }
    >
        {error && (
          <div className="devup-entrada mb-5">
            <Averia titulo="El panel no pudo cargar" detalle={error} />
          </div>
        )}

        {connection === undefined && <Cargando />}

        {connection !== undefined && (
          <>
            {repos.length > 0 && (
              <Tarjeta
                className="devup-entrada mb-5 overflow-hidden"
                style={{ "--retraso": "40ms" } as React.CSSProperties}
              >
                <div className="grid grid-cols-2 gap-px bg-line/70 sm:grid-cols-4">
                  <Lectura etiqueta="Repos" valor={repos.length} icono={<Github size={11} />} />
                  <Lectura etiqueta="PR abiertas" valor={flota.pr} icono={<GitPullRequest size={11} />} />
                  <Lectura etiqueta="Issues" valor={flota.issues} icono={<CircleDot size={11} />} />
                  <Lectura
                    etiqueta="CI en rojo"
                    valor={flota.rojos}
                    icono={<XCircle size={11} />}
                    // Cero es una buena noticia y no debería gritar en rojo:
                    // el color solo aparece cuando hay algo que mirar.
                    color={flota.rojos > 0 ? "var(--color-danger)" : undefined}
                  />
                </div>
              </Tarjeta>
            )}

            {nodosInfra.length > 0 && (
              <Tarjeta className="devup-entrada mb-5 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Rotulo>Servidores, runtime y servicios del proyecto</Rotulo>
                    <p className="mt-0.5 text-xs text-faint">
                      Infraestructura real declarada en la arquitectura del workspace (cPanel, PHP, Node.js, MySQL y almacenamiento).
                    </p>
                  </div>
                  <Link
                    href={`/app/w/${workspaceId}/infraestructura`}
                    className="presionable inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/60 px-2.5 py-1.5 text-xs text-muted hover:border-accent/50 hover:text-ink"
                  >
                    Editar arquitectura
                  </Link>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {nodosInfra
                    .filter((n) => n.kind === "servicio" || n.kind === "base_datos" || n.kind === "almacenamiento")
                    .slice(0, 6)
                    .map((nodo) => {
                      const Icono =
                        nodo.kind === "base_datos"
                          ? Database
                          : nodo.kind === "almacenamiento"
                            ? HardDrive
                            : Server;
                      return (
                        <div
                          key={nodo.id}
                          className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas/55 p-3"
                        >
                          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-raised/70 text-accent">
                            <Icono size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-ink">
                                {nodo.name}
                              </span>
                              <span className="size-1.5 shrink-0 rounded-full bg-live" title="Activo en arquitectura" />
                            </div>
                            {nodo.description && (
                              <p className="mt-0.5 truncate font-mono text-[10px] text-muted">
                                {nodo.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </Tarjeta>
            )}

            {linkedRepos.length > 0 && (
              <Tarjeta className="devup-entrada mb-5 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Rotulo>Repositorios y estado de ramas (Producción vs Desarrollo)</Rotulo>
                    <p className="mt-0.5 text-xs text-faint">
                      Sincronizan automáticamente PLAN.md, arquitectura y notas PKM hacia este workspace.
                    </p>
                  </div>
                  <a
                    href={`/app/w/${workspaceId}/dev`}
                    className="presionable inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/60 px-2.5 py-1.5 text-xs text-ink hover:border-accent/50"
                  >
                    Abrir Zona Dev
                  </a>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {linkedRepos.map((r) => {
                    const activo = repoCommitsActivo === r.slug;
                    const mismaRama = !r.activeBranch || r.activeBranch === r.defaultBranch;
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-line bg-canvas/50 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-ink">
                                {r.name}
                              </span>
                              <span className="shrink-0 rounded-full border border-accent/30 bg-accent-soft/40 px-2 py-0.5 font-mono text-[10px] uppercase text-accent">
                                {r.role}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                              <span className="inline-flex items-center gap-1 rounded-full border border-live/35 bg-live/10 px-2 py-0.5 text-live">
                                <span className="size-1.5 rounded-full bg-live" />
                                Producción: {r.defaultBranch || "main"}
                              </span>
                              {!mismaRama && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent-soft/45 px-2 py-0.5 text-accent">
                                  <GitBranch size={9} />
                                  Desarrollo: {r.activeBranch}
                                </span>
                              )}
                              {r.lastSyncedAt && (
                                <span className="text-faint">
                                  · sync {new Date(r.lastSyncedAt).toLocaleDateString("es", { day: "numeric", month: "short" })}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {r.remoteUrl && (
                              <a
                                href={r.remoteUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Abrir repositorio en GitHub"
                                className="grid size-7 place-items-center rounded-lg border border-line text-muted hover:border-line-strong hover:text-ink"
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void abrirCommitsRepo(r.slug)}
                              className={`presionable inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] transition ${
                                activo
                                  ? "border-accent bg-accent text-white"
                                  : "border-line bg-raised/50 text-muted hover:border-accent/50 hover:text-ink"
                              }`}
                            >
                              <GitCommitHorizontal size={11} />
                              Commits
                            </button>
                          </div>
                        </div>

                        {activo && (
                          <div className="mt-2.5 border-t border-line/70 pt-2 text-[11px]">
                            {cargandoCommits ? (
                              <p className="flex items-center gap-1.5 text-faint">
                                <Loader2 size={11} className="animate-spin" /> Cargando últimos commits…
                              </p>
                            ) : commitsRepo?.disponible && commitsRepo.commits.length > 0 ? (
                              <ul className="space-y-1.5">
                                {commitsRepo.commits.map((c) => (
                                  <li key={c.sha} className="flex items-baseline gap-2">
                                    <a
                                      href={c.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="shrink-0 font-mono text-[10px] text-accent hover:underline"
                                    >
                                      {c.shortSha}
                                    </a>
                                    <span className="min-w-0 flex-1 truncate text-ink">
                                      {c.message}
                                    </span>
                                    <span className="shrink-0 text-[10px] text-faint">
                                      {c.author}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-faint">
                                {commitsRepo?.motivo ?? "Sin commits disponibles (conecta GitHub OAuth o un token para repos privados)."}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Tarjeta>
            )}

            {repos.length === 0 ? (
              linkedRepos.length > 0 ? (
                <Tarjeta className="mb-5 p-4">
                  <div className="flex items-start gap-3">
                    <Github size={18} className="mt-0.5 shrink-0 text-faint" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        Telemetría avanzada de PRs, Issues y CI (opcional)
                      </p>
                      <p className="mt-0.5 text-xs text-faint">
                        Tus repos ya sincronizan tareas y documentación arriba. Si además quieres ver PRs abiertas, issues y estado de CI aquí, añade el enlace del repo abajo o conecta GitHub.
                      </p>
                    </div>
                  </div>
                </Tarjeta>
              ) : (
                <EstadoVacio
                  icono={<Github size={20} />}
                  titulo="Ningún repositorio en el panel"
                  pista="Pega abajo el enlace de un repositorio y el servidor empezará a leer sus pull requests, issues y ejecuciones de CI. Si es público, no hace falta ningún token."
                />
              )
            ) : (
              <div className="space-y-3">
                {repos.map((repo, index) => (
                  <RepoCard
                    key={repo.id}
                    repo={repo}
                    indice={index}
                    refreshing={refreshing === repo.id}
                    onRefresh={() => refresh(repo.id)}
                    onRemove={async () => {
                      try {
                        await api.delete(`/github/repos/${repo.id}`);
                        toast.success(`«${repo.fullName}» quitado`);
                        setRepos((prev) => prev.filter((r) => r.id !== repo.id));
                      } catch (caught) {
                        toast.error(caught instanceof ApiError ? caught.message : "no se pudo quitar");
                      }
                    }}
                  />
                ))}
              </div>
            )}

            {connection && disponibles.length > 0 && (
              <SeleccionarRepos
                workspaceId={workspaceId}
                repos={disponibles}
                onAdded={(repo) => {
                  setRepos((prev) => [...prev, repo]);
                  setDisponibles((prev) => prev.filter((r) => r.fullName !== repo.fullName));
                }}
              />
            )}

            <NuevoRepo workspaceId={workspaceId} onAdded={(repo) => setRepos((prev) => [...prev, repo])} />

            {/* El token va al final y plegado: es lo que hace falta para lo
                privado, no para empezar. Arriba, como puerta, era donde se
                caía la gente. */}
            {!connection && policy?.githubConector && <ConectarGithubOAuth workspaceId={workspaceId} />}
            {!connection && <ConectarGithub workspaceId={workspaceId} onConnected={load} />}
          </>
        )}
    </Pagina>
  );
}

/**
 * Una avería del instrumento.
 *
 * El error guardado de un repositorio no es un dato más de la tarjeta: dice que
 * todo lo que hay alrededor está viejo. Como texto rojo suelto se lee igual que
 * cualquier otra línea; con cinta de peligro al canto, no.
 */
function Averia({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-danger/30 bg-danger/[0.07] py-2.5 pl-5 pr-3">
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1.5"
        style={{
          backgroundImage:
            "repeating-linear-gradient(45deg, rgb(251 113 133 / 0.8) 0 3px, transparent 3px 6px)",
        }}
      />
      <div className="flex items-start gap-2.5">
        <TriangleAlert size={13} className="mt-px shrink-0 text-danger" />
        <div className="min-w-0">
          {/* No es un `Rotulo`: ese es siempre `text-faint` por definición, y
              esta etiqueta tiene que llevar el color de la avería. */}
          <span className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-danger">
            {titulo}
          </span>
          <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-danger/90">
            {detalle}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Una cifra del panel: etiqueta arriba, número grande en mono debajo. */
function Lectura({
  etiqueta,
  valor,
  icono,
  color,
}: {
  etiqueta: string;
  valor: number;
  icono: React.ReactNode;
  color?: string;
}) {
  return (
    <div className="bg-surface px-4 py-3">
      <span className="flex items-center gap-1.5 text-faint">
        {icono}
        <Rotulo>{etiqueta}</Rotulo>
      </span>
      <p
        className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-ink"
        style={color ? { color } : undefined}
      >
        {valor}
      </p>
    </div>
  );
}

/** Esqueletos mientras llega la primera lectura, con la forma de lo que viene. */
function Cargando() {
  return (
    <div className="space-y-3">
      <div className="devup-esqueleto h-[74px] rounded-2xl" />
      {[0, 1].map((i) => (
        <div key={i} className="devup-esqueleto h-[104px] rounded-2xl" />
      ))}
    </div>
  );
}

/**
 * Conectar con GitHub en un click.
 *
 * NO ES UN `<a>` NORMAL: es una navegación de nivel superior a propósito
 * (`window.location.href`, no un `<Link>` ni un `fetch`) — el servidor tiene
 * que fijar una cookie y redirigir a github.com, y eso solo funciona como
 * navegación real del navegador. Da acceso a todos los repos de la cuenta que
 * conecte de una vez; quien prefiera elegir repositorio por repositorio sigue
 * teniendo el token de alcance fino, plegado más abajo.
 */
function ConectarGithubOAuth({ workspaceId }: { workspaceId: string }) {
  return (
    <Tarjeta className="devup-entrada mt-4 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent-soft/60 text-accent">
          <Github size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Conectar con GitHub</h2>
          <Rotulo className="mt-0.5 block">Un click, acceso a todos tus repositorios</Rotulo>
        </div>
      </div>

      <p className="mt-5 text-xs leading-relaxed text-muted">
        Entrás a GitHub, aceptás, y volvés con la cuenta conectada — sin crear
        ni pegar ningún token.
      </p>

      <Boton
        variante="primario"
        className="mt-5 w-full"
        onClick={() => {
          window.location.href = `${API_URL}/workspaces/${workspaceId}/connections/github/start`;
        }}
      >
        Conectar con GitHub
      </Boton>
    </Tarjeta>
  );
}

/**
 * Conectar un token, alternativa al botón de arriba.
 *
 * ANTES ESTA TARJETA TAPABA LA PANTALLA ENTERA y no se podía hacer nada sin
 * rellenarla. Para un repositorio público el token no hace ninguna falta — la
 * API de GitHub contesta sin credencial—, así que pedirlo por adelantado era
 * mandar a la gente a otra web a entender qué es «alcance fino» antes de
 * poder ver nada. Ahora va plegada y al final: se abre quien la necesita, o
 * quien prefiera elegir repositorio por repositorio en vez del acceso total
 * que da el botón de arriba.
 */
function ConectarGithub({ workspaceId, onConnected }: { workspaceId: string; onConnected: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="presionable mt-4 flex w-full items-center gap-2.5 rounded-xl border border-line bg-raised/30 px-3.5 py-3 text-left hover:border-line-strong"
      >
        <KeyRound size={14} className="shrink-0 text-faint" />
        <span className="min-w-0 flex-1 text-xs leading-relaxed text-muted">
          ¿Es privado, o vas a mirar muchos? <span className="text-ink">Conecta un token</span> —
          da acceso a lo privado y sube el límite de lecturas de 60 a 5.000 por hora.
        </span>
      </button>
    );
  }

  return (
    <Tarjeta className="devup-entrada mt-4 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-accent/30 bg-accent-soft/60 text-accent">
          <KeyRound size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Conectar un token</h2>
          <Rotulo className="mt-0.5 block">Solo para repositorios privados</Rotulo>
        </div>
        <BotonIcono etiqueta="Cerrar" onClick={() => setAbierto(false)}>
          <XCircle size={15} />
        </BotonIcono>
      </div>

      {/* El aviso del alcance fino va antes del formulario y con su propio
          canto: pegar aquí un token clásico de toda la cuenta es el error caro
          de esta pantalla, y avisar después de pegarlo no sirve de nada. */}
      <p className="mt-5 rounded-xl border border-line bg-canvas/40 px-3.5 py-3 text-xs leading-relaxed text-muted">
        Pega un token de acceso personal de alcance fino, limitado solo a los
        repositorios que quieras ver aquí — con permisos de lectura de
        contenido, pull requests e issues. Si vas a desplegar o migrar desde
        Infraestructura con este token, Actions necesita quedar en{" "}
        <strong className="font-medium text-ink">lectura y escritura</strong>,
        no solo lectura.{" "}
        <a
          href="https://github.com/settings/personal-access-tokens/new"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 whitespace-nowrap text-accent hover:underline"
        >
          Crear uno <ExternalLink size={10} />
        </a>
      </p>

      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          setBusy(true);
          try {
            await api.post(`/workspaces/${workspaceId}/connections`, {
              provider: "github",
              displayName,
              secret,
            });
            toast.success("GitHub conectado");
            setDisplayName("");
            setSecret("");
            await onConnected();
          } catch (caught) {
            setError(caught instanceof ApiError ? caught.message : "no se pudo conectar");
          } finally {
            setBusy(false);
          }
        }}
        className="mt-5 space-y-4"
      >
        <Field
          label="Nombre de la cuenta"
          value={displayName}
          onChange={setDisplayName}
          placeholder="Para identificarla (opcional)"
        />
        <Field
          label="Token de alcance fino"
          type="password"
          value={secret}
          onChange={setSecret}
          placeholder="github_pat_…"
          autoComplete="off"
          required
          // `Field` fija el `className` de su input, así que la familia mono
          // —que aquí importa: un token es una cadena que se revisa carácter a
          // carácter— entra por `style`, que sí sobrevive al spread.
          style={{ fontFamily: "var(--font-mono)" }}
        />

        {error && <Averia titulo="No se pudo conectar" detalle={error} />}

        <Boton
          type="submit"
          variante="primario"
          cargando={busy}
          disabled={secret.trim().length === 0}
          className="w-full"
        >
          Conectar
        </Boton>
      </form>
    </Tarjeta>
  );
}

/**
 * Elegir de la lista, en vez de pegar un enlace por cada uno.
 *
 * SOLO APARECE CON UNA CONEXIÓN OAUTH DETRÁS. Un token de acceso personal
 * pegado a mano no viene de una instalación de GitHub y no tiene qué listar
 * — para ese camino sigue estando `NuevoRepo`, más abajo. Cada fila se añade
 * por separado con el mismo endpoint que ya usa pegar un enlace; no hace
 * falta un botón de "añadir todos" que nadie pidió y que agotaría el cupo de
 * lectura de golpe con los `refreshRepo` de cada uno.
 */
function SeleccionarRepos({
  workspaceId,
  repos,
  onAdded,
}: {
  workspaceId: string;
  repos: RepoDisponible[];
  onAdded: (repo: GithubRepo) => void;
}) {
  const [agregando, setAgregando] = useState<string | null>(null);

  const agregar = async (fullName: string) => {
    setAgregando(fullName);
    try {
      const { repo } = await api.post<{ repo: GithubRepo }>(`/workspaces/${workspaceId}/github/repos`, {
        url: fullName,
      });
      toast.success(`«${fullName}» conectado`);
      onAdded(repo);
    } catch (caught) {
      toast.error(caught instanceof ApiError ? caught.message : "no se pudo añadir");
    } finally {
      setAgregando(null);
    }
  };

  return (
    <Tarjeta className="devup-entrada mt-4 overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Repositorios disponibles</h2>
        <Rotulo className="mt-0.5 block">De la cuenta que conectaste, todavía sin añadir aquí</Rotulo>
      </div>
      <div className="max-h-72 overflow-y-auto">
        {repos.map((repo) => (
          <div
            key={repo.fullName}
            className="flex items-center justify-between gap-3 border-b border-line/60 px-4 py-2.5 last:border-0"
          >
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-ink">{repo.fullName}</p>
              {repo.description && (
                <p className="mt-0.5 truncate text-[11px] text-faint">{repo.description}</p>
              )}
            </div>
            <Boton
              variante="fantasma"
              tamano="sm"
              icono={<Plus size={13} />}
              cargando={agregando === repo.fullName}
              onClick={() => agregar(repo.fullName)}
              className="shrink-0"
            >
              Añadir
            </Boton>
          </div>
        ))}
      </div>
    </Tarjeta>
  );
}

/**
 * Añadir un repositorio pegando su enlace.
 *
 * SE ACEPTA LO QUE LA GENTE TIENE A MANO, no un formato nuestro: la URL de la
 * barra de direcciones, la de clonar terminada en `.git`, la de SSH, o
 * «organización/repositorio» si alguien lo escribe así. Quien traduce es el
 * servidor (`nombreDeRepo`), no la persona.
 */
function NuevoRepo({ workspaceId, onAdded }: { workspaceId: string; onAdded: (repo: GithubRepo) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setBusy(true);
        try {
          const { repo } = await api.post<{ repo: GithubRepo }>(
            `/workspaces/${workspaceId}/github/repos`,
            { url },
          );
          if (repo.lastError) {
            toast.warning(`Añadido, pero la primera lectura falló: ${repo.lastError}`);
          } else {
            toast.success(`«${repo.fullName}» conectado`);
          }
          setUrl("");
          onAdded(repo);
        } catch (caught) {
          setError(caught instanceof ApiError ? caught.message : "no se pudo añadir");
        } finally {
          setBusy(false);
        }
      }}
      className="mt-5"
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <Rotulo className="mb-1.5 block">Añadir repositorio</Rotulo>
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://github.com/organización/repositorio"
            className="h-10 w-full rounded-xl border border-line bg-canvas/60 px-3.5 font-mono text-sm outline-none
              transition-[border-color,box-shadow,background-color] duration-200
              placeholder:font-sans placeholder:text-faint
              hover:border-line-strong
              focus:border-accent/60 focus:bg-canvas focus:shadow-[0_0_0_3px_var(--anillo-foco)]"
          />
        </label>
        <Boton
          type="submit"
          cargando={busy}
          disabled={url.trim().length === 0}
          icono={<Plus size={15} />}
        >
          Añadir
        </Boton>
      </div>

      {/* El error va debajo y no dentro de la fila: en la fila estrujaba el
          campo y el mensaje quedaba cortado a media palabra. */}
      {error && (
        <div className="mt-2.5">
          <Averia titulo="No se pudo añadir" detalle={error} />
        </div>
      )}
    </form>
  );
}

function RepoCard({
  repo,
  indice,
  refreshing,
  onRefresh,
  onRemove,
}: {
  repo: GithubRepo;
  indice: number;
  refreshing: boolean;
  onRefresh: () => void;
  onRemove: () => Promise<void>;
}) {
  const run = repo.data?.latestRun;
  const ci = run ? semaforo(run.conclusion) : null;

  // El dueño en gris y el nombre en tinta: en una columna de «org/repo» lo que
  // distingue una fila de otra casi siempre es la segunda mitad.
  const corte = repo.fullName.indexOf("/");
  const duenyo = corte > 0 ? repo.fullName.slice(0, corte + 1) : "";
  const nombre = corte > 0 ? repo.fullName.slice(corte + 1) : repo.fullName;

  return (
    <Tarjeta
      className="devup-entrada overflow-hidden"
      style={
        {
          "--retraso": `${Math.min(indice, 8) * 40 + 80}ms`,
          // El canto de la tarjeta lo pone `.panel` en CSS sin capa, así que
          // una utilidad de Tailwind no lo puede vencer: el rojo de la avería
          // tiene que entrar en línea.
          ...(repo.lastError ? { borderColor: "rgb(251 113 133 / 0.3)" } : null),
        } as React.CSSProperties
      }
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-sm">
              <span className="text-faint">{duenyo}</span>
              <span className="font-medium text-ink">{nombre}</span>
            </p>
            {repo.refreshedAt ? (
              <p className="mt-1 font-mono text-[11px] tabular-nums text-faint">
                leído {new Date(repo.refreshedAt).toLocaleString("es-ES")}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-faint">todavía sin actualizar</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <BotonIcono etiqueta="Refrescar ahora" onClick={onRefresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </BotonIcono>
            <BotonIcono
              etiqueta="Quitar del panel"
              onClick={onRemove}
              className="hover:text-danger"
            >
              <Trash2 size={14} />
            </BotonIcono>
          </div>
        </div>

        {repo.lastError && (
          <div className="mt-3">
            <Averia titulo="Avería de lectura" detalle={repo.lastError} />
          </div>
        )}
      </div>

      {/* `defaultBranch` solo existe en una lectura completada de verdad —
          un repo recién añadido cuyo primer intento falló guarda `{}`, y ese
          objeto vacío es "truthy" igual que uno real. Comprobar un campo
          concreto en vez de la presencia del objeto es lo que evita pintar
          un resumen a medio rellenar. */}
      {repo.data?.defaultBranch && (
        <div className="grid grid-cols-2 gap-px border-t border-line bg-line/70 sm:grid-cols-4">
          <Celda etiqueta="PR abiertas" icono={<GitPullRequest size={11} />}>
            <span className="font-mono text-base font-semibold tabular-nums text-ink">
              {repo.data.openPullRequests}
            </span>
          </Celda>
          <Celda etiqueta="Issues" icono={<CircleDot size={11} />}>
            <span className="font-mono text-base font-semibold tabular-nums text-ink">
              {repo.data.openIssues}
            </span>
          </Celda>
          <Celda etiqueta="Rama" icono={<GitBranch size={11} />}>
            <span className="block truncate font-mono text-xs text-muted">
              {repo.data.defaultBranch}
            </span>
          </Celda>

          {run && ci ? (
            <a
              href={run.url}
              target="_blank"
              rel="noreferrer"
              className="presionable group flex flex-col justify-center px-4 py-3"
              style={{
                // Tinte y barra inferior del color del estado: el semáforo se
                // tiene que ver de un vistazo desde el otro lado de la mesa,
                // no leyendo la palabra.
                backgroundColor: `color-mix(in oklab, ${ci.color} 9%, var(--color-surface))`,
                boxShadow: `inset 0 -2px 0 ${ci.color}`,
              }}
            >
              <span className="flex items-center gap-1.5 text-faint">
                <ci.Icono
                  size={11}
                  className={ci.gira ? "animate-spin" : ""}
                  style={{ color: ci.color }}
                />
                <Rotulo>CI</Rotulo>
              </span>
              <span className="mt-1 flex items-center gap-1">
                <span
                  className="font-display text-xs font-semibold uppercase tracking-wide"
                  style={{ color: ci.color }}
                >
                  {ci.texto}
                </span>
                <ExternalLink
                  size={10}
                  className="text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                />
              </span>
            </a>
          ) : (
            <Celda etiqueta="CI" icono={<CheckCircle2 size={11} />}>
              <span className="font-display text-xs uppercase tracking-wide text-faint">
                sin señal
              </span>
            </Celda>
          )}
        </div>
      )}

      {repo.data && (repo.data.recentCommits?.length ?? 0) > 0 && (
        <div className="border-t border-line px-4 py-3">
          <span className="flex items-center gap-1.5 text-faint">
            <GitCommitHorizontal size={12} />
            <Rotulo>Últimos commits</Rotulo>
          </span>
          <ul className="mt-2 space-y-1.5">
            {repo.data.recentCommits.slice(0, 3).map((commit) => (
              <li key={commit.sha} className="flex items-center gap-2.5">
                <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 font-mono text-[10px] text-accent">
                  {commit.sha}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">{commit.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tarjeta>
  );
}

/** Una casilla del grupo de instrumentos de la tarjeta. */
function Celda({
  etiqueta,
  icono,
  children,
}: {
  etiqueta: string;
  icono: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-center bg-surface px-4 py-3">
      <span className="flex items-center gap-1.5 text-faint">
        {icono}
        <Rotulo>{etiqueta}</Rotulo>
      </span>
      <span className="mt-1 block min-w-0">{children}</span>
    </div>
  );
}
