import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  Download,
  Globe,
  HardDrive,
  Lock,
  Receipt,
  Sparkles,
  Terminal,
  Workflow,
  Zap,
} from "lucide-react";
import { EcosistemaLogos } from "@/components/landing/EcosistemaLogos";
import { GrafoNodosHero, IconosMiniHero, InteligenciaTokenizacion } from "@/components/landing/LandingInteractiva";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";
import { RUTA_ACCESO, RUTA_REGISTRO } from "@/lib/landing/planes";

export default function Landing() {
  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-20 sm:gap-24">
        {/* HERO FULL-WIDTH */}
        <section className="grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] items-center">
          <div className="grid gap-6">
            <div className="inline-flex items-center gap-2 w-fit rounded-full border border-sky-400/30 bg-sky-500/10 px-3.5 py-1 font-mono text-[11px] text-sky-300">
              <Sparkles className="w-3.5 h-3.5" />
              Estudios, freelancers y equipos de software con IA
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-[60px] font-semibold tracking-tight leading-[1.05] text-white">
              Tu estudio, tus agentes y tu equipo en un solo{" "}
              <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl xl:text-[68px] font-normal">núcleo.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Transforma llamadas en arquitectura con <strong className="text-white">DevDrawer</strong>, automatiza tu flujo en <strong className="text-white">Zona Dev</strong> con Guardrails y optimiza tus cuotas con <strong className="text-sky-300">Inteligencia de Tokenización</strong>.
            </p>

            <div className="flex items-center gap-3 flex-wrap">
              <Link
                href="/precios#descargas"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:brightness-110 transition"
              >
                <Download className="w-4 h-4" /> Descargar Desktop (.exe / Mac)
              </Link>
              <Link
                href={RUTA_ACCESO}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-medium text-white hover:border-sky-400/50 transition"
              >
                Entrar con Google <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <IconosMiniHero />
          </div>

          <GrafoNodosHero />
        </section>

        {/* 01 · INTELIGENCIA DE TOKENIZACIÓN */}
        <section id="tokenizacion">
          <InteligenciaTokenizacion />
        </section>

        {/* 02 · ECOSISTEMA CON LOGOS REALES */}
        <section id="ecosistema">
          <EcosistemaLogos />
        </section>

        {/* 03 · EXPLORA CADA SECCIÓN A FONDO (NAVEGACIÓN A SUB-PÁGINAS DEDICADAS) */}
        <section className="grid gap-6">
          <div className="grid gap-2 max-w-3xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-sky-400">
              03 · Profundiza en cada módulo
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold text-white">
              Todo el ciclo de vida en una sola <span className="devup-serif text-violet-300 text-4xl sm:text-5xl">cabina.</span>
            </h2>
            <p className="text-sm text-slate-400">
              Cada pilar tiene su propia sección dedicada para ver flujos reales, automatizaciones y arquitectura interactiva.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 devup-stagger">
            <Link href="/producto#devdrawer" className="devup-bento devup-card-hover rounded-2xl p-6 flex flex-col justify-between gap-4 group">
              <div className="grid gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 grid place-items-center text-sky-300">
                  <Workflow className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-white">DevDrawer → DevArchitecture</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  De una llamada con tu cliente a un mapa interactivo de servicios, bases de datos y tareas ejecutables.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-sky-300 group-hover:translate-x-1 transition-transform">
                Ver cómo funciona <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link href="/producto#zona-dev" className="devup-bento devup-card-hover rounded-2xl p-6 flex flex-col justify-between gap-4 group">
              <div className="grid gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 grid place-items-center text-blue-300">
                  <Terminal className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-white">Zona Dev & Automatizaciones</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Guardrails, Fine-tuning (LoRA/QLoRA), MCP, RAG, Evals y cómo se conectan directo con DevDrawer.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-300 group-hover:translate-x-1 transition-transform">
                Explorar automatizaciones <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link href="/devverse" className="devup-bento devup-card-hover rounded-2xl p-6 flex flex-col justify-between gap-4 group">
              <div className="grid gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/30 grid place-items-center text-violet-300">
                  <Globe className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-white">DevVerse</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tus 3 mundos nativos (Cuarto, Edificio y Oficina), presencia en vivo, llamadas y colaboración sin fricción.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-violet-300 group-hover:translate-x-1 transition-transform">
                Entrar a DevVerse <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            <Link href="/producto#ventas" className="devup-bento devup-card-hover rounded-2xl p-6 flex flex-col justify-between gap-4 group">
              <div className="grid gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 grid place-items-center text-emerald-300">
                  <Receipt className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-white">Ventas y Control de Clientes</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Mensualidades, seguimiento de gasto en nube por proyecto e interruptor de plataforma ante falta de pago.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300 group-hover:translate-x-1 transition-transform">
                Ver control comercial <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </section>

        {/* 04 · BENEFICIOS ESPECÍFICOS: LOCAL-FIRST + CÓMPUTO ASISTIDO EN PLANES PAGOS */}
        <section className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6">
          <div className="grid gap-2 max-w-3xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-400">
              04 · Arquitectura transparente
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              Tu PC es tu servidor. La nube solo guarda lo <span className="devup-serif text-emerald-300 text-3xl sm:text-4xl">esencial</span> — y cuando pagas, te ayudamos con el cómputo.
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 devup-stagger">
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2 devup-card-hover">
              <Cpu className="w-4 h-4 text-sky-400" />
              <strong className="text-sm text-white">Gratis en tu PC ($0)</strong>
              <p className="text-xs text-slate-400 leading-relaxed">Escaneo Git, Cerebro Obsidian, DevDrawer y Atenea (Ollama) corren 100% en tu máquina sin costarte mensualidad.</p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2 devup-card-hover">
              <Zap className="w-4 h-4 text-blue-400" />
              <strong className="text-sm text-white">Cómputo asistido en planes pagos</strong>
              <p className="text-xs text-slate-400 leading-relaxed">Al pasar a Cloud ($3.99) o Equipo, descargamos sincronización en tiempo real, workers de fondo y respaldos a nuestra nube.</p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2 devup-card-hover">
              <HardDrive className="w-4 h-4 text-violet-400" />
              <strong className="text-sm text-white">Cero duplicidad S3 (SHA-256)</strong>
              <p className="text-xs text-slate-400 leading-relaxed">Cada PDF, captura, foto o audio se verifica por huella antes de subir para nunca duplicar ni inflar tu almacenamiento.</p>
            </div>
            <div className="bg-[#080B12] border border-white/10 rounded-xl p-4 grid gap-2 devup-card-hover">
              <Lock className="w-4 h-4 text-emerald-400" />
              <strong className="text-sm text-white">RLS Postgres + Cifrado local</strong>
              <p className="text-xs text-slate-400 leading-relaxed">Aislamiento estricto por organización en base de datos y sesiones cifradas con DPAPI/Keychain en Desktop.</p>
            </div>
          </div>
        </section>

        {/* CTA HACIA COTIZADOR Y DESCARGAS DEDICADO */}
        <section className="rounded-3xl bg-gradient-to-r from-blue-600/25 via-sky-500/20 to-violet-600/25 border border-sky-400/35 p-7 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="grid gap-2 max-w-2xl">
            <span className="font-mono text-xs text-sky-300 uppercase tracking-wider">Planes desde $0 Local y $3.99/mes Nube</span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              Configura tu plan a medida, visualiza tu arquitectura y descarga el instalador.
            </h2>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href="/precios"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-200 transition"
            >
              Abrir cotizador y descargas <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href={RUTA_REGISTRO}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-sm text-white hover:bg-white/10 transition"
            >
              Crear cuenta gratis
            </Link>
          </div>
        </section>
      </main>

      <FooterPublico />
    </div>
  );
}
