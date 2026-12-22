import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit3,
  Flag,
  GitMerge,
  LayoutGrid,
  Maximize,
  Play,
  Plus,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getOutgoingNodeIds } from '../engine/autoLayout';
import {
  formatConditionSummary,
  formatEffectsSummary,
} from '../engine/expressionEval';
import { resolveAssetUrl } from '../engine/ditherRenderer';
import { PortRef } from '../store/useProjectStore';
import { NodeType, StoryNode, StoryProject } from '../types/story';

interface BranchGraphViewProps {
  project: StoryProject;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onOpenNodeEditor: (nodeId: string) => void;
  onAddNode: (type: NodeType, x: number, y: number) => void;
  onAddChildFromNode: (
    parentId: string,
    childType: NodeType,
    mode: 'linear' | 'new-choice' | { choiceId: string } | { branchId: string }
  ) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onSetStartNode: (nodeId: string) => void;
  onBeginDrag: () => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onEndDrag: () => void;
  onConnectPort: (
    sourceNodeId: string,
    port: PortRef,
    targetNodeId: string | null
  ) => void;
  onAutoLayout: () => void;
  onPlayFromNode: (nodeId: string) => void;
}

const NODE_W = 276;
const INPUT_PORT_Y = 44;
const HEADER_AND_PREVIEW_H = 112;
const PORT_ROW_H = 30;

interface EdgeItem {
  id: string;
  sourceId: string;
  targetId: string;
  port: PortRef;
  portIndex: number;
  color: string;
  label?: string;
}

function getPortOffsetY(_node: StoryNode, portIndex: number): number {
  return HEADER_AND_PREVIEW_H + portIndex * PORT_ROW_H + PORT_ROW_H / 2;
}

function buildBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export const BranchGraphView: React.FC<BranchGraphViewProps> = ({
  project,
  selectedNodeId,
  onSelectNode,
  onOpenNodeEditor,
  onAddNode,
  onAddChildFromNode,
  onDeleteNode,
  onDuplicateNode,
  onSetStartNode,
  onBeginDrag,
  onMoveNode,
  onEndDrag,
  onConnectPort,
  onAutoLayout,
  onPlayFromNode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(0.88);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null);

  const dragStateRef = useRef<
    | null
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number }
    | {
        kind: 'wire';
        sourceNodeId: string;
        port: PortRef;
        startWorldX: number;
        startWorldY: number;
      }
  >(null);

  const [wireCursor, setWireCursor] = useState<{ x: number; y: number } | null>(null);
  const [wiringFrom, setWiringFrom] = useState<{
    sourceNodeId: string;
    startX: number;
    startY: number;
  } | null>(null);

  const nodesList = useMemo(() => Object.values(project.nodes), [project.nodes]);

  // Reachability diagnostics from startNodeId
  const { reachableIds, deadEndCount } = useMemo(() => {
    const visited = new Set<string>();
    const queue: string[] = [];
    if (project.startNodeId && project.nodes[project.startNodeId]) {
      visited.add(project.startNodeId);
      queue.push(project.startNodeId);
    }
    while (queue.length > 0) {
      const id = queue.shift()!;
      const n = project.nodes[id];
      if (!n) continue;
      for (const nextId of getOutgoingNodeIds(n)) {
        if (project.nodes[nextId] && !visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    let deadEnds = 0;
    for (const n of Object.values(project.nodes)) {
      if (n.type === 'ending') continue;
      if (n.type === 'condition') {
        if (n.conditionBranches.some((b) => !b.targetNodeId)) deadEnds++;
      } else if (n.choices.length > 0) {
        if (n.choices.some((c) => !c.targetNodeId)) deadEnds++;
      } else if (!n.nextNodeId) {
        deadEnds++;
      }
    }
    return { reachableIds: visited, deadEndCount: deadEnds };
  }, [project]);

  const edges = useMemo<EdgeItem[]>(() => {
    const list: EdgeItem[] = [];
    for (const node of nodesList) {
      if (node.type === 'condition') {
        node.conditionBranches.forEach((b, idx) => {
          if (b.targetNodeId && project.nodes[b.targetNodeId]) {
            list.push({
              id: `${node.id}:cond:${b.id}`,
              sourceId: node.id,
              targetId: b.targetNodeId,
              port: { kind: 'condition', branchId: b.id },
              portIndex: idx,
              color: '#77a6d6',
              label: formatConditionSummary(
                b.condition,
                project.variables,
                b.allConditions,
                b.conditionCombinator
              ),
            });
          }
        });
      } else if (node.choices.length > 0) {
        node.choices.forEach((ch, idx) => {
          if (ch.targetNodeId && project.nodes[ch.targetNodeId]) {
            list.push({
              id: `${node.id}:ch:${ch.id}`,
              sourceId: node.id,
              targetId: ch.targetNodeId,
              port: { kind: 'choice', choiceId: ch.id },
              portIndex: idx,
              color: '#d6b66f',
              label: `0${idx + 1}`,
            });
          }
        });
      } else if (node.type !== 'ending' && node.nextNodeId && project.nodes[node.nextNodeId]) {
        list.push({
          id: `${node.id}:next`,
          sourceId: node.id,
          targetId: node.nextNodeId,
          port: { kind: 'next' },
          portIndex: 0,
          color: '#b5b5b5',
        });
      }
    }
    return list;
  }, [nodesList, project.nodes, project.variables]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const fitView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || nodesList.length === 0) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodesList) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      const rows =
        n.type === 'condition'
          ? n.conditionBranches.length
          : n.choices.length > 0
          ? n.choices.length
          : 1;
      maxY = Math.max(maxY, n.y + HEADER_AND_PREVIEW_H + rows * PORT_ROW_H + 20);
    }
    const contentW = Math.max(300, maxX - minX);
    const contentH = Math.max(200, maxY - minY);
    const pad = 70;
    const nextZoom = Math.max(
      0.35,
      Math.min(
        1.15,
        Math.min(
          (rect.width - pad * 2) / contentW,
          (rect.height - pad * 2) / contentH
        )
      )
    );
    setZoom(nextZoom);
    setPan({
      x: Math.round((rect.width - contentW * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - contentH * nextZoom) / 2 - minY * nextZoom),
    });
  }, [nodesList]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const st = dragStateRef.current;
      if (!st) return;
      if (st.kind === 'pan') {
        setPan({
          x: st.origPanX + (e.clientX - st.startX),
          y: st.origPanY + (e.clientY - st.startY),
        });
      } else if (st.kind === 'node') {
        const dx = (e.clientX - st.startX) / zoom;
        const dy = (e.clientY - st.startY) / zoom;
        onMoveNode(st.nodeId, st.origX + dx, st.origY + dy);
      } else if (st.kind === 'wire') {
        setWireCursor(screenToWorld(e.clientX, e.clientY));
      }
    };

    const handleMouseUp = () => {
      const st = dragStateRef.current;
      if (!st) return;
      if (st.kind === 'node') {
        onEndDrag();
      } else if (st.kind === 'wire') {
        if (hoveredTargetNodeId && hoveredTargetNodeId !== st.sourceNodeId) {
          onConnectPort(st.sourceNodeId, st.port, hoveredTargetNodeId);
        }
        setWireCursor(null);
        setWiringFrom(null);
        setHoveredTargetNodeId(null);
      }
      dragStateRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [zoom, onMoveNode, onEndDrag, screenToWorld, hoveredTargetNodeId, onConnectPort]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(0.35, Math.min(1.6, zoom * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setPan({
      x: mx - wx * nextZoom,
      y: my - wy * nextZoom,
    });
    setZoom(nextZoom);
  };

  const spawnAtCenter = (type: NodeType) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) {
      onAddNode(type, 320, 220);
      return;
    }
    const world = screenToWorld(
      rect.left + rect.width * 0.45,
      rect.top + rect.height * 0.45
    );
    onAddNode(
      type,
      Math.round(world.x - NODE_W / 2 + (Math.random() - 0.5) * 40),
      Math.round(world.y - 80 + (Math.random() - 0.5) * 40)
    );
  };

  const selectedNode = project.nodes[selectedNodeId];
  const unreachableCount = nodesList.length - reachableIds.size;

  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Graph Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 14px',
          borderBottom: '1px solid #252525',
          background: '#0a0a0a',
          gap: 10,
          flexWrap: 'wrap',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="zato-btn zato-btn-primary"
            style={{ fontSize: 12 }}
            onClick={() => spawnAtCenter('scene')}
          >
            <Plus size={13} /> 对话场景
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12 }}
            onClick={() => spawnAtCenter('title')}
          >
            <Type size={13} /> 章节标题
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12 }}
            onClick={() => spawnAtCenter('condition')}
          >
            <GitMerge size={13} /> 条件分流
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12 }}
            onClick={() => spawnAtCenter('ending')}
          >
            <Flag size={13} /> 结局节点
          </button>
        </div>

        {/* Diagnostics + Layout + Zoom */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            className="mono"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 11,
              color: '#888',
              borderRight: '1px solid #252525',
              paddingRight: 10,
            }}
          >
            <span>{nodesList.length} 节点</span>
            <span>{edges.length} 连线</span>
            {(unreachableCount > 0 || deadEndCount > 0) && (
              <span style={{ color: '#d6b66f', display: 'flex', alignItems: 'center', gap: 4 }}>
                <AlertTriangle size={12} />
                {unreachableCount > 0 ? `${unreachableCount} 孤立 ` : ''}
                {deadEndCount > 0 ? `${deadEndCount} 未连接出口` : ''}
              </span>
            )}
          </div>

          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '5px 9px' }}
            onClick={() => {
              onAutoLayout();
              window.setTimeout(fitView, 30);
            }}
          >
            <LayoutGrid size={13} /> 自动排版
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '5px 9px' }}
            onClick={fitView}
            title="居中适应所有节点"
          >
            <Maximize size={13} /> 适应画布
          </button>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '5px 7px' }}
              onClick={() => setZoom((z) => Math.max(0.35, z - 0.12))}
            >
              <ZoomOut size={13} />
            </button>
            <span
              className="mono"
              style={{
                padding: '0 8px',
                fontSize: 11,
                color: '#bbb',
                minWidth: 48,
                textAlign: 'center',
              }}
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '5px 7px' }}
              onClick={() => setZoom((z) => Math.min(1.6, z + 0.12))}
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Pan/Zoom Canvas */}
      <div
        ref={containerRef}
        className="graph-grid-bg"
        onWheel={handleWheel}
        onMouseDown={(e) => {
          if (e.target === containerRef.current || (e.target as HTMLElement).dataset.canvasBg === '1') {
            dragStateRef.current = {
              kind: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              origPanX: pan.x,
              origPanY: pan.y,
            };
          }
        }}
        style={{
          position: 'relative',
          flex: 1,
          overflow: 'hidden',
          cursor: 'grab',
          userSelect: 'none',
        }}
      >
        <div
          data-canvas-bg="1"
          style={{
            position: 'absolute',
            inset: 0,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {/* SVG Edges Layer */}
          <svg
            style={{
              position: 'absolute',
              left: -4000,
              top: -4000,
              width: 8000,
              height: 8000,
              overflow: 'visible',
              pointerEvents: 'none',
            }}
          >
            <defs>
              <marker
                id="arrow-default"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#b5b5b5" />
              </marker>
              <marker
                id="arrow-choice"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#d6b66f" />
              </marker>
              <marker
                id="arrow-cond"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#77a6d6" />
              </marker>
            </defs>

            <g transform="translate(4000, 4000)">
              {edges.map((edge) => {
                const src = project.nodes[edge.sourceId];
                const dst = project.nodes[edge.targetId];
                if (!src || !dst) return null;
                const x1 = src.x + NODE_W;
                const y1 = src.y + getPortOffsetY(src, edge.portIndex);
                const x2 = dst.x;
                const y2 = dst.y + INPUT_PORT_Y;
                const d = buildBezierPath(x1, y1, x2, y2);
                const isHover = hoveredEdgeId === edge.id;
                const isSelectedAdj =
                  edge.sourceId === selectedNodeId || edge.targetId === selectedNodeId;
                const markerId =
                  edge.port.kind === 'choice'
                    ? 'url(#arrow-choice)'
                    : edge.port.kind === 'condition'
                    ? 'url(#arrow-cond)'
                    : 'url(#arrow-default)';

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;

                return (
                  <g
                    key={edge.id}
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() => setHoveredEdgeId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isHover) {
                        onConnectPort(edge.sourceId, edge.port, null);
                      }
                    }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      d={d}
                      fill="none"
                      stroke={isHover ? '#cf6a6a' : edge.color}
                      strokeWidth={isHover ? 2.4 : isSelectedAdj ? 2 : 1.5}
                      strokeOpacity={isHover || isSelectedAdj ? 0.95 : 0.65}
                      markerEnd={markerId}
                    />
                    {isHover && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-26}
                          y={-10}
                          width={52}
                          height={20}
                          fill="#140909"
                          stroke="#cf6a6a"
                          strokeWidth={1}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#f4b6b6"
                          fontSize={10}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          断开 ×
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {wiringFrom && wireCursor && (
                <path
                  d={buildBezierPath(
                    wiringFrom.startX,
                    wiringFrom.startY,
                    wireCursor.x,
                    wireCursor.y
                  )}
                  fill="none"
                  stroke="#f0f0f0"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
              )}
            </g>
          </svg>

          {/* Node Cards */}
          {nodesList.map((node) => {
            const isSelected = node.id === selectedNodeId;
            const isStart = project.startNodeId === node.id;
            const isReachable = reachableIds.has(node.id);
            const isWireDropHover =
              wiringFrom !== null &&
              wiringFrom.sourceNodeId !== node.id &&
              hoveredTargetNodeId === node.id;

            const bgUrl =
              node.type === 'scene' || node.type === 'ending'
                ? resolveAssetUrl(node.sceneData.bgAssetId, project)
                : null;

            const typeBadge =
              node.type === 'title'
                ? { tag: 'TITLE', color: '#e2e2e2' }
                : node.type === 'condition'
                ? { tag: 'COND', color: '#77a6d6' }
                : node.type === 'ending'
                ? { tag: 'END', color: '#cf6a6a' }
                : node.choices.length > 0
                ? { tag: 'BRANCH', color: '#d6b66f' }
                : { tag: 'SCENE', color: '#a8a8a8' };

            return (
              <div
                key={node.id}
                onMouseEnter={() => {
                  if (wiringFrom && wiringFrom.sourceNodeId !== node.id) {
                    setHoveredTargetNodeId(node.id);
                  }
                }}
                onMouseLeave={() => {
                  if (hoveredTargetNodeId === node.id) {
                    setHoveredTargetNodeId(null);
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelectNode(node.id);
                  onBeginDrag();
                  dragStateRef.current = {
                    kind: 'node',
                    nodeId: node.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: node.x,
                    origY: node.y,
                  };
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onOpenNodeEditor(node.id);
                }}
                style={{
                  position: 'absolute',
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  background: '#0b0b0b',
                  border: isWireDropHover
                    ? '2px solid #76b88e'
                    : isSelected
                    ? '1.5px solid #f0f0f0'
                    : '1px solid #303030',
                  boxShadow: isSelected
                    ? '0 0 0 1px rgba(255,255,255,0.2), 0 12px 28px rgba(0,0,0,0.75)'
                    : '0 8px 20px rgba(0,0,0,0.6)',
                  cursor: 'move',
                }}
              >
                {/* Left Input Port */}
                <div
                  title="拖放连线到此输入端"
                  style={{
                    position: 'absolute',
                    left: -6,
                    top: INPUT_PORT_Y - 6,
                    width: 11,
                    height: 11,
                    background: isWireDropHover ? '#76b88e' : '#181818',
                    border: `1.5px solid ${isWireDropHover ? '#ffffff' : '#999999'}`,
                  }}
                />

                {/* Card Header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 9px',
                    background: isSelected ? '#171717' : '#101010',
                    borderBottom: '1px solid #242424',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10,
                        color: typeBadge.color,
                        border: `1px solid ${typeBadge.color}`,
                        padding: '0 4px',
                      }}
                    >
                      {typeBadge.tag}
                    </span>
                    {isStart && (
                      <span
                        className="mono"
                        style={{
                          fontSize: 10,
                          color: '#060606',
                          background: '#76b88e',
                          padding: '0 4px',
                          fontWeight: 600,
                        }}
                      >
                        起点
                      </span>
                    )}
                    {!isReachable && (
                      <span
                        className="mono"
                        title="从起点无法到达此节点"
                        style={{
                          fontSize: 10,
                          color: '#d6b66f',
                        }}
                      >
                        孤立
                      </span>
                    )}
                  </div>

                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 2 }}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="zato-btn"
                      style={{ padding: '2px 5px', fontSize: 11 }}
                      title="进入画面/内容编辑"
                      onClick={() => onOpenNodeEditor(node.id)}
                    >
                      <Edit3 size={11} />
                    </button>
                    <button
                      type="button"
                      className="zato-btn"
                      style={{ padding: '2px 5px', fontSize: 11 }}
                      title="复制节点"
                      onClick={() => onDuplicateNode(node.id)}
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      className="zato-btn zato-btn-danger"
                      style={{ padding: '2px 5px', fontSize: 11 }}
                      title="删除节点"
                      disabled={nodesList.length <= 1}
                      onClick={() => onDeleteNode(node.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>

                {/* Card Preview Body (Fixed height ~80px so port Y aligns cleanly) */}
                <div
                  style={{
                    height: 80,
                    padding: '8px 10px',
                    borderBottom: '1px solid #222',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#f2f2f2',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {node.label}
                  </div>

                  {node.type === 'title' ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: '#050505',
                        border: '1px solid #242424',
                        padding: '6px 8px',
                      }}
                    >
                      <span className="mono" style={{ fontSize: 10, color: '#999' }}>
                        [EP {node.titleData.episode}]
                      </span>
                      <span
                        className="display-font"
                        style={{ fontSize: 18, letterSpacing: 1, color: '#f0f0f0' }}
                      >
                        {node.titleData.title}
                      </span>
                    </div>
                  ) : node.type === 'condition' ? (
                    <div style={{ fontSize: 11, color: '#8aaad0', lineHeight: 1.45 }}>
                      变量路由 · {node.conditionBranches.length} 条分支规则
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {bgUrl && node.sceneData.bgEnabled && (
                        <img
                          src={bgUrl}
                          alt=""
                          style={{
                            width: 60,
                            height: 34,
                            objectFit: 'cover',
                            border: '1px solid #333',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {node.sceneData.nameplateEnabled && (
                          <div className="mono" style={{ fontSize: 10, color: '#c4c4c4' }}>
                            [{node.sceneData.speakerName}]
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 11,
                            color: '#8e8e8e',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: 1.35,
                          }}
                        >
                          {node.type === 'ending'
                            ? `${node.endingCode} · ${node.sceneData.dialogueText}`
                            : node.sceneData.dialogueText}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Output Ports Section */}
                <div>
                  {node.type === 'ending' ? (
                    <div
                      style={{
                        height: PORT_ROW_H,
                        padding: '0 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        color: '#cf6a6a',
                      }}
                    >
                      <span className="mono">{node.endingCode || 'ENDING'}</span>
                      <span>终点</span>
                    </div>
                  ) : node.type === 'condition' ? (
                    node.conditionBranches.map((br, idx) => (
                      <div
                        key={br.id}
                        style={{
                          position: 'relative',
                          height: PORT_ROW_H,
                          padding: '0 14px 0 10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderBottom:
                            idx < node.conditionBranches.length - 1
                              ? '1px solid #1b1b1b'
                              : 'none',
                          fontSize: 11,
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            color: '#77a6d6',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: 200,
                          }}
                        >
                          {formatConditionSummary(
                            br.condition,
                            project.variables,
                            br.allConditions,
                            br.conditionCombinator
                          )}
                        </span>
                        {!br.targetNodeId && (
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '1px 5px', fontSize: 10 }}
                            title="生成新目标节点"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              onAddChildFromNode(node.id, 'scene', { branchId: br.id })
                            }
                          >
                            +
                          </button>
                        )}
                        {/* Output Handle */}
                        <div
                          title="拖拽到目标节点连线"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            const sx = node.x + NODE_W;
                            const sy = node.y + getPortOffsetY(node, idx);
                            setWiringFrom({ sourceNodeId: node.id, startX: sx, startY: sy });
                            setWireCursor({ x: sx, y: sy });
                            dragStateRef.current = {
                              kind: 'wire',
                              sourceNodeId: node.id,
                              port: { kind: 'condition', branchId: br.id },
                              startWorldX: sx,
                              startWorldY: sy,
                            };
                          }}
                          style={{
                            position: 'absolute',
                            right: -6,
                            top: PORT_ROW_H / 2 - 5,
                            width: 11,
                            height: 11,
                            background: br.targetNodeId ? '#77a6d6' : '#181818',
                            border: '1.5px solid #77a6d6',
                            cursor: 'crosshair',
                          }}
                        />
                      </div>
                    ))
                  ) : node.choices.length > 0 ? (
                    node.choices.map((ch, idx) => (
                      <div
                        key={ch.id}
                        style={{
                          position: 'relative',
                          height: PORT_ROW_H,
                          padding: '0 14px 0 10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderBottom:
                            idx < node.choices.length - 1
                              ? '1px solid #1b1b1b'
                              : 'none',
                          fontSize: 11,
                        }}
                      >
                        <span
                          style={{
                            color: '#e6d3a3',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: 205,
                          }}
                          title={`${ch.text} ${formatEffectsSummary(ch.effects, project.variables)}`}
                        >
                          <span className="mono" style={{ color: '#d6b66f', marginRight: 5 }}>
                            0{idx + 1}
                          </span>
                          {ch.text}
                        </span>
                        {!ch.targetNodeId && (
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '1px 5px', fontSize: 10 }}
                            title="创建子场景（继承当前画面）"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              onAddChildFromNode(node.id, 'scene', { choiceId: ch.id })
                            }
                          >
                            +
                          </button>
                        )}
                        {/* Output Handle */}
                        <div
                          title="拖拽到目标节点连线"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            const sx = node.x + NODE_W;
                            const sy = node.y + getPortOffsetY(node, idx);
                            setWiringFrom({ sourceNodeId: node.id, startX: sx, startY: sy });
                            setWireCursor({ x: sx, y: sy });
                            dragStateRef.current = {
                              kind: 'wire',
                              sourceNodeId: node.id,
                              port: { kind: 'choice', choiceId: ch.id },
                              startWorldX: sx,
                              startWorldY: sy,
                            };
                          }}
                          style={{
                            position: 'absolute',
                            right: -6,
                            top: PORT_ROW_H / 2 - 5,
                            width: 11,
                            height: 11,
                            background: ch.targetNodeId ? '#d6b66f' : '#181818',
                            border: '1.5px solid #d6b66f',
                            cursor: 'crosshair',
                          }}
                        />
                      </div>
                    ))
                  ) : (
                    <div
                      style={{
                        position: 'relative',
                        height: PORT_ROW_H,
                        padding: '0 14px 0 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        color: '#999',
                      }}
                    >
                      <span>
                        {node.nextNodeId && project.nodes[node.nextNodeId]
                          ? `→ ${project.nodes[node.nextNodeId].label}`
                          : '线性出口（拖拽连线）'}
                      </span>
                      <div
                        style={{ display: 'flex', gap: 4 }}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {!node.nextNodeId && (
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '1px 5px', fontSize: 10 }}
                            title="新建下一幕场景"
                            onClick={() =>
                              onAddChildFromNode(node.id, 'scene', 'linear')
                            }
                          >
                            + 场景
                          </button>
                        )}
                        {node.type === 'scene' && (
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '1px 5px', fontSize: 10, color: '#d6b66f' }}
                            title="转为分支选项节点"
                            onClick={() =>
                              onAddChildFromNode(node.id, 'scene', 'new-choice')
                            }
                          >
                            + 分支
                          </button>
                        )}
                      </div>
                      {/* Linear Output Handle */}
                      <div
                        title="拖拽到目标节点连线"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          const sx = node.x + NODE_W;
                          const sy = node.y + getPortOffsetY(node, 0);
                          setWiringFrom({ sourceNodeId: node.id, startX: sx, startY: sy });
                          setWireCursor({ x: sx, y: sy });
                          dragStateRef.current = {
                            kind: 'wire',
                            sourceNodeId: node.id,
                            port: { kind: 'next' },
                            startWorldX: sx,
                            startWorldY: sy,
                          };
                        }}
                        style={{
                          position: 'absolute',
                          right: -6,
                          top: PORT_ROW_H / 2 - 5,
                          width: 11,
                          height: 11,
                          background: node.nextNodeId ? '#d8d8d8' : '#181818',
                          border: '1.5px solid #d8d8d8',
                          cursor: 'crosshair',
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom-right Selected Node Quick Bar */}
        {selectedNode && (
          <div
            style={{
              position: 'absolute',
              right: 16,
              bottom: 16,
              background: 'rgba(10, 10, 10, 0.94)',
              border: '1px solid #353535',
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              zIndex: 12,
              boxShadow: '0 8px 24px rgba(0,0,0,0.8)',
            }}
          >
            <span style={{ fontSize: 12, color: '#ddd', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              已选：{selectedNode.label}
            </span>
            <button
              type="button"
              className="zato-btn zato-btn-primary"
              style={{ fontSize: 12, padding: '4px 10px' }}
              onClick={() => onOpenNodeEditor(selectedNode.id)}
            >
              <Edit3 size={12} /> 编辑此节点
            </button>
            {project.startNodeId !== selectedNode.id && (
              <button
                type="button"
                className="zato-btn"
                style={{ fontSize: 12, padding: '4px 9px' }}
                onClick={() => onSetStartNode(selectedNode.id)}
              >
                设为起点
              </button>
            )}
            <button
              type="button"
              className="zato-btn"
              style={{ fontSize: 12, padding: '4px 9px' }}
              onClick={() => onPlayFromNode(selectedNode.id)}
            >
              <Play size={12} /> 从此试玩
            </button>
          </div>
        )}

        {/* Bottom-left Graph Hint */}
        <div
          className="mono"
          style={{
            position: 'absolute',
            left: 16,
            bottom: 16,
            background: 'rgba(8, 8, 8, 0.86)',
            border: '1px solid #242424',
            padding: '5px 10px',
            fontSize: 11,
            color: '#777',
            pointerEvents: 'none',
          }}
        >
          拖拽空白平移 · 滚轮缩放 · 双击节点编辑画面 · 拖拽右侧端口连线 · 悬停连线可断开
        </div>
      </div>
    </div>
  );
};
