"use client";

import { useState } from "react";

type Categoria = "todas" | "ia" | "codigo" | "nube" | "conocimiento";

interface Herramienta {
  id: string;
  nombre: string;
  rol: string;
  cat: Exclude<Categoria, "todas">;
  color: string;
  sigla: string;
  svgPath?: string;
}

const HERRAMIENTAS: Herramienta[] = [
  // IA & Agentes
  { id: "claude", nombre: "Claude Code", rol: "Arquitectura y refactor", cat: "ia", color: "#E07A47", sigla: "Cl", svgPath: "M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" },
  { id: "gemini", nombre: "Gemini", rol: "Multimodal y gran contexto", cat: "ia", color: "#5F9DFF", sigla: "Ge", svgPath: "M12 2C12 8 16 12 22 12C16 12 12 16 12 22C12 16 8 12 2 12C8 12 12 8 12 2Z" },
  { id: "codex", nombre: "OpenAI / Codex", rol: "Revisión y generación", cat: "ia", color: "#3FCF8E", sigla: "Ox", svgPath: "M12 3a9 9 0 100 18 9 9 0 000-18zm0 4a5 5 0 110 10 5 5 0 010-10z" },
  { id: "ollama", nombre: "Ollama / Atenea", rol: "Inferencia local $0", cat: "ia", color: "#A78BFA", sigla: "Ol", svgPath: "M8 5a3 3 0 016 0v2h1a4 4 0 014 4v5a4 4 0 01-4 4H9a4 4 0 01-4-4v-5a4 4 0 014-4h-1V5z" },
  { id: "mcp", nombre: "MCP Protocol", rol: "Herramientas estandarizadas", cat: "ia", color: "#38BDF8", sigla: "MC", svgPath: "M4 12h4l3-7 3 14 3-7h3" },
  { id: "huggingface", nombre: "Hugging Face", rol: "Fine-tuning LoRA/QLoRA", cat: "ia", color: "#FACC15", sigla: "HF", svgPath: "M12 2a10 10 0 100 20 10 10 0 000-20zm-3 8h2v2H9v-2zm4 0h2v2h-2v-2zm-5 5c1.2 1.5 2.6 2 4 2s2.8-.5 4-2" },

  // IDEs & Código
  { id: "github", nombre: "GitHub", rol: "Repos, PRs y Actions", cat: "codigo", color: "#F8FAFC", sigla: "GH", svgPath: "M12 2a10 10 0 00-3.2 19.5c.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.2-3.4-1.2-.5-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 015 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0012 2z" },
  { id: "gitlab", nombre: "GitLab", rol: "CI/CD y repos privados", cat: "codigo", color: "#FC6D26", sigla: "GL", svgPath: "M12 21L3 11l2.5-8 2.8 6.5h7.4L18.5 3 21 11z" },
  { id: "vscode", nombre: "VS Code", rol: "Editor extensible", cat: "codigo", color: "#007ACC", sigla: "VS", svgPath: "M17 3l4 2v14l-4 2-9-7-4 3-2-1.5L6.5 12 2 8.5 4 7l4 3z" },
  { id: "cursor", nombre: "Cursor", rol: "Editor nativo IA", cat: "codigo", color: "#E2E8F0", sigla: "Cu", svgPath: "M5 3l14 9-6.5 1.8L9 20z" },
  { id: "antigravity", nombre: "Antigravity", rol: "Agente IDE integrado", cat: "codigo", color: "#38BDF8", sigla: "Ag", svgPath: "M12 3l8 16h-4.5l-3.5-7-3.5 7H4z" },
  { id: "typescript", nombre: "TypeScript", rol: "Contratos compartidos", cat: "codigo", color: "#3178C6", sigla: "TS" },
  { id: "nextjs", nombre: "Next.js", rol: "Frontend SSR / Edge", cat: "codigo", color: "#FFFFFF", sigla: "NX" },
  { id: "python", nombre: "Python", rol: "ML, RAG y Voz", cat: "codigo", color: "#F7CA3F", sigla: "Py" },

  // Nube & Datos
  { id: "postgres", nombre: "PostgreSQL", rol: "RLS multi-tenant + pgvector", cat: "nube", color: "#336791", sigla: "PG", svgPath: "M12 3c-4.5 0-8 1.6-8 3.5v11C4 19.4 7.5 21 12 21s8-1.6 8-3.5v-11C20 4.6 16.5 3 12 3zm0 2c3.5 0 6 .9 6 1.5S15.5 8 12 8 6 7.1 6 6.5 8.5 5 12 5z" },
  { id: "s3", nombre: "S3 Storage", rol: "Archivos SHA-256 sin dup.", cat: "nube", color: "#FF9900", sigla: "S3", svgPath: "M12 2L4 6.5v11L12 22l8-4.5v-11L12 2zm0 2.3L17.8 7.5 12 10.7 6.2 7.5 12 4.3z" },
  { id: "docker", nombre: "Docker", rol: "Contenedores locales/nube", cat: "nube", color: "#2496ED", sigla: "Dk", svgPath: "M3 13h18c0 4-3 7-8 7H8c-3 0-5-2.5-5-7zm3-4h3v3H6V9zm4 0h3v3h-3V9zm4 0h3v3h-3V9zm-4-4h3v3h-3V5z" },
  { id: "cloudflare", nombre: "Cloudflare", rol: "Workers Edge global", cat: "nube", color: "#F38020", sigla: "CF", svgPath: "M7 18h11a4 4 0 00.8-7.9A5.5 5.5 0 008.2 8.2 4 4 0 007 18z" },
  { id: "railway", nombre: "Railway", rol: "Servicios con App Sleeping", cat: "nube", color: "#C084FC", sigla: "Rw" },

  // Conocimiento
  { id: "obsidian", nombre: "Obsidian", rol: "Bóvedas PKM + wikilinks", cat: "conocimiento", color: "#8B5CF6", sigla: "Ob", svgPath: "M12 2l7 6-3 14-8-3-3-10z" },
  { id: "drawio", nombre: "Draw.io / Mermaid", rol: "Importación de grafos", cat: "conocimiento", color: "#F08705", sigla: "Dr" },
];

export function EcosistemaLogos() {
  const [cat, setCat] = useState<Categoria>("todas");

  const filtradas = cat === "todas" ? HERRAMIENTAS : HERRAMIENTAS.filter((h) => h.cat === cat);

  return (
    <div className="grid gap-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div className="grid gap-2 max-w-2xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
            02 · Ecosistema real del desarrollador
          </span>
          <h2 className="text-3xl sm:text-4xl font-semibold text-white">
            Un núcleo local, todas tus <span className="devup-serif text-sky-300 text-4xl sm:text-5xl">herramientas.</span>
          </h2>
          <p className="text-sm text-slate-400">
            Conecta los editores, modelos de IA, bases de datos y nubes que ya usas todos los días sin cambiar tu stack.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              ["todas", `Todas (${HERRAMIENTAS.length})`],
              ["ia", "IA & Agentes"],
              ["codigo", "IDEs & Código"],
              ["nube", "Nube & Datos"],
              ["conocimiento", "Conocimiento"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCat(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition-colors ${
                cat === id
                  ? "bg-blue-500/20 border-sky-400 text-white"
                  : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div key={cat} className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 devup-stagger">
        {filtradas.map((h) => (
          <div
            key={h.id}
            className="devup-bento devup-card-hover rounded-xl p-3.5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="w-9 h-9 rounded-lg grid place-items-center border border-white/10 shrink-0"
                style={{ backgroundColor: `${h.color}1A`, color: h.color }}
              >
                {h.svgPath ? (
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
                    <path d={h.svgPath} />
                  </svg>
                ) : (
                  <span className="font-mono text-xs font-bold">{h.sigla}</span>
                )}
              </div>
              <span className="w-2 h-2 rounded-full opacity-75" style={{ background: h.color }} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{h.nombre}</div>
              <div className="font-mono text-[10px] text-slate-400 truncate">{h.rol}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
