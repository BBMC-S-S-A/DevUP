import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireSession } from "../auth/plugin.js";
import {
  ANCHO_COLUMNA,
  ALTO_FILA,
  MARGEN,
  type PreguntaArquitectura,
  type RequerimientoArquitectura,
  type TipoNodoArquitectura,
  alturaLibre,
  devupJsonAFusion,
  diagramaADevUpJson,
  fusionarPreguntas,
  fusionarRequerimientos,
  repartirEnColumnas,
} from "../connectors/arquitectura.js";
import { normalizarSlugTag } from "../lib/plan-md.js";
import { fetchGithubFileContent, fetchGithubTree } from "../connectors/github.js";
import { archivosQueImportan, leerRepositorio } from "../connectors/repositorio.js";
import { leerTerraform, terraformDelArbol } from "../connectors/terraform.js";
import { type Db, withUser } from "../db/pool.js";
import { badGateway, notFound, parseBody, parseParams, requireUser } from "../lib/http.js";
import { repoConCredencial, repoSinCredencial } from "./github.js";

/**
 * El diagrama de arquitectura: nodos y enlaces.
 *
 * QUÉ RESUELVE. Infraestructura (0021) enseña despliegues, pero no deja
 * dibujar cómo está montado el sistema. Esto es esa pieza: un nodo por
 * componente —servicio, base de datos, cola— y un enlace por relación entre
 * dos.
 *
 * HAY TRES MANERAS DE LLENARLO y las tres acaban en el mismo sitio: a mano
 * desde la pantalla, de una tacada desde un agente por MCP, o leyendo el
 * repositorio conectado —su Terraform si lo tiene, y si no su `docker-compose`,
 * sus dependencias y su reparto de carpetas—. Las dos últimas pasan por
 * `fusionarArquitectura`, que es donde vive —una sola vez— la regla de qué
 * pasa cuando lo que llega ya está dibujado.
 *
 * SE DEVUELVE TODO JUNTO. El diagrama se pinta entero o no se pinta: no hay
 * paginación de nodos que tenga sentido para un lienzo, así que una sola
 * llamada trae nodos y enlaces a la vez.
 */

const uuid = z.string().uuid();
const KIND = z.enum(["servicio", "base_datos", "cola", "cache", "almacenamiento", "api_externa", "otro"]);

const NODE_COLUMNS = `
  id, kind, name, description, pos_x as "posX", pos_y as "posY",
  imported_from as "importedFrom", created_at as "createdAt"`;

const LINK_COLUMNS = `id, source_id as "sourceId", target_id as "targetId", label`;
const LINK_COLUMNS_L = `l.id, l.source_id as "sourceId", l.target_id as "targetId", l.label`;

/**
 * `x` e `y` son opcionales, y esa es toda la diferencia entre las dos formas
 * de meter un diagrama.
 *
 * SIN COORDENADAS, las calcula DevUP repartiendo en columnas. Es lo que hay
 * que hacer cuando quien manda los componentes los dedujo de un repositorio o
 * de un Terraform: ahí hay estructura, pero no hay dibujo.
 *
 * CON COORDENADAS, se respetan tal cual. Cuando alguien ya TIENE el diagrama
 * —lo trae de otra herramienta, o el agente lo ha compuesto a propósito—,
 * recolocarlo sería tirar el trabajo hecho y devolver algo que no es lo que se
 * pidió. Se mezclan las dos: las cajas que traen sitio van a su sitio, y las
 * que no lo traen se reparten entre los huecos.
 */
const COMPONENTE = z.object({
  nombre: z.string().trim().min(1).max(60),
  tipo: KIND.default("servicio"),
  descripcion: z.string().trim().max(2000).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
});

const CONEXION = z.object({
  de: z.string().trim().min(1).max(60),
  a: z.string().trim().min(1).max(60),
  etiqueta: z.string().trim().max(60).optional(),
});

/**
 * El tope de cajas que entran de una vez.
 *
 * No es una restricción de la base: es que un diagrama de doscientas cajas no
 * se lee, y quien manda mil casi siempre está mandando el árbol de archivos de
 * un repositorio en vez de su arquitectura. Cortar aquí con un número y un
 * mensaje es más útil que dibujarlo.
 */
const TOPE_COMPONENTES = 200;
const TOPE_CONEXIONES = 600;

export const ENTRADA_FUSION = z.object({
  componentes: z.array(COMPONENTE).max(TOPE_COMPONENTES),
  conexiones: z.array(CONEXION).max(TOPE_CONEXIONES).default([]),
  /**
   * Vaciar el lienzo antes de dibujar, en vez de añadir a lo que hay.
   *
   * EL ÚNICO CAMINO QUE BORRA DE VERDAD, y está aquí a propósito. «Leer del
   * repositorio» solo manda sobre las cajas que él mismo trajo, y a mano se
   * borra de una en una; cuando lo que hace falta es «tira esto y pon esto
   * otro» —rehacer un diagrama que quedó mal, cambiar de sistema entero— lo
   * pide una persona a un agente, que es quien tiene delante el diagrama
   * nuevo completo. Por eso viaja en la misma llamada que los componentes:
   * no existe un «borra» suelto que pueda dejar el lienzo vacío si lo que
   * venía detrás falla.
   */
  reemplazar: z.boolean().default(false),
});

export type Fusion = {
  creados: string[];
  reutilizados: string[];
  enlazados: string[];
  sinResolver: string[];
  /** Cuántas cajas se tiraron por `reemplazar`. */
  reemplazados: number;
};

type NodoFila = { id: string; name: string; posX: number; posY: number };

/**
 * Mete componentes y conexiones en un diagrama que ya puede tener cosas.
 *
 * QUÉ PASA CON LO QUE YA ESTÁ, que es la única pregunta que importa aquí:
 *
 * - **Un componente que ya existe con ese nombre se reutiliza**, no se
 *   duplica. Volver a importar el mismo Terraform, o que un agente llame dos
 *   veces, tiene que dejar el mismo lienzo y no el doble de cajas.
 * - **Lo que ya estaba colocado no se mueve.** La disposición es trabajo de
 *   alguien: recolocar el diagrama entero en cada importación convertiría una
 *   función útil en una que da miedo usar.
 * - **Nada se borra, salvo que lo pidan con `reemplazar`.** Un recurso que
 *   desaparece del Terraform deja su caja, que alguien quita si quiere:
 *   equivocarse creando deja trabajo que revisar, equivocarse borrando deja
 *   trabajo perdido. La excepción es explícita y va en la misma llamada —
 *   «tira lo que hay y pon esto» — para que vaciar el lienzo sin poner nada
 *   detrás no sea ni un accidente ni una operación a medias.
 *
 * Las conexiones cuyos dos extremos no se encuentran no son un error: se
 * devuelven en `sinResolver` para poder decirlo. Un agente que se inventa un
 * nombre en la lista de conexiones es un caso corriente, y tirar la operación
 * entera por eso perdería las veinte cajas que sí estaban bien.
 */
export async function fusionarArquitectura(
  db: Db,
  workspaceId: string,
  userId: string,
  entrada: z.infer<typeof ENTRADA_FUSION>,
  /**
   * De qué repositorio vino esto, si vino de uno (0064). Solo lo rellena
   * `/importar/repositorio` — un agente por MCP o alguien a mano siguen
   * dejando `null`, que es como se protege ese trabajo de que una futura
   * importación lo confunda con el rastro de un repositorio.
   */
  origen: string | null = null,
): Promise<Fusion> {
  let reemplazados = 0;
  if (entrada.reemplazar) {
    const { rowCount } = await db.query(`delete from architecture_nodes where workspace_id = $1`, [
      workspaceId,
    ]);
    reemplazados = rowCount ?? 0;
  }

  const { rows: existentes } = await db.query<NodoFila>(
    `select ${NODE_COLUMNS} from architecture_nodes where workspace_id = $1`,
    [workspaceId],
  );

  const clave = (nombre: string) => nombre.trim().toLowerCase();
  const porNombre = new Map(existentes.map((n) => [clave(n.name), n]));
  const baseY = alturaLibre(existentes.map((n) => n.posY));

  // Solo se reparten en columnas los que NO traen sitio propio: a los que lo
  // traen no hay nada que calcularles, y meterlos en el reparto además
  // desplazaría a los otros para dejarles un hueco que no van a usar.
  const nuevos = entrada.componentes.filter(
    (c) => !porNombre.has(clave(c.nombre)) && c.x === undefined && c.y === undefined,
  );
  const columnas = repartirEnColumnas(
    nuevos.map((c) => c.nombre),
    entrada.conexiones,
  );
  /** Cuántas cajas lleva ya cada columna, para no apilarlas encima. */
  const ocupadas = new Map<number, number>();

  const creados: string[] = [];
  const reutilizados: string[] = [];

  for (const componente of entrada.componentes) {
    const k = clave(componente.nombre);
    if (porNombre.has(k)) {
      reutilizados.push(componente.nombre);
      continue;
    }
    /** Donde lo pidan, o donde toque por el reparto. */
    let posX: number;
    let posY: number;
    if (componente.x !== undefined || componente.y !== undefined) {
      posX = Math.round(componente.x ?? MARGEN);
      posY = Math.round(componente.y ?? MARGEN);
    } else {
      const col = columnas.get(k) ?? 0;
      const fila = ocupadas.get(col) ?? 0;
      ocupadas.set(col, fila + 1);
      posX = MARGEN + col * ANCHO_COLUMNA;
      posY = baseY + fila * ALTO_FILA;
    }

    const { rows } = await db.query<NodoFila>(
      `insert into architecture_nodes
         (workspace_id, organization_id, kind, name, description, pos_x, pos_y, created_by, imported_from)
       values ($1,(select organization_id from workspaces where id = $1),
               $2::architecture_node_kind,$3,$4,$5,$6,$7,$8)
       returning ${NODE_COLUMNS}`,
      [
        workspaceId,
        componente.tipo,
        componente.nombre,
        componente.descripcion ?? "",
        posX,
        posY,
        userId,
        origen,
      ],
    );
    const nodo = rows[0]!;
    porNombre.set(k, nodo);
    creados.push(nodo.name);
  }

  // Los enlaces que ya existen no se repiten: la base no admite el mismo dos
  // veces, y fallar entero por eso sería absurdo.
  const { rows: enlaces } = await db.query<{ sourceId: string; targetId: string; label: string }>(
    `select ${LINK_COLUMNS_L}
       from architecture_links l
       join architecture_nodes n on n.id = l.source_id
      where n.workspace_id = $1`,
    [workspaceId],
  );
  const yaEnlazados = new Set(enlaces.map((l) => `${l.sourceId}|${l.targetId}|${l.label}`));

  const enlazados: string[] = [];
  const sinResolver: string[] = [];

  for (const conexion of entrada.conexiones) {
    const origen = porNombre.get(clave(conexion.de));
    const destino = porNombre.get(clave(conexion.a));
    if (!origen || !destino) {
      sinResolver.push(`${conexion.de} → ${conexion.a}`);
      continue;
    }
    if (origen.id === destino.id) continue;

    const etiqueta = conexion.etiqueta ?? "";
    const huella = `${origen.id}|${destino.id}|${etiqueta}`;
    if (yaEnlazados.has(huella)) continue;

    await db.query(
      `insert into architecture_links (source_id, target_id, label, created_by)
       values ($1,$2,$3,$4)`,
      [origen.id, destino.id, etiqueta, userId],
    );
    yaEnlazados.add(huella);
    enlazados.push(`${origen.name} → ${destino.name}`);
  }

  return { creados, reutilizados, enlazados, sinResolver, reemplazados };
}

export async function arquitecturaRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("onRequest", requireSession);

  app.get("/workspaces/:workspaceId/architecture", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    return withUser(userId, async (db) => {
      const [nodes, links, metaRes] = await Promise.all([
        db.query(
          `select ${NODE_COLUMNS} from architecture_nodes where workspace_id = $1 order by created_at`,
          [workspaceId],
        ),
        db.query(
          `select ${LINK_COLUMNS_L}
             from architecture_links l
             join architecture_nodes n on n.id = l.source_id
            where n.workspace_id = $1
            order by l.created_at`,
          [workspaceId],
        ),
        db.query<{
          titulo: string;
          requerimientos: RequerimientoArquitectura[];
          preguntas: PreguntaArquitectura[];
          updatedAt: string;
        }>(
          `select titulo, requerimientos, preguntas, updated_at as "updatedAt"
             from workspace_architecture_meta
            where workspace_id = $1`,
          [workspaceId],
        ),
      ]);
      const meta = metaRes.rows[0] ?? { titulo: "", requerimientos: [], preguntas: [], updatedAt: null };
      return { nodes: nodes.rows, links: links.rows, meta };
    });
  });

  app.post("/workspaces/:workspaceId/architecture/nodes", async (request, reply) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        kind: KIND.default("servicio"),
        name: z.string().trim().min(1).max(60),
        description: z.string().trim().max(2000).optional(),
        posX: z.number().finite(),
        posY: z.number().finite(),
      }),
      request.body,
    );

    const node = await withUser(userId, async (db) => {
      const { rows } = await db.query(
        `insert into architecture_nodes
           (workspace_id, organization_id, kind, name, description, pos_x, pos_y, created_by)
         values ($1,(select organization_id from workspaces where id = $1),
                 $2::architecture_node_kind,$3,$4,$5,$6,$7)
         returning ${NODE_COLUMNS}`,
        [workspaceId, body.kind, body.name, body.description ?? "", body.posX, body.posY, userId],
      );
      return rows[0];
    });

    return reply.status(201).send({ node });
  });

  app.patch("/architecture/nodes/:nodeId", async (request) => {
    const userId = requireUser(request);
    const { nodeId } = parseParams(z.object({ nodeId: uuid }), request.params);
    const body = parseBody(
      z.object({
        kind: KIND.optional(),
        name: z.string().trim().min(1).max(60).optional(),
        description: z.string().trim().max(2000).optional(),
        posX: z.number().finite().optional(),
        posY: z.number().finite().optional(),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      const { rows } = await db.query(
        `update architecture_nodes set
           kind        = coalesce($2::architecture_node_kind, kind),
           name        = coalesce($3, name),
           description = coalesce($4, description),
           pos_x       = coalesce($5, pos_x),
           pos_y       = coalesce($6, pos_y)
         where id = $1
         returning ${NODE_COLUMNS}`,
        [nodeId, body.kind ?? null, body.name ?? null, body.description ?? null, body.posX ?? null, body.posY ?? null],
      );
      // Cero filas con RLS no distingue «no existe» de «no te deja»: se
      // responde igual a propósito, ver infraestructura.ts.
      if (!rows[0]) throw notFound("nodo no encontrado");
      return { node: rows[0] };
    });
  });

  app.delete("/architecture/nodes/:nodeId", async (request, reply) => {
    const userId = requireUser(request);
    const { nodeId } = parseParams(z.object({ nodeId: uuid }), request.params);
    await withUser(userId, async (db) => {
      const { rowCount } = await db.query("delete from architecture_nodes where id = $1", [nodeId]);
      if (!rowCount) throw notFound("nodo no encontrado");
    });
    return reply.status(204).send();
  });

  /**
   * Sin `:orgId` en la ruta a propósito: un enlace no tiene organización
   * propia (ver la migración), y validarla aquí sería repetir lo que ya hace
   * la política de RLS al comprobar que los dos nodos son de la misma.
   */
  app.post("/architecture/links", async (request, reply) => {
    const userId = requireUser(request);
    const body = parseBody(
      z.object({
        sourceId: uuid,
        targetId: uuid,
        label: z.string().trim().max(60).optional(),
      }),
      request.body,
    );

    if (body.sourceId === body.targetId) throw notFound("un nodo no se enlaza consigo mismo");

    const link = await withUser(userId, async (db) => {
      const { rows } = await db.query(
        `insert into architecture_links (source_id, target_id, label, created_by)
         values ($1,$2,$3,$4)
         returning ${LINK_COLUMNS}`,
        [body.sourceId, body.targetId, body.label ?? "", userId],
      );
      return rows[0];
    });

    return reply.status(201).send({ link });
  });

  app.delete("/architecture/links/:linkId", async (request, reply) => {
    const userId = requireUser(request);
    const { linkId } = parseParams(z.object({ linkId: uuid }), request.params);
    await withUser(userId, async (db) => {
      const { rowCount } = await db.query("delete from architecture_links where id = $1", [linkId]);
      if (!rowCount) throw notFound("enlace no encontrado");
    });
    return reply.status(204).send();
  });

  /**
   * El diagrama entero de una vez.
   *
   * La usa `dibujar_arquitectura` desde MCP: un modelo que acaba de leer un
   * repositorio sabe las veinte cajas y las treinta flechas a la vez, y
   * mandarlas de una en una eran cincuenta viajes que podían quedarse a medias
   * —con medio diagrama escrito y sin manera de saber por dónde iba—. Aquí es
   * una transacción: sale entero o no sale.
   */
  app.post("/workspaces/:workspaceId/architecture/fusionar", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(ENTRADA_FUSION, request.body);
    return withUser(userId, (db) => fusionarArquitectura(db, workspaceId, userId, body));
  });

  /**
   * Exporta el diagrama actual en el esquema estándar `.devup/arquitectura.json`
   * para sincronización bidireccional con DevUp Desktop.
   */
  app.get("/workspaces/:workspaceId/architecture/exportar-devup", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    return withUser(userId, async (db) => {
      const [{ rows: ws }, { rows: nodes }, { rows: links }, { rows: metaRows }] = await Promise.all([
        db.query<{ name: string }>(`select name from workspaces where id = $1`, [workspaceId]),
        db.query<{ id: string; kind: TipoNodoArquitectura; name: string; description: string }>(
          `select id, kind, name, description from architecture_nodes where workspace_id = $1 order by created_at`,
          [workspaceId],
        ),
        db.query<{ sourceId: string; targetId: string; label: string }>(
          `select ${LINK_COLUMNS_L}
             from architecture_links l
             join architecture_nodes n on n.id = l.source_id
            where n.workspace_id = $1
            order by l.created_at`,
          [workspaceId],
        ),
        db.query<{
          titulo: string;
          requerimientos: RequerimientoArquitectura[];
          preguntas: PreguntaArquitectura[];
        }>(
          `select titulo, requerimientos, preguntas from workspace_architecture_meta where workspace_id = $1`,
          [workspaceId],
        ),
      ]);
      if (!ws[0]) throw notFound("workspace no encontrado");
      return diagramaADevUpJson(ws[0].name, nodes, links, metaRows[0]);
    });
  });

  /**
   * Importa y fusiona un archivo `.devup/arquitectura.json` generado desde
   * DevUp Desktop (DevDrawer / DevArchitecture) directo en `/infraestructura`.
   */
  app.post("/workspaces/:workspaceId/architecture/importar-devup", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        version: z.number().int().min(1).default(1),
        titulo: z.string().trim().max(160).optional(),
        repoSlug: z.string().trim().max(64).optional(),
        reemplazar: z.boolean().default(false),
        nodos: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(120),
              titulo: z.string().trim().min(1).max(120),
              capa: z.string().trim().max(40).default("logica"),
              detalle: z.string().trim().max(2000).optional(),
              color: z.string().trim().max(32).optional(),
            }),
          )
          .max(TOPE_COMPONENTES),
        aristas: z
          .array(
            z.object({
              origen: z.string().trim().min(1).max(120),
              destino: z.string().trim().min(1).max(120),
              etiqueta: z.string().trim().max(60).optional(),
            }),
          )
          .max(TOPE_CONEXIONES)
          .default([]),
        requerimientos: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(80),
              tipo: z.string().trim().max(40).default("Funcional"),
              texto: z.string().trim().min(1).max(1000),
            }),
          )
          .max(200)
          .default([]),
        preguntas: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(80),
              texto: z.string().trim().min(1).max(1000),
              opciones: z.array(z.string().trim().max(160)).max(20).optional(),
              respondida: z.union([z.boolean(), z.string().trim().max(400), z.null()]).optional(),
              respuesta: z.string().trim().max(2000).optional(),
            }),
          )
          .max(100)
          .default([]),
      }),
      request.body,
    );

    const { componentes, conexiones } = devupJsonAFusion({
      nodos: body.nodos,
      aristas: body.aristas,
    });
    const repoSlug = body.repoSlug ? normalizarSlugTag(body.repoSlug) : "";
    const origenImport = repoSlug ? `devup:${repoSlug}` : "devup-json";

    return withUser(userId, async (db) => {
      const fusion = await fusionarArquitectura(
        db,
        workspaceId,
        userId,
        {
          componentes,
          conexiones,
          reemplazar: body.reemplazar,
        },
        origenImport,
      );

      // Preservar y fusionar requerimientos y preguntas sin pisar las ya respondidas
      const { rows: ws } = await db.query<{ organization_id: string }>(
        "select organization_id from workspaces where id = $1",
        [workspaceId],
      );
      let meta = { titulo: body.titulo ?? "", requerimientos: body.requerimientos, preguntas: body.preguntas };
      if (ws[0]) {
        const { rows: prevMeta } = await db.query<{
          titulo: string;
          requerimientos: RequerimientoArquitectura[];
          preguntas: PreguntaArquitectura[];
        }>(
          "select titulo, requerimientos, preguntas from workspace_architecture_meta where workspace_id = $1",
          [workspaceId],
        );
        const actualesReq = Array.isArray(prevMeta[0]?.requerimientos) ? prevMeta[0]!.requerimientos : [];
        const actualesPreg = Array.isArray(prevMeta[0]?.preguntas) ? prevMeta[0]!.preguntas : [];
        const reqFusionados = fusionarRequerimientos(actualesReq, body.requerimientos);
        const pregFusionadas = fusionarPreguntas(actualesPreg, body.preguntas);
        const tituloFinal = body.titulo?.trim() || prevMeta[0]?.titulo || "";

        await db.query(
          `insert into workspace_architecture_meta
             (workspace_id, organization_id, titulo, requerimientos, preguntas, updated_by, updated_at)
           values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, now())
           on conflict (workspace_id)
           do update set
             titulo = excluded.titulo,
             requerimientos = excluded.requerimientos,
             preguntas = excluded.preguntas,
             updated_by = excluded.updated_by,
             updated_at = now()`,
          [
            workspaceId,
            ws[0].organization_id,
            tituloFinal,
            JSON.stringify(reqFusionados),
            JSON.stringify(pregFusionadas),
            userId,
          ],
        );
        meta = { titulo: tituloFinal, requerimientos: reqFusionados, preguntas: pregFusionadas };
      }

      if (repoSlug) {
        await db.query(
          `update workspace_linked_repos
              set last_synced_at = now(), updated_at = now()
            where workspace_id = $1 and slug = $2`,
          [workspaceId, repoSlug],
        );
      }

      const [{ rows: nodes }, { rows: links }] = await Promise.all([
        db.query(`select ${NODE_COLUMNS} from architecture_nodes where workspace_id = $1 order by created_at`, [
          workspaceId,
        ]),
        db.query(
          `select ${LINK_COLUMNS_L}
             from architecture_links l
             join architecture_nodes n on n.id = l.source_id
            where n.workspace_id = $1
            order by l.created_at`,
          [workspaceId],
        ),
      ]);
      return { ...fusion, nodes, links, meta };
    });
  });

  /** Edita requerimientos y decisiones/preguntas abiertas desde DevUP Web. */
  app.patch("/workspaces/:workspaceId/architecture/meta", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const body = parseBody(
      z.object({
        titulo: z.string().trim().max(160).optional(),
        requerimientos: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(80),
              tipo: z.string().trim().max(40).default("Funcional"),
              texto: z.string().trim().min(1).max(1000),
            }),
          )
          .max(200)
          .optional(),
        preguntas: z
          .array(
            z.object({
              id: z.string().trim().min(1).max(80),
              texto: z.string().trim().min(1).max(1000),
              opciones: z.array(z.string().trim().max(160)).max(20).optional(),
              respondida: z.union([z.boolean(), z.string().trim().max(400), z.null()]).optional(),
              respuesta: z.string().trim().max(2000).optional(),
            }),
          )
          .max(100)
          .optional(),
      }),
      request.body,
    );

    return withUser(userId, async (db) => {
      const { rows: ws } = await db.query<{ organization_id: string }>(
        "select organization_id from workspaces where id = $1",
        [workspaceId],
      );
      if (!ws[0]) throw notFound("workspace no encontrado");
      const { rows: prev } = await db.query<{
        titulo: string;
        requerimientos: RequerimientoArquitectura[];
        preguntas: PreguntaArquitectura[];
      }>(
        "select titulo, requerimientos, preguntas from workspace_architecture_meta where workspace_id = $1",
        [workspaceId],
      );
      const titulo = body.titulo ?? prev[0]?.titulo ?? "";
      const requerimientos = body.requerimientos ?? prev[0]?.requerimientos ?? [];
      const preguntas = body.preguntas ?? prev[0]?.preguntas ?? [];

      const { rows } = await db.query(
        `insert into workspace_architecture_meta
           (workspace_id, organization_id, titulo, requerimientos, preguntas, updated_by, updated_at)
         values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, now())
         on conflict (workspace_id)
         do update set
           titulo = excluded.titulo,
           requerimientos = excluded.requerimientos,
           preguntas = excluded.preguntas,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning titulo, requerimientos, preguntas, updated_at as "updatedAt"`,
        [workspaceId, ws[0].organization_id, titulo, JSON.stringify(requerimientos), JSON.stringify(preguntas), userId],
      );
      return { meta: rows[0] };
    });
  });

  /**
   * Sacar la arquitectura del repositorio, esté escrita o haya que deducirla.
   *
   * POR QUÉ NO ES «IMPORTAR DE TERRAFORM» Y YA. Lo fue, y era un callejón sin
   * salida: la mayoría de los proyectos no tienen ni un `.tf` —el propio DevUP
   * no lo tiene— y el botón contestaba «no encontré ningún archivo .tf», que es
   * verdad y no sirve de nada. La arquitectura SÍ está en el repositorio; lo
   * que pasa es que no está declarada en un sitio, está repartida: en el
   * `docker-compose`, en lo que cada servicio declara instalar y en cómo están
   * partidas las carpetas. Así que se leen las dos cosas y se juntan.
   *
   * SE LEE EL TEXTO, NO SE EJECUTA NADA: ni `terraform plan`, ni credenciales
   * de nadie, ni estado remoto. Lo que se puede y lo que no se puede ver así
   * está en `connectors/terraform.ts` y en `connectors/repositorio.ts`, y la
   * pantalla lo repite, porque un mapa que se cree completo engaña más que no
   * tenerlo.
   *
   * SÍ USA EL TOKEN DE LA CONEXIÓN, SI EL REPOSITORIO TIENE UNA. No es un
   * acceso nuevo: es el MISMO token que ya usan para este mismo repositorio
   * `/migraciones` y `/integraciones` (`repoConCredencial`) — negárselo solo
   * a esta ruta no protegía nada, porque el repositorio ya estaba conectado
   * con esa credencial de todos modos. Lo que sí protegía era en falso: dejaba
   * sin arquitectura a cualquier repositorio privado, que es exactamente el
   * caso normal de una empresa. Sin token —repositorio sin conexión, pegado
   * por su enlace— se sigue leyendo como cualquiera con el enlace, y uno
   * privado sigue sin poder importarse: eso no cambió.
   *
   * MANDA SOBRE LO QUE TRAJO, Y SOLO SOBRE ESO. Las cajas que vinieron de
   * leer un repositorio se sincronizan con lo que el repositorio dice hoy —se
   * quitan las de otro repo y las que ya no están en este—, y las que no
   * vinieron de ahí (`imported_from` nulo: las del MCP o las puestas a mano)
   * no se tocan. El porqué, con el detalle de las dos vueltas que dio esta
   * decisión, está dentro de la ruta.
   */
  app.post("/workspaces/:workspaceId/architecture/importar/repositorio", async (request) => {
    const userId = requireUser(request);
    const { workspaceId } = parseParams(z.object({ workspaceId: uuid }), request.params);
    const { repoId } = parseBody(z.object({ repoId: uuid }), request.body);

    const { workspaceId: suEspacio } = await withUser(userId, (db) => repoSinCredencial(db, repoId));
    // Quien pertenece a dos proyectos ve los repositorios de los dos, así que
    // RLS no puede impedir esto: lo impide el código. Traerse el repositorio de
    // un proyecto al diagrama de otro es la mezcla que 0035 vino a evitar.
    if (suEspacio !== workspaceId) throw notFound("repositorio no encontrado");

    const { token, fullName } = await withUser(userId, (db) => repoConCredencial(db, repoId));

    const arbol = await fetchGithubTree(token, fullName).catch((error: unknown) => {
      throw badGateway(error instanceof Error ? error.message : "no se pudo leer el repositorio");
    });
    const rutas = arbol.map((e) => e.path);

    /**
     * Cuántos archivos se leen en total.
     *
     * Sin credencial, el cupo de GitHub son 60 peticiones por hora Y POR IP —
     * no por organización, sino compartidas por todo DevUP—, y doce es lo que
     * deja ver algo sin dejar sin lecturas a las demás organizaciones durante
     * una hora. Con la credencial del repositorio el cupo es de 5.000 por
     * hora y no hace falta encogerse tanto. Lo que no entre se dice en
     * pantalla.
     */
    const TOPE = token ? 40 : 12;

    /**
     * El Terraform va primero cuando lo hay, pero no se lo queda todo.
     *
     * Un repositorio con Terraform Y con `docker-compose` tiene las dos cosas
     * que contar, y gastar las doce lecturas en `.tf` dejaría fuera la fuente
     * que da las flechas entre servicios. Ocho y cuatro reparte sin que ninguna
     * se quede sin nada; sin Terraform, las doce son para el repositorio.
     */
    const terraform = terraformDelArbol(rutas);
    const cupoTerraform = terraform.length > 0 ? Math.min(terraform.length, 8) : 0;
    const tfALeer = terraform.slice(0, cupoTerraform);
    const repoALeer = archivosQueImportan(rutas).slice(0, TOPE - tfALeer.length);

    const omitidos = Math.max(0, terraform.length - tfALeer.length);
    const ilegibles: string[] = [];

    /** Lee un archivo y anota si no se pudo, sin tirar los demás. */
    const leer = async (ruta: string) => {
      try {
        return { ruta, contenido: await fetchGithubFileContent(token, fullName, ruta) };
      } catch {
        // Un archivo ilegible —demasiado grande, o retirado entre el árbol y la
        // lectura— no tira la importación. Se dice cuál fue: puede ser justo el
        // que tenía la base de datos, y un diagrama incompleto sin avisar es
        // peor que uno vacío.
        ilegibles.push(ruta);
        return null;
      }
    };

    const archivosTf = (await Promise.all(tfALeer.map(leer))).filter((a) => a !== null);
    const archivosRepo = (await Promise.all(repoALeer.map(leer))).filter((a) => a !== null);

    const deTerraform = leerTerraform(archivosTf);
    const delRepo = leerRepositorio(rutas, archivosRepo);

    // El Terraform manda cuando está: describe lo que se despliega de verdad,
    // mientras que el resto son indicios. Va primero en la lista para que, al
    // repetirse un nombre, sea su tipo el que se quede (ver `fusionar`).
    const componentes = [...deTerraform.componentes, ...delRepo.componentes];
    const conexiones = [...deTerraform.conexiones, ...delRepo.conexiones];

    const fuentes = [
      ...(deTerraform.componentes.length > 0 ? ["terraform" as const] : []),
      ...delRepo.fuentes,
    ];

    // Un repositorio con más de doscientos componentes existe, y el diagrama
    // que saldría no se puede leer. Se dibuja lo que cabe y se dice cuántos se
    // quedaron fuera: callarlo dejaría un mapa con agujeros que parecen
    // decisiones.
    const recortados = Math.max(0, componentes.length - TOPE_COMPONENTES);

    const { fusion, reemplazados } = await withUser(userId, async (db) => {
      /**
       * ESTE BOTÓN SOLO MANDA SOBRE LO QUE ÉL MISMO TRAJO.
       *
       * Hubo una versión que borraba el lienzo entero, y se quitó a petición:
       * lo que dibuja un agente por el MCP —Railway, Cloudflare, un dominio:
       * cosas que existen de verdad y que NINGÚN archivo del repositorio
       * declara— desaparecía en cuanto alguien volvía a leer el repositorio.
       * La regla ahora es de quién es cada caja: las que vinieron de leer un
       * repositorio (`imported_from` con valor) las gobierna esta ruta y se
       * sincronizan; las que no (`imported_from` nulo: MCP o a mano) no se
       * tocan nunca desde aquí. Borrarlas es cosa del MCP o de una persona.
       *
       * Lo que sí se quita, por tanto, son dos cosas, las dos «suyas»:
       *  1. Lo que trajo una lectura de OTRO repositorio — cambiar de repo
       *     reemplaza su diagrama en vez de apilarlo encima (0064).
       *  2. Lo que trajo una lectura de ESTE MISMO repositorio y ya no está
       *     en él — un servicio quitado del `docker-compose` no deja una caja
       *     fantasma.
       */
      const { rows: previos } = await db.query<{ importedFrom: string }>(
        `select distinct imported_from as "importedFrom" from architecture_nodes
          where workspace_id = $1 and imported_from is not null and imported_from <> $2`,
        [workspaceId, fullName],
      );
      let reemplazados = 0;
      if (previos.length > 0) {
        const { rowCount } = await db.query(
          `delete from architecture_nodes
            where workspace_id = $1 and imported_from = any($2::text[])`,
          [workspaceId, previos.map((p) => p.importedFrom)],
        );
        reemplazados = rowCount ?? 0;
      }

      const nombresDeAhora = new Set(
        componentes.map((c) => c.nombre.slice(0, 60).trim().toLowerCase()),
      );
      const { rows: delMismoRepo } = await db.query<{ id: string; name: string }>(
        `select id, name from architecture_nodes
          where workspace_id = $1 and imported_from = $2`,
        [workspaceId, fullName],
      );
      const idsDesactualizados = delMismoRepo
        .filter((n) => !nombresDeAhora.has(n.name.trim().toLowerCase()))
        .map((n) => n.id);
      if (idsDesactualizados.length > 0) {
        const { rowCount } = await db.query(
          `delete from architecture_nodes where id = any($1::uuid[])`,
          [idsDesactualizados],
        );
        reemplazados += rowCount ?? 0;
      }

      const fusion = await fusionarArquitectura(
        db,
        workspaceId,
        userId,
        {
          componentes: componentes.slice(0, TOPE_COMPONENTES).map((c) => ({
            nombre: c.nombre.slice(0, 60),
            tipo: c.tipo,
            descripcion: c.descripcion,
          })),
          conexiones: conexiones.slice(0, TOPE_CONEXIONES).map((c) => ({
            de: c.de.slice(0, 60),
            a: c.a.slice(0, 60),
            etiqueta: c.etiqueta,
          })),
          // Esta ruta ya hizo su propia limpieza —solo sobre lo que trajo el
          // repositorio— antes de llamar aquí. Vaciar el lienzo entero es
          // cosa del MCP, no de leer un repositorio.
          reemplazar: false,
        },
        fullName,
      );
      return { fusion, reemplazados };
    });

    return {
      fullName,
      fuentes,
      archivos: [...archivosTf.map((a) => a.ruta), ...delRepo.archivosUsados],
      omitidos,
      ilegibles,
      recortados,
      ...fusion,
      // Después del `...fusion` a propósito: el que cuenta aquí es el de la
      // sincronización de esta ruta, no el de `reemplazar` (que va en cero).
      reemplazados,
    };
  });
}
