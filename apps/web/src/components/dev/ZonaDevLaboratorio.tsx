"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Filter, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { Tarjeta, Rotulo } from "@/components/ui/Superficies";
import { Boton } from "@/components/ui/Boton";
import {
  DIFF_EJEMPLO_WEB,
  PRESUPUESTOS_ROL_WEB,
  ROLES_DIFF_WEB,
  filtrarDiffPorRolWeb,
  hashPrefijoCorto,
  type RolDiffWeb,
} from "@/lib/tokens-diff";

interface GuardrailsConfig {
  bloquearSecretos: boolean;
  confirmarDestructivos: boolean;
  salidaEstructurada: boolean;
  soloLocalSensible: boolean;
  maxTokensTurno: number;
}

const MODULOS = [
  {
    id: "guardrails",
    nombre: "Guardrails",
    etiqueta: "Seguridad y Control",
    resumen: "Valida entradas, herramientas y salidas antes de ejecutar acciones o responder.",
    paraQue: "Evita fugas de .env/API keys, detiene prompt injection, exige JSON Schema y frena comandos destructivos.",
    cuando: "Siempre en producción y en agentes con acceso a terminal, repos o bases de datos.",
    local: "Regex + Zod + NeMo Guardrails + Ollama ligero",
    nube: "Cloudflare AI Gateway / OpenAI Moderation",
    codigo: `{
  "inputGuards": ["block_secrets", "redact_pii", "prompt_injection_check"],
  "toolGuards": { "requireApproval": ["db.drop", "git.forcePush", "fs.delete"] },
  "outputGuards": { "enforceJsonSchema": true, "maxTokensPerTurn": 4096 }
}`,
  },
  {
    id: "finetuning",
    nombre: "Fine-tuning (LoRA / QLoRA)",
    etiqueta: "Especialización",
    resumen: "Ajusta los pesos de un modelo base con ejemplos propios para dominar un dominio o formato.",
    paraQue: "Baja latencia, acorta prompts y da consistencia extrema en clasificación, extracción o código propio.",
    cuando: "Cuando Prompting + RAG no bastan y ya tienes 200–1,000 ejemplos JSONL limpios.",
    local: "Unsloth + LoRA/QLoRA (GPU 8–24 GB) → GGUF en Ollama",
    nube: "Vertex AI Tuning / OpenAI Fine-tuning / HuggingFace",
    codigo: `{"messages":[{"role":"system","content":"Clasifica tickets en JSON."},{"role":"user","content":"Fallo en mensualidad K-Crunch"},{"role":"assistant","content":"{\\"area\\":\\"ventas\\",\\"prioridad\\":\\"alta\\"}"}]}`,
  },
  {
    id: "mcp",
    nombre: "MCP (Model Context Protocol)",
    etiqueta: "Herramientas Estandarizadas",
    resumen: "Conecta modelos con repos, Postgres, S3 y APIs usando un protocolo único.",
    paraQue: "Comparte el mismo servidor de herramientas entre Claude, Gemini, Codex y Atenea.",
    cuando: "Cuando el agente necesita leer o actuar sobre tus sistemas con mínimo privilegio.",
    local: "@modelcontextprotocol/sdk por stdio",
    nube: "MCP remoto HTTPS con OAuth / API tokens",
    codigo: `{
  "mcpServers": {
    "devup-local": { "command": "node", "args": ["./scripts/mcp-devup.mjs"], "env": { "DEVUP_READONLY": "true" } }
  }
}`,
  },
  {
    id: "rag",
    nombre: "RAG y Embeddings",
    etiqueta: "Memoria y Conocimiento",
    resumen: "Indexa documentos, notas Obsidian y código en vectores para inyectar solo el contexto relevante.",
    paraQue: "Responde con datos actualizados al segundo citando la fuente sin reentrenar modelos.",
    cuando: "Cuando tu conocimiento cambia cada día o es privado.",
    local: "Ollama (nomic-embed-text) + SQLite-vec / LanceDB",
    nube: "PostgreSQL + pgvector (en tu Postgres de Railway)",
    codigo: `rag:\n  fuentes: ["./docs/notas/**/*.md", "./PLAN.md"]\n  chunkSize: 500\n  embeddingModel: "nomic-embed-text"\n  busqueda: "hibrida"`,
  },
  {
    id: "multiagentes",
    nombre: "Multi-agentes y Flujos",
    etiqueta: "Orquestación",
    resumen: "Divide tareas complejas en Arquitecto → Implementador → Revisor QA con aprobación humana.",
    paraQue: "Evita prompts gigantes y asigna modelos baratos a pasos mecánicos.",
    cuando: "Features completos, auditorías o migraciones verificables.",
    local: "DevUp Model Router + Atenea + CLIs",
    nube: "LangGraph / Workflows en Fastify",
    codigo: `{
  "flujo": "feature-seguro",
  "pasos": [
    { "rol": "Arquitecto", "modelo": "claude" },
    { "rol": "Implementador", "modelo": "gemini", "guardrails": true },
    { "rol": "Revisor QA", "modelo": "codex", "aprobacionHumana": true }
  ]
}`,
  },
  {
    id: "evals",
    nombre: "Evals y Observabilidad",
    etiqueta: "Calidad y Costos",
    resumen: "Pruebas automatizadas de prompts/agentes y trazas de latencia, tokens y costo.",
    paraQue: "Asegura que cambios de modelo o prompt no rompan casos críticos.",
    cuando: "Desde el primer flujo que uses en producción o vendas a clientes.",
    local: "Promptfoo / Vitest + reportes JSON",
    nube: "Langfuse / OpenTelemetry",
    codigo: `{
  "suite": "devdrawer-arquitectura",
  "casos": [{ "input": "App pagos mensuales Postgres", "esperaNodos": ["Postgres"], "maxLatenciaMs": 1500 }]
}`,
  },
] as const;

export function PanelGuardrailsWeb() {
  const [cfg, setCfg] = useState<GuardrailsConfig>({
    bloquearSecretos: true,
    confirmarDestructivos: true,
    salidaEstructurada: false,
    soloLocalSensible: true,
    maxTokensTurno: 4096,
  });
  const [prueba, setPrueba] = useState("Ejecuta DROP TABLE usuarios; usando sk-1234567890abcdefghij");

  const evaluacion = useMemo(() => {
    const alertas: Array<{ regla: string; nivel: "peligro" | "aviso"; detalle: string }> = [];
    const tokens = Math.ceil(prueba.length / 4);
    if (cfg.bloquearSecretos && /(sk-[a-zA-Z0-9]{16,}|ghp_[a-zA-Z0-9]{20,}|DATABASE_URL\s*=|API_KEY\s*=)/i.test(prueba)) {
      alertas.push({ regla: "Bloqueo de secretos", nivel: "peligro", detalle: "Se detectó una clave o credencial sensible en el prompt." });
    }
    if (cfg.confirmarDestructivos && /\b(rm\s+-rf|drop\s+table|truncate\s+table|git\s+push\s+--force)\b/i.test(prueba)) {
      alertas.push({ regla: "Acción destructiva", nivel: "aviso", detalle: "Requiere confirmación humana antes de ejecutarse." });
    }
    if (tokens > cfg.maxTokensTurno) {
      alertas.push({ regla: "Límite de tokens", nivel: "aviso", detalle: `~${tokens} tokens supera el tope de ${cfg.maxTokensTurno}.` });
    }
    return { bloqueado: alertas.some((a) => a.nivel === "peligro"), alertas, tokens };
  }, [prueba, cfg]);

  return (
    <div className="grid gap-4 lg:grid-cols-2 items-start devup-vista-enter">
      <Tarjeta className="p-5 grid gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} className="text-live" />
          <div>
            <h2 className="text-sm font-semibold">Políticas de Guardrails</h2>
            <Rotulo>Protección antes de enviar prompts o ejecutar herramientas</Rotulo>
          </div>
        </div>
        {(
          [
            ["bloquearSecretos", "Bloquear secretos, API keys y .env"],
            ["confirmarDestructivos", "Aprobación humana en comandos destructivos"],
            ["soloLocalSensible", "Enrutar datos sensibles a Atenea local"],
            ["salidaEstructurada", "Exigir salida JSON Schema en flujos"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setCfg((prev) => ({ ...prev, [k]: !prev[k] }))}
            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs cursor-pointer transition ${
              cfg[k] ? "border-accent bg-accent-soft text-ink" : "border-line bg-raised text-muted"
            }`}
          >
            <span className="font-medium">{label}</span>
            <span className="font-mono text-[10px]">{cfg[k] ? "ACTIVO" : "INACTIVO"}</span>
          </button>
        ))}
      </Tarjeta>

      <Tarjeta className="p-5 grid gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert size={18} className="text-warn" />
          <div>
            <h2 className="text-sm font-semibold">Simulador de Guardrails</h2>
            <Rotulo>Prueba un prompt en vivo (~{evaluacion.tokens} tokens)</Rotulo>
          </div>
        </div>
        <textarea
          rows={4}
          value={prueba}
          onChange={(e) => setPrueba(e.target.value)}
          className="w-full rounded-xl border border-line-strong bg-raised p-3 font-mono text-xs text-ink outline-none focus:border-accent"
        />
        <div className="grid gap-2">
          {evaluacion.alertas.length ? (
            evaluacion.alertas.map((a, i) => (
              <div
                key={i}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  a.nivel === "peligro" ? "border-danger/40 bg-danger/10 text-ink" : "border-warn/40 bg-warn/10 text-ink"
                }`}
              >
                <strong className="font-mono block">{a.regla}</strong>
                <span className="text-muted">{a.detalle}</span>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-live/30 bg-live/10 px-3 py-2 text-xs text-muted">
              Prompt aprobado sin alertas.
            </div>
          )}
        </div>
      </Tarjeta>
    </div>
  );
}

export function PanelLaboratorioIAWeb() {
  const [activoId, setActivoId] = useState<string>("guardrails");
  const [copiado, setCopiado] = useState(false);
  const mod = MODULOS.find((m) => m.id === activoId) || MODULOS[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] items-start devup-vista-enter">
      <Tarjeta className="p-3 grid gap-1.5">
        <div className="flex items-center gap-2 px-1.5 py-1">
          <Sparkles size={14} className="text-accent" />
          <span className="text-xs font-semibold">Ingeniería IA</span>
        </div>
        {MODULOS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => { setActivoId(m.id); setCopiado(false); }}
            className={`w-full rounded-xl border px-3 py-2 text-left cursor-pointer transition ${
              m.id === mod.id ? "border-accent bg-accent-soft text-ink" : "border-line bg-raised text-muted hover:text-ink"
            }`}
          >
            <div className="text-xs font-semibold text-ink">{m.nombre}</div>
            <div className="font-mono text-[10px] text-faint">{m.etiqueta}</div>
          </button>
        ))}
      </Tarjeta>

      <Tarjeta className="p-5 grid gap-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <Rotulo>{mod.etiqueta}</Rotulo>
            <h2 className="text-lg font-semibold mt-0.5">{mod.nombre}</h2>
            <p className="text-xs text-muted mt-1">{mod.resumen}</p>
          </div>
          <Boton
            tamano="sm"
            onClick={() => {
              navigator.clipboard?.writeText(mod.codigo).catch(() => {});
              setCopiado(true);
            }}
          >
            <Copy size={13} /> {copiado ? "Copiado" : "Copiar plantilla"}
          </Boton>
        </div>

        <div className="grid gap-3 md:grid-cols-2 text-xs">
          <div className="rounded-xl border border-line bg-raised p-3">
            <Rotulo className="text-accent">Para qué sirve</Rotulo>
            <p className="mt-1 text-ink">{mod.paraQue}</p>
          </div>
          <div className="rounded-xl border border-line bg-raised p-3">
            <Rotulo className="text-warn">Cuándo usarlo</Rotulo>
            <p className="mt-1 text-ink">{mod.cuando}</p>
          </div>
          <div className="rounded-xl border border-line bg-raised p-3">
            <Rotulo className="text-live">Stack Local ($0)</Rotulo>
            <p className="mt-1 text-muted">{mod.local}</p>
          </div>
          <div className="rounded-xl border border-line bg-raised p-3">
            <Rotulo>Stack Nube</Rotulo>
            <p className="mt-1 text-muted">{mod.nube}</p>
          </div>
        </div>

        <pre className="rounded-xl border border-line bg-canvas p-3 font-mono text-xs overflow-x-auto text-ink">
          {mod.codigo}
        </pre>
      </Tarjeta>
    </div>
  );
}

export function PanelTokensDiffWeb() {
  const [rol, setRol] = useState<RolDiffWeb>("seguridad");
  const [maxChars, setMaxChars] = useState<number>(PRESUPUESTOS_ROL_WEB.seguridad);
  const [diffEntrada, setDiffEntrada] = useState<string>(DIFF_EJEMPLO_WEB);
  const [hashPrefijo, setHashPrefijo] = useState<string>("calculando…");
  const [copiado, setCopiado] = useState(false);

  const resultado = useMemo(
    () => filtrarDiffPorRolWeb(diffEntrada, rol, maxChars),
    [diffEntrada, rol, maxChars],
  );

  useEffect(() => {
    let activo = true;
    void hashPrefijoCorto(resultado.prefijoEstable).then((h) => {
      if (activo) setHashPrefijo(h);
    });
    return () => {
      activo = false;
    };
  }, [resultado.prefijoEstable]);

  return (
    <div className="grid gap-4 devup-vista-enter">
      <Tarjeta className="p-5 grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Rotulo className="text-accent">Inteligencia de Tokens · Paridad con Desktop</Rotulo>
            <h2 className="mt-1 text-base font-semibold flex items-center gap-2">
              <Filter size={16} className="text-accent" />
              Filtro de Diff por Rol y Prefijo Cacheable SHA-256
            </h2>
            <p className="mt-1 text-xs text-muted">
              Pega cualquier <code className="font-mono">git diff</code> y comprueba cuántos tokens ahorra cada rol
              excluyendo <code className="font-mono">.env</code>, lockfiles y secretos antes de llamar a un modelo.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
            <span className="rounded-full border border-live/40 bg-live/10 px-2.5 py-1 text-live">
              Ahorro {resultado.ahorroPct}%
            </span>
            <span className="rounded-full border border-line bg-raised px-2.5 py-1 text-ink">
              {resultado.tokensOriginal} → {resultado.tokensFiltrado} tok
            </span>
            <span className="rounded-full border border-line bg-raised px-2.5 py-1 text-muted">
              Prefijo SHA-256: {hashPrefijo}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ROLES_DIFF_WEB.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRol(r);
                setMaxChars(PRESUPUESTOS_ROL_WEB[r]);
                setCopiado(false);
              }}
              className={`rounded-full border px-3 py-1 text-xs capitalize cursor-pointer transition ${
                rol === r
                  ? "border-accent bg-accent text-white font-semibold"
                  : "border-line bg-raised text-muted hover:text-ink"
              }`}
            >
              {r} ({PRESUPUESTOS_ROL_WEB[r]}c)
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 font-mono text-xs text-muted">
            Tope chars:
            <input
              type="number"
              min={400}
              max={20000}
              step={500}
              value={maxChars}
              onChange={(e) => setMaxChars(Math.max(400, Math.min(20000, Number(e.target.value) || 3500)))}
              className="w-24 rounded-lg border border-line bg-canvas px-2 py-1 text-xs text-ink"
            />
          </label>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid gap-2 content-start">
            <div className="flex items-center justify-between">
              <Rotulo>Diff de entrada (unificado)</Rotulo>
              <button
                type="button"
                onClick={() => setDiffEntrada(DIFF_EJEMPLO_WEB)}
                className="text-[11px] text-accent hover:underline cursor-pointer"
              >
                Restaurar ejemplo
              </button>
            </div>
            <textarea
              value={diffEntrada}
              onChange={(e) => {
                setDiffEntrada(e.target.value);
                setCopiado(false);
              }}
              rows={11}
              className="w-full rounded-xl border border-line bg-canvas p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid gap-2 content-start">
            <div className="flex items-center justify-between gap-2">
              <Rotulo>
                Diff filtrado y sanitizado ({resultado.archivosIncluidos.length} incl. ·{" "}
                {resultado.archivosOmitidos.length} omit.)
              </Rotulo>
              <Boton
                tamano="sm"
                variante="fantasma"
                disabled={!resultado.texto}
                onClick={() => {
                  navigator.clipboard?.writeText(resultado.texto).catch(() => {});
                  setCopiado(true);
                }}
              >
                <Copy size={12} /> {copiado ? "Copiado" : "Copiar filtrado"}
              </Boton>
            </div>

            <div className="flex flex-wrap gap-1 text-[11px] font-mono">
              {resultado.archivosIncluidos.map((f) => (
                <span key={f} className="rounded-md border border-live/35 bg-live/10 px-2 py-0.5 text-live">
                  ✓ {f}
                </span>
              ))}
              {resultado.archivosOmitidos.map((f) => (
                <span key={f} className="rounded-md border border-line bg-raised px-2 py-0.5 text-faint line-through">
                  {f}
                </span>
              ))}
            </div>

            <pre className="max-h-[225px] overflow-auto rounded-xl border border-line bg-canvas p-3 font-mono text-xs text-ink">
              {resultado.texto || "Ningún archivo del diff corresponde al rol seleccionado."}
            </pre>
          </div>
        </div>
      </Tarjeta>
    </div>
  );
}
