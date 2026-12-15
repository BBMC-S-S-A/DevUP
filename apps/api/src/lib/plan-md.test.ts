import assert from "node:assert/strict";
import {
  calcularDiferenciasPlan,
  generarPlanMarkdown,
  parsearPlanMarkdown,
} from "./plan-md.js";

let passed = 0;
function check(nombre: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ✓ ${nombre}`);
}

check("parsea fases, 3 estados ([ ], [-], [x]), #tags, @fecha, !prioridad y sub-checklists", () => {
  const md = [
    "# Plan Gestek v2",
    "## Fase A · Navegación",
    "- [x] [Fase A] Refactorizar menú #zona-1 !alta @2026-12-20",
    "  - [x] Mantener compatibilidad de rutas",
    "  - [ ] Verificar pruebas de menú",
    "- [-] [Fase A] Fusionar Analytics #zona-1 !urgente @2026-12-22",
    "- [ ] Corregir recorte del preview !baja",
  ].join("\n");

  const tareas = parsearPlanMarkdown(md);
  assert.equal(tareas.length, 3);
  assert.equal(tareas[0]!.estado, "hecha");
  assert.equal(tareas[0]!.hecha, true);
  assert.equal(tareas[0]!.dueDate, "2026-12-20");
  assert.equal(tareas[0]!.prioridad, 2);
  assert.ok(tareas[0]!.tags?.includes("zona-1"));
  assert.ok(tareas[0]!.tags?.includes("fase-a"));
  assert.equal(tareas[0]!.checklist?.length, 2);
  assert.equal(tareas[0]!.checklist?.[0]?.hecha, true);
  assert.equal(tareas[0]!.checklist?.[1]?.hecha, false);

  assert.equal(tareas[1]!.estado, "en_curso");
  assert.equal(tareas[1]!.hecha, false);
  assert.equal(tareas[1]!.prioridad, 3);
  assert.equal(tareas[1]!.dueDate, "2026-12-22");

  assert.equal(tareas[2]!.estado, "pendiente");
  assert.equal(tareas[2]!.prioridad, 0);
});

check("calcularDiferenciasPlan reconcilia estados, en_curso y aísla por repoSlug", () => {
  const cols = [
    { id: "c1", name: "Por hacer", isTerminal: false },
    { id: "c2", name: "En curso", isTerminal: false },
    { id: "c3", name: "Hecho", isTerminal: true },
  ];
  const tablero = [
    { id: "t-fe-1", columnId: "c1", title: "[Fase A] Tarea frontend", repoSlug: "frontend" },
    { id: "t-be-1", columnId: "c1", title: "[Backend] Migración MySQL", repoSlug: "backend" },
    { id: "t-be-2", columnId: "c3", title: "[Backend] Demo server", repoSlug: "backend" },
    { id: "t-be-3", columnId: "c2", title: "[Backend] Extra en nube", repoSlug: "backend" },
  ];

  const planBackend = parsearPlanMarkdown(
    [
      "## Fase C",
      "- [-] [Backend] Migración MySQL @2026-12-24 !alta",
      "- [ ] [Backend] Demo server",
      "- [ ] [Backend] Nueva ruta NFC",
    ].join("\n"),
  );

  const diff = calcularDiferenciasPlan(planBackend, tablero, cols, "backend");
  assert.equal(diff.crearEnNube.length, 1);
  assert.equal(diff.crearEnNube[0]!.texto, "[Backend] Nueva ruta NFC");
  assert.equal(diff.moverEnCursoEnNube.length, 1);
  assert.equal(diff.moverEnCursoEnNube[0]!.id, "t-be-1");
  assert.deepEqual(diff.porTacharEnLocal, ["[Backend] Demo server"]);
  // La tarea de frontend NO aparece en nuevasDesdeNube al sincronizar backend
  assert.equal(diff.nuevasDesdeNube.length, 1);
  assert.equal(diff.nuevasDesdeNube[0]!.id, "t-be-3");
  assert.equal(diff.nuevasDesdeNube[0]!.estado, "en_curso");
  // Los metadatos nuevos (@fecha, !alta) se proponen para actualizar en t-be-1
  const metaBe1 = diff.actualizarMetaEnNube.find((u) => u.id === "t-be-1");
  assert.ok(metaBe1);
  assert.equal(metaBe1.dueDate, "2026-12-24");
  assert.equal(metaBe1.prioridad, 2);
});

check("generarPlanMarkdown serializa estados, fechas, prioridad, tags y sub-checklists", () => {
  const cols = [
    { id: "c1", name: "Por hacer", isTerminal: false },
    { id: "c2", name: "En curso", isTerminal: false },
    { id: "c3", name: "Hecho", isTerminal: true },
  ];
  const res = generarPlanMarkdown("Gestek v2", cols, [
    {
      id: "1",
      columnId: "c2",
      title: "API NFC",
      dueDate: "2026-12-28",
      prioridad: 2,
      tags: ["backend", "fase-d"],
      checklist: [{ id: "s1", texto: "Validar UID", hecha: true }],
    },
    { id: "2", columnId: "c3", title: "Base Cristal A" },
  ]);
  assert.equal(res.total, 2);
  assert.equal(res.hechas, 1);
  assert.equal(res.enCurso, 1);
  assert.ok(res.markdown.includes("- [-] API NFC !alta @2026-12-28 #backend #fase-d"));
  assert.ok(res.markdown.includes("  - [x] Validar UID"));
  assert.ok(res.markdown.includes("- [x] Base Cristal A"));
});

console.log(`\nplan-md: ${passed} comprobaciones correctas`);
