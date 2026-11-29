"use client";

import type { ReactNode } from "react";

export type EstadoAnimacionD = "carga" | "enviado" | "realizado" | "compra" | "invitacion";

interface PropsBase {
  size?: number;
  label?: string;
  className?: string;
}

const TRAZO_D = "M 24 18 L 54 18 C 76 18, 84 34, 84 50 C 84 68, 74 82, 54 82 L 24 82 Z";

function DefsGradiente({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="52%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#8B5CF6" />
      </linearGradient>
    </defs>
  );
}

export function LogoDevUpD({ size = 30, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src="/devup-logo.png"
      alt="DevUP"
      width={size}
      height={size}
      className={`rounded-lg object-cover ${className}`}
    />
  );
}

/** 1. Carga: trazo luminoso recorriendo la D */
export function LoadingD({ size = 72, label = "Cargando DevUP…", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebLoad" />
        <path d={TRAZO_D} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="7" strokeLinejoin="round" />
        <path
          d={TRAZO_D}
          fill="none"
          stroke="url(#devupWebLoad)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="devup-anim-carga"
        />
      </svg>
      {label && <span className="font-mono text-xs text-slate-400">{label}</span>}
    </div>
  );
}

/** 2. Enviado: la D se transforma en un avión de papel que sale volando */
export function SentD({ size = 76, label = "Enviado", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 130 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebSent" />
        {/* Estela de vuelo */}
        <path
          d="M 16 66 C 42 64, 58 50, 96 26"
          fill="none"
          stroke="url(#devupWebSent)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray="6 5"
          className="devup-anim-estela"
        />
        {/* D base que se desvanece al despegar */}
        <g transform="translate(2 24) scale(0.48)" opacity="0.45">
          <path d={TRAZO_D} fill="rgba(59,130,246,0.12)" stroke="url(#devupWebSent)" strokeWidth="9" strokeLinejoin="round" />
        </g>
        {/* Avión de papel en vuelo */}
        <g className="devup-anim-avion">
          <path
            d="M 62 42 L 112 18 L 88 58 L 78 46 Z"
            fill="rgba(56,189,248,0.22)"
            stroke="url(#devupWebSent)"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M 112 18 L 78 46 L 76 58 L 85 49" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      </svg>
      {label && <span className="font-mono text-xs text-sky-400">{label}</span>}
    </div>
  );
}

/** 3. Realizado: la D se cierra y brota un check esmeralda */
export function DoneD({ size = 72, label = "Realizado", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebDone" />
        <path
          d={TRAZO_D}
          fill="rgba(52,211,153,0.10)"
          stroke="url(#devupWebDone)"
          strokeWidth="6.5"
          strokeLinejoin="round"
          className="devup-anim-dibujar"
        />
        <path
          d="M 38 51 L 47 60 L 66 40"
          fill="none"
          stroke="#34D399"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="devup-anim-check"
        />
      </svg>
      {label && <span className="font-mono text-xs text-emerald-400">{label}</span>}
    </div>
  );
}

/** 4. Compra / Desbloqueo: anillo gradiente + destellos */
export function CheckoutD({ size = 76, label = "Plan activado", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebPay" />
        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(139,92,246,0.22)" strokeWidth="3" />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="url(#devupWebPay)"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="devup-anim-anillo"
        />
        <g transform="translate(15 15) scale(0.7)">
          <path d={TRAZO_D} fill="rgba(139,92,246,0.16)" stroke="url(#devupWebPay)" strokeWidth="8" strokeLinejoin="round" />
        </g>
        <circle cx="84" cy="20" r="3" fill="#38BDF8" className="devup-anim-destello" />
        <circle cx="18" cy="78" r="2.5" fill="#A78BFA" className="devup-anim-destello" />
      </svg>
      {label && <span className="font-mono text-xs text-violet-300">{label}</span>}
    </div>
  );
}

/** 5. Invitación: la D se transforma en avión de papel que vuela de un PC a otro */
export function InviteD({ size = 84, label = "Invitación enviada", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 156 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebInv" />
        {/* PC origen */}
        <rect x="6" y="42" width="32" height="22" rx="4" fill="#0F172A" stroke="#3B82F6" strokeWidth="2.5" />
        <line x1="2" y1="68" x2="42" y2="68" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
        {/* PC destino */}
        <rect x="118" y="42" width="32" height="22" rx="4" fill="#0F172A" stroke="#8B5CF6" strokeWidth="2.5" />
        <line x1="114" y1="68" x2="154" y2="68" stroke="#8B5CF6" strokeWidth="3" strokeLinecap="round" />
        {/* Trayectoria curva entre ambos PCs */}
        <path
          d="M 38 46 C 58 14, 98 14, 118 46"
          fill="none"
          stroke="url(#devupWebInv)"
          strokeWidth="2.4"
          strokeDasharray="6 4"
          className="devup-anim-enlace"
        />
        {/* Avión de papel D volando entre computadores */}
        <g className="devup-anim-avion-pc">
          <path
            d="M 64 26 L 94 20 L 78 38 L 73 31 Z"
            fill="rgba(56,189,248,0.28)"
            stroke="url(#devupWebInv)"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        </g>
      </svg>
      {label && <span className="font-mono text-xs text-blue-300">{label}</span>}
    </div>
  );
}

export function EstadoAnimadoDevUp({
  estado,
  size,
  label,
  children,
}: {
  estado: EstadoAnimacionD;
  size?: number;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
      {estado === "carga" && <LoadingD size={size} label={label} />}
      {estado === "enviado" && <SentD size={size} label={label} />}
      {estado === "realizado" && <DoneD size={size} label={label} />}
      {estado === "compra" && <CheckoutD size={size} label={label} />}
      {estado === "invitacion" && <InviteD size={size} label={label} />}
      {children}
    </div>
  );
}
