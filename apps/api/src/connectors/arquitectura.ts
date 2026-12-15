/**
 * Dónde va cada caja cuando el diagrama no lo dibuja una persona.
 *
 * POR QUÉ ESTO VIVE EN EL SERVIDOR. Hay dos maneras de meter una arquitectura
 * sin dibujarla a mano —un agente por MCP (`dibujar_arquitectura`) y un
 * repositorio con Terraform (`importar/terraform`)— y las dos necesitan lo
 * mismo: colocar lo nuevo de forma legible sin tocar lo que ya estaba. Escrito
 * dos veces, el día que una de las dos aprenda algo la otra se queda atrás, y
 * el diagrama saldría distinto según por dónde entrara. Esto estuvo un tiempo
 * dentro del paquete MCP; se movió aquí cuando apareció el segundo camino.
 *
 * Es una función pura: se prueba sin base de datos ni servidor
 * (`arquitectura.test.ts`).
 */

/** Separación entre columnas y entre filas, en píxeles del lienzo. */
export const ANCHO_COLUMNA = 240;
export const ALTO_FILA = 120;

/** El margen desde el que se empieza a dibujar en un lienzo vacío. */
export const MARGEN = 40;

type ConexionLigera = { de: string; a: string };

/**
 * Reparte los componentes nuevos en columnas siguiendo las conexiones.
 *
 * Lo que nadie llama va en la primera columna, lo que solo llaman los de la
 * primera va en la segunda, y así. Es la forma en que se dibuja un sistema en
 * una pizarra —entra por la izquierda, acaba en la base de datos de la
 * derecha— y sale legible sin que nadie piense en píxeles.
 *
 * Los ciclos no rompen nada: al dejar de haber candidatos sin dependencias, lo
 * que queda se coloca en la columna siguiente y ya está. Un diagrama con un
 * ciclo es raro pero no es un error, y desde luego no es motivo para no
 * dibujarlo.
 */
export function repartirEnColumnas(
  nombres: string[],
  conexiones: ConexionLigera[],
): Map<string, number> {
  const pendientes = new Set(nombres.map((n) => n.toLowerCase()));
  const columna = new Map<string, number>();
  const entrantes = (nombre: string) =>
    conexiones.filter(
      (c) =>
        c.a.toLowerCase() === nombre &&
        pendientes.has(c.de.toLowerCase()) &&
        c.de.toLowerCase() !== nombre,
    ).length;

  let actual = 0;
  while (pendientes.size > 0) {
    const libres = [...pendientes].filter((n) => entrantes(n) === 0);
    const tanda = libres.length > 0 ? libres : [...pendientes];
    for (const n of tanda) {
      columna.set(n, actual);
      pendientes.delete(n);
    }
    actual += 1;
  }
  return columna;
}

/**
 * Desde qué altura se empieza a dibujar lo nuevo.
 *
 * Debajo de todo lo que ya hubiera, porque la disposición de un diagrama es
 * trabajo de alguien: colocar encima lo que llega taparía cajas que una
 * persona movió a propósito.
 */
export function alturaLibre(posiciones: number[]): number {
  return posiciones.length > 0 ? Math.max(...posiciones) + ALTO_FILA : MARGEN;
}

export type TipoNodoArquitectura =
  | "servicio"
  | "base_datos"
  | "cola"
  | "cache"
  | "almacenamiento"
  | "api_externa"
  | "otro";

export type DevUpNodoJson = {
  id: string;
  titulo: string;
  capa: string;
  detalle?: string;
  color?: string;
};

export type DevUpAristaJson = {
  origen: string;
  destino: string;
  etiqueta?: string;
};

export type DevUpArquitecturaJson = {
  version: number;
  titulo: string;
  actualizadoEn: string;
  nodos: DevUpNodoJson[];
  aristas: DevUpAristaJson[];
  requerimientos?: Array<{ id?: string; tipo?: string; texto: string }>;
  preguntas?: Array<{ id?: string; texto: string; opciones?: string[]; respondida?: boolean | string | null; respuesta?: string }>;
};

/**
 * Traduce la capa/título de `.devup/arquitectura.json` (generado por DevUp Desktop)
 * al enum `architecture_node_kind` de PostgreSQL.
 */
export function inferirTipoNodoDevUp(nodo: Pick<DevUpNodoJson, "titulo" | "capa" | "detalle">): TipoNodoArquitectura {
  const capa = (nodo.capa || "").toLowerCase();
  const texto = `${nodo.titulo} ${nodo.detalle ?? ""}`.toLowerCase();

  if (capa === "datos") {
    if (/(s3|storage|bucket|minio|almacen|pkm|archivo|blob)/.test(texto)) return "almacenamiento";
    if (/(redis|cache|caché|memcache)/.test(texto)) return "cache";
    return "base_datos";
  }
  if (capa === "servicios") {
    if (/(cola|queue|kafka|rabbit|bull|sqs)/.test(texto)) return "cola";
    if (/(oauth|auth|stripe|wompi|pago|api|github|cloudflare|ollama|ia|notif|correo|smtp)/.test(texto)) {
      return "api_externa";
    }
    return "otro";
  }
  if (capa === "cliente" || capa === "logica") return "servicio";
  return "otro";
}

/**
 * Convierte un diagrama `.devup/arquitectura.json` al formato de entrada de
 * `fusionarArquitectura`, resolviendo IDs de aristas a los nombres de los nodos.
 */
export function devupJsonAFusion(doc: Pick<DevUpArquitecturaJson, "nodos" | "aristas">): {
  componentes: Array<{ nombre: string; tipo: TipoNodoArquitectura; descripcion: string }>;
  conexiones: Array<{ de: string; a: string; etiqueta: string }>;
} {
  const nombrePorId = new Map<string, string>();
  const componentes: Array<{ nombre: string; tipo: TipoNodoArquitectura; descripcion: string }> = [];

  for (const n of doc.nodos) {
    const nombre = n.titulo.trim().slice(0, 60);
    if (!nombre) continue;
    nombrePorId.set(n.id, nombre);
    componentes.push({
      nombre,
      tipo: inferirTipoNodoDevUp(n),
      descripcion: (n.detalle ?? "").trim().slice(0, 2000),
    });
  }

  const conexiones = doc.aristas
    .map((a) => ({
      de: (nombrePorId.get(a.origen) ?? a.origen).trim().slice(0, 60),
      a: (nombrePorId.get(a.destino) ?? a.destino).trim().slice(0, 60),
      etiqueta: (a.etiqueta ?? "").trim().slice(0, 60),
    }))
    .filter((c) => c.de.length > 0 && c.a.length > 0);

  return { componentes, conexiones };
}

function slugId(texto: string, respaldo: string): string {
  const base = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return base || respaldo;
}

function capaYColorDesdeKind(
  kind: TipoNodoArquitectura,
  nombre: string,
): { capa: string; color: string } {
  if (kind === "base_datos") return { capa: "datos", color: "#10b981" };
  if (kind === "almacenamiento") return { capa: "datos", color: "#f59e0b" };
  if (kind === "cache") return { capa: "datos", color: "#34d399" };
  if (kind === "cola") return { capa: "servicios", color: "#06b6d4" };
  if (kind === "api_externa") return { capa: "servicios", color: "#c084fc" };
  if (kind === "servicio") {
    if (/(web|front|next|spa|desktop|electron|cliente|ui|app|movil|móvil)/i.test(nombre)) {
      return { capa: "cliente", color: "#3b82f6" };
    }
    return { capa: "logica", color: "#8b5cf6" };
  }
  return { capa: "servicios", color: "#94a3b8" };
}

/**
 * Exporta los nodos y enlaces del diagrama de `/infraestructura` al esquema
 * estándar `.devup/arquitectura.json` que lee DevUp Desktop.
 */
export type RequerimientoArquitectura = {
  id: string;
  tipo: string;
  texto: string;
};

export type PreguntaArquitectura = {
  id: string;
  texto: string;
  opciones?: string[];
  respondida?: boolean | string | null;
  respuesta?: string;
};

/**
 * Fusiona requerimientos por `id` sin perder existentes y actualizando texto/tipo
 * cuando cambia en la nueva importación.
 */
export function fusionarRequerimientos(
  actuales: RequerimientoArquitectura[],
  entrantes: RequerimientoArquitectura[],
): RequerimientoArquitectura[] {
  const mapa = new Map<string, RequerimientoArquitectura>();
  for (const r of actuales) {
    if (r?.id && r?.texto) mapa.set(r.id, r);
  }
  for (const r of entrantes) {
    if (!r?.id || !r?.texto) continue;
    mapa.set(r.id, {
      id: r.id.trim().slice(0, 80),
      tipo: (r.tipo || "Funcional").trim().slice(0, 40),
      texto: r.texto.trim().slice(0, 1000),
    });
  }
  return [...mapa.values()];
}

/**
 * Fusiona preguntas/decisiones abiertas por `id` preservando siempre el estado
 * `respondida` y la `respuesta` que el equipo ya haya registrado en Web.
 */
export function fusionarPreguntas(
  actuales: PreguntaArquitectura[],
  entrantes: PreguntaArquitectura[],
): PreguntaArquitectura[] {
  const mapa = new Map<string, PreguntaArquitectura>();
  for (const p of actuales) {
    if (p?.id && p?.texto) mapa.set(p.id, p);
  }
  for (const p of entrantes) {
    if (!p?.id || !p?.texto) continue;
    const prev = mapa.get(p.id);
    if (prev) {
      mapa.set(p.id, {
        id: prev.id,
        texto: p.texto.trim().slice(0, 1000),
        respondida: prev.respondida || Boolean(p.respondida),
        respuesta: prev.respuesta || p.respuesta,
      });
    } else {
      mapa.set(p.id, {
        id: p.id.trim().slice(0, 80),
        texto: p.texto.trim().slice(0, 1000),
        respondida: Boolean(p.respondida),
        ...(p.respuesta ? { respuesta: p.respuesta.trim().slice(0, 2000) } : {}),
      });
    }
  }
  return [...mapa.values()];
}

export function diagramaADevUpJson(
  titulo: string,
  nodes: Array<{ id: string; kind: TipoNodoArquitectura; name: string; description: string }>,
  links: Array<{ sourceId: string; targetId: string; label: string }>,
  meta?: {
    titulo?: string;
    requerimientos?: RequerimientoArquitectura[];
    preguntas?: PreguntaArquitectura[];
  },
): DevUpArquitecturaJson {
  const usados = new Set<string>();
  const idDevUpPorUuid = new Map<string, string>();

  const nodos: DevUpNodoJson[] = nodes.map((n, idx) => {
    let clave = slugId(n.name, `nodo-${idx + 1}`);
    if (usados.has(clave)) clave = `${clave}-${idx + 1}`;
    usados.add(clave);
    idDevUpPorUuid.set(n.id, clave);
    const { capa, color } = capaYColorDesdeKind(n.kind, n.name);
    return {
      id: clave,
      titulo: n.name,
      capa,
      detalle: n.description || "",
      color,
    };
  });

  const aristas: DevUpAristaJson[] = [];
  for (const l of links) {
    const origen = idDevUpPorUuid.get(l.sourceId);
    const destino = idDevUpPorUuid.get(l.targetId);
    if (!origen || !destino) continue;
    aristas.push({ origen, destino, etiqueta: l.label || "" });
  }

  return {
    version: 1,
    titulo: meta?.titulo?.trim() || titulo || "Arquitectura DevUP",
    actualizadoEn: new Date().toISOString(),
    nodos,
    aristas,
    requerimientos: meta?.requerimientos ?? [],
    preguntas: meta?.preguntas ?? [],
  };
}
