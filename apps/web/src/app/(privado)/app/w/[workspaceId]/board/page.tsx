"use client";

import { Download, Loader2, Upload, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TaskBoard } from "@/components/tasks/TaskBoard";
import { Boton, BotonIcono } from "@/components/ui/Boton";
import { type Workspace, api } from "@/lib/api";
import { invalidar } from "@/lib/datos";

type RespuestaSyncPlan = {
  creadasEnNube: number;
  cerradasEnNube: number;
  porTacharEnLocal: string[];
  nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; columna: string }>;
};

export default function BoardPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [sincronizandoPlan, setSincronizandoPlan] = useState(false);
  const [avisoPlan, setAvisoPlan] = useState<string | null>(null);
  const inputPlanRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void api
      .get<{ workspace: Workspace }>(`/workspaces/${workspaceId}`)
      .then(({ workspace }) => setWorkspace(workspace))
      .catch(() => setWorkspace(null));
  }, [workspaceId]);

  async function exportarPlanMd() {
    setSincronizandoPlan(true);
    setAvisoPlan(null);
    try {
      const res = await api.get<{ markdown: string; total: number; hechas: number; pendientes: number }>(
        `/workspaces/${workspaceId}/plan/export`,
      );
      const blob = new Blob([res.markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "PLAN.md";
      a.click();
      URL.revokeObjectURL(url);
      setAvisoPlan(`Exportado PLAN.md (${res.total} tarea(s): ${res.hechas} hecha(s), ${res.pendientes} pendiente(s)).`);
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
      const res = await api.post<RespuestaSyncPlan>(`/workspaces/${workspaceId}/plan/sync`, { markdown });
      invalidar(`/workspaces/${workspaceId}/board`);
      const partes = [
        `${res.creadasEnNube} creada(s)`,
        `${res.cerradasEnNube} cerrada(s)`,
      ];
      if (res.porTacharEnLocal.length > 0) {
        partes.push(`${res.porTacharEnLocal.length} ya completada(s) en nube`);
      }
      setAvisoPlan(`PLAN.md sincronizado: ${partes.join(" · ")}.`);
    } catch (err) {
      setAvisoPlan(err instanceof Error ? err.message : "No se pudo sincronizar el archivo PLAN.md.");
    } finally {
      setSincronizandoPlan(false);
    }
  }

  if (!workspace) {
    return (
      <div className="alto-util-fijo grid place-items-center">
        <Loader2 className="animate-spin text-faint" size={20} />
      </div>
    );
  }

  return (
    <div className="px-8 py-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Tablero</h1>
          <p className="mt-1 text-xs text-faint">
            {workspace.visibility === "personal"
              ? "Este workspace es personal: nadie más de la organización ve estas tareas."
              : `Qué está haciendo el equipo en ${workspace.name}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {avisoPlan && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/30 px-3 py-2 text-xs text-ink">
          <span>{avisoPlan}</span>
          <BotonIcono etiqueta="Cerrar aviso" className="size-6" onClick={() => setAvisoPlan(null)}>
            <X size={12} />
          </BotonIcono>
        </div>
      )}

      <TaskBoard workspaceId={workspaceId} organizationId={workspace.organizationId} />
    </div>
  );
}
