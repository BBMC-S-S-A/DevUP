import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Entrar con Google desde DevUp de escritorio.
 *
 * EL PROBLEMA. La app de escritorio no puede recibir las cookies de la API: el
 * viaje a Google lo hace el navegador del sistema, y la sesión tiene que acabar
 * dentro de la app, no del navegador. Tampoco puede llevar el secreto de
 * cliente de Google: cualquiera lo sacaría del instalador.
 *
 * LA SOLUCIÓN (el patrón «loopback» de OAuth para apps nativas, RFC 8252):
 *   1. La app abre un servidor de un solo uso en 127.0.0.1:<puerto>, inventa un
 *      verificador y manda al navegador a /auth/google?escritorio=<puerto>&reto=<sha256>.
 *   2. Google vuelve a la API como siempre; la API abre la sesión, pero en vez de
 *      poner cookies guarda los tokens aquí, bajo un código de un solo uso, y
 *      redirige a http://127.0.0.1:<puerto>/devup/listo?codigo=<código>.
 *   3. La app canjea el código enviando el verificador. Sin el verificador el
 *      código no vale: si otro programa del equipo lo intercepta en el puerto,
 *      no puede usarlo.
 *
 * Los códigos viven en memoria y caducan en 2 minutos. Con una sola instancia de
 * la API basta; si algún día hay varias, esto pasa a la base de datos.
 */

const VIDA_MS = 2 * 60_000;
const MAX_PENDIENTES = 500;

type Pendiente = { reto: string; accessToken: string; refreshToken: string; expira: number };
const pendientes = new Map<string, Pendiente>();

/** Puerto del servidor local de la app: solo puertos de usuario. */
export function puertoValido(valor: unknown): number | null {
  if (typeof valor !== "string" && typeof valor !== "number") return null;
  if (!/^\d{4,5}$/.test(String(valor))) return null;
  const n = Number(valor);
  return n >= 1024 && n <= 65535 ? n : null;
}

/** El reto PKCE: sha256 en base64url, siempre 43 caracteres. */
export function retoValido(valor: unknown): string | null {
  return typeof valor === "string" && /^[A-Za-z0-9_-]{43}$/.test(valor) ? valor : null;
}

function limpiar(ahora: number) {
  for (const [codigo, p] of pendientes) if (p.expira <= ahora) pendientes.delete(codigo);
}

/** Guarda la sesión recién abierta y devuelve el código que viaja a la app. */
export function guardarParaEscritorio(
  reto: string,
  tokens: { accessToken: string; refreshToken: string },
  ahora = Date.now(),
): string {
  limpiar(ahora);
  if (pendientes.size >= MAX_PENDIENTES) throw new Error("demasiadas entradas pendientes");
  const codigo = randomBytes(32).toString("base64url");
  pendientes.set(codigo, { reto, ...tokens, expira: ahora + VIDA_MS });
  return codigo;
}

/**
 * Canjea el código. Se borra al primer intento, salga bien o mal: un código no
 * se puede probar dos veces.
 */
export function canjearParaEscritorio(
  codigo: unknown,
  verificador: unknown,
  ahora = Date.now(),
): { accessToken: string; refreshToken: string } | null {
  if (typeof codigo !== "string" || typeof verificador !== "string") return null;
  const p = pendientes.get(codigo);
  pendientes.delete(codigo);
  if (!p || p.expira <= ahora) return null;
  const calculado = Buffer.from(createHash("sha256").update(verificador).digest("base64url"));
  const esperado = Buffer.from(p.reto);
  if (calculado.length !== esperado.length || !timingSafeEqual(calculado, esperado)) return null;
  return { accessToken: p.accessToken, refreshToken: p.refreshToken };
}

/** La dirección de vuelta a la app: siempre 127.0.0.1, nunca un host que venga de fuera. */
export const urlDeVuelta = (puerto: number, codigo: string) =>
  `http://127.0.0.1:${puerto}/devup/listo?codigo=${encodeURIComponent(codigo)}`;
