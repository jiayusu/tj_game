import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cloneSceneData,
  createImportedStoryProject,
  createSampleProject,
  createStoryNode,
  NEUTRAL_STYLE,
  normalizeProject,
  uid,
} from '../data/sampleProject';
import { computeAutoLayout } from '../engine/autoLayout';
import { deleteAssetFile } from '../engine/assetStore';
import {
  LocalAsset,
  NodeType,
  StoryNode,
  StoryProject,
  StoryVariable,
  VariableType,
} from '../types/story';

const STORAGE_KEY = 'zato_branch_studio_project_v1';
const PROJECT_VERSION = 7;
const MAX_HISTORY = 50;
/** Debounce window for disk writes. Short enough to survive a fast refresh. */
const SAVE_DEBOUNCE_MS = 400;

export type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';

export type PortRef =
  | { kind: 'next' }
  | { kind: 'choice'; choiceId: string }
  | { kind: 'condition'; branchId: string };

function isValidProject(p: unknown): p is StoryProject {
  const proj = p as StoryProject | null;
  return (
    !!proj &&
    typeof proj === 'object' &&
    !!proj.nodes &&
    typeof proj.nodes === 'object' &&
    Object.keys(proj.nodes).length > 0 &&
    typeof proj.startNodeId === 'string' &&
    proj.startNodeId.length > 0 &&
    (proj.version ?? 0) >= PROJECT_VERSION
  );
}

function loadLocalProject(): StoryProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidProject(parsed)) return null;
    return normalizeProject(parsed);
  } catch {
    return null;
  }
}

let initialCache: { project: StoryProject; fromStorage: boolean } | null = null;
function getInitial(): { project: StoryProject; fromStorage: boolean } {
  if (!initialCache) {
    const stored = loadLocalProject();
    initialCache = stored
      ? { project: stored, fromStorage: true }
      : { project: createImportedStoryProject(), fromStorage: false };
  }
  return initialCache;
}

export function useProjectStore() {
  const [project, setProject] = useState<StoryProject>(() => getInitial().project);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => {
    const init = getInitial().project;
    return init.startNodeId && init.nodes[init.startNodeId]
      ? init.startNodeId
      : Object.keys(init.nodes)[0] ?? '';
  });
  const [undoStack, setUndoStack] = useState<StoryProject[]>([]);
  const [redoStack, setRedoStack] = useState<StoryProject[]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const dragSnapshotRef = useRef<StoryProject | null>(null);

  /** Serialized snapshot of the newest project state (used for unload flush + retry). */
  const latestJsonRef = useRef<string>('');
  const lastWrittenJsonRef = useRef<string>('');
  const retryTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);
  /** updatedAt of the copy we last read from / wrote to disk (null = unknown). */
  const diskStampRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  /** Becomes true once the initial disk read has been resolved (success or failure). */
  const [booted, setBooted] = useState(false);

  // ---------------------------------------------------------------------------
  // Startup: reconcile localStorage with the on-disk save (saves/project.json)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    const initial = getInitial();

    fetch('/api/project', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((disk: StoryProject | null) => {
        if (cancelled) return;
        if (isValidProject(disk)) {
          const diskTime = disk.updatedAt ?? 0;
          diskStampRef.current = diskTime;
          const localTime = initial.project.updatedAt ?? 0;
          // Adopt the disk copy when this browser has no local save yet, or when
          // the file on disk is genuinely newer. An older file must never
          // silently overwrite edits that only exist locally.
          const adoptFromDisk = !initial.fromStorage || diskTime > localTime;
          if (adoptFromDisk) {
            const normalized = normalizeProject(disk);
            setProject(normalized);
            setSelectedNodeId((cur) =>
              normalized.nodes[cur]
                ? cur
                : normalized.nodes[normalized.startNodeId]
                ? normalized.startNodeId
                : Object.keys(normalized.nodes)[0] ?? ''
            );
            setUndoStack([]);
            setRedoStack([]);
            setLastSavedAt(diskTime);
          }
        }
      })
      .catch(() => {
        // No dev/preview API (static hosting) -> localStorage only.
      })
      .finally(() => {
        if (cancelled) return;
        setBooted(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const writeToDisk = useCallback(
    async (json: string, projectUpdatedAt: number): Promise<'ok' | 'error' | 'conflict'> => {
      // Conflict guard: never clobber a save that another window wrote after the
      // copy this tab is holding. This is what silently ate edits before.
      if (diskStampRef.current !== null) {
        try {
          const meta = await fetch('/api/project/meta', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          if (
            meta &&
            meta.exists &&
            typeof meta.updatedAt === 'number' &&
            meta.updatedAt !== diskStampRef.current &&
            meta.updatedAt > projectUpdatedAt
          ) {
            if (mountedRef.current) {
              setSaveStatus('conflict');
              setSaveError('磁盘存档已被其他窗口或标签页更新，请重新加载');
            }
            return 'conflict';
          }
        } catch {
          // metadata probe unavailable -> fall through and just save
        }
      }

      try {
        const res = await fetch('/api/project', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: json,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json().catch(() => null);
        if (payload && payload.ok === false) {
          throw new Error(String(payload.error || '写入失败'));
        }
        diskStampRef.current = projectUpdatedAt;
        lastWrittenJsonRef.current = json;
        retryCountRef.current = 0;
        if (mountedRef.current) {
          setSaveStatus('saved');
          setSaveError(null);
          setLastSavedAt(Date.now());
        }
        return 'ok';
      } catch (err) {
        if (mountedRef.current) {
          setSaveStatus('error');
          setSaveError(err instanceof Error ? err.message : String(err));
        }
        return 'error';
      }
    },
    []
  );

  /** Debounced auto-save: localStorage every change, disk write shortly after. */
  useEffect(() => {
    if (!booted) return;
    setSaveStatus('saving');
    const json = JSON.stringify(project);
    latestJsonRef.current = json;

    try {
      localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // Quota exceeded — the disk save below is the real safety net.
    }

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      if (json === lastWrittenJsonRef.current) {
        setSaveStatus('saved');
        return;
      }
      void writeToDisk(json, project.updatedAt).then((result) => {
        if (result === 'ok' || result === 'conflict') return;
        // Retry with backoff, but keep the UI honest in the meantime.
        if (retryCountRef.current >= 5) return;
        retryCountRef.current += 1;
        const delay = 1500 * retryCountRef.current;
        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = window.setTimeout(() => {
          const pending = latestJsonRef.current;
          if (pending && pending !== lastWrittenJsonRef.current) {
            void writeToDisk(pending, project.updatedAt);
          }
        }, delay);
      });
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [project, booted, writeToDisk]);

  // Flush the newest state when the tab is hidden / closed so a quick refresh or
  // reboot cannot lose the last edits.
  useEffect(() => {
    mountedRef.current = true;
    const flush = () => {
      const json = latestJsonRef.current;
      if (!json || json === lastWrittenJsonRef.current) return;
      try {
        localStorage.setItem(STORAGE_KEY, json);
      } catch {
        // ignore
      }
      if (navigator.sendBeacon) {
        navigator.sendBeacon(
          '/api/project',
          new Blob([json], { type: 'application/json' })
        );
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  /** Manual "save now" (also used by the header status pill). */
  const saveNow = useCallback(async () => {
    const json = JSON.stringify(project);
    latestJsonRef.current = json;
    try {
      localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // ignore
    }
    setSaveStatus('saving');
    await writeToDisk(json, project.updatedAt);
  }, [project, writeToDisk]);

  const commit = useCallback(
    (updater: (prev: StoryProject) => StoryProject, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), prev]);
          setRedoStack([]);
        }
        return { ...next, updatedAt: Date.now() };
      });
    },
    []
  );

  const undo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setProject((cur) => {
        setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), cur]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setProject((cur) => {
        setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cur]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const updateProjectTitle = useCallback(
    (title: string) => {
      commit((prev) => ({ ...prev, title }));
    },
    [commit]
  );

  const setStartNode = useCallback(
    (nodeId: string) => {
      commit((prev) => ({ ...prev, startNodeId: nodeId }));
    },
    [commit]
  );

  const updateNode = useCallback(
    (nodeId: string, updater: (node: StoryNode) => StoryNode, recordHistory = true) => {
      commit((prev) => {
        const existing = prev.nodes[nodeId];
        if (!existing) return prev;
        const updated = updater(existing);
        return {
          ...prev,
          nodes: { ...prev.nodes, [nodeId]: updated },
        };
      }, recordHistory);
    },
    [commit]
  );

  /** 一次提交更新多个节点，撤销时只回退一步。 */
  const updateNodes = useCallback(
    (
      updates: { nodeId: string; updater: (node: StoryNode) => StoryNode }[],
      recordHistory = true
    ) => {
      commit((prev) => {
        const nodes = { ...prev.nodes };
        let changed = false;
        for (const { nodeId, updater } of updates) {
          const existing = nodes[nodeId];
          if (!existing) continue;
          const updated = updater(existing);
          if (updated !== existing) {
            nodes[nodeId] = updated;
            changed = true;
          }
        }
        return changed ? { ...prev, nodes } : prev;
      }, recordHistory);
    },
    [commit]
  );

  const beginNodeDrag = useCallback(() => {
    dragSnapshotRef.current = project;
  }, [project]);

  const moveNodeLive = useCallback((nodeId: string, x: number, y: number) => {
    setProject((prev) => {
      const node = prev.nodes[nodeId];
      if (!node) return prev;
      return {
        ...prev,
        nodes: {
          ...prev.nodes,
          [nodeId]: { ...node, x: Math.round(x), y: Math.round(y) },
        },
      };
    });
  }, []);

  const endNodeDrag = useCallback(() => {
    const snap = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    if (!snap) return;
    setProject((cur) => {
      const moved = Object.keys(cur.nodes).some(
        (id) =>
          snap.nodes[id] &&
          (snap.nodes[id].x !== cur.nodes[id].x || snap.nodes[id].y !== cur.nodes[id].y)
      );
      if (moved) {
        setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), snap]);
        setRedoStack([]);
        return { ...cur, updatedAt: Date.now() };
      }
      return cur;
    });
  }, []);

  const addNode = useCallback(
    (type: NodeType, x = 320, y = 240, customLabel?: string): string => {
      const count = Object.keys(project.nodes).length + 1;
      const defaultLabels: Record<NodeType, string> = {
        title: `章节 ${count}`,
        scene: `场景 ${count}`,
        condition: `条件分支 ${count}`,
        ending: `结局 ${count}`,
      };
      const node = createStoryNode(type, x, y, customLabel ?? defaultLabels[type]);
      commit((prev) => ({
        ...prev,
        nodes: { ...prev.nodes, [node.id]: node },
      }));
      setSelectedNodeId(node.id);
      return node.id;
    },
    [commit, project.nodes]
  );

  /**
   * Creates a child node connected from parentNodeId (either linear next, a new choice, or a specific port)
   * and inherits parent's stage visuals when parent is a scene/ending.
   */
  const addChildFromNode = useCallback(
    (
      parentId: string,
      childType: NodeType,
      mode: 'linear' | 'new-choice' | { choiceId: string } | { branchId: string }
    ): string | null => {
      const parent = project.nodes[parentId];
      if (!parent) return null;

      const count = Object.keys(project.nodes).length + 1;
      const defaultLabels: Record<NodeType, string> = {
        title: `章节 ${count}`,
        scene: `场景 ${count}`,
        condition: `条件分支 ${count}`,
        ending: `结局 ${count}`,
      };

      const inheritScene =
        parent.type === 'scene' || parent.type === 'ending'
          ? cloneSceneData(parent.sceneData)
          : undefined;

      const offsetIndex =
        parent.choices.length + parent.conditionBranches.length + (parent.nextNodeId ? 1 : 0);
      const childX = parent.x + 340;
      const childY = parent.y + (offsetIndex % 3 - 0.5) * 160;

      const child = createStoryNode(
        childType,
        childX,
        childY,
        defaultLabels[childType],
        inheritScene
      );
      if (inheritScene && childType === 'scene') {
        child.sceneData.dialogueText = '在这里续写下一段对话内容…';
      }

      commit((prev) => {
        const curParent = prev.nodes[parentId];
        if (!curParent) return prev;
        let updatedParent: StoryNode = { ...curParent };

        if (mode === 'linear') {
          updatedParent = { ...updatedParent, nextNodeId: child.id, choices: [] };
        } else if (mode === 'new-choice') {
          updatedParent = {
            ...updatedParent,
            nextNodeId: null,
            choices: [
              ...updatedParent.choices,
              {
                id: uid('ch'),
                text: `选项 ${updatedParent.choices.length + 1}`,
                targetNodeId: child.id,
                condition: null,
                hideWhenLocked: false,
                lockedHint: '',
                effects: [],
              },
            ],
          };
        } else if ('choiceId' in mode) {
          updatedParent = {
            ...updatedParent,
            choices: updatedParent.choices.map((c) =>
              c.id === mode.choiceId ? { ...c, targetNodeId: child.id } : c
            ),
          };
        } else if ('branchId' in mode) {
          updatedParent = {
            ...updatedParent,
            conditionBranches: updatedParent.conditionBranches.map((b) =>
              b.id === mode.branchId ? { ...b, targetNodeId: child.id } : b
            ),
          };
        }

        return {
          ...prev,
          nodes: {
            ...prev.nodes,
            [parentId]: updatedParent,
            [child.id]: child,
          },
        };
      });

      setSelectedNodeId(child.id);
      return child.id;
    },
    [commit, project.nodes]
  );

  const duplicateNode = useCallback(
    (nodeId: string) => {
      const source = project.nodes[nodeId];
      if (!source) return;
      const clone = JSON.parse(JSON.stringify(source)) as StoryNode;
      clone.id = uid('node');
      clone.label = `${source.label} 副本`;
      clone.x = source.x + 45;
      clone.y = source.y + 45;
      clone.choices = clone.choices.map((c) => ({ ...c, id: uid('ch') }));
      clone.conditionBranches = clone.conditionBranches.map((b) => ({
        ...b,
        id: uid('cond'),
      }));
      commit((prev) => ({
        ...prev,
        nodes: { ...prev.nodes, [clone.id]: clone },
      }));
      setSelectedNodeId(clone.id);
    },
    [commit, project.nodes]
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      const ids = Object.keys(project.nodes);
      if (ids.length <= 1) return; // keep at least 1 node
      commit((prev) => {
        const nextNodes: Record<string, StoryNode> = {};
        for (const [id, n] of Object.entries(prev.nodes)) {
          if (id === nodeId) continue;
          nextNodes[id] = {
            ...n,
            nextNodeId: n.nextNodeId === nodeId ? null : n.nextNodeId,
            choices: n.choices.map((c) =>
              c.targetNodeId === nodeId ? { ...c, targetNodeId: null } : c
            ),
            conditionBranches: n.conditionBranches.map((b) =>
              b.targetNodeId === nodeId ? { ...b, targetNodeId: null } : b
            ),
          };
        }
        const remainingIds = Object.keys(nextNodes);
        const nextStart =
          prev.startNodeId === nodeId ? remainingIds[0] ?? '' : prev.startNodeId;
        return {
          ...prev,
          startNodeId: nextStart,
          nodes: nextNodes,
        };
      });
      setSelectedNodeId((cur) => {
        if (cur !== nodeId) return cur;
        const nextId = Object.keys(project.nodes).find((id) => id !== nodeId);
        return nextId ?? '';
      });
    },
    [commit, project.nodes]
  );

  const connectPort = useCallback(
    (sourceNodeId: string, port: PortRef, targetNodeId: string | null) => {
      if (sourceNodeId === targetNodeId) return; // avoid trivial self loop via drag
      updateNode(sourceNodeId, (node) => {
        if (port.kind === 'next') {
          return { ...node, nextNodeId: targetNodeId };
        }
        if (port.kind === 'choice') {
          return {
            ...node,
            choices: node.choices.map((c) =>
              c.id === port.choiceId ? { ...c, targetNodeId } : c
            ),
          };
        }
        return {
          ...node,
          conditionBranches: node.conditionBranches.map((b) =>
            b.id === port.branchId ? { ...b, targetNodeId } : b
          ),
        };
      });
    },
    [updateNode]
  );

  const syncVisualFromParent = useCallback(
    (nodeId: string) => {
      // Find first incoming parent node that has sceneData
      const parent = Object.values(project.nodes).find(
        (n) =>
          (n.type === 'scene' || n.type === 'ending') &&
          (n.nextNodeId === nodeId ||
            n.choices.some((c) => c.targetNodeId === nodeId) ||
            n.conditionBranches.some((b) => b.targetNodeId === nodeId))
      );
      if (!parent) return false;
      updateNode(nodeId, (cur) => ({
        ...cur,
        sceneData: {
          ...cloneSceneData(parent.sceneData),
          dialogueText: cur.sceneData.dialogueText,
          speakerName: cur.sceneData.speakerName,
          nameplateEnabled: cur.sceneData.nameplateEnabled,
        },
      }));
      return true;
    },
    [project.nodes, updateNode]
  );

  const autoLayoutGraph = useCallback(() => {
    commit((prev) => {
      const pos = computeAutoLayout(prev);
      const nextNodes: Record<string, StoryNode> = {};
      for (const [id, node] of Object.entries(prev.nodes)) {
        const p = pos[id];
        nextNodes[id] = p ? { ...node, x: p.x, y: p.y } : node;
      }
      return { ...prev, nodes: nextNodes };
    });
  }, [commit]);

  // Variables CRUD
  const addVariable = useCallback(
    (name: string, label: string, type: VariableType) => {
      const initialValue = type === 'number' ? 0 : type === 'boolean' ? false : '';
      const v: StoryVariable = {
        id: uid('var'),
        name: name.trim() || `flag_${project.variables.length + 1}`,
        label: label.trim() || name.trim() || '新变量',
        type,
        initialValue,
      };
      commit((prev) => ({ ...prev, variables: [...prev.variables, v] }));
      return v.id;
    },
    [commit, project.variables.length]
  );

  const updateVariable = useCallback(
    (varId: string, patch: Partial<StoryVariable>) => {
      commit((prev) => ({
        ...prev,
        variables: prev.variables.map((v) =>
          v.id === varId ? { ...v, ...patch } : v
        ),
      }));
    },
    [commit]
  );

  const deleteVariable = useCallback(
    (varId: string) => {
      commit((prev) => ({
        ...prev,
        variables: prev.variables.filter((v) => v.id !== varId),
      }));
    },
    [commit]
  );

  // Local Assets CRUD
  const addLocalAsset = useCallback(
    (asset: Omit<LocalAsset, 'id' | 'createdAt'>): string => {
      const id = `local:${uid('ast')}`;
      const record: LocalAsset = {
        ...asset,
        id,
        createdAt: Date.now(),
      };
      commit(
        (prev) => ({
          ...prev,
          localAssets: { ...prev.localAssets, [id]: record },
        }),
        false
      );
      return id;
    },
    [commit]
  );

  const deleteLocalAsset = useCallback(
    (assetId: string) => {
      // Remove the backing file first (best effort), then the record and every
      // reference to it, so no node keeps pointing at a deleted image.
      deleteAssetFile(project.localAssets[assetId]);
      commit((prev) => {
        const nextAssets = { ...prev.localAssets };
        delete nextAssets[assetId];

        const nodes: Record<string, StoryNode> = {};
        for (const [id, node] of Object.entries(prev.nodes)) {
          const scene = node.sceneData;
          let changed = false;
          const nextScene: typeof scene = { ...scene };

          if (scene.bgAssetId === assetId) {
            nextScene.bgAssetId = '';
            changed = true;
          }
          if (scene.avatarAssetId === assetId) {
            nextScene.avatarAssetId = '';
            changed = true;
          }
          if (scene.sprites.some((sp) => sp.assetId === assetId)) {
            nextScene.sprites = scene.sprites.filter((sp) => sp.assetId !== assetId);
            changed = true;
          }
          if (
            scene.beats?.some(
              (b) =>
                b.bgAssetId === assetId ||
                b.spriteAssetId === assetId ||
                b.avatarAssetId === assetId ||
                b.sprites?.some((sp) => sp.assetId === assetId)
            )
          ) {
            nextScene.beats = scene.beats.map((b) => {
              const nextBeat = { ...b };
              if (b.bgAssetId === assetId) delete nextBeat.bgAssetId;
              if (b.spriteAssetId === assetId) nextBeat.spriteAssetId = null;
              if (b.avatarAssetId === assetId) nextBeat.avatarAssetId = null;
              if (b.sprites) {
                nextBeat.sprites = b.sprites.filter((sp) => sp.assetId !== assetId);
              }
              return nextBeat;
            });
            changed = true;
          }

          nodes[id] = changed ? { ...node, sceneData: nextScene } : node;
        }

        return { ...prev, localAssets: nextAssets, nodes };
      });
    },
    [commit, project.localAssets]
  );

  const replaceProject = useCallback((nextProject: StoryProject) => {
    setUndoStack([]);
    setRedoStack([]);
    setProject(nextProject);
    const firstId =
      nextProject.startNodeId && nextProject.nodes[nextProject.startNodeId]
        ? nextProject.startNodeId
        : Object.keys(nextProject.nodes)[0] ?? '';
    setSelectedNodeId(firstId);
  }, []);

  const resetToSample = useCallback(() => {
    replaceProject(createSampleProject());
  }, [replaceProject]);

  const resetToImported = useCallback(() => {
    replaceProject(createImportedStoryProject());
  }, [replaceProject]);

  /**
   * Project-wide "原图" pass: clears the colour LUT / posterize / halftone /
   * vignette on every scene (framing + camera stay untouched). Undoable.
   */
  const applyOriginalLookToAll = useCallback(() => {
    commit((prev) => {
      const nodes: Record<string, StoryNode> = {};
      for (const [id, node] of Object.entries(prev.nodes)) {
        const scene = node.sceneData;
        nodes[id] = {
          ...node,
          sceneData: {
            ...scene,
            style: {
              ...scene.style,
              colorPresetId: NEUTRAL_STYLE.colorPresetId,
              exposure: NEUTRAL_STYLE.exposure,
              contrast: NEUTRAL_STYLE.contrast,
              levels: NEUTRAL_STYLE.levels,
              halftone: NEUTRAL_STYLE.halftone,
              vignette: NEUTRAL_STYLE.vignette,
              blur: NEUTRAL_STYLE.blur,
            },
            beats: scene.beats?.map((b) =>
              b.colorPresetId && b.colorPresetId !== NEUTRAL_STYLE.colorPresetId
                ? { ...b, colorPresetId: NEUTRAL_STYLE.colorPresetId }
                : b
            ),
          },
        };
      }
      return { ...prev, nodes };
    });
  }, [commit]);

  return {
    project,
    selectedNodeId,
    setSelectedNodeId,
    selectedNode: project.nodes[selectedNodeId] ?? null,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    saveStatus,
    lastSavedAt,
    saveError,
    saveNow,
    undo,
    redo,
    updateProjectTitle,
    setStartNode,
    updateNode,
    updateNodes,
    beginNodeDrag,
    moveNodeLive,
    endNodeDrag,
    addNode,
    addChildFromNode,
    duplicateNode,
    deleteNode,
    connectPort,
    syncVisualFromParent,
    autoLayoutGraph,
    addVariable,
    updateVariable,
    deleteVariable,
    addLocalAsset,
    deleteLocalAsset,
    replaceProject,
    resetToSample,
    resetToImported,
    applyOriginalLookToAll,
  };
}
