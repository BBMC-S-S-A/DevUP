"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Cloud,
  Cpu,
  Download,
  HardDrive,
  Laptop,
  Layers,
  Smartphone,
  Users,
  Zap,
} from "lucide-react";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";
import { NumeroAnimado } from "@/components/ui/NumeroAnimado";
import { RUTA_REGISTRO } from "@/lib/landing/planes";

type PlanId = "local" | "cloud" | "equipo" | "empresa";

interface PlanDetalle {
  id: PlanId;
  nombre: string;
  precio: string;
  ciclo: string;
  badge?: string;
  resumen: string;
  computo: string;
  s3: string;
  miembros: string;
  obtienes: string[];
}

const PLANES: PlanDetalle[] = [
  {
    id: "local",
    nombre: "Local Gratis",
    precio: "$0",
    ciclo: "/mes · para siempre",
    resumen: "Tu PC es tu servidor. Corre proyectos, Cerebro, DevDrawer y Atenea local sin costo.",
    computo: "100% en tu PC (Ollama + tus CLIs)",
    s3: "Solo almacenamiento local",
    miembros: "1 desarrollador (uso personal)",
    obtienes: [
      "Instalador DevUp Desktop completo (.exe Windows / Mac)",
      "Proyectos, Git, PLAN.md y Cerebro Obsidian ilimitados en local",
      "Zona Dev completa: Model Router, Guardrails y Laboratorio IA",
      "DevDrawer local con exportación a Markdown",
      "Atenea local (Ollama) con $0 de costo en tokens",
    ],
  },
  {
    id: "cloud",
    nombre: "DevUP Cloud",
    precio: "$3.99",
    ciclo: "/mes",
    badge: "Más elegido",
    resumen: "Desbloquea la nube personal y freelance con respaldo, amigos y primeros clientes.",
    computo: "Local + cómputo asistido para sync y workers",
    s3: "2 GB en S3 (deduplicados SHA-256)",
    miembros: "Hasta 3 colaboradores en proyectos con amigos",
    obtienes: [
      "Todo lo de Local Gratis + sincronización bidireccional Web ↔ Desktop",
      "2 GB de archivos multimedia sin duplicidad (SHA-256 en S3)",
      "Hasta 3 workspaces en la nube y perfil/personaje sincronizado",
      "DevVerse (Cuarto + Oficina de proyecto) y DevCall",
      "Control de Ventas y mensualidades de hasta 5 clientes",
    ],
  },
  {
    id: "equipo",
    nombre: "Equipo / Estudio",
    precio: "$14.99",
    ciclo: "/mes (base 5 miembros)",
    resumen: "Para agencias, estudios y startups con varios clientes, equipos y cómputo asistido.",
    computo: "Cómputo asistido prioritario + respaldos diarios",
    s3: "25 GB en S3 (deduplicados SHA-256)",
    miembros: "5 miembros incluidos (+$2.50 por extra)",
    obtienes: [
      "Organización multi-equipo con roles y permisos granulares",
      "25 GB en S3 + respaldos cifrados automáticos cada día",
      "Ventas, mensualidades y control de clientes ilimitados",
      "DevVerse Edificio completo + DevArchitecture en vivo",
      "Noticias de rendimiento y alertas de consumo en producción",
    ],
  },
  {
    id: "empresa",
    nombre: "Empresa a medida",
    precio: "Personalizado",
    ciclo: "según tu arquitectura",
    resumen: "Diseña tu propia capacidad en vivo: miembros, almacenamiento S3, workspaces y cómputo dedicado.",
    computo: "Cómputo dedicado en nube + opción BYO-Cloud",
    s3: "Desde 50 GB hasta TB con tu propio bucket opcional",
    miembros: "Escalable a toda tu organización + SSO",
    obtienes: [
      "Trae tu propio Postgres / S3 o usa infraestructura dedicada DevUP",
      "Cómputo asistido en nube para agentes, indexación RAG y CI",
      "SSO corporativo, auditoría completa y retención personalizada",
      "Aislamiento RLS estricto por departamento y cliente",
      "Acompañamiento directo de arquitectura e integración",
    ],
  },
];

export default function PreciosPage() {
  const [planActivo, setPlanActivo] = useState<PlanId>("cloud");
  const [miembros, setMiembros] = useState(8);
  const [gbS3, setGbS3] = useState(30);
  const [proyectos, setProyectos] = useState(6);
  const [computoAsistido, setComputoAsistido] = useState<"base" | "alto" | "dedicado">("alto");

  const planSeleccionado = PLANES.find((p) => p.id === planActivo) || PLANES[1];

  const estimadoEmpresa = useMemo(() => {
    const extraComputo = computoAsistido === "dedicado" ? 45 : computoAsistido === "alto" ? 18 : 0;
    return Math.round(29 + miembros * 2.2 + gbS3 * 0.18 + proyectos * 1.5 + extraComputo);
  }, [miembros, gbS3, proyectos, computoAsistido]);

  const nodosPreview = useMemo(() => {
    const equipos = Math.max(1, Math.ceil(miembros / 4));
    const workers = computoAsistido === "dedicado" ? 4 : computoAsistido === "alto" ? 2 : 1;
    return { equipos, workers };
  }, [miembros, computoAsistido]);

  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-14 devup-vista-enter">
        {/* Cabecera */}
        <section className="grid gap-3 max-w-4xl">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
            Precios, Cotizador y Descargas
          </span>
          <h1 className="text-4xl sm:text-5xl font-semibold text-white leading-tight">
            Gratis en tu PC. Escala a la nube solo cuando lo <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl">necesitas.</span>
          </h1>
          <p className="text-base text-slate-300 leading-relaxed">
            Selecciona cualquier plan para ver exactamente qué obtienes, descarga el instalador oficial al instante o diseña tu arquitectura <strong className="text-white">Empresa a medida</strong> con previsualización en vivo.
          </p>
        </section>

        {/* Selector de los 4 planes */}
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 devup-stagger">
          {PLANES.map((p) => {
            const on = planActivo === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlanActivo(p.id)}
                className={`text-left devup-bento devup-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer ${
                  on ? "border-sky-400 ring-1 ring-sky-400/40 bg-blue-500/10" : ""
                }`}
              >
                <div className="grid gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-base text-white">{p.nombre}</strong>
                    {p.badge && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-400/15 text-sky-300 border border-sky-400/35">
                        {p.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-white">
                      {p.id === "empresa" ? `~$${estimadoEmpresa}` : p.precio}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {p.id === "empresa" ? "/mes estimado" : p.ciclo}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{p.resumen}</p>
                </div>
                <span className="font-mono text-xs text-sky-300">
                  {on ? "● Plan seleccionado" : "Ver qué incluye →"}
                </span>
              </button>
            );
          })}
        </section>

        {/* DETALLE EXACTO DEL PLAN SELECCIONADO + DESCARGA DIRECTA */}
        <section id="descargas" key={planSeleccionado.id} className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] items-start devup-vista-enter">
          <div className="grid gap-5">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
                Detalle exacto · {planSeleccionado.nombre}
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white mt-1">
                Qué obtienes específicamente
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5 grid gap-1">
                <span className="font-mono text-[10px] text-slate-400 uppercase flex items-center gap-1"><Cpu className="w-3 h-3 text-sky-400" /> Cómputo</span>
                <span className="text-xs text-white font-medium">{planSeleccionado.computo}</span>
              </div>
              <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5 grid gap-1">
                <span className="font-mono text-[10px] text-slate-400 uppercase flex items-center gap-1"><HardDrive className="w-3 h-3 text-violet-400" /> Almacenamiento</span>
                <span className="text-xs text-white font-medium">{planSeleccionado.s3}</span>
              </div>
              <div className="bg-[#080B12] border border-white/10 rounded-xl p-3.5 grid gap-1">
                <span className="font-mono text-[10px] text-slate-400 uppercase flex items-center gap-1"><Users className="w-3 h-3 text-emerald-400" /> Capacidad</span>
                <span className="text-xs text-white font-medium">{planSeleccionado.miembros}</span>
              </div>
            </div>

            <ul className="grid gap-2.5">
              {planSeleccionado.obtienes.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* CAJA DE DESCARGA DIRECTA (.exe / .dmg / .apk) + ACTIVACIÓN */}
          <div className="bg-[#07090E] border border-sky-400/30 rounded-2xl p-6 grid gap-4">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-base text-white">Descarga e inicia ahora</strong>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 border border-emerald-400/30">
                v0.9.0 listo
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Instala DevUp Desktop en tu equipo para ejecutar código, consola y Atenea local; conecta tu cuenta Google para activar tu plan en segundos.
            </p>

            <div className="grid gap-2.5">
              <a
                href="https://github.com/BBMC-S-S-A/DevUP/releases/download/v0.9.0/DevUp-Setup-0.9.0.exe"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-4 py-3 text-slate-950 font-semibold text-xs hover:brightness-110 transition"
              >
                <span className="inline-flex items-center gap-2"><Laptop className="w-4 h-4" /> Windows · Instalador (.exe)</span>
                <Download className="w-4 h-4" />
              </a>
              <a
                href="https://github.com/BBMC-S-S-A/DevUP/releases/tag/v0.9.0"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl bg-white/5 border border-white/15 px-4 py-3 text-white font-medium text-xs hover:border-sky-400/60 transition"
              >
                <span className="inline-flex items-center gap-2"><Laptop className="w-4 h-4 text-sky-300" /> macOS · Apple Silicon / Intel (.dmg · Releases)</span>
                <Download className="w-4 h-4 text-slate-300" />
              </a>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] border border-white/10 px-4 py-3 text-slate-400 text-xs">
                <span className="inline-flex items-center gap-2"><Smartphone className="w-4 h-4 text-violet-400" /> Android Companion (.apk)</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">Próximamente</span>
              </div>
            </div>

            <Link
              href={RUTA_REGISTRO}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-slate-200 transition"
            >
              Activar {planSeleccionado.nombre} con mi cuenta <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* COTIZADOR EMPRESA A MEDIDA CON PREVISUALIZADOR EN VIVO */}
        <section className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-center">
          <div className="grid gap-5">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-violet-300">
                Configurador Empresa a medida
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold text-white mt-1">
                Ajusta recursos y previsualiza tu espacio en tiempo real
              </h2>
            </div>

            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300 flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-sky-400" /> Miembros de equipo</span>
                  <strong className="text-white">{miembros} {miembros === 1 ? "miembro" : "miembros"}</strong>
                </div>
                <input type="range" min={1} max={60} value={miembros} onChange={(e) => { setMiembros(Number(e.target.value)); setPlanActivo("empresa"); }} className="w-full accent-blue-500 cursor-pointer" />
              </div>

              <div className="grid gap-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300 flex items-center gap-1.5"><Layers className="w-3.5 h-3.5 text-violet-400" /> Almacenamiento S3 (SHA-256)</span>
                  <strong className="text-white">{gbS3} GB</strong>
                </div>
                <input type="range" min={5} max={250} step={5} value={gbS3} onChange={(e) => { setGbS3(Number(e.target.value)); setPlanActivo("empresa"); }} className="w-full accent-violet-500 cursor-pointer" />
              </div>

              <div className="grid gap-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300 flex items-center gap-1.5"><Cloud className="w-3.5 h-3.5 text-emerald-400" /> Workspaces / Proyectos de clientes</span>
                  <strong className="text-white">{proyectos} workspaces</strong>
                </div>
                <input type="range" min={1} max={30} value={proyectos} onChange={(e) => { setProyectos(Number(e.target.value)); setPlanActivo("empresa"); }} className="w-full accent-emerald-400 cursor-pointer" />
              </div>

              <div className="grid gap-2">
                <span className="text-xs font-mono text-slate-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-sky-400" /> Cómputo asistido en la nube
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["base", "Estándar"],
                      ["alto", "Alto (+workers)"],
                      ["dedicado", "Dedicado"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => { setComputoAsistido(id); setPlanActivo("empresa"); }}
                      className={`py-2 px-3 rounded-xl text-xs font-mono border cursor-pointer transition ${
                        computoAsistido === id
                          ? "bg-blue-500/20 border-sky-400 text-white"
                          : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* PREVISUALIZADOR VISUAL EN VIVO */}
          <div className="bg-[#07090E] border border-white/10 rounded-2xl p-6 grid gap-5">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-white/10 pb-3">
              <span className="font-mono text-xs text-sky-300">Previsualización de tu arquitectura</span>
              <div className="flex items-baseline gap-1">
                <NumeroAnimado valor={estimadoEmpresa} prefijo="~$" className="text-2xl font-bold text-white" />
                <span className="font-mono text-xs text-slate-400">/mes</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-[#0E1320] border border-blue-500/30 rounded-xl p-3">
                <div className="text-xl font-bold text-white tabular-nums">{nodosPreview.equipos}</div>
                <div className="font-mono text-[10px] text-slate-400">Oficinas DevVerse</div>
              </div>
              <div className="bg-[#0E1320] border border-sky-400/30 rounded-xl p-3">
                <div className="text-xl font-bold text-sky-300 tabular-nums">{proyectos}</div>
                <div className="font-mono text-[10px] text-slate-400">Workspaces RLS</div>
              </div>
              <div className="bg-[#0E1320] border border-violet-400/30 rounded-xl p-3">
                <div className="text-xl font-bold text-violet-300 tabular-nums">{gbS3} GB</div>
                <div className="font-mono text-[10px] text-slate-400">Bucket S3 único</div>
              </div>
              <div className="bg-[#0E1320] border border-emerald-400/30 rounded-xl p-3">
                <div className="text-xl font-bold text-emerald-300 tabular-nums">{nodosPreview.workers}x</div>
                <div className="font-mono text-[10px] text-slate-400">Workers Nube</div>
              </div>
            </div>

            {/* Representación visual dinámica de nodos de equipos */}
            <div className="grid gap-2">
              <span className="font-mono text-[11px] text-slate-400">Orbes de espacios generados ({Math.min(proyectos, 12)} visibles):</span>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: Math.min(proyectos, 12) }).map((_, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-sky-400/30 font-mono text-[11px] text-sky-200"
                  >
                    WS-{i + 1}
                  </span>
                ))}
                {proyectos > 12 && (
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-[11px] text-slate-400">
                    +{proyectos - 12} más
                  </span>
                )}
              </div>
            </div>

            <div className="grid gap-1.5 text-xs font-mono text-slate-400">
              <div className="flex justify-between">
                <span>Uso estimado de S3 ({gbS3} GB deduplicados)</span>
                <span className="text-violet-300">{Math.round((gbS3 / 250) * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 transition-all duration-300" style={{ width: `${Math.max(8, Math.round((gbS3 / 250) * 100))}%` }} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <FooterPublico />
    </div>
  );
}
