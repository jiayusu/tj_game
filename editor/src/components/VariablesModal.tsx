import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { StoryVariable, VariableType } from '../types/story';

interface VariablesModalProps {
  variables: StoryVariable[];
  onAdd: (name: string, label: string, type: VariableType) => void;
  onUpdate: (varId: string, patch: Partial<StoryVariable>) => void;
  onDelete: (varId: string) => void;
  onClose: () => void;
}

export const VariablesModal: React.FC<VariablesModalProps> = ({
  variables,
  onAdd,
  onUpdate,
  onDelete,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [type, setType] = useState<VariableType>('number');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, '_');
    if (!cleanName) return;
    onAdd(cleanName, label.trim() || cleanName, type);
    setName('');
    setLabel('');
  };

  return (
    <div className="zato-modal-backdrop" onClick={onClose}>
      <div
        className="zato-modal-panel"
        style={{ width: 'min(680px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid #252525',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 500 }}>故事变量与状态标记</div>
            <div style={{ fontSize: 12, color: '#777' }}>
              用于条件分流、选项锁定判断及对话文本中的 {'{{变量名}}'} 动态插值
            </div>
          </div>
          <button type="button" className="zato-btn" onClick={onClose}>
            关闭 <X size={13} />
          </button>
        </div>

        <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <form
            onSubmit={handleCreate}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 110px auto',
              gap: 8,
              alignItems: 'end',
              border: '1px solid #262626',
              background: '#070707',
              padding: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>
                变量标识 (英文/数字)
              </div>
              <input
                type="text"
                className="zato-input mono"
                placeholder="如 affection"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>
                中文显示名称
              </div>
              <input
                type="text"
                className="zato-input"
                placeholder="如 好感度"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>
                数据类型
              </div>
              <select
                className="zato-select"
                value={type}
                onChange={(e) => setType(e.target.value as VariableType)}
              >
                <option value="number">数值 Number</option>
                <option value="boolean">开关 Boolean</option>
                <option value="string">文本 String</option>
              </select>
            </div>
            <button type="submit" className="zato-btn zato-btn-primary" style={{ height: 33 }}>
              <Plus size={13} /> 新增
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {variables.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#666', border: '1px solid #1e1e1e' }}>
                暂无变量，请在上方添加
              </div>
            ) : (
              variables.map((v) => (
                <div
                  key={v.id}
                  style={{
                    border: '1px solid #262626',
                    background: '#090909',
                    padding: '10px 12px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 90px 110px auto',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <input
                    type="text"
                    className="zato-input mono"
                    value={v.name}
                    onChange={(e) => onUpdate(v.id, { name: e.target.value })}
                  />
                  <input
                    type="text"
                    className="zato-input"
                    value={v.label}
                    onChange={(e) => onUpdate(v.id, { label: e.target.value })}
                  />
                  <span className="mono" style={{ fontSize: 11, color: '#888', textAlign: 'center' }}>
                    {v.type}
                  </span>
                  {v.type === 'boolean' ? (
                    <select
                      className="zato-select mono"
                      value={String(v.initialValue)}
                      onChange={(e) =>
                        onUpdate(v.id, { initialValue: e.target.value === 'true' })
                      }
                    >
                      <option value="false">false</option>
                      <option value="true">true</option>
                    </select>
                  ) : v.type === 'number' ? (
                    <input
                      type="number"
                      className="zato-input mono"
                      value={Number(v.initialValue)}
                      onChange={(e) =>
                        onUpdate(v.id, { initialValue: Number(e.target.value) || 0 })
                      }
                    />
                  ) : (
                    <input
                      type="text"
                      className="zato-input"
                      value={String(v.initialValue)}
                      onChange={(e) => onUpdate(v.id, { initialValue: e.target.value })}
                    />
                  )}
                  <button
                    type="button"
                    className="zato-btn zato-btn-danger"
                    style={{ padding: 6 }}
                    onClick={() => onDelete(v.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
