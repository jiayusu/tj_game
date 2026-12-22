import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  GitMerge,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { uid } from '../data/sampleProject';
import { BUILTIN_ASSETS } from '../data/builtinAssets';
import { resolveBeatScene } from '../engine/beatUtils';
import {
  formatConditionSummary,
  interpolateText,
  buildInitialVarMap,
} from '../engine/expressionEval';
import {
  LocalAsset,
  NodeType,
  SceneBeat,
  StoryNode,
  StoryProject,
} from '../types/story';
import { ConditionNodeInspector } from './ConditionNodeInspector';
import { AssetsTab } from './Inspector/AssetsTab';
import { ContentBranchTab } from './Inspector/ContentBranchTab';
import { StyleTab } from './Inspector/StyleTab';
import { StageCanvas } from './StageCanvas';

interface SceneEditorViewProps {
  project: StoryProject;
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode,
    recordHistory?: boolean
  ) => void;
  onUpdateNodes?: (
    updates: { nodeId: string; updater: (n: StoryNode) => StoryNode }[],
    recordHistory?: boolean
  ) => void;
  onSelectNode: (nodeId: string) => void;
  onAddChildFromNode: (
    parentId: string,
    childType: NodeType,
    mode: 'linear' | 'new-choice' | { choiceId: string } | { branchId: string }
  ) => void;
  onAddLocalAsset: (asset: Omit<LocalAsset, 'id' | 'createdAt'>) => string;
  onDeleteLocalAsset: (assetId: string) => void;
  onSyncFromParent: (nodeId: string) => boolean;
  onOpenZoomPreview: () => void;
  onOpenAssetManager: () => void;
  onPlayFromNode: (nodeId: string) => void;
  stageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export const SceneEditorView: React.FC<SceneEditorViewProps> = ({
  project,
  node,
  onUpdateNode,
  onUpdateNodes,
  onSelectNode,
  onAddChildFromNode,
  onAddLocalAsset,
  onDeleteLocalAsset,
  onSyncFromParent,
  onOpenZoomPreview,
  onOpenAssetManager,
  onPlayFromNode,
  stageCanvasRef,
}) => {
  const [rightTab, setRightTab] = useState<'content' | 'assets' | 'style'>('content');
  const [previewChoices, setPreviewChoices] = useState(true);
  const [activeBeatIdx, setActiveBeatIdx] = useState(0);

  useEffect(() => {
    setActiveBeatIdx(0);
  }, [node.id]);

  const beats = node.sceneData.beats;
  const { scene: activeScene, beat: activeBeat, totalBeats } = useMemo(
    () => resolveBeatScene(node.sceneData, activeBeatIdx),
    [node.sceneData, activeBeatIdx]
  );

  const effectiveNode = useMemo<StoryNode>(
    () => (activeBeat ? { ...node, sceneData: activeScene } : node),
    [node, activeBeat, activeScene]
  );

  const handleBeatAwareUpdate = useCallback(
    (
      targetNodeId: string,
      updater: (n: StoryNode) => StoryNode,
      recordHistory = true
    ) => {
      if (targetNodeId !== node.id || !beats || beats.length === 0) {
        onUpdateNode(targetNodeId, updater, recordHistory);
        return;
      }
      onUpdateNode(
        targetNodeId,
        (cur) => {
          const { scene: curResolved } = resolveBeatScene(
            cur.sceneData,
            activeBeatIdx
          );
          const virtualCur: StoryNode = { ...cur, sceneData: curResolved };
          const updatedVirtual = updater(virtualCur);
          const nextSc = updatedVirtual.sceneData;
          const prevSc = curResolved;
          const curBeats = [...(cur.sceneData.beats ?? [])];
          const clamped = Math.max(0, Math.min(curBeats.length - 1, activeBeatIdx));
          const curB = curBeats[clamped];
          if (!curB) return updatedVirtual;

          const nextBeat: SceneBeat = { ...curB };
          if (nextSc.dialogueText !== prevSc.dialogueText)
            nextBeat.text = nextSc.dialogueText;
          if (nextSc.speakerName !== prevSc.speakerName)
            nextBeat.speakerName = nextSc.speakerName;
          if (nextSc.nameplateEnabled !== prevSc.nameplateEnabled)
            nextBeat.nameplateEnabled = nextSc.nameplateEnabled;
          if (nextSc.bgAssetId !== prevSc.bgAssetId)
            nextBeat.bgAssetId = nextSc.bgAssetId;
          if (nextSc.avatarAssetId !== prevSc.avatarAssetId)
            nextBeat.avatarAssetId = nextSc.avatarAssetId || null;
          if (nextSc.avatarEnabled !== prevSc.avatarEnabled) {
            nextBeat.avatarEnabled = nextSc.avatarEnabled;
            if (nextSc.avatarEnabled) {
              const fallbackAv =
                nextSc.avatarAssetId ||
                (typeof curB.avatarAssetId === 'string' && curB.avatarAssetId) ||
                cur.sceneData.avatarAssetId;
              nextBeat.avatarAssetId = fallbackAv;
            }
          }
          if (nextSc.avatarSilhouette !== prevSc.avatarSilhouette)
            nextBeat.avatarSilhouette = nextSc.avatarSilhouette;
          if (nextSc.dateText !== prevSc.dateText)
            nextBeat.dateText = nextSc.dateText;
          if (nextSc.style.colorPresetId !== prevSc.style.colorPresetId)
            nextBeat.colorPresetId = nextSc.style.colorPresetId;
          if (nextSc.sprites !== prevSc.sprites) {
            nextBeat.sprites = nextSc.sprites;
            nextBeat.spriteAssetId = nextSc.sprites[0]?.assetId ?? null;
          }

          curBeats[clamped] = nextBeat;

          // Keep base sceneData intact across other beats unless editing beat 0 or node-wide layout/style sliders
          return {
            ...updatedVirtual,
            sceneData: {
              ...cur.sceneData,
              bgEnabled: nextSc.bgEnabled,
              bgMode: nextSc.bgMode,
              dialogueEnabled: nextSc.dialogueEnabled,
              fontSize: nextSc.fontSize,
              boxY: nextSc.boxY,
              typeSpeed: nextSc.typeSpeed,
              dateEnabled: nextSc.dateEnabled,
              dateX: nextSc.dateX,
              dateY: nextSc.dateY,
              avatarPosition: nextSc.avatarPosition,
              avatarSize: nextSc.avatarSize,
              style: {
                ...nextSc.style,
                colorPresetId:
                  clamped === 0 ? nextSc.style.colorPresetId : cur.sceneData.style.colorPresetId,
              },
              bgAssetId: clamped === 0 ? nextSc.bgAssetId : cur.sceneData.bgAssetId,
              speakerName: clamped === 0 ? nextSc.speakerName : cur.sceneData.speakerName,
              nameplateEnabled:
                clamped === 0 ? nextSc.nameplateEnabled : cur.sceneData.nameplateEnabled,
              avatarEnabled:
                clamped === 0 ? nextSc.avatarEnabled : cur.sceneData.avatarEnabled,
              avatarAssetId:
                clamped === 0 ? nextSc.avatarAssetId : cur.sceneData.avatarAssetId,
              avatarSilhouette:
                clamped === 0 ? nextSc.avatarSilhouette : cur.sceneData.avatarSilhouette,
              sprites: clamped === 0 ? nextSc.sprites : cur.sceneData.sprites,
              dialogueText: curBeats[0]?.text ?? cur.sceneData.dialogueText,
              beats: curBeats,
            },
          };
        },
        recordHistory
      );
    },
    [node.id, beats, activeBeatIdx, onUpdateNode]
  );

  // ---- Direct sprite manipulation on stage (drag = move, wheel = scale) ----
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    spriteId: string;
    startX: number;
    startY: number;
    baseOX: number;
    baseOY: number;
    moved: boolean;
  } | null>(null);
  const [hoverSpriteId, setHoverSpriteId] = useState<string | null>(null);
  const [selectedStageSprite, setSelectedStageSprite] = useState<string | null>(null);

  const toStage = (clientX: number, clientY: number) => {
    const el = stageWrapRef.current;
    if (!el) return { x: 0, y: 0, k: 1 };
    const r = el.getBoundingClientRect();
    const k = 1280 / Math.max(1, r.width);
    return { x: (clientX - r.left) * k, y: (clientY - r.top) * k, k };
  };

  const spriteBox = (s: (typeof activeScene.sprites)[number]) => {
    const anchorX = s.quickPos === 'left' ? 340 : s.quickPos === 'right' ? 940 : 640;
    const h = 490 * (s.scale / 100);
    const w = h * 0.72;
    const cx = anchorX + s.offsetX;
    const top = 72 + s.offsetY;
    return { x: cx - w / 2, y: top, w, h };
  };

  const hitSprite = (x: number, y: number) => {
    const list = activeScene.sprites;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (!s.visible) continue;
      const b = spriteBox(s);
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return s;
    }
    return null;
  };

  const patchSprite = (
    spriteId: string,
    patch: Partial<(typeof activeScene.sprites)[number]>,
    recordHistory: boolean
  ) => {
    handleBeatAwareUpdate(
      node.id,
      (cur) => ({
        ...cur,
        sceneData: {
          ...cur.sceneData,
          sprites: cur.sceneData.sprites.map((s) =>
            s.id === spriteId ? { ...s, ...patch } : s
          ),
        },
      }),
      recordHistory
    );
  };

  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  const onStagePointerDown = (e: React.PointerEvent) => {
    const p = toStage(e.clientX, e.clientY);
    const s = hitSprite(p.x, p.y);
    setSelectedStageSprite(s ? s.id : null);
    if (!s) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      spriteId: s.id,
      startX: p.x,
      startY: p.y,
      baseOX: s.offsetX,
      baseOY: s.offsetY,
      moved: false,
    };
  };

  const onStagePointerMove = (e: React.PointerEvent) => {
    const p = toStage(e.clientX, e.clientY);
    const d = dragRef.current;
    if (!d) {
      const s = hitSprite(p.x, p.y);
      setHoverSpriteId(s ? s.id : null);
      return;
    }
    const dx = p.x - d.startX;
    const dy = p.y - d.startY;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    patchSprite(
      d.spriteId,
      {
        offsetX: Math.round(clamp(d.baseOX + dx, -700, 700)),
        offsetY: Math.round(clamp(d.baseOY + dy, -400, 400)),
      },
      false
    );
  };

  const onStagePointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && d.moved) {
      // commit one history entry for the whole drag
      patchSprite(d.spriteId, {}, true);
    }
  };

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      const r = el.getBoundingClientRect();
      const k = 1280 / Math.max(1, r.width);
      const x = (ev.clientX - r.left) * k;
      const y = (ev.clientY - r.top) * k;
      const s = hitSprite(x, y);
      if (!s) return;
      ev.preventDefault();
      const step = ev.deltaY < 0 ? 4 : -4;
      patchSprite(s.id, { scale: clamp(s.scale + step, 20, 250) }, false);
      setSelectedStageSprite(s.id);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const selStageSprite =
    activeScene.sprites.find((s) => s.id === selectedStageSprite) ?? null;

  const insertBeatAfter = () => {
    const clonedSprites = activeScene.sprites.map((s) => ({
      ...s,
      id: uid('spr'),
    }));
    const newBeat: SceneBeat = {
      id: uid('beat'),
      text: '新分镜台词…',
      speakerName: activeBeat?.speakerName,
      nameplateEnabled: activeBeat?.nameplateEnabled,
      bgAssetId: activeBeat?.bgAssetId,
      sprites: clonedSprites,
      avatarEnabled: activeBeat?.avatarEnabled,
      avatarAssetId: activeBeat?.avatarAssetId,
      avatarSilhouette: activeBeat?.avatarSilhouette,
      colorPresetId: activeBeat?.colorPresetId,
    };
    onUpdateNode(node.id, (cur) => {
      const existing =
        cur.sceneData.beats && cur.sceneData.beats.length > 0
          ? [...cur.sceneData.beats]
          : [
              {
                id: uid('beat'),
                text: cur.sceneData.dialogueText,
                speakerName: cur.sceneData.speakerName,
                nameplateEnabled: cur.sceneData.nameplateEnabled,
              },
            ];
      const insertAt = Math.min(existing.length, activeBeatIdx + 1);
      existing.splice(insertAt, 0, newBeat);
      return {
        ...cur,
        sceneData: { ...cur.sceneData, beats: existing },
      };
    });
    setActiveBeatIdx((i) => i + 1);
  };

  const propagateBackgroundForward = () => {
    if (!beats || beats.length === 0) return;
    const bgAssetId = activeScene.bgEnabled ? activeScene.bgAssetId : '';
    const bgLabel =
      project.localAssets[bgAssetId]?.name ??
      BUILTIN_ASSETS.find((a) => a.id === bgAssetId)?.name ??
      '';
    onUpdateNode(node.id, (cur) => {
      const nextBeats = (cur.sceneData.beats ?? []).map((b, i) =>
        i <= activeBeatIdx ? b : { ...b, bgAssetId, bgLabel }
      );
      return {
        ...cur,
        sceneData: { ...cur.sceneData, beats: nextBeats },
      };
    });
  };

  const propagateSpritesForward = () => {
    if (!beats || beats.length === 0) return;
    const curSprites = activeScene.sprites.map((s) => ({ ...s }));
    onUpdateNode(node.id, (cur) => {
      const nextBeats = (cur.sceneData.beats ?? []).map((b, i) => {
        if (i <= activeBeatIdx) return b;
        return {
          ...b,
          sprites: curSprites.map((s) => ({ ...s, id: uid('spr') })),
        };
      });
      return {
        ...cur,
        sceneData: { ...cur.sceneData, beats: nextBeats },
      };
    });
  };

  /** 节点 id 里的章节标记：P / A1..A5 / END_A..D，条件与标题节点也归一到同一章。 */
  const chapterKeyOf = (id: string) => {
    let s = id;
    if (s.startsWith('COND_')) s = s.slice(5);
    else if (s.startsWith('TITLE_')) s = s.slice(6);
    else if (s.startsWith('CHOICE_')) s = s.slice(7);
    if (s.startsWith('END_')) return s.split('_').slice(0, 2).join('_');
    return s.split('_')[0];
  };

  /** 从当前节点沿跳转线往后走，直到遇到下一章的标题节点为止。 */
  const collectChapterNodesAfter = (): string[] => {
    const chapter = chapterKeyOf(node.id);
    const queue = [node.id];
    const seen = new Set<string>();
    const result: string[] = [];
    while (queue.length > 0) {
      const id = queue.shift() as string;
      if (seen.has(id)) continue;
      seen.add(id);
      const current = project.nodes[id];
      if (!current) continue;
      if (id !== node.id) {
        if (current.type === 'title' || chapterKeyOf(id) !== chapter) continue;
        result.push(id);
      }
      const nextIds = [
        current.nextNodeId,
        ...(current.choices ?? []).map((c) => c.targetNodeId),
        ...(current.conditionBranches ?? []).map((b) => b.targetNodeId),
      ].filter((x): x is string => Boolean(x));
      for (const nextId of nextIds) {
        const next = project.nodes[nextId];
        if (next?.type === 'title') continue; // 下一章开头，不继续走
        queue.push(nextId);
      }
    }
    return result;
  };

  const propagateSpritesChapterForward = () => {
    if (!onUpdateNodes) return;
    const curSprites = activeScene.sprites.map((s) => ({ ...s }));
    const withSprites = (b: SceneBeat): SceneBeat => ({
      ...b,
      sprites: curSprites.map((s) => ({ ...s, id: uid('spr') })),
    });
    const updates: { nodeId: string; updater: (n: StoryNode) => StoryNode }[] = [];
    updates.push({
      nodeId: node.id,
      updater: (cur) => ({
        ...cur,
        sceneData: {
          ...cur.sceneData,
          beats: (cur.sceneData.beats ?? []).map((b, i) =>
            i <= activeBeatIdx ? b : withSprites(b)
          ),
        },
      }),
    });
    for (const id of collectChapterNodesAfter()) {
      updates.push({
        nodeId: id,
        updater: (cur) => ({
          ...cur,
          sceneData: {
            ...cur.sceneData,
            beats: (cur.sceneData.beats ?? []).map(withSprites),
          },
        }),
      });
    }
    onUpdateNodes(updates);
    return updates.length - 1;
  };

  const propagateAvatarForward = () => {
    if (!beats || beats.length === 0) return;
    const curAvEnabled = activeScene.avatarEnabled;
    const curAvId = activeScene.avatarAssetId || null;
    const curAvSil = Boolean(activeScene.avatarSilhouette);
    onUpdateNode(node.id, (cur) => {
      const nextBeats = (cur.sceneData.beats ?? []).map((b, i) => {
        if (i <= activeBeatIdx) return b;
        return {
          ...b,
          avatarEnabled: curAvEnabled,
          avatarAssetId: curAvId,
          avatarSilhouette: curAvSil,
        };
      });
      return {
        ...cur,
        sceneData: { ...cur.sceneData, beats: nextBeats },
      };
    });
  };

  const disableAllAvatarsInNode = () => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      sceneData: {
        ...cur.sceneData,
        avatarEnabled: false,
        beats: (cur.sceneData.beats ?? []).map((b) => ({
          ...b,
          avatarEnabled: false,
        })),
      },
    }));
  };

  const deleteCurrentBeat = () => {
    if (!beats || beats.length <= 1) return;
    onUpdateNode(node.id, (cur) => {
      const nextBeats = (cur.sceneData.beats ?? []).filter(
        (_, i) => i !== activeBeatIdx
      );
      return {
        ...cur,
        sceneData: {
          ...cur.sceneData,
          dialogueText: nextBeats[0]?.text ?? cur.sceneData.dialogueText,
          beats: nextBeats,
        },
      };
    });
    setActiveBeatIdx((i) => Math.max(0, i - 1));
  };

  const incomingNodes = useMemo(
    () =>
      Object.values(project.nodes).filter(
        (n) =>
          n.id !== node.id &&
          (n.nextNodeId === node.id ||
            n.choices.some((c) => c.targetNodeId === node.id) ||
            n.conditionBranches.some((b) => b.targetNodeId === node.id))
      ),
    [project.nodes, node.id]
  );

  const initialVars = useMemo(
    () => buildInitialVarMap(project.variables),
    [project.variables]
  );

  const resolvedDialogue = useMemo(
    () => interpolateText(activeScene.dialogueText, initialVars, project.variables),
    [activeScene.dialogueText, initialVars, project.variables]
  );

  const isCondition = node.type === 'condition';

  return (
    <div className="studio-split">
      {/* Center Preview & Branch Strip */}
      <div className="studio-center">
        {/* Stage Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{isCondition ? '条件分流路由' : node.type === 'ending' ? '结局场景编辑' : '场景编辑'}</span>
              <span className="mono" style={{ fontSize: 11, color: '#888', border: '1px solid #2b2b2b', padding: '1px 6px' }}>
                {node.label}
              </span>
            </div>
            <div className="mono" style={{ fontSize: 11, color: '#6c6c6c' }}>
              1280 × 720 · {project.startNodeId === node.id ? '作品起点' : '分支节点'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isCondition && node.choices.length > 0 && (
              <button
                type="button"
                className={`zato-btn ${previewChoices ? 'zato-btn-primary' : ''}`}
                style={{ fontSize: 12, padding: '4px 10px' }}
                onClick={() => setPreviewChoices((v) => !v)}
              >
                <GitBranch size={12} /> {previewChoices ? '隐藏分支选项预览' : '显示分支选项预览'}
              </button>
            )}
            {!isCondition && (
              <button
                type="button"
                className="zato-btn"
                style={{ fontSize: 12, padding: '4px 10px' }}
                onClick={onOpenZoomPreview}
              >
                放大预览 <Maximize2 size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Live 16:9 Stage or Condition Flowchart Preview */}
        {isCondition ? (
          <div
            style={{
              aspectRatio: '16 / 9',
              width: '100%',
              border: '1px solid #2d2d2d',
              background: '#080808',
              padding: 28,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 14,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#77a6d6' }}>
              <GitMerge size={18} />
              <span className="mono" style={{ fontSize: 13 }}>
                CONDITION ROUTER · {node.label}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {node.conditionBranches.map((br, idx) => {
                const target = br.targetNodeId ? project.nodes[br.targetNodeId] : null;
                return (
                  <div
                    key={br.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      border: '1px solid #2c2c2c',
                      background: '#0e0e0e',
                      padding: '10px 14px',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="mono" style={{ fontSize: 11, color: '#77a6d6', minWidth: 58 }}>
                        {idx === 0 ? 'IF' : br.condition ? 'ELSE IF' : 'ELSE'}
                      </span>
                      <span className="mono" style={{ fontSize: 13, color: '#eee' }}>
                        {formatConditionSummary(
                          br.condition,
                          project.variables,
                          br.allConditions,
                          br.conditionCombinator
                        )}
                      </span>
                      <span style={{ fontSize: 12, color: '#888' }}>({br.label})</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <ArrowRight size={14} style={{ color: '#666' }} />
                      {target ? (
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ fontSize: 12 }}
                          onClick={() => onSelectNode(target.id)}
                        >
                          {target.label}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ fontSize: 12, color: '#888' }}
                          onClick={() =>
                            onAddChildFromNode(node.id, 'scene', { branchId: br.id })
                          }
                        >
                          + 新建目标场景
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            style={{
              position: 'relative',
              border: '1px solid #2b2b2b',
              background: '#000',
              overflow: 'hidden',
            }}
          >
            <StageCanvas
              mode="scene"
              sceneData={activeScene}
              project={project}
              resolvedText={resolvedDialogue}
              canvasRef={stageCanvasRef}
            />

            {/* Sprite drag / wheel-scale interaction layer */}
            <div
              ref={stageWrapRef}
              onPointerDown={onStagePointerDown}
              onPointerMove={onStagePointerMove}
              onPointerUp={onStagePointerUp}
              onPointerCancel={onStagePointerUp}
              onPointerLeave={() => !dragRef.current && setHoverSpriteId(null)}
              style={{
                position: 'absolute',
                inset: 0,
                cursor: dragRef.current
                  ? 'grabbing'
                  : hoverSpriteId
                  ? 'grab'
                  : 'default',
                touchAction: 'none',
              }}
            >
              {activeScene.sprites.map((s) => {
                if (!s.visible) return null;
                const isSel = s.id === selectedStageSprite;
                const isHover = s.id === hoverSpriteId;
                if (!isSel && !isHover) return null;
                const b = spriteBox(s);
                return (
                  <div
                    key={s.id}
                    style={{
                      position: 'absolute',
                      left: `${(b.x / 1280) * 100}%`,
                      top: `${(b.y / 720) * 100}%`,
                      width: `${(b.w / 1280) * 100}%`,
                      height: `${(b.h / 720) * 100}%`,
                      border: isSel ? '1px dashed #d6b66f' : '1px dashed rgba(255,255,255,0.35)',
                      pointerEvents: 'none',
                    }}
                  />
                );
              })}
            </div>

            {selStageSprite && (
              <div
                className="mono"
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'rgba(6,6,6,0.9)',
                  border: '1px solid #3c3c3c',
                  padding: '3px 6px',
                  fontSize: 11,
                  color: '#ccc',
                  zIndex: 5,
                }}
              >
                <span style={{ color: '#d6b66f', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selStageSprite.name}
                </span>
                <span>{selStageSprite.scale}%</span>
                <span style={{ color: '#777' }}>
                  ({selStageSprite.offsetX},{selStageSprite.offsetY})
                </span>
                {(['left', 'center', 'right'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    className={`zato-btn ${selStageSprite.quickPos === pos ? 'zato-btn-primary' : ''}`}
                    style={{ padding: '1px 6px', fontSize: 11 }}
                    onClick={() =>
                      patchSprite(selStageSprite.id, { quickPos: pos, offsetX: 0 }, true)
                    }
                  >
                    {pos === 'left' ? '左' : pos === 'center' ? '中' : '右'}
                  </button>
                ))}
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  onClick={() =>
                    patchSprite(selStageSprite.id, { scale: clamp(selStageSprite.scale - 10, 20, 250) }, true)
                  }
                >
                  −
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  onClick={() =>
                    patchSprite(selStageSprite.id, { scale: clamp(selStageSprite.scale + 10, 20, 250) }, true)
                  }
                >
                  +
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  title="镜像翻转"
                  onClick={() => patchSprite(selStageSprite.id, { flipX: !selStageSprite.flipX }, true)}
                >
                  ⇋
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  title="重置大小与位置"
                  onClick={() =>
                    patchSprite(selStageSprite.id, { scale: 100, offsetX: 0, offsetY: 0 }, true)
                  }
                >
                  重置
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '1px 6px', fontSize: 11 }}
                  onClick={() => setSelectedStageSprite(null)}
                >
                  ✕
                </button>
              </div>
            )}

            {activeBeat?.cueNote && (
              <div
                className="mono"
                style={{
                  position: 'absolute',
                  top: 10,
                  left: 12,
                  maxWidth: '72%',
                  background: 'rgba(6, 6, 6, 0.86)',
                  border: '1px solid #3c3c3c',
                  color: '#d6b66f',
                  padding: '3px 8px',
                  fontSize: 11,
                  pointerEvents: 'none',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeBeat.cueNote}
              </div>
            )}

            {/* Choice Overlay Preview inside Stage */}
            {previewChoices && node.choices.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: '32%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 8,
                  padding: '0 12%',
                  pointerEvents: 'none',
                }}
              >
                {node.choices.map((ch, idx) => (
                  <div
                    key={ch.id}
                    style={{
                      width: '100%',
                      maxWidth: 520,
                      background: 'rgba(6, 6, 6, 0.9)',
                      border: '1px solid #dcdcdc',
                      padding: '8px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 13,
                      color: '#f2f2f2',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
                    }}
                  >
                    <span>
                      <span className="mono" style={{ color: '#d6b66f', marginRight: 8 }}>
                        [0{idx + 1}]
                      </span>
                      {ch.text}
                    </span>
                    {ch.condition && (
                      <span className="mono" style={{ fontSize: 10, color: '#999' }}>
                        [{formatConditionSummary(ch.condition, project.variables)}]
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {node.type === 'ending' && node.endingCode && (
              <div
                className="mono"
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  background: 'rgba(10,10,10,0.88)',
                  border: '1px solid #cf6a6a',
                  color: '#f2b8b8',
                  padding: '3px 8px',
                  fontSize: 11,
                }}
              >
                {node.endingCode}
              </div>
            )}
          </div>
        )}

        {/* Action Bar below Stage */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 10,
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!isCondition && node.type !== 'ending' && (
              <>
                <button
                  type="button"
                  className="zato-btn"
                  onClick={() => onAddChildFromNode(node.id, 'scene', 'linear')}
                >
                  <Plus size={14} /> 延续下一幕
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  onClick={() =>
                    onAddChildFromNode(node.id, 'scene', 'new-choice')
                  }
                >
                  <GitBranch size={14} /> 新建分支选项
                </button>
                <button
                  type="button"
                  className="zato-btn"
                  title="从连接至此节点的上游场景复制背景、立绘与滤镜"
                  onClick={() => onSyncFromParent(node.id)}
                >
                  <RefreshCw size={13} /> 同步上游画面
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="zato-btn zato-btn-primary"
            onClick={() => onPlayFromNode(node.id)}
          >
            从当前节点试玩 <Play size={13} fill="currentColor" />
          </button>
        </div>

        {/* Multi-Beat Storyboard Strip */}
        {!isCondition && (
          <div
            style={{
              marginTop: 12,
              border: '1px solid #252525',
              background: '#090909',
              padding: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13, color: '#ddd' }}>
                  节点分镜台词序列
                </span>
                <span className="mono" style={{ fontSize: 11, color: '#d6b66f' }}>
                  {String(activeBeatIdx + 1).padStart(2, '0')} /{' '}
                  {String(totalBeats).padStart(2, '0')}
                </span>
                {activeBeat?.bgLabel && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10,
                      color: '#888',
                      border: '1px solid #262626',
                      padding: '1px 6px',
                      maxWidth: 220,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    BG: {activeBeat.bgLabel}
                  </span>
                )}
                <span
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: activeScene.sprites.length > 0 ? '#76b88e' : '#666',
                    border: '1px solid #262626',
                    padding: '1px 6px',
                    maxWidth: 240,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  立绘:{' '}
                  {activeScene.sprites.length > 0
                    ? activeScene.sprites
                        .map((s) => (s.silhouette ? `${s.name}[剪影]` : s.name))
                        .join(' + ')
                    : '无'}
                </span>
                <button
                  type="button"
                  className="mono"
                  title="切换当前分镜是否显示右下/左下角对话头像框"
                  onClick={() => {
                    const nextOn = !(
                      activeScene.avatarEnabled && Boolean(activeScene.avatarAssetId)
                    );
                    handleBeatAwareUpdate(node.id, (cur) => ({
                      ...cur,
                      sceneData: {
                        ...cur.sceneData,
                        avatarEnabled: nextOn,
                      },
                    }));
                  }}
                  style={{
                    fontSize: 10,
                    color:
                      activeScene.avatarEnabled && activeScene.avatarAssetId
                        ? '#76b88e'
                        : '#888',
                    border: '1px solid #262626',
                    background: '#0d0d0d',
                    padding: '1px 6px',
                    cursor: 'pointer',
                  }}
                >
                  头像:{' '}
                  {activeScene.avatarEnabled && activeScene.avatarAssetId
                    ? activeScene.avatarSilhouette
                      ? '剪影'
                      : '显示'
                    : '不加'}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {beats && beats.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="zato-btn"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                      disabled={activeBeatIdx <= 0}
                      onClick={() => setActiveBeatIdx((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft size={12} /> 上一句
                    </button>
                    <button
                      type="button"
                      className="zato-btn"
                      style={{ padding: '3px 7px', fontSize: 11 }}
                      disabled={activeBeatIdx >= beats.length - 1}
                      onClick={() =>
                        setActiveBeatIdx((i) => Math.min(beats.length - 1, i + 1))
                      }
                    >
                      下一句 <ChevronRight size={12} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="zato-btn"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={insertBeatAfter}
                >
                  <Plus size={12} /> 插入分镜
                </button>
                {beats && beats.length > 1 && (
                  <button
                    type="button"
                    className="zato-btn zato-btn-danger"
                    style={{ padding: '3px 7px', fontSize: 11 }}
                    onClick={deleteCurrentBeat}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            {beats && beats.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  maxHeight: 158,
                  overflowY: 'auto',
                }}
              >
                {beats.map((b, idx) => {
                  const isCur = idx === activeBeatIdx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveBeatIdx(idx)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '5px 8px',
                        textAlign: 'left',
                        border: isCur ? '1px solid #e5e5e5' : '1px solid #1d1d1d',
                        background: isCur ? '#161616' : '#060606',
                        fontSize: 12,
                      }}
                    >
                      <span
                        className="mono"
                        style={{
                          fontSize: 10,
                          color: isCur ? '#d6b66f' : '#666',
                          minWidth: 24,
                        }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {b.nameplateEnabled && b.speakerName && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 11,
                            color: b.speakerName === '？？？' ? '#d6b66f' : '#bbb',
                            flexShrink: 0,
                          }}
                        >
                          [{b.speakerName}]
                        </span>
                      )}
                      <span
                        style={{
                          flex: 1,
                          color: isCur ? '#f4f4f4' : '#9a9a9a',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {b.text}
                      </span>
                      {b.cueNote && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 10,
                            color: '#777',
                            maxWidth: 160,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {b.cueNote}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Branch Context Navigator Strip */}
        <div
          style={{
            marginTop: 12,
            border: '1px solid #252525',
            background: '#090909',
            padding: 12,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: 13, color: '#ddd' }}>
              分支上下游脉络
            </span>
            <span className="mono" style={{ fontSize: 11, color: '#6c6c6c' }}>
              点击卡片快速切换编辑
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1.2fr',
              gap: 10,
              alignItems: 'stretch',
            }}
          >
            {/* Incoming */}
            <div
              style={{
                border: '1px solid #1e1e1e',
                background: '#060606',
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="mono" style={{ fontSize: 10, color: '#6c6c6c' }}>
                上游来路 ({incomingNodes.length})
              </div>
              {incomingNodes.length === 0 ? (
                <div style={{ fontSize: 12, color: '#555', padding: '6px 0' }}>
                  {project.startNodeId === node.id ? '这是作品起点' : '暂无上游连线'}
                </div>
              ) : (
                incomingNodes.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    className="zato-btn"
                    style={{
                      justifyContent: 'space-between',
                      fontSize: 12,
                      padding: '5px 8px',
                    }}
                    onClick={() => onSelectNode(inc.id)}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ← {inc.label}
                    </span>
                    <span className="mono" style={{ fontSize: 10, color: '#777' }}>
                      {inc.type.toUpperCase()}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', color: '#555' }}>
              <ArrowRight size={16} />
            </div>

            {/* Outgoing */}
            <div
              style={{
                border: '1px solid #1e1e1e',
                background: '#060606',
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="mono" style={{ fontSize: 10, color: '#6c6c6c' }}>
                下游去向
              </div>
              {node.type === 'ending' ? (
                <div style={{ fontSize: 12, color: '#cf6a6a', padding: '6px 0' }}>
                  结局终点 ({node.endingCode || 'END'})
                </div>
              ) : node.type === 'condition' ? (
                node.conditionBranches.map((b) => {
                  const target = b.targetNodeId ? project.nodes[b.targetNodeId] : null;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className="zato-btn"
                      style={{ justifyContent: 'space-between', fontSize: 12, padding: '5px 8px' }}
                      onClick={() =>
                        target
                          ? onSelectNode(target.id)
                          : onAddChildFromNode(node.id, 'scene', { branchId: b.id })
                      }
                    >
                      <span style={{ color: '#77a6d6' }}>{b.label}</span>
                      <span style={{ color: target ? '#eee' : '#666' }}>
                        {target ? `→ ${target.label}` : '+ 新建'}
                      </span>
                    </button>
                  );
                })
              ) : node.choices.length > 0 ? (
                node.choices.map((ch, idx) => {
                  const target = ch.targetNodeId ? project.nodes[ch.targetNodeId] : null;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      className="zato-btn"
                      style={{ justifyContent: 'space-between', fontSize: 12, padding: '5px 8px' }}
                      onClick={() =>
                        target
                          ? onSelectNode(target.id)
                          : onAddChildFromNode(node.id, 'scene', { choiceId: ch.id })
                      }
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: '55%',
                        }}
                      >
                        [{idx + 1}] {ch.text}
                      </span>
                      <span style={{ color: target ? '#eee' : '#666' }}>
                        {target ? `→ ${target.label}` : '+ 新建'}
                      </span>
                    </button>
                  );
                })
              ) : node.nextNodeId && project.nodes[node.nextNodeId] ? (
                <button
                  type="button"
                  className="zato-btn"
                  style={{ justifyContent: 'space-between', fontSize: 12, padding: '5px 8px' }}
                  onClick={() => onSelectNode(node.nextNodeId!)}
                >
                  <span>下一幕 → {project.nodes[node.nextNodeId].label}</span>
                  <span className="mono" style={{ fontSize: 10, color: '#777' }}>
                    {project.nodes[node.nextNodeId].type.toUpperCase()}
                  </span>
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() => onAddChildFromNode(node.id, 'scene', 'linear')}
                  >
                    + 新建下一幕
                  </button>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() =>
                      onUpdateNode(node.id, (cur) => ({
                        ...cur,
                        choices: [
                          {
                            id: uid('ch'),
                            text: '选项 1',
                            targetNodeId: null,
                            condition: null,
                            hideWhenLocked: false,
                            lockedHint: '',
                            effects: [],
                          },
                        ],
                      }))
                    }
                  >
                    + 设为分支点
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Settings Panel */}
      <aside className="studio-inspector">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 14px',
            borderBottom: '1px solid #252525',
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 500 }}>
            {isCondition ? '条件设置' : '场景设置'}
          </span>
          <button
            type="button"
            style={{ fontSize: 12, color: '#999' }}
            onClick={onOpenAssetManager}
          >
            管理本地素材 ↗
          </button>
        </div>

        {!isCondition && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              borderBottom: '1px solid #252525',
              background: '#090909',
            }}
          >
            {(
              [
                { id: 'content', label: '内容与分支' },
                { id: 'assets', label: '素材' },
                { id: 'style', label: '样式' },
              ] as const
            ).map((t) => {
              const active = rightTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  style={{
                    padding: '9px 0',
                    fontSize: 13,
                    background: active ? '#151515' : 'transparent',
                    color: active ? '#ffffff' : '#808080',
                    borderBottom: active ? '2px solid #f0f0f0' : '2px solid transparent',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          {isCondition ? (
            <ConditionNodeInspector
              project={project}
              node={node}
              onUpdateNode={onUpdateNode}
              onAddChildFromNode={(pid, ct, mode) => onAddChildFromNode(pid, ct, mode)}
              onSelectNode={onSelectNode}
            />
          ) : rightTab === 'content' ? (
            <ContentBranchTab
              project={project}
              node={effectiveNode}
              onUpdateNode={handleBeatAwareUpdate}
              onAddChildFromNode={onAddChildFromNode}
              onSelectNode={onSelectNode}
            />
          ) : rightTab === 'assets' ? (
            <AssetsTab
              project={project}
              node={effectiveNode}
              onUpdateNode={handleBeatAwareUpdate}
              onAddLocalAsset={onAddLocalAsset}
              onDeleteLocalAsset={onDeleteLocalAsset}
              onSyncFromParent={() => onSyncFromParent(node.id)}
              onPropagateBackgroundForward={
                beats && beats.length > 1 ? propagateBackgroundForward : undefined
              }
              onPropagateSpritesForward={
                beats && beats.length > 1 ? propagateSpritesForward : undefined
              }
              onPropagateSpritesChapterForward={
                onUpdateNodes ? propagateSpritesChapterForward : undefined
              }
              onPropagateAvatarForward={
                beats && beats.length > 1 ? propagateAvatarForward : undefined
              }
              onDisableAllAvatars={disableAllAvatarsInNode}
            />
          ) : (
            <StyleTab node={effectiveNode} onUpdateNode={handleBeatAwareUpdate} />
          )}
        </div>
      </aside>
    </div>
  );
};
