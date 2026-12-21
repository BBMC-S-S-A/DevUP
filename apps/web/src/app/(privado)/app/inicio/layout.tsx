"use client";

import { Building2, Home, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Armazon } from "@/components/ui/Armazon";
import { ItemNav } from "@/components/ui/ItemNav";
import { Logo } from "@/components/ui/Logo";
import { MenuDeUsuario } from "@/components/ui/MenuDeUsuario";
import { Chip, Rotulo } from "@/components/ui/Superficies";
import { type Organization, type Workspace, api } from "@/lib/api";

/**
 * Armazón de la portada personal (`/app/inicio`).
 *
 * Antes `/app/inicio` no tenía barra lateral propia: al entrar con 0 o 1
 * organización, el riel izquierdo también se ocultaba y la pantalla quedaba
 * aislada sin navegación hacia organizaciones, workspaces ni menú de usuario.
 * Con este layout comparte el mismo <Armazon> cristal del resto de DevUP.
 */
export default function InicioLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [organizaciones, setOrganizaciones] = useState<Organization[]>([]);
  const [espaciosPorOrg, setEspaciosPorOrg] = useState<Record<string, Workspace[]>>({});
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const { organizations } = await api.get<{ organizations: Organization[] }>("/organizations");
        if (!vigente) return;
        setOrganizaciones(organizations);

        const mapa: Record<string, Workspace[]> = {};
        await Promise.all(
          organizations.map(async (org) => {
            const { workspaces } = await api
              .get<{ workspaces: Workspace[] }>(`/organizations/${org.id}/workspaces`)
              .catch(() => ({ workspaces: [] as Workspace[] }));
            mapa[org.id] = workspaces;
          }),
        );
        if (vigente) setEspaciosPorOrg(mapa);
      } catch {
        // la página interna maneja sus propios errores de red
      } finally {
        if (vigente) setCargando(false);
      }
    })();

    return () => {
      vigente = false;
    };
  }, []);

  const primeraOrgId = organizaciones[0]?.id;

  return (
    <Armazon
      titulo="Inicio"
      barra={
        <>
          <header className="filo-luz shrink-0 px-4 pb-3.5 pt-4">
            <Link href="/app/inicio" className="flex items-center gap-2.5">
              <Logo size={24} />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-ink">DevUP</p>
                <p className="truncate text-[10px] text-faint">Centro de mando</p>
              </div>
            </Link>
          </header>

          <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
            <div className="capa space-y-0.5 rounded-2xl p-1.5">
              <ItemNav href="/app/inicio" icono={<Home size={14} />} indice={0} activo={pathname === "/app/inicio"}>
                Inicio
              </ItemNav>
              <ItemNav
                href="/app/organizaciones"
                icono={<Building2 size={14} />}
                indice={1}
                activo={pathname === "/app/organizaciones"}
              >
                Organizaciones
              </ItemNav>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between px-3">
                <Rotulo>Tus espacios</Rotulo>
                {organizaciones.length > 0 && (
                  <Chip tono="neutro" className="border-none px-0 text-faint">
                    {Object.values(espaciosPorOrg).reduce((acc, lista) => acc + lista.length, 0)}
                  </Chip>
                )}
              </div>

              {cargando ? (
                <p className="px-3 text-[11px] text-faint">Cargando espacios…</p>
              ) : organizaciones.length === 0 ? (
                <div className="px-2">
                  <Link
                    href="/app/organizaciones"
                    className="presionable flex items-center gap-2 rounded-xl border border-dashed border-line-strong
                      bg-canvas/50 px-3 py-2 text-xs text-muted hover:border-accent hover:text-ink"
                  >
                    <Plus size={13} className="shrink-0 text-accent" />
                    Crear organización y workspace
                  </Link>
                </div>
              ) : (
                organizaciones.map((org, orgIdx) => {
                  const lista = espaciosPorOrg[org.id] ?? [];
                  return (
                    <div key={org.id} className="space-y-0.5">
                      <Link
                        href={`/app/o/${org.id}`}
                        className="flex items-center justify-between gap-2 px-3 py-1 text-[11px] font-medium text-muted hover:text-accent-bright"
                      >
                        <span className="truncate">{org.name}</span>
                        <span className="text-[10px] text-faint">{lista.length}</span>
                      </Link>
                      {lista.length === 0 ? (
                        <Link
                          href={`/app/o/${org.id}`}
                          className="mx-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-faint hover:bg-raised hover:text-ink"
                        >
                          <Plus size={11} />
                          Crear workspace
                        </Link>
                      ) : (
                        lista.map((w, i) => (
                          <ItemNav
                            key={w.id}
                            href={`/app/w/${w.id}/panel`}
                            icono={
                              w.visibility === "personal" ? (
                                <UserRound size={13} />
                              ) : (
                                <span aria-hidden className="text-faint">#</span>
                              )
                            }
                            indice={2 + orgIdx * 4 + i}
                            activo={false}
                          >
                            {w.name}
                          </ItemNav>
                        ))
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </nav>

          <footer className="relative shrink-0 px-3 py-3">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-px
                bg-gradient-to-r from-transparent via-line-strong to-transparent"
            />
            <div className="flex items-center gap-2">
              <MenuDeUsuario orgId={primeraOrgId} />
              <NotificationBell />
            </div>
          </footer>
        </>
      }
    >
      {children}
    </Armazon>
  );
}
