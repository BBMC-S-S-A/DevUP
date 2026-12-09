import assert from "node:assert/strict";
import { DIFF_EJEMPLO_WEB, filtrarDiffPorRolWeb, hashPrefijoCorto } from "./tokens-diff.js";

async function main() {
  const seg = filtrarDiffPorRolWeb(DIFF_EJEMPLO_WEB, "seguridad", 3500);
  assert.deepEqual(seg.archivosIncluidos, ["apps/api/src/routes/auth.ts"]);
  assert.ok(seg.archivosOmitidos.includes(".env"));
  assert.ok(seg.archivosOmitidos.includes("package-lock.json"));
  assert.ok(seg.archivosOmitidos.includes("apps/web/src/components/ui/Boton.tsx"));
  assert.ok(!seg.texto.includes("sk-abcdef1234567890"));
  assert.ok(seg.texto.includes("[SECRETO]"));
  assert.ok(seg.ahorroPct > 0);

  const ui = filtrarDiffPorRolWeb(DIFF_EJEMPLO_WEB, "ui", 3500);
  assert.deepEqual(ui.archivosIncluidos, ["apps/web/src/components/ui/Boton.tsx"]);
  assert.ok(ui.archivosOmitidos.includes(".env"));

  const h1 = await hashPrefijoCorto(seg.prefijoEstable);
  const h2 = await hashPrefijoCorto(seg.prefijoEstable);
  assert.equal(h1, h2);
  assert.ok(h1.length >= 8);

  console.log("  ✓ filtro diff por rol, sanitizado de secretos y prefijo SHA-256 estable (Web)");
}

void main();
