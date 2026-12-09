/**
 * Importador nativo en navegador (sin dependencias) para diagramas:
 * - DevUp JSON (`.devup/arquitectura.json`)
 * - Draw.io / diagrams.net (`.drawio` / `.xml`, plano y comprimido vía `DecompressionStream("deflate-raw")`)
 * - Excalidraw (`.excalidraw`)
 * - Mermaid flowchart/graph (`.mmd`, `.mermaid`, `.md`)
 *
 * Produce el payload canónico aceptado por `POST /workspaces/:id/architecture/importar-devup`.
 */

export type FormatoDiagramaWeb = "devup-json" | "drawio" | "excalidraw" | "mermaid";

export interface NodoDevUpPayload {
  id: string;
  titulo: string;
  capa: string;
  detalle?: string;
}

export interface AristaDevUpPayload {
  origen: string;
  destino: string;
  etiqueta?: string;
}

export interface PayloadArquitecturaDevUp {
  version: number;
  titulo: string;
  nodos: NodoDevUpPayload[];
  aristas: AristaDevUpPayload[];
}

function limpiarTexto(s: unknown): string {
  return String(s ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function inferirCapa(titulo: string): string {
  const t = titulo.toLowerCase();
  if (/(postgres|mysql|mongo|sqlite|redis|supabase|neon|db|base de datos|almac|s3|bucket|r2|blob|cache)/.test(t)) {
    return "datos";
  }
  if (/(web|front|ui|react|next|vue|angular|app|cliente|móvil|mobile|navegador|landing)/.test(t)) {
    return "interfaz";
  }
  if (/(cloudflare|railway|vercel|docker|aws|gcp|cdn|dns|ci|cd|github|stripe|oauth|auth|webhook|smtp|cola|queue|kafka|rabbit)/.test(t)) {
    return "infra";
  }
  return "logica";
}

function idSeguro(raw: string, indice: number): string {
  const base = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || `nodo-${indice + 1}`;
}

async function inflarDrawioDeflateRaw(base64: string): Promise<string | null> {
  try {
    if (typeof DecompressionStream === "undefined") return null;
    const bin = atob(base64.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const inflado = await new Response(stream).text();
    try {
      return decodeURIComponent(inflado);
    } catch {
      return inflado;
    }
  } catch {
    return null;
  }
}

function leerAtributosXml(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag)) !== null) {
    out[m[1]!] = m[2]!;
  }
  return out;
}

export async function parsearDrawioWeb(xmlCrudo: string, tituloBase = "Diagrama Draw.io"): Promise<PayloadArquitecturaDevUp> {
  let xml = xmlCrudo;
  if (!/<mxCell\b/i.test(xml)) {
    const diagMatch = /<diagram[^>]*>([\s\S]*?)<\/diagram>/i.exec(xml);
    if (diagMatch?.[1]) {
      const interno = diagMatch[1].trim();
      if (interno && !interno.startsWith("<")) {
        const descomp = await inflarDrawioDeflateRaw(interno);
        if (descomp) xml = descomp;
      }
    }
  }

  const nodosMap = new Map<string, NodoDevUpPayload>();
  const aristas: AristaDevUpPayload[] = [];
  const celdas = xml.match(/<mxCell\b[^>]*>/gi) ?? [];

  for (const tag of celdas) {
    const attrs = leerAtributosXml(tag);
    const id = attrs.id?.trim();
    if (!id || id === "0" || id === "1") continue;

    if (attrs.edge === "1" || (attrs.source && attrs.target)) {
      if (attrs.source && attrs.target) {
        const etq = limpiarTexto(attrs.value).slice(0, 60);
        aristas.push({
          origen: attrs.source,
          destino: attrs.target,
          ...(etq ? { etiqueta: etq } : {}),
        });
      }
      continue;
    }

    if (attrs.vertex === "1" || attrs.value) {
      const titulo = limpiarTexto(attrs.value).slice(0, 120);
      if (!titulo) continue;
      nodosMap.set(id, {
        id,
        titulo,
        capa: inferirCapa(titulo),
      });
    }
  }

  const nodos = [...nodosMap.values()];
  const idsValidos = new Set(nodos.map((n) => n.id));
  return {
    version: 1,
    titulo: tituloBase,
    nodos,
    aristas: aristas.filter((a) => idsValidos.has(a.origen) && idsValidos.has(a.destino)),
  };
}

interface ElementoExcalidraw {
  id?: string;
  type?: string;
  isDeleted?: boolean;
  text?: string;
  containerId?: string | null;
  startBinding?: { elementId?: string } | null;
  endBinding?: { elementId?: string } | null;
  boundElements?: Array<{ id?: string; type?: string }> | null;
}

export function parsearExcalidrawWeb(jsonCrudo: string, tituloBase = "Diagrama Excalidraw"): PayloadArquitecturaDevUp {
  const data = JSON.parse(jsonCrudo) as { elements?: ElementoExcalidraw[] };
  const elementos = (Array.isArray(data.elements) ? data.elements : []).filter((e) => !e.isDeleted);

  const textoPorContenedor = new Map<string, string>();
  for (const el of elementos) {
    if (el.type === "text" && el.containerId && el.text) {
      const previo = textoPorContenedor.get(el.containerId);
      const limpio = limpiarTexto(el.text);
      textoPorContenedor.set(el.containerId, previo ? `${previo} ${limpio}` : limpio);
    }
  }

  const formas = new Set(["rectangle", "ellipse", "diamond", "frame"]);
  const nodosMap = new Map<string, NodoDevUpPayload>();

  for (const el of elementos) {
    if (!el.id) continue;
    if (el.type && formas.has(el.type)) {
      const titulo = (textoPorContenedor.get(el.id) || "").slice(0, 120);
      if (!titulo) continue;
      nodosMap.set(el.id, {
        id: el.id,
        titulo,
        capa: inferirCapa(titulo),
      });
    } else if (el.type === "text" && !el.containerId && el.text) {
      const titulo = limpiarTexto(el.text).slice(0, 120);
      if (!titulo) continue;
      nodosMap.set(el.id, {
        id: el.id,
        titulo,
        capa: inferirCapa(titulo),
      });
    }
  }

  const idsValidos = new Set(nodosMap.keys());
  const aristas: AristaDevUpPayload[] = [];
  for (const el of elementos) {
    if (el.type !== "arrow" && el.type !== "line") continue;
    const origen = el.startBinding?.elementId;
    const destino = el.endBinding?.elementId;
    if (origen && destino && idsValidos.has(origen) && idsValidos.has(destino)) {
      const etq = (el.id ? textoPorContenedor.get(el.id) : "")?.slice(0, 60);
      aristas.push({ origen, destino, ...(etq ? { etiqueta: etq } : {}) });
    }
  }

  return {
    version: 1,
    titulo: tituloBase,
    nodos: [...nodosMap.values()],
    aristas,
  };
}

function parsearDeclaracionNodoMermaid(token: string): { id: string; titulo: string } | null {
  const t = token.trim();
  if (!t) return null;
  const formas = [
    /^([a-zA-Z0-9_-]+)\s*\[\((.+?)\)\]$/,
    /^([a-zA-Z0-9_-]+)\s*\(\[(.+?)\]\)$/,
    /^([a-zA-Z0-9_-]+)\s*\[\[(.+?)\]\]$/,
    /^([a-zA-Z0-9_-]+)\s*\(\((.+?)\)\)$/,
    /^([a-zA-Z0-9_-]+)\s*\[(.+?)\]$/,
    /^([a-zA-Z0-9_-]+)\s*\((.+?)\)$/,
    /^([a-zA-Z0-9_-]+)\s*\{(.+?)\}$/,
    /^([a-zA-Z0-9_-]+)$/,
  ];
  for (const re of formas) {
    const m = re.exec(t);
    if (m) {
      const id = m[1]!;
      const titulo = limpiarTexto((m[2] ?? id).replace(/^["']|["']$/g, "")).slice(0, 120);
      return { id, titulo: titulo || id };
    }
  }
  return null;
}

export function parsearMermaidWeb(textoCrudo: string, tituloBase = "Diagrama Mermaid"): PayloadArquitecturaDevUp {
  const bloqueMatch = /```mermaid\s*([\s\S]*?)```/i.exec(textoCrudo);
  const cuerpo = bloqueMatch?.[1] ?? textoCrudo;

  const nodosMap = new Map<string, NodoDevUpPayload>();
  const aristas: AristaDevUpPayload[] = [];

  const registrar = (token: string): string | null => {
    const parsed = parsearDeclaracionNodoMermaid(token);
    if (!parsed) return null;
    const prev = nodosMap.get(parsed.id);
    if (!prev || (prev.titulo === prev.id && parsed.titulo !== parsed.id)) {
      nodosMap.set(parsed.id, {
        id: parsed.id,
        titulo: parsed.titulo,
        capa: inferirCapa(parsed.titulo),
      });
    }
    return parsed.id;
  };

  for (const lineaRaw of cuerpo.split(/\r?\n/)) {
    const linea = lineaRaw.replace(/%%.*$/, "").trim();
    if (!linea || /^(flowchart|graph|subgraph|end|classDef|class|style|linkStyle|click)\b/i.test(linea)) {
      continue;
    }

    const relConPipe = /^(.+?)\s*(?:-->|==>|-.->|---)\s*\|([^|]+)\|\s*(.+)$/.exec(linea);
    if (relConPipe) {
      const o = registrar(relConPipe[1]!);
      const d = registrar(relConPipe[3]!);
      const etq = limpiarTexto(relConPipe[2]).slice(0, 60);
      if (o && d) aristas.push({ origen: o, destino: d, ...(etq ? { etiqueta: etq } : {}) });
      continue;
    }

    const relConTexto = /^(.+?)\s*--\s+([^->]+?)\s*(?:-->|---)\s*(.+)$/.exec(linea);
    if (relConTexto) {
      const o = registrar(relConTexto[1]!);
      const d = registrar(relConTexto[3]!);
      const etq = limpiarTexto(relConTexto[2]).slice(0, 60);
      if (o && d) aristas.push({ origen: o, destino: d, ...(etq ? { etiqueta: etq } : {}) });
      continue;
    }

    const relSimple = /^(.+?)\s*(?:-->|==>|-.->|---)\s*(.+)$/.exec(linea);
    if (relSimple) {
      const o = registrar(relSimple[1]!);
      const d = registrar(relSimple[2]!);
      if (o && d) aristas.push({ origen: o, destino: d });
      continue;
    }

    registrar(linea);
  }

  return {
    version: 1,
    titulo: tituloBase,
    nodos: [...nodosMap.values()],
    aristas,
  };
}

/**
 * Detecta automáticamente el formato del archivo importado y devuelve el payload
 * listo para `POST /workspaces/:id/architecture/importar-devup`.
 */
export async function parsearDiagramaWeb(
  nombreArchivo: string,
  contenido: string,
): Promise<{ formato: FormatoDiagramaWeb; payload: PayloadArquitecturaDevUp }> {
  const ext = nombreArchivo.toLowerCase().split(".").pop() ?? "";
  const tituloBase = nombreArchivo.replace(/\.[^.]+$/, "").trim() || "Arquitectura";
  const texto = contenido.trim();

  if (ext === "drawio" || ext === "xml" || /^<\s*(mxfile|mxGraphModel)\b/i.test(texto)) {
    const payload = await parsearDrawioWeb(texto, tituloBase);
    if (payload.nodos.length === 0) throw new Error("No se encontraron nodos válidos en el archivo Draw.io.");
    return { formato: "drawio", payload };
  }

  if (ext === "excalidraw" || (texto.startsWith("{") && /"type"\s*:\s*"excalidraw"/i.test(texto))) {
    const payload = parsearExcalidrawWeb(texto, tituloBase);
    if (payload.nodos.length === 0) throw new Error("No se encontraron figuras con texto en el archivo Excalidraw.");
    return { formato: "excalidraw", payload };
  }

  if (ext === "json" || texto.startsWith("{")) {
    const raw = JSON.parse(texto) as Partial<PayloadArquitecturaDevUp>;
    if (!Array.isArray(raw.nodos)) {
      throw new Error("El JSON no contiene el arreglo «nodos» de .devup/arquitectura.json ni formato Excalidraw.");
    }
    const nodos: NodoDevUpPayload[] = raw.nodos.map((n, i) => ({
      id: String(n.id || idSeguro(String(n.titulo || ""), i)),
      titulo: String(n.titulo || `Nodo ${i + 1}`).slice(0, 120),
      capa: String(n.capa || inferirCapa(String(n.titulo || ""))),
      ...(n.detalle ? { detalle: String(n.detalle).slice(0, 2000) } : {}),
    }));
    const aristas: AristaDevUpPayload[] = Array.isArray(raw.aristas)
      ? raw.aristas
          .filter((a) => a?.origen && a?.destino)
          .map((a) => ({
            origen: String(a.origen),
            destino: String(a.destino),
            ...(a.etiqueta ? { etiqueta: String(a.etiqueta).slice(0, 60) } : {}),
          }))
      : [];
    return {
      formato: "devup-json",
      payload: {
        version: Number(raw.version) || 1,
        titulo: String(raw.titulo || tituloBase),
        nodos,
        aristas,
      },
    };
  }

  const payload = parsearMermaidWeb(texto, tituloBase);
  if (payload.nodos.length === 0) {
    throw new Error("No se reconocieron nodos en el diagrama (soporta .json, .drawio, .excalidraw y Mermaid .mmd/.md).");
  }
  return { formato: "mermaid", payload };
}
