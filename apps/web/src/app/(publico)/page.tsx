import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  Download,
  Globe,
  HardDrive,
  Lock,
  Network,
  Receipt,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
} from "lucide-react";
import { LogoDevUpD } from "@/components/AnimacionesDevUp";
import {
  CotizadorInteractivo,
  GaleriaAnimacionesD,
  GrafoNodosHero,
  IconosMiniHero,
} from "@/components/landing/LandingInteractiva";
import { RUTA_ACCESO, RUTA_REGISTRO } from "@/lib/landing/planes";

const INTEGRACIONES = [
  { nombre: "GitHub", rol: "Repos y PRs", angulo: 0 },
  { nombre: "Obsidian", rol: "Cerebro PKM", angulo: 45 },
  { nombre: "Claude", rol: "Arquitectura", angulo: 90 },
  { nombre: "Gemini", rol: "Implementación", angulo: 135 },
  { nombre: "Codex", rol: "Revisión QA", angulo: 180 },
  { nombre: "Ollama", rol: "Atenea local $0", angulo: 225 },
  { nombre: "Postgres", rol: "RLS multi-tenant", angulo: 270 },
  { nombre: "S3", rol: "SHA-256 sin dup.", angulo: 315 },
];

export default function Landing() {
  return (
    <div className="relative">
      {/* 1. NAVBAR FLOTANTE */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#06080B]/80 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoDevUpD size={30} />
            <span className="font-mono font-bold tracking-wider text-white text-sm">DEVUP</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs text-slate-300">
            <a href="#ahorro-ia" className="hover:text-white transition">Ahorro de Tokens</a>
            <a href="#ecosistema" className="hover:text-white transition">Ecosistema</a>
            <a href="#plataforma" className="hover:text-white transition">Plataforma</a>
            <a href="#precios" className="hover:text-white transition">Precios</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              API en línea
            </span>
            <Link
              href={RUTA_ACCESO}
              className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-slate-200 hover:border-sky-400/60 hover:text-white transition"
            >
              Entrar
            </Link>
            <Link
              href="#descarga"
              className="rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-110 transition"
            >
              Descargar gratis
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 grid gap-20 sm:gap-24">
        {/* 2. HERO ASIMÉTRICO + GRAFO INTERACTIVO DE NODOS */}
        <section className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] items-center">
          <div className="grid gap-6">
            <div className="inline-flex items-center gap-2 w-fit rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 font-mono text-[11px] text-sky-300">
              <Sparkles className="w-3.5 h-3.5" />
              Estudios, freelancers y equipos de software con IA
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.06] text-white">
              Tu estudio, tus agentes y tu equipo en un solo{" "}
              <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl font-normal">núcleo.</span>
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Convierte llamadas en arquitectura real con <strong className="text-white">DevDrawer</strong>, coordina tus modelos de IA con <strong className="text-white">Guardrails</strong> y ahorra hasta <strong className="text-sky-300">80% de tokens en nube</strong> corriendo lo pesado directo en tu PC.
            </p>

            <div className="flex items-center gap-3 flex-wrap" id="descarga">
              <Link
                href={RUTA_REGISTRO}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:brightness-110 transition"
              >
                <Download className="w-4 h-4" /> Descargar Desktop (Windows / Mac)
              </Link>
              <Link
                href={RUTA_ACCESO}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white hover:border-sky-400/50 transition"
              >
                Entrar con Google <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <IconosMiniHero />
          </div>

          <GrafoNodosHero />
        </section>

        {/* 3. PRUEBA REAL DE OPTIMIZACIÓN DE TOKENS */}
        <section id="ahorro-ia" className="grid gap-6">
          <div className="grid gap-2 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
              01 · Prueba real reproducible (no promesas)
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-white">
              Menos tokens quemados. Más código <span className="devup-serif text-sky-300 text-4xl sm:text-5xl">entregado.</span>
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Medimos el consumo real sobre nuestro propio repositorio (<code className="text-sky-300">24 archivos fuente</code>, reproducible con <code className="text-sky-300">node scripts/benchmark-tokens.mjs</code>) comparando un flujo tradicional sin contexto estructurado frente a DevUP (PLAN.md + Cerebro + Model Router con Atenea local + Guardrails).
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="devup-bento rounded-2xl p-5 grid gap-2">
              <span className="font-mono text-xs text-slate-400">Contexto por petición</span>
              <div className="text-4xl font-bold devup-grad-texto">-93%</div>
              <p className="text-xs text-slate-300">
                De <strong className="text-white">56,834 tokens</strong> leyendo archivos crudos a <strong className="text-sky-300">3,955 tokens</strong> con <code className="text-slate-200">PLAN.md</code> + tipos compartidos.
              </p>
            </div>

            <div className="devup-bento rounded-2xl p-5 grid gap-2">
              <span className="font-mono text-xs text-slate-400">Tokens en nube (100 tareas)</span>
              <div className="text-4xl font-bold text-emerald-400">-80%</div>
              <p className="text-xs text-slate-300">
                De <strong className="text-white">1.92M tokens</strong> en modelos caros a <strong className="text-emerald-300">388,400 tokens</strong> en nube (20% resuelto gratis en Atenea local).
              </p>
            </div>

            <div className="devup-bento rounded-2xl p-5 grid gap-2">
              <span className="font-mono text-xs text-slate-400">Costo estimado por sprint</span>
              <div className="text-4xl font-bold text-violet-300">-90%</div>
              <p className="text-xs text-slate-300">
                De <strong className="text-white">$11.52 USD</strong> a <strong className="text-violet-300">$1.18 USD</strong> por cada 100 tareas aplicando política <code className="text-slate-200">balanced</code> y Guardrails.
              </p>
            </div>
          </div>
        </section>

        {/* 4. HUB RADIAL DE INTEGRACIONES */}
        <section id="ecosistema" className="grid gap-6">
          <div className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center">
            <div className="grid gap-4">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
                02 · Ecosistema conectado
              </span>
              <h2 className="text-3xl sm:text-4xl font-semibold text-white">
                Un núcleo local, todas tus <span className="devup-serif text-sky-300 text-4xl sm:text-5xl">herramientas.</span>
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Deja de saltar entre 6 pestañas y repetir el mismo contexto. DevUP conecta tus repositorios de GitHub, tu bóveda de Obsidian, tus suscripciones de IA (Claude, Gemini, Codex, Ollama) y tu nube Postgres + S3 en una sola cabina estilo Discord.
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs font-mono text-slate-300">
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">Personal → Amigos → Empresa</div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">MCP + RAG + Fine-tuning</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {INTEGRACIONES.map((it) => (
                <div
                  key={it.nombre}
                  className="bg-[#080B12] border border-white/10 hover:border-sky-400/45 rounded-xl p-3.5 grid gap-1 transition"
                >
                  <strong className="text-sm text-white">{it.nombre}</strong>
                  <span className="font-mono text-[11px] text-slate-400">{it.rol}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. BENTO DE PLATAFORMA (4 PILARES INDISPENSABLES) */}
        <section id="plataforma" className="grid gap-6">
          <div className="grid gap-2 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
              03 · Construido para ahorrar horas reales
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-white">
              Todo el ciclo de vida en una sola <span className="devup-serif text-violet-300 text-4xl sm:text-5xl">cabina.</span>
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <article className="devup-bento rounded-2xl p-6 grid gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 grid place-items-center text-sky-300">
                <Workflow className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold text-white">DevDrawer → DevArchitecture</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Mientras hablas con un cliente en llamada, DevDrawer detecta requerimientos, plantea las preguntas clave y dibuja la maqueta. Luego se convierte en la arquitectura viva conectada a tus servicios y bases de datos.
              </p>
            </article>

            <article className="devup-bento rounded-2xl p-6 grid gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 grid place-items-center text-blue-300">
                <Terminal className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold text-white">Zona Dev · Guardrails y Laboratorio IA</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Orquesta Claude, Gemini, Codex y Atenea local con Guardrails que bloquean secretos y comandos destructivos, además de guías y plantillas listas para Fine-tuning (LoRA/QLoRA), MCP, RAG y Evals.
              </p>
            </article>

            <article className="devup-bento rounded-2xl p-6 grid gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 grid place-items-center text-emerald-300">
                <Receipt className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold text-white">Ventas, Clientes y Costos de Producción</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Vincula tus proyectos de clientes, controla mensualidades, vigila cuánto consume cada despliegue en la nube con alertas automáticas y habilita o pausa plataformas ante falta de pago.
              </p>
            </article>

            <article className="devup-bento rounded-2xl p-6 grid gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/30 grid place-items-center text-violet-300">
                <Globe className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold text-white">DevVerse y Canales estilo Discord</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Orbes por proyecto, amigos o empresa; tu personaje sincronizado entre Web y Desktop; y los 3 mundos nativos (Cuarto, Edificio y Oficina) para colaborar sin salir de tu flujo de código.
              </p>
            </article>
          </div>

          {/* Galería interactiva de las 5 animaciones del logo D */}
          <GaleriaAnimacionesD />
        </section>

        {/* 6. SEGURIDAD Y PRIVACIDAD: TU PC ES TU SERVIDOR */}
        <section className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6">
          <div className="grid gap-2 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-400">
              04 · Arquitectura Multi-tenant Local-First
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              Tu PC es tu servidor. La nube solo guarda lo <span className="devup-serif text-emerald-300 text-3xl sm:text-4xl">esencial.</span>
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2">
              <HardDrive className="w-4 h-4 text-sky-400" />
              <strong className="text-sm text-white">Cero duplicidad en S3</strong>
              <p className="text-xs text-slate-400">Cada PDF, captura, foto o audio se verifica por hash SHA-256 antes de subir: nunca pagas ni guardas dos veces el mismo archivo.</p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <strong className="text-sm text-white">Aislamiento RLS y sesiones cifradas</strong>
              <p className="text-xs text-slate-400">Row-Level Security en Postgres por organización y credenciales cifradas con DPAPI/Keychain en tu aplicación de escritorio.</p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2">
              <Cpu className="w-4 h-4 text-violet-400" />
              <strong className="text-sm text-white">Atenea 100% privada</strong>
              <p className="text-xs text-slate-400">Con los Guardrails activos, los documentos financieros o sensibles se procesan solo en local con Ollama sin salir de tu equipo.</p>
            </div>
          </div>
        </section>

        {/* 7. PRECIOS Y COTIZADOR INTERACTIVO */}
        <section id="precios" className="grid gap-6">
          <div className="grid gap-2 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
              05 · Precios transparentes
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-white">
              Gratis en tu PC. Paga solo cuando escalas a la <span className="devup-serif devup-grad-texto text-4xl sm:text-5xl">nube.</span>
            </h2>
            <p className="text-sm text-slate-400">
              Sin cobros ocultos por usar tus propios modelos locales. Desbloquea sincronización, S3 y colaboración desde <strong className="text-white">$3.99/mes</strong>.
            </p>
          </div>

          <CotizadorInteractivo />
        </section>

        {/* PRE-FOOTER CTA */}
        <section className="rounded-3xl bg-gradient-to-r from-blue-600/25 via-sky-500/20 to-violet-600/25 border border-sky-400/35 p-7 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="grid gap-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              Empieza gratis hoy y recupera horas cada semana.
            </h2>
            <p className="text-sm text-slate-300">
              Descarga DevUp Desktop para Windows o Mac, conecta tu cuenta con Google y sincroniza solo cuando lo necesites.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href={RUTA_REGISTRO}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-200 transition"
            >
              Crear cuenta gratis <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href={RUTA_ACCESO}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm text-white hover:bg-white/10 transition"
            >
              Ya tengo cuenta
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <LogoDevUpD size={22} />
            <span>DevUP · Local-first + Multi-tenant Cloud</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> RLS Postgres</span>
            <span className="inline-flex items-center gap-1"><Network className="w-3.5 h-3.5 text-sky-400" /> S3 SHA-256</span>
            <Link href={RUTA_ACCESO} className="hover:text-white transition">Entrar</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
