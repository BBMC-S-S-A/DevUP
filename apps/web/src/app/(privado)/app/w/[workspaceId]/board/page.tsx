"use client";

import {
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Download,
  GitBranch,
  KanbanSquare,
  Loader2,
  MoreHorizontal,
  Table2,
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

function detectarFaseTarea(t: Task): string {
  const tagFase = t.tags.find((g) => /^(fase[-_\s]|base$|sprint[-_\s])/i.test(g.name.trim()));
  if (tagFase) return tagFase.name.toLowerCase();
  const match = t.title.match(/^\[\s*(Base|Fase\s+[A-Z0-9-]+|Sprint\s+[0-9]+)\s*\]/i);
  if (match) return match[1]!.toLowerCase().replace(/\s+/g, "-");
  return "sin-fase";
}

function nombreFaseBonito(clave: string): string {
  if (clave === "sin-fase") return "Sin fase";
  if (clave === "base") return "Base";
  return clave
    .split("-")
    .map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p.toUpperCase()))
    .join(" ");
}

export default function BoardPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [vista, setVista] = useState<"kanban" | "tabla" | "gantt">("kanban");
  const [fasesExpandidas, setFasesExpandidas] = useState<Record<string, boolean>>({});
  const [repoFiltro, setRepoFiltro] = useState<string>("");
  const [faseFiltro, setFaseFiltro] = useState<string>("");
  const [repoSyncSlug, setRepoSyncSlug] = useState<string>("");
  const [sincronizandoPlan, setSincronizandoPlan] = useState(false);
  const [menuPlanAbierto, setMenuPlanAbierto] = useState(false);
  const [avisoPlan, setAvisoPlan] = useState<string | null>(null);
  const [guardandoFechaId, setGuardandoFechaId] = useState<string | null>(null);
  const inputPlanRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuPlanAbierto) return;
    const cerrar = () => setMenuPlanAbierto(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("click", cerrar);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", cerrar);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuPlanAbierto]);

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

  // Agrupación por fase para la vista Resumen Tabular y Cronograma colapsable
  const gruposPorFase = useMemo(() => {
    const mapa = new Map<string, Array<Task & { columnaNombre: string; esTerminal: boolean }>>();
    for (const t of tareasPlanas) {
      const clave = detectarFaseTarea(t);
      const arr = mapa.get(clave) ?? [];
      arr.push(t);
      mapa.set(clave, arr);
    }
    return [...mapa.entries()]
      .map(([clave, tareas]) => {
        const ordenadas = [...tareas].sort((a, b) => Number(a.esTerminal) - Number(b.esTerminal));
        const hechas = ordenadas.filter((t) => t.esTerminal).length;
        const pendientes = ordenadas.length - hechas;
        const repos = [...new Set(ordenadas.map((t) => t.repoSlug).filter(Boolean) as string[])].sort();
        const fechas = ordenadas
          .map((t) => (t.dueDate ? String(t.dueDate).slice(0, 10) : ""))
          .filter(Boolean)
          .sort();
        return {
          clave,
          label: nombreFaseBonito(clave),
          tareas: ordenadas,
          total: ordenadas.length,
          hechas,
          pendientes,
          porcentaje: ordenadas.length > 0 ? Math.round((hechas / ordenadas.length) * 100) : 0,
          repos,
          fechaMin: fechas[0] ?? null,
          fechaMax: fechas[fechas.length - 1] ?? null,
        };
      })
      .sort((a, b) => {
        // Primero las fases con trabajo pendiente; luego en orden descendente de fase.
        if ((a.pendientes > 0) !== (b.pendientes > 0)) return a.pendientes > 0 ? -1 : 1;
        if (a.clave === "sin-fase") return 1;
        if (b.clave === "sin-fase") return -1;
        if (a.clave === "base") return 1;
        if (b.clave === "base") return -1;
        return b.clave.localeCompare(a.clave, "es");
      });
  }, [tareasPlanas]);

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
    <div className="px-6 lg:px-8 py-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Tablero y Cronograma</h1>
          <p className="mt-0.5 text-xs text-faint">
            {workspace.visibility === "personal"
              ? "Espacio personal · privado."
              : `Seguimiento de ${workspace.name}.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-line/80 bg-raised/70 p-0.5 text-xs">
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
              onClick={() => setVista("tabla")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer transition ${
                vista === "tabla" ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <Table2 size={13} /> Por fases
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

          <div className="relative">
            <button
              type="button"
              title="Acciones de PLAN.md"
              onClick={(e) => {
                e.stopPropagation();
                setMenuPlanAbierto((v) => !v);
              }}
              className="grid size-8 place-items-center rounded-full border border-line bg-raised/70 text-muted hover:border-accent hover:text-ink cursor-pointer transition"
            >
              <MoreHorizontal size={15} />
            </button>
            {menuPlanAbierto && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-10 z-30 w-60 rounded-xl border border-line-strong bg-surface p-2 shadow-2xl grid gap-1.5"
              >
                <div className="px-1 pt-0.5 text-[10px] font-mono uppercase tracking-wider text-faint">
                  Sincronizar PLAN.md
                </div>
                <input
                  type="text"
                  placeholder="repoSlug opcional (ej. frontend)"
                  value={repoSyncSlug}
                  onChange={(e) => setRepoSyncSlug(e.target.value)}
                  className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sincronizandoPlan}
                  onClick={() => {
                    setMenuPlanAbierto(false);
                    inputPlanRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-ink hover:bg-raised cursor-pointer disabled:opacity-50"
                >
                  <Upload size={13} className="text-accent" /> Sincronizar PLAN.md
                </button>
                <button
                  type="button"
                  disabled={sincronizandoPlan}
                  onClick={() => {
                    setMenuPlanAbierto(false);
                    void exportarPlanMd();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-ink hover:bg-raised cursor-pointer disabled:opacity-50"
                >
                  <Download size={13} className="text-muted" /> Exportar PLAN.md
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Barra compacta de avance y filtros (1 sola fila limpia) */}
      {prog && prog.total > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/70 bg-surface/60 px-3.5 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Rotulo>Avance</Rotulo>
            <span className="font-mono text-xs font-semibold text-ink whitespace-nowrap">
              {prog.hechas}/{prog.total} ({prog.porcentaje}%)
            </span>
            <div className="h-1.5 w-28 sm:w-40 overflow-hidden rounded-full bg-raised shrink-0">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${prog.porcentaje}%` }}
              />
            </div>
            {prog.enCurso > 0 && (
              <span className="hidden sm:inline font-mono text-[10px] text-muted whitespace-nowrap">
                {prog.enCurso} en curso
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {reposDetectados.length > 0 && (
              <select
                aria-label="Filtrar por repositorio"
                value={repoFiltro}
                onChange={(e) => setRepoFiltro(e.target.value)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="">Todos los repos</option>
                {reposDetectados.map((slug) => (
                  <option key={slug} value={slug}>
                    {slug}
                  </option>
                ))}
              </select>
            )}
            {fases.length > 0 && (
              <select
                aria-label="Filtrar por fase"
                value={faseFiltro}
                onChange={(e) => setFaseFiltro(e.target.value)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none cursor-pointer"
              >
                <option value="">Todas las fases</option>
                {fases.map((f) => (
                  <option key={f.etiqueta} value={f.etiqueta}>
                    {f.etiqueta} ({f.hechas}/{f.total})
                  </option>
                ))}
              </select>
            )}
            {(repoFiltro || faseFiltro) && (
              <button
                type="button"
                onClick={() => {
                  setRepoFiltro("");
                  setFaseFiltro("");
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted hover:text-ink hover:bg-raised cursor-pointer"
              >
                Limpiar <X size={11} />
              </button>
            )}
          </div>
        </div>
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
      ) : vista === "tabla" ? (
        <Tarjeta className="p-4 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div>
              <h2 className="text-sm font-semibold">Resumen en tabla por fases</h2>
              <p className="text-xs text-faint">
                Las fases con pendientes se muestran abiertas; las completadas quedan plegadas para mantener la vista ordenada.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const todasAbiertas = gruposPorFase.every(
                    (g) => fasesExpandidas[g.clave] ?? g.pendientes > 0,
                  );
                  const next: Record<string, boolean> = {};
                  for (const g of gruposPorFase) next[g.clave] = !todasAbiertas;
                  setFasesExpandidas(next);
                }}
                className="cursor-pointer rounded-lg border border-line bg-raised/60 px-2.5 py-1 font-mono text-[11px] text-muted hover:border-accent/50 hover:text-ink"
              >
                {gruposPorFase.every((g) => fasesExpandidas[g.clave] ?? g.pendientes > 0)
                  ? "Contraer todas"
                  : "Expandir todas"}
              </button>
            </div>
          </div>

          {gruposPorFase.length === 0 ? (
            <p className="py-8 text-center text-xs text-faint">
              No hay tareas para resumir con los filtros actuales.
            </p>
          ) : (
            <div className="space-y-2">
              {gruposPorFase.map((grupo) => {
                const abierta = fasesExpandidas[grupo.clave] ?? (grupo.pendientes > 0 || Boolean(faseFiltro));
                const completa = grupo.pendientes === 0;
                return (
                  <div
                    key={grupo.clave}
                    className="overflow-hidden rounded-xl border border-line bg-raised/40"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setFasesExpandidas((prev) => ({ ...prev, [grupo.clave]: !abierta }))
                      }
                      aria-expanded={abierta}
                      className="grid w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-raised/70 md:grid-cols-[minmax(0,1.2fr)_180px_minmax(0,1fr)_140px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <ChevronDown
                          size={14}
                          className={`shrink-0 text-faint transition-transform ${abierta ? "rotate-0" : "-rotate-90"}`}
                        />
                        <span className="truncate text-xs font-semibold text-ink">{grupo.label}</span>
                        {completa ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-live/35 bg-live/10 px-2 py-0.5 font-mono text-[10px] text-live">
                            <CheckCircle2 size={10} /> Completa
                          </span>
                        ) : (
                          <span className="rounded-full border border-accent/40 bg-accent-soft/45 px-2 py-0.5 font-mono text-[10px] text-accent">
                            {grupo.pendientes} pendiente{grupo.pendientes === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
                          <div
                            className={`h-full rounded-full ${completa ? "bg-live" : "bg-accent"}`}
                            style={{ width: `${grupo.porcentaje}%` }}
                          />
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
                          {grupo.hechas}/{grupo.total}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {grupo.repos.map((r) => (
                          <span
                            key={r}
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas/70 px-1.5 py-0.5 font-mono text-[10px] text-muted"
                          >
                            <GitBranch size={9} className="text-accent" /> {r}
                          </span>
                        ))}
                      </div>

                      <div className="text-right font-mono text-[10px] tabular-nums text-faint">
                        {grupo.fechaMin && grupo.fechaMax
                          ? grupo.fechaMin === grupo.fechaMax
                            ? grupo.fechaMin.slice(5)
                            : `${grupo.fechaMin.slice(5)} → ${grupo.fechaMax.slice(5)}`
                          : "Sin fechas"}
                      </div>
                    </button>

                    {abierta && (
                      <div className="divide-y divide-line/60 border-t border-line bg-canvas/35">
                        {grupo.tareas.map((t) => {
                          const prio = PRIORIDAD_META[t.prioridad ?? 1] ?? PRIORIDAD_META[1]!;
                          const checklist = Array.isArray(t.checklist) ? t.checklist : [];
                          const subHechas = checklist.filter((c) => c.hecha).length;
                          const fechaIso = t.dueDate ? String(t.dueDate).slice(0, 10) : "";
                          return (
                            <div
                              key={t.id}
                              className="grid items-center gap-2 px-4 py-2 text-xs md:grid-cols-[minmax(0,1.6fr)_110px_130px_130px]"
                            >
                              <div className="min-w-0">
                                <span
                                  className={`block truncate ${
                                    t.esTerminal ? "text-faint line-through" : "font-medium text-ink"
                                  }`}
                                >
                                  {t.title}
                                </span>
                                {checklist.length > 0 && (
                                  <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-live">
                                    <CheckSquare size={10} /> {subHechas}/{checklist.length} subtareas
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 font-mono text-[10px]">
                                <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-muted">
                                  {t.columnaNombre}
                                </span>
                                <span className={`rounded border px-1.5 py-0.5 ${prio.clase}`}>
                                  {prio.label}
                                </span>
                              </div>
                              <div className="truncate font-mono text-[10px] text-accent">
                                {t.repoSlug ? (
                                  <span className="inline-flex items-center gap-1">
                                    <GitBranch size={10} /> {t.repoSlug}
                                  </span>
                                ) : (
                                  <span className="text-faint">—</span>
                                )}
                              </div>
                              <input
                                type="date"
                                value={fechaIso}
                                disabled={guardandoFechaId === t.id}
                                onChange={(e) => void actualizarFechaTarea(t.id, e.target.value || null)}
                                className="rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Tarjeta>
      ) : (
        <Tarjeta className="p-4 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div>
              <h2 className="text-sm font-semibold">Cronograma / Gantt agrupado por fase</h2>
              <p className="text-xs text-faint">
                Asigna fechas directamente aquí o usando <code className="font-mono">@YYYY-MM-DD</code> en <code className="font-mono">PLAN.md</code>.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const todasAbiertas = gruposPorFase.every(
                    (g) => fasesExpandidas[g.clave] ?? g.pendientes > 0,
                  );
                  const next: Record<string, boolean> = {};
                  for (const g of gruposPorFase) next[g.clave] = !todasAbiertas;
                  setFasesExpandidas(next);
                }}
                className="cursor-pointer rounded-lg border border-line bg-raised/60 px-2.5 py-1 font-mono text-[11px] text-muted hover:border-accent/50 hover:text-ink"
              >
                {gruposPorFase.every((g) => fasesExpandidas[g.clave] ?? g.pendientes > 0)
                  ? "Contraer completadas"
                  : "Expandir todas"}
              </button>
              <span className="font-mono text-[11px] text-muted">
                {new Date(ventanaGantt.min).toISOString().slice(0, 10)} →{" "}
                {new Date(ventanaGantt.max).toISOString().slice(0, 10)}
              </span>
            </div>
          </div>

          {gruposPorFase.length === 0 ? (
            <p className="py-8 text-center text-xs text-faint">
              No hay tareas para mostrar en el cronograma. Sincroniza un PLAN.md o crea tareas en Kanban.
            </p>
          ) : (
            <div className="space-y-2.5">
              {gruposPorFase.map((grupo) => {
                const abierta = fasesExpandidas[grupo.clave] ?? (grupo.pendientes > 0 || Boolean(faseFiltro));
                const completa = grupo.pendientes === 0;
                return (
                  <div
                    key={grupo.clave}
                    className="overflow-hidden rounded-xl border border-line bg-raised/35"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setFasesExpandidas((prev) => ({ ...prev, [grupo.clave]: !abierta }))
                      }
                      aria-expanded={abierta}
                      className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-left transition hover:bg-raised/65"
                    >
                      <div className="flex items-center gap-2">
                        <ChevronDown
                          size={13}
                          className={`text-faint transition-transform ${abierta ? "rotate-0" : "-rotate-90"}`}
                        />
                        <span className="text-xs font-semibold text-ink">{grupo.label}</span>
                        <span className="font-mono text-[11px] text-muted">
                          {grupo.hechas}/{grupo.total} ({grupo.porcentaje}%)
                        </span>
                        {completa && (
                          <span className="rounded-full border border-live/35 bg-live/10 px-2 py-0.5 font-mono text-[10px] text-live">
                            Completa
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-faint">
                        {grupo.fechaMin && grupo.fechaMax
                          ? `${grupo.fechaMin.slice(5)} → ${grupo.fechaMax.slice(5)}`
                          : "Sin fechas"}
                      </span>
                    </button>

                    {abierta && (
                      <div className="grid gap-2 border-t border-line/70 p-2.5">
                        {grupo.tareas.map((t) => {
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
                              className="grid items-center gap-3 rounded-xl border border-line bg-canvas/60 px-3 py-2 md:grid-cols-[minmax(0,1.4fr)_140px_minmax(0,1.2fr)]"
                            >
                              <div className="min-w-0">
                                <span
                                  className={`block text-xs font-medium ${t.esTerminal ? "line-through text-faint" : "text-ink"}`}
                                >
                                  {t.title}
                                </span>
                                <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
                                  <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-muted">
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

                              <div className="relative h-6 rounded-lg border border-line bg-raised/50 overflow-hidden">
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
