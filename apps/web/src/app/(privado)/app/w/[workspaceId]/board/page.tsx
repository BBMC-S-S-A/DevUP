"use client";

import {
  CalendarRange,
  CheckSquare,
  Download,
  GitBranch,
  KanbanSquare,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TaskBoard } from "@/components/tasks/TaskBoard";
import { Boton, BotonIcono } from "@/components/ui/Boton";
import { Rotulo, Tarjeta } from "@/components/ui/Superficies";
import {
  type BoardColumn,
  type ResumenPlanWorkspace,
  type Task,
  type Workspace,
  api,
} from "@/lib/api";
import { invalidar, useRecurso } from "@/lib/datos";

type RespuestaSyncPlan = {
  creadasEnNube: number;
  cerradasEnNube: number;
  enCursoEnNube?: number;
  actualizadasEnNube?: number;
  porTacharEnLocal: string[];
  nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; columna: string }>;
};

const PRIORIDAD_META: Record<number, { label: string; clase: string }> = {
  0: { label: "Baja", clase: "border-line bg-raised text-faint" },
  1: { label: "Normal", clase: "border-line bg-raised text-muted" },
  2: { label: "Alta", clase: "border-warn/40 bg-warn/15 text-warn" },
  3: { label: "Urgente", clase: "border-danger/45 bg-danger/15 text-danger" },
};

export default function BoardPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [vista, setVista] = useState<"kanban" | "gantt">("kanban");
  const [repoFiltro, setRepoFiltro] = useState<string>("");
  const [faseFiltro, setFaseFiltro] = useState<string>("");
  const [repoSyncSlug, setRepoSyncSlug] = useState<string>("");
  const [sincronizandoPlan, setSincronizandoPlan] = useState(false);
  const [avisoPlan, setAvisoPlan] = useState<string | null>(null);
  const [guardandoFechaId, setGuardandoFechaId] = useState<string | null>(null);
  const inputPlanRef = useRef<HTMLInputElement>(null);

  const claveTablero = `/workspaces/${workspaceId}/board`;
  const claveResumen = `/workspaces/${workspaceId}/plan/resumen`;
  const tablero = useRecurso<{ columns: BoardColumn[] }>(claveTablero);
  const resumen = useRecurso<ResumenPlanWorkspace>(claveResumen);

  useEffect(() => {
    void api
      .get<{ workspace: Workspace }>(`/workspaces/${workspaceId}`)
      .then(({ workspace }) => setWorkspace(workspace))
      .catch(() => setWorkspace(null));
  }, [workspaceId]);

  const tareasPlanas = useMemo(() => {
    const cols = tablero.datos?.columns ?? [];
    const faseNorm = faseFiltro.trim().toLowerCase();
    const lista: Array<Task & { columnaNombre: string; esTerminal: boolean }> = [];
    for (const col of cols) {
      for (const t of col.tasks) {
        if (repoFiltro && (t.repoSlug || "") !== repoFiltro) continue;
        if (
          faseNorm &&
          !t.tags.some((g) => g.name.toLowerCase() === faseNorm) &&
          (t.repoSlug || "").toLowerCase() !== faseNorm &&
          !(faseNorm === "general" && !t.repoSlug && t.tags.length === 0)
        ) {
          continue;
        }
        lista.push({ ...t, columnaNombre: col.name, esTerminal: col.isTerminal });
      }
    }
    return lista;
  }, [tablero.datos, repoFiltro, faseFiltro]);

  const reposDetectados = useMemo(() => {
    const set = new Set<string>();
    for (const r of resumen.datos?.repos ?? []) set.add(r.slug);
    for (const col of tablero.datos?.columns ?? []) {
      for (const t of col.tasks) {
        if (t.repoSlug) set.add(t.repoSlug);
      }
    }
    return [...set].sort();
  }, [resumen.datos, tablero.datos]);

  // Rango temporal para el Cronograma / Gantt
  const ventanaGantt = useMemo(() => {
    const fechas = tareasPlanas
      .map((t) => (t.dueDate ? new Date(`${t.dueDate.slice(0, 10)}T00:00:00Z`).getTime() : null))
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const hoy = new Date();
    hoy.setUTCHours(0, 0, 0, 0);
    const min = fechas.length > 0 ? Math.min(hoy.getTime(), ...fechas) : hoy.getTime();
    const max = fechas.length > 0 ? Math.max(min + 14 * 86_400_000, ...fechas) : min + 30 * 86_400_000;
    return { min, max, span: Math.max(86_400_000, max - min) };
  }, [tareasPlanas]);

  async function exportarPlanMd() {
    setSincronizandoPlan(true);
    setAvisoPlan(null);
    try {
      const qs = repoFiltro ? `?repoSlug=${encodeURIComponent(repoFiltro)}` : "";
      const res = await api.get<{ markdown: string; total: number; hechas: number; pendientes: number }>(
        `/workspaces/${workspaceId}/plan/export${qs}`,
      );
      const blob = new Blob([res.markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = repoFiltro ? `PLAN-${repoFiltro}.md` : "PLAN.md";
      a.click();
      URL.revokeObjectURL(url);
      setAvisoPlan(`Exportado ${a.download} (${res.total} tarea(s): ${res.hechas} hecha(s), ${res.pendientes} pendiente(s)).`);
    } catch (err) {
      setAvisoPlan(err instanceof Error ? err.message : "No se pudo exportar PLAN.md.");
    } finally {
      setSincronizandoPlan(false);
    }
  }

  async function importarPlanMd(archivo: File) {
    setSincronizandoPlan(true);
    setAvisoPlan(null);
    try {
      const markdown = await archivo.text();
      const repoSlug = (repoSyncSlug || repoFiltro).trim();
      const res = await api.post<RespuestaSyncPlan>(`/workspaces/${workspaceId}/plan/sync`, {
        markdown,
        ...(repoSlug ? { repoSlug } : {}),
      });
      invalidar(claveTablero);
      invalidar(claveResumen);
      const partes = [
        `${res.creadasEnNube} creada(s)`,
        `${res.cerradasEnNube} cerrada(s)`,
        ...(res.enCursoEnNube ? [`${res.enCursoEnNube} en curso`] : []),
        ...(res.actualizadasEnNube ? [`${res.actualizadasEnNube} actualizada(s)`] : []),
      ];
      if (res.porTacharEnLocal.length > 0) {
        partes.push(`${res.porTacharEnLocal.length} ya completada(s) en nube`);
      }
      setAvisoPlan(`PLAN.md sincronizado${repoSlug ? ` (${repoSlug})` : ""}: ${partes.join(" · ")}.`);
    } catch (err) {
      setAvisoPlan(err instanceof Error ? err.message : "No se pudo sincronizar el archivo PLAN.md.");
    } finally {
      setSincronizandoPlan(false);
    }
  }

  async function actualizarFechaTarea(taskId: string, dueDate: string | null) {
    setGuardandoFechaId(taskId);
    try {
      await api.patch(`/tasks/${taskId}`, { dueDate });
      invalidar(claveTablero);
      invalidar(claveResumen);
    } finally {
      setGuardandoFechaId(null);
    }
  }

  if (!workspace) {
    return (
      <div className="alto-util-fijo grid place-items-center">
        <Loader2 className="animate-spin text-faint" size={20} />
      </div>
    );
  }

  const prog = resumen.datos?.progresoGlobal;
  const fases = resumen.datos?.fases ?? [];

  return (
    <div className="px-8 py-8">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Tablero y Cronograma</h1>
          <p className="mt-1 text-xs text-faint">
            {workspace.visibility === "personal"
              ? "Este workspace es personal: nadie más de la organización ve estas tareas."
              : `Qué está haciendo el equipo en ${workspace.name}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line bg-raised p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVista("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer transition ${
                vista === "kanban" ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <KanbanSquare size={13} /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setVista("gantt")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer transition ${
                vista === "gantt" ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <CalendarRange size={13} /> Cronograma
            </button>
          </div>

          <input
            type="text"
            placeholder="repoSlug (ej. frontend)"
            value={repoSyncSlug}
            onChange={(e) => setRepoSyncSlug(e.target.value)}
            className="w-36 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
          />

          <input
            ref={inputPlanRef}
            type="file"
            accept=".md,.markdown,text/markdown"
            className="hidden"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              e.target.value = "";
              if (archivo) void importarPlanMd(archivo);
            }}
          />
          <Boton
            tamano="sm"
            variante="fantasma"
            icono={<Upload size={13} />}
            disabled={sincronizandoPlan}
            onClick={() => inputPlanRef.current?.click()}
          >
            Sincronizar PLAN.md
          </Boton>
          <Boton
            tamano="sm"
            variante="fantasma"
            icono={<Download size={13} />}
            disabled={sincronizandoPlan}
            onClick={() => void exportarPlanMd()}
          >
            Exportar PLAN.md
          </Boton>
        </div>
      </header>

      {/* Progreso ejecutivo por Fase (Bloque 1) */}
      {prog && prog.total > 0 && (
        <Tarjeta className="mb-5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Rotulo>Avance del plan</Rotulo>
              <span className="font-mono text-xs font-semibold text-ink">
                {prog.hechas}/{prog.total} hechas ({prog.porcentaje}%)
              </span>
              {prog.enCurso > 0 && (
                <span className="rounded-full border border-accent/40 bg-accent-soft/50 px-2 py-0.5 font-mono text-[10px] text-accent">
                  {prog.enCurso} en curso
                </span>
              )}
              <span className="font-mono text-[10px] text-faint">
                {prog.conFecha} con fecha Gantt
              </span>
            </div>

            {reposDetectados.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap text-[11px]">
                <button
                  type="button"
                  onClick={() => setRepoFiltro("")}
                  className={`rounded-full border px-2.5 py-0.5 cursor-pointer ${
                    !repoFiltro ? "border-accent bg-accent text-white font-medium" : "border-line bg-raised text-muted"
                  }`}
                >
                  Todos los repos
                </button>
                {reposDetectados.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setRepoFiltro(slug === repoFiltro ? "" : slug)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 cursor-pointer ${
                      repoFiltro === slug ? "border-accent bg-accent text-white font-medium" : "border-line bg-raised text-muted"
                    }`}
                  >
                    <GitBranch size={11} /> {slug}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${prog.porcentaje}%` }}
            />
          </div>

          {fases.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {faseFiltro && (
                <button
                  type="button"
                  onClick={() => setFaseFiltro("")}
                  className="inline-flex items-center gap-1 rounded-lg border border-accent bg-accent px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                >
                  Todas las fases <X size={11} />
                </button>
              )}
              {fases.map((f) => {
                const activa = faseFiltro === f.etiqueta;
                return (
                  <button
                    key={f.etiqueta}
                    type="button"
                    onClick={() => setFaseFiltro(activa ? "" : f.etiqueta)}
                    title={`Filtrar tablero y cronograma por ${f.etiqueta}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer transition ${
                      activa
                        ? "border-accent bg-accent-soft text-ink font-semibold"
                        : "border-line bg-raised/70 text-ink hover:border-accent/60"
                    }`}
                  >
                    <span className="font-medium">{f.etiqueta}</span>
                    <span className="font-mono text-[10px] text-muted">
                      {f.hechas}/{f.total}
                    </span>
                    <span
                      className="h-1.5 w-8 overflow-hidden rounded-full bg-canvas"
                      title={`${f.porcentaje}%`}
                    >
                      <span
                        className="block h-full rounded-full bg-live"
                        style={{ width: `${f.porcentaje}%` }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Tarjeta>
      )}

      {avisoPlan && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/30 px-3 py-2 text-xs text-ink">
          <span>{avisoPlan}</span>
          <BotonIcono etiqueta="Cerrar aviso" className="size-6" onClick={() => setAvisoPlan(null)}>
            <X size={12} />
          </BotonIcono>
        </div>
      )}

      {vista === "kanban" ? (
        <TaskBoard
          workspaceId={workspaceId}
          organizationId={workspace.organizationId}
          repoFiltro={repoFiltro}
          faseFiltro={faseFiltro}
        />
      ) : (
        <Tarjeta className="p-4 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div>
              <h2 className="text-sm font-semibold">Cronograma / Gantt por fecha objetivo</h2>
              <p className="text-xs text-faint">
                Asigna fechas directamente aquí o usando <code className="font-mono">@YYYY-MM-DD</code> en <code className="font-mono">PLAN.md</code>.
              </p>
            </div>
            <span className="font-mono text-[11px] text-muted">
              {new Date(ventanaGantt.min).toISOString().slice(0, 10)} →{" "}
              {new Date(ventanaGantt.max).toISOString().slice(0, 10)}
            </span>
          </div>

          {tareasPlanas.length === 0 ? (
            <p className="py-8 text-center text-xs text-faint">
              No hay tareas para mostrar en el cronograma. Sincroniza un PLAN.md o crea tareas en Kanban.
            </p>
          ) : (
            <div className="grid gap-2">
              {tareasPlanas.map((t) => {
                const prio = PRIORIDAD_META[t.prioridad ?? 1] ?? PRIORIDAD_META[1]!;
                const checklist = Array.isArray(t.checklist) ? t.checklist : [];
                const subHechas = checklist.filter((c) => c.hecha).length;
                const fechaIso = t.dueDate ? String(t.dueDate).slice(0, 10) : "";
                const ts = fechaIso ? new Date(`${fechaIso}T00:00:00Z`).getTime() : null;
                const offsetPct =
                  ts !== null
                    ? Math.max(0, Math.min(88, Math.round(((ts - ventanaGantt.min) / ventanaGantt.span) * 88)))
                    : null;

                return (
                  <div
                    key={t.id}
                    className="grid items-center gap-3 rounded-xl border border-line bg-raised/50 px-3 py-2.5 md:grid-cols-[minmax(0,1.4fr)_140px_minmax(0,1.2fr)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-xs font-medium ${t.esTerminal ? "line-through text-faint" : "text-ink"}`}
                        >
                          {t.title}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
                        <span className="rounded border border-line bg-canvas px-1.5 py-0.5 text-muted">
                          {t.columnaNombre}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 ${prio.clase}`}>{prio.label}</span>
                        {t.repoSlug && (
                          <span className="inline-flex items-center gap-0.5 rounded border border-accent/35 bg-accent-soft/40 px-1.5 py-0.5 text-accent">
                            <GitBranch size={10} /> {t.repoSlug}
                          </span>
                        )}
                        {checklist.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded border border-live/35 bg-live/10 px-1.5 py-0.5 text-live">
                            <CheckSquare size={10} /> {subHechas}/{checklist.length}
                          </span>
                        )}
                      </div>
                    </div>

                    <input
                      type="date"
                      value={fechaIso}
                      disabled={guardandoFechaId === t.id}
                      onChange={(e) => void actualizarFechaTarea(t.id, e.target.value || null)}
                      className="rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                    />

                    <div className="relative h-6 rounded-lg border border-line bg-canvas/70 overflow-hidden">
                      {offsetPct !== null ? (
                        <div
                          className={`absolute top-1 bottom-1 rounded-md px-2 flex items-center font-mono text-[10px] text-white whitespace-nowrap ${
                            t.esTerminal ? "bg-live/80" : "bg-accent"
                          }`}
                          style={{ left: `${offsetPct}%`, minWidth: "74px" }}
                        >
                          {fechaIso.slice(5)}
                        </div>
                      ) : (
                        <span className="grid h-full place-items-center font-mono text-[10px] text-faint">
                          Sin fecha objetivo
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Tarjeta>
      )}
    </div>
  );
}
