import { createHash } from "node:crypto";

export function extraerWikilinks(markdown: string): string[] {
  const encontrados = new Set<string>();
  const re = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown)) !== null) {
    const destino = m[1]!.trim();
    if (destino) encontrados.add(destino);
  }
  return [...encontrados];
}

export function normalizarSlugNota(raw: string): string {
  return raw
    .replace(/\.md$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}

export function sha256Texto(texto: string): string {
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

export interface NotaResumenPkm {
  id: string;
  repoSlug: string;
  slug: string;
  title: string;
  links: string[];
  sha256: string;
  updatedAt: string;
  excerpt: string;
}

export function construirGrafoNotas(notas: NotaResumenPkm[]): {
  nodos: Array<{ id: string; slug: string; title: string; repoSlug: string; fantasma: boolean; conexiones: number }>;
  aristas: Array<{ origen: string; destino: string }>;
} {
  const porClave = new Map<string, NotaResumenPkm>();
  for (const n of notas) {
    porClave.set(n.slug.toLowerCase(), n);
    porClave.set(normalizarSlugNota(n.slug), n);
    porClave.set(n.title.toLowerCase(), n);
    porClave.set(normalizarSlugNota(n.title), n);
  }

  const nodosMap = new Map<
    string,
    { id: string; slug: string; title: string; repoSlug: string; fantasma: boolean; conexiones: number }
  >();
  for (const n of notas) {
    const key = n.repoSlug ? `${n.repoSlug}/${n.slug}` : n.slug;
    nodosMap.set(key, {
      id: key,
      slug: n.slug,
      title: n.title,
      repoSlug: n.repoSlug,
      fantasma: false,
      conexiones: 0,
    });
  }

  const aristasSet = new Set<string>();
  const aristas: Array<{ origen: string; destino: string }> = [];

  for (const n of notas) {
    const origenKey = n.repoSlug ? `${n.repoSlug}/${n.slug}` : n.slug;
    for (const rawLink of n.links) {
      const target =
        porClave.get(rawLink.toLowerCase()) ?? porClave.get(normalizarSlugNota(rawLink)) ?? null;
      let destinoKey: string;
      if (target) {
        destinoKey = target.repoSlug ? `${target.repoSlug}/${target.slug}` : target.slug;
      } else {
        const slugFantasma = normalizarSlugNota(rawLink) || rawLink.toLowerCase();
        destinoKey = `fantasma:${slugFantasma}`;
        if (!nodosMap.has(destinoKey)) {
          nodosMap.set(destinoKey, {
            id: destinoKey,
            slug: slugFantasma,
            title: rawLink,
            repoSlug: "",
            fantasma: true,
            conexiones: 0,
          });
        }
      }
      if (origenKey === destinoKey) continue;
      const huella = `${origenKey}=>${destinoKey}`;
      if (aristasSet.has(huella)) continue;
      aristasSet.add(huella);
      aristas.push({ origen: origenKey, destino: destinoKey });
      const origNodo = nodosMap.get(origenKey);
      const destNodo = nodosMap.get(destinoKey);
      if (origNodo) origNodo.conexiones += 1;
      if (destNodo) destNodo.conexiones += 1;
    }
  }

  return { nodos: [...nodosMap.values()], aristas };
}
