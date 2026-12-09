import assert from "node:assert/strict";
import { parsearDiagramaWeb, parsearExcalidrawWeb, parsearMermaidWeb } from "./importar-diagramas.js";

async function main() {
  // 1. Draw.io XML plano
  const drawioXml = `<mxfile><diagram name="Arquitectura"><mxGraphModel><root>
    <mxCell id="0"/>
    <mxCell id="1" parent="0"/>
    <mxCell id="n1" value="Frontend Next.js" vertex="1" parent="1"/>
    <mxCell id="n2" value="API Fastify" vertex="1" parent="1"/>
    <mxCell id="n3" value="PostgreSQL 18" vertex="1" parent="1"/>
    <mxCell id="e1" value="HTTPS" edge="1" source="n1" target="n2" parent="1"/>
    <mxCell id="e2" value="SQL" edge="1" source="n2" target="n3" parent="1"/>
  </root></mxGraphModel></diagram></mxfile>`;
  const rDrawio = await parsearDiagramaWeb("sistema.drawio", drawioXml);
  assert.equal(rDrawio.formato, "drawio");
  assert.equal(rDrawio.payload.nodos.length, 3);
  assert.equal(rDrawio.payload.aristas.length, 2);
  assert.equal(rDrawio.payload.nodos.find((n) => n.id === "n3")?.capa, "datos");

  // 2. Excalidraw JSON
  const excal = JSON.stringify({
    type: "excalidraw",
    elements: [
      { id: "r1", type: "rectangle" },
      { id: "t1", type: "text", containerId: "r1", text: "Worker Cloudflare" },
      { id: "r2", type: "rectangle" },
      { id: "t2", type: "text", containerId: "r2", text: "Bucket S3" },
      { id: "a1", type: "arrow", startBinding: { elementId: "r1" }, endBinding: { elementId: "r2" } },
    ],
  });
  const rExcal = parsearExcalidrawWeb(excal, "Demo");
  assert.equal(rExcal.nodos.length, 2);
  assert.equal(rExcal.aristas.length, 1);

  // 3. Mermaid flowchart dentro de Markdown
  const mmd = "```mermaid\nflowchart LR\n  Web[App Web] -->|REST| API[Fastify API]\n  API --> DB[(Postgres)]\n```";
  const rMmd = parsearMermaidWeb(mmd, "Flujo");
  assert.equal(rMmd.nodos.length, 3);
  assert.equal(rMmd.aristas.length, 2);
  assert.equal(rMmd.aristas[0]?.etiqueta, "REST");

  console.log("  ✓ importador Web de diagramas Draw.io, Excalidraw y Mermaid verificado");
}

void main();
