"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { toast } from "sonner";
import { LogoAnimado } from "@/components/marca/LogoAnimado";
import { Rotulo } from "@/components/ui/Superficies";
import { api, type Organization, type Workspace } from "@/lib/api";
import { leerUltimoEspacio } from "@/lib/ultimo-espacio";

/**
 * Puerta unificada `/app`:
 *   1. Si el usuario tiene un último workspace recordado, entra directo a su Panel.
 *   2. Si no, busca el primer workspace disponible de sus organizaciones y entra directo.
 *   3. Si todavía no tiene ningún workspace creado, abre `/app/organizaciones` para crearlo en 1 clic.
 */
export default function PuertaApp() {
  return (
    <Suspense fallback={<Esperando />}>
      <Puerta />
    </Suspense>
  );
}

function Puerta() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const spotify = params.get("spotify");
    if (!spotify) return;
    if (spotify === "conectado") {
      toast.success("Spotify conectado");
    } else if (spotify === "denegado") {
      toast.error("No diste permiso a Spotify");
    } else if (spotify === "estado-invalido") {
      toast.error("La conexión con Spotify caducó. Vuelve a intentarlo.");
    } else if (spotify === "fallo-canje") {
      toast.error("Spotify rechazó la conexión. Vuelve a intentarlo desde el reproductor.", {
        description: "Si acabas de recargar la página, empieza el proceso de nuevo.",
      });
    } else {
      toast.error("No se pudo conectar Spotify");
    }
  }, [params]);

  useEffect(() => {
    let vigente = true;
    const ultimo = leerUltimoEspacio();
    if (ultimo) {
      router.replace(`/app/w/${ultimo}/panel`);
      return;
    }

    void (async () => {
      try {
        const { organizations } = await api.get<{ organizations: Organization[] }>("/organizations");
        for (const org of organizations) {
          const { workspaces } = await api
            .get<{ workspaces: Workspace[] }>(`/organizations/${org.id}/workspaces`)
            .catch(() => ({ workspaces: [] as Workspace[] }));
          if (workspaces[0] && vigente) {
            router.replace(`/app/w/${workspaces[0].id}/panel`);
            return;
          }
        }
      } catch {
        // cae a /app/organizaciones
      }
      if (vigente) router.replace("/app/organizaciones");
    })();

    return () => {
      vigente = false;
    };
  }, [router]);

  return <Esperando />;
}

function Esperando() {
  return (
    <div className="grid min-h-[100svh] place-items-center px-6">
      <div className="flex flex-col items-center gap-7">
        <LogoAnimado tamano={148} />
        <Rotulo>Abriendo tu espacio</Rotulo>
      </div>
    </div>
  );
}
