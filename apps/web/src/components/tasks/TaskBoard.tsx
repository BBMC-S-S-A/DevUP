"use client";

import {
  AlertTriangle,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  KanbanSquare,
  GitBranch,
  Paperclip,
  Plus,
  ShieldCheck,
  CircleCheck,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as EventoDeTecla,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { fechaCorta, hoyLocal, iniciales } from "@/lib/fechas";
import { Avatar } from "@/components/perfil/Avatar";
import { trasQuienInsertar } from "@/lib/tablero-teclado";
import {
  ApiError,
  type AreaDeTablero,
  type BoardColumn,
  type OrganizationMember,
  type Tag,
  type Task,
  type TipoDeTarea,
  api,
} from "@/lib/api";
import { FichaDeTarea, FormularioDeEvidencia, type CamposDeFicha } from "./FichaDeTarea";
import { IconoDeTipo, TIPO_EN_PALABRAS, tonoDePrioridad } from "./ficha";
import { TagBadge } from "@/components/files/TagBadge";
import { AdjuntosTarea } from "./AdjuntosTarea";
import { HistorialDeTarea } from "./HistorialDeTarea";
import { uploadFile } from "@/lib/files/upload";
import { Boton } from "@/components/ui/Boton";
import { Dialogo, EstadoVacio, Rotulo, Tarjeta } from "@/components/ui/Superficies";
import { useConfirmar } from "@/components/ui/Confirmar";
import { useAvisosDelEspacio } from "@/lib/workspace-feed";
import { AreaTexto, Desplegable } from "@/components/ui/Field";
import { invalidar, useRecurso } from "@/lib/datos";

/** Tono del vencimiento: vencido grita, hoy avisa, el resto solo informa. */
function tonoVencimiento(dueDate: string, hoy: string): string {
  const dia = dueDate.slice(0, 10);
  if (dia < hoy) return "border-danger/40 bg-danger/10 text-danger";
  if (dia === hoy) return "border-warn/40 bg-warn/10 text-warn";
  return "border-line text-muted";
}

function esTagDeFase(nombre: string): boolean {
  return /^(fase[-_\s]|base$|sprint[-_\s])/i.test(nombre.trim());
}

function detectarFaseDeTarea(task: Task): string {
  const tagFase = task.tags.find((t) => esTagDeFase(t.name));
  if (tagFase) return tagFase.name.toLowerCase();
  const match = task.title.match(/^\[\s*(Base|Fase\s+[A-Z0-9-]+|Sprint\s+[0-9]+)\s*\]/i);
  if (match) return match[1]!.toLowerCase().replace(/\s+/g, "-");
  return "sin-fase";
}

function etiquetaBonitaFase(clave: string): string {
  if (clave === "sin-fase") return "Sin fase";
  if (clave === "base") return "Base";
  return clave
    .split("-")
    .map((p, idx) => (idx === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p.toUpperCase()))
    .join(" ");
}

/**
 * Tablero de tareas del workspace.
 *
 * El arrastre va con la API nativa de HTML5 en vez de una librería: mover
 * tarjetas entre columnas es lo único que hace falta, y una dependencia más
 * para eso no se paga sola.
 *
 * Al soltar se actualiza el estado local antes de llamar a la API. Si la
 * llamada falla se recarga el tablero entero y la tarjeta vuelve a su sitio:
 * es más honesto que dejarla donde el usuario la soltó fingiendo que se
 * guardó.
 *
 * Lo visual del arrastre se apoya en tres señales y no en una: la tarjeta que
 * viaja se levanta, la columna de destino enciende su borde, y una línea de luz
 * marca el hueco exacto donde va a caer. Esa última es la única forma de que la
 * posición entre dos tarjetas —lo que el servidor guarda como posición
 * fraccional— sea algo que se vea antes de soltar y no una sorpresa después.
 */
export function TaskBoard({
  workspaceId,
  organizationId,
  repoFiltro = "",
  faseFiltro = "",
}: {
  workspaceId: string;
  organizationId: string;
  repoFiltro?: string;
  faseFiltro?: string;
}) {
  /**
   * El tablero, ya por la capa de datos.
   *
   * LO QUE SE GANA, Y NO ES SOLO MENOS CÓDIGO: al volver de otra pantalla el
   * tablero aparece puesto en vez de en blanco medio segundo, dos componentes
   * que pidan la misma clave piden una sola vez, y al volver a la pestaña se
   * comprueba solo. Antes esto eran tres `useState`, un `load` y un efecto en
   * cada pantalla que quisiera lo mismo.
   */
  const claveTablero = `/workspaces/${workspaceId}/board`;
  const tablero = useRecurso<{ columns: BoardColumn[]; categories: AreaDeTablero[] }>(claveTablero);
  const equipo = useRecurso<{ members: OrganizationMember[] }>(
    `/organizations/${organizationId}/members`,
  );
  const etiquetas = useRecurso<{ tags: Tag[] }>(`/organizations/${organizationId}/tags`);

  /**
   * El tablero tal y como se está viendo MIENTRAS una acción va por la red.
   *
   * POR QUÉ HACE FALTA UNA CAPA ENCIMA DE LA CACHÉ. Arrastrar una tarjeta tiene
   * que verse en el sitio nuevo antes de que el servidor conteste; si no, la
   * tarjeta se queda quieta medio segundo y el arrastre se siente roto. Eso es
   * estado local por definición: no es lo que el servidor dice, es lo que
   * estamos apostando a que va a decir.
   *
   * Se suelta en cuanto llega la respuesta de verdad (`useEffect` de abajo), y
   * esa es la regla que lo hace seguro: **lo optimista nunca sobrevive a un
   * dato fresco**. Si la apuesta era mala, el servidor gana sin que nadie
   * tenga que acordarse de deshacerla.
   */
  const [optimista, setOptimista] = useState<BoardColumn[] | null>(null);
  const servidor = tablero.datos?.columns;
  useEffect(() => {
    if (servidor) setOptimista(null);
  }, [servidor]);

  const columns = optimista ?? servidor ?? [];
  const areas = tablero.datos?.categories ?? [];
  const members = equipo.datos?.members ?? [];
  const tags = etiquetas.datos?.tags ?? [];
  const loading = tablero.cargando;
  const error = tablero.error;

  /** Cambia lo que se ve ahora, sin tocar lo que dice el servidor. */
  const pintar = (cambio: (previas: BoardColumn[]) => BoardColumn[]) =>
    setOptimista((previas) => cambio(previas ?? servidor ?? []));

  /** Vuelve a pedir el tablero y suelta lo optimista. Es lo que se llama
   *  después de cualquier escritura que no se haya pintado a mano. */
  const load = useCallback(async () => {
    setOptimista(null);
    await tablero.recargar();
  }, [tablero]);

  /**
   * Por qué área se está mirando el tablero, o `null` por todas.
   *
   * ES UN FILTRO Y NO UNA AGRUPACIÓN, y es la decisión de esta pantalla. Agrupar
   * por área dentro de cada columna partiría el tablero en una cuadrícula de
   * áreas × columnas donde arrastrar una tarjeta ya no significa una sola cosa
   * —¿la cambio de estado, o de área?— y donde el tablero deja de leerse de un
   * vistazo, que era justo para lo que servían las áreas. Filtrando, el tablero
   * sigue siendo el tablero y se puede mirar «solo lo de DevVerse» en un clic.
   */
  const [area, setArea] = useState<string | null>(null);
  const [open, setOpen] = useState<Task | null>(null);
  /** Columna donde se está creando una tarea, si es que se está creando. */
  const [creandoEn, setCreandoEn] = useState<{ id: string; nombre: string } | null>(null);
  const dragging = useRef<{ taskId: string; fromColumn: string } | null>(null);
  /** Cuál fue la última tarjeta movida con el teclado, para devolverle el foco
   *  cuando `drop` ya ha limpiado `dragging`. */
  const ultimaMovida = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  // Estado puramente visual del arrastre: qué tarjeta está en el aire y detrás
  // de cuál caería si se soltara ahora. No interviene en el movimiento — eso lo
  // sigue decidiendo `dragging` y el `afterTaskId` que se pasa a `drop`.
  const [enElAire, setEnElAire] = useState<string | null>(null);
  const [huecoTras, setHuecoTras] = useState<string | null>(null);
  /** Qué columna se está renombrando ahora mismo, si alguna. */
  const [renombrando, setRenombrando] = useState<string | null>(null);
  /**
   * Categorías seleccionadas. Vacío = todas.
   *
   * EN MEMORIA Y NO GUARDADO, a propósito. Un filtro que sobrevive a la recarga
   * se convierte en «mis tareas desaparecieron» la próxima vez que se abra el
   * tablero sin acordarse de que estaba puesto. Mientras no haya un sitio donde
   * se vea con claridad qué filtro hay activo desde fuera, se olvida al salir.
   */
  const [categorias, setCategorias] = useState<string[]>([]);
  const [fasesAbiertasHecho, setFasesAbiertasHecho] = useState<Record<string, boolean>>({});

  /**
   * El tablero se repinta cuando lo cambia otra persona —o un agente por MCP—
   * sin que haya que recargar. `tasks.ts` era la única ruta de escritura que
   * no avisaba a nadie: la escritura ocurría y la tarjeta se quedaba donde
   * estaba, así que parecía que el agente no había hecho nada.
   *
   * Se engancha al `load` de arriba —el de la capa de datos— y no al que traía
   * el tronco: la forma de cargar es la del camino B, el aviso en vivo es del
   * tronco, y las dos cosas son independientes.
   */
  useAvisosDelEspacio(workspaceId, "board-change", load);

  const confirmarEnTablero = useConfirmar();

  /**
   * Renombrar una columna.
   *
   * `PATCH /columns/:id` acepta el nombre desde que se escribió y **no lo
   * llamaba nadie**: una columna mal escrita se quedaba así para siempre, o
   * había que borrarla con sus tareas dentro y rehacerla. Ahora que una columna
   * puede además significar «aquí se termina», cómo se llama importa más.
   *
   * Se edita EN EL SITIO y no en un diálogo: renombrar una columna es cambiar
   * una palabra, y abrir una ventana encima para eso interrumpe más de lo que
   * ayuda. Un `prompt` del navegador habría sido más corto de escribir y se ve
   * como lo que es — una pieza de otra aplicación metida dentro de esta.
   */
  const renombrarColumna = async (column: BoardColumn, propuesto: string) => {
    const nombre = propuesto.trim();
    if (!nombre || nombre === column.name) return;
    pintar((previas) => previas.map((c) => (c.id === column.id ? { ...c, name: nombre } : c)));
    try {
      await api.patch(`/columns/${column.id}`, { name: nombre });
      invalidar(claveTablero);
    } catch {
      pintar((previas) =>
        previas.map((c) => (c.id === column.id ? { ...c, name: column.name } : c)),
      );
      toast.error("no se pudo renombrar la columna");
    }
  };

  /**
   * Borrar una columna, con sus tareas dentro.
   *
   * `DELETE /columns/:id` tampoco lo llamaba nadie, así que una columna creada
   * por error no se podía quitar. La ruta avisa en su comentario de que las
   * tareas caen por la cascada de la clave foránea y de que «la interfaz avisa
   * antes» — esa interfaz no existía, y aquí está: se dice cuántas tareas se
   * lleva por delante, porque «¿eliminar columna?» no deja claro que se borra
   * también lo que hay dentro.
   */
  const borrarColumna = async (column: BoardColumn) => {
    const cuantas = column.tasks.length;
    const ok = await confirmarEnTablero({
      titulo: `¿Eliminar la columna «${column.name}»?`,
      descripcion:
        cuantas > 0
          ? cuantas === 1
            ? "Se borra también la tarea que tiene dentro. No se puede deshacer."
            : `Se borran también sus ${cuantas} tareas. No se puede deshacer.`
          : "Está vacía, así que no se pierde ninguna tarea.",
      accion: "Eliminar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/columns/${column.id}`);
      await load();
    } catch {
      toast.error("no se pudo eliminar la columna");
    }
  };

  /**
   * Marca o desmarca una columna como «aquí se termina».
   *
   * Optimista y sin recargar el tablero: es un interruptor y devolverlo a su
   * sitio si falla se nota menos que esperar una vuelta entera de la red para
   * ver moverse un icono.
   */
  const marcarTerminal = async (column: BoardColumn) => {
    const valor = !column.isTerminal;
    pintar((previas) =>
      previas.map((c) => (c.id === column.id ? { ...c, isTerminal: valor } : c)),
    );
    try {
      await api.patch(`/columns/${column.id}`, { isTerminal: valor });
      invalidar(claveTablero);
    } catch {
      pintar((previas) =>
        previas.map((c) => (c.id === column.id ? { ...c, isTerminal: !valor } : c)),
      );
      toast.error("no se pudo cambiar la columna");
    }
  };

  const drop = async (columnId: string, afterTaskId: string | null) => {
    const info = dragging.current;
    dragging.current = null;
    setDropTarget(null);
    setEnElAire(null);
    setHuecoTras(null);
    if (!info) return;

    // Movimiento optimista: la tarjeta salta donde se soltó y la petición va
    // detrás.
    pintar((current) => {
      const task = current.flatMap((c) => c.tasks).find((t) => t.id === info.taskId);
      if (!task) return current;
      return current.map((column) => {
        const without = column.tasks.filter((t) => t.id !== info.taskId);
        if (column.id !== columnId) return { ...column, tasks: without };
        const index = afterTaskId ? without.findIndex((t) => t.id === afterTaskId) + 1 : 0;
        return {
          ...column,
          tasks: [...without.slice(0, index), { ...task, columnId }, ...without.slice(index)],
        };
      });
    });

    try {
      await api.post(`/tasks/${info.taskId}/move`, { columnId, afterTaskId });
      // INVALIDAR AUNQUE HAYA SALIDO BIEN, y es lo que el cambio a la caché
      // obliga a recordar: antes `columns` era estado local y moría con la
      // pantalla, así que pintar a mano bastaba. Ahora lo que se pintó vive
      // encima de algo GUARDADO, y si no se marca viejo, volver al tablero
      // dentro de la ventana de frescura enseñaría el orden de antes del
      // arrastre. Lo optimista sigue en pantalla hasta que llegue lo fresco.
      invalidar(claveTablero);
    } catch {
      // La apuesta salió mal: se suelta lo optimista y manda el servidor. Un
      // aviso flotante y no un cartel fijo, siguiendo la regla: el error de un
      // CAMPO va junto al campo; el de una ACCIÓN, flotando.
      toast.error("no se pudo mover la tarjeta");
      await load();
    }
  };

  /**
   * Lo último que hizo el teclado, para contarlo.
   *
   * NO ES UN ADORNO DE ACCESIBILIDAD. Arrastrar con el ratón se explica solo:
   * la tarjeta va detrás del cursor y aterriza donde la sueltas. Moverla con el
   * teclado no: salta a otra columna que puede estar fuera de la pantalla, y
   * sin decirlo el efecto es que la tarjeta desaparece. Va en un
   * `role="status"`, así que lo lee un lector de pantalla y además se ve.
   */
  const [avisoTeclado, setAvisoTeclado] = useState<string | null>(null);

  /**
   * Devolver el foco a la tarjeta después de moverla.
   *
   * Al moverse, React vuelve a pintar la columna y el botón que tenía el foco
   * deja de existir: el foco se caería al `body` y la siguiente pulsación no
   * iría a ninguna parte. Sin esto, mover una tarjeta dos columnas seguidas
   * sería imposible — y mover de una en una es justo lo que se hace.
   *
   * VA AQUÍ ARRIBA, Y NO JUNTO AL `return` QUE LO USA. Estaba debajo del
   * `if (loading) return`, y eso tumbaba la pantalla entera: mientras carga, el
   * componente sale antes y este efecto no llega a registrarse; cuando el
   * tablero llega, sí. React cuenta los hooks de cada render y ve uno de más —
   * es el error #310, «se renderizaron más hooks que en el render anterior»,
   * que no avisa en desarrollo con datos ya cacheados y revienta en producción
   * en la primera carga de verdad.
   *
   * La regla que lo evita es que no haya NINGÚN hook por debajo de un `return`
   * condicional; por eso el efecto sube y el `return` se queda debajo.
   */
  useEffect(() => {
    if (!avisoTeclado) return;
    const id = ultimaMovida.current;
    if (!id) return;
    // Se limpia al devolver el foco, y no después. Sin esto el efecto también
    // corre con cada recarga del tablero —`columns` está en las dependencias
    // porque hay que esperar a que el botón nuevo exista— y le robaría el foco
    // a quien estuviera en otra parte de la pantalla medio minuto más tarde.
    ultimaMovida.current = null;
    document.querySelector<HTMLButtonElement>(`[data-tarea="${id}"]`)?.focus();
  }, [avisoTeclado, columns]);

  if (loading) return <TableroEsqueleto />;

  const hoy = hoyLocal();
  const anioActual = hoy.slice(0, 4);
  // El medidor de cada columna se lee contra la columna más cargada: dice de un
  // vistazo dónde se está acumulando el trabajo, que es la pregunta que se le
  // hace a un tablero desde lejos.
  // DOS EJES QUE SE CRUZAN, Y SE CRUZAN CON «Y». El área dice DÓNDE VIVE la
  // tarea —una sola, con dueño— y las etiquetas dicen QUÉ LA CRUZA —varias,
  // sin dueño—. Entre etiquetas se suma («enséñame urgente o deuda»); entre el
  // área y las etiquetas se multiplica («de DevVerse, lo urgente»). Sumarlo
  // todo haría que elegir un área ENSANCHARA el tablero, que es lo contrario
  // de lo que hace un filtro.
  //
  // Y se aplica ANTES de contar: si no, el medidor de carga y los contadores
  // de cada columna seguirían hablando del tablero entero mientras la pantalla
  // enseña un trozo — un tablero diciendo «7» encima de una columna con dos
  // tarjetas. Todo lo de debajo trabaja sobre `visibles`.
  const faseNorm = faseFiltro.trim().toLowerCase();
  const repoNorm = repoFiltro.trim().toLowerCase();

  const filtra = (t: Task) =>
    (area === null || t.categoryId === area) &&
    (categorias.length === 0 || t.tags.some((g) => categorias.includes(g.id))) &&
    (!repoNorm || (t.repoSlug || "").toLowerCase() === repoNorm) &&
    (!faseNorm ||
      t.tags.some((g) => g.name.toLowerCase() === faseNorm) ||
      (t.repoSlug || "").toLowerCase() === faseNorm ||
      (faseNorm === "general" && !t.repoSlug && t.tags.length === 0));

  const visibles =
    area === null && categorias.length === 0 && !repoNorm && !faseNorm
      ? columns
      : columns.map((c) => ({ ...c, tasks: c.tasks.filter(filtra) }));

  const carga = visibles.reduce((maximo, columna) => Math.max(maximo, columna.tasks.length), 0);

  /**
   * Mover una tarjeta con el teclado.
   *
   * POR QUÉ EXISTE. Hasta ahora una tarjeta solo se movía arrastrando, así que
   * para quien no usa ratón —o no puede— mover una tarjeta no existía. Es la
   * acción principal de un tablero: dejarla detrás del ratón deja gente fuera
   * de la herramienta, no de un adorno.
   *
   * POR QUÉ `Ctrl` Y NO LAS FLECHAS SOLAS. Las flechas tienen que seguir
   * desplazando el tablero y llevando el foco de una tarjeta a otra; si además
   * movieran la tarjeta, no habría forma de recorrerlo sin desordenarlo. Y no
   * `Alt`, que en el navegador es atrás y adelante.
   *
   * REUTILIZA `drop` ENTERO en vez de mover la tarjeta por su cuenta, y eso es
   * lo que importa aquí: ahí ya viven el movimiento optimista, el aviso de
   * fallo y la vuelta atrás recargando el tablero. Una segunda copia de eso
   * divergiría el día que alguien arregle solo una de las dos.
   */
  function moverConTeclado(
    evento: EventoDeTecla<HTMLButtonElement>,
    taskId: string,
    columnaId: string,
  ): void {
    if (!evento.ctrlKey && !evento.metaKey) return;
    const paso: -1 | 1 | undefined = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[
      evento.key
    ] as -1 | 1 | undefined;
    if (paso === undefined) return;
    evento.preventDefault();

    const iColumna = visibles.findIndex((c) => c.id === columnaId);
    const columna = visibles[iColumna];
    if (!columna) return;
    const iTarea = columna.tasks.findIndex((t) => t.id === taskId);
    if (iTarea < 0) return;
    const titulo = columna.tasks[iTarea]!.title;

    // `drop` toma la tarjeta de `dragging`, igual que al arrastrar — y lo
    // limpia en su primera línea, así que el foco se recuerda aparte.
    dragging.current = { taskId, fromColumn: columnaId };
    ultimaMovida.current = taskId;
    const nada = () => {
      dragging.current = null;
    };

    if (evento.key === "ArrowUp" || evento.key === "ArrowDown") {
      // `undefined` es «no hay a dónde ir», y es distinto de `null`, que sí es
      // un movimiento: arriba del todo. Ver `trasQuienInsertar`.
      const tras = trasQuienInsertar(
        columna.tasks.map((t) => t.id),
        iTarea,
        paso,
      );
      if (tras === undefined) {
        nada();
        setAvisoTeclado(
          paso === -1 ? "Ya es la primera de su columna" : "Ya es la última de su columna",
        );
        return;
      }
      void drop(columnaId, tras);
      setAvisoTeclado(`«${titulo}» ahora es la ${iTarea + paso + 1}.ª de ${columna.name}`);
      return;
    }

    const otra = visibles[iColumna + paso];
    if (!otra) {
      nada();
      // Decirlo en vez de callarse: sin esto, pulsar en la última columna no
      // hace nada y no se sabe si la tecla no funciona o si no hay a dónde ir.
      setAvisoTeclado(paso === 1 ? "Ya está en la última columna" : "Ya está en la primera columna");
      return;
    }
    // Al cambiar de columna entra arriba, SIEMPRE. Es una promesa que se puede
    // decir en una frase, y «donde estaba» no significa nada entre dos columnas
    // de distinta longitud.
    void drop(otra.id, null);
    setAvisoTeclado(`«${titulo}» movida a ${otra.name}, arriba`);
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Lo que acaba de pasar al mover con el teclado. `role="status"` y no un
          aviso flotante: esto tiene que llegar a un lector de pantalla, y a la
          vez quedarse quieto en un sitio donde se pueda volver a leer. Se ve
          solo cuando hay algo que decir, así que no gasta un renglón en vacío. */}
      {avisoTeclado && (
        <p
          role="status"
          className="shrink-0 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11px] text-muted"
        >
          {avisoTeclado}
        </p>
      )}
      {error && (
        <p className="flex shrink-0 items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          <AlertTriangle size={13} className="shrink-0" />
          {error}
        </p>
      )}

      {/* UNA SOLA BARRA CON LOS DOS EJES, y no dos barras apiladas. Dos filas
          de chips encima de un tablero es la forma más rápida de que nadie use
          ninguna de las dos: ocupan la altura de una columna entera y no se
          distingue cuál hace qué. Aquí van en la misma fila, cada grupo con su
          rótulo, y envuelven cuando no caben. */}
      {(areas.length > 0 || tags.length > 0) && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5">
          {areas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Rotulo className="mr-0.5">Área</Rotulo>
              <BotonDeArea activa={area === null} onClick={() => setArea(null)}>
                Todas
                <span className="ml-1.5 font-mono tabular-nums opacity-60">
                  {columns.reduce((n, c) => n + c.tasks.length, 0)}
                </span>
              </BotonDeArea>
              {areas.map((a) => (
                <BotonDeArea key={a.id} activa={area === a.id} onClick={() => setArea(a.id)}>
                  {a.name}
                  {/* Quién la lleva, en el propio filtro: es la mitad de lo que
                      un área significa, y esconderlo obliga a abrir los ajustes
                      para contestar «¿de quién es esto?». */}
                  {a.ownerName && <span className="ml-1.5 opacity-60">{a.ownerName}</span>}
                  <span className="ml-1.5 font-mono tabular-nums opacity-60">{a.tareas ?? 0}</span>
                </BotonDeArea>
              ))}
            </div>
          )}

          <BarraCategorias
            tags={tags}
            columnas={columns}
            elegidas={categorias}
            onElegir={setCategorias}
            organizationId={organizationId}
            onCreada={load}
          />
        </div>
      )}

      {columns.length === 0 ? (
        <EstadoVacio
          icono={<KanbanSquare size={20} />}
          titulo="El tablero está vacío"
          pista="Una columna es un estado por el que pasa el trabajo: pendiente, en curso, hecho. Empieza por uno."
          accion={<NewColumn workspaceId={workspaceId} onCreated={load} compacto />}
        />
      ) : (
        /* `snap-x snap-mandatory`: al desplazar a lo ancho se aterriza en el
           canto de una columna, no a mitad de dos. En pantalla ancha no cambia
           nada —caben todas y no hay desplazamiento—; en una estrecha es la
           diferencia entre pasar de columna y quedarse leyendo dos mitades.

           NO SE TOCA EL ANCHO de la columna, y lo comprobé antes de dejarlo:
           19rem sobre una ventana de 375 px deja la columna entera más 55 px de
           la siguiente asomando, que es justo lo que hace falta —una columna
           legible y la señal de que hay más—. Y por debajo de 768 px la barra
           lateral ya se vuelve cajón, así que el tablero recibe la pantalla
           completa. */
        <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
          {visibles.map((column, indice) => {
            const sobrevolada = dropTarget === column.id;

            return (
              // `flotante`: el tablero se escribió (a18d42f) antes de que
              // existieran los tokens de Sala y se quedó con el material
              // opaco de siempre, que corta la atmósfera justo donde empieza
              // cada columna. El resto de la composición del mock —el punto
              // de estado por columna, el contador en mono, la barra de
              // carga— ya es la de aquí, no la del mock: no hacía falta
              // rehacerla, solo dejarla flotar.
              <Tarjeta
                key={column.id}
                flotante
                viva={sobrevolada}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDropTarget(column.id);
                  setHuecoTras(null);
                }}
                onDragLeave={() =>
                  setDropTarget((current) => (current === column.id ? null : current))
                }
                onDrop={(event) => {
                  event.preventDefault();
                  void drop(column.id, null);
                }}
                className="devup-entrada relative flex h-full w-[19rem] shrink-0 snap-start flex-col overflow-hidden"
                style={{ "--retraso": `${Math.min(indice, 8) * 50}ms` } as CSSProperties}
              >
                {/* El lavado de acento sobre toda la columna al sobrevolarla:
                    el borde solo se ve por los cantos y con seis columnas en
                    pantalla hace falta que el destino se reconozca de golpe. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-accent/[0.07] transition-opacity duration-[var(--dur-hover)] ease-[var(--ease-out)] motion-reduce:transition-none"
                  style={{ opacity: sobrevolada ? 1 : 0 }}
                />

                <header className="relative flex items-center gap-2 px-3.5 pb-2.5 pt-3">
                  <span
                    aria-hidden
                    className={`size-1.5 shrink-0 rounded-full transition-colors duration-[var(--dur-hover)] ${
                      sobrevolada ? "bg-accent" : "bg-line-strong"
                    }`}
                  />
                  {renombrando === column.id ? (
                    <input
                      autoFocus
                      defaultValue={column.name}
                      maxLength={40}
                      aria-label="Nombre de la columna"
                      onBlur={(e) => {
                        setRenombrando(null);
                        void renombrarColumna(column, e.target.value);
                      }}
                      onKeyDown={(e) => {
                        // Intro guarda y Escape cancela, que es lo que espera
                        // cualquiera que haya renombrado algo alguna vez. El
                        // guardado real lo hace `onBlur`, y quitar el foco es
                        // lo que hacen las dos teclas.
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          e.currentTarget.value = column.name;
                          e.currentTarget.blur();
                        }
                      }}
                      className="min-w-0 flex-1 rounded-md border border-accent/50 bg-canvas px-1.5
                        py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.18em]
                        text-ink outline-none"
                    />
                  ) : (
                    <h3
                      onDoubleClick={() => setRenombrando(column.id)}
                      title="Doble clic para renombrar"
                      className="min-w-0 flex-1 truncate font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-muted"
                    >
                      {column.name}
                    </h3>
                  )}
                  {/* Que esta columna cierra tareas se dice aquí y se cambia
                      aquí. Antes «hecho» era solo el nombre que alguien
                      escribió, y nada del producto podía leerlo: el MCP
                      devolvía las terminadas al preguntar qué queda pendiente.
                      Es un botón y no un ajuste escondido porque es la clase
                      de cosa que hay que poder corregir en el sitio — la
                      migración la adivina por el nombre y puede fallar. */}
                  <button
                    type="button"
                    onClick={() => void marcarTerminal(column)}
                    title={
                      column.isTerminal
                        ? "Las tareas que llegan aquí cuentan como terminadas. Pulsa para quitarlo."
                        : "Marcar esta columna como «terminadas»"
                    }
                    aria-pressed={column.isTerminal}
                    className={`presionable shrink-0 rounded-lg p-0.5 transition-colors ${
                      column.isTerminal
                        ? "text-live"
                        : "text-line-strong hover:text-muted"
                    }`}
                  >
                    <CircleCheck size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenombrando(column.id)}
                    title="Renombrar la columna"
                    aria-label={`Renombrar «${column.name}»`}
                    className="presionable shrink-0 rounded-lg p-0.5 text-line-strong
                      transition-colors hover:text-muted"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void borrarColumna(column)}
                    title="Eliminar la columna"
                    aria-label={`Eliminar «${column.name}»`}
                    className="presionable shrink-0 rounded-lg p-0.5 text-line-strong
                      transition-colors hover:text-danger"
                  >
                    <Trash2 size={12} />
                  </button>
                  <span className="shrink-0 rounded-lg border border-line bg-canvas/60 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted">
                    {column.tasks.length}
                  </span>
                </header>

                {/* Medidor de carga. Se escala en lugar de cambiar de ancho:
                    animar `width` obliga al navegador a recalcular la columna
                    entera en cada fotograma.

                    EN GRIS Y NO EN ACENTO, que es lo que era. Esta barra sale
                    en TODAS las columnas: un degradado morado repetido cuatro
                    veces no dirige la mirada a ninguna parte, solo gasta el
                    color que debería marcar dónde estás. Ver la regla del
                    acento al final de globals.css. */}
                <div className="relative h-0.5 w-full shrink-0 bg-line/60">
                  <div
                    className="h-full origin-left bg-line-strong transition-transform duration-[var(--dur-panel)] ease-[var(--ease-out)] motion-reduce:transition-none"
                    style={{ transform: `scaleX(${carga ? column.tasks.length / carga : 0})` }}
                  />
                </div>

                <ul className="relative min-h-0 flex-1 space-y-2 overflow-y-auto px-2.5 py-2.5">
                  {column.tasks.length === 0 && (
                    <li
                      className={`grid h-20 place-items-center rounded-xl border border-dashed text-[11px] transition-colors duration-[var(--dur-hover)] ${
                        sobrevolada ? "border-accent/50 text-accent" : "border-line text-faint"
                      }`}
                    >
                      {sobrevolada ? "Soltar aquí" : "Sin tareas"}
                    </li>
                  )}

                  {(() => {
                    const renderizarTarjeta = (task: Task, posicion: number, ocultarFaseClave?: string) => {
                      const viajando = enElAire === task.id;
                      const marcaArriba = sobrevolada && huecoTras === null && posicion === 0;
                      const marcaAbajo = sobrevolada && huecoTras === task.id && !viajando;
                      const prioridad = tonoDePrioridad(task.prioridad);
                      const areaDe = task.categoryId
                        ? areas.find((a) => a.id === task.categoryId)
                        : undefined;
                      const repoNorm = (task.repoSlug || "").toLowerCase();
                      const tagsVisibles = task.tags.filter((tg) => {
                        const n = tg.name.toLowerCase();
                        if (repoNorm && n === repoNorm) return false;
                        if (ocultarFaseClave && n === ocultarFaseClave) return false;
                        return true;
                      });

                      return (
                        <li
                          key={task.id}
                          draggable
                          onDragStart={() => {
                            dragging.current = { taskId: task.id, fromColumn: column.id };
                            requestAnimationFrame(() => setEnElAire(task.id));
                          }}
                          onDragEnd={() => {
                            setEnElAire(null);
                            setHuecoTras(null);
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            void drop(column.id, task.id);
                          }}
                          onDragOver={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setDropTarget(column.id);
                            setHuecoTras(task.id);
                          }}
                          className="devup-entrada relative"
                        >
                          {marcaArriba && <Hueco lado="arriba" />}

                          <button
                            type="button"
                            onClick={() => setOpen(task)}
                            data-tarea={task.id}
                            onKeyDown={(evento) => moverConTeclado(evento, task.id, column.id)}
                            title="Abrir para editar · arrastrar, o Ctrl con las flechas, para moverla"
                            className={`capa block w-full cursor-grab rounded-xl p-2.5 text-left
                              transition-[transform,opacity,filter] duration-[var(--dur-hover)] ease-[var(--ease-out)]
                              hover:brightness-125 active:cursor-grabbing motion-reduce:transition-none
                              ${viajando ? "panel-vivo scale-[1.03] opacity-45" : ""}`}
                          >
                            <span
                              className={`block text-[13px] font-medium leading-snug ${
                                column.isTerminal ? "text-muted line-through" : "text-ink"
                              }`}
                            >
                              {task.title}
                            </span>

                            {(task.tipo || prioridad || areaDe) && (
                              <span className="mt-1.5 flex flex-wrap items-center gap-1">
                                {prioridad && (
                                  <span
                                    className={`inline-flex items-center rounded-full border px-1.5 py-0.5
                                      font-display text-[9px] font-semibold uppercase tracking-wider ${prioridad.clase}`}
                                  >
                                    {prioridad.texto}
                                  </span>
                                )}
                                {task.tipo && (
                                  <span
                                    title={TIPO_EN_PALABRAS[task.tipo]}
                                    className="inline-flex items-center gap-1 text-[10px] text-faint"
                                  >
                                    <IconoDeTipo tipo={task.tipo} size={10} />
                                    {TIPO_EN_PALABRAS[task.tipo]}
                                  </span>
                                )}
                                {areaDe && (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                                    <span className="size-1.5 rounded-full bg-line-strong" />
                                    {areaDe.name}
                                  </span>
                                )}
                              </span>
                            )}

                            {(tagsVisibles.length > 0 ||
                              task.adjuntos > 0 ||
                              task.ramas.length > 0 ||
                              task.evidencias > 0 ||
                              Boolean(task.repoSlug) ||
                              (Array.isArray(task.checklist) && task.checklist.length > 0)) && (
                              <span className="mt-2 flex flex-wrap items-center gap-1">
                                {task.repoSlug && (
                                  <span
                                    title={`Repositorio: ${task.repoSlug}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent-soft/45 px-1.5 py-0.5 font-mono text-[10px] text-accent"
                                  >
                                    <GitBranch size={9} className="shrink-0" />
                                    {task.repoSlug}
                                  </span>
                                )}
                                {Array.isArray(task.checklist) && task.checklist.length > 0 && (
                                  <span
                                    title="Avance de subtareas"
                                    className="inline-flex items-center gap-1 rounded-full border border-live/35 bg-live/10 px-1.5 py-0.5 font-mono text-[10px] text-live"
                                  >
                                    <CheckSquare size={9} className="shrink-0" />
                                    {task.checklist.filter((c) => c.hecha).length}/{task.checklist.length}
                                  </span>
                                )}
                                {tagsVisibles.map((tag) => (
                                  <TagBadge key={tag.id} tag={tag} />
                                ))}
                                {task.adjuntos > 0 && (
                                  <span
                                    title={`${task.adjuntos} ${task.adjuntos === 1 ? "adjunto" : "adjuntos"}`}
                                    className="inline-flex items-center gap-1 text-[10px] text-faint"
                                  >
                                    <Paperclip size={10} className="shrink-0" />
                                    <span className="font-mono tabular-nums">{task.adjuntos}</span>
                                  </span>
                                )}
                                {task.ramas[0] && (
                                  <span
                                    title={task.ramas.map((r) => r.nombre).join("\n")}
                                    className="inline-flex min-w-0 items-center gap-1 text-[10px] text-faint"
                                  >
                                    <GitBranch size={10} className="shrink-0" />
                                    <span className="max-w-[9rem] truncate font-mono">
                                      {task.ramas[0].nombre}
                                    </span>
                                    {task.ramas.length > 1 && <span>+{task.ramas.length - 1}</span>}
                                  </span>
                                )}
                                {task.evidencias > 0 && (
                                  <span
                                    title={`${task.evidencias} ${task.evidencias === 1 ? "prueba" : "pruebas"} de que se hizo`}
                                    className="inline-flex items-center gap-1 text-[10px] text-live"
                                  >
                                    <ShieldCheck size={10} className="shrink-0" />
                                    <span className="font-mono tabular-nums">{task.evidencias}</span>
                                  </span>
                                )}
                              </span>
                            )}

                            <span className="mt-2.5 flex items-center gap-2">
                              {task.assigneeName ? (
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <Avatar
                                    userId={task.assigneeId}
                                    nombre={task.assigneeName}
                                    tamano={20}
                                  />
                                  <span className="truncate text-[11px] text-muted">
                                    {task.assigneeName}
                                  </span>
                                </span>
                              ) : (
                                <span className="flex min-w-0 items-center gap-1.5 text-faint">
                                  <span className="grid size-5 shrink-0 place-items-center rounded-full border border-dashed border-line-strong">
                                    <UserPlus size={10} />
                                  </span>
                                  <span className="truncate text-[11px]">Sin responsable</span>
                                </span>
                              )}
                              {task.dueDate && (
                                <span
                                  className={`ml-auto flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-0.5 font-mono text-[10px] tabular-nums
                                    ${tonoVencimiento(task.dueDate, hoy)}`}
                                >
                                  <CalendarClock size={10} />
                                  {fechaCorta(task.dueDate, anioActual)}
                                </span>
                              )}
                            </span>
                          </button>

                          {marcaAbajo && <Hueco lado="abajo" />}
                        </li>
                      );
                    };

                    // En columnas terminales con muchas tareas («Hecho»), agrupar
                    // por fase en acordeones colapsables para evitar listas infinitas.
                    const agruparHechas = column.isTerminal && column.tasks.length > 6;
                    if (!agruparHechas) {
                      return column.tasks.map((task, posicion) => renderizarTarjeta(task, posicion));
                    }

                    const mapa = new Map<string, Task[]>();
                    for (const t of column.tasks) {
                      const clave = detectarFaseDeTarea(t);
                      const arr = mapa.get(clave) ?? [];
                      arr.push(t);
                      mapa.set(clave, arr);
                    }
                    // Orden descendente (Fase G arriba, Base abajo) para ver lo más reciente primero.
                    const grupos = [...mapa.entries()].sort(([a], [b]) => {
                      if (a === "sin-fase") return 1;
                      if (b === "sin-fase") return -1;
                      if (a === "base") return 1;
                      if (b === "base") return -1;
                      return b.localeCompare(a, "es");
                    });

                    const hayAlgunaAbierta = grupos.some(([clave]) =>
                      fasesAbiertasHecho[`${column.id}:${clave}`] ?? Boolean(faseFiltro),
                    );

                    return (
                      <>
                        <li className="flex items-center justify-between px-1 pb-0.5 text-[10px] text-faint">
                          <span>Agrupado en {grupos.length} fases</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next: Record<string, boolean> = { ...fasesAbiertasHecho };
                              for (const [clave] of grupos) {
                                next[`${column.id}:${clave}`] = !hayAlgunaAbierta;
                              }
                              setFasesAbiertasHecho(next);
                            }}
                            className="cursor-pointer font-mono text-accent hover:underline"
                          >
                            {hayAlgunaAbierta ? "Contraer todo" : "Expandir todo"}
                          </button>
                        </li>
                        {grupos.map(([clave, tareasGrupo]) => {
                          const keyEstado = `${column.id}:${clave}`;
                          const abierta = fasesAbiertasHecho[keyEstado] ?? Boolean(faseFiltro);
                          return (
                            <li key={keyEstado} className="rounded-xl border border-line/80 bg-canvas/45">
                              <button
                                type="button"
                                onClick={() =>
                                  setFasesAbiertasHecho((prev) => ({
                                    ...prev,
                                    [keyEstado]: !abierta,
                                  }))
                                }
                                aria-expanded={abierta}
                                className="flex w-full items-center gap-2 px-2.5 py-2 text-left transition hover:bg-raised/40"
                              >
                                <ChevronDown
                                  size={12}
                                  className={`shrink-0 text-faint transition-transform ${
                                    abierta ? "rotate-0" : "-rotate-90"
                                  }`}
                                />
                                <CircleCheck size={12} className="shrink-0 text-live" />
                                <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink">
                                  {etiquetaBonitaFase(clave)}
                                </span>
                                <span className="shrink-0 rounded-md border border-line bg-raised/70 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted">
                                  {tareasGrupo.length}
                                </span>
                              </button>
                              {abierta && (
                                <ul className="space-y-2 border-t border-line/60 p-2">
                                  {tareasGrupo.map((task, idx) => renderizarTarjeta(task, idx, clave))}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </>
                    );
                  })()}
                </ul>

                <div className="relative shrink-0 border-t border-line/70 p-2">
                  <NewTask onAbrir={() => setCreandoEn({ id: column.id, nombre: column.name })} />
                </div>
              </Tarjeta>
            );
          })}

          <NewColumn workspaceId={workspaceId} onCreated={load} />
        </div>
      )}

      {(open || creandoEn) && (
        <TaskDialog
          // La clave obliga a montar de nuevo al cambiar de tarea o de columna:
          // los campos del formulario se inician del `task`, y sin esto abrir
          // otra tarea reutilizaría el estado de la anterior.
          key={open?.id ?? `nueva:${creandoEn?.id}`}
          task={open}
          esTerminal={open ? Boolean(columns.find((c) => c.id === open.columnId)?.isTerminal) : false}
          crearEn={open ? null : creandoEn}
          workspaceId={workspaceId}
          members={members}
          tags={tags}
          areas={areas}
          anioActual={anioActual}
          onRecargar={async () => {
            // Las ramas y la evidencia se guardan solas, así que hay que
            // refrescar las dos cosas: el tablero —de eso se encarga ya la
            // caché— y la tarjeta abierta, que el tablero no trae entera.
            // Sin lo segundo, el diálogo seguiría enseñando la lista de antes
            // y parecería que no se guardó nada.
            invalidar(claveTablero);
            if (open) {
              const { task: completa } = await api.get<{ task: Task }>(`/tasks/${open.id}`);
              setOpen(completa);
            }
          }}
          onClose={() => {
            setOpen(null);
            setCreandoEn(null);
          }}
          onSaved={async () => {
            setOpen(null);
            setCreandoEn(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

/**
 * Un botón del filtro por área.
 *
 * Chips y no un desplegable: las áreas son tres o cuatro y se cambian mucho —
 * un desplegable convierte cada cambio en dos clics y esconde cuántas hay. Con
 * seis o siete dejaría de caber, y entonces tocará replantearlo; hoy no las
 * hay.
 */
function BotonDeArea({
  activa,
  onClick,
  children,
}: {
  activa: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`presionable inline-flex items-center rounded-full border px-2.5 py-1
        font-display text-[10px] font-semibold uppercase tracking-wider transition-colors
        ${
          activa
            ? "border-accent/40 bg-accent-soft/60 text-accent"
            : "border-line text-faint hover:text-muted"
        }`}
    >
      {children}
    </button>
  );
}

/**
 * La línea de luz que marca el hueco. Va en absoluto dentro del hueco de 8 px
 * que ya deja la lista: si se insertara como un elemento más, todas las
 * tarjetas de debajo darían un salto cada vez que el puntero cambia de fila.
 */
function Hueco({ lado }: { lado: "arriba" | "abajo" }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-accent
        shadow-[0_0_10px_rgb(124_58_237/0.7)] ${lado === "arriba" ? "-top-[5px]" : "-bottom-[5px]"}`}
    />
  );
}

/** Tres columnas en gris mientras llega el tablero: la forma de la página se
 *  reserva antes de tener los datos, para que nada salte al aparecer. */
function TableroEsqueleto() {
  return (
    <div className="flex h-full gap-4 overflow-hidden">
      {[0, 1, 2].map((indice) => (
        <div
          key={indice}
          // El mismo material que la columna real (`capa-flotante`): si el
          // esqueleto fuera opaco y la columna real translúcida, el tablero
          // cambiaría de material al llegar los datos y la pantalla se
          // sentiría como que "acaba de aparecer algo distinto".
          className="capa-flotante devup-entrada flex h-full w-[19rem] shrink-0 flex-col gap-2 rounded-2xl p-3"
          style={{ "--retraso": `${indice * 70}ms` } as CSSProperties}
        >
          <div className="devup-esqueleto h-3 w-24 rounded" />
          <div className="devup-esqueleto mt-1 h-16 rounded-xl" />
          <div className="devup-esqueleto h-12 rounded-xl" />
          <div className="devup-esqueleto h-20 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/**
 * «Nueva tarea» abre EL MISMO diálogo que se abre al pulsar una tarea.
 *
 * Antes era un formulario en línea de solo título, y eso partía el trabajo en
 * dos: crear la tarea, volver a entrar, y ahí sí poner responsable, fecha o
 * imágenes. Con el tablero vacío las imágenes ni se veían —no había ninguna
 * tarea que abrir—, así que la función existía sin ser encontrable. Un solo
 * formulario para crear y para editar quita ese segundo paso y hace que lo que
 * una tarea puede llevar se vea desde el primer momento.
 */
function NewTask({ onAbrir }: { onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="presionable flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-faint hover:bg-raised hover:text-muted"
    >
      <Plus size={13} />
      Nueva tarea
    </button>
  );
}

function NewColumn({
  workspaceId,
  onCreated,
  compacto = false,
}: {
  workspaceId: string;
  onCreated: () => Promise<void>;
  /** En el tablero vacío no hay columnas al lado que igualar en altura. */
  compacto?: boolean;
}) {
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);

  if (!open) {
    return compacto ? (
      <Boton variante="primario" icono={<Plus size={15} />} onClick={() => setOpen(true)}>
        Crear la primera columna
      </Boton>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="presionable grid h-full w-52 shrink-0 place-items-center rounded-2xl border border-dashed border-line text-faint hover:border-line-strong hover:text-muted"
      >
        <span className="flex flex-col items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl border border-line bg-raised/40">
            <Plus size={16} />
          </span>
          <Rotulo>Nueva columna</Rotulo>
        </span>
      </button>
    );
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await api.post(`/workspaces/${workspaceId}/columns`, { name });
        setName("");
        setOpen(false);
        await onCreated();
      }}
      className={compacto ? "w-64" : "w-52 shrink-0"}
    >
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        placeholder="Nombre de la columna"
        className="h-10 w-full rounded-xl border border-line bg-canvas/60 px-3.5 text-sm outline-none
          transition-[border-color,box-shadow,background-color] duration-200
          placeholder:text-faint hover:border-line-strong
          focus:border-accent/60 focus:bg-canvas focus:shadow-[0_0_0_3px_var(--anillo-foco)]"
      />
      <p className="mt-1.5 px-1 text-[11px] text-faint">Intro para crearla, Esc para dejarlo.</p>
    </form>
  );
}

function TaskDialog({
  task,
  esTerminal = false,
  crearEn,
  workspaceId,
  members,
  tags,
  areas,
  anioActual,
  onClose,
  onSaved,
  onRecargar,
}: {
  /** `null` cuando se está creando: entonces manda `crearEn`. */
  task: Task | null;
  /** Si la tarea ya está en una columna terminal («Hecho»), no hace falta ofrecer cerrarla de nuevo. */
  esTerminal?: boolean;
  /** Columna donde nace la tarea nueva. */
  crearEn: { id: string; nombre: string } | null;
  workspaceId: string;
  members: OrganizationMember[];
  tags: Tag[];
  areas: AreaDeTablero[];
  anioActual: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  /** Para lo que se guarda solo: ramas y evidencia. */
  onRecargar: () => Promise<void>;
}) {
  const confirmar = useConfirmar();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [tagIds, setTagIds] = useState(task?.tags.map((t) => t.id) ?? []);
  const [checklist, setChecklist] = useState<Array<{ id: string; texto: string; hecha: boolean }>>(
    Array.isArray(task?.checklist) ? task.checklist : [],
  );
  const [nuevaSubtarea, setNuevaSubtarea] = useState("");
  const [ficha, setFicha] = useState<CamposDeFicha>({
    tipo: task?.tipo ?? "",
    prioridad: task?.prioridad ?? 1,
    categoryId: task?.categoryId ?? "",
    contexto: task?.contexto ?? "",
    criterio: task?.criterio ?? "",
  });
  /**
   * Si la ficha de desarrollo está desplegada.
   *
   * Cerrada al crear y abierta al editar, y es deliberado: al crear se está
   * sacando algo de la cabeza y el único campo que importa es el título; al
   * abrir una tarjeta que ya existe se está trabajando en ella. Un formulario
   * que pide tipo, prioridad, área y criterio antes de dejar escribir «arreglar
   * el login» consigue que la gente deje de usar el tablero.
   */
  const [fichaAbierta, setFichaAbierta] = useState(task !== null);
  const [cerrando, setCerrando] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Imágenes elegidas antes de que la tarea exista. Ver `AdjuntosTarea`. */
  const [pendientes, setPendientes] = useState<File[]>([]);
  const creando = task === null;

  // El calendario del campo de fecha lo pinta el sistema; que salga en el tema
  // correcto lo decide `color-scheme`, que ahora vive en globals.css junto a la
  // paleta en vez de clavado aquí a oscuro.
  const nativo = `h-10 w-full rounded-xl border border-line bg-canvas/60 px-3 text-sm text-ink outline-none
    transition-[border-color,box-shadow] duration-200
    hover:border-line-strong focus:border-accent/60 focus:shadow-[0_0_0_3px_var(--anillo-foco)]`;

  return (
    <Dialogo
      titulo={creando ? "Nueva tarea" : "Tarea"}
      descripcion={
        task
          ? `Creada el ${fechaCorta(task.createdAt, anioActual)}`
          : `En ${crearEn?.nombre ?? "el tablero"}`
      }
      onCerrar={onClose}
      ancho="lg"
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (title.trim().length === 0) return;
          setBusy(true);
          try {
            const campos = {
              title,
              description,
              assigneeId: assigneeId || null,
              dueDate: dueDate || null,
              tagIds,
              tipo: ficha.tipo || null,
              prioridad: ficha.prioridad,
              categoryId: ficha.categoryId || null,
              contexto: ficha.contexto,
              criterio: ficha.criterio,
              checklist,
            };
            if (task) {
              await api.patch(`/tasks/${task.id}`, campos);
            } else {
              const { task: nueva } = await api.post<{ task: Task }>(
                `/workspaces/${workspaceId}/tasks`,
                { columnId: crearEn?.id, ...campos },
              );
              // Las imágenes van DESPUÉS y de una en una: cada archivo se
              // cuelga de un `task_id`, y hasta esta línea no existía ninguno.
              for (const archivo of pendientes) {
                await uploadFile(workspaceId, archivo, { taskId: nueva.id });
              }
            }
            await onSaved();
          } finally {
            setBusy(false);
          }
        }}
        className="space-y-4"
      >
        <input
          autoFocus={creando}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Qué hay que hacer"
          aria-label="Título de la tarea"
          className="w-full rounded-xl border border-transparent bg-transparent px-2 py-1.5 font-display text-base font-semibold tracking-tight text-ink outline-none
            transition-[border-color,background-color] duration-200
            hover:border-line focus:border-accent/60 focus:bg-canvas"
        />

        <div>
          <span className="mb-1.5 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
            Detalle
          </span>
          <AreaTexto
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            placeholder="Detalles, contexto, criterio de aceptación…"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Responsable
            </span>
            <Desplegable
              contenedor="w-full"
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
            >
              <option value="">Sin asignar</option>
              {members.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.displayName}
                </option>
              ))}
            </Desplegable>
          </label>

          <label className="block">
            <span className="mb-1.5 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Fecha límite
            </span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={`${nativo} font-mono tabular-nums`}
            />
          </label>
        </div>

        {/* Subtareas / Checklist editable (migración 0075) */}
        <div className="rounded-xl border border-line bg-raised/40 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint flex items-center gap-1.5">
              <CheckSquare size={12} className="text-accent" />
              Checklist ({checklist.filter((c) => c.hecha).length}/{checklist.length})
            </span>
            {task?.repoSlug && (
              <span className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent-soft/45 px-2 py-0.5 font-mono text-[10px] text-accent">
                <GitBranch size={10} /> {task.repoSlug}
              </span>
            )}
          </div>

          {checklist.length > 0 && (
            <div className="space-y-1.5">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={item.hecha}
                    onChange={() =>
                      setChecklist((prev) =>
                        prev.map((c) => (c.id === item.id ? { ...c, hecha: !c.hecha } : c)),
                      )
                    }
                    className="accent-[var(--c-accent)] cursor-pointer"
                  />
                  <span className={`flex-1 ${item.hecha ? "line-through text-faint" : "text-ink"}`}>
                    {item.texto}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                    className="text-faint hover:text-danger cursor-pointer p-0.5"
                    aria-label={`Quitar subtarea ${item.texto}`}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={nuevaSubtarea}
              onChange={(e) => setNuevaSubtarea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const txt = nuevaSubtarea.trim();
                  if (!txt) return;
                  setChecklist((prev) => [
                    ...prev,
                    { id: `sub-${Date.now().toString(36)}-${prev.length + 1}`, texto: txt.slice(0, 200), hecha: false },
                  ]);
                  setNuevaSubtarea("");
                }
              }}
              placeholder="Añadir subtarea y pulsar Enter…"
              className="flex-1 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <Boton
              type="button"
              tamano="sm"
              variante="fantasma"
              disabled={!nuevaSubtarea.trim()}
              onClick={() => {
                const txt = nuevaSubtarea.trim();
                if (!txt) return;
                setChecklist((prev) => [
                  ...prev,
                  { id: `sub-${Date.now().toString(36)}-${prev.length + 1}`, texto: txt.slice(0, 200), hecha: false },
                ]);
                setNuevaSubtarea("");
              }}
            >
              <Plus size={12} /> Añadir
            </Boton>
          </div>
        </div>

        {tags.length > 0 && (
          <div>
            <span className="mb-1.5 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Etiquetas
            </span>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <TagBadge
                  key={tag.id}
                  tag={tag}
                  active={tagIds.includes(tag.id)}
                  ocultarContador
                  onClick={() =>
                    setTagIds((current) =>
                      current.includes(tag.id)
                        ? current.filter((id) => id !== tag.id)
                        : [...current, tag.id],
                    )
                  }
                />
              ))}
            </div>
          </div>
        )}

        {/* La ficha de desarrollo, plegable. El resumen dice lo que hay dentro
            aunque esté cerrada: un desplegable que no dice qué esconde es un
            desplegable que nadie abre. */}
        <div className="rounded-xl border border-line">
          <button
            type="button"
            onClick={() => setFichaAbierta((abierta) => !abierta)}
            aria-expanded={fichaAbierta}
            className="presionable flex w-full items-center gap-2 px-3 py-2 text-left"
          >
            <span className="font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Ficha de desarrollo
            </span>
            {!fichaAbierta && (
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                {resumenDeFicha(ficha, areas, task)}
              </span>
            )}
            <ChevronDown
              size={13}
              className={`ml-auto shrink-0 text-faint transition-transform duration-[var(--dur-hover)]
                ${fichaAbierta ? "rotate-180" : ""}`}
            />
          </button>
          {fichaAbierta && (
            <div className="border-t border-line p-3">
              <FichaDeTarea
                task={task}
                areas={areas}
                campos={ficha}
                onCampos={setFicha}
                onRecargar={onRecargar}
              />
            </div>
          )}
        </div>

        <AdjuntosTarea
          taskId={task?.id ?? null}
          workspaceId={task?.workspaceId ?? workspaceId}
          pendientes={pendientes}
          onPendientes={setPendientes}
        />

        {/* Debajo de todo lo que se edita, porque no se edita: se lee. Y solo
            si la tarea existe — una tarea que se está creando no tiene
            historia que contar. */}
        {task && <HistorialDeTarea taskId={task.id} />}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          {task ? (
            <Boton
              type="button"
              variante="peligro"
              tamano="sm"
              icono={<Trash2 size={13} />}
              onClick={async () => {
                if (
                  !(await confirmar({
                    titulo: `¿Eliminar «${task.title}»?`,
                    accion: "Eliminar",
                    peligro: true,
                  }))
                )
                  return;
                await api.delete(`/tasks/${task.id}`);
                await onSaved();
              }}
            >
              Eliminar
            </Boton>
          ) : (
            <Boton type="button" variante="fantasma" tamano="sm" onClick={onClose}>
              Cancelar
            </Boton>
          )}

          <div className="flex items-center gap-2">
            {task && !esTerminal && (
              <Boton
                type="button"
                variante="secundario"
                icono={<CircleCheck size={13} />}
                onClick={() => setCerrando(true)}
              >
                Marcar como hecha
              </Boton>
            )}
            <Boton
              type="submit"
              variante="primario"
              cargando={busy}
              disabled={title.trim().length === 0}
            >
              {creando ? "Crear tarea" : "Guardar"}
            </Boton>
          </div>
        </div>
      </form>

      {cerrando && task && (
        <Dialogo
          titulo="Marcar como hecha"
          descripcion={task.title}
          onCerrar={() => setCerrando(false)}
        >
          <div className="space-y-4">
            {/* El criterio se enseña AQUÍ y en ningún otro sitio, que es el
                único momento en que sirve: se escribió al empezar para leerse
                al terminar. Si solo viviera en la ficha, nadie volvería a él. */}
            {task.criterio ? (
              <div className="rounded-xl border border-line bg-canvas/60 p-3">
                <span className="mb-1 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                  Estaba hecha cuando
                </span>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                  {task.criterio}
                </p>
              </div>
            ) : (
              <p className="text-xs text-faint">
                Esta tarea no dijo cuándo estaría hecha. No pasa nada: se puede cerrar igual.
              </p>
            )}

            <div>
              <span className="mb-1.5 block font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                Deja la prueba (opcional)
              </span>
              <FormularioDeEvidencia
                textoBoton="Cerrar con esto"
                ocupado={busy}
                onEnviar={async (evidencia) => {
                  setBusy(true);
                  try {
                    await api.post(`/tasks/${task.id}/hecha`, { evidencia });
                    setCerrando(false);
                    await onSaved();
                  } catch {
                    toast.error("no se pudo cerrar la tarea");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              {/* Se OFRECE, no se exige. Hacerla obligatoria convertiría la
                  primera tarea sin PR —una decisión, una llamada, algo que se
                  resolvió hablando— en un callejón sin salida, y la respuesta
                  de la gente a un campo obligatorio que estorba es escribir
                  «ok» y seguir. */}
              <p className="mt-2 text-[11px] text-faint">
                El PR que la cierra, el enlace donde se ve, o lo que comprobaste. Queda con tu
                nombre y la fecha.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <Boton
                type="button"
                variante="fantasma"
                tamano="sm"
                onClick={() => setCerrando(false)}
              >
                Cancelar
              </Boton>
              <Boton
                type="button"
                variante="primario"
                cargando={busy}
                icono={<CircleCheck size={13} />}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api.post(`/tasks/${task.id}/hecha`, {});
                    setCerrando(false);
                    await onSaved();
                  } catch {
                    toast.error("no se pudo cerrar la tarea");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Cerrar sin prueba
              </Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </Dialogo>
  );
}

/**
 * Lo que dice la ficha cuando está plegada.
 *
 * Un desplegable que no adelanta qué esconde es un desplegable que nadie abre,
 * y peor: uno que hace que la gente no sepa que esa tarea YA tiene tipo, área y
 * criterio puestos, y los vuelva a preguntar por el chat.
 */
function resumenDeFicha(
  ficha: CamposDeFicha,
  areas: AreaDeTablero[],
  task: Task | null,
): string {
  const trozos: string[] = [];
  if (ficha.tipo) trozos.push(TIPO_EN_PALABRAS[ficha.tipo as TipoDeTarea]);
  const prioridad = tonoDePrioridad(ficha.prioridad);
  if (prioridad) trozos.push(prioridad.texto.toLowerCase());
  const area = areas.find((a) => a.id === ficha.categoryId);
  if (area) trozos.push(area.name);
  if (task && task.ramas.length > 0) {
    trozos.push(`${task.ramas.length} ${task.ramas.length === 1 ? "rama" : "ramas"}`);
  }
  if (task && task.evidencias > 0) {
    trozos.push(`${task.evidencias} ${task.evidencias === 1 ? "prueba" : "pruebas"}`);
  }
  return trozos.length > 0 ? trozos.join(" · ") : "sin clasificar";
}

/**
 * Las etiquetas del tablero, y el filtro por ellas.
 *
 * SON LAS ETIQUETAS QUE YA EXISTÍAN. `tags` está en la base desde la 0002, es
 * de la organización, tiene color y ya se podía poner en una tarea desde su
 * diálogo. Lo que no había era **filtrar por ellas**, así que poner una
 * etiqueta no servía para nada: se veía, y ya.
 *
 * Y había un callejón sin salida: la sección de etiquetas del diálogo solo
 * aparece si ya existe alguna (`tags.length > 0`), y el único sitio donde se
 * podía crear la primera era la biblioteca de archivos. Desde el tablero no se
 * podía empezar. Por eso el «+» está aquí.
 *
 * VARIAS A LA VEZ SUMAN, no restan: elegir «workflow» y «devverse» enseña las
 * de las dos. Es lo que se espera de un filtro de categorías —«enséñame estas
 * dos áreas»— y no lo que se espera de uno de propiedades, donde sumar daría
 * cero resultados casi siempre.
 *
 * EL CONTADOR DE CADA CATEGORÍA ES SU NÚMERO DE TAREAS SIN TERMINAR, no el
 * total. Un «12» que incluye lo cerrado hace meses no dice nada sobre dónde
 * está el trabajo ahora.
 */
function BarraCategorias({
  tags,
  columnas,
  elegidas,
  onElegir,
  organizationId,
  onCreada,
}: {
  tags: Tag[];
  columnas: BoardColumn[];
  elegidas: string[];
  onElegir: (ids: string[]) => void;
  organizationId: string;
  onCreada: () => Promise<void>;
}) {
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Pendientes por categoría, contra las columnas que no terminan nada.
  // También recogemos los `repoSlug` presentes para no duplicar en esta barra
  // las etiquetas de fase (ya están arriba en «Avance del plan») ni de repo.
  const pendientes = new Map<string, number>();
  const reposEnTablero = new Set<string>();
  for (const columna of columnas) {
    for (const tarea of columna.tasks) {
      if (tarea.repoSlug) reposEnTablero.add(tarea.repoSlug.toLowerCase());
      if (columna.isTerminal) continue;
      for (const tag of tarea.tags) {
        pendientes.set(tag.id, (pendientes.get(tag.id) ?? 0) + 1);
      }
    }
  }

  const tagsFiltrados = tags.filter((t) => {
    const n = t.name.trim().toLowerCase();
    if (elegidas.includes(t.id)) return true;
    if (esTagDeFase(n)) return false;
    if (reposEnTablero.has(n)) return false;
    return true;
  });

  const alternar = (id: string) =>
    onElegir(elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id]);

  const crear = async () => {
    const limpio = nombre.trim();
    if (!limpio) return;
    setGuardando(true);
    try {
      await api.post(`/organizations/${organizationId}/tags`, { name: limpio });
      setNombre("");
      setCreando(false);
      await onCreada();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "no se pudo crear la categoría");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <Rotulo className="mr-0.5">Etiquetas</Rotulo>

      <button
        type="button"
        onClick={() => onElegir([])}
        aria-pressed={elegidas.length === 0}
        className={`presionable rounded-lg border px-2 py-0.5 text-[11px] transition-colors ${
          elegidas.length === 0
            ? "border-accent/50 bg-accent-soft/60 text-accent-bright"
            : "border-line text-faint hover:text-muted"
        }`}
      >
        Todas
      </button>

      {tagsFiltrados.map((tag) => {
        const activa = elegidas.includes(tag.id);
        const cuantas = pendientes.get(tag.id) ?? 0;
        return (
          <button
            key={tag.id}
            type="button"
            onClick={() => alternar(tag.id)}
            aria-pressed={activa}
            className={`presionable flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px]
              transition-colors ${
                activa
                  ? "border-accent/50 bg-accent-soft/60 text-accent-bright"
                  : "border-line text-muted hover:border-line-strong"
              }`}
          >
            {tag.name}
            {cuantas > 0 && (
              <span className="font-mono text-[10px] tabular-nums text-faint">{cuantas}</span>
            )}
          </button>
        );
      })}

      {creando ? (
        <input
          autoFocus
          value={nombre}
          maxLength={40}
          placeholder="Nombre de la categoría"
          aria-label="Nombre de la categoría"
          onChange={(e) => setNombre(e.target.value)}
          onBlur={() => (nombre.trim() ? void crear() : setCreando(false))}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setNombre("");
              setCreando(false);
            }
          }}
          disabled={guardando}
          className="w-44 rounded-lg border border-accent/50 bg-canvas px-2 py-0.5 text-[11px] text-ink outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => setCreando(true)}
          title="Crear una categoría"
          aria-label="Crear una categoría"
          className="presionable grid size-5 place-items-center rounded-lg border border-dashed
            border-line-strong text-faint transition-colors hover:border-accent hover:text-accent-bright"
        >
          <Plus size={11} />
        </button>
      )}
    </div>
  );
}
