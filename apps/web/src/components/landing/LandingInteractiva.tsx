"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Cpu, GitBranch, Layers, ShieldCheck, Sparkles, Users } from "lucide-react";
import { EstadoAnimadoDevUp, type EstadoAnimacionD } from "@/components/AnimacionesDevUp";
import { RUTA_REGISTRO } from "@/lib/landing/planes";

interface NodoHero {
  id: string;
  titulo: string;
  subtitulo: string;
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
    subtitulo: "Captura requerimientos en vivo",
    badge: "trigger",
    latencia: "18 ms",
    tokens: "420 tok",
    detalle: "Transcribe acuerdos con tu cliente y genera el mapa de servicios + preguntas críticas de arquitectura.",
    color: "#38BDF8",
  },
  {
    id: "plan",
    titulo: "PLAN.md ↔ Tablero",
    subtitulo: "Fases y misiones sincronizadas",
    badge: "sync",
    latencia: "12 ms",
    tokens: "310 tok",
    detalle: "Convierte la arquitectura en tareas reales conectadas a tus commits locales y al tablero de la nube.",
    color: "#3B82F6",
  },
  {
    id: "router",
    titulo: "Model Router + Guardrails",
    subtitulo: "Atenea local + Claude / Gemini / Codex",
    badge: "branch",
    latencia: "44 ms",
    tokens: "-80% nube",
    detalle: "Bloquea secretos .env, enruta tareas rápidas a Ollama ($0) y reserva modelos frontier para diseño complejo.",
    color: "#8B5CF6",
  },
  {
    id: "aprobacion",
    titulo: "Aprobación humana",
    subtitulo: "Puerta antes de merge / deploy",
    badge: "human",
    latencia: "SLA 0 riesgo",
    tokens: "0 tok",
    detalle: "Ningún comando destructivo o cambio de producción pasa sin tu visto bueno desde Desktop o DevVerse.",
    color: "#34D399",
  },
  {
    id: "clientes",
    titulo: "Clientes & DevVerse",
    subtitulo: "Mensualidad + oficina compartida",
    badge: "live",
    latencia: "29 ms",
    tokens: "SHA-256 S3",
    detalle: "Controla pagos mensuales, consumo cloud por cliente e interrumpe acceso si hay mora, todo en un mismo núcleo.",
    color: "#A78BFA",
  },
];

export function GrafoNodosHero() {
  const [activoId, setActivoId] = useState<string>("router");
  const activo = useMemo(() => NODOS_HERO.find((n) => n.id === activoId) || NODOS_HERO[2], [activoId]);

  return (
    <div className="devup-bento rounded-2xl p-4 sm:p-5 grid gap-4 relative overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/10 pb-3">
        <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>sprint-flujo · 5 nodos / 1 bifurcación</span>
        </div>
        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 text-sky-300 border border-sky-400/30">
          activo · 80% menos tokens nube
        </span>
      </div>

      {/* Canvas interactivo con curvas Bézier */}
      <div className="relative bg-[#07090E] border border-white/10 rounded-xl p-3 sm:p-4 overflow-hidden">
        <svg viewBox="0 0 560 250" className="w-full h-[215px] sm:h-[235px] block">
          <defs>
            <linearGradient id="gradLineaHero" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>

          {/* Aristas Bézier animadas */}
          <path d="M 145 52 C 185 52, 185 52, 215 52" fill="none" stroke="url(#gradLineaHero)" strokeWidth="2.5" className="devup-flujo-linea" />
          <path d="M 355 52 C 390 52, 210 125, 215 125" fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth="1.8" />
          <path d="M 285 82 C 285 102, 285 102, 285 112" fill="none" stroke="url(#gradLineaHero)" strokeWidth="2.5" className="devup-flujo-linea" />
          <path d="M 215 144 C 155 144, 155 198, 145 198" fill="none" stroke="#34D399" strokeWidth="2.2" className="devup-flujo-linea" />
          <path d="M 355 144 C 415 144, 415 198, 415 198" fill="none" stroke="#A78BFA" strokeWidth="2.2" className="devup-flujo-linea" />

          {/* Etiquetas de bifurcación */}
          <text x="116" y="164" fill="#34D399" fontSize="9.5" fontFamily="monospace">guardrail ok</text>
          <text x="394" y="164" fill="#A78BFA" fontSize="9.5" fontFamily="monospace">sync nube</text>

          {/* Nodo 1: DevDrawer */}
          <g onClick={() => setActivoId("devdrawer")} className="cursor-pointer">
            <rect
              x="12"
              y="22"
              width="135"
              height="60"
              rx="12"
              fill={activoId === "devdrawer" ? "rgba(56,189,248,0.16)" : "#11141E"}
              stroke={activoId === "devdrawer" ? "#38BDF8" : "rgba(148,163,184,0.25)"}
              strokeWidth={activoId === "devdrawer" ? 2 : 1}
            />
            <text x="24" y="44" fill="#F8FAFC" fontSize="11.5" fontWeight="600">DevDrawer</text>
            <text x="24" y="62" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">llamada → mapa</text>
          </g>

          {/* Nodo 2: PLAN.md */}
          <g onClick={() => setActivoId("plan")} className="cursor-pointer">
            <rect
              x="215"
              y="22"
              width="140"
              height="60"
              rx="12"
              fill={activoId === "plan" ? "rgba(59,130,246,0.18)" : "#11141E"}
              stroke={activoId === "plan" ? "#3B82F6" : "rgba(148,163,184,0.25)"}
              strokeWidth={activoId === "plan" ? 2 : 1}
            />
            <text x="228" y="44" fill="#F8FAFC" fontSize="11.5" fontWeight="600">PLAN ↔ Tablero</text>
            <text x="228" y="62" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">3.9k tok contexto</text>
          </g>

          {/* Nodo 3: Model Router + Guardrails */}
          <g onClick={() => setActivoId("router")} className="cursor-pointer">
            <rect
              x="200"
              y="112"
              width="170"
              height="62"
              rx="12"
              fill={activoId === "router" ? "rgba(139,92,246,0.20)" : "#11141E"}
              stroke={activoId === "router" ? "#8B5CF6" : "rgba(148,163,184,0.25)"}
              strokeWidth={activoId === "router" ? 2 : 1}
            />
            <text x="214" y="135" fill="#F8FAFC" fontSize="11.5" fontWeight="600">Router + Guardrails</text>
            <text x="214" y="153" fill="#C4B5FD" fontSize="9.5" fontFamily="monospace">Atenea ($0) + CLIs</text>
          </g>

          {/* Nodo 4: Aprobación humana */}
          <g onClick={() => setActivoId("aprobacion")} className="cursor-pointer">
            <rect
              x="18"
              y="174"
              width="154"
              height="58"
              rx="12"
              fill={activoId === "aprobacion" ? "rgba(52,211,153,0.16)" : "#11141E"}
              stroke={activoId === "aprobacion" ? "#34D399" : "rgba(148,163,184,0.25)"}
              strokeWidth={activoId === "aprobacion" ? 2 : 1}
            />
            <text x="32" y="196" fill="#F8FAFC" fontSize="11.5" fontWeight="600">Aprobación humana</text>
            <text x="32" y="214" fill="#6EE7B7" fontSize="9.5" fontFamily="monospace">merge / deploy seguro</text>
          </g>

          {/* Nodo 5: Clientes & DevVerse */}
          <g onClick={() => setActivoId("clientes")} className="cursor-pointer">
            <rect
              x="388"
              y="174"
              width="158"
              height="58"
              rx="12"
              fill={activoId === "clientes" ? "rgba(167,139,250,0.18)" : "#11141E"}
              stroke={activoId === "clientes" ? "#A78BFA" : "rgba(148,163,184,0.25)"}
              strokeWidth={activoId === "clientes" ? 2 : 1}
            />
            <text x="402" y="196" fill="#F8FAFC" fontSize="11.5" fontWeight="600">Clientes & DevVerse</text>
            <text x="402" y="214" fill="#DDD6FE" fontSize="9.5" fontFamily="monospace">pagos + S3 SHA-256</text>
          </g>
        </svg>
      </div>

      {/* Inspector del nodo seleccionado */}
      <div className="bg-[#0B0E16] border border-white/10 rounded-xl p-3.5 grid gap-1.5">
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
        <p className="text-xs text-slate-400 leading-relaxed">{activo.detalle}</p>
      </div>
    </div>
  );
}

export function GaleriaAnimacionesD() {
  const [estado, setEstado] = useState<EstadoAnimacionD>("carga");

  const opciones: Array<{ id: EstadoAnimacionD; titulo: string; desc: string }> = [
    { id: "carga", titulo: "Carga", desc: "Trazo continuo para splash y carga de workspaces" },
    { id: "enviado", titulo: "Enviado", desc: "Pulso viajero al sincronizar PLAN.md o enviar mensajes" },
    { id: "realizado", titulo: "Realizado", desc: "Check esmeralda al completar tareas o guardar cambios" },
    { id: "compra", titulo: "Compra", desc: "Anillo gradiente al activar plan Cloud o cobrar cliente" },
    { id: "invitacion", titulo: "Invitación", desc: "Dos nodos enlazados al invitar amigos o equipo" },
  ];

  const actual = opciones.find((o) => o.id === estado) || opciones[0];

  return (
    <div className="devup-bento rounded-2xl p-5 sm:p-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_260px] items-center">
      <div className="grid gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
          Lenguaje de movimiento compartido · 60fps SVG
        </span>
        <h3 className="text-xl sm:text-2xl font-semibold text-white">
          Una misma <span className="devup-serif text-sky-300 text-2xl sm:text-3xl">identidad viva</span> en Web y Desktop.
        </h3>
        <p className="text-sm text-slate-400">
          Cada momento clave —cargar, enviar, completar, desbloquear un plan o invitar a tu equipo— usa la <strong className="text-slate-200">D</strong> de DevUP en SVG puro sin librerías pesadas.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {opciones.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setEstado(o.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono cursor-pointer transition-colors border ${
                estado === o.id
                  ? "bg-blue-500/20 border-sky-400 text-white"
                  : "bg-white/5 border-white/10 text-slate-400 hover:text-white hover:border-white/25"
              }`}
            >
              {o.titulo}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 font-mono">{actual.desc}</p>
      </div>

      <div className="bg-[#07090E] border border-white/10 rounded-xl min-h-[168px] flex items-center justify-center p-4">
        <EstadoAnimadoDevUp key={estado} estado={estado} size={82} label={actual.titulo} />
      </div>
    </div>
  );
}

export function CotizadorInteractivo() {
  const [miembros, setMiembros] = useState(1);
  const [gbS3, setGbS3] = useState(2);
  const [usaNube, setUsaNube] = useState(true);

  const recomendacion = useMemo(() => {
    if (!usaNube || (miembros === 1 && gbS3 === 0)) {
      return {
        plan: "Local Gratis",
        precio: "$0",
        sub: "/mes · para siempre",
        razon: "Todo corre en tu PC con Atenea (Ollama) y tus CLIs sin tocar nuestros servidores.",
        cta: "Descargar Desktop gratis",
        destacado: "local",
      };
    }
    if (miembros <= 3 && gbS3 <= 2) {
      return {
        plan: "DevUP Cloud",
        precio: "$3.99",
        sub: "/mes · desbloqueo nube",
        razon: "Sincronización bidireccional, 2 GB S3 sin duplicidad, DevVerse y hasta 5 clientes.",
        cta: "Empezar con Cloud ($3.99)",
        destacado: "cloud",
      };
    }
    if (miembros <= 15 && gbS3 <= 25) {
      const extras = Math.max(0, miembros - 5);
      const total = (14.99 + extras * 2.5).toFixed(2);
      const etqMiembros = miembros === 1 ? "1 miembro" : `${miembros} miembros`;
      return {
        plan: "Equipo / Estudio",
        precio: `$${total}`,
        sub: `/mes · ${etqMiembros}`,
        razon: "Organización con canales estilo Discord, clientes ilimitados, 25 GB S3 y DevVerse Edificio.",
        cta: "Crear espacio de Equipo",
        destacado: "equipo",
      };
    }
    const estimado = Math.round(49 + miembros * 2.2 + gbS3 * 0.15);
    const etqMiembros = miembros === 1 ? "1 miembro" : `${miembros} miembros`;
    return {
      plan: "Empresa a medida",
      precio: `~$${estimado}`,
      sub: `/mes · ${etqMiembros} · ${gbS3} GB S3`,
      razon: "Infraestructura dedicada o BYO-S3/Postgres, SSO, auditoría avanzada y SLA prioritario.",
      cta: "Cotizar para Empresa",
      destacado: "empresa",
    };
  }, [miembros, gbS3, usaNube]);

  const planes = [
    {
      id: "local",
      nombre: "Local Gratis",
      precio: "$0",
      ciclo: "/mes",
      desc: "Tu PC es tu servidor. Ideal para empezar sin gastar un centavo.",
      items: [
        "App Desktop completa (Windows y Mac)",
        "Proyectos, PLAN.md y Cerebro Obsidian ilimitados",
        "Zona Dev: Model Router, Guardrails y Laboratorio IA",
        "Atenea local con Ollama ($0 en tokens)",
      ],
    },
    {
      id: "cloud",
      nombre: "DevUP Cloud",
      precio: "$3.99",
      ciclo: "/mes",
      badge: "Más elegido",
      desc: "Desbloquea sincronización en la nube, amigos y primeros clientes.",
      items: [
        "Todo lo de Local Gratis + sync Web bidireccional",
        "2 GB en S3 con deduplicación SHA-256",
        "Hasta 3 workspaces nube y 3 amigos por proyecto",
        "DevVerse personal + control de hasta 5 clientes",
      ],
    },
    {
      id: "equipo",
      nombre: "Equipo / Estudio",
      precio: "$14.99",
      ciclo: "/mes (5 miembros)",
      desc: "Para agencias, estudios y startups que cobran y construyen en equipo.",
      items: [
        "Empresas (Orgs) con canales, equipos y roles",
        "25 GB en S3 + respaldos cifrados diarios",
        "Ventas y control de clientes ilimitados",
        "DevVerse Edificio + DevArchitecture en vivo",
      ],
    },
    {
      id: "empresa",
      nombre: "Empresa",
      precio: "A medida",
      ciclo: "por uso",
      desc: "Control total de datos, cumplimiento y despliegue dedicado.",
      items: [
        "Trae tu propio Postgres y bucket S3 (BYO-Cloud)",
        "SSO corporativo, auditoría y retención extendida",
        "Límites personalizados de almacenamiento y equipos",
        "Soporte directo de arquitectura e integración",
      ],
    },
  ];

  return (
    <div className="grid gap-6">
      {/* Slider cotizador */}
      <div className="devup-bento rounded-2xl p-5 sm:p-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-center">
        <div className="grid gap-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-lg font-semibold text-white">Calcula tu plan según uso real de nube</h3>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={usaNube}
                onChange={(e) => setUsaNube(e.target.checked)}
                className="accent-blue-500 w-4 h-4"
              />
              Necesito sincronización y recursos Web
            </label>
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" /> Miembros en tu espacio
              </span>
              <strong className="text-white">{miembros} {miembros === 1 ? "persona" : "personas"}</strong>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              value={miembros}
              onChange={(e) => setMiembros(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-violet-400" /> Archivos en S3 (deduplicados SHA-256)
              </span>
              <strong className="text-white">{gbS3} GB</strong>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={gbS3}
              onChange={(e) => setGbS3(Number(e.target.value))}
              className="w-full accent-violet-500 cursor-pointer"
            />
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-600/20 via-sky-500/10 to-violet-600/20 border border-sky-400/35 rounded-xl p-5 grid gap-3">
          <span className="font-mono text-[11px] uppercase tracking-wider text-sky-300">Plan recomendado</span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold text-white">{recomendacion.precio}</span>
            <span className="font-mono text-xs text-slate-300">{recomendacion.sub}</span>
          </div>
          <div className="text-sm font-semibold text-white">{recomendacion.plan}</div>
          <p className="text-xs text-slate-300 leading-relaxed">{recomendacion.razon}</p>
          <Link
            href={RUTA_REGISTRO}
            className="mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:brightness-110 transition"
          >
            {recomendacion.cta} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Grilla de 4 niveles */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {planes.map((p) => {
          const esRec = recomendacion.destacado === p.id;
          return (
            <div
              key={p.id}
              className={`devup-bento rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                esRec ? "border-sky-400/60 ring-1 ring-sky-400/30" : ""
              }`}
            >
              <div className="grid gap-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-base text-white">{p.nombre}</strong>
                  {p.badge && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-400/15 text-sky-300 border border-sky-400/35">
                      {p.badge}
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-white">{p.precio}</span>
                  <span className="font-mono text-xs text-slate-400">{p.ciclo}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{p.desc}</p>
                <ul className="grid gap-2 pt-2 border-t border-white/10">
                  {p.items.map((it) => (
                    <li key={it} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check className="w-3.5 h-3.5 text-emerald-400 flex-none mt-0.5" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={RUTA_REGISTRO}
                className={`w-full text-center rounded-full py-2 text-xs font-semibold transition ${
                  esRec
                    ? "bg-white text-slate-950 hover:bg-slate-200"
                    : "bg-white/5 text-white border border-white/15 hover:border-sky-400/50"
                }`}
              >
                {p.id === "local" ? "Descargar gratis" : "Empezar ahora"}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function IconosMiniHero() {
  return (
    <div className="flex items-center gap-4 flex-wrap text-xs font-mono text-slate-400">
      <span className="inline-flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-sky-400" /> Local-first ($0 servidor)</span>
      <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Guardrails activos</span>
      <span className="inline-flex items-center gap-1.5"><GitBranch className="w-3.5 h-3.5 text-violet-400" /> Sync bidireccional</span>
      <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-blue-400" /> Multi-tenant RLS</span>
    </div>
  );
}
