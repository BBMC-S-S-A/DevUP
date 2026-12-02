"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Network, ShieldCheck } from "lucide-react";
import { LogoDevUpD } from "@/components/AnimacionesDevUp";
import { RUTA_ACCESO } from "@/lib/landing/planes";

const LINKS = [
  { href: "/", label: "Inicio" },
  { href: "/producto", label: "Plataforma & Zona Dev" },
  { href: "/devverse", label: "DevVerse" },
  { href: "/precios", label: "Precios y Descarga" },
];

export function NavbarPublico() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#06080B]/85 backdrop-blur-xl">
      <div className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <LogoDevUpD size={32} />
          <span className="font-mono font-bold tracking-wider text-white text-sm">DEVUP</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1.5 text-xs">
          {LINKS.map((l) => {
            const activo = l.href === "/" ? pathname === "/" : pathname?.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3.5 py-1.5 rounded-full transition-colors ${
                  activo
                    ? "bg-blue-500/20 text-white border border-sky-400/40 font-medium"
                    : "text-slate-300 hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            API en línea
          </span>
          <Link
            href={RUTA_ACCESO}
            className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-slate-200 hover:border-sky-400/60 hover:text-white transition"
          >
            Entrar
          </Link>
          <Link
            href="/precios#descargas"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-110 transition"
          >
            <Download className="w-3.5 h-3.5" /> Descargar
          </Link>
        </div>
      </div>

      {/* Navegación móvil compacta */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto px-4 pb-2.5 text-xs">
        {LINKS.map((l) => {
          const activo = l.href === "/" ? pathname === "/" : pathname?.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap px-3 py-1 rounded-full border ${
                activo ? "bg-blue-500/20 border-sky-400/40 text-white" : "border-white/10 text-slate-400"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}

export function FooterPublico() {
  return (
    <footer className="w-full border-t border-white/10 bg-[#05070A] py-12 mt-16">
      <div className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-3 content-start">
          <Link href="/" className="flex items-center gap-2.5 w-fit">
            <LogoDevUpD size={28} />
            <span className="font-mono font-bold tracking-wider text-white text-sm">DEVUP</span>
          </Link>
          <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
            Plataforma local-first para estudios, freelancers y equipos de software: proyectos, DevDrawer, Zona Dev con Guardrails y DevVerse en un solo núcleo.
          </p>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Todos los sistemas operativos
          </span>
        </div>

        <div className="grid gap-2.5 content-start text-xs">
          <strong className="font-mono uppercase tracking-wider text-slate-200 text-[11px]">Plataforma</strong>
          <Link href="/producto#devdrawer" className="text-slate-400 hover:text-white transition">DevDrawer → DevArchitecture</Link>
          <Link href="/producto#zona-dev" className="text-slate-400 hover:text-white transition">Zona Dev & Automatizaciones IA</Link>
          <Link href="/producto#ventas" className="text-slate-400 hover:text-white transition">Ventas y Control de Clientes</Link>
          <Link href="/devverse" className="text-slate-400 hover:text-white transition">DevVerse & DevCall</Link>
        </div>

        <div className="grid gap-2.5 content-start text-xs">
          <strong className="font-mono uppercase tracking-wider text-slate-200 text-[11px]">Planes y Descargas</strong>
          <Link href="/precios" className="text-slate-400 hover:text-white transition">Precios y Cotizador en vivo</Link>
          <Link href="/precios#descargas" className="text-slate-400 hover:text-white transition">Descargar Windows (.exe)</Link>
          <Link href="/precios#descargas" className="text-slate-400 hover:text-white transition">Descargar macOS (.dmg)</Link>
          <Link href={RUTA_ACCESO} className="text-slate-400 hover:text-white transition">Entrar / Crear cuenta</Link>
        </div>

        <div className="grid gap-2.5 content-start text-xs">
          <strong className="font-mono uppercase tracking-wider text-slate-200 text-[11px]">Legal y Seguridad</strong>
          <Link href="/terminos" className="text-slate-400 hover:text-white transition">Términos y Condiciones</Link>
          <Link href="/privacidad" className="text-slate-400 hover:text-white transition">Política de Privacidad</Link>
          <span className="inline-flex items-center gap-1.5 text-slate-400 pt-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Aislamiento RLS Postgres</span>
          <span className="inline-flex items-center gap-1.5 text-slate-400"><Network className="w-3.5 h-3.5 text-sky-400" /> S3 deduplicado SHA-256</span>
        </div>
      </div>

      <div className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] font-mono text-slate-500">
        <span>© {new Date().getFullYear()} DevUP. Tu PC es tu servidor.</span>
        <span>v0.8.0 · Web + Desktop unificados</span>
      </div>
    </footer>
  );
}
