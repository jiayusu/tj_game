import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GitBranch,
  Plus,
  Trash2,
} from 'lucide-react';
import { uid } from '../../data/sampleProject';
import {
  ChoiceOption,
  CompareOp,
  EffectOp,
  NodeType,
  SceneContent,
  StoryNode,
  StoryProject,
  VariableEffect,
} from '../../types/story';
import { RangeControl, SwitchControl } from '../ui/Controls';

interface ContentBranchTabProps {
  project: StoryProject;
  node: StoryNode;
  onUpdateNode: (
    nodeId: string,
    updater: (n: StoryNode) => StoryNode,
    recordHistory?: boolean
  ) => void;
  onAddChildFromNode: (
    parentId: string,
    childType: NodeType,
    mode: 'linear' | 'new-choice' | { choiceId: string } | { branchId: string }
  ) => void;
  onSelectNode: (nodeId: string) => void;
}

const COMPARE_OPS: CompareOp[] = ['==', '!=', '>=', '<=', '>', '<'];
const EFFECT_OPS: EffectOp[] = ['=', '+=', '-='];

export const ContentBranchTab: React.FC<ContentBranchTabProps> = ({
  project,
  node,
  onUpdateNode,
  onAddChildFromNode,
  onSelectNode,
}) => {
  const [showEnterEffects, setShowEnterEffects] = useState(
    node.onEnterEffects.length > 0
  );
  const [showVarInsert, setShowVarInsert] = useState(
    project.variables.length <= 4
  );

  const allNodes = Object.values(project.nodes).filter((n) => n.id !== node.id);
  const scene = node.sceneData;

  const updateScene = (patch: Partial<SceneContent>, recordHistory = true) => {
    onUpdateNode(
      node.id,
      (cur) => ({ ...cur, sceneData: { ...cur.sceneData, ...patch } }),
      recordHistory
    );
  };

  const addChoice = () => {
    const newChoice: ChoiceOption = {
      id: uid('ch'),
      text: `选项 ${node.choices.length + 1}`,
      targetNodeId: null,
      condition: null,
      hideWhenLocked: false,
      lockedHint: '条件未满足',
      effects: [],
    };
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      nextNodeId: null,
      choices: [...cur.choices, newChoice],
    }));
  };

  const updateChoice = (choiceId: string, patch: Partial<ChoiceOption>) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      choices: cur.choices.map((c) => (c.id === choiceId ? { ...c, ...patch } : c)),
    }));
  };

  const moveChoice = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= node.choices.length) return;
    onUpdateNode(node.id, (cur) => {
      const copy = [...cur.choices];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...cur, choices: copy };
    });
  };

  const removeChoice = (choiceId: string) => {
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      choices: cur.choices.filter((c) => c.id !== choiceId),
    }));
  };

  const addEffectToChoice = (choiceId: string) => {
    const firstVar = project.variables[0];
    if (!firstVar) return;
    const eff: VariableEffect = {
      id: uid('ef'),
      variableId: firstVar.id,
      op: firstVar.type === 'number' ? '+=' : '=',
      value: firstVar.type === 'number' ? '1' : firstVar.type === 'boolean' ? 'true' : '',
    };
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      choices: cur.choices.map((c) =>
        c.id === choiceId ? { ...c, effects: [...c.effects, eff] } : c
      ),
    }));
  };

  const addEnterEffect = () => {
    const firstVar = project.variables[0];
    if (!firstVar) return;
    const eff: VariableEffect = {
      id: uid('ef'),
      variableId: firstVar.id,
      op: firstVar.type === 'number' ? '+=' : '=',
      value: firstVar.type === 'number' ? '1' : firstVar.type === 'boolean' ? 'true' : '',
    };
    onUpdateNode(node.id, (cur) => ({
      ...cur,
      onEnterEffects: [...cur.onEnterEffects, eff],
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 作品 / 节点基础信息 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>节点信息</span>
          <span className="mono" style={{ fontSize: 11, color: '#777' }}>
            {node.type === 'ending' ? 'ENDING' : 'SCENE'}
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

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`zato-btn ${node.type === 'scene' ? 'zato-btn-primary' : ''}`}
              style={{ flex: 1, fontSize: 12 }}
              onClick={() =>
                onUpdateNode(node.id, (cur) => ({ ...cur, type: 'scene' }))
              }
            >
              普通对话场景
            </button>
            <button
              type="button"
              className={`zato-btn ${node.type === 'ending' ? 'zato-btn-primary' : ''}`}
              style={{ flex: 1, fontSize: 12 }}
              onClick={() =>
                onUpdateNode(node.id, (cur) => ({
                  ...cur,
                  type: 'ending',
                  endingCode: cur.endingCode || 'END 01',
                  endingSummary: cur.endingSummary || '故事结局',
                }))
              }
            >
              结局节点
            </button>
          </div>

          {node.type === 'ending' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                  结局编号 / 标题
                </div>
                <input
                  type="text"
                  className="zato-input mono"
                  value={node.endingCode}
                  placeholder="END 01 // SIGNAL"
                  onChange={(e) =>
                    onUpdateNode(node.id, (cur) => ({
                      ...cur,
                      endingCode: e.target.value,
                    }))
                  }
                />
              </div>
              <div>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                  结局提示语
                </div>
                <input
                  type="text"
                  className="zato-input"
                  value={node.endingSummary}
                  onChange={(e) =>
                    onUpdateNode(node.id, (cur) => ({
                      ...cur,
                      endingSummary: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 对话框 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>对话框</span>
          <SwitchControl
            checked={scene.dialogueEnabled}
            onChange={(v) => updateScene({ dialogueEnabled: v })}
          />
        </div>
        {scene.dialogueEnabled && (
          <div className="inspector-section-body">
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 4,
                }}
              >
                <span style={{ fontSize: 12, color: '#8c8c8c' }}>对话文字</span>
                {project.variables.length > 0 && (
                  <span style={{ fontSize: 11, color: '#666' }}>
                    支持 {'{{变量名}}'} 插值
                  </span>
                )}
              </div>
              <textarea
                className="zato-textarea"
                value={scene.dialogueText}
                onChange={(e) => updateScene({ dialogueText: e.target.value })}
              />
              {project.variables.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ width: '100%', justifyContent: 'space-between', padding: '4px 8px', fontSize: 11, color: '#888' }}
                    onClick={() => setShowVarInsert((v) => !v)}
                  >
                    <span>插入动态变量 ({project.variables.length})</span>
                    <span className="mono">{showVarInsert ? '−' : '+'}</span>
                  </button>
                  {showVarInsert && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 4,
                        marginTop: 6,
                        maxHeight: 110,
                        overflowY: 'auto',
                      }}
                    >
                      {project.variables.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className="zato-btn mono"
                          style={{ padding: '2px 6px', fontSize: 11, color: '#a8a8a8' }}
                          title={`插入 {{${v.name}}} (${v.label})`}
                          onClick={() =>
                            updateScene({
                              dialogueText: `${scene.dialogueText}{{${v.name}}}`,
                            })
                          }
                        >
                          + {`{{${v.name}}}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <RangeControl
              label="文字大小"
              value={scene.fontSize}
              min={20}
              max={42}
              unit="px"
              defaultValue={24}
              onChange={(v) => updateScene({ fontSize: v })}
            />
            <RangeControl
              label="框体位置"
              value={scene.boxY}
              min={470}
              max={580}
              unit="px"
              defaultValue={520}
              onChange={(v) => updateScene({ boxY: v })}
            />
            <RangeControl
              label="逐字速度"
              value={scene.typeSpeed}
              min={5}
              max={80}
              unit="字/s"
              defaultValue={28}
              onChange={(v) => updateScene({ typeSpeed: v })}
            />
          </div>
        )}
      </div>

      {/* 姓名牌 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>姓名牌</span>
          <SwitchControl
            checked={scene.nameplateEnabled}
            onChange={(v) => updateScene({ nameplateEnabled: v })}
          />
        </div>
        <div className="inspector-section-body">
          {scene.nameplateEnabled && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 4,
                }}
              >
                <span style={{ fontSize: 12, color: '#8c8c8c' }}>姓名</span>
                <button
                  type="button"
                  className={`zato-btn mono ${scene.speakerName === '？？？' ? 'zato-btn-primary' : ''}`}
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  title="未知说话人（揭晓身份前显示 ？？？）"
                  onClick={() =>
                    updateScene({ nameplateEnabled: true, speakerName: '？？？' })
                  }
                >
                  设为 ？？？
                </button>
              </div>
              <input
                type="text"
                className="zato-input"
                value={scene.speakerName}
                onChange={(e) => updateScene({ speakerName: e.target.value })}
                placeholder="？？？ / 角色名"
              />
            </div>
          )}

          {/* 快捷角色切换 + 神秘剪影一键切换 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {[
              '？？？',
              '陈屿',
              '顾绯',
              '苏听澜',
              '宋知夏',
              '严承洲',
              '林宇轩',
              '王志鱧',
              '李兆楠',
              '诡谲',
              '姑婆',
              '老庙公',
            ].map((name) => {
              const active = scene.nameplateEnabled && scene.speakerName === name;
              return (
                <button
                  key={name}
                  type="button"
                  className={`zato-btn mono ${active ? 'zato-btn-primary' : ''}`}
                  style={{
                    padding: '2px 7px',
                    fontSize: 11,
                    color: active ? undefined : name === '？？？' ? '#d6b66f' : '#a6a6a6',
                  }}
                  onClick={() =>
                    updateScene({ nameplateEnabled: true, speakerName: name })
                  }
                >
                  {name}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="zato-btn"
              style={{ flex: 1, fontSize: 11, color: '#d6b66f' }}
              title="将当前分镜设为 ？？？ 姓名，并把当前立绘与头像设为剪影轮廓"
              onClick={() =>
                updateScene({
                  nameplateEnabled: true,
                  speakerName: '？？？',
                  avatarSilhouette: true,
                  sprites:
                    scene.sprites.length > 0
                      ? scene.sprites.map((s) => ({ ...s, silhouette: true }))
                      : [],
                })
              }
            >
              ？？？ + 立绘剪影
            </button>
            {(scene.sprites.some((s) => s.silhouette) || scene.avatarSilhouette) && (
              <button
                type="button"
                className="zato-btn"
                style={{ fontSize: 11, color: '#76b88e' }}
                title="揭晓身份：关闭当前分镜立绘与头像剪影遮罩"
                onClick={() =>
                  updateScene({
                    avatarSilhouette: false,
                    sprites: scene.sprites.map((s) => ({ ...s, silhouette: false })),
                  })
                }
              >
                解除剪影
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 日期 */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span>日期</span>
          <SwitchControl
            checked={scene.dateEnabled}
            onChange={(v) => updateScene({ dateEnabled: v })}
          />
        </div>
        {scene.dateEnabled && (
          <div className="inspector-section-body">
            <div>
              <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                显示文字
              </div>
              <input
                type="text"
                className="zato-input"
                value={scene.dateText}
                onChange={(e) => updateScene({ dateText: e.target.value })}
                placeholder="十二月 三十一日"
              />
            </div>
            <RangeControl
              label="水平位置"
              value={scene.dateX}
              min={40}
              max={300}
              unit="px"
              defaultValue={150}
              onChange={(v) => updateScene({ dateX: v })}
            />
            <RangeControl
              label="垂直位置"
              value={scene.dateY}
              min={30}
              max={85}
              unit="px"
              defaultValue={66}
              onChange={(v) => updateScene({ dateY: v })}
            />
          </div>
        )}
      </div>

      {/* 对话分支与流转 */}
      {node.type !== 'ending' && (
        <div className="inspector-section">
          <div className="inspector-section-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <GitBranch size={13} />
              对话分支与流转
            </span>
            <span className="mono" style={{ fontSize: 11, color: '#d6b66f' }}>
              {node.choices.length > 0
                ? `${node.choices.length} 个选项`
                : '线性连接'}
            </span>
          </div>
          <div className="inspector-section-body">
            {node.choices.length === 0 ? (
              <>
                <div>
                  <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                    下一节点
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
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
                      <option value="">（无后续 / 停留在当前）</option>
                      {allNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          [{n.type.toUpperCase()}] {n.label}
                        </option>
                      ))}
                    </select>
                    {node.nextNodeId && project.nodes[node.nextNodeId] && (
                      <button
                        type="button"
                        className="zato-btn"
                        style={{ fontSize: 12 }}
                        onClick={() => onSelectNode(node.nextNodeId!)}
                      >
                        跳转
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() => onAddChildFromNode(node.id, 'scene', 'linear')}
                  >
                    <Plus size={13} /> 延续下一幕
                  </button>
                  <button
                    type="button"
                    className="zato-btn zato-btn-primary"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={addChoice}
                  >
                    <GitBranch size={13} /> 添加玩家分支
                  </button>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {node.choices.map((ch, idx) => (
                  <div
                    key={ch.id}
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
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span
                        className="mono"
                        style={{ fontSize: 11, color: '#d6b66f' }}
                      >
                        CHOICE 0{idx + 1}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ padding: '2px 5px' }}
                          disabled={idx === 0}
                          onClick={() => moveChoice(idx, -1)}
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ padding: '2px 5px' }}
                          disabled={idx === node.choices.length - 1}
                          onClick={() => moveChoice(idx, 1)}
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          type="button"
                          className="zato-btn zato-btn-danger"
                          style={{ padding: '2px 5px' }}
                          onClick={() => removeChoice(ch.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      className="zato-input"
                      value={ch.text}
                      placeholder="输入选项文本"
                      onChange={(e) =>
                        updateChoice(ch.id, { text: e.target.value })
                      }
                    />

                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="zato-select"
                        value={ch.targetNodeId ?? ''}
                        onChange={(e) =>
                          updateChoice(ch.id, {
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
                      {!ch.targetNodeId ? (
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ fontSize: 11 }}
                          title="创建新场景并自动连线（继承当前画面）"
                          onClick={() =>
                            onAddChildFromNode(node.id, 'scene', {
                              choiceId: ch.id,
                            })
                          }
                        >
                          + 新建
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="zato-btn"
                          style={{ fontSize: 11 }}
                          onClick={() => onSelectNode(ch.targetNodeId!)}
                        >
                          编辑
                        </button>
                      )}
                    </div>

                    {/* Choice Display Condition */}
                    {project.variables.length > 0 && (
                      <div
                        style={{
                          borderTop: '1px solid #1e1e1e',
                          paddingTop: 6,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span style={{ fontSize: 11, color: '#888' }}>
                            显示条件
                          </span>
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() =>
                              updateChoice(ch.id, {
                                condition: ch.condition
                                  ? null
                                  : {
                                      variableId: project.variables[0].id,
                                      op: '>=',
                                      value:
                                        project.variables[0].type === 'boolean'
                                          ? 'true'
                                          : '1',
                                    },
                              })
                            }
                          >
                            {ch.condition ? '移除条件' : '+ 限定条件'}
                          </button>
                        </div>

                        {ch.condition && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 58px 72px',
                              gap: 4,
                            }}
                          >
                            <select
                              className="zato-select"
                              style={{ padding: '4px 6px', fontSize: 11 }}
                              value={ch.condition.variableId}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  condition: {
                                    ...ch.condition!,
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
                              value={ch.condition.op}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  condition: {
                                    ...ch.condition!,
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
                              value={ch.condition.value}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  condition: {
                                    ...ch.condition!,
                                    value: e.target.value,
                                  },
                                })
                              }
                            />
                          </div>
                        )}

                        {ch.condition && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 11,
                              color: '#888',
                            }}
                          >
                            <label
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={ch.hideWhenLocked}
                                onChange={(e) =>
                                  updateChoice(ch.id, {
                                    hideWhenLocked: e.target.checked,
                                  })
                                }
                              />
                              不满足时隐藏
                            </label>
                            {!ch.hideWhenLocked && (
                              <input
                                type="text"
                                className="zato-input"
                                style={{ padding: '3px 6px', fontSize: 11, flex: 1 }}
                                value={ch.lockedHint}
                                placeholder="锁定提示，如：需要钥匙"
                                onChange={(e) =>
                                  updateChoice(ch.id, {
                                    lockedHint: e.target.value,
                                  })
                                }
                              />
                            )}
                          </div>
                        )}

                        {/* Choice Effects */}
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginTop: 2,
                          }}
                        >
                          <span style={{ fontSize: 11, color: '#888' }}>
                            选中后变量变化
                          </span>
                          <button
                            type="button"
                            className="zato-btn"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => addEffectToChoice(ch.id)}
                          >
                            + 添加修改
                          </button>
                        </div>

                        {ch.effects.map((eff) => (
                          <div
                            key={eff.id}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 52px 64px 24px',
                              gap: 4,
                              alignItems: 'center',
                            }}
                          >
                            <select
                              className="zato-select"
                              style={{ padding: '4px 6px', fontSize: 11 }}
                              value={eff.variableId}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  effects: ch.effects.map((x) =>
                                    x.id === eff.id
                                      ? { ...x, variableId: e.target.value }
                                      : x
                                  ),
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
                              value={eff.op}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  effects: ch.effects.map((x) =>
                                    x.id === eff.id
                                      ? { ...x, op: e.target.value as EffectOp }
                                      : x
                                  ),
                                })
                              }
                            >
                              {EFFECT_OPS.map((op) => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              className="zato-input mono"
                              style={{ padding: '4px 6px', fontSize: 11 }}
                              value={eff.value}
                              onChange={(e) =>
                                updateChoice(ch.id, {
                                  effects: ch.effects.map((x) =>
                                    x.id === eff.id
                                      ? { ...x, value: e.target.value }
                                      : x
                                  ),
                                })
                              }
                            />
                            <button
                              type="button"
                              className="zato-btn zato-btn-danger"
                              style={{ padding: 4 }}
                              onClick={() =>
                                updateChoice(ch.id, {
                                  effects: ch.effects.filter(
                                    (x) => x.id !== eff.id
                                  ),
                                })
                              }
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="zato-btn zato-btn-primary"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={addChoice}
                  >
                    <Plus size={13} /> 新增分支选项
                  </button>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ fontSize: 12 }}
                    onClick={() =>
                      onUpdateNode(node.id, (cur) => ({ ...cur, choices: [] }))
                    }
                  >
                    改回线性
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 进入节点时的变量变更 */}
      {project.variables.length > 0 && (
        <div className="inspector-section">
          <button
            type="button"
            className="inspector-section-header"
            style={{ width: '100%' }}
            onClick={() => setShowEnterEffects((v) => !v)}
          >
            <span>进入节点变量效果 ({node.onEnterEffects.length})</span>
            <span className="mono" style={{ fontSize: 12, color: '#777' }}>
              {showEnterEffects ? '−' : '+'}
            </span>
          </button>
          {showEnterEffects && (
            <div className="inspector-section-body">
              {node.onEnterEffects.map((eff) => (
                <div
                  key={eff.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 52px 64px 24px',
                    gap: 4,
                    alignItems: 'center',
                  }}
                >
                  <select
                    className="zato-select"
                    style={{ padding: '4px 6px', fontSize: 11 }}
                    value={eff.variableId}
                    onChange={(e) =>
                      onUpdateNode(node.id, (cur) => ({
                        ...cur,
                        onEnterEffects: cur.onEnterEffects.map((x) =>
                          x.id === eff.id
                            ? { ...x, variableId: e.target.value }
                            : x
                        ),
                      }))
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
                    value={eff.op}
                    onChange={(e) =>
                      onUpdateNode(node.id, (cur) => ({
                        ...cur,
                        onEnterEffects: cur.onEnterEffects.map((x) =>
                          x.id === eff.id
                            ? { ...x, op: e.target.value as EffectOp }
                            : x
                        ),
                      }))
                    }
                  >
                    {EFFECT_OPS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="zato-input mono"
                    style={{ padding: '4px 6px', fontSize: 11 }}
                    value={eff.value}
                    onChange={(e) =>
                      onUpdateNode(node.id, (cur) => ({
                        ...cur,
                        onEnterEffects: cur.onEnterEffects.map((x) =>
                          x.id === eff.id ? { ...x, value: e.target.value } : x
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="zato-btn zato-btn-danger"
                    style={{ padding: 4 }}
                    onClick={() =>
                      onUpdateNode(node.id, (cur) => ({
                        ...cur,
                        onEnterEffects: cur.onEnterEffects.filter(
                          (x) => x.id !== eff.id
                        ),
                      }))
                    }
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="zato-btn"
                style={{ fontSize: 12 }}
                onClick={addEnterEffect}
              >
                <Plus size={12} /> 添加进入节点效果
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
