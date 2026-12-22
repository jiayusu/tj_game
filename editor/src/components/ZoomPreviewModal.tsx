import React from 'react';
import { X } from 'lucide-react';
import { resolveBeatScene } from '../engine/beatUtils';
import { buildInitialVarMap, interpolateText } from '../engine/expressionEval';
import { StoryNode, StoryProject } from '../types/story';
import { StageCanvas } from './StageCanvas';

interface ZoomPreviewModalProps {
  project: StoryProject;
  node: StoryNode;
  onClose: () => void;
}

export const ZoomPreviewModal: React.FC<ZoomPreviewModalProps> = ({
  project,
  node,
  onClose,
}) => {
  const vars = buildInitialVarMap(project.variables);
  const { scene: resolvedScene } = resolveBeatScene(node.sceneData, 0);
  const resolved = interpolateText(
    resolvedScene.dialogueText,
    vars,
    project.variables
  );

  return (
    <div className="zato-modal-backdrop" onClick={onClose}>
      <div
        className="zato-modal-panel"
        style={{ width: 'min(1220px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 16px',
            borderBottom: '1px solid #252525',
          }}
        >
          <span className="mono" style={{ fontSize: 12, color: '#bbb' }}>
            画面预览 · {node.label} (1280 × 720)
          </span>
          <button type="button" className="zato-btn" onClick={onClose}>
            关闭 <X size={13} />
          </button>
        </div>
        <div style={{ padding: 12, background: '#030303' }}>
          {node.type === 'title' ? (
            <StageCanvas mode="title" titleData={node.titleData} />
          ) : (
            <StageCanvas
              mode="scene"
              sceneData={resolvedScene}
              project={project}
              resolvedText={resolved}
            />
          )}
        </div>
      </div>
    </div>
  );
};
