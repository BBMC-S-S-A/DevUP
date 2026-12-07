import {
  calcularDiferenciasPlan,
  generarPlanMarkdown,
  parsearPlanMarkdown,
} from "./plan-md.js";

let fallos = 0;
let total = 0;

function check(nombre: string, condicion: boolean, detalle?: string): void {
  total++;
  if (condicion) {
    console.log(`  ✓ ${nombre}`);
  } else {
    fallos++;
    console.log(`  ✗ ${nombre}${detalle ? `\n      ${detalle}` : ""}`);
  }
}

console.log("\nSincronización bidireccional PLAN.md ↔ Tablero");

{
  const md = [
    "# Plan de Desarrollo · Demo",
    "",
    "## Fase 1 · Base",
    "- [x] Configurar Postgres",
    "- [ ] Crear endpoint de sync",
    "## Fase 2 · UI",
    "- [ ] Agregar botón importar",
  ].join("\n");

  const parsed = parsearPlanMarkdown(md);
  check(
    "parsea tareas y fases de PLAN.md",
    parsed.length === 3 &&
      parsed[0]?.hecha === true &&
      parsed[0]?.fase === "Fase 1 · Base" &&
      parsed[2]?.fase === "Fase 2 · UI",
  );

  const cols = [
    { id: "c1", name: "Por hacer", isTerminal: false },
    { id: "c2", name: "Hecho", isTerminal: true },
  ];
  const tablero = [
    { id: "t1", columnId: "c1", title: "Configurar Postgres" }, // hecha en PLAN, abierta en Web -> cerrarEnNube
    { id: "t2", columnId: "c2", title: "Crear endpoint de sync" }, // abierta en PLAN, hecha en Web -> porTacharEnLocal
    { id: "t3", columnId: "c1", title: "Tarea creada en Web" }, // solo en Web -> nuevasDesdeNube
  ];

  const diff = calcularDiferenciasPlan(parsed, tablero, cols);
  check("detecta tareas nuevas a subir a la nube", diff.crearEnNube.length === 1 && diff.crearEnNube[0]?.texto === "Agregar botón importar");
  check("detecta tareas marcadas [x] en local para cerrar en Web", diff.cerrarEnNube.length === 1 && diff.cerrarEnNube[0]?.id === "t1");
  check("detecta tareas cerradas en Web para tachar en PLAN.md", diff.porTacharEnLocal.length === 1 && diff.porTacharEnLocal[0] === "Crear endpoint de sync");
  check("detecta tareas creadas en Web que faltan en local", diff.nuevasDesdeNube.length === 1 && diff.nuevasDesdeNube[0]?.title === "Tarea creada en Web");

  const out = generarPlanMarkdown("Demo", cols, tablero);
  check(
    "serializa el tablero de vuelta a PLAN.md válido",
    out.total === 3 &&
      out.hechas === 1 &&
      out.pendientes === 2 &&
      out.markdown.includes("- [x] Crear endpoint de sync") &&
      out.markdown.includes("- [ ] Configurar Postgres"),
  );
}

console.log(`\n${total - fallos} comprobaciones correctas, ${fallos} fallida${fallos === 1 ? "" : "s"}\n`);
if (fallos > 0) process.exit(1);
