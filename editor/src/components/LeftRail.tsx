import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { NodeType, StoryProject, WorkspaceMode } from '../types/story';

interface LeftRailProps {
  project: StoryProject;
  mode: WorkspaceMode;
  selectedNodeId: string;
  onChangeMode: (mode: WorkspaceMode) => void;
  onSelectNodeAndEdit: (nodeId: string) => void;
  onQuickCreateNode: (type: NodeType) => void;
}

export const LeftRail: React.FC<LeftRailProps> = ({
  project,
  mode,
  selectedNodeId,
  onChangeMode,
  onSelectNodeAndEdit,
  onQuickCreateNode,
}) => {
  const [query, setQuery] = useState('');

  const nodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(project.nodes).filter(
      (n) =>
        !q ||
        n.label.toLowerCase().includes(q) ||
        n.sceneData.dialogueText.toLowerCase().includes(q) ||
        n.titleData.title.toLowerCase().includes(q)
    );
  }, [project.nodes, query]);

  return (
    <aside className="left-rail">
      {/* Mode Navigation matching Z.A.T.O. left rail */}
      <div
        style={{
          padding: '14px 12px 12px',
          borderBottom: '1px solid #222',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeMode('title')}
            style={{
              fontSize: 15,
              color: mode === 'title' ? '#ffffff' : '#858585',
              fontWeight: mode === 'title' ? 600 : 400,
              padding: 0,
              textAlign: 'left',
            }}
          >
            章节标题
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ padding: 4 }}
            title="新建章节标题节点"
            onClick={() => onQuickCreateNode('title')}
          >
            <Plus size={13} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeMode('scene')}
            style={{
              fontSize: 15,
              color: mode === 'scene' ? '#ffffff' : '#858585',
              fontWeight: mode === 'scene' ? 600 : 400,
              padding: 0,
              textAlign: 'left',
            }}
          >
            场景编辑
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ padding: 4 }}
            title="新建对话场景节点"
            onClick={() => onQuickCreateNode('scene')}
          >
            <Plus size={13} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeMode('graph')}
          style={{
            fontSize: 15,
            color: mode === 'graph' ? '#ffffff' : '#858585',
            fontWeight: mode === 'graph' ? 600 : 400,
            padding: 0,
            textAlign: 'left',
          }}
        >
          分支图谱
        </button>
      </div>

      {/* Node Outline List */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          padding: '10px 10px 0',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 6,
          }}
        >
          <span className="mono" style={{ fontSize: 11, color: '#6e6e6e' }}>
            节点大纲 ({nodes.length})
          </span>
        </div>

        <div style={{ position: 'relative', marginBottom: 8 }}>
          <Search
            size={12}
            style={{
              position: 'absolute',
              left: 7,
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#666',
            }}
          />
          <input
            type="text"
            className="zato-input"
            style={{ padding: '4px 6px 4px 24px', fontSize: 12 }}
            placeholder="筛选节点..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            paddingBottom: 12,
          }}
        >
          {nodes.map((n) => {
            const active = n.id === selectedNodeId;
            const isStart = project.startNodeId === n.id;
            const tagColor =
              n.type === 'title'
                ? '#ddd'
                : n.type === 'condition'
                ? '#77a6d6'
                : n.type === 'ending'
                ? '#cf6a6a'
                : n.choices.length > 0
                ? '#d6b66f'
                : '#777';

            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNodeAndEdit(n.id)}
                style={{
                  textAlign: 'left',
                  padding: '6px 8px',
                  border: active ? '1px solid #d8d8d8' : '1px solid #1e1e1e',
                  background: active ? '#151515' : '#080808',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 4,
                  }}
                >
                  <span
                    className="mono"
                    style={{ fontSize: 10, color: tagColor }}
                  >
                    {n.type === 'title'
                      ? 'TITLE'
                      : n.type === 'condition'
                      ? 'COND'
                      : n.type === 'ending'
                      ? 'END'
                      : n.choices.length > 0
                      ? `BRANCH(${n.choices.length})`
                      : 'SCENE'}
                  </span>
                  {isStart && (
                    <span className="mono" style={{ fontSize: 9, color: '#76b88e' }}>
                      START
                    </span>
                  )}
                </div>
                <span
                  style={{
                    fontSize: 12,
                    color: active ? '#ffffff' : '#b8b8b8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {n.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Z.A.T.O. Corner Mark */}
      <div
        style={{
          padding: '12px 14px',
          borderTop: '1px solid #1d1d1d',
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        <div
          className="display-font"
          style={{ fontSize: 22, letterSpacing: 1.5, color: '#dcdcdc', lineHeight: 1 }}
        >
          Z.A.T.O.
        </div>
        <div className="mono" style={{ fontSize: 10, color: '#6c6c6c' }}>
          Branching VN Studio
        </div>
      </div>
    </aside>
  );
};
