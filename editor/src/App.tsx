import React, { useEffect, useRef, useState } from 'react';
import { AssetManagerModal } from './components/AssetManagerModal';
import { BranchGraphView } from './components/BranchGraphView';
import { ChapterTitleView } from './components/ChapterTitleView';
import { ExportModal } from './components/ExportModal';
import { HeaderBar } from './components/HeaderBar';
import { LeftRail } from './components/LeftRail';
import { PlaytestModal } from './components/PlaytestModal';
import { SceneEditorView } from './components/SceneEditorView';
import { TutorialModal } from './components/TutorialModal';
import { VariablesModal } from './components/VariablesModal';
import { ZoomPreviewModal } from './components/ZoomPreviewModal';
import { useProjectStore } from './store/useProjectStore';
import { NodeType, WorkspaceMode } from './types/story';

export const App: React.FC = () => {
  const store = useProjectStore();
  const [mode, setMode] = useState<WorkspaceMode>('graph');
  const [playtestStartNodeId, setPlaytestStartNodeId] = useState<string | null>(
    null
  );
  const [showVariables, setShowVariables] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showAssetManager, setShowAssetManager] = useState(false);
  const [showZoomPreview, setShowZoomPreview] = useState(false);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  const openNodeEditor = (nodeId: string) => {
    const node = store.project.nodes[nodeId];
    if (!node) return;
    store.setSelectedNodeId(nodeId);
    if (node.type === 'title') setMode('title');
    else setMode('scene');
  };

  const handleModeSwitch = (nextMode: WorkspaceMode) => {
    const cur = store.selectedNode;
    if (nextMode === 'title') {
      if (!cur || cur.type !== 'title') {
        const firstTitle = Object.values(store.project.nodes).find(
          (n) => n.type === 'title'
        );
        if (firstTitle) store.setSelectedNodeId(firstTitle.id);
        else store.addNode('title', 160, 180, '新章节标题');
      }
    } else if (nextMode === 'scene') {
      if (!cur || cur.type === 'title') {
        const firstScene = Object.values(store.project.nodes).find(
          (n) => n.type !== 'title'
        );
        if (firstScene) store.setSelectedNodeId(firstScene.id);
        else store.addNode('scene', 320, 220, '新场景');
      }
    }
    setMode(nextMode);
  };

  const handleQuickCreateNode = (type: NodeType) => {
    const count = Object.keys(store.project.nodes).length;
    const id = store.addNode(type, 160 + (count % 4) * 90, 140 + (count % 3) * 90);
    if (type === 'title') setMode('title');
    else if (mode === 'title') setMode('scene');
    store.setSelectedNodeId(id);
  };

  const activeNode = store.selectedNode;

  return (
    <div className="studio-root">
      <HeaderBar
        projectTitle={store.project.title}
        onChangeTitle={store.updateProjectTitle}
        saveStatus={store.saveStatus}
        lastSavedAt={store.lastSavedAt}
        saveError={store.saveError}
        onSaveNow={store.saveNow}
        mode={mode}
        onChangeMode={handleModeSwitch}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
        variableCount={store.project.variables.length}
        onOpenVariables={() => setShowVariables(true)}
        onOpenPlaytest={() => setPlaytestStartNodeId(store.project.startNodeId)}
        onOpenTutorial={() => setShowTutorial(true)}
        onOpenExport={() => setShowExport(true)}
      />

      <div className="studio-body">
        <LeftRail
          project={store.project}
          mode={mode}
          selectedNodeId={store.selectedNodeId}
          onChangeMode={handleModeSwitch}
          onSelectNodeAndEdit={(nodeId) => {
            if (mode === 'graph') {
              store.setSelectedNodeId(nodeId);
            } else {
              openNodeEditor(nodeId);
            }
          }}
          onQuickCreateNode={handleQuickCreateNode}
        />

        <main className="studio-main">
          {mode === 'graph' && (
            <BranchGraphView
              project={store.project}
              selectedNodeId={store.selectedNodeId}
              onSelectNode={store.setSelectedNodeId}
              onOpenNodeEditor={openNodeEditor}
              onAddNode={(t, x, y) => store.addNode(t, x, y)}
              onAddChildFromNode={(pid, ct, m) => store.addChildFromNode(pid, ct, m)}
              onDeleteNode={store.deleteNode}
              onDuplicateNode={store.duplicateNode}
              onSetStartNode={store.setStartNode}
              onBeginDrag={store.beginNodeDrag}
              onMoveNode={store.moveNodeLive}
              onEndDrag={store.endNodeDrag}
              onConnectPort={store.connectPort}
              onAutoLayout={store.autoLayoutGraph}
              onPlayFromNode={(id) => setPlaytestStartNodeId(id)}
            />
          )}

          {mode === 'scene' && activeNode && (
            <SceneEditorView
              project={store.project}
              node={activeNode}
              onUpdateNode={store.updateNode}
              onUpdateNodes={store.updateNodes}
              onSelectNode={(id) => openNodeEditor(id)}
              onAddChildFromNode={(pid, ct, m) => {
                const newId = store.addChildFromNode(pid, ct, m);
                if (newId) openNodeEditor(newId);
              }}
              onAddLocalAsset={store.addLocalAsset}
              onDeleteLocalAsset={store.deleteLocalAsset}
              onSyncFromParent={store.syncVisualFromParent}
              onOpenZoomPreview={() => setShowZoomPreview(true)}
              onOpenAssetManager={() => setShowAssetManager(true)}
              onPlayFromNode={(id) => setPlaytestStartNodeId(id)}
              stageCanvasRef={stageCanvasRef}
            />
          )}

          {mode === 'title' && activeNode && (
            <ChapterTitleView
              project={store.project}
              node={activeNode}
              onUpdateNode={store.updateNode}
              onSelectNode={(id) => openNodeEditor(id)}
              onAddChildFromNode={(pid, ct, m) => {
                const newId = store.addChildFromNode(pid, ct, m);
                if (newId) openNodeEditor(newId);
              }}
              onOpenZoomPreview={() => setShowZoomPreview(true)}
              onOpenAssetManager={() => setShowAssetManager(true)}
              onPlayFromNode={(id) => setPlaytestStartNodeId(id)}
              stageCanvasRef={stageCanvasRef}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {playtestStartNodeId !== null && (
        <PlaytestModal
          project={store.project}
          initialNodeId={playtestStartNodeId}
          onClose={() => setPlaytestStartNodeId(null)}
          onJumpToEdit={(id) => {
            setPlaytestStartNodeId(null);
            openNodeEditor(id);
          }}
        />
      )}

      {showVariables && (
        <VariablesModal
          variables={store.project.variables}
          onAdd={store.addVariable}
          onUpdate={store.updateVariable}
          onDelete={store.deleteVariable}
          onClose={() => setShowVariables(false)}
        />
      )}

      {showExport && (
        <ExportModal
          project={store.project}
          currentNode={activeNode}
          onImportProject={store.replaceProject}
          onResetToSample={store.resetToSample}
          onResetToImported={store.resetToImported}
          onApplyOriginalLook={store.applyOriginalLookToAll}
          onClose={() => setShowExport(false)}
        />
      )}

      {showAssetManager && (
        <AssetManagerModal
          project={store.project}
          onDeleteLocalAsset={store.deleteLocalAsset}
          onClose={() => setShowAssetManager(false)}
        />
      )}

      {showTutorial && (
        <TutorialModal
          onLoadSample={store.resetToImported}
          onClose={() => setShowTutorial(false)}
        />
      )}

      {showZoomPreview && activeNode && (
        <ZoomPreviewModal
          project={store.project}
          node={activeNode}
          onClose={() => setShowZoomPreview(false)}
        />
      )}
    </div>
  );
};

export default App;
