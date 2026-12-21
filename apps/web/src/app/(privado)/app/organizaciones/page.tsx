"use client";

import {
  AlertTriangle,
  Building2,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Github,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  Megaphone,
  Plus,
  Search,
  Settings,
  UserRound,
  Users,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ApiError,
  type Organization,
  type PendingInvitation,
  type Workspace,
  api,
} from "@/lib/api";
import { cargarEspaciosPorOrganizacion } from "@/lib/espacios-por-organizacion";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Boton } from "@/components/ui/Boton";
import { useConfirmar } from "@/components/ui/Confirmar";
import { Desplegable, Entrada } from "@/components/ui/Field";
import { Logo } from "@/components/ui/Logo";
import { Chip, Rotulo, Tarjeta } from "@/components/ui/Superficies";
import { useCerrarSesion } from "@/components/ui/cerrar-sesion";
import { useSession } from "@/lib/session";
import { ignorar } from "@/lib/fallo";

/**
 * Ventas, búsqueda y GitHub son de la organización, no de un workspace: el
 * embudo y buscar en todo lo del equipo no son de un sitio de trabajo concreto.
 *
 * Están declarados aquí fuera y no incrustados en el JSX porque así los tres
 * son obligatoriamente el mismo control: tres enlaces escritos a mano uno
 * debajo de otro es como uno acaba con tres tamaños distintos.
 */
const ACCESOS = [
  { ruta: "buscar", icono: Search, titulo: "Buscar", pista: "En todo el equipo" },
  { ruta: "ventas", icono: TrendingUp, titulo: "Ventas", pista: "Embudo y clientes" },
  { ruta: "noticias", icono: Megaphone, titulo: "Noticias", pista: "Lo que publica el equipo" },
  { ruta: "ajustes", icono: Settings, titulo: "Ajustes", pista: "Miembros, foto y enlaces" },
] as const;

/** El rol viene en inglés de la API; aquí solo se traduce para leerlo. */
const ROLES: Record<Organization["role"], string> = {
  owner: "Propietario",
  admin: "Admin",
  member: "Miembro",
};

export default function OrganizationsPage() {
  const { user } = useSession();
  const cerrarSesion = useCerrarSesion();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [workspaces, setWorkspaces] = useState<Record<string, Workspace[]>>({});
  // Las organizaciones cuya lista de espacios no llegó. Es distinto de no
  // tener espacios, y hay que poder distinguirlo al pintar.
  const [fallaron, setFallaron] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga la lista y, por cada organización, sus espacios.
   *
   * CADA ORGANIZACIÓN AGUANTA SOLA, Y ESA ES LA GRACIA. Antes las peticiones
   * iban en un `Promise.all` sin red: una sola que fallara —un 403 de una
   * membresía que ya no está, un 500, un corte de un segundo— rechazaba el
   * conjunto, `setWorkspaces` no llegaba a ejecutarse y TODAS las
   * organizaciones se pintaban con cero espacios. No es que se viera un error:
   * es que se veía una pantalla perfectamente normal diciendo que el equipo no
   * tiene nada — y encima con el botón de crear el primero, invitando a
   * duplicar lo que sí existe.
   *
   * Fatal sigue siendo solo una cosa: que no llegue la lista de
   * organizaciones. Sin ella no hay nada que pintar.
   */
  const load = useCallback(async () => {
    let organizations: Organization[];
    try {
      ({ organizations } = await api.get<{ organizations: Organization[] }>("/organizations"));
      setError(null);
      setOrganizations(organizations);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "no se pudo cargar");
      setLoading(false);
      return;
    }

    // Una llamada por organización, a la vez. Con las tres o cuatro que tiene
    // un equipo es irrelevante; si algún día son cientos, esto pide un endpoint
    // que las devuelva juntas.
    const { espacios, fallaron } = await cargarEspaciosPorOrganizacion(
      organizations,
      async (orgId) =>
        (await api.get<{ workspaces: Workspace[] }>(`/organizations/${orgId}/workspaces`))
          .workspaces,
      (caught) => (caught instanceof ApiError ? caught.message : null),
    );
    setWorkspaces(espacios);
    setFallaron(fallaron);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Solo cuenta lo que sí llegó: sumar como cero una organización que no
  // respondió convierte la cifra de cabecera en otra mentira tranquila.
  const totalWorkspaces = Object.values(workspaces).reduce((suma, lista) => suma + lista.length, 0);

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      {/* Cabecera de cabina: identidad a la izquierda, mandos a la derecha y una
          fila de cifras debajo. La rejilla va en una capa aparte para que su
          máscara radial no recorte también el texto. */}
      {/* SIN `overflow-hidden` EN LA TARJETA A PROPÓSITO: lo llevaba para que la
          rejilla de fondo no se saliera de las esquinas redondeadas, y de paso
          recortaba el panel de notificaciones — que tiene que poder abrirse
          por encima del resto de la pantalla. El recorte se aísla en su propio
          envoltorio, del tamaño exacto de la rejilla y nada más. */}
      <Tarjeta className="relative mb-8 px-5 py-5">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden>
          <div className="rejilla absolute inset-0" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Logo size={44} animated />
            <div className="min-w-0">
              <Rotulo className="block">Centro de mando</Rotulo>
              <h1 className="mt-0.5 text-xl font-semibold">DevUP</h1>
              <p className="mt-1 truncate font-mono text-[11px] text-muted">{user?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <NotificationBell />
            {/* Pregunta antes, como los otros dos caminos de salida. Aquí
                llamaba a `signOut()` directo: un clic y fuera. */}
            <Boton
              variante="secundario"
              tamano="sm"
              icono={<LogOut size={14} />}
              onClick={() => void cerrarSesion()}
            >
              Salir
            </Boton>
          </div>
        </div>

        {!loading && (
          <div className="relative mt-5 flex items-end gap-8 border-t border-line/70 pt-4">
            <Cifra etiqueta="Organizaciones" valor={organizations.length} />
            <Cifra etiqueta="Workspaces" valor={totalWorkspaces} />
          </div>
        )}
      </Tarjeta>

      {error && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="space-y-4" role="status" aria-label="Cargando organizaciones">
          <EsqueletoOrganizacion />
          <EsqueletoOrganizacion />
        </div>
      ) : (
        <div className="space-y-4">
          {organizations.map((org, index) => {
            const lista = workspaces[org.id] ?? [];
            const fallo = fallaron[org.id];
            return (
              <Tarjeta
                key={org.id}
                className="devup-entrada overflow-hidden"
                // El índice va topado: sin esto la organización número veinte
                // entraría más de un segundo tarde y parecería que falla.
                style={{ "--retraso": `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
              >
                {/* Cabecera de instrumento */}
                <header className="filo-luz flex flex-wrap items-center gap-x-3 gap-y-2 bg-raised/30 px-4 py-3.5">
                  <InsigniaOrganizacion organization={org} />
                  <div className="min-w-0 flex-1">
                    <Rotulo className="block">Organización</Rotulo>
                    <h2 className="mt-0.5 truncate text-base font-semibold">{org.name}</h2>
                  </div>
                  <span className="font-mono text-[11px] text-faint">/{org.slug}</span>
                  {/* El rol, en gris también cuando eres dueño: es una
                      etiqueta de estado, no una acción ni dónde estás, y salía
                      morada en la cabecera de cada organización. */}
                  <Chip>{ROLES[org.role]}</Chip>
                </header>

                <div className="grid gap-2 border-b border-line/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
                  {ACCESOS.map(({ ruta, icono: Icono, titulo, pista }) => (
                    <Link
                      key={ruta}
                      href={`/app/o/${org.id}/${ruta}`}
                      className="presionable group flex items-center gap-2.5 rounded-xl border border-line bg-raised/40 px-3 py-2.5 hover:border-accent/40 hover:bg-accent-soft/40"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-canvas/70 text-muted transition-colors duration-[160ms] group-hover:border-accent/40 group-hover:text-accent">
                        <Icono size={15} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-display text-xs font-semibold tracking-wide text-ink">
                          {titulo}
                        </span>
                        <span className="block truncate text-[11px] text-faint">{pista}</span>
                      </span>
                    </Link>
                  ))}
                </div>

                <div className="p-3">
                  <div className="mb-2 flex items-center gap-2 px-1">
                    <Rotulo>Workspaces</Rotulo>
                    <span className="font-mono text-[10px] tabular-nums text-faint">
                      {fallo ? "—" : lista.length}
                    </span>
                    <span className="h-px flex-1 bg-line/70" aria-hidden />
                  </div>

                  <div className="space-y-1.5">
                    {/* Esta organización no contestó. Se dice, y no se ofrece
                        crear nada: el botón de «nuevo workspace» encima de una
                        lista que no llegó es como se acaban creando dos veces
                        los mismos espacios. */}
                    {fallo && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2.5 text-sm text-danger">
                        <AlertTriangle size={15} className="shrink-0" />
                        <span className="min-w-0 flex-1">
                          No se pudieron cargar sus espacios. Los de las demás organizaciones
                          sí están.
                          {/* El motivo del servidor va aparte y en bruto:
                              incrustarlo en la frase la deja mal escrita en
                              cuanto el texto no encaja con la gramática. */}
                          <span className="mt-0.5 block font-mono text-[10px] text-danger/70">
                            {fallo}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void load()}
                          className="presionable rounded-lg border border-danger/30 px-2.5 py-1 text-xs font-medium hover:bg-danger/15"
                        >
                          Reintentar
                        </button>
                      </div>
                    )}

                    {!fallo && lista.length === 0 && (
                      <div className="rounded-xl border border-accent/30 bg-accent-soft/30 px-3.5 py-3 text-xs text-muted">
                        Crea un workspace en <strong className="text-ink">{org.name}</strong> para abrir el
                        Dashboard completo: <strong className="text-ink">Tablero/Gantt, Chat y Llamadas (DevCall), Cerebro .md, GitHub, Infraestructura y Zona Dev</strong>.
                      </div>
                    )}

                    {lista.map((workspace) => (
                      <Link
                        key={workspace.id}
                        href={`/app/w/${workspace.id}/panel`}
                        className="presionable group flex items-center gap-3 rounded-xl border border-line/70 bg-surface/60 px-3 py-2.5 hover:border-line-strong hover:bg-raised"
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-canvas/60 text-faint transition-colors duration-[160ms] group-hover:text-accent">
                          {workspace.visibility === "personal" ? (
                            <UserRound size={14} />
                          ) : (
                            <Users size={14} />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm">{workspace.name}</span>
                        {workspace.visibility === "personal" && <Chip>Personal</Chip>}
                        <ChevronRight
                          size={15}
                          className="shrink-0 text-faint transition-transform duration-[160ms] group-hover:translate-x-0.5"
                        />
                      </Link>
                    ))}

                    {!fallo && <NewWorkspace organizationId={org.id} onCreated={load} />}
                  </div>
                </div>

                {org.role !== "member" && (
                  <div className="border-t border-line/60 px-3 py-3">
                    <Invitaciones organizationId={org.id} workspaces={lista} />
                  </div>
                )}
              </Tarjeta>
            );
          })}

          <NewOrganization onCreated={load} hasAny={organizations.length > 0} />
        </div>
      )}
    </main>
  );
}

/**
 * La chapa con la inicial se sustituye por la foto real en cuanto hay una.
 * Pide la URL firmada solo si `logoKey` viene puesto —la mayoría de
 * organizaciones no tendrán foto todavía— para no gastar una petición por
 * tarjeta sin necesidad.
 */
function InsigniaOrganizacion({ organization }: { organization: Organization }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!organization.logoKey) {
      setUrl(null);
      return;
    }
    let cancelado = false;
    void api
      .get<{ url: string | null }>(`/organizations/${organization.id}/logo-url`)
      .then((respuesta) => {
        if (!cancelado) setUrl(respuesta.url);
      })
      // Sin logo queda la chapa con la inicial, que ya distingue. Es de los
      // fallos que de verdad no cambian nada.
      .catch(ignorar("no se pudo cargar el logo de la organización"));
    return () => {
      cancelado = true;
    };
  }, [organization.id, organization.logoKey]);

  return (
    // La inicial en gris: esta chapa sale en TODAS las organizaciones, así
    // que teñirla de acento no distinguía ninguna. Ver la regla al final de
    // globals.css.
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-line-strong bg-canvas/60 text-muted">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Building2 size={16} />
      )}
    </span>
  );
}

/** Cifra de instrumento. Va con cero delante para que no baile de ancho al
 *  pasar de 9 a 10, que es lo que hace que un contador parezca un aguja suelta. */
function Cifra({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div>
      <Rotulo className="block">{etiqueta}</Rotulo>
      <p className="texto-plasma mt-1 font-mono text-2xl font-semibold tabular-nums">
        {String(valor).padStart(2, "0")}
      </p>
    </div>
  );
}

/** El hueco de una tarjeta mientras carga, con su forma real: un esqueleto que
 *  no se parece a lo que va a llegar solo consigue que la página dé un salto. */
function EsqueletoOrganizacion() {
  return (
    <Tarjeta className="overflow-hidden" aria-hidden>
      <div className="flex items-center gap-3 bg-raised/30 px-4 py-3.5">
        <div className="devup-esqueleto size-9 rounded-xl" />
        <div className="space-y-2">
          <div className="devup-esqueleto h-2.5 w-32 rounded-full" />
          <div className="devup-esqueleto h-2 w-20 rounded-full" />
        </div>
      </div>
      <div className="grid gap-2 border-t border-line/60 p-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="devup-esqueleto h-[52px] rounded-xl" />
        ))}
      </div>
      <div className="space-y-1.5 p-3">
        <div className="devup-esqueleto h-11 rounded-xl" />
        <div className="devup-esqueleto h-11 rounded-xl" />
      </div>
    </Tarjeta>
  );
}

/**
 * Invitar gente y ver las invitaciones vivas.
 *
 * Solo para quien administra: la API lo comprueba igualmente dentro de
 * `create_invitation`, esto solo evita enseñar un botón que va a fallar.
 */
function Invitaciones({
  organizationId,
  workspaces,
}: {
  organizationId: string;
  workspaces: Workspace[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [pendientes, setPendientes] = useState<PendingInvitation[]>([]);
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<"member" | "admin">("member");
  // Vacío = toda la organización. Los personales no salen: a un workspace
  // personal no se invita a nadie, es de una sola persona por definición.
  const [workspaceId, setWorkspaceId] = useState("");
  const compartidos = workspaces.filter((w) => w.visibility === "shared");
  const [busy, setBusy] = useState(false);
  // Mientras el dominio de correo no esté verificado, el enlace es la vía
  // fiable: se enseña aquí para que quien invita lo mande por su cuenta.
  const [enlace, setEnlace] = useState<string | null>(null);
  /** El código corto, que se enseña UNA vez: en la base solo queda su hash. */
  const [codigo, setCodigo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const confirmar = useConfirmar();

  const cargar = useCallback(async () => {
    const { invitations } = await api
      .get<{ invitations: PendingInvitation[] }>(`/organizations/${organizationId}/invitations`)
      .catch(() => ({ invitations: [] }));
    setPendientes(invitations.filter((i) => !i.acceptedAt));
  }, [organizationId]);

  useEffect(() => {
    if (abierto) void cargar();
  }, [abierto, cargar]);

  if (!abierto) {
    return (
      <Boton
        variante="fantasma"
        tamano="sm"
        icono={<Mail size={13} />}
        onClick={() => setAbierto(true)}
      >
        Invitar a alguien
      </Boton>
    );
  }

  return (
    <div className="devup-entrada rounded-xl border border-line bg-canvas/40 p-3">
      <div className="mb-2.5 flex items-center gap-2">
        <Rotulo>Invitaciones</Rotulo>
        <span className="h-px flex-1 bg-line/70" aria-hidden />
      </div>

      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          try {
            const { url, codigo } = await api.post<{ sent: boolean; url: string; codigo: string }>(
              `/organizations/${organizationId}/invitations`,
              { email, role: rol, workspaceId: workspaceId || null },
            );
            setEnlace(url);
            setCodigo(codigo);
            setCopiado(false);
            toast.success(`Invitación creada para ${email}`);
            setEmail("");
            await cargar();
          } catch (caught) {
            toast.error(caught instanceof ApiError ? caught.message : "no se pudo invitar");
          } finally {
            setBusy(false);
          }
        }}
        className="flex flex-wrap gap-2"
      >
        <Entrada
          autoFocus
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="correo@empresa.com"
          className="min-w-48 flex-1"
        />
        <Desplegable
          value={rol}
          onChange={(event) => setRol(event.target.value as "member" | "admin")}
          aria-label="Rol de la invitación"
        >
          {/* El fondo va en cada opción: el desplegable nativo de Windows lo
              pinta blanco si no se le dice otra cosa. */}
          <option className="bg-surface" value="member">
            Miembro
          </option>
          <option className="bg-surface" value="admin">
            Administrador
          </option>
        </Desplegable>
        {compartidos.length > 0 && (
          <Desplegable
            value={workspaceId}
            onChange={(event) => setWorkspaceId(event.target.value)}
            aria-label="A dónde entra"
          >
            <option className="bg-surface" value="">
              Toda la organización
            </option>
            {compartidos.map((workspace) => (
              <option className="bg-surface" key={workspace.id} value={workspace.id}>
                Solo «{workspace.name}»
              </option>
            ))}
          </Desplegable>
        )}
        <Boton type="submit" variante="primario" cargando={busy}>
          Enviar
        </Boton>
        <Boton
          type="button"
          variante="fantasma"
          onClick={() => {
            setAbierto(false);
            setEnlace(null);
          }}
        >
          Cerrar
        </Boton>
      </form>

      {/* EL CÓDIGO, PARA DICTARLO. Va antes que el enlace porque es lo que
          se usa cuando se está hablando con la persona: el enlace se manda
          por escrito, el código se dice. Y se enseña UNA sola vez — en la
          base solo queda su hash, igual que el token. */}
      {codigo && (
        <div className="devup-entrada mt-3 rounded-lg border border-accent/30 bg-accent-soft/30 px-2.5 py-2">
          <div className="flex items-center gap-2">
            <KeyRound size={13} className="shrink-0 text-accent" />
            <span className="flex-1 font-mono text-sm tracking-[0.2em] text-ink">{codigo}</span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(codigo);
                toast.success("Código copiado");
              }}
              className="presionable flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-wider text-accent hover:bg-accent/10"
            >
              <Copy size={12} /> Copiar
            </button>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-faint">
            Para dictarlo por teléfono. Caduca en 24 horas y solo se enseña ahora: si se
            pierde, vuelve a invitar.
          </p>
        </div>
      )}

      {enlace && (
        <div className="devup-entrada mt-3 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft/30 px-2.5 py-2">
          <Link2 size={13} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">
            {enlace}
          </span>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(enlace);
              setCopiado(true);
              toast.success("Enlace copiado");
            }}
            className="presionable flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-wider text-accent hover:bg-accent/10"
          >
            {copiado ? <Check size={12} /> : <Copy size={12} />}
            {copiado ? "Copiado" : "Copiar"}
          </button>
        </div>
      )}

      {pendientes.length > 0 && (
        <ul className="mt-3 space-y-1">
          {pendientes.map((invitacion) => (
            <li
              key={invitacion.id}
              className="flex items-center gap-2 rounded-lg border border-line/60 bg-surface/60 px-2.5 py-1.5"
            >
              <Mail size={12} className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">
                {invitacion.email}
              </span>
              {invitacion.workspaceName && <Chip tono="accent">{invitacion.workspaceName}</Chip>}
              <Chip>{invitacion.role}</Chip>
              <button
                type="button"
                onClick={async () => {
                  // Revocar es irreversible: el enlace que ya se mandó queda
                  // muerto y hay que invitar otra vez. El diálogo nombra el
                  // correo concreto porque en una lista de cuatro
                  // invitaciones pendientes, «¿estás seguro?» no dice cuál se
                  // está a punto de tirar — y el botón de al lado también
                  // dice «Revocar».
                  const seguro = await confirmar({
                    titulo: `¿Revocar la invitación de ${invitacion.email}?`,
                    descripcion:
                      "El enlace que ya se envió dejará de funcionar. Para volver a invitar a esta persona habrá que mandarle uno nuevo.",
                    accion: "Revocar",
                    peligro: true,
                  });
                  if (!seguro) return;
                  try {
                    await api.delete(`/invitations/${invitacion.id}`);
                    toast.success("Invitación revocada");
                    await cargar();
                  } catch (caught) {
                    toast.error(caught instanceof ApiError ? caught.message : "no se pudo revocar");
                  }
                }}
                className="presionable shrink-0 rounded-lg px-2 py-1 font-display text-[10px] font-semibold uppercase tracking-wider text-faint hover:bg-danger/10 hover:text-danger"
              >
                Revocar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewWorkspace({
  organizationId,
  onCreated,
}: {
  organizationId: string;
  onCreated: () => Promise<void>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"shared" | "personal">("shared");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="presionable flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-faint hover:border-accent/40 hover:bg-accent-soft/20 hover:text-muted"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-dashed border-line">
          <Plus size={14} />
        </span>
        Nuevo workspace
      </button>
    );
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          // La API ya siembra un canal «general» con un mensaje de
          // orientación (ver workspaces.ts). Entrar directo ahí en vez de
          // quedarse en la lista es la diferencia entre crear un workspace y
          // empezar a usarlo: sin esto, quedaba un clic más para encontrar la
          // tarjeta recién creada y entrar.
          const { workspace, generalChannelId } = await api.post<{
            workspace: { id: string };
            generalChannelId: string;
          }>(`/organizations/${organizationId}/workspaces`, { name, visibility });
          toast.success(`Workspace «${name}» creado`);
          router.push(`/app/w/${workspace.id}/c/${generalChannelId}`);
        } catch (caught) {
          toast.error(caught instanceof ApiError ? caught.message : "no se pudo crear el workspace");
          setBusy(false);
        }
      }}
      className="devup-entrada space-y-2 rounded-xl border border-accent/25 bg-canvas/40 p-3"
    >
      <div className="flex gap-2">
        <Entrada
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre del workspace"
          className="flex-1"
        />
        <Boton
          type="submit"
          variante="primario"
          cargando={busy}
          disabled={name.trim().length === 0}
        >
          Crear
        </Boton>
      </div>

      <div className="flex gap-1.5">
        {(
          [
            ["shared", <Users key="s" size={13} />, "De equipo", "Lo ve toda la organización"],
            ["personal", <UserRound key="p" size={13} />, "Personal", "Solo lo ves tú"],
          ] as const
        ).map(([value, icon, label, hint]) => (
          <button
            key={value}
            type="button"
            onClick={() => setVisibility(value)}
            title={hint}
            aria-pressed={visibility === value}
            className={`presionable flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 font-display text-xs font-medium ${
              visibility === value
                ? "border-accent/40 bg-accent-soft text-accent shadow-[0_0_16px_-6px_rgb(124_58_237/0.8)]"
                : "border-line text-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {/* Antes explicaba también el caso límite —«ni siquiera quien administra
          la organización»— en el primer formulario que ve alguien recién
          registrado. Es verdad y sigue estando en la API, pero es una excepción
          para explicar después, no la frase que decide si trabajar solo o en
          equipo. */}
      <p className="text-[11px] leading-relaxed text-muted">
        {visibility === "personal"
          ? "Solo tú lo ves: tus archivos, canales y tareas quedan aparte del resto del equipo."
          : "Todo el equipo lo ve y puede usarlo."}
      </p>
    </form>
  );
}

function NewOrganization({
  onCreated,
  hasAny,
}: {
  onCreated: () => Promise<void>;
  hasAny: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(!hasAny);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="presionable flex w-full items-center gap-2.5 rounded-2xl border border-dashed border-line px-4 py-4 text-sm text-faint hover:border-accent/40 hover:bg-accent-soft/20 hover:text-muted"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-dashed border-line">
          <Plus size={16} />
        </span>
        Nueva organización
      </button>
    );
  }

  return (
    <Tarjeta className="relative overflow-hidden p-5">
      <div className="rejilla pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative">
        <Rotulo className="block">Nueva</Rotulo>
        <h2 className="mt-0.5 text-base font-semibold">Organización</h2>
        {/* «Es la frontera de aislamiento» era la primera frase técnica que
            veía alguien recién registrado, antes de haber escrito nada.
            El hecho sigue siendo cierto y sigue siendo real —lo hace RLS,
            no esta frase— pero aquí solo hace falta decir qué gana quien
            lo crea, en su propio idioma. */}
        <p className="mb-4 mt-1.5 max-w-md text-xs leading-relaxed text-muted">
          Aquí vivirán vuestros canales, archivos y tareas — a salvo de cualquier otra
          organización, aunque compartáis el mismo DevUP.
        </p>

        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            setBusy(true);
            try {
              const created = await api.post<{ organization?: Organization }>("/organizations", { name, slug });
              toast.success(`Organización «${name}» creada`);
              const orgIdNueva = created?.organization?.id;
              if (orgIdNueva) {
                try {
                  const ws = await api.post<{ workspace: Workspace }>(`/organizations/${orgIdNueva}/workspaces`, {
                    name: name.trim(),
                    visibility: "shared",
                  });
                  if (ws?.workspace?.id) {
                    setName("");
                    setSlug("");
                    setOpen(false);
                    router.push(`/app/w/${ws.workspace.id}/panel`);
                    return;
                  }
                } catch {
                  // si falla auto-crear el workspace, se recarga la lista normal
                }
              }
              setName("");
              setSlug("");
              setOpen(false);
              await onCreated();
            } catch (caught) {
              setError(caught instanceof ApiError ? caught.message : "no se pudo crear");
            } finally {
              setBusy(false);
            }
          }}
          className="max-w-md space-y-3"
        >
          <label className="block">
            <Rotulo className="mb-1.5 block">Nombre</Rotulo>
            <Entrada
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                // El identificador se propone a partir del nombre, pero se puede
                // editar: es lo que aparece en las URL y no debería cambiar luego.
                setSlug(
                  event.target.value
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-+|-+$/g, "")
                    .slice(0, 40),
                );
              }}
              placeholder="Equipo de producto"
            />
          </label>

          <label className="block">
            <Rotulo className="mb-1.5 block">Identificador</Rotulo>
            <Entrada
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="equipo-de-producto"
              className="font-mono"
            />
          </label>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-danger">
              <AlertTriangle size={12} className="shrink-0" />
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <Boton
              type="submit"
              variante="primario"
              cargando={busy}
              disabled={name.trim().length === 0}
            >
              Crear organización
            </Boton>
            {hasAny && (
              <Boton type="button" variante="fantasma" onClick={() => setOpen(false)}>
                Cancelar
              </Boton>
            )}
          </div>
        </form>
      </div>
    </Tarjeta>
  );
}
