/**
 * Utilidades puras para sincronización bidireccional entre `PLAN.md` (local)
 * y el tablero Kanban de DevUP Web.
 */

export type TareaPlan = {
  texto: string;
  hecha: boolean;
  fase?: string;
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
};

export function claveTitulo(texto: string): string {
  return texto.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Parsea tareas checkbox (`- [ ]` / `- [x]`) de un archivo `PLAN.md`,
 * conservando la sección (`## ...`) como fase de contexto.
 */
export function parsearPlanMarkdown(markdown: string): TareaPlan[] {
  const tareas: TareaPlan[] = [];
  let faseActual = "General";

  for (const linea of markdown.split(/\r?\n/)) {
    const h = /^\s*#{1,3}\s+(.+?)\s*$/.exec(linea);
    if (h) {
      faseActual = h[1]!.trim();
      continue;
    }
    const m = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(linea);
    if (m) {
      const texto = m[2]!.trim();
      if (!texto) continue;
      tareas.push({
        texto,
        hecha: m[1]!.toLowerCase() === "x",
        fase: faseActual,
      });
    }
  }
  return tareas;
}

/**
 * Calcula las acciones exactas para reconciliar un `PLAN.md` con un tablero Web:
 * - `crearEnNube`: tareas del plan que no existen en el tablero.
 * - `cerrarEnNube`: tareas que están `[x]` en `PLAN.md` pero siguen abiertas en el tablero.
 * - `porTacharEnLocal`: tareas que están `[ ]` en `PLAN.md` pero ya están en columna terminal en Web.
 * - `nuevasDesdeNube`: tareas que existen en Web y no aparecen en `PLAN.md`.
 */
export function calcularDiferenciasPlan(
  tareasPlan: TareaPlan[],
  tareasTablero: TareaTableroLigera[],
  columnas: ColumnaTableroLigera[],
): {
  crearEnNube: TareaPlan[];
  cerrarEnNube: Array<{ id: string; title: string }>;
  porTacharEnLocal: string[];
  nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; columna: string }>;
} {
  const terminales = new Set(
    columnas
      .filter((c) => c.isTerminal || /^(hecho|done|completad|terminad)/i.test(c.name.trim()))
      .map((c) => c.id),
  );
  const nombreColumna = new Map(columnas.map((c) => [c.id, c.name]));

  const tableroPorClave = new Map<string, TareaTableroLigera>();
  for (const t of tareasTablero) {
    const k = claveTitulo(t.title);
    if (!tableroPorClave.has(k)) tableroPorClave.set(k, t);
  }

  const planPorClave = new Map<string, TareaPlan>();
  const crearEnNube: TareaPlan[] = [];
  const cerrarEnNube: Array<{ id: string; title: string }> = [];
  const porTacharEnLocal: string[] = [];

  for (const item of tareasPlan) {
    const k = claveTitulo(item.texto);
    if (!k || planPorClave.has(k)) continue;
    planPorClave.set(k, item);

    const existente = tableroPorClave.get(k);
    if (!existente) {
      crearEnNube.push(item);
      continue;
    }

    const cerradaEnWeb = terminales.has(existente.columnId);
    if (item.hecha && !cerradaEnWeb) {
      cerrarEnNube.push({ id: existente.id, title: existente.title });
    } else if (!item.hecha && cerradaEnWeb) {
      porTacharEnLocal.push(item.texto);
    }
  }

  const nuevasDesdeNube: Array<{ id: string; title: string; hecha: boolean; columna: string }> = [];
  for (const t of tareasTablero) {
    const k = claveTitulo(t.title);
    if (!planPorClave.has(k)) {
      nuevasDesdeNube.push({
        id: t.id,
        title: t.title,
        hecha: terminales.has(t.columnId),
        columna: nombreColumna.get(t.columnId) ?? "Tablero",
      });
    }
  }

  return { crearEnNube, cerrarEnNube, porTacharEnLocal, nuevasDesdeNube };
}

/**
 * Serializa un tablero completo en formato `PLAN.md` compatible con DevUp Desktop.
 */
export function generarPlanMarkdown(
  titulo: string,
  columnas: ColumnaTableroLigera[],
  tareas: TareaTableroLigera[],
): { markdown: string; total: number; hechas: number; pendientes: number } {
  const terminales = new Set(
    columnas
      .filter((c) => c.isTerminal || /^(hecho|done|completad|terminad)/i.test(c.name.trim()))
      .map((c) => c.id),
  );
  const lineas: string[] = [`# Plan de Desarrollo · ${titulo || "Proyecto"}`, ""];
  let hechas = 0;
  let pendientes = 0;

  for (const col of columnas) {
    const deColumna = tareas.filter((t) => t.columnId === col.id);
    if (deColumna.length === 0) continue;
    lineas.push(`## ${col.name}`);
    const esHecha = terminales.has(col.id);
    for (const t of deColumna) {
      lineas.push(`- [${esHecha ? "x" : " "}] ${t.title}`);
      if (esHecha) hechas += 1;
      else pendientes += 1;
    }
    lineas.push("");
  }

  return {
    markdown: lineas.join("\n").trimEnd() + "\n",
    total: hechas + pendientes,
    hechas,
    pendientes,
  };
}
