"use client";

import { ArrowLeft, Code2, Download } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DevWorkspace } from "@/components/dev/DevWorkspace";
import { PanelGuardrailsWeb, PanelLaboratorioIAWeb, PanelTokensDiffWeb } from "@/components/dev/ZonaDevLaboratorio";
import { useWorkspaceActual } from "@/lib/workspace-context";
import { Rotulo } from "@/components/ui/Superficies";

export default function DevPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const workspace = useWorkspaceActual();
  const [tab, setTab] = useState<"editor" | "guardrails" | "tokens" | "laboratorio">("editor");

  return (
    <div className="min-h-[100svh]">
      <header className="filo-luz relative bg-surface/40">
        <div className="rejilla pointer-events-none absolute inset-0" aria-hidden />

        <div className="relative mx-auto max-w-6xl px-6 pb-6 pt-5">
          <Link
            href={`/app/w/${workspaceId}`}
            className="presionable inline-flex items-center gap-1.5 text-xs text-faint hover:text-muted"
          >
            <ArrowLeft size={13} />
            {workspace ? workspace.name : "Volver al espacio"}
          </Link>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-line-strong bg-raised text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]">
                <Code2 size={20} />
              </span>
              <div>
                <h1 className="text-xl font-semibold">Zona Dev</h1>
                <Rotulo className="mt-1 block">Editor, Guardrails y Laboratorio IA unificados con Desktop</Rotulo>
              </div>
            </div>

            <div className="inline-flex rounded-full border border-line bg-raised p-0.5 gap-0.5 text-xs">
              {(
                [
                  ["editor", "Editor & Consola"],
                  ["guardrails", "Guardrails"],
                  ["tokens", "Tokens y Diff"],
                  ["laboratorio", "Laboratorio IA"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`px-3.5 py-1 rounded-full cursor-pointer transition-colors ${
                    tab === id ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-7 space-y-5">
        {tab === "editor" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-xs">
              <span className="text-ink">
                Para ejecutar código en consola real con tus repositorios locales, Atenea (Ollama $0) y tus CLIs sin consumir recursos web, usa <strong>DevUp Desktop</strong>.
              </span>
              <Link
                href="/precios#descargas"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 font-semibold text-white hover:brightness-110 transition"
              >
                <Download size={13} /> Descargar Desktop (.exe / .dmg)
              </Link>
            </div>
            <DevWorkspace workspaceId={workspaceId} />
          </>
        )}

        {tab === "guardrails" && <PanelGuardrailsWeb />}
        {tab === "tokens" && <PanelTokensDiffWeb />}
        {tab === "laboratorio" && <PanelLaboratorioIAWeb />}
      </main>
    </div>
  );
}
