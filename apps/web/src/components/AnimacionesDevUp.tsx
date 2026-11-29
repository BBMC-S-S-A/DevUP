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

export function LogoDevUpD({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <DefsGradiente id="devupLogoNav" />
      <rect x="4" y="4" width="92" height="92" rx="24" fill="#0B0F19" stroke="url(#devupLogoNav)" strokeWidth="4" />
      <path d={TRAZO_D} fill="rgba(59,130,246,0.14)" stroke="url(#devupLogoNav)" strokeWidth="8" strokeLinejoin="round" />
    </svg>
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

/** 2. Enviado: pulso/nodo viajando desde la D hacia la nube */
export function SentD({ size = 72, label = "Enviado", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 116 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebSent" />
        <path d={TRAZO_D} fill="rgba(59,130,246,0.10)" stroke="url(#devupWebSent)" strokeWidth="6.5" strokeLinejoin="round" />
        <path
          d="M 52 50 C 70 50, 82 50, 104 34"
          fill="none"
          stroke="url(#devupWebSent)"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="devup-anim-estela"
        />
        <circle cx="104" cy="34" r="5.5" fill="#38BDF8" className="devup-anim-pulso" />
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

/** 5. Invitación: dos nodos conectados por curva Bézier encendiendo la D */
export function InviteD({ size = 76, label = "Invitación enviada", className = "" }: PropsBase) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 120 100" aria-label={label} className="overflow-visible">
        <DefsGradiente id="devupWebInv" />
        <path
          d="M 16 50 C 32 24, 88 24, 104 50"
          fill="none"
          stroke="url(#devupWebInv)"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          className="devup-anim-enlace"
        />
        <circle cx="14" cy="50" r="7" fill="#3B82F6" className="devup-anim-pulso" />
        <circle cx="106" cy="50" r="7" fill="#8B5CF6" className="devup-anim-pulso" />
        <g transform="translate(27 17) scale(0.66)">
          <path d={TRAZO_D} fill="rgba(56,189,248,0.14)" stroke="url(#devupWebInv)" strokeWidth="8" strokeLinejoin="round" />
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
