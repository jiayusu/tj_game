import React from 'react';
import { ArrowDown, ArrowUp, GitMerge, Plus, Trash2 } from 'lucide-react';
import { uid } from '../data/sampleProject';
import { formatConditionSummary } from '../engine/expressionEval';
import {
  CompareOp,
  ConditionBranch,
  NodeType,
  StoryNode,
  StoryProject,
} from '../types/story';

interface ConditionNodeInspectorProps {
  project: StoryProject;
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode
  ) => void;
  onAddChildFromNode: (
    parentId: string,
    childType: NodeType,
    mode: { branchId: string }
  ) => void;
  onSelectNode: (nodeId: string) => void;
}

const COMPARE_OPS: CompareOp[] = ['==', '!=', '>=', '<=', '>', '<'];

export const ConditionNodeInspector: React.FC<ConditionNodeInspectorProps> = ({
  project,
  node,
  onUpdateNode,
  onAddChildFromNode,
  onSelectNode,
}) => {
  const allNodes = Object.values(project.nodes).filter((n) => n.id !== node.id);

  const addBranch = (asElse = false) => {
    const firstVar = project.variables[0];
    const branch: ConditionBranch = {
      id: uid('cond'),
      label: asElse ? '否则 Else' : `分支 ${node.conditionBranches.length + 1}`,
      condition:
        !asElse && firstVar
          ? {
              variableId: firstVar.id,
              op: firstVar.type === 'boolean' ? '==' : '>=',
              value: firstVar.type === 'boolean' ? 'true' : '1',
            }
          : null,
      targetNodeId: null,
    };
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      conditionBranches: [...cur.conditionBranches, branch],
    }));
  };

  const updateBranch = (branchId: string, patch: Partial<ConditionBranch>) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      conditionBranches: cur.conditionBranches.map((b) =>
        b.id === branchId ? { ...b, ...patch } : b
      ),
    }));
  };

  const moveBranch = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= node.conditionBranches.length) return;
    onUpdateNode(node.id, (cur) => {
      const copy = [...cur.conditionBranches];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...cur, conditionBranches: copy };
    });
  };

  const removeBranch = (branchId: string) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      conditionBranches: cur.conditionBranches.filter((b) => b.id !== branchId),
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <GitMerge size={14} style={{ color: '#77a6d6' }} />
            条件分流节点
          </span>
          <span className="mono" style={{ fontSize: 11, color: '#77a6d6' }}>
            LOGIC ROUTER
          </span>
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
                onUpdateNode(node.id, (cur) => ({ ...cur, label: e.target.value }))
              }
            />
          </div>
          <div style={{ fontSize: 12, color: '#7c7c7c', lineHeight: 1.6 }}>
            播放器到达此节点时，会按从上到下的顺序检测变量条件，自动跳转到第一条满足条件的分支（不额外停顿）。
          </div>
        </div>
      </div>

      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>条件规则 ({node.conditionBranches.length})</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={() => addBranch(false)}
            >
              <Plus size={12} /> 条件分支
            </button>
            <button
              type="button"
              className="zato-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={() => addBranch(true)}
            >
              + Else
            </button>
          </div>
        </div>
        <div className="inspector-section-body">
          {node.conditionBranches.map((br, idx) => (
            <div
              key={br.id}
              style={{
                border: '1px solid #2b2b2b',
                background: '#060606',
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className="mono" style={{ fontSize: 11, color: '#77a6d6' }}>
                  {idx === 0 ? 'IF' : br.condition ? 'ELSE IF' : 'ELSE'} ·{' '}
                  {formatConditionSummary(
                    br.condition,
                    project.variables,
                    br.allConditions,
                    br.conditionCombinator
                  )}
                </span>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ padding: '2px 5px' }}
                    disabled={idx === 0}
                    onClick={() => moveBranch(idx, -1)}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ padding: '2px 5px' }}
                    disabled={idx === node.conditionBranches.length - 1}
                    onClick={() => moveBranch(idx, 1)}
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    type="button"
                    className="zato-btn zato-btn-danger"
                    style={{ padding: '2px 5px' }}
                    onClick={() => removeBranch(br.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              <input
                type="text"
                className="zato-input"
                value={br.label}
                placeholder="分支备注标签"
                onChange={(e) => updateBranch(br.id, { label: e.target.value })}
              />

              {br.condition && project.variables.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 56px 72px',
                    gap: 4,
                  }}
                >
                  <select
                    className="zato-select"
                    style={{ padding: '4px 6px', fontSize: 11 }}
                    value={br.condition.variableId}
                    onChange={(e) =>
                      updateBranch(br.id, {
                        condition: {
                          ...br.condition!,
                          variableId: e.target.value,
                        },
                      })
                    }
                  >
                    {project.variables.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} ({v.name})
                      </option>
                    ))}
                  </select>
                  <select
                    className="zato-select mono"
                    style={{ padding: '4px 4px', fontSize: 11 }}
                    value={br.condition.op}
                    onChange={(e) =>
                      updateBranch(br.id, {
                        condition: {
                          ...br.condition!,
                          op: e.target.value as CompareOp,
                        },
                      })
                    }
                  >
                    {COMPARE_OPS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="zato-input mono"
                    style={{ padding: '4px 6px', fontSize: 11 }}
                    value={br.condition.value}
                    onChange={(e) =>
                      updateBranch(br.id, {
                        condition: {
                          ...br.condition!,
                          value: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  className="zato-select"
                  value={br.targetNodeId ?? ''}
                  onChange={(e) =>
                    updateBranch(br.id, {
                      targetNodeId: e.target.value || null,
                    })
                  }
                >
                  <option value="">（未连接目标节点）</option>
                  {allNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      [{n.type.toUpperCase()}] {n.label}
                    </option>
                  ))}
                </select>
                {!br.targetNodeId ? (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ fontSize: 11 }}
                    onClick={() =>
                      onAddChildFromNode(node.id, 'scene', { branchId: br.id })
                    }
                  >
                    + 新建
                  </button>
                ) : (
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ fontSize: 11 }}
                    onClick={() => onSelectNode(br.targetNodeId!)}
                  >
                    跳转
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
