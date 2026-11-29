"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Cpu, Receipt, ShieldCheck, Sparkles, Terminal, Workflow } from "lucide-react";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";
import { RUTA_REGISTRO } from "@/lib/landing/planes";

const AUTOMATIZACIONES = [
  {
    id: "guardrails",
    nombre: "Guardrails en vivo",
    etiqueta: "Seguridad y control",
    comoSeHace: "Reglas de entrada/salida que inspeccionan prompts y herramientas antes de ejecutarse (bloqueo de secretos .env, validación JSON Schema y confirmación humana en comandos destructivos).",
    aporteDevDrawer: "Impide que un cliente o agente genere arquitecturas con credenciales expuestas o tablas sin aislamiento RLS.",
    nodos: ["Prompt / Llamada", "Filtro Secretos + PII", "Validación Schema", "Ejecución Segura"],
  },
  {
    id: "mcp",
    nombre: "Servidores MCP",
    etiqueta: "Herramientas conectadas",
    comoSeHace: "Conecta GitHub, Postgres, S3, Obsidian y tu terminal bajo un único protocolo compartido entre Claude, Gemini, Codex y Atenea.",
    aporteDevDrawer: "DevDrawer lee tu esquema real de Postgres y tus repos vía MCP para transformar la maqueta en DevArchitecture real.",
    nodos: ["DevDrawer", "MCP Local (stdio)", "Git + Postgres", "DevArchitecture Vivo"],
  },
  {
    id: "rag",
    nombre: "RAG + Embeddings",
    etiqueta: "Memoria de proyecto",
    comoSeHace: "Indexa tus notas de Obsidian, PDFs y contratos en vectores locales (Ollama nomic-embed) o pgvector con búsqueda híbrida.",
    aporteDevDrawer: "Durante una llamada, DevDrawer recuerda decisiones técnicas de proyectos anteriores para no repetir errores.",
    nodos: ["Obsidian + PDFs", "Chunking + Embeddings", "Búsqueda Híbrida", "Contexto en DevDrawer"],
  },
  {
    id: "finetuning",
    nombre: "Fine-tuning (LoRA / QLoRA)",
    etiqueta: "Modelos especializados",
    comoSeHace: "Exporta ejemplos JSONL validados de tus tareas repetitivas y entrena adaptadores ligeros (Unsloth / nube) para respuestas rápidas y exactas.",
    aporteDevDrawer: "Entrena un clasificador propio para que DevDrawer detecte el stack y módulos exactos de tu agencia en milisegundos.",
    nodos: ["Dataset JSONL", "LoRA / QLoRA", "Evaluación Evals", "Modelo Especializado"],
  },
  {
    id: "evals",
    nombre: "Multi-agentes + Evals",
    etiqueta: "Calidad y observabilidad",
    comoSeHace: "Divide el trabajo en Arquitecto → Implementador → Revisor QA con pruebas doradas (Golden Dataset) y telemetría de tokens/costo.",
    aporteDevDrawer: "Cada diagrama aprobado en DevDrawer dispara fases verificables en PLAN.md midiendo precisión y costo real.",
    nodos: ["Arquitecto (Claude)", "Código (Gemini)", "QA (Codex)", "Evals + Merge"],
  },
];

export default function ProductoPage() {
  const [autoId, setAutoId] = useState("guardrails");
  const auto = AUTOMATIZACIONES.find((a) => a.id === autoId) || AUTOMATIZACIONES[0];

  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-16 devup-vista-enter">
        {/* Cabecera */}
        <section className="grid gap-4 max-w-4xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
            Plataforma & Zona Dev
          </span>
          <h1 className="text-4xl sm:text-5xl font-semibold text-white leading-tight">
            De la idea en llamada al sistema en <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl">producción.</span>
          </h1>
          <p className="text-base text-slate-300 leading-relaxed">
            Explora cómo se conectan <strong className="text-white">DevDrawer</strong>, <strong className="text-white">Zona Dev</strong> (automatizaciones IA reales) y <strong className="text-white">Ventas / Control de Clientes</strong> dentro de DevUP.
          </p>
        </section>

        {/* 1. DEVDRAWER -> DEVARCHITECTURE */}
        <section id="devdrawer" className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 grid place-items-center text-sky-300">
              <Workflow className="w-5 h-5" />
            </div>
            <div>
              <span className="font-mono text-[11px] uppercase text-sky-400">01 · Diseño y Arquitectura</span>
              <h2 className="text-2xl font-semibold text-white">DevDrawer → DevArchitecture</h2>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 devup-stagger">
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-5 grid gap-2 devup-card-hover">
              <span className="font-mono text-xs text-sky-300">Paso 1 · En llamada</span>
              <strong className="text-white">Captura viva de requerimientos</strong>
              <p className="text-xs text-slate-400 leading-relaxed">
                Mientras hablas por Meet, Discord o DevCall, DevDrawer extrae entidades, integraciones y preguntas críticas para no olvidar ningún detalle del cliente.
              </p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-5 grid gap-2 devup-card-hover">
              <span className="font-mono text-xs text-blue-300">Paso 2 · Maqueta interactiva</span>
              <strong className="text-white">Diagrama de nodos editable</strong>
              <p className="text-xs text-slate-400 leading-relaxed">
                Genera nodos por capas (Cliente, Lógica, Datos, Servicios) y guarda decisiones técnicas directo en tu Cerebro Markdown.
              </p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-5 grid gap-2 devup-card-hover">
              <span className="font-mono text-xs text-violet-300">Paso 3 · DevArchitecture real</span>
              <strong className="text-white">Mapa vivo conectado a código</strong>
              <p className="text-xs text-slate-400 leading-relaxed">
                Transforma la maqueta en la arquitectura real del proyecto: qué servicios se hablan, qué bases de datos están conectadas y qué tareas faltan en PLAN.md.
              </p>
            </div>
          </div>
        </section>

        {/* 2. ZONA DEV: AUTOMATIZACIONES Y CÓMO APORTAN EN DEVDRAWER */}
        <section id="zona-dev" className="grid gap-6">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="grid gap-2 max-w-3xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-blue-400">
                02 · Zona Dev · Ingeniería IA
              </span>
              <h2 className="text-3xl font-semibold text-white">
                Cómo se construyen las automatizaciones y cómo potencian a <span className="devup-serif text-sky-300 text-4xl">DevDrawer.</span>
              </h2>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {AUTOMATIZACIONES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAutoId(a.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition-colors ${
                    autoId === a.id
                      ? "bg-blue-500/20 border-sky-400 text-white"
                      : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {a.nombre}
                </button>
              ))}
            </div>
          </div>

          <div key={auto.id} className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6 devup-vista-enter">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Terminal className="w-5 h-5 text-sky-400" />
                <h3 className="text-xl font-semibold text-white">{auto.nombre}</h3>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-blue-500/15 text-sky-300 border border-sky-400/30">
                  {auto.etiqueta}
                </span>
              </div>
              <span className="font-mono text-xs text-emerald-300 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Incluye guías y plantillas en Desktop
              </span>
            </div>

            {/* Flujo visual de nodos de esta automatización */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 devup-stagger">
              {auto.nodos.map((n, idx) => (
                <div key={n} className="bg-[#080B12] border border-white/10 rounded-xl p-4 flex items-center gap-3 devup-card-hover">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-slate-950 font-mono text-xs font-bold grid place-items-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-medium text-white">{n}</span>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="bg-[#080B12] border border-white/10 rounded-xl p-5 grid gap-1.5">
                <span className="font-mono text-[11px] uppercase text-sky-400">Cómo se implementa en Zona Dev</span>
                <p className="text-sm text-slate-300 leading-relaxed">{auto.comoSeHace}</p>
              </div>
              <div className="bg-gradient-to-br from-blue-500/10 to-violet-500/10 border border-sky-400/25 rounded-xl p-5 grid gap-1.5">
                <span className="font-mono text-[11px] uppercase text-violet-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Cómo aporta directo en DevDrawer
                </span>
                <p className="text-sm text-white leading-relaxed">{auto.aporteDevDrawer}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. VENTAS Y CONTROL DE CLIENTES */}
        <section id="ventas" className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 grid place-items-center text-emerald-300">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <span className="font-mono text-[11px] uppercase text-emerald-400">03 · Operación Comercial</span>
              <h2 className="text-2xl font-semibold text-white">Ventas, Mensualidades y Control de Producción</h2>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 devup-stagger">
            {[
              {
                titulo: "Mensualidades vinculadas al proyecto",
                desc: "Registra pagos mensuales de tus clientes y consulta en segundos qué plataformas están al día y cuáles en mora.",
              },
              {
                titulo: "Interruptor de estado de plataforma",
                desc: "Si un cliente incumple el pago, inhabilita su servicio con confirmación segura y reactívalo apenas registre el pago.",
              },
              {
                titulo: "Alertas de consumo y costos cloud",
                desc: "Mide cuánto consume cada proyecto en producción y recibe avisos en Noticias si hay picos de RAM, CPU o consultas.",
              },
            ].map((item) => (
              <div key={item.titulo} className="bg-[#080B12] border border-white/10 rounded-xl p-5 grid gap-2 devup-card-hover">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <strong className="text-sm text-white">{item.titulo}</strong>
                <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 flex-wrap pt-2 border-t border-white/10">
            <span className="text-xs font-mono text-slate-400 inline-flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-400" /> Disponible desde Local Gratis y sincronizado en nube desde $3.99/mes
            </span>
            <div className="flex items-center gap-3">
              <Link href="/precios" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-slate-200 transition">
                Configurar plan y descargar <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link href={RUTA_REGISTRO} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-xs text-white hover:border-sky-400 transition">
                Crear cuenta
              </Link>
            </div>
          </div>
        </section>
      </main>

      <FooterPublico />
    </div>
  );
}
