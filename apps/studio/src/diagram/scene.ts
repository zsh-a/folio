import "./assets";
import {
  convertToExcalidrawElements,
  newElementWith,
  restoreElements,
  exportToSvg,
  exportToBlob,
  loadFromBlob,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  layoutGraph,
  nodeSize,
  parseGraph,
  type DiagramGraph,
  type GraphEdge,
  type GraphNode,
} from "@folio/diagram-core/graph";
import {
  decodeScene,
  describeScene,
  emptyScene,
  record,
  MAX_FILE_BYTES,
  type DiagramScene,
} from "@folio/diagram-core/model";

const FONT = 2;
const STROKE = "#26423f";
const FILL = "#e9f3f0";
const labelFor = (id: string, text: string, fontSize = 18, strokeColor = STROKE) => ({
  id,
  text,
  fontSize,
  fontFamily: FONT,
  strokeColor,
});
const nodeSkeleton = (node: GraphNode): ExcalidrawElementSkeleton => ({
  ...nodeSize(node),
  x: node.x ?? 0,
  y: node.y ?? 0,
  id: node.id,
  type: node.type,
  strokeColor: node.strokeColor ?? STROKE,
  backgroundColor: node.backgroundColor ?? FILL,
  fillStyle: "solid",
  strokeWidth: 1.5,
  roughness: 0,
  roundness: node.type === "rectangle" ? { type: 3 } : null,
  label: labelFor(`label-${node.id}`, node.label, 18, node.strokeColor ?? STROKE),
});

/** New arrows bind to native elements, including reciprocal binding references. */
function addEdges(
  elements: readonly ExcalidrawElement[],
  edges: readonly GraphEdge[],
): ExcalidrawElement[] {
  let current = [...elements];
  for (const edge of edges) {
    const source = current.find((element) => element.id === edge.source && !element.isDeleted);
    const target = current.find((element) => element.id === edge.target && !element.isDeleted);
    if (
      !source ||
      !target ||
      !["rectangle", "ellipse", "diamond", "text"].includes(source.type) ||
      !["rectangle", "ellipse", "diamond", "text"].includes(target.type)
    )
      throw new Error("连接端点必须是存在的形状或文字");
    if (source.id === target.id) throw new Error("自连接请在画布上手动绘制");
    if (current.some((element) => element.id === edge.id || element.id === `label-${edge.id}`))
      throw new Error(`元素 ID 已存在：${edge.id}`);
    const sx = source.x + source.width / 2,
      sy = source.y + source.height / 2;
    const tx = target.x + target.width / 2,
      ty = target.y + target.height / 2;
    const horizontal = Math.abs(tx - sx) >= Math.abs(ty - sy);
    const start = horizontal
      ? [sx + Math.sign(tx - sx || 1) * (source.width / 2 + 8), sy]
      : [sx, sy + Math.sign(ty - sy || 1) * (source.height / 2 + 8)];
    const end = horizontal
      ? [tx - Math.sign(tx - sx || 1) * (target.width / 2 + 8), ty]
      : [tx, ty - Math.sign(ty - sy || 1) * (target.height / 2 + 8)];
    const x = start[0]!,
      y = start[1]!,
      dx = end[0]! - x,
      dy = end[1]! - y;
    const converted = convertToExcalidrawElements(
      [
        source as ExcalidrawElementSkeleton,
        target as ExcalidrawElementSkeleton,
        {
          id: edge.id,
          type: "arrow",
          x,
          y,
          points: [
            [0, 0],
            [dx, dy],
          ] as never,
          strokeColor: STROKE,
          strokeWidth: 1.5,
          roughness: 0,
          start: { id: source.id },
          end: { id: target.id },
          ...(edge.label ? { label: labelFor(`label-${edge.id}`, edge.label, 15) } : {}),
        },
      ],
      { regenerateIds: false },
    );
    const additions = converted.filter(
      (element) => element.id !== source.id && element.id !== target.id,
    );
    current = current.map((element) =>
      element.id === source.id || element.id === target.id
        ? newElementWith(element, {
            boundElements: [
              ...(element.boundElements ?? []),
              { id: edge.id, type: "arrow" as const },
            ],
          })
        : element,
    );
    current.push(...additions);
  }
  return current;
}
export async function createGraph(
  value: unknown,
  origin = { x: 80, y: 80 },
): Promise<DiagramScene> {
  const graph = parseGraph(value),
    positions = await layoutGraph(graph);
  const nodes = graph.nodes.map((node) => ({
    ...node,
    ...positions.get(node.id),
    x: (node.x ?? positions.get(node.id)?.x ?? 0) + origin.x,
    y: (node.y ?? positions.get(node.id)?.y ?? 0) + origin.y,
  }));
  const elements = convertToExcalidrawElements(nodes.map(nodeSkeleton), { regenerateIds: false });
  return decodeScene({ ...emptyScene(), elements: addEdges(elements, graph.edges) });
}
export async function importMermaid(
  source: string,
  origin = { x: 80, y: 80 },
): Promise<DiagramScene> {
  if (!source.trim() || source.length > 50000)
    throw new Error("Mermaid 内容为空或超过 50,000 字符");
  const { parseMermaidToExcalidraw } = await import("@excalidraw/mermaid-to-excalidraw");
  const result = await parseMermaidToExcalidraw(source);
  if (result.elements.some((element) => element.type === "image"))
    throw new Error("此 Mermaid 图形只能生成图片，请使用流程图或节点与连接生成可编辑图形");
  const skeletons = result.elements.map((element) => ({
    ...element,
    ...(element.type === "text" ? { fontFamily: FONT } : {}),
    ...("label" in element && element.label
      ? { label: { ...element.label, fontFamily: FONT } }
      : {}),
  }));
  const elements = convertToExcalidrawElements(skeletons, { regenerateIds: true }).map((element) =>
    newElementWith(element, { x: element.x + origin.x, y: element.y + origin.y, roughness: 0 }),
  );
  return decodeScene({ ...emptyScene(), elements, files: result.files ?? {} });
}
function reroute(elements: ExcalidrawElement[], moved: Set<string>) {
  const edges = elements.filter(
    (element) =>
      element.type === "arrow" &&
      element.startBinding &&
      element.endBinding &&
      (moved.has(element.startBinding.elementId) || moved.has(element.endBinding.elementId)),
  );
  for (const edge of edges) {
    if (edge.type !== "arrow") continue;
    if (edge.locked) throw new Error("连接已锁定，请先解锁再调整相连节点");
    const previousLabel = elements.find(
      (element) => element.type === "text" && element.containerId === edge.id,
    );
    if (previousLabel?.locked) throw new Error("连接标签已锁定，请先解锁");
    const original = new Map(elements.map((element) => [element.id, element]));
    const spec = {
      id: edge.id,
      source: edge.startBinding!.elementId,
      target: edge.endBinding!.elementId,
      ...(previousLabel?.type === "text" ? { label: previousLabel.originalText } : {}),
    };
    elements = addEdges(
      elements
        .filter((element) => element.id !== edge.id && element.id !== previousLabel?.id)
        .map((element) =>
          element.boundElements?.some((bound) => bound.id === edge.id)
            ? newElementWith(element, {
                boundElements: element.boundElements.filter((bound) => bound.id !== edge.id),
              })
            : element,
        ),
      [spec],
    );
    elements = elements.map((element) => {
      if (element.id === edge.id && element.type === "arrow")
        return newElementWith(edge, {
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          points: element.points,
          startBinding: element.startBinding,
          endBinding: element.endBinding,
          boundElements:
            element.boundElements?.map((bound) =>
              previousLabel && bound.type === "text" ? { ...bound, id: previousLabel.id } : bound,
            ) ?? null,
        });
      if (
        element.id === `label-${edge.id}` &&
        previousLabel?.type === "text" &&
        element.type === "text"
      ) {
        return newElementWith(previousLabel, {
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
        });
      }
      return original.get(element.id) &&
        !moved.has(element.id) &&
        !original.get(element.id)?.boundElements?.some((bound) => bound.id === edge.id) &&
        !element.boundElements?.some((bound) => bound.id === edge.id)
        ? original.get(element.id)!
        : element;
    });
  }
  return elements;
}
export async function layoutScene(
  scene: DiagramScene,
  ids: readonly string[] = [],
  direction: "RIGHT" | "DOWN" = "RIGHT",
): Promise<DiagramScene> {
  const selection = new Set(ids);
  const nodes = scene.elements.filter(
    (element) =>
      !element.isDeleted &&
      !element.locked &&
      !element.frameId &&
      ["rectangle", "ellipse", "diamond"].includes(element.type) &&
      (!selection.size || selection.has(element.id)),
  );
  if (!nodes.length) throw new Error("请选择需要整理的矩形、圆形或菱形节点");
  const nodeIds = new Set(nodes.map((node) => node.id));
  if (
    scene.elements.some(
      (element) =>
        element.type === "text" &&
        element.containerId &&
        nodeIds.has(element.containerId) &&
        element.locked,
    )
  )
    throw new Error("文字标签已锁定，请先解锁");
  const projection = describeScene(scene);
  const graph: DiagramGraph = {
    direction,
    nodes: nodes.map((node) => ({
      id: node.id,
      label: "",
      type: node.type as GraphNode["type"],
      width: node.width,
      height: node.height,
    })),
    edges: projection
      .filter(
        (item) =>
          item.type === "arrow" &&
          item.source &&
          item.target &&
          nodeIds.has(item.source) &&
          nodeIds.has(item.target),
      )
      .map((item) => ({ id: item.id, source: item.source!, target: item.target! })),
  };
  const positions = await layoutGraph(graph);
  const origin = {
    x: Math.min(...nodes.map((node) => node.x)),
    y: Math.min(...nodes.map((node) => node.y)),
  };
  const elements = scene.elements.map((element) => {
    const node =
      element.type === "text" && element.containerId
        ? nodes.find((node) => node.id === element.containerId)
        : nodes.find((node) => node.id === element.id);
    const position = node && positions.get(node.id);
    return node && position
      ? newElementWith(element, {
          x: element.x + position.x + origin.x - node.x,
          y: element.y + position.y + origin.y - node.y,
        })
      : element;
  });
  return decodeScene({ ...scene, elements: reroute(elements, nodeIds) });
}
export async function importFile(file: File): Promise<DiagramScene> {
  if (file.size > MAX_FILE_BYTES) throw new Error("文件超过 30 MB，请拆分画布或压缩图片");
  const value = record(JSON.parse(await file.text()));
  if (value.type !== "excalidraw") throw new Error("请选择 .excalidraw 文件");
  // Validate before restoring; never silently discard an invalid file.
  decodeScene(value);
  const result = await loadFromBlob(file, null, null);
  return decodeScene(result);
}
export interface ImageOptions {
  selection?: readonly string[];
  transparent?: boolean;
}

function imageData(scene: DiagramScene, { selection = [], transparent = false }: ImageOptions) {
  const ids = new Set(selection);
  // Frames carry their children, and shapes carry their text. Never include deleted elements.
  for (const element of scene.elements) {
    if (!element.isDeleted && element.frameId && ids.has(element.frameId)) ids.add(element.id);
  }
  const elements = scene.elements.filter(
    (element) =>
      !element.isDeleted &&
      (!ids.size ||
        ids.has(element.id) ||
        (element.type === "text" && element.containerId && ids.has(element.containerId))),
  );
  if (!elements.length) throw new Error("画布为空，暂无可导出的内容");
  return {
    elements: elements as readonly (ExcalidrawElement & { isDeleted: false })[],
    appState: { ...scene.appState, exportBackground: !transparent, exportWithDarkMode: false },
    files: scene.files,
    exportPadding: 32,
  };
}

export async function renderSvg(
  scene: DiagramScene,
  options: ImageOptions & { skipFonts?: boolean } = {},
): Promise<string> {
  const svg = await exportToSvg({
    ...imageData(scene, options),
    ...(options.skipFonts ? { skipInliningFonts: true as const } : {}),
  });
  return new XMLSerializer().serializeToString(svg);
}
export async function renderPng(scene: DiagramScene, options: ImageOptions = {}): Promise<Blob> {
  return exportToBlob({ ...imageData(scene, options), maxWidthOrHeight: 4096 });
}
export const normalizeScene = (scene: DiagramScene) => ({
  ...scene,
  elements: restoreElements(scene.elements, null, {
    repairBindings: true,
    refreshDimensions: true,
  }),
});
