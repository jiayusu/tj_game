import React, { useState } from 'react';
import { Maximize2, Play, Plus } from 'lucide-react';
import { NodeType, StoryNode, StoryProject, TitleCardData } from '../types/story';
import { StageCanvas } from './StageCanvas';
import { RangeControl } from './ui/Controls';

interface ChapterTitleViewProps {
  project: StoryProject;
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode
  ) => void;
  onSelectNode: (nodeId: string) => void;
  onAddChildFromNode: (
    parentId: string,
    childType: NodeType,
    mode: 'linear'
  ) => void;
  onOpenZoomPreview: () => void;
  onOpenAssetManager: () => void;
  onPlayFromNode: (nodeId: string) => void;
  stageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export const ChapterTitleView: React.FC<ChapterTitleViewProps> = ({
  project,
  node,
  onUpdateNode,
  onSelectNode,
  onAddChildFromNode,
  onOpenZoomPreview,
  onOpenAssetManager,
  onPlayFromNode,
  stageCanvasRef,
}) => {
  const [tab, setTab] = useState<'content' | 'style'>('content');
  const titleData = node.titleData;
  const allNodes = Object.values(project.nodes).filter((n) => n.id !== node.id);

  const updateTitle = (patch: Partial<TitleCardData>) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      titleData: { ...cur.titleData, ...patch },
    }));
  };

  return (
    <div className="studio-split">
      {/* Center Preview */}
      <div className="studio-center">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>章节标题</div>
            <div className="mono" style={{ fontSize: 11, color: '#6c6c6c' }}>
              1280 × 720 · {node.label}
            </div>
          </div>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 10px' }}
            onClick={onOpenZoomPreview}
          >
            放大预览 <Maximize2 size={12} />
          </button>
        </div>

        <div style={{ border: '1px solid #2b2b2b', background: '#000' }}>
          <StageCanvas
            mode="title"
            titleData={titleData}
            canvasRef={stageCanvasRef}
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 10,
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="zato-btn"
              onClick={() => onAddChildFromNode(node.id, 'scene', 'linear')}
            >
              <Plus size={14} /> 衔接首个场景
            </button>
            {node.nextNodeId && project.nodes[node.nextNodeId] && (
              <button
                type="button"
                className="zato-btn"
                onClick={() => onSelectNode(node.nextNodeId!)}
              >
                进入下一幕: {project.nodes[node.nextNodeId].label} →
              </button>
            )}
          </div>

          <button
            type="button"
            className="zato-btn zato-btn-primary"
            onClick={() => onPlayFromNode(node.id)}
          >
            播放作品 <Play size={13} fill="currentColor" />
          </button>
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
          <span style={{ fontSize: 15, fontWeight: 500 }}>章节设置</span>
          <button
            type="button"
            style={{ fontSize: 12, color: '#999' }}
            onClick={onOpenAssetManager}
          >
            管理本地素材 ↗
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            borderBottom: '1px solid #252525',
            background: '#090909',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('content')}
            style={{
              padding: '9px 0',
              fontSize: 13,
              background: tab === 'content' ? '#151515' : 'transparent',
              color: tab === 'content' ? '#ffffff' : '#808080',
              borderBottom:
                tab === 'content' ? '2px solid #f0f0f0' : '2px solid transparent',
            }}
          >
            内容
          </button>
          <button
            type="button"
            onClick={() => setTab('style')}
            style={{
              padding: '9px 0',
              fontSize: 13,
              background: tab === 'style' ? '#151515' : 'transparent',
              color: tab === 'style' ? '#ffffff' : '#808080',
              borderBottom:
                tab === 'style' ? '2px solid #f0f0f0' : '2px solid transparent',
            }}
          >
            样式
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          {tab === 'content' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="inspector-section">
                <div className="inspector-section-header">
                  <span>章节</span>
                </div>
                <div className="inspector-section-body">
                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                      节点名称
                    </div>
                    <input
                      type="text"
                      className="zato-input"
                      value={node.label}
                      onChange={(e) =>
                        onUpdateNode(node.id, (cur) => ({
                          ...cur,
                          label: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '88px 1fr', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                        Episode 编号
                      </div>
                      <input
                        type="text"
                        className="zato-input mono"
                        value={titleData.episode}
                        onChange={(e) => updateTitle({ episode: e.target.value })}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                        标题
                      </div>
                      <input
                        type="text"
                        className="zato-input mono"
                        value={titleData.title}
                        onChange={(e) => updateTitle({ title: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                      点击标题后进入节点
                    </div>
                    <select
                      className="zato-select"
                      value={node.nextNodeId ?? ''}
                      onChange={(e) =>
                        onUpdateNode(node.id, (cur) => ({
                          ...cur,
                          nextNodeId: e.target.value || null,
                        }))
                      }
                    >
                      <option value="">（无后续节点）</option>
                      {allNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [{n.type.toUpperCase()}] {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="inspector-section">
              <div className="inspector-section-header">
                <span>字形</span>
              </div>
              <div className="inspector-section-body">
                <RangeControl
                  label="字号"
                  value={titleData.fontSize}
                  min={120}
                  max={270}
                  unit="px"
                  defaultValue={230}
                  onChange={(v) => updateTitle({ fontSize: v })}
                />
                <RangeControl
                  label="字距"
                  value={titleData.letterSpacing}
                  min={-4}
                  max={18}
                  unit="px"
                  defaultValue={0}
                  onChange={(v) => updateTitle({ letterSpacing: v })}
                />
                <RangeControl
                  label="油墨磨损"
                  value={titleData.inkWear}
                  min={0}
                  max={100}
                  defaultValue={20}
                  onChange={(v) => updateTitle({ inkWear: v })}
                />
                <RangeControl
                  label="水平错片"
                  value={titleData.glitchSlice}
                  min={0}
                  max={100}
                  defaultValue={46}
                  onChange={(v) => updateTitle({ glitchSlice: v })}
                />
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
