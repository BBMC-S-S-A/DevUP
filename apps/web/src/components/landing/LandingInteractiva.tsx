"use client";

import { useMemo, useState } from "react";
import { Cpu, GitBranch, ShieldCheck, Sparkles, TrendingDown } from "lucide-react";
import { NumeroAnimado } from "@/components/ui/NumeroAnimado";

interface NodoHero {
  id: string;
  titulo: string;
  badge: string;
  latencia: string;
  tokens: string;
  detalle: string;
  color: string;
}

const NODOS_HERO: NodoHero[] = [
  {
    id: "devdrawer",
    titulo: "Llamada / DevDrawer",
    badge: "trigger",
    latencia: "18 ms",
    tokens: "420 tok",
    detalle: "Captura requerimientos en vivo, plantea las preguntas clave y dibuja la arquitectura base antes de escribir una sola línea.",
    color: "#38BDF8",
  },
  {
    id: "plan",
    titulo: "PLAN.md ↔ Tablero",
    badge: "sync",
    latencia: "12 ms",
    tokens: "3.9k tok",
    detalle: "Reemplaza lecturas repetitivas de 56k+ tokens por un contexto estructurado vivo conectado a tus commits y tablero.",
    color: "#3B82F6",
  },
  {
    id: "router",
    titulo: "Model Router + Guardrails",
    badge: "branch",
    latencia: "44 ms",
    tokens: "-80% nube",
    detalle: "Bloquea secretos .env, delega tareas mecánicas a Atenea/Ollama ($0) y reserva Claude/Gemini/Codex solo donde aportan valor.",
    color: "#8B5CF6",
  },
  {
    id: "aprobacion",
    titulo: "Aprobación humana",
    badge: "guardrail",
    latencia: "0 riesgo",
    tokens: "0 tok",
    detalle: "Ningún comando destructivo o despliegue a producción avanza sin tu confirmación explícita.",
    color: "#34D399",
  },
  {
    id: "clientes",
    titulo: "DevVerse & Clientes",
    badge: "cloud",
    latencia: "29 ms",
    tokens: "SHA-256 S3",
    detalle: "Colaboración visual en DevVerse, archivos sin duplicidad y control de mensualidades + consumo cloud por cliente.",
    color: "#A78BFA",
  },
];

export function GrafoNodosHero() {
  const [activoId, setActivoId] = useState<string>("router");
  const activo = useMemo(() => NODOS_HERO.find((n) => n.id === activoId) || NODOS_HERO[2], [activoId]);

  return (
    <div className="devup-bento rounded-2xl p-4 sm:p-6 grid gap-4 relative overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/10 pb-3">
        <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>devup-pipeline · 5 nodos interactivos</span>
        </div>
        <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-blue-500/15 text-sky-300 border border-sky-400/30">
          haz clic en cualquier nodo
        </span>
      </div>

      <div className="relative bg-[#07090E] border border-white/10 rounded-xl p-3 sm:p-4 overflow-hidden">
        <svg viewBox="0 0 600 265" className="w-full h-[230px] sm:h-[260px] block">
          <defs>
            <linearGradient id="gradLineaHero" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>

          <path d="M 160 54 C 195 54, 195 54, 226 54" fill="none" stroke="url(#gradLineaHero)" strokeWidth="2.5" className="devup-flujo-linea" />
          <path d="M 300 84 C 300 100, 300 100, 300 112" fill="none" stroke="url(#gradLineaHero)" strokeWidth="2.5" className="devup-flujo-linea" />
          <path d="M 210 144 C 150 144, 150 198, 175 198" fill="none" stroke="#34D399" strokeWidth="2.2" className="devup-flujo-linea" />
          <path d="M 390 144 C 450 144, 450 198, 425 198" fill="none" stroke="#A78BFA" strokeWidth="2.2" className="devup-flujo-linea" />

          <text x="92" y="166" fill="#34D399" fontSize="10" fontFamily="monospace">guardrail ok</text>
          <text x="444" y="166" fill="#A78BFA" fontSize="10" fontFamily="monospace">sync nube</text>

          <g onClick={() => setActivoId("devdrawer")} className="cursor-pointer">
            <rect
              x="14" y="22" width="146" height="62" rx="12"
              fill={activoId === "devdrawer" ? "rgba(56,189,248,0.18)" : "#11141E"}
              stroke={activoId === "devdrawer" ? "#38BDF8" : "rgba(148,163,184,0.28)"}
              strokeWidth={activoId === "devdrawer" ? 2 : 1}
            />
            <text x="28" y="46" fill="#F8FAFC" fontSize="12" fontWeight="600">DevDrawer</text>
            <text x="28" y="65" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">llamada → mapa</text>
          </g>

          <g onClick={() => setActivoId("plan")} className="cursor-pointer">
            <rect
              x="226" y="22" width="148" height="62" rx="12"
              fill={activoId === "plan" ? "rgba(59,130,246,0.20)" : "#11141E"}
              stroke={activoId === "plan" ? "#3B82F6" : "rgba(148,163,184,0.28)"}
              strokeWidth={activoId === "plan" ? 2 : 1}
            />
            <text x="240" y="46" fill="#F8FAFC" fontSize="12" fontWeight="600">PLAN ↔ Tablero</text>
            <text x="240" y="65" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">3.9k tok contexto</text>
          </g>

          <g onClick={() => setActivoId("router")} className="cursor-pointer">
            <rect
              x="210" y="112" width="180" height="64" rx="12"
              fill={activoId === "router" ? "rgba(139,92,246,0.22)" : "#11141E"}
              stroke={activoId === "router" ? "#8B5CF6" : "rgba(148,163,184,0.28)"}
              strokeWidth={activoId === "router" ? 2 : 1}
            />
            <text x="224" y="136" fill="#F8FAFC" fontSize="12" fontWeight="600">Router + Guardrails</text>
            <text x="224" y="156" fill="#C4B5FD" fontSize="9.5" fontFamily="monospace">Atenea ($0) + CLIs</text>
          </g>

          <g onClick={() => setActivoId("aprobacion")} className="cursor-pointer">
            <rect
              x="18" y="182" width="166" height="62" rx="12"
              fill={activoId === "aprobacion" ? "rgba(52,211,153,0.18)" : "#11141E"}
              stroke={activoId === "aprobacion" ? "#34D399" : "rgba(148,163,184,0.28)"}
              strokeWidth={activoId === "aprobacion" ? 2 : 1}
            />
            <text x="32" y="206" fill="#F8FAFC" fontSize="12" fontWeight="600">Aprobación humana</text>
            <text x="32" y="226" fill="#6EE7B7" fontSize="9.5" fontFamily="monospace">merge / deploy seguro</text>
          </g>

          <g onClick={() => setActivoId("clientes")} className="cursor-pointer">
            <rect
              x="416" y="182" width="168" height="62" rx="12"
              fill={activoId === "clientes" ? "rgba(167,139,250,0.20)" : "#11141E"}
              stroke={activoId === "clientes" ? "#A78BFA" : "rgba(148,163,184,0.28)"}
              strokeWidth={activoId === "clientes" ? 2 : 1}
            />
            <text x="430" y="206" fill="#F8FAFC" fontSize="12" fontWeight="600">DevVerse & Clientes</text>
            <text x="430" y="226" fill="#DDD6FE" fontSize="9.5" fontFamily="monospace">oficina + S3 SHA-256</text>
          </g>
        </svg>
      </div>

      <div className="bg-[#0B0E16] border border-white/10 rounded-xl p-4 grid gap-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: activo.color }} />
            <strong className="text-sm text-white">{activo.titulo}</strong>
            <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
              {activo.badge}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <span>{activo.latencia}</span>
            <span>·</span>
            <span className="text-sky-300">{activo.tokens}</span>
          </div>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{activo.detalle}</p>
      </div>
    </div>
  );
}

interface FlujoTokenizacion {
  id: string;
  nombre: string;
  resumen: string;
  sinDevUpTok: string;
  conDevUpTok: string;
  ahorroPct: number;
  costoSin: string;
  costoCon: string;
  tiempoAhorrado: string;
  pasos: Array<{ paso: string; donde: string; efecto: string }>;
}

const FLUJOS_TOKEN: FlujoTokenizacion[] = [
  {
    id: "sprint",
    nombre: "Sprint completo (100 tareas)",
    resumen: "Medición real sobre 24 archivos fuente de nuestro repositorio usando PLAN.md + tipos compartidos + Model Router (política balanced).",
    sinDevUpTok: "1,920,000 tok",
    conDevUpTok: "388,400 tok nube",
    ahorroPct: 80,
    costoSin: "$11.52 USD",
    costoCon: "$1.18 USD",
    tiempoAhorrado: "~6.5 horas / sprint",
    pasos: [
      { paso: "1. Contexto vivo", donde: "PLAN.md + Cerebro", efecto: "Reduce 56,834 → 3,955 tokens (-93%) por petición." },
      { paso: "2. Clasificación local", donde: "Atenea (Ollama · $0)", efecto: "Absorbe 20% de consultas repetitivas sin tocar cuotas." },
      { paso: "3. Reparto inteligente", donde: "Model Router", efecto: "40% modelo eficiente, 15% código, 25% arquitectura." },
      { paso: "4. Protección", donde: "Guardrails activos", efecto: "Evita reintentos rotos y fugas de secretos .env." },
    ],
  },
  {
    id: "devdrawer",
    nombre: "Llamada → DevDrawer → Código",
    resumen: "De una reunión con cliente a arquitectura aprobada y tareas ejecutables sin repetir prompts largos.",
    sinDevUpTok: "480,000 tok",
    conDevUpTok: "84,000 tok nube",
    ahorroPct: 82,
    costoSin: "$2.88 USD",
    costoCon: "$0.34 USD",
    tiempoAhorrado: "~3.2 horas / proyecto",
    pasos: [
      { paso: "1. Captura en llamada", donde: "DevDrawer local", efecto: "Extrae nodos y preguntas clave en tiempo real." },
      { paso: "2. Mapa estructurado", donde: "DevArchitecture JSON", efecto: "Contrato compacto en vez de pegar 15 páginas de notas." },
      { paso: "3. Plan automático", donde: "PLAN.md sincronizado", efecto: "Cada agente recibe solo su fase, no todo el repo." },
      { paso: "4. Validación QA", donde: "Evals + Guardrails", efecto: "Verifica formato JSON y pruebas antes de fusionar." },
    ],
  },
  {
    id: "multicliente",
    nombre: "Estudio multi-cliente mensual",
    resumen: "Operando 4 proyectos de clientes simultáneos con archivos S3 deduplicados y alertas de consumo.",
    sinDevUpTok: "4,800,000 tok",
    conDevUpTok: "960,000 tok nube",
    ahorroPct: 80,
    costoSin: "$28.80 USD",
    costoCon: "$3.40 USD",
    tiempoAhorrado: "~14 horas / mes",
    pasos: [
      { paso: "1. Aislamiento por cliente", donde: "Orbe por proyecto", efecto: "Nunca mezcla contexto de un cliente con otro." },
      { paso: "2. Archivos únicos", donde: "S3 SHA-256", efecto: "Cero duplicidad de PDFs, capturas o audios." },
      { paso: "3. Alertas de costo", donde: "Noticias de rendimiento", efecto: "Detecta picos de consumo antes de la factura." },
      { paso: "4. Control comercial", donde: "Ventas y mensualidades", efecto: "Vincula pagos del cliente con estado de su plataforma." },
    ],
  },
];

export function InteligenciaTokenizacion() {
  const [flujoId, setFlujoId] = useState<string>("sprint");
  const flujo = FLUJOS_TOKEN.find((f) => f.id === flujoId) || FLUJOS_TOKEN[0];

  return (
    <div className="grid gap-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div className="grid gap-2 max-w-3xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
            01 · Inteligencia de Tokenización (estudio real verificable)
          </span>
          <h2 className="text-3xl sm:text-4xl font-semibold text-white">
            Flujos más extensos con hasta <span className="devup-serif devup-grad-texto text-4xl sm:text-5xl">80% menos tokens</span> en nube.
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Basado en mediciones reales sobre nuestro propio desarrollo (<code className="text-sky-300">node scripts/benchmark-tokens.mjs</code>): descubre cuánto ahorra tu cuenta en dinero, cuota y horas de trabajo según tu flujo.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {FLUJOS_TOKEN.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFlujoId(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition-colors ${
                flujoId === f.id
                  ? "bg-blue-500/20 border-sky-400 text-white"
                  : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {f.nombre}
            </button>
          ))}
        </div>
      </div>

      <div key={flujo.id} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-stretch devup-vista-enter">
        {/* Métricas comparativas animadas */}
        <div className="devup-bento rounded-2xl p-6 grid gap-5 content-between">
          <div className="grid gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300">
              <TrendingDown className="w-4 h-4" /> Ahorro directo en tu cuenta
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{flujo.resumen}</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5">
              <span className="font-mono text-[10px] text-slate-400 block">Reducción nube</span>
              <NumeroAnimado valor={flujo.ahorroPct} prefijo="-" sufijo="%" className="text-2xl sm:text-3xl font-bold text-emerald-400" />
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5">
              <span className="font-mono text-[10px] text-slate-400 block">Costo estimado</span>
              <div className="text-lg sm:text-xl font-bold text-sky-300 mt-0.5">{flujo.costoCon}</div>
              <span className="font-mono text-[10px] text-slate-500 line-through">{flujo.costoSin}</span>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5">
              <span className="font-mono text-[10px] text-slate-400 block">Tiempo ganado</span>
              <div className="text-sm sm:text-base font-bold text-violet-300 mt-1">{flujo.tiempoAhorrado}</div>
            </div>
          </div>

          <div className="grid gap-2.5 text-xs font-mono">
            <div className="grid gap-1">
              <div className="flex justify-between text-slate-400">
                <span>Flujo tradicional (sin DevUP)</span>
                <span>{flujo.sinDevUpTok}</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-full bg-slate-500/70 devup-barra-crece" />
              </div>
            </div>
            <div className="grid gap-1">
              <div className="flex justify-between text-sky-300">
                <span>Con DevUP (Inteligencia de Tokenización)</span>
                <span>{flujo.conDevUpTok}</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 devup-barra-crece"
                  style={{ width: `${100 - flujo.ahorroPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Flujo de trabajo extenso paso a paso */}
        <div className="devup-bento rounded-2xl p-6 grid gap-3 content-start">
          <div className="font-mono text-xs text-slate-400 uppercase tracking-wider">
            Cómo optimiza cada etapa del flujo
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 devup-stagger">
            {flujo.pasos.map((p) => (
              <div key={p.paso} className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-1.5 devup-card-hover">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-white">{p.paso}</strong>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
                    {p.donde}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{p.efecto}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function IconosMiniHero() {
  return (
    <div className="flex items-center gap-4 flex-wrap text-xs font-mono text-slate-400">
      <span className="inline-flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-sky-400" /> Tu PC es tu servidor</span>
      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Guardrails activos</span>
      <span className="inline-flex items-center gap-1.5"><GitBranch className="w-3.5 h-3.5 text-violet-400" /> Sync bidireccional</span>
      <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-blue-400" /> Cómputo asistido en planes pagos</span>
    </div>
  );
}
