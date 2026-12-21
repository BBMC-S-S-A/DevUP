"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type PestanaModulo = {
  href: string;
  label: string;
  /** Navegación dura (`<a>`) cuando el destino exige cabeceras COOP/COEP (ej. `/dev`). */
  duro?: boolean;
};

export function resolverGrupoModulo(
  workspaceId: string,
  pathname: string,
  conReposAlojados = false,
): { titulo: string; pestanas: PestanaModulo[] } | null {
  const base = `/app/w/${workspaceId}`;

  const grupos: Array<{ titulo: string; rutas: string[]; pestanas: PestanaModulo[] }> = [
    {
      titulo: "Resumen",
      rutas: [`${base}/panel`, `${base}/mesa`],
      pestanas: [
        { href: `${base}/panel`, label: "Resumen ejecutivo" },
        { href: `${base}/mesa`, label: "Mesa dividida" },
      ],
    },
    {
      titulo: "Plan",
      rutas: [`${base}/board`, `${base}/categorias`],
      pestanas: [
        { href: `${base}/board`, label: "Kanban y Gantt" },
        { href: `${base}/categorias`, label: "Ramas de trabajo" },
      ],
    },
    {
      titulo: "Cerebro y archivos",
      rutas: [`${base}/cerebro`, `${base}/archivos`],
      pestanas: [
        { href: `${base}/cerebro`, label: "Cerebro .md" },
        { href: `${base}/archivos`, label: "Archivos" },
      ],
    },
    {
      titulo: "Código y Dev",
      rutas: [`${base}/github`, `${base}/repositorios`, `${base}/base-de-datos`, `${base}/dev`],
      pestanas: [
        { href: `${base}/github`, label: "Repositorios y GitHub" },
        ...(conReposAlojados ? [{ href: `${base}/repositorios`, label: "Repos alojados" }] : []),
        { href: `${base}/base-de-datos`, label: "Base de datos" },
        { href: `${base}/dev`, label: "Zona Dev", duro: true },
      ],
    },
    {
      titulo: "Arquitectura",
      rutas: [`${base}/infraestructura`, `${base}/integraciones`, `${base}/red`],
      pestanas: [
        { href: `${base}/infraestructura`, label: "Diagrama y Reqs" },
        { href: `${base}/integraciones`, label: "Integraciones" },
        { href: `${base}/red`, label: "Red de enlaces" },
      ],
    },
    {
      titulo: "Pulso y auditoría",
      rutas: [`${base}/actividad`, `${base}/sesiones`, `${base}/auditoria`],
      pestanas: [
        { href: `${base}/actividad`, label: "Actividad reciente" },
        { href: `${base}/sesiones`, label: "Sesiones IA" },
        { href: `${base}/auditoria`, label: "Auditoría" },
      ],
    },
    {
      titulo: "Ajustes",
      rutas: [`${base}/ajustes`, `${base}/instalacion`],
      pestanas: [
        { href: `${base}/ajustes`, label: "Configuración" },
        { href: `${base}/instalacion`, label: "Diagnóstico" },
      ],
    },
  ];

  for (const g of grupos) {
    if (g.rutas.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
      return { titulo: g.titulo, pestanas: g.pestanas };
    }
  }
  return null;
}

/**
 * Barra compacta de sub-pestañas para los módulos consolidados del workspace.
 * Vive en `WorkspaceLayout` para evitar repetirla en cada página y mantener
 * una transición instantánea entre sub-vistas relacionadas.
 */
export function SubNavegacionModulo({
  workspaceId,
  conReposAlojados = false,
}: {
  workspaceId: string;
  conReposAlojados?: boolean;
}) {
  const pathname = usePathname();
  if (pathname.endsWith("/dev")) return null;

  const grupo = resolverGrupoModulo(workspaceId, pathname, conReposAlojados);
  if (!grupo || grupo.pestanas.length < 2) return null;

  return (
    <div className="sticky top-0 z-20 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-6 py-2.5">
        <span className="mr-1 shrink-0 font-display text-[11px] font-semibold uppercase tracking-wider text-faint">
          {grupo.titulo}
        </span>
        <nav aria-label={`Vistas de ${grupo.titulo}`} className="flex items-center gap-1">
          {grupo.pestanas.map((p) => {
            const activa = pathname === p.href || pathname.startsWith(`${p.href}/`);
            const cls = `presionable shrink-0 rounded-full border px-3 py-1 text-xs transition-colors ${
              activa
                ? "border-accent/50 bg-accent-soft/70 font-semibold text-accent-bright"
                : "border-transparent text-muted hover:border-line hover:bg-raised/60 hover:text-ink"
            }`;
            if (p.duro) {
              return (
                <a key={p.href} href={p.href} className={cls}>
                  {p.label}
                </a>
              );
            }
            return (
              <Link key={p.href} href={p.href} aria-current={activa ? "page" : undefined} className={cls}>
                {p.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
