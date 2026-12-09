/**
 * Inteligencia de Tokens en navegador (paridad Web ↔ DevUp Desktop):
 * - Filtro de `git diff` unificado por rol del agente (`seguridad`, `ui`, `ux`, `codigo`, `planear`, `especificador`, `delegar`)
 * - Exclusión automática de `.env`, claves privadas, binarios y lockfiles
 * - Redacción de secretos antes de salir al modelo
 * - Cálculo de prefijo estable cacheable
 */

export const ROLES_DIFF_WEB = [
  "seguridad",
  "ui",
  "ux",
  "codigo",
  "planear",
  "especificador",
  "delegar",
] as const;

export type RolDiffWeb = (typeof ROLES_DIFF_WEB)[number];

export const PRESUPUESTOS_ROL_WEB: Record<RolDiffWeb, number> = {
  delegar: 3000,
  planear: 6000,
  especificador: 12000,
  seguridad: 3500,
  ux: 3500,
  ui: 3500,
  codigo: 3500,
};

const PATRON_DIFF_ROL: Partial<Record<RolDiffWeb, RegExp>> = {
  seguridad:
    /(package\.json|seguridad|auth|oauth|permis|ruta|route|server|servidor|index\.(?:ts|js|mjs|cjs)|api|manos|ciclo|contexto|config|migration|sql|vault|rls)/i,
  ux: /(\.(html|tsx|jsx|vue|svelte)$|^(public|web|ui|views|pages|apps\/web|escritorio\/renderer)\/|mensaje|chat|voz|avatar|vista)/i,
  ui: /(\.(css|scss|less|html|tsx|jsx|vue|svelte)$|^(public|web|ui|styles|apps\/web|escritorio\/renderer)\/|componentes|components|vistas)/i,
  codigo: /(package\.json|tsconfig\.json|\.(ts|tsx|js|mjs|cjs|py|go|rs)$|^(src|apps|escritorio|pruebas|tests?)\/)/i,
};

const SENSIBLE_DIFF =
  /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git\/|node_modules\/|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|.*\.(?:pem|key|p12|pfx|crt|sqlite|db|png|jpg|jpeg|webp|pdf|exe))$/i;

export const CARACTERES_POR_TOKEN = 3;
export const estimarTokensWeb = (texto: string): number =>
  Math.ceil(String(texto || "").length / CARACTERES_POR_TOKEN);

export function taparSecretosWeb(texto: string): string {
  return String(texto || "")
    .replace(
      /\b(?:sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
      "[SECRETO]",
    )
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, "$1[SECRETO]")
    .replace(
      /^([+-]?\s*[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASS|CREDENTIAL)[A-Z0-9_]*\s*=\s*).+$/gm,
      "$1[SECRETO]",
    );
}

export interface ResultadoDiffRolWeb {
  rol: RolDiffWeb;
  texto: string;
  archivosIncluidos: string[];
  archivosOmitidos: string[];
  tokensOriginal: number;
  tokensFiltrado: number;
  ahorroPct: number;
  prefijoEstable: string;
  ratioCacheablePct: number;
}

export function filtrarDiffPorRolWeb(
  diffUnificado: string,
  rol: RolDiffWeb = "seguridad",
  maxChars = PRESUPUESTOS_ROL_WEB[rol] ?? 3500,
): ResultadoDiffRolWeb {
  const tope = Math.max(400, Math.min(20_000, Number(maxChars) || 3500));
  const crudo = String(diffUnificado || "").replace(/\r\n/g, "\n").trim();

  const prefijoEstable = [
    `[DEVUP · ROL ${rol.toUpperCase()}]`,
    "Reglas invariables: respetar presupuestos de contexto, nunca filtrar secretos y priorizar cambios relevantes al rol.",
    `Presupuesto objetivo del rol: ${PRESUPUESTOS_ROL_WEB[rol] ?? 3500} caracteres.`,
  ].join("\n");

  if (!crudo) {
    return {
      rol,
      texto: "",
      archivosIncluidos: [],
      archivosOmitidos: [],
      tokensOriginal: 0,
      tokensFiltrado: 0,
      ahorroPct: 0,
      prefijoEstable,
      ratioCacheablePct: 100,
    };
  }

  const tokensOriginal = estimarTokensWeb(crudo);
  const bloques = crudo.split(/(?=^diff --git )/m).filter((b) => b.trim().length > 0);
  const patron = PATRON_DIFF_ROL[rol];

  const incluidos: Array<{ ruta: string; bloque: string }> = [];
  const omitidos: string[] = [];

  for (const bloque of bloques) {
    const m = /^diff --git a\/(.+?) b\/(.+?)$/m.exec(bloque);
    const ruta = (m?.[2] || m?.[1] || "").replace(/\\/g, "/").trim();
    if (!ruta) continue;
    if (SENSIBLE_DIFF.test(ruta)) {
      omitidos.push(ruta);
      continue;
    }
    if (patron && !patron.test(ruta)) {
      omitidos.push(ruta);
      continue;
    }
    incluidos.push({ ruta, bloque: taparSecretosWeb(bloque).trim() });
  }

  let salida = "";
  const archivosIncluidos: string[] = [];
  for (const item of incluidos) {
    const restante = tope - salida.length;
    if (restante < 80) {
      omitidos.push(item.ruta);
      continue;
    }
    const trozo =
      item.bloque.length > restante ? `${item.bloque.slice(0, restante - 14)}\n…[recortado]` : item.bloque;
    salida = salida ? `${salida}\n\n${trozo}` : trozo;
    archivosIncluidos.push(item.ruta);
  }

  const tokensFiltrado = estimarTokensWeb(salida);
  const ahorroPct =
    tokensOriginal > 0 ? Math.max(0, Math.round((1 - tokensFiltrado / tokensOriginal) * 100)) : 0;
  const tokensPrefijo = estimarTokensWeb(prefijoEstable);
  const total = tokensPrefijo + tokensFiltrado;
  const ratioCacheablePct = total > 0 ? Math.round((tokensPrefijo / total) * 100) : 100;

  return {
    rol,
    texto: salida,
    archivosIncluidos,
    archivosOmitidos: omitidos,
    tokensOriginal,
    tokensFiltrado,
    ahorroPct,
    prefijoEstable,
    ratioCacheablePct,
  };
}

export async function hashPrefijoCorto(texto: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    const bytes = new TextEncoder().encode(texto);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 12);
  }
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const DIFF_EJEMPLO_WEB = [
  "diff --git a/.env b/.env",
  "+DATABASE_URL=postgres://user:pass@host/db",
  "+OPENAI_API_KEY=sk-1234567890abcdefghij1234567890",
  "diff --git a/apps/api/src/routes/auth.ts b/apps/api/src/routes/auth.ts",
  "@@ -42,6 +42,10 @@",
  "+export async function validarSesionOAuth(token: string) {",
  "+  const fallback = 'sk-abcdef1234567890abcdef123456';",
  "+  return token.length > 20 && Boolean(fallback);",
  "+}",
  "diff --git a/apps/web/src/components/ui/Boton.tsx b/apps/web/src/components/ui/Boton.tsx",
  "@@ -10,4 +10,6 @@",
  "+export function Boton({ children }: { children: React.ReactNode }) {",
  "+  return <button className=\"rounded-full px-3 py-1\">{children}</button>;",
  "+}",
  "diff --git a/package-lock.json b/package-lock.json",
  "+{ \"lockfileVersion\": 3, \"packages\": {} }",
].join("\n");
