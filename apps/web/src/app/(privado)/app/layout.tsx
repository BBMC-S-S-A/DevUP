"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LoadingD } from "@/components/AnimacionesDevUp";
import { MusicaBar } from "@/components/spotify/MusicaBar";
import { ActiveCallBar } from "@/components/voice/ActiveCallBar";
import { ProveedorRiel } from "@/components/ui/RielOrganizaciones";
import { useSession } from "@/lib/session";
import { SpotifyProvider } from "@/lib/spotify/SpotifyProvider";
import { VoiceCallProvider } from "@/lib/voice/VoiceCallProvider";

/**
 * Guarda de sesión del lado del cliente.
 *
 * No es una medida de seguridad y no pretende serlo: quien quiera puede
 * saltársela con las herramientas del navegador. Lo que protege los datos es
 * RLS en Postgres, que devuelve cero filas a quien no tiene permiso. Esto solo
 * evita enseñar una interfaz vacía a quien no ha entrado.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="grid min-h-[100svh] place-items-center px-6">
        <LoadingD size={84} label="Comprobando sesión…" />
      </div>
    );
  }

  return (
    <VoiceCallProvider>
      <SpotifyProvider>
        <div className="devup-iris-reveal">
          <ProveedorRiel>
            <div key={pathname} className="devup-vista-enter">
              {children}
            </div>
          </ProveedorRiel>
        </div>
        <ActiveCallBar />
        {!pathname.endsWith("/dev") && <MusicaBar />}
      </SpotifyProvider>
    </VoiceCallProvider>
  );
}
