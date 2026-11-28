import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  canjearParaEscritorio,
  guardarParaEscritorio,
  puertoValido,
  retoValido,
  urlDeVuelta,
} from "./escritorio.js";

/**
 * Pruebas del canje de Google para DevUp de escritorio.
 * Cada rechazo es un ataque concreto: código robado sin verificador, código
 * reutilizado, código caducado, puerto o reto manipulados en la URL.
 *
 *   npm run test:escritorio --workspace apps/api
 */

let ok = 0;
const caso = (nombre: string, f: () => void) => { f(); ok++; console.log(`  ✓ ${nombre}`); };

const verificador = randomBytes(32).toString("base64url");
const reto = createHash("sha256").update(verificador).digest("base64url");
const tokens = { accessToken: "acceso", refreshToken: "refresco" };

caso("el código se canjea una vez con el verificador correcto", () => {
  const codigo = guardarParaEscritorio(reto, tokens);
  assert.deepEqual(canjearParaEscritorio(codigo, verificador), tokens);
  assert.equal(canjearParaEscritorio(codigo, verificador), null, "un código no vale dos veces");
});

caso("un código interceptado no sirve sin el verificador, y se quema al intentarlo", () => {
  const codigo = guardarParaEscritorio(reto, tokens);
  assert.equal(canjearParaEscritorio(codigo, randomBytes(32).toString("base64url")), null);
  assert.equal(canjearParaEscritorio(codigo, verificador), null);
});

caso("un código caducado no vale", () => {
  const antes = Date.now() - 10 * 60_000;
  const codigo = guardarParaEscritorio(reto, tokens, antes);
  assert.equal(canjearParaEscritorio(codigo, verificador), null);
});

caso("valores raros no rompen nada", () => {
  assert.equal(canjearParaEscritorio(undefined, verificador), null);
  assert.equal(canjearParaEscritorio("no-existe", verificador), null);
  assert.equal(canjearParaEscritorio({}, []), null);
});

caso("solo puertos de usuario y retos con forma de sha256", () => {
  assert.equal(puertoValido("53682"), 53682);
  for (const malo of ["80", "70000", "abc", "", "1e4", "8080.5"]) assert.equal(puertoValido(malo), null, malo);
  assert.equal(retoValido(reto), reto);
  for (const malo of ["corto", `${reto}x`, `${reto.slice(0, 42)}/`, 42]) assert.equal(retoValido(malo), null);
});

caso("la vuelta va siempre a 127.0.0.1", () => {
  assert.equal(urlDeVuelta(53682, "a b"), "http://127.0.0.1:53682/devup/listo?codigo=a%20b");
});

console.log(`Todo bien (${ok} casos).`);
