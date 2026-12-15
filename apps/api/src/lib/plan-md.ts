/**
 * Utilidades puras para sincronización bidireccional enriquecida entre `PLAN.md`
 * (local, uno o varios repositorios) y el tablero Kanban + Cronograma de DevUP Web.
 *
 * Sintaxis soportada (100% retrocompatible con `- [ ]` / `- [x]`):
 * - Estado de 3 valores: `[ ]` pendiente, `[-]` o `[~]` en curso, `[x]` hecha.
 * - Etiquetas inline `#fase-a`, `#zona-4`, `#frontend` + inferencia automática
 *   desde prefijos `[Fase A]`, `[Base]`, `[Backend]` o encabezados `## Fase ...`.
 * - Fecha objetivo `@YYYY-MM-DD` (alimenta `tasks.due_date` y vista Cronograma/Gantt).
 * - Prioridad `!baja` (0), `!media`/`!normal` (1), `!alta`/`!p2` (2), `!urgente`/`!p1`/`!p0` (3).
 * - Sub-ítems indentados (`  - [ ] Subtarea` / `  - [x] Subtarea`) -> `checklist`.
 */

export type EstadoTareaPlan = "pendiente" | "en_curso" | "hecha";

export type ItemChecklistPlan = {
  id: string;
  texto: string;
  hecha: boolean;
};

export type TareaPlan = {
  texto: string;
  hecha: boolean;
  estado?: EstadoTareaPlan;
  fase?: string;
  tags?: string[];
  dueDate?: string | null;
  prioridad?: number;
  checklist?: ItemChecklistPlan[];
};

export type ColumnaTableroLigera = {
  id: string;
  name: string;
  isTerminal: boolean;
};

export type TareaTableroLigera = {
  id: string;
  columnId: string;
  title: string;
  repoSlug?: string;
  dueDate?: string | null;
  prioridad?: number;
  checklist?: ItemChecklistPlan[];
  tags?: string[];
};

export function claveTitulo(texto: string): string {
  return texto.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizarSlugTag(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function esFechaIsoValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const fecha = new Date(Date.UTC(y, m - 1, d));
  return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

function inferirTagDesdeFase(fase: string): string | null {
  const m = /^(fase\s+[a-z0-9-]+|base|backend|frontend|sprint\s+\d+)/i.exec(fase.trim());
  if (!m) return null;
  const slug = normalizarSlugTag(m[1]!);
  return slug || null;
}

function parsearPrioridadToken(token: string): number | null {
  const k = token.toLowerCase();
  if (k === "baja" || k === "low" || k === "p3") return 0;
  if (k === "media" || k === "normal" || k === "medium") return 1;
  if (k === "alta" || k === "high" || k === "p2") return 2;
  if (k === "urgente" || k === "critica" || k === "crítica" || k === "p1" || k === "p0") return 3;
  return null;
}

function extraerMetadatosLinea(
  textoCrudo: string,
  faseActual: string,
): {
  texto: string;
  tags: string[];
  dueDate: string | null;
  prioridad: number;
} {
  let texto = textoCrudo.trim();
  const tagsSet = new Set<string>();
  let dueDate: string | null = null;
  let prioridad = 1;

  // 1. Etiquetas explícitas `#tag`
  texto = texto.replace(/(^|\s)#([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ._-]{2,40})\b/g, (full, sp: string, rawTag: string) => {
    const slug = normalizarSlugTag(rawTag);
    if (slug) tagsSet.add(slug);
    return sp;
  });

  // 2. Fecha objetivo `@YYYY-MM-DD`
  texto = texto.replace(/(^|\s)@(\d{4}-\d{2}-\d{2})\b/g, (full, sp: string, iso: string) => {
    if (esFechaIsoValida(iso) && !dueDate) {
      dueDate = iso;
      return sp;
    }
    return full;
  });

  // 3. Prioridad `!alta`, `!urgente`, `!media`, `!baja`, `!p0..p3`
  texto = texto.replace(/(^|\s)!(urgente|critica|crítica|alta|media|normal|baja|high|medium|low|p[0-3])\b/gi, (full, sp: string, p: string) => {
    const val = parsearPrioridadToken(p);
    if (val !== null) {
      prioridad = val;
      return sp;
    }
    return full;
  });

  // 4. Inferencia suave de prefijo `[Fase A]` / `[Base]` / `[Backend]` (sin borrar el título)
  const pref = /^\[([^\]]{2,32})\]/.exec(texto);
  if (pref?.[1]) {
    const slug = normalizarSlugTag(pref[1]);
    if (slug) tagsSet.add(slug);
  }
  const tagFase = inferirTagDesdeFase(faseActual);
  if (tagFase) tagsSet.add(tagFase);

  texto = texto.replace(/\s+/g, " ").trim();
  return { texto, tags: [...tagsSet], dueDate, prioridad };
}

/**
 * Parsea tareas checkbox (`- [ ]`, `- [-]`, `- [~]`, `- [x]`) y subtareas
 * indentadas de un archivo `PLAN.md`, conservando fase, etiquetas, fecha y prioridad.
 */
export function parsearPlanMarkdown(markdown: string): TareaPlan[] {
  const tareas: TareaPlan[] = [];
  let faseActual = "General";
  let ultimaTarea: TareaPlan | null = null;

  for (const linea of markdown.split(/\r?\n/)) {
    const h = /^\s*#{1,3}\s+(.+?)\s*$/.exec(linea);
    if (h) {
      faseActual = h[1]!.trim();
      ultimaTarea = null;
      continue;
    }

    // Sub-ítem indentado (>= 2 espacios o tabulación) perteneciente a la tarea anterior
    const sub = /^(\t| {2,})[-*]\s+\[([ xX~-])\]\s+(.+?)\s*$/.exec(linea);
    if (sub && ultimaTarea) {
      const subTexto = sub[3]!.trim();
      if (subTexto) {
        const lista = ultimaTarea.checklist ?? [];
        lista.push({
          id: `sub-${lista.length + 1}`,
          texto: subTexto.slice(0, 200),
          hecha: sub[2]!.toLowerCase() === "x",
        });
        ultimaTarea.checklist = lista;
      }
      continue;
    }

    const m = /^\s*[-*]\s+\[([ xX~-])\]\s+(.+?)\s*$/.exec(linea);
    if (m) {
      const marca = m[1]!.toLowerCase();
      const estado: EstadoTareaPlan = marca === "x" ? "hecha" : marca === "-" || marca === "~" ? "en_curso" : "pendiente";
      const meta = extraerMetadatosLinea(m[2]!, faseActual);
      if (!meta.texto) continue;
      const tarea: TareaPlan = {
        texto: meta.texto,
        hecha: estado === "hecha",
        estado,
        fase: faseActual,
        tags: meta.tags,
        dueDate: meta.dueDate,
        prioridad: meta.prioridad,
        checklist: [],
      };
      tareas.push(tarea);
      ultimaTarea = tarea;
    }
  }
  return tareas;
}

export function clasificarColumnasTablero(columnas: ColumnaTableroLigera[]): {
  inicial: ColumnaTableroLigera | null;
  enCurso: ColumnaTableroLigera | null;
  terminal: ColumnaTableroLigera | null;
  terminales: Set<string>;
  enCursoIds: Set<string>;
} {
  const terminales = new Set(
    columnas
      .filter((c) => c.isTerminal || /^(hecho|done|completad|terminad)/i.test(c.name.trim()))
      .map((c) => c.id),
  );
  const abiertas = columnas.filter((c) => !terminales.has(c.id));
  const inicial = abiertas[0] ?? columnas[0] ?? null;
  const terminal = columnas.find((c) => terminales.has(c.id)) ?? null;
  const enCurso =
    abiertas.find((c) => /(curso|progreso|doing|progress|revisi[oó]n|review|desarrollo)/i.test(c.name.trim())) ??
    (abiertas.length >= 2 ? abiertas[1]! : null);
  const enCursoIds = new Set(enCurso ? [enCurso.id] : []);
  return { inicial, enCurso, terminal, terminales, enCursoIds };
}

/**
 * Calcula las acciones exactas para reconciliar un `PLAN.md` (opcionalmente acotado
 * a `repoSlug` en workspaces multi-repo) con un tablero Web.
 */
export function calcularDiferenciasPlan(
  tareasPlan: TareaPlan[],
  tareasTablero: TareaTableroLigera[],
  columnas: ColumnaTableroLigera[],
  repoSlug = "",
): {
  crearEnNube: TareaPlan[];
  cerrarEnNube: Array<{ id: string; title: string }>;
  moverEnCursoEnNube: Array<{ id: string; title: string }>;
  actualizarMetaEnNube: Array<{
    id: string;
    dueDate?: string | null;
    prioridad?: number;
    checklist?: ItemChecklistPlan[];
    tags?: string[];
    repoSlug?: string;
  }>;
  porTacharEnLocal: string[];
  nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; estado: EstadoTareaPlan; columna: string }>;
} {
  const { terminales, enCursoIds } = clasificarColumnasTablero(columnas);
  const nombreColumna = new Map(columnas.map((c) => [c.id, c.name]));
  const slugNorm = normalizarSlugTag(repoSlug);

  // En modo multi-repo, solo comparamos tareas del mismo repo (o sin repo asignado que coincidan por título).
  const tableroFiltrado = slugNorm
    ? tareasTablero.filter((t) => !t.repoSlug || normalizarSlugTag(t.repoSlug) === slugNorm)
    : tareasTablero;

  const tableroPorClave = new Map<string, TareaTableroLigera>();
  for (const t of tableroFiltrado) {
    const k = claveTitulo(t.title);
    if (!tableroPorClave.has(k)) tableroPorClave.set(k, t);
  }

  const planPorClave = new Map<string, TareaPlan>();
  const crearEnNube: TareaPlan[] = [];
  const cerrarEnNube: Array<{ id: string; title: string }> = [];
  const moverEnCursoEnNube: Array<{ id: string; title: string }> = [];
  const actualizarMetaEnNube: Array<{
    id: string;
    dueDate?: string | null;
    prioridad?: number;
    checklist?: ItemChecklistPlan[];
    tags?: string[];
    repoSlug?: string;
  }> = [];
  const porTacharEnLocal: string[] = [];

  for (const item of tareasPlan) {
    const k = claveTitulo(item.texto);
    if (!k || planPorClave.has(k)) continue;
    planPorClave.set(k, item);

    const estadoPlan: EstadoTareaPlan = item.estado ?? (item.hecha ? "hecha" : "pendiente");
    const existente = tableroPorClave.get(k);
    if (!existente) {
      crearEnNube.push({ ...item, estado: estadoPlan, hecha: estadoPlan === "hecha" });
      continue;
    }

    const cerradaEnWeb = terminales.has(existente.columnId);
    const enCursoEnWeb = enCursoIds.has(existente.columnId);

    if (estadoPlan === "hecha" && !cerradaEnWeb) {
      cerrarEnNube.push({ id: existente.id, title: existente.title });
    } else if (estadoPlan === "en_curso" && !cerradaEnWeb && !enCursoEnWeb && enCursoIds.size > 0) {
      moverEnCursoEnNube.push({ id: existente.id, title: existente.title });
    } else if (estadoPlan !== "hecha" && cerradaEnWeb) {
      porTacharEnLocal.push(item.texto);
    }

    // Sincronizar metadatos aditivos si el PLAN trae datos nuevos que faltaban en Web
    const cambiosMeta: {
      id: string;
      dueDate?: string | null;
      prioridad?: number;
      checklist?: ItemChecklistPlan[];
      tags?: string[];
      repoSlug?: string;
    } = { id: existente.id };
    let hayMeta = false;
    if (item.dueDate && !existente.dueDate) {
      cambiosMeta.dueDate = item.dueDate;
      hayMeta = true;
    }
    if (typeof item.prioridad === "number" && item.prioridad !== 1 && (existente.prioridad ?? 1) === 1) {
      cambiosMeta.prioridad = item.prioridad;
      hayMeta = true;
    }
    if (item.checklist && item.checklist.length > 0 && (!existente.checklist || existente.checklist.length === 0)) {
      cambiosMeta.checklist = item.checklist;
      hayMeta = true;
    }
    if (slugNorm && !existente.repoSlug) {
      cambiosMeta.repoSlug = slugNorm;
      hayMeta = true;
    }
    if (item.tags && item.tags.length > 0) {
      const actuales = new Set((existente.tags ?? []).map((g) => g.toLowerCase()));
      const faltantes = item.tags.filter((g) => !actuales.has(g.toLowerCase()));
      if (faltantes.length > 0) {
        cambiosMeta.tags = faltantes;
        hayMeta = true;
      }
    }
    if (hayMeta) actualizarMetaEnNube.push(cambiosMeta);
  }

  const nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; estado: EstadoTareaPlan; columna: string }> = [];
  for (const t of tableroFiltrado) {
    // Si estamos sincronizando un repo específico, no empujar tareas ajenas sin repoSlug como "nuevas" del repo
    if (slugNorm && normalizarSlugTag(t.repoSlug ?? "") !== slugNorm) continue;
    const k = claveTitulo(t.title);
    if (!planPorClave.has(k)) {
      const hecha = terminales.has(t.columnId);
      const estado: EstadoTareaPlan = hecha ? "hecha" : enCursoIds.has(t.columnId) ? "en_curso" : "pendiente";
      nuevasDesdeNube.push({
        id: t.id,
        title: t.title,
        hecha,
        estado,
        columna: nombreColumna.get(t.columnId) ?? "Tablero",
      });
    }
  }

  return {
    crearEnNube,
    cerrarEnNube,
    moverEnCursoEnNube,
    actualizarMetaEnNube,
    porTacharEnLocal,
    nuevasDesdeNube,
  };
}

function sufijoPrioridad(prioridad?: number): string {
  if (prioridad === 0) return " !baja";
  if (prioridad === 2) return " !alta";
  if (prioridad === 3) return " !urgente";
  return "";
}

/**
 * Serializa un tablero completo (o filtrado por repo) en formato `PLAN.md`
 * compatible con DevUp Desktop, conservando `[-]`, `@YYYY-MM-DD`, `!prioridad`,
 * `#tags` y sub-checklists.
 */
export function generarPlanMarkdown(
  titulo: string,
  columnas: ColumnaTableroLigera[],
  tareas: TareaTableroLigera[],
): { markdown: string; total: number; hechas: number; enCurso: number; pendientes: number } {
  const { terminales, enCursoIds } = clasificarColumnasTablero(columnas);
  const lineas: string[] = [`# Plan de Desarrollo · ${titulo || "Proyecto"}`, ""];
  let hechas = 0;
  let enCurso = 0;
  let pendientes = 0;

  for (const col of columnas) {
    const deColumna = tareas.filter((t) => t.columnId === col.id);
    if (deColumna.length === 0) continue;
    lineas.push(`## ${col.name}`);
    const esHecha = terminales.has(col.id);
    const esEnCurso = !esHecha && enCursoIds.has(col.id);
    for (const t of deColumna) {
      const marca = esHecha ? "x" : esEnCurso ? "-" : " ";
      const fecha = t.dueDate ? ` @${String(t.dueDate).slice(0, 10)}` : "";
      const prio = sufijoPrioridad(t.prioridad);
      const tags = (t.tags ?? [])
        .filter(Boolean)
        .map((g) => ` #${normalizarSlugTag(g)}`)
        .join("");
      lineas.push(`- [${marca}] ${t.title}${prio}${fecha}${tags}`);
      if (Array.isArray(t.checklist) && t.checklist.length > 0) {
        for (const sub of t.checklist) {
          lineas.push(`  - [${sub.hecha ? "x" : " "}] ${sub.texto}`);
        }
      }
      if (esHecha) hechas += 1;
      else if (esEnCurso) enCurso += 1;
      else pendientes += 1;
    }
    lineas.push("");
  }

  return {
    markdown: lineas.join("\n").trimEnd() + "\n",
    total: hechas + enCurso + pendientes,
    hechas,
    enCurso,
    pendientes,
  };
}
