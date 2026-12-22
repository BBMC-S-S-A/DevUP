"use client";

import {
  BookOpen,
  FileText,
  GitBranch,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Boton, BotonIcono } from "@/components/ui/Boton";
import { Rotulo, Tarjeta } from "@/components/ui/Superficies";
import {
  type GrafoNotasPkm,
  type NotaCompletaPkm,
  type NotaResumenPkm,
  api,
} from "@/lib/api";
import { invalidar, useRecurso } from "@/lib/datos";

/** Busca la nota PKM más parecida a un nodo de diagrama Mermaid (por slug o palabras clave). */
function buscarNotaPorEtiqueta(etiqueta: string, notas: NotaResumenPkm[]): NotaResumenPkm | null {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .trim();
  const limpio = norm(etiqueta);
  if (!limpio) return null;
  const palabras = limpio.split(/\s+/).filter((p) => p.length >= 3);
  let mejor: { nota: NotaResumenPkm; score: number } | null = null;
  for (const n of notas) {
    const t = norm(`${n.title} ${n.slug}`);
    let score = 0;
    if (t.includes(limpio)) score += 10;
    for (const p of palabras) {
      if (t.includes(p)) score += 2;
    }
    if (score > 0 && (!mejor || score > mejor.score)) {
      mejor = { nota: n, score };
    }
  }
  return mejor && mejor.score >= 4 ? mejor.nota : null;
}

/** Renderizador SVG interactivo (0 dependencias) para bloques Mermaid flowchart/graph.
 * Cada nodo es clickeable: muestra sus conexiones y permite abrir o crear su nota en el Cerebro. */
function MermaidSvgPreview({
  codigo,
  notas,
  onAbrirNota,
  onCrearNotaDesdeNodo,
}: {
  codigo: string;
  notas: NotaResumenPkm[];
  onAbrirNota: (slug: string, repoSlug?: string) => void;
  onCrearNotaDesdeNodo: (titulo: string, conexiones: string[]) => void;
}) {
  const [nodoActivoId, setNodoActivoId] = useState<string | null>(null);
  const { nodos, aristas } = useMemo(() => {
    const nodosMap = new Map<string, string>();
    const edges: Array<{ de: string; a: string; etq: string }> = [];
    const limpiar = (raw: string) => {
      const m = /^([a-zA-Z0-9_-]+)\s*(?:\[\((.+?)\)\]|\[(.+?)\]|\((.+?)\)|\{(.+?)\})?$/.exec(raw.trim());
      if (!m) return null;
      const id = m[1]!;
      const label = (m[2] || m[3] || m[4] || m[5] || id)
        .replace(/^["']|["']$/g, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/\\n/g, "\n")
        .trim();
      if (!nodosMap.has(id) || nodosMap.get(id) === id) nodosMap.set(id, label);
      return id;
    };
    for (const rawLinea of codigo.split(/\r?\n/)) {
      const linea = rawLinea.replace(/%%.*$/, "").trim();
      if (!linea || /^(flowchart|graph|subgraph|end|classDef|style|class)\b/i.test(linea)) continue;
      const conPipe = /^(.+?)\s*(?:-->|==>|-.->|---)\s*\|([^|]+)\|\s*(.+)$/.exec(linea);
      if (conPipe) {
        const o = limpiar(conPipe[1]!);
        const d = limpiar(conPipe[3]!);
        if (o && d) edges.push({ de: o, a: d, etq: conPipe[2]!.trim() });
        continue;
      }
      const simple = /^(.+?)\s*(?:-->|==>|-.->|---)\s*(.+)$/.exec(linea);
      if (simple) {
        const o = limpiar(simple[1]!);
        const d = limpiar(simple[2]!);
        if (o && d) edges.push({ de: o, a: d, etq: "" });
      }
    }
    return { nodos: [...nodosMap.entries()], aristas: edges };
  }, [codigo]);

  if (nodos.length === 0) {
    return (
      <pre className="my-3 overflow-x-auto rounded-xl border border-line bg-canvas p-3 font-mono text-xs text-muted">
        {codigo}
      </pre>
    );
  }

  const BOX_W = 186;
  const BOX_H = 54;
  const GAP_X = 48;
  const GAP_Y = 52;
  const cols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(nodos.length))));
  const pos = new Map<string, { x: number; y: number }>();
  nodos.forEach(([id], idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    pos.set(id, { x: 24 + c * (BOX_W + GAP_X), y: 24 + r * (BOX_H + GAP_Y) });
  });
  const ancho = Math.max(460, cols * (BOX_W + GAP_X) + 12);
  const alto = Math.max(140, Math.ceil(nodos.length / cols) * (BOX_H + GAP_Y) + 16);

  const recortarAlBorde = (cx1: number, cy1: number, cx2: number, cy2: number) => {
    const dx = cx2 - cx1;
    const dy = cy2 - cy1;
    if (dx === 0 && dy === 0) return { x1: cx1, y1: cy1, x2: cx2, y2: cy2 };
    const hw = BOX_W / 2 + 2;
    const hh = BOX_H / 2 + 2;
    const t = Math.min(
      dx !== 0 ? hw / Math.abs(dx) : Infinity,
      dy !== 0 ? hh / Math.abs(dy) : Infinity,
    );
    const factor = Math.min(0.45, t);
    return {
      x1: cx1 + dx * factor,
      y1: cy1 + dy * factor,
      x2: cx2 - dx * factor,
      y2: cy2 - dy * factor,
    };
  };

  const partirLineas = (texto: string): [string, string?] => {
    const explicitas = texto
      .replace(/\\n/g, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (explicitas.length >= 2) {
      return [
        explicitas[0]!.length > 26 ? `${explicitas[0]!.slice(0, 25)}…` : explicitas[0]!,
        explicitas[1]!.length > 26 ? `${explicitas[1]!.slice(0, 25)}…` : explicitas[1]!,
      ];
    }
    const unica = explicitas[0] ?? texto;
    if (unica.length <= 24) return [unica];
    const corte = unica.lastIndexOf(" ", 24);
    if (corte > 6) {
      const l1 = unica.slice(0, corte).trim();
      const l2 = unica.slice(corte + 1).trim();
      return [l1, l2.length > 26 ? `${l2.slice(0, 25)}…` : l2];
    }
    return [unica.slice(0, 24), unica.slice(24, 49) + (unica.length > 49 ? "…" : "")];
  };

  const nodoActivo = nodoActivoId ? nodos.find(([id]) => id === nodoActivoId) ?? null : null;
  const conexionesEntrantes = nodoActivoId
    ? aristas
        .filter((e) => e.a === nodoActivoId)
        .map((e) => nodos.find(([id]) => id === e.de)?.[1] ?? e.de)
    : [];
  const conexionesSalientes = nodoActivoId
    ? aristas
        .filter((e) => e.de === nodoActivoId)
        .map((e) => nodos.find(([id]) => id === e.a)?.[1] ?? e.a)
    : [];
  const notaRelacionada = nodoActivo ? buscarNotaPorEtiqueta(nodoActivo[1], notas) : null;

  return (
    <div className="my-3 rounded-xl border border-accent/25 bg-canvas/70 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Rotulo className="text-accent">Diagrama interactivo</Rotulo>
          <span className="text-[11px] text-faint">Haz clic en cualquier nodo para inspeccionarlo</span>
        </div>
        <span className="font-mono text-[10px] text-faint">
          {nodos.length} nodos · {aristas.length} enlaces
        </span>
      </div>
      <div className="overflow-x-auto">
        <svg width={ancho} height={alto} className="block">
          <defs>
            <marker id="mmd-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
              <polygon points="0 0, 8 3.5, 0 7" fill="var(--c-accent)" />
            </marker>
          </defs>
          {aristas.map((e, i) => {
            const p1 = pos.get(e.de);
            const p2 = pos.get(e.a);
            if (!p1 || !p2) return null;
            const seg = recortarAlBorde(
              p1.x + BOX_W / 2,
              p1.y + BOX_H / 2,
              p2.x + BOX_W / 2,
              p2.y + BOX_H / 2,
            );
            const mx = (seg.x1 + seg.x2) / 2;
            const my = (seg.y1 + seg.y2) / 2;
            const resaltada = !nodoActivoId || e.de === nodoActivoId || e.a === nodoActivoId;
            return (
              <g key={i} style={{ opacity: resaltada ? 1 : 0.22, transition: "opacity 160ms ease" }}>
                <line
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke="var(--c-accent)"
                  strokeOpacity={resaltada ? 0.85 : 0.35}
                  strokeWidth={nodoActivoId && resaltada ? 2 : 1.5}
                  markerEnd="url(#mmd-arrow)"
                />
                {e.etq && (
                  <g>
                    <rect
                      x={mx - Math.min(54, e.etq.length * 3.1 + 8)}
                      y={my - 11}
                      width={Math.min(108, e.etq.length * 6.2 + 16)}
                      height="15"
                      rx="4"
                      fill="var(--c-canvas)"
                      fillOpacity="0.92"
                    />
                    <text x={mx} y={my} textAnchor="middle" fill="var(--c-muted)" fontSize="9">
                      {e.etq.slice(0, 20)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {nodos.map(([id, label]) => {
            const p = pos.get(id)!;
            const [l1, l2] = partirLineas(label);
            const seleccionado = nodoActivoId === id;
            const conectado =
              !nodoActivoId ||
              seleccionado ||
              aristas.some((e) => (e.de === nodoActivoId && e.a === id) || (e.a === nodoActivoId && e.de === id));
            const tieneNota = Boolean(buscarNotaPorEtiqueta(label, notas));
            return (
              <g
                key={id}
                transform={`translate(${p.x},${p.y})`}
                onClick={() => setNodoActivoId(seleccionado ? null : id)}
                className="cursor-pointer"
                style={{ opacity: conectado ? 1 : 0.35, transition: "opacity 160ms ease" }}
              >
                <rect
                  width={BOX_W}
                  height={BOX_H}
                  rx="10"
                  fill={seleccionado ? "var(--c-accent-soft)" : "var(--c-raised)"}
                  stroke={seleccionado ? "var(--c-accent)" : "var(--c-line-strong)"}
                  strokeWidth={seleccionado ? 2 : 1.2}
                />
                {tieneNota && (
                  <circle
                    cx={BOX_W - 10}
                    cy={10}
                    r="3.2"
                    fill="var(--c-live)"
                  />
                )}
                <text
                  x={BOX_W / 2}
                  y={l2 ? 22 : 31}
                  textAnchor="middle"
                  fill="var(--c-ink)"
                  fontSize="11"
                  fontWeight="500"
                >
                  <tspan x={BOX_W / 2}>{l1}</tspan>
                  {l2 && (
                    <tspan x={BOX_W / 2} dy="15" fill="var(--c-muted)" fontSize="10" fontWeight="400">
                      {l2}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {nodoActivo && (
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-accent/35 bg-raised/70 p-3 text-xs">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">
                {nodoActivo[1].replace(/\n/g, " · ")}
              </span>
              {notaRelacionada && (
                <span className="rounded-full border border-live/35 bg-live/10 px-2 py-0.5 font-mono text-[10px] text-live">
                  Documentado
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] text-muted">
              {conexionesEntrantes.length > 0 && (
                <span>
                  <strong className="text-faint">Recibe de:</strong>{" "}
                  {conexionesEntrantes.map((c) => c.split("\n")[0]).join(", ")}
                </span>
              )}
              {conexionesSalientes.length > 0 && (
                <span>
                  <strong className="text-faint">Conecta con:</strong>{" "}
                  {conexionesSalientes.map((c) => c.split("\n")[0]).join(", ")}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {notaRelacionada ? (
              <Boton
                tamano="sm"
                variante="primario"
                onClick={() => onAbrirNota(notaRelacionada.slug, notaRelacionada.repoSlug)}
              >
                Abrir nota relacionada
              </Boton>
            ) : (
              <Boton
                tamano="sm"
                variante="secundario"
                icono={<Plus size={12} />}
                onClick={() =>
                  onCrearNotaDesdeNodo(
                    nodoActivo[1].split("\n")[0] || nodoActivo[0],
                    [...conexionesEntrantes, ...conexionesSalientes].map((c) => c.split("\n")[0] || c),
                  )
                }
              >
                Documentar módulo
              </Boton>
            )}
            <BotonIcono etiqueta="Cerrar inspección" className="size-7" onClick={() => setNodoActivoId(null)}>
              <X size={12} />
            </BotonIcono>
          </div>
        </div>
      )}
    </div>
  );
}

/** Renderizador Markdown completo (sin dependencias): títulos, listas, citas, tablas, **negrita**, *cursiva*, `código`, [[wikilinks]] y Mermaid SVG. */
function MarkdownConWikilinks({
  contenido,
  notas,
  onAbrirLink,
  onCrearNotaDesdeNodo,
}: {
  contenido: string;
  notas: NotaResumenPkm[];
  onAbrirLink: (destino: string, repoSlug?: string) => void;
  onCrearNotaDesdeNodo: (titulo: string, conexiones: string[]) => void;
}) {
  const bloques = useMemo(() => {
    const out: Array<{ tipo: "texto" | "mermaid" | "codigo"; contenido: string; lang?: string }> = [];
    const re = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(contenido)) !== null) {
      if (m.index > last) out.push({ tipo: "texto", contenido: contenido.slice(last, m.index) });
      const lang = (m[1] || "").toLowerCase();
      out.push({ tipo: lang === "mermaid" ? "mermaid" : "codigo", contenido: m[2] || "", lang });
      last = m.index + m[0].length;
    }
    if (last < contenido.length) out.push({ tipo: "texto", contenido: contenido.slice(last) });
    return out;
  }, [contenido]);

  const renderInline = (texto: string) => {
    const tokenRe =
      /(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\(https?:\/\/[^)]+\)|\*[^*\n]+\*)/g;
    const partes = texto.split(tokenRe);
    return partes.map((parte, i) => {
      if (!parte) return null;
      const wiki = /^\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]$/.exec(parte);
      if (wiki) {
        const destino = wiki[1]!.trim();
        const etiqueta = (wiki[2] || destino).trim();
        return (
          <button
            key={i}
            type="button"
            onClick={() => onAbrirLink(destino)}
            className="mx-0.5 inline-flex items-center rounded-md border border-accent/40 bg-accent-soft/50 px-1.5 py-0.5 font-mono text-[11px] text-accent hover:bg-accent hover:text-white cursor-pointer transition"
          >
            {etiqueta}
          </button>
        );
      }
      if (parte.startsWith("`") && parte.endsWith("`") && parte.length >= 2) {
        return (
          <code
            key={i}
            className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink"
          >
            {parte.slice(1, -1)}
          </code>
        );
      }
      if (
        (parte.startsWith("**") && parte.endsWith("**")) ||
        (parte.startsWith("__") && parte.endsWith("__"))
      ) {
        return (
          <strong key={i} className="font-semibold text-ink">
            {parte.slice(2, -2)}
          </strong>
        );
      }
      if (parte.startsWith("*") && parte.endsWith("*") && parte.length >= 3) {
        return (
          <em key={i} className="italic text-ink/90">
            {parte.slice(1, -1)}
          </em>
        );
      }
      const enlace = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(parte);
      if (enlace) {
        return (
          <a
            key={i}
            href={enlace[2]}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline decoration-accent/50 hover:decoration-accent"
          >
            {enlace[1]}
          </a>
        );
      }
      return <span key={i}>{parte}</span>;
    });
  };

  const renderSeccionTexto = (texto: string) => {
    const lineas = texto.split(/\r?\n/);
    const nodosUi: React.ReactNode[] = [];
    let i = 0;

    while (i < lineas.length) {
      const l = lineas[i]!.trimEnd();

      // Tabla Markdown: encabezado | a | b | seguido de | --- | --- |
      if (
        l.trim().startsWith("|") &&
        i + 1 < lineas.length &&
        /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lineas[i + 1]!)
      ) {
        const partirFila = (fila: string) =>
          fila
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((c) => c.trim());
        const cabeceras = partirFila(l);
        i += 2;
        const filas: string[][] = [];
        while (i < lineas.length && lineas[i]!.trim().startsWith("|")) {
          filas.push(partirFila(lineas[i]!));
          i += 1;
        }
        nodosUi.push(
          <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-line">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-raised/80 text-ink">
                <tr>
                  {cabeceras.map((c, ci) => (
                    <th key={ci} className="border-b border-line px-3 py-2 font-semibold">
                      {renderInline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((fila, fi) => (
                  <tr key={fi} className="border-b border-line/60 last:border-b-0">
                    {cabeceras.map((_c, ci) => (
                      <td key={ci} className="px-3 py-1.5 text-muted">
                        {renderInline(fila[ci] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      if (!l.trim()) {
        nodosUi.push(<div key={i} className="h-1.5" />);
      } else if (/^---+$/.test(l.trim())) {
        nodosUi.push(<hr key={i} className="my-2 border-line" />);
      } else if (/^###\s+/.test(l)) {
        nodosUi.push(
          <h3 key={i} className="pt-2 text-sm font-semibold text-ink">
            {renderInline(l.replace(/^###\s+/, ""))}
          </h3>,
        );
      } else if (/^##\s+/.test(l)) {
        nodosUi.push(
          <h2 key={i} className="pt-3 text-base font-semibold text-ink border-b border-line pb-1">
            {renderInline(l.replace(/^##\s+/, ""))}
          </h2>,
        );
      } else if (/^#\s+/.test(l)) {
        nodosUi.push(
          <h1 key={i} className="text-lg font-bold text-ink">
            {renderInline(l.replace(/^#\s+/, ""))}
          </h1>,
        );
      } else if (/^\s*[-*]\s+\[([ xX~-])\]\s+/.test(l)) {
        const m = /^\s*[-*]\s+\[([ xX~-])\]\s+(.+)$/.exec(l)!;
        const hecha = m[1]!.toLowerCase() === "x";
        nodosUi.push(
          <div key={i} className="flex items-start gap-2 pl-2 text-sm text-muted">
            <span className={`font-mono text-xs ${hecha ? "text-live" : "text-accent"}`}>
              {hecha ? "☑" : m[1] === "-" ? "◐" : "☐"}
            </span>
            <span className={hecha ? "line-through text-faint" : ""}>{renderInline(m[2]!)}</span>
          </div>,
        );
      } else if (/^\s*[-*]\s+/.test(l)) {
        nodosUi.push(
          <div key={i} className="flex gap-2 pl-2 text-sm text-muted">
            <span className="text-accent">•</span>
            <span>{renderInline(l.replace(/^\s*[-*]\s+/, ""))}</span>
          </div>,
        );
      } else if (/^\s*\d+\.\s+/.test(l)) {
        const m = /^\s*(\d+)\.\s+(.+)$/.exec(l)!;
        nodosUi.push(
          <div key={i} className="flex gap-2 pl-2 text-sm text-muted">
            <span className="font-mono text-xs text-accent">{m[1]}.</span>
            <span>{renderInline(m[2]!)}</span>
          </div>,
        );
      } else if (/^>\s*/.test(l)) {
        nodosUi.push(
          <blockquote
            key={i}
            className="rounded-r-lg border-l-2 border-accent bg-raised/40 px-3 py-1.5 text-xs italic text-muted"
          >
            {renderInline(l.replace(/^>\s*/, ""))}
          </blockquote>,
        );
      } else {
        nodosUi.push(
          <p key={i} className="text-sm text-muted">
            {renderInline(l)}
          </p>,
        );
      }
      i += 1;
    }

    return nodosUi;
  };

  return (
    <div className="space-y-2 text-sm leading-relaxed text-ink">
      {bloques.map((b, idx) => {
        if (b.tipo === "mermaid") {
          return (
            <MermaidSvgPreview
              key={idx}
              codigo={b.contenido}
              notas={notas}
              onAbrirNota={onAbrirLink}
              onCrearNotaDesdeNodo={onCrearNotaDesdeNodo}
            />
          );
        }
        if (b.tipo === "codigo") {
          return (
            <pre
              key={idx}
              className="my-2 overflow-x-auto rounded-xl border border-line bg-canvas p-3 font-mono text-xs text-muted"
            >
              {b.contenido}
            </pre>
          );
        }
        return (
          <div key={idx} className="space-y-1.5">
            {renderSeccionTexto(b.contenido)}
          </div>
        );
      })}
    </div>
  );
}

export default function CerebroPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const claveNotas = `/workspaces/${workspaceId}/notes`;
  const recurso = useRecurso<{ notes: NotaResumenPkm[]; grafo: GrafoNotasPkm }>(claveNotas);

  const [vista, setVista] = useState<"documento" | "grafo">("documento");
  const [nodoHoverGrafo, setNodoHoverGrafo] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [repoFiltro, setRepoFiltro] = useState("");
  const [repoSubida, setRepoSubida] = useState("");
  const [seleccionada, setSeleccionada] = useState<NotaCompletaPkm | null>(null);
  const [editando, setEditando] = useState(false);
  const [tituloEdit, setTituloEdit] = useState("");
  const [contenidoEdit, setContenidoEdit] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [menuCerebroAbierto, setMenuCerebroAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const inputFilesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuCerebroAbierto) return;
    const cerrar = () => setMenuCerebroAbierto(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("click", cerrar);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", cerrar);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuCerebroAbierto]);

  const notas = recurso.datos?.notes ?? [];
  const grafo = recurso.datos?.grafo ?? { nodos: [], aristas: [] };

  const repos = useMemo(() => {
    const s = new Set<string>();
    for (const n of notas) if (n.repoSlug) s.add(n.repoSlug);
    return [...s].sort();
  }, [notas]);

  const notasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return notas.filter((n) => {
      if (repoFiltro && n.repoSlug !== repoFiltro) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.slug.toLowerCase().includes(q) ||
        n.excerpt.toLowerCase().includes(q)
      );
    });
  }, [notas, busqueda, repoFiltro]);

  async function abrirNota(slug: string, repoSlug?: string, mantenerGrafo = false) {
    setEditando(false);
    const qs = repoSlug !== undefined ? `?repoSlug=${encodeURIComponent(repoSlug)}` : "";
    try {
      const { note } = await api.get<{ note: NotaCompletaPkm }>(
        `/workspaces/${workspaceId}/notes/${encodeURIComponent(slug)}${qs}`,
      );
      setSeleccionada(note);
      setTituloEdit(note.title);
      setContenidoEdit(note.contentMd);
      if (!mantenerGrafo) setVista("documento");
    } catch {
      // Si el wikilink apunta a una nota fantasma, ofrecer crearla
      const slugLimpio = slug
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9/_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setSeleccionada({
        id: "",
        repoSlug: repoFiltro || "",
        slug: slugLimpio || "nueva-nota",
        title: slug,
        contentMd: `# ${slug}\n\nDocumentación creada desde enlace en Cerebro PKM.\n`,
        links: [],
        sha256: "",
        updatedAt: new Date().toISOString(),
      });
      setTituloEdit(slug);
      setContenidoEdit(`# ${slug}\n\nDocumentación creada desde enlace en Cerebro PKM.\n`);
      setEditando(true);
      setVista("documento");
    }
  }

  function crearNotaDesdeNodo(titulo: string, conexiones: string[]) {
    const slugLimpio = titulo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9/_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const plantilla = [
      `# ${titulo}`,
      "",
      "## Qué hace este módulo",
      "Describe aquí el propósito, arquitectura y decisiones clave.",
      "",
      ...(conexiones.length > 0
        ? ["## Conexiones en la arquitectura", ...conexiones.map((c) => `- [[${c}]]`), ""]
        : []),
    ].join("\n");
    setSeleccionada({
      id: "",
      repoSlug: seleccionada?.repoSlug || repoSubida.trim() || repoFiltro,
      slug: slugLimpio || `modulo-${Date.now().toString(36)}`,
      title: titulo,
      contentMd: plantilla,
      links: [],
      sha256: "",
      updatedAt: new Date().toISOString(),
    });
    setTituloEdit(titulo);
    setContenidoEdit(plantilla);
    setEditando(true);
    setVista("documento");
  }

  useEffect(() => {
    if (!seleccionada && notas.length > 0) {
      void abrirNota(notas[0]!.slug, notas[0]!.repoSlug);
    }
  }, [notas.length]);

  async function guardarNotaActual() {
    if (!seleccionada) return;
    setGuardando(true);
    setAviso(null);
    try {
      const { note } = await api.put<{ note: NotaCompletaPkm }>(
        `/workspaces/${workspaceId}/notes/${encodeURIComponent(seleccionada.slug)}`,
        {
          repoSlug: seleccionada.repoSlug || repoSubida.trim(),
          title: tituloEdit.trim() || seleccionada.slug,
          contentMd: contenidoEdit,
        },
      );
      setSeleccionada(note);
      setEditando(false);
      invalidar(claveNotas);
      setAviso(`Nota «${note.title}» guardada en la nube.`);
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "No se pudo guardar la nota.");
    } finally {
      setGuardando(false);
    }
  }

  async function subirLoteMarkdown(archivos: FileList) {
    setGuardando(true);
    setAviso(null);
    try {
      const payloadNotas: Array<{ slug: string; title: string; contentMd: string }> = [];
      for (const f of Array.from(archivos)) {
        const contentMd = await f.text();
        const base = f.name.replace(/\.md$/i, "");
        const h1 = /^#\s+(.+)$/m.exec(contentMd)?.[1]?.trim();
        payloadNotas.push({
          slug: base,
          title: h1 || base,
          contentMd,
        });
      }
      const res = await api.post<{ creadas: number; actualizadas: number; sinCambios: number }>(
        `/workspaces/${workspaceId}/notes/sync`,
        {
          repoSlug: (repoSubida || repoFiltro).trim(),
          notas: payloadNotas,
        },
      );
      invalidar(claveNotas);
      setAviso(
        `Cerebro sincronizado: ${res.creadas} nueva(s), ${res.actualizadas} actualizada(s), ${res.sinCambios} sin cambios (SHA-256).`,
      );
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "No se pudieron subir las notas Markdown.");
    } finally {
      setGuardando(false);
    }
  }

  async function borrarNotaActual() {
    if (!seleccionada?.id) return;
    setGuardando(true);
    try {
      const qs = `?repoSlug=${encodeURIComponent(seleccionada.repoSlug)}`;
      await api.delete(`/workspaces/${workspaceId}/notes/${encodeURIComponent(seleccionada.slug)}${qs}`);
      setSeleccionada(null);
      invalidar(claveNotas);
      setAviso("Nota eliminada del Cerebro PKM.");
    } finally {
      setGuardando(false);
    }
  }

  // Posiciones circulares deterministas para el Grafo de Conocimiento SVG
  const layoutGrafo = useMemo(() => {
    const cx = 340;
    const cy = 220;
    const radio = Math.min(180, 90 + grafo.nodos.length * 8);
    const map = new Map<string, { x: number; y: number }>();
    grafo.nodos.forEach((n, idx) => {
      const ang = (idx / Math.max(1, grafo.nodos.length)) * Math.PI * 2 - Math.PI / 2;
      map.set(n.id, {
        x: Math.round(cx + Math.cos(ang) * radio),
        y: Math.round(cy + Math.sin(ang) * radio * 0.8),
      });
    });
    return map;
  }, [grafo.nodos]);

  return (
    <div className="px-6 lg:px-8 py-6 grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold flex items-center gap-2">
            <BookOpen size={17} className="text-accent" /> Cerebro PKM
          </h1>
          <p className="mt-0.5 text-xs text-faint">
            Notas <code className="font-mono">.md</code> sincronizadas con <code className="font-mono">[[wikilinks]]</code> y grafo compartido.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-line/80 bg-raised/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVista("documento")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer ${
                vista === "documento" ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <FileText size={13} /> Documento
            </button>
            <button
              type="button"
              onClick={() => setVista("grafo")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 cursor-pointer ${
                vista === "grafo" ? "bg-accent text-white font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              <Network size={13} /> Grafo ({grafo.nodos.length})
            </button>
          </div>

          <input
            ref={inputFilesRef}
            type="file"
            multiple
            accept=".md,.markdown,text/markdown"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void subirLoteMarkdown(e.target.files);
              e.target.value = "";
            }}
          />

          <Boton
            tamano="sm"
            variante="primario"
            icono={<Plus size={13} />}
            onClick={() => {
              const slug = `nota-${Date.now().toString(36)}`;
              setSeleccionada({
                id: "",
                repoSlug: repoSubida.trim() || repoFiltro,
                slug,
                title: "Nueva nota",
                contentMd: "# Nueva nota\n\nEscribe aquí usando [[wikilinks]] o bloques ```mermaid.\n",
                links: [],
                sha256: "",
                updatedAt: new Date().toISOString(),
              });
              setTituloEdit("Nueva nota");
              setContenidoEdit("# Nueva nota\n\nEscribe aquí usando [[wikilinks]] o bloques ```mermaid.\n");
              setEditando(true);
              setVista("documento");
            }}
          >
            Nueva nota
          </Boton>

          <div className="relative">
            <button
              type="button"
              title="Más opciones de Cerebro"
              onClick={(e) => {
                e.stopPropagation();
                setMenuCerebroAbierto((v) => !v);
              }}
              className="grid size-8 place-items-center rounded-full border border-line bg-raised/70 text-muted hover:border-accent hover:text-ink cursor-pointer transition"
            >
              <MoreHorizontal size={15} />
            </button>
            {menuCerebroAbierto && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-10 z-30 w-60 rounded-xl border border-line-strong bg-surface p-2 shadow-2xl grid gap-1.5"
              >
                <div className="px-1 pt-0.5 text-[10px] font-mono uppercase tracking-wider text-faint">
                  Importación de notas
                </div>
                <input
                  type="text"
                  placeholder="repoSlug opcional (ej. frontend)"
                  value={repoSubida}
                  onChange={(e) => setRepoSubida(e.target.value)}
                  className="w-full rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => {
                    setMenuCerebroAbierto(false);
                    inputFilesRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-ink hover:bg-raised cursor-pointer disabled:opacity-50"
                >
                  <Upload size={13} className="text-accent" /> Subir archivos .md
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {aviso && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/30 px-3 py-2 text-xs text-ink">
          <span>{aviso}</span>
          <BotonIcono etiqueta="Cerrar aviso" className="size-6" onClick={() => setAviso(null)}>
            <X size={12} />
          </BotonIcono>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[270px_minmax(0,1fr)] items-start">
        {/* Sidebar de notas */}
        <Tarjeta className="p-3 grid gap-2.5">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-2.5 text-faint" />
            <input
              type="text"
              placeholder="Buscar notas…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full rounded-lg border border-line bg-canvas pl-8 pr-2.5 py-1.5 text-xs text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </div>

          {repos.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setRepoFiltro("")}
                className={`rounded-full border px-2 py-0.5 text-[10px] cursor-pointer ${
                  !repoFiltro ? "border-accent bg-accent text-white" : "border-line bg-raised text-muted"
                }`}
              >
                Todas ({notas.length})
              </button>
              {repos.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRepoFiltro(r === repoFiltro ? "" : r)}
                  className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] cursor-pointer ${
                    repoFiltro === r ? "border-accent bg-accent text-white" : "border-line bg-raised text-muted"
                  }`}
                >
                  <GitBranch size={9} /> {r}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-1 max-h-[62vh] overflow-y-auto">
            {notasFiltradas.length === 0 ? (
              <p className="py-6 text-center text-xs text-faint">
                Aún no hay notas PKM. Sube archivos <code className="font-mono">.md</code> o sincroniza desde DevUp Desktop.
              </p>
            ) : (
              notasFiltradas.map((n) => {
                const activa = seleccionada?.slug === n.slug && seleccionada?.repoSlug === n.repoSlug;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void abrirNota(n.slug, n.repoSlug)}
                    className={`w-full rounded-xl border px-2.5 py-2 text-left cursor-pointer transition ${
                      activa
                        ? "border-accent bg-accent-soft/50 text-ink"
                        : "border-transparent bg-raised/40 text-muted hover:border-line hover:text-ink"
                    }`}
                  >
                    <div className="text-xs font-medium text-ink truncate">{n.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-faint">
                      {n.repoSlug && <span className="text-accent">{n.repoSlug}</span>}
                      <span>{n.links.length} enlace(s)</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Tarjeta>

        {/* Visor / Editor o Red Neuronal */}
        {vista === "grafo" ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] items-start">
            <Tarjeta className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Red neuronal del conocimiento (estilo Obsidian)</h2>
                  <p className="text-xs text-faint">
                    Pasa el ratón para ver conexiones · haz clic en un nodo para leer su nota al instante a la derecha.
                  </p>
                </div>
                <span className="font-mono text-xs text-muted">
                  {grafo.nodos.length} nodos · {grafo.aristas.length} enlaces
                </span>
              </div>
              <div className="overflow-auto rounded-xl border border-line bg-canvas/60">
                <svg width="680" height="440" className="mx-auto block">
                  {grafo.aristas.map((a, i) => {
                    const p1 = layoutGrafo.get(a.origen);
                    const p2 = layoutGrafo.get(a.destino);
                    if (!p1 || !p2) return null;
                    const foco = nodoHoverGrafo;
                    const activa = !foco || a.origen === foco || a.destino === foco;
                    return (
                      <line
                        key={i}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="var(--c-accent)"
                        strokeOpacity={foco ? (activa ? 0.85 : 0.1) : 0.45}
                        strokeWidth={foco && activa ? 2 : 1.3}
                        style={{ transition: "stroke-opacity 150ms ease" }}
                      />
                    );
                  })}
                  {grafo.nodos.map((n) => {
                    const p = layoutGrafo.get(n.id);
                    if (!p) return null;
                    const foco = nodoHoverGrafo;
                    const conectado =
                      !foco ||
                      n.id === foco ||
                      grafo.aristas.some((a) => (a.origen === foco && a.destino === n.id) || (a.destino === foco && a.origen === n.id));
                    const esSeleccionada = seleccionada?.slug === n.slug;
                    const radio = Math.min(20, 10 + n.conexiones * 2);
                    return (
                      <g
                        key={n.id}
                        transform={`translate(${p.x},${p.y})`}
                        className="cursor-pointer"
                        style={{ opacity: conectado ? 1 : 0.25, transition: "opacity 150ms ease" }}
                        onMouseEnter={() => setNodoHoverGrafo(n.id)}
                        onMouseLeave={() => setNodoHoverGrafo(null)}
                        onClick={() => void abrirNota(n.slug, n.repoSlug || undefined, true)}
                      >
                        <circle
                          r={radio}
                          fill={n.fantasma ? "var(--c-canvas)" : esSeleccionada ? "var(--c-live)" : "var(--c-accent)"}
                          fillOpacity={n.fantasma ? 1 : 0.88}
                          stroke={esSeleccionada ? "var(--c-ink)" : n.fantasma ? "var(--c-muted)" : "var(--c-ink)"}
                          strokeDasharray={n.fantasma ? "3 3" : undefined}
                          strokeWidth={esSeleccionada ? 2.4 : 1.4}
                        />
                        <text
                          y={radio + 14}
                          textAnchor="middle"
                          fill="var(--c-ink)"
                          fontSize="10"
                          fontWeight={esSeleccionada ? "600" : "400"}
                        >
                          {n.title.length > 22 ? `${n.title.slice(0, 21)}…` : n.title}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </Tarjeta>

            <Tarjeta className="p-4 grid gap-3">
              {seleccionada ? (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-line pb-2.5">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-ink">{seleccionada.title}</h3>
                      <span className="font-mono text-[10px] text-faint">
                        {seleccionada.slug}.md · {seleccionada.links.length} enlace(s)
                      </span>
                    </div>
                    <Boton
                      tamano="sm"
                      variante="secundario"
                      onClick={() => setVista("documento")}
                    >
                      Abrir completa
                    </Boton>
                  </div>
                  <div className="max-h-[360px] overflow-y-auto pr-1 text-xs">
                    <MarkdownConWikilinks
                      contenido={seleccionada.contentMd}
                      notas={notas}
                      onAbrirLink={(dest, repo) => void abrirNota(dest, repo, true)}
                      onCrearNotaDesdeNodo={crearNotaDesdeNodo}
                    />
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-xs text-faint">
                  Haz clic en cualquier nodo del grafo para previsualizar su contenido aquí.
                </p>
              )}
            </Tarjeta>
          </div>
        ) : seleccionada ? (
          <Tarjeta className="p-5 grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-ink">{seleccionada.title}</h2>
                  {seleccionada.repoSlug && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent-soft/40 px-2 py-0.5 font-mono text-[10px] text-accent">
                      <GitBranch size={10} /> {seleccionada.repoSlug}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-faint">
                  {seleccionada.slug}.md · {seleccionada.links.length} wikilink(s)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {editando ? (
                  <>
                    <Boton tamano="sm" variante="primario" icono={<Save size={13} />} disabled={guardando} onClick={() => void guardarNotaActual()}>
                      Guardar
                    </Boton>
                    <Boton tamano="sm" variante="fantasma" onClick={() => setEditando(false)}>
                      Cancelar
                    </Boton>
                  </>
                ) : (
                  <>
                    <Boton tamano="sm" variante="fantasma" icono={<Pencil size={13} />} onClick={() => setEditando(true)}>
                      Editar
                    </Boton>
                    {seleccionada.id && (
                      <Boton tamano="sm" variante="fantasma" icono={<Trash2 size={13} />} disabled={guardando} onClick={() => void borrarNotaActual()}>
                        Borrar
                      </Boton>
                    )}
                  </>
                )}
              </div>
            </div>

            {editando ? (
              <div className="grid gap-3">
                <input
                  type="text"
                  value={tituloEdit}
                  onChange={(e) => setTituloEdit(e.target.value)}
                  placeholder="Título de la nota"
                  className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink focus:border-accent focus:outline-none"
                />
                <textarea
                  value={contenidoEdit}
                  onChange={(e) => setContenidoEdit(e.target.value)}
                  rows={18}
                  className="w-full rounded-xl border border-line bg-canvas p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
            ) : (
              <>
                <MarkdownConWikilinks
                  contenido={seleccionada.contentMd}
                  notas={notas}
                  onAbrirLink={(dest, repo) => void abrirNota(dest, repo)}
                  onCrearNotaDesdeNodo={crearNotaDesdeNodo}
                />
                {(() => {
                  const entrantes = notas.filter(
                    (n) =>
                      n.slug !== seleccionada.slug &&
                      n.links.some((l) => l.toLowerCase() === seleccionada.slug.toLowerCase()),
                  );
                  if (entrantes.length === 0) return null;
                  return (
                    <div className="mt-2 border-t border-line pt-3">
                      <Rotulo className="mb-2">Mencionada desde ({entrantes.length})</Rotulo>
                      <div className="flex flex-wrap gap-1.5">
                        {entrantes.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => void abrirNota(n.slug, n.repoSlug)}
                            className="presionable inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/60 px-2.5 py-1 text-xs text-ink hover:border-accent/50"
                          >
                            <FileText size={11} className="text-accent" />
                            {n.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </Tarjeta>
        ) : (
          <Tarjeta className="p-8 text-center text-xs text-faint">
            Selecciona una nota de la izquierda o sube archivos <code className="font-mono">docs/notas/*.md</code> para comenzar.
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
