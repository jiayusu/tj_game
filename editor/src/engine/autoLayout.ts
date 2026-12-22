import { StoryNode, StoryProject } from '../types/story';

export function getOutgoingNodeIds(node: StoryNode): string[] {
  const ids: string[] = [];
  if (node.type === 'condition') {
    for (const b of node.conditionBranches) {
      if (b.targetNodeId) ids.push(b.targetNodeId);
    }
  } else if (node.choices.length > 0) {
    for (const c of node.choices) {
      if (c.targetNodeId) ids.push(c.targetNodeId);
    }
  } else if (node.nextNodeId) {
    ids.push(node.nextNodeId);
  }
  return ids;
}

/**
 * Computes a clean left-to-right layered DAG layout starting from startNodeId.
 */
export function computeAutoLayout(
  project: StoryProject
): Record<string, { x: number; y: number }> {
  const nodes = project.nodes;
  const allIds = Object.keys(nodes);
  if (allIds.length === 0) return {};

  const depth: Record<string, number> = {};
  const queue: string[] = [];

  if (project.startNodeId && nodes[project.startNodeId]) {
    depth[project.startNodeId] = 0;
    queue.push(project.startNodeId);
  }

  // Topological longest-path relaxation (capped against cycles)
  let iterations = 0;
  const maxIter = allIds.length * allIds.length + 10;
  while (queue.length > 0 && iterations < maxIter) {
    iterations++;
    const curId = queue.shift()!;
    const curNode = nodes[curId];
    if (!curNode) continue;
    const nextDepth = (depth[curId] ?? 0) + 1;
    for (const targetId of getOutgoingNodeIds(curNode)) {
      if (!nodes[targetId]) continue;
      if (depth[targetId] === undefined || (depth[targetId] < nextDepth && nextDepth <= allIds.length)) {
        depth[targetId] = nextDepth;
        queue.push(targetId);
      }
    }
  }

  // Group reachable nodes by column depth
  const columns = new Map<number, string[]>();
  const orphanIds: string[] = [];

  for (const id of allIds) {
    if (depth[id] === undefined) {
      orphanIds.push(id);
    } else {
      const col = depth[id];
      const list = columns.get(col) ?? [];
      list.push(id);
      columns.set(col, list);
    }
  }

  // Order within each column by average parent Y to reduce edge crossings
  const parentOrder = new Map<string, number>();
  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);

  const COL_W = 340;
  const ROW_H = 220;
  const START_X = 60;
  const BASE_Y = 80;

  const positions: Record<string, { x: number; y: number }> = {};

  for (const col of sortedCols) {
    const colIds = columns.get(col)!;
    colIds.sort((a, b) => (parentOrder.get(a) ?? nodes[a].y) - (parentOrder.get(b) ?? nodes[b].y));

    const totalH = (colIds.length - 1) * ROW_H;
    const startY = Math.max(60, BASE_Y + (340 - totalH) * 0.45);

    colIds.forEach((id, idx) => {
      const y = Math.round(startY + idx * ROW_H);
      const x = START_X + col * COL_W;
      positions[id] = { x, y };

      const node = nodes[id];
      getOutgoingNodeIds(node).forEach((childId, childIdx) => {
        if (!parentOrder.has(childId)) {
          parentOrder.set(childId, y + childIdx * 80);
        }
      });
    });
  }

  // Place disconnected orphan nodes neatly on a bottom row
  if (orphanIds.length > 0) {
    let maxY = 120;
    for (const pos of Object.values(positions)) {
      if (pos.y > maxY) maxY = pos.y;
    }
    const orphanY = maxY + ROW_H + 40;
    orphanIds.forEach((id, idx) => {
      positions[id] = {
        x: START_X + idx * COL_W,
        y: orphanY,
      };
    });
  }

  return positions;
}
