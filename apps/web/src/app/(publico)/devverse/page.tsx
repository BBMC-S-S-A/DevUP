"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Building2, Globe, Headphones, Home, Sparkles, Users } from "lucide-react";
import { FooterPublico, NavbarPublico } from "@/components/landing/MarcoPublico";
import { RUTA_REGISTRO } from "@/lib/landing/planes";

const MUNDOS = [
  {
    id: "cuarto",
    nombre: "Tu Cuarto (Personal)",
    icono: Home,
    color: "#38BDF8",
    sub: "Tu espacio privado de foco profundo",
    desc: "Personaliza tu personaje, escritorio, objetos desbloqueados y accede con un clic a tus repositorios locales, Cerebro PKM y Atenea.",
    detalles: [
      "Personaje y accesorios sincronizados entre Web y Desktop",
      "Modo concentración con temporizador de bloques profundos",
      "Puerta directa a tus proyectos personales y notas",
    ],
  },
  {
    id: "oficina",
    nombre: "Oficina de Proyecto",
    icono: Users,
    color: "#3B82F6",
    sub: "Para colaborar con amigos o un equipo ágil",
    desc: "Un espacio vivo por proyecto donde ves quién está programando, saltas a DevCall en un clic y abres el tablero o DevDrawer juntos.",
    detalles: [
      "Presencia en tiempo real sin reuniones innecesarias",
      "Llamadas de voz integradas (DevCall) junto a tu código",
      "Salas temáticas para arquitectura, código y revisiones",
    ],
  },
  {
    id: "edificio",
    nombre: "Edificio de Empresa",
    icono: Building2,
    color: "#8B5CF6",
    sub: "Para estudios, agencias y organizaciones",
    desc: "Múltiples pisos y oficinas por equipo o cliente, control de roles y permisos, y visibilidad global de proyectos y operaciones.",
    detalles: [
      "Separación clara por áreas (Ingeniería, Diseño, Ventas, Soporte)",
      "Invita clientes a salas específicas sin exponer otros proyectos",
      "Aislamiento multi-tenant con seguridad RLS por organización",
    ],
  },
];

export default function DevVersePage() {
  const [mundoId, setMundoId] = useState("oficina");
  const mundo = MUNDOS.find((m) => m.id === mundoId) || MUNDOS[1];

  return (
    <div className="relative w-full">
      <NavbarPublico />

      <main className="w-full px-5 sm:px-8 lg:px-12 xl:px-16 py-10 sm:py-14 grid gap-14 devup-vista-enter">
        <section className="grid gap-4 max-w-4xl">
          <div className="inline-flex items-center gap-2 w-fit rounded-full border border-violet-400/35 bg-violet-500/10 px-3.5 py-1 font-mono text-[11px] text-violet-300">
            <Globe className="w-3.5 h-3.5" /> DevVerse · Espacios interactivos nativos
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold text-white leading-tight">
            Trabaja con tu equipo como si compartieran la misma <span className="devup-serif devup-grad-texto text-5xl sm:text-6xl">oficina.</span>
          </h1>
          <p className="text-base text-slate-300 leading-relaxed">
            <strong className="text-white">DevVerse</strong> une presencia espacial, llamadas integradas (<strong className="text-white">DevCall</strong>), personalización de personaje y tus proyectos reales en tres niveles que escalan contigo.
          </p>
        </section>

        {/* Selector interactivo de los 3 mundos */}
        <section className="grid gap-6">
          <div className="grid gap-4 md:grid-cols-3 devup-stagger">
            {MUNDOS.map((m) => {
              const Icono = m.icono;
              const activo = m.id === mundoId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMundoId(m.id)}
                  className={`text-left devup-bento devup-card-hover rounded-2xl p-5 grid gap-3 cursor-pointer ${
                    activo ? "border-sky-400/70 ring-1 ring-sky-400/30" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="w-10 h-10 rounded-xl grid place-items-center border border-white/10"
                      style={{ backgroundColor: `${m.color}20`, color: m.color }}
                    >
                      <Icono className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] uppercase text-slate-400">
                      {activo ? "Activo" : "Explorar"}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">{m.nombre}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">{m.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div key={mundo.id} className="devup-bento rounded-2xl p-6 sm:p-8 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-center devup-vista-enter">
            <div className="grid gap-4">
              <span className="font-mono text-xs uppercase tracking-wider" style={{ color: mundo.color }}>
                {mundo.nombre}
              </span>
              <h3 className="text-2xl sm:text-3xl font-semibold text-white">{mundo.sub}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{mundo.desc}</p>
              <ul className="grid gap-2.5 pt-2">
                {mundo.detalles.map((d) => (
                  <li key={d} className="flex items-center gap-2.5 text-sm text-slate-200">
                    <Sparkles className="w-4 h-4 shrink-0" style={{ color: mundo.color }} />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Mapa visual interactivo del mundo seleccionado */}
            <div className="bg-[#07090E] border border-white/10 rounded-2xl p-5 grid gap-4">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Vista en vivo · {mundo.nombre}</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <Headphones className="w-3.5 h-3.5" /> DevCall listo
                </span>
              </div>
              <svg viewBox="0 0 420 220" className="w-full h-[210px] block">
                <rect x="10" y="10" width="400" height="200" rx="14" fill="#0D111B" stroke="rgba(148,163,184,0.2)" />
                <rect x="30" y="30" width="110" height="70" rx="10" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" strokeWidth="1.5" />
                <text x="44" y="60" fill="#F8FAFC" fontSize="11" fontWeight="600">Zona Código</text>
                <text x="44" y="78" fill="#94A3B8" fontSize="9" fontFamily="monospace">2 activos</text>

                <rect x="160" y="30" width="110" height="70" rx="10" fill="rgba(139,92,246,0.14)" stroke="#8B5CF6" strokeWidth="1.5" />
                <text x="174" y="60" fill="#F8FAFC" fontSize="11" fontWeight="600">DevDrawer</text>
                <text x="174" y="78" fill="#C4B5FD" fontSize="9" fontFamily="monospace">en llamada</text>

                <rect x="290" y="30" width="100" height="70" rx="10" fill="rgba(52,211,153,0.12)" stroke="#34D399" strokeWidth="1.5" />
                <text x="304" y="60" fill="#F8FAFC" fontSize="11" fontWeight="600">Tablero</text>
                <text x="304" y="78" fill="#6EE7B7" fontSize="9" fontFamily="monospace">sync vivo</text>

                <path d="M 140 65 L 160 65 M 270 65 L 290 65" stroke="#38BDF8" strokeWidth="2" className="devup-flujo-linea" />
                <circle cx="85" cy="155" r="14" fill="#3B82F6" opacity="0.9" />
                <circle cx="215" cy="155" r="14" fill="#8B5CF6" opacity="0.9" />
                <circle cx="340" cy="155" r="14" fill="#34D399" opacity="0.9" />
                <text x="64" y="186" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">Tú (Dev)</text>
                <text x="190" y="186" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">Equipo IA</text>
                <text x="316" y="186" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">Cliente</text>
              </svg>
            </div>
          </div>
        </section>

        <section className="flex items-center justify-between gap-4 flex-wrap devup-bento rounded-2xl p-6">
          <div>
            <strong className="text-lg text-white block">¿Listo para abrir tu espacio en DevVerse?</strong>
            <span className="text-xs text-slate-400">Empieza gratis en Desktop y activa DevVerse compartido desde $3.99/mes.</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/precios" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-violet-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:brightness-110 transition">
              Ver planes y descargar <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link href={RUTA_REGISTRO} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-xs text-white hover:border-sky-400 transition">
              Crear cuenta
            </Link>
          </div>
        </section>
      </main>

      <FooterPublico />
    </div>
  );
}
